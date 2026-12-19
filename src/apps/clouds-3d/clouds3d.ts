import * as THREE from "three";

// 3D-MOLN: volumetric-looking cloud layers built from camera-facing "puff"
// impostors (one instanced quad per puff, shaded like a soft sphere) grouped
// into cumulus clusters. Used in addition to the flat fbm cloud decks for the
// bottom (seafloor clouds), mid-water and sky layers.
//
// Every layer is one draw call: a single InstancedBufferGeometry whose puff
// offsets live inside a square tile of `tileSize` meters. The vertex shader
// wraps each puff into the tile centered on the camera (uCenter), so the
// field is effectively infinite in x/z without ever moving CPU-side data —
// the same "recenter on the camera" trick the flat decks use. Puffs fade out
// toward the tile's edge (vEdge) so the wrap itself is never visible.

export type Cloud3DLayerOptions = {
  // Width/depth (meters) of the square tile the clusters repeat over.
  tileSize: number;
  clusterCount: number;
  puffsPerCluster: number;
  // Horizontal radius (meters) a cluster's puffs scatter over.
  clusterRadius: [number, number];
  // Billboard radius (meters) of a single puff.
  puffRadius: [number, number];
  // Deterministic seed so every load builds the same cloud field.
  seed: number;
  // Room for this many times clusterCount (the amount dial, Cloud3dStyle
  // count). Clusters past the current amount are simply not drawn.
  maxCountScale?: number;
};

export type Cloud3DUniforms = {
  uCenter: { value: THREE.Vector3 };
  uTile: { value: number };
  uThickness: { value: number };
  uRadiusScale: { value: number };
  uScroll: { value: THREE.Vector2 };
  uSunDir: { value: THREE.Vector3 };
  uOpacity: { value: number };
  uTurbidity: { value: number };
  uUnderwater: { value: number };
  uFogColor: { value: THREE.Color };
  uLitColor: { value: THREE.Color };
  uShadowColor: { value: THREE.Color };
  uShading: { value: number };
  uBrightness: { value: number };
  uMask: { value: THREE.Texture | null };
  uMaskOn: { value: number };
};

export type Cloud3DLayer = {
  mesh: THREE.Mesh;
  uniforms: Cloud3DUniforms;
  /** Draw `scale` times the base amount of clusters (clamped to what was built). */
  setCount: (scale: number) => void;
  /** Another layer drawing the same puffs with its own uniforms (shares the geometry). */
  clone: () => Cloud3DLayer;
  dispose: () => void;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCloud3DLayer(opts: Cloud3DLayerOptions, sunDir: THREE.Vector3): Cloud3DLayer {
  const rand = mulberry32(opts.seed);
  // Separate stream for the mask cut-off, so the cloud field itself stays
  // exactly what it was before painted structure maps existed.
  const randKeep = mulberry32(opts.seed * 7919 + 1);
  const lerp = (r: [number, number], k: number) => r[0] + (r[1] - r[0]) * k;
  const maxClusters = Math.round(opts.clusterCount * Math.max(1, opts.maxCountScale ?? 1));
  const count = maxClusters * opts.puffsPerCluster;
  const baseCount = opts.clusterCount * opts.puffsPerCluster;
  // aOffset.y is normalized height inside the layer (0 = base, 1 = top);
  // the shader scales it by uThickness so one geometry serves any depth.
  const offsets = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const shades = new Float32Array(count);
  const keeps = new Float32Array(count);
  let n = 0;
  for (let c = 0; c < maxClusters; c++) {
    const cx = (rand() - 0.5) * opts.tileSize;
    const cz = (rand() - 0.5) * opts.tileSize;
    const cr = lerp(opts.clusterRadius, rand());
    // Bigger clusters tower higher, like real cumulus.
    const clusterTop = 0.45 + 0.55 * rand();
    // One cut-off per cluster, nudged per puff: a half-painted cell thins a
    // cluster out from its edges instead of deleting random puffs.
    const clusterKeep = randKeep();
    for (let p = 0; p < opts.puffsPerCluster; p++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * cr;
      // Puffs near the cluster's center are larger and rise higher; edge
      // puffs stay low and small — a flat base with a rounded crown.
      const centerness = 1 - dist / Math.max(cr, 1e-6);
      offsets[n * 3] = cx + Math.cos(ang) * dist;
      offsets[n * 3 + 1] = Math.min(1, rand() * clusterTop * (0.35 + 0.65 * centerness));
      offsets[n * 3 + 2] = cz + Math.sin(ang) * dist * 0.75;
      radii[n] = lerp(opts.puffRadius, rand()) * (0.6 + 0.6 * centerness);
      shades[n] = rand();
      keeps[n] = Math.min(0.97, clusterKeep * 0.7 + (1 - centerness) * 0.3) + 0.02;
      n++;
    }
  }

  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute("position", quad.getAttribute("position"));
  geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute("aRadius", new THREE.InstancedBufferAttribute(radii, 1));
  geo.setAttribute("aShade", new THREE.InstancedBufferAttribute(shades, 1));
  geo.setAttribute("aKeep", new THREE.InstancedBufferAttribute(keeps, 1));
  geo.instanceCount = baseCount;

  let users = 0;
  const build = (): Cloud3DLayer => {
    users++;
    // Each layer has its own InstancedBufferGeometry view (instanceCount is
    // per geometry) over the same attribute buffers.
    const view = new THREE.InstancedBufferGeometry();
    view.index = geo.index;
    for (const name of Object.keys(geo.attributes)) view.setAttribute(name, geo.getAttribute(name));
    view.instanceCount = baseCount;
    const { mesh, uniforms, disposeMat } = buildMesh(view, opts.tileSize, sunDir);
    let disposed = false;
    return {
      mesh,
      uniforms,
      setCount: (scale: number) => {
        const clusters = Math.max(1, Math.min(maxClusters, Math.round(opts.clusterCount * scale)));
        view.instanceCount = clusters * opts.puffsPerCluster;
      },
      clone: build,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        disposeMat();
        view.dispose();
        if (--users === 0) {
          quad.dispose();
          geo.dispose();
        }
      },
    };
  };
  return build();
}

function buildMesh(geo: THREE.InstancedBufferGeometry, tileSize: number, sunDir: THREE.Vector3) {
  const uniforms: Cloud3DUniforms = {
    uCenter: { value: new THREE.Vector3() },
    uTile: { value: tileSize },
    uThickness: { value: 1 },
    uRadiusScale: { value: 1 },
    uScroll: { value: new THREE.Vector2() },
    uSunDir: { value: sunDir },
    uOpacity: { value: 0 },
    uTurbidity: { value: 0 },
    uUnderwater: { value: 0 },
    uFogColor: { value: new THREE.Color(0x0a2a3a) },
    uLitColor: { value: new THREE.Color(0xffffff) },
    uShadowColor: { value: new THREE.Color(0xd6dce6) },
    uShading: { value: 1 },
    uBrightness: { value: 1 },
    uMask: { value: null },
    uMaskOn: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aOffset;
      attribute float aRadius;
      attribute float aShade;
      attribute float aKeep;
      uniform vec3 uCenter;
      uniform float uTile;
      uniform float uThickness;
      uniform float uRadiusScale;
      uniform vec2 uScroll;
      uniform vec3 uSunDir;
      uniform sampler2D uMask;
      uniform float uMaskOn;
      varying vec2 vUv;
      varying float vShade;
      varying float vHeight;
      varying float vEdge;
      varying float vDist;
      varying vec3 vSunView;
      void main() {
        // Painted structure map: one texel row per tile row, repeating with
        // the tile. A puff whose cut-off is above the painted value is
        // dropped (pushed outside the clip volume).
        if (uMaskOn > 0.5) {
          float m = texture2D(uMask, aOffset.xz / uTile + 0.5).r;
          if (m < aKeep) {
            gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
            return;
          }
        }
        // Wrap the puff into the tile centered on the camera (GLSL mod is
        // floor-based, so negative offsets wrap correctly too).
        vec2 rel = aOffset.xz + uScroll - uCenter.xz;
        rel = mod(rel + 0.5 * uTile, uTile) - 0.5 * uTile;
        vEdge = 1.0 - smoothstep(0.3 * uTile, 0.5 * uTile, length(rel));
        float r = aRadius * uRadiusScale;
        vec3 world = vec3(uCenter.x + rel.x, uCenter.y + aOffset.y * uThickness + r * 0.35, uCenter.z + rel.y);
        vec4 mv = viewMatrix * vec4(world, 1.0);
        mv.xy += position.xy * r * 2.0;
        vUv = position.xy * 2.0;
        vShade = aShade;
        vHeight = aOffset.y;
        vDist = -mv.z;
        vSunView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uTurbidity;
      uniform float uUnderwater;
      uniform vec3 uFogColor;
      uniform vec3 uLitColor;
      uniform vec3 uShadowColor;
      uniform vec3 uSunDir;
      uniform float uShading;
      uniform float uBrightness;
      varying vec2 vUv;
      varying float vShade;
      varying float vHeight;
      varying float vEdge;
      varying float vDist;
      varying vec3 vSunView;
      void main() {
        float r2 = dot(vUv, vUv);
        if (r2 > 1.0) discard;
        // Shade the quad as the sphere it stands in for.
        vec3 nrm = vec3(vUv, sqrt(1.0 - r2));
        float lambert = clamp(dot(nrm, vSunView) * 0.5 + 0.5, 0.0, 1.0);
        // Night/dusk: dim the lit side as the sun sinks.
        float day = clamp(uSunDir.y * 3.0 + 0.6, 0.35, 1.0);
        // SKUGGNING (uShading): 0 = flat lit color, 1 = full sun shading.
        vec3 col = mix(uShadowColor, uLitColor, mix(1.0, 0.3 + 0.7 * lambert, uShading)) * day;
        // Cloud bases read darker than their sunlit crowns.
        col *= mix(1.0, mix(0.78, 1.0, vHeight) * (0.9 + 0.1 * vShade), uShading);
        col *= uBrightness;
        // Same grumlighet (turbidity) haze the flat decks get.
        float density = uTurbidity * (0.0012 + 0.006 * uUnderwater);
        float fogAmt = clamp(1.0 - exp(-vDist * density), 0.0, 0.92);
        col = mix(col, uFogColor, fogAmt);
        float alpha = pow(1.0 - r2, 1.5) * 0.85;
        alpha *= uOpacity * vEdge;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  // Puff positions come from the shader, so CPU-side bounds are meaningless.
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1;

  return { mesh, uniforms, disposeMat: () => mat.dispose() };
}
