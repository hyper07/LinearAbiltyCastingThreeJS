// A Foucault pendulum for any scene (plain three.js meshes: WebGL2 or
// WebGPU): a chrome ball on a steel wire from a brass anchor plate, swinging
// on Pendulum Lab's exact solution of θ'' = −(g/L) sin θ with its plane
// precessing at 2π sin φ per sidereal day × `earth` (physics.js). The lab's
// own TSL pendulum (box-projected probe reflections, the 8 mm wire drawn
// never thinner than 1.5 px) is tsl.js createPendulum.
import { CubeCamera, CylinderGeometry, Group, HalfFloatType, Line, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, Mesh, SphereGeometry, Vector3, WebGLCubeRenderTarget } from 'three';
import { foucaultState, LATITUDE } from './physics.js';
import { createBrassMaterial, createChromeMaterial } from './materials.js';

/**
 * anchor [x, y, z] (where the wire hangs from), height: the gap under the
 * ball at the bottom of its swing, radius of the ball, amplitude: half
 * swing (m), earth: how many times faster than the Earth the plane turns
 * (2000: a turn in about a minute at Paris), azimuth: first swing direction
 * from +x, latitude (radians), clear { halfWidth, halfLength }: room round
 * the point under the anchor (the swing shortens to fit as the plane
 * turns), delay: seconds ahead in the swing. update(t) each frame (t in s).
 * reflect: a cube camera for the ball's mirror (updateReflection(renderer,
 * scene) every few frames).
 */
export function createFoucaultPendulum({ anchor = [0, 20, 0], height = .2, radius = .5, amplitude = 3, earth = 2000, azimuth = Math.PI / 2, latitude = LATITUDE, clear = null, delay = 0, reflect = false, ballMaterial = null } = {}) {
  const group = new Group();
  group.name = 'Foucault pendulum';
  let cube = null;
  if (reflect) {
    const target = new WebGLCubeRenderTarget(256, { type: HalfFloatType });
    cube = new CubeCamera(.05, 200, target);
    group.add(cube);
  }
  const chrome = ballMaterial ?? createChromeMaterial({ envMap: cube ? cube.renderTarget.texture : null });
  const ball = new Mesh(new SphereGeometry(1, 64, 48), chrome);
  ball.name = 'Pendulum ball'; ball.castShadow = true;
  const wireGeometry = new BufferGeometry();
  wireGeometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3));
  const wire = new Line(wireGeometry, new LineBasicMaterial({ color: 0x8a8c90 }));
  wire.name = 'Pendulum wire'; wire.frustumCulled = false;
  const plate = new Mesh(new CylinderGeometry(.16, .16, .05, 32), createBrassMaterial());
  plate.position.set(anchor[0], anchor[1] + .02, anchor[2]);
  plate.name = 'Pendulum anchor';
  const chuck = new CylinderGeometry(.045, .045, .07, 24); chuck.translate(0, .015, 0);
  const collar = new Mesh(chuck, chrome);
  collar.name = 'Pendulum chuck';
  group.add(ball, wire, plate, collar);
  const top = new Vector3(...anchor), axis = new Vector3(), up = new Vector3(0, 1, 0), end = new Vector3();
  const state = { theta: 0, theta0: 0, plane: 0, period: 0, amplitude, position: new Vector3() };
  const length = () => anchor[1] - opts.height - opts.radius;
  const opts = { height, radius, amplitude, earth, azimuth, latitude, clear, delay };
  function update(t) {
    const s = foucaultState(t + opts.delay, { anchor, length: length(), radius: opts.radius, amplitude: opts.amplitude, earth: opts.earth, azimuth: opts.azimuth, latitude: opts.latitude, clear: opts.clear });
    Object.assign(state, s); state.position = new Vector3(...s.position);
    ball.position.copy(state.position); ball.scale.setScalar(opts.radius);
    axis.subVectors(state.position, top).normalize();
    end.copy(state.position).addScaledVector(axis, -opts.radius);
    const p = wire.geometry.attributes.position; p.setXYZ(0, top.x, top.y, top.z); p.setXYZ(1, end.x, end.y, end.z); p.needsUpdate = true;
    collar.position.copy(end); collar.quaternion.setFromUnitVectors(up, axis.clone().negate()); collar.scale.setScalar(opts.radius);
    if (cube) cube.position.copy(state.position);
    return state;
  }
  update(0);
  return {
    group, ball, wire, plate, collar, state, options: opts, update,
    /** The ball's mirror (with reflect: true): hides the ball, renders the cube. */
    updateReflection(renderer, scene) { if (!cube) return; ball.visible = collar.visible = false; cube.update(renderer, scene); ball.visible = collar.visible = true; },
    get period() { return state.period; }
  };
}
