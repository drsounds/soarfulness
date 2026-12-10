import * as THREE from "three";

type Node = {
  box: THREE.Box3;
  start: number;
  end: number;
  left?: Node;
  right?: Node;
};

const RADIUS = 0.3;
const MAX_STEPS = 128;
const DEBUG_TRIANGLES = 1000;

/** Static glTF triangles in the scene's initial world space, in a compact BVH.
 * The scene root may translate (manifest bob) without rebuilding the tree.
 */
export class SceneCollision {
  private readonly vertices: Float32Array;
  private readonly indices: Uint32Array;
  private readonly tree: Node | null;
  private readonly origin = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly triangle = new THREE.Triangle();
  private readonly closest = new THREE.Vector3();
  private readonly delta = new THREE.Vector3();
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), RADIUS);
  private readonly debugGeometry = new THREE.BufferGeometry();
  private readonly debugMaterial = new THREE.LineBasicMaterial({
    color: 0xff5522,
    depthTest: false,
  });
  private readonly debugLines: THREE.LineSegments;
  private readonly debugData = new Float32Array(DEBUG_TRIANGLES * 18);
  private readonly root: THREE.Object3D;
  private previous: THREE.Vector3 | null = null;

  constructor(root: THREE.Object3D, scene: THREE.Scene) {
    this.root = root;
    root.updateWorldMatrix(true, true);
    root.getWorldPosition(this.origin);
    const data: number[] = [];
    const triangle = new THREE.Triangle();
    const points = [triangle.a, triangle.b, triangle.c];
    const instance = new THREE.Matrix4();
    const matrix = new THREE.Matrix4();
    root.traverseVisible((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
      const geometry = mesh.geometry;
      const position = geometry.getAttribute("position");
      const index = geometry.getIndex();
      const count = index?.count ?? position.count;
      const instances = (mesh as THREE.InstancedMesh).isInstancedMesh
        ? (mesh as THREE.InstancedMesh).count
        : 1;
      for (let n = 0; n < instances; n++) {
        matrix.copy(mesh.matrixWorld);
        if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
          (mesh as THREE.InstancedMesh).getMatrixAt(n, instance);
          matrix.multiply(instance);
        }
        for (let i = 0; i + 2 < count; i += 3) {
          for (let j = 0; j < 3; j++) {
            points[j]
              .fromBufferAttribute(position, index ? index.getX(i + j) : i + j)
              .applyMatrix4(matrix);
          }
          const area = triangle.getArea();
          if (!Number.isFinite(area) || area < 1e-12) continue;
          for (const point of points) data.push(point.x, point.y, point.z);
        }
      }
    });
    this.vertices = new Float32Array(data);
    this.indices = Uint32Array.from({ length: data.length / 9 }, (_, i) => i);
    this.tree = this.indices.length ? this.build(0, this.indices.length) : null;
    this.debugGeometry.setAttribute("position", new THREE.BufferAttribute(this.debugData, 3));
    this.debugGeometry.setDrawRange(0, 0);
    this.debugLines = new THREE.LineSegments(this.debugGeometry, this.debugMaterial);
    this.debugLines.frustumCulled = false;
    this.debugLines.renderOrder = 999;
    scene.add(this.debugLines);
  }

  private build(start: number, end: number): Node {
    const box = new THREE.Box3();
    const centers = new THREE.Box3();
    const point = new THREE.Vector3();
    for (let i = start; i < end; i++) {
      const p = this.indices[i] * 9;
      for (let j = 0; j < 9; j += 3) box.expandByPoint(point.fromArray(this.vertices, p + j));
      centers.expandByPoint(
        point.set(
          (this.vertices[p] + this.vertices[p + 3] + this.vertices[p + 6]) / 3,
          (this.vertices[p + 1] + this.vertices[p + 4] + this.vertices[p + 7]) / 3,
          (this.vertices[p + 2] + this.vertices[p + 5] + this.vertices[p + 8]) / 3,
        ),
      );
    }
    const node: Node = { box, start, end };
    if (end - start <= 16) return node;
    const size = centers.getSize(point);
    const axis = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
    const mid = (centers.min.getComponent(axis) + centers.max.getComponent(axis)) / 2;
    let a = start,
      b = end - 1;
    while (a <= b) {
      const p = this.indices[a] * 9 + axis;
      if ((this.vertices[p] + this.vertices[p + 3] + this.vertices[p + 6]) / 3 < mid) a++;
      else {
        const swap = this.indices[a];
        this.indices[a] = this.indices[b];
        this.indices[b--] = swap;
      }
    }
    if (a === start || a === end) a = start + Math.floor((end - start) / 2);
    node.left = this.build(start, a);
    node.right = this.build(a, end);
    return node;
  }

  reset() {
    this.previous = null;
  }

  private visit(node: Node, sphere: THREE.Sphere, fn: (index: number) => void) {
    if (!node.box.intersectsSphere(sphere)) return;
    if (node.left && node.right) {
      this.visit(node.left, sphere, fn);
      this.visit(node.right, sphere, fn);
    } else {
      for (let i = node.start; i < node.end; i++) fn(this.indices[i]);
    }
  }

  private readTriangle(index: number) {
    const p = index * 9;
    this.triangle.a.fromArray(this.vertices, p);
    this.triangle.b.fromArray(this.vertices, p + 3);
    this.triangle.c.fromArray(this.vertices, p + 6);
  }

  /** Correct the requested world-space camera position in place. */
  move(target: THREE.Vector3, enabled: boolean, debug: boolean) {
    this.root.getWorldPosition(this.offset).sub(this.origin);
    this.debugLines.position.copy(this.offset);
    this.debugLines.visible = debug;
    if (!this.tree) {
      this.previous = null;
      this.debugGeometry.setDrawRange(0, 0);
      return;
    }
    const end = target.clone().sub(this.offset);
    if (!enabled) this.previous = null;
    const start = this.previous ? this.previous.clone().sub(this.offset) : end.clone();
    const movement = end.clone().sub(start);
    const steps = Math.min(MAX_STEPS, Math.max(1, Math.ceil(movement.length() / (RADIUS * 0.5))));
    // Bound the travel instead of tunnelling when a frame is exceptionally long.
    movement.clampLength(0, MAX_STEPS * RADIUS * 0.5).multiplyScalar(1 / steps);
    const current = start.clone();
    for (let step = 0; enabled && step < steps; step++) {
      current.add(movement);
      for (let pass = 0; pass < 3; pass++) {
        this.sphere.center.copy(current);
        this.visit(this.tree, this.sphere, (index) => {
          this.readTriangle(index);
          this.triangle.closestPointToPoint(current, this.closest);
          this.delta.subVectors(current, this.closest);
          const distance = this.delta.length();
          if (distance >= RADIUS) return;
          if (distance < 1e-8) {
            this.triangle.getNormal(this.delta);
            if (this.delta.dot(movement) > 0) this.delta.negate();
          } else this.delta.multiplyScalar(1 / distance);
          current.addScaledVector(this.delta, RADIUS - distance + 1e-5);
          this.sphere.center.copy(current);
        });
      }
    }
    if (enabled) {
      target.copy(current).add(this.offset);
      this.previous = target.clone();
    }
    if (debug) {
      let n = 0;
      this.sphere.center.copy(current);
      this.sphere.radius = 5;
      this.visit(this.tree, this.sphere, (index) => {
        if (n >= DEBUG_TRIANGLES) return;
        this.readTriangle(index);
        const { a, b, c } = this.triangle;
        let p = n * 18;
        for (const v of [a, b, b, c, c, a]) {
          this.debugData[p++] = v.x;
          this.debugData[p++] = v.y;
          this.debugData[p++] = v.z;
        }
        n++;
      });
      this.sphere.radius = RADIUS;
      this.debugGeometry.setDrawRange(0, n * 6);
      this.debugGeometry.attributes.position.needsUpdate = true;
    } else this.debugGeometry.setDrawRange(0, 0);
  }

  dispose() {
    this.debugLines.removeFromParent();
    this.debugGeometry.dispose();
    this.debugMaterial.dispose();
  }
}
