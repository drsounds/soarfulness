// AVFYRA: fire a rocket by hand. The HUD button and the FIRE row in the
// panel call fireFirework(); the running FireworksRuntime listens and
// launches on its next frame. There is no cooldown: every press is a rocket.

type Listener = () => void;

const listeners = new Set<Listener>();

/** Launches one rocket now (on the next rendered frame). */
export function fireFirework() {
  for (const l of listeners) l();
}

/** Subscribes to manual fire presses; returns the unsubscribe. */
export function onFireFirework(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
