/**
 * The helmsman: polyfork's rigged Pirate Deckhand (CC BY 4.0, Idle/Walk/Run in
 * the GLB), recoloured to the boat (teal hoops, mustard sash), seated on the
 * port side at the tiller. The GLB's Idle keeps the upper body breathing;
 * after it each frame we pose by hand, in the character's own frame: thighs
 * forward and knees bent (seated), the right hand down on the tiller, a lean
 * into turns, the head turned toward the next lighthouse, and a two-armed
 * cheer when a light comes on. Everything works offline (no clip module).
 */
import * as THREE from 'three';
import { loadModel } from '../polyfork/index.js';
import { toonifyModel, remapVertexColors } from '../toonsea/toon.js';

export const SAILOR_ID = 'pirate-deckhand-98a6e7';

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/**
 * @param {object} boat  createSailboat() result (with a model hull)
 * @param {object} hull  makeHull() result
 */
export async function createSailor(boat, hull) {
  const m = await loadModel(SAILOR_ID, { height: 1.72 });
  const root = m.object;
  root.traverse((o) => o.isMesh && (o.geometry = o.geometry.clone()));
  remapVertexColors(root, [['#2c3954', '#2d5f63'], ['#b0392e', '#e2a72e'], ['#8a2e2e', '#b5781f']], 0.1);
  toonifyModel(root, { rim: 0.25 });
  root.traverse((o) => {
    if (o.isMesh) o.frustumCulled = false;
  });
  // seated on the port side of the stern sheets, facing the bow (the boat's -Z)
  const seatY = hull.gunwale - 0.52;
  const holder = new THREE.Group();
  holder.position.set(-0.48, seatY - 0.93, hull.length / 2 - 1.15);
  holder.rotation.y = Math.PI;
  holder.add(root);
  boat.body.add(holder);
  m.play('Idle', 0);

  const bones = {};
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  // bones the Idle clip doesn't drive would keep our turns frame after frame: reset them to rest first
  const TOUCHED = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'Spine', 'Spine1', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'];
  const rest = new Map(TOUCHED.filter((n) => bones[n]).map((n) => [n, bones[n].quaternion.clone()]));
  const rootQ = new THREE.Quaternion();
  const pq = new THREE.Quaternion();
  const r = new THREE.Quaternion();
  /** Rotate a bone by `angle` about an axis given in the character's frame (+Z forward, +Y up, +X its left). */
  function turn(name, axis, angle) {
    const b = bones[name];
    if (!b || !angle) return;
    b.parent.updateWorldMatrix(true, false);
    root.getWorldQuaternion(rootQ);
    b.parent.getWorldQuaternion(pq);
    pq.premultiply(rootQ.invert()); // parent in the character's frame
    r.setFromAxisAngle(axis, angle);
    // q_local' = P^-1 · R · P · q_local
    b.quaternion.premultiply(pq.clone().invert().multiply(r).multiply(pq));
  }

  let cheer = 0;
  let lean = 0;
  let look = 0;
  return {
    object: holder,
    model: m,
    /** A two-armed cheer for a lighthouse coming on. */
    cheer() {
      cheer = 1.8;
    },
    /**
     * @param {number} dt
     * @param {object} s { steer -1..1, bearing: rad to the target relative to the bow (+ = starboard) }
     */
    update(dt, { steer = 0, bearing = 0 } = {}) {
      for (const [n, q] of rest) bones[n].quaternion.copy(q);
      m.update(dt);
      lean += (steer - lean) * Math.min(1, dt * 3);
      look += (Math.max(-1.1, Math.min(1.1, bearing)) - look) * Math.min(1, dt * 2);
      cheer = Math.max(0, cheer - dt);
      // seated: thighs forward, shins down again
      for (const side of ['Left', 'Right']) {
        turn(`${side}UpLeg`, X, -1.45);
        turn(`${side}Leg`, X, 1.5);
      }
      // lean into the turn, a slight hunch over the tiller
      turn('Spine', Z, lean * 0.18);
      turn('Spine1', X, 0.12);
      // head toward the next light (starboard is the character's -X side, i.e. a turn about -Y)
      turn('Neck', Y, -look * 0.5);
      turn('Head', Y, -look * 0.45);
      if (cheer > 0) {
        const k = Math.sin(Math.min(1, cheer / 1.8) * Math.PI);
        const wave = Math.sin(cheer * 14) * 0.25;
        turn('LeftArm', Z, (2.3 + wave) * k);
        turn('RightArm', Z, -(2.3 - wave) * k);
      } else {
        // right hand down and inboard to the tiller (the tiller is on the centreline, to his right)
        turn('RightArm', X, -0.55);
        turn('RightArm', Z, 0.18);
        turn('RightForeArm', X, -0.55);
        turn('LeftArm', X, -0.25);
        turn('LeftForeArm', X, -0.9);
      }
    }
  };
}
