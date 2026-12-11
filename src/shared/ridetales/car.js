/**
 * The car — arcade handling lifted from this repo's racing kit (src/shared/
 * racing/car.js: forward/lateral split, a lateral grip that eats the sideways
 * speed, the handbrake oversteering into drifts, drift chains feeding nitro,
 * six fake gears for the tach) with one change: `onRoad` comes from the
 * distance to Ride Tales' road spline instead of a circuit's frame, so the
 * same maths runs on the island's open world. `createCar()` builds the
 * reference's yellow car — body, cabin, steering and spinning wheels, light
 * bars — in lambert flats, the style of the site.
 */
import * as THREE from 'three';
import { ROAD_HALF } from './terrain.js';

/** Tuning, in metres and seconds. Top speed ~150 km/h. */
export const CAR = {
  topSpeed: 42,
  engine: 13,
  nitroBoost: 1.5,
  brake: 22,
  reverse: 6,
  drag: 0.0042,
  roll: 0.05,
  steerMax: 2.0,
  gripDry: 7.0,
  gripGrass: 2.4,
  gripDrift: 1.4,
  latMax: 26,
};

/**
 * One physics step. `input` = { throttle, brake, steer, drift, nitro };
 * `state` = { x, z, heading, vx, vz, nitro, driftScore, chain, chainT,
 * topSpeed, offTrack, km }. Mutates state and returns telemetry for the HUD
 * and the sound: { speed, rpm, gear, slip, drifting, offTrack, onRoad }.
 */
export function stepCar(state, input, dt, roadDist) {
  const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
  const lx = fz, lz = -fx; // left of travel
  let vF = state.vx * fx + state.vz * fz;
  let vL = state.vx * lx + state.vz * lz;

  const onRoad = roadDist <= ROAD_HALF + 0.6;
  const grip = input.drift ? CAR.gripDrift : (onRoad ? CAR.gripDry : CAR.gripGrass);

  const boosting = input.nitro && state.nitro > 0.01;
  const power = CAR.engine * (boosting ? CAR.nitroBoost : 1);
  if (input.throttle > 0 && vF < CAR.topSpeed) vF += power * input.throttle * dt;
  if (input.brake > 0) {
    vF -= input.brake * CAR.brake * dt * (vF > 0.5 ? 1 : 0.4);
    if (vF < -CAR.reverse) vF = -CAR.reverse;
  }
  vF -= vF * Math.abs(vF) * CAR.drag * dt;
  vF -= vF * CAR.roll * dt * (onRoad ? 1 : 3.2);
  if (!input.throttle && !input.brake && Math.abs(vF) < 0.4) vF = 0;

  // Steering: authority falls away with speed, and the handbrake oversteers.
  const speedK = Math.min(1, Math.abs(vF) / 7) / (1 + Math.abs(vF) / 34);
  state.heading += input.steer * CAR.steerMax * speedK * (input.drift ? 1.4 : 1) * dt * Math.sign(vF || 1);

  // Lateral grip eats the sideways speed, up to a force ceiling.
  const eat = Math.min(Math.abs(vL), grip * Math.abs(vL) * dt + CAR.latMax * dt * (onRoad ? 1 : 0.7));
  vL -= Math.sign(vL) * eat;

  state.vx = fx * vF + lx * vL;
  state.vz = fz * vF + lz * vL;
  state.x += state.vx * dt;
  state.z += state.vz * dt;
  state.km += Math.hypot(state.vx, state.vz) * dt / 1000;
  state.offTrack = !onRoad;

  // The island's edge: push back and scrub speed, like the tyre walls.
  const edge = 192;
  for (const axis of ['x', 'z']) {
    const over = Math.abs(state[axis]) - edge;
    if (over > 0) {
      state[axis] -= Math.sign(state[axis]) * over;
      state.vx *= 0.72; state.vz *= 0.72;
    }
  }

  const speed = Math.hypot(state.vx, state.vz);
  const slip = speed > 1 ? Math.abs(vL) / Math.max(4, speed) : 0;
  const drifting = slip > 0.16 && speed > 9;

  if (drifting) {
    state.chainT = 0;
    state.chain += slip * speed * dt * 2.2;
    state.nitro = Math.min(1, state.nitro + slip * dt * 0.55);
  } else {
    state.chainT += dt;
    if (state.chain > 0 && state.chainT > 0.7) {
      state.driftScore += state.chain;
      state.chain = 0;
    }
  }
  if (boosting) state.nitro = Math.max(0, state.nitro - dt * 0.42);
  state.topSpeed = Math.max(state.topSpeed, speed);

  const gearF = Math.min(0.999, speed / CAR.topSpeed);
  const gear = Math.min(6, Math.floor(gearF * 6) + 1);
  const inGear = gearF * 6 - (gear - 1);
  const rpm = 0.16 + inGear * 0.84 * (input.throttle > 0 ? 1 : 0.8);
  return { speed, rpm, gear, slip, drifting, offTrack: !onRoad, onRoad, boosting };
}

/** The reference's yellow car, in flats. */
export function createCar() {
  const group = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ color: 0xf0a830 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2c30 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fc8d8 });
  const lamp = new THREE.MeshLambertMaterial({ color: 0xfff2c8, emissive: 0xa89040 });
  const tail = new THREE.MeshLambertMaterial({ color: 0xe05040, emissive: 0x802018 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 4.1), paint);
  body.position.y = 0.55;
  body.castShadow = true;
  group.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.9), glass);
  cabin.position.set(0, 1.0, -0.25);
  cabin.castShadow = true;
  group.add(cabin);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.3, 0.5), paint);
  nose.position.set(0, 0.62, 2.1);
  group.add(nose);
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.1), lamp);
    head.position.set(side * 0.55, 0.66, 2.36);
    group.add(head);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.1), tail);
    back.position.set(side * 0.55, 0.66, -2.06);
    group.add(back);
  }

  // wheels: fronts steer, all spin
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  const fronts = [];
  for (const [wx, wz, front] of [[-0.95, 1.35, true], [0.95, 1.35, true], [-0.95, -1.45, false], [0.95, -1.45, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.36, wz);
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.castShadow = true;
    pivot.add(wheel);
    group.add(pivot);
    wheels.push(wheel);
    if (front) fronts.push(pivot);
  }

  return { group, wheels, fronts };
}