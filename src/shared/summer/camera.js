/**
 * The follow camera: a damped orbit around the player's head, like the demo's.
 * Drag to swing round, wheel to dolly in and out; while the player walks and
 * the pointer has been still for a moment, the yaw eases back behind them so
 * the road stays in view. No collisions — the village is open enough.
 */
import * as THREE from 'three';

export function createFollowCamera(camera, dom) {
  let yaw = 0;            // 0 puts the camera behind a player facing -z
  let pitch = 0.34;
  let dist = 4.8;
  let dragging = false;
  let lastDragAt = -10;
  let lastX = 0, lastY = 0;
  const target = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();

  dom.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    dom.setPointerCapture(e.pointerId);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.006;
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.004, 0.06, 1.1);
    lastX = e.clientX;
    lastY = e.clientY;
    lastDragAt = performance.now() / 1000;
  });
  const release = (e) => {
    dragging = false;
    if (dom.hasPointerCapture?.(e.pointerId)) dom.releasePointerCapture(e.pointerId);
  };
  dom.addEventListener('pointerup', release);
  dom.addEventListener('pointercancel', release);
  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    dist = THREE.MathUtils.clamp(dist * Math.exp(e.deltaY * 0.0011), 2.4, 10);
  }, { passive: false });

  function update(dt, t, playerPos, heading, moving) {
    // ease back behind the walker once the pointer rests
    if (moving && t - lastDragAt > 1.4) {
      const want = heading + Math.PI;
      let diff = want - yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yaw += diff * Math.min(1, dt * 1.6);
    }
    target.set(playerPos.x, playerPos.y + 1.15, playerPos.z);
    const cp = Math.cos(pitch);
    desired.set(
      target.x + Math.sin(yaw) * cp * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * cp * dist,
    );
    desired.y = Math.max(desired.y, 0.6);
    const k = 1 - Math.exp(-dt * 7);
    camera.position.lerp(desired, k);
    look.lerp(target, 1 - Math.exp(-dt * 12));
    camera.lookAt(look);
  }

  // seed the look-at so the first frame is not a swing from the origin
  look.set(0, 1.15, 0);
  return { update };
}