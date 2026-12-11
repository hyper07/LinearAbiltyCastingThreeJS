import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from 'three/webgpu';
import { createBrass, createChrome, createSteel, thinLine } from './materials.js';
import { NAVE, derived, M, pendulumAnchor } from './cathedral.js';

// Room for a bob, as half its width across x and half its length along z.
// In the nave: between the faces of the piers' shafts, and short of the end
// walls. In the crossing: out along the transept arms to short of their
// end walls, and across them short of the crossing piers and the choir
// gate, which also keeps it off the transepts' piers.
export const NAVE_CLEAR = { halfWidth: NAVE.pierAxis - NAVE.pier - NAVE.colonnette - .3, halfLength: derived.length / 2 - 3 };
export const CROSSING_CLEAR = { halfWidth: 4 * M - 1.5, halfLength: 5.8 };
// The crossing's pendulum starts along the transepts, a quarter of a swing
// ahead of the nave's (main.js).
export const CROSSING_SWING = { azimuth: 0, clear: CROSSING_CLEAR, delay: 2.8 };

// The pure maths (the exact swing, the precession, the loop) lives in
// src/shared/gothic/physics.js, for reuse and for node; re-exported here.
import { GRAVITY, LATITUDE, SIDEREAL_DAY, ellipticK, jacobiSn, pendulumState, loopTimingFor, reach } from '../gothic/physics.js';
export { GRAVITY, LATITUDE, SIDEREAL_DAY, ellipticK, jacobiSn, pendulumState, reach };

// The tour (`period` seconds round) and both pendulums as one loop
// (physics.js, loopTimingFor). Both pendulums hang at the same height, so
// they share the swing. Each swing must be whole at the loop point, or its
// period there would differ: the crossing's is cut short along the choir,
// but at the loop point it swings along the transepts.
export function loopTiming(period, { radius, height, amplitude, earth }) {
  return loopTimingFor(period, { length: pendulumAnchor()[1] - height - radius, amplitude, earth });
}

export function bobPosition(anchor, length, theta, plane, target = new Vector3()) {
  const s = Math.sin(theta) * length;
  return target.set(anchor[0] + Math.cos(plane) * s, anchor[1] - Math.cos(theta) * length, anchor[2] + Math.sin(plane) * s);
}

// The wire: 8 mm, drawn as a thin line (materials.js), shaded from the side
// facing the camera: turned to catch the sun wherever it could, the whole
// length of it shone white from the vault to the ball.
const WIRE_RADIUS = .004;

// The bob: a polished chrome ball on a steel wire, mirroring the nave as it
// swings: the reflection probe, box-projected from wherever the ball is
// (materials.js), so it shows the building sliding past. `azimuth`: the
// direction it first swings in, from x; `clear`: its room; `delay`: how far
// ahead in its swing it runs (two side by side would swing in step).
export function createPendulum(anchor, settings, { azimuth = Math.PI / 2, clear = NAVE_CLEAR, delay = 0 } = {}) {
  const group = new Group();
  const ball = new Mesh(new SphereGeometry(1, 128, 96), createChrome());
  ball.name = 'Pendulum ball';
  const steel = thinLine(createSteel(), { radius: WIRE_RADIUS, dull: .6 });
  const wire = new Mesh(new CylinderGeometry(WIRE_RADIUS, WIRE_RADIUS, 1, 8, 1, true), steel);
  wire.name = 'Pendulum wire';
  const plate = new Mesh(new CylinderGeometry(.16, .16, .05, 32), createBrass());
  plate.position.set(anchor[0], anchor[1] + .02, anchor[2]);
  plate.name = 'Pendulum anchor';
  // The chuck that holds the wire: a plain short cylinder of the ball's
  // chrome, sunk a little into its top. In parts of the ball's radius, along
  // the wire.
  const chuck = new CylinderGeometry(.045, .045, .07, 32);
  chuck.translate(0, .015, 0);
  const collar = new Mesh(chuck, ball.material);
  collar.name = 'Pendulum chuck';
  group.add(ball, wire, plate, collar);

  const position = new Vector3(), top = new Vector3(...anchor), axis = new Vector3(), up = new Vector3(0, 1, 0);
  const state = { theta: 0, theta0: 0, plane: 0, period: 0, position, axis };

  function update(now) {
    const time = now + delay;
    const radius = settings.radius;
    // settings.height is the gap under the ball at the bottom of the swing.
    const length = anchor[1] - settings.height - radius;
    // With the plane turning, the swing is limited to what fits between the
    // piers in its current direction.
    const plane = azimuth - 2 * Math.PI * Math.sin(LATITUDE) / SIDEREAL_DAY * settings.earth * time;
    const amplitude = Math.min(settings.amplitude, reach(plane, clear.halfWidth - radius, clear.halfLength - radius));
    Object.assign(state, pendulumState(time, { length, amplitude, earth: settings.earth, azimuth }));
    bobPosition(anchor, length, state.theta, state.plane, position);
    axis.subVectors(position, top).normalize();
    ball.position.copy(position);
    ball.scale.setScalar(radius);
    const wireEnd = position.clone().addScaledVector(axis, -radius);
    wire.position.addVectors(wireEnd, top).multiplyScalar(.5);
    wire.scale.set(1, wireEnd.distanceTo(top), 1);
    wire.quaternion.setFromUnitVectors(up, axis.clone().negate());
    collar.position.copy(wireEnd);
    collar.quaternion.copy(wire.quaternion);
    collar.scale.setScalar(radius);
  }

  update(0);
  return { group, ball, wire, plate, collar, state, update };
}
