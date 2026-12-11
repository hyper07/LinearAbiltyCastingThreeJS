// The camera: an orbit around a target that eases toward a goal, plus the
// tools to see the whole case on any window. "Whole view" fits every corner
// of the case (frame, finials and plinth) into the part of the window the
// panels leave free, then centres it there. Named views fly to the cabin, the
// falls, the lake, the front cut and the top. The pad and the keys nudge the
// goal (rotate, tilt, zoom, pan) for as long as they are held.

import * as THREE from 'three';
import { CASE } from './case.js';
import { CABIN, FALLS, LAKE, CAVE, MARSH, caveFloor, heightAt } from './world.js';

// the case's outer box, with the plinth below and the finials above
// the island and its sky: the case and plinth are hidden, so fit the land, its cut
// sides and the cloud layer
const BOX = {
  x: CASE.X + 0.2, z: CASE.Z + 0.2,
  y0: CASE.BOTTOM - 0.3, y1: CASE.TOP - 1.5,
};
const CORNERS = [];
for (const x of [-BOX.x, BOX.x]) for (const y of [BOX.y0, BOX.y1]) for (const z of [-BOX.z, BOX.z]) CORNERS.push(new THREE.Vector3(x, y, z));

export const MIN_DIST = 24;

export function createCameraRig(camera) {
  const orbit = { yaw: 0.38, pitch: 0.36, dist: 118, target: new THREE.Vector3(0, 10, 0) };
  const goal = { yaw: orbit.yaw, pitch: orbit.pitch, dist: orbit.dist, target: orbit.target.clone() };
  const probe = new THREE.PerspectiveCamera();
  const v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  let maxDist = 200;
  let view = 'whole';

  function place(cam, o) {
    cam.position.set(
      o.target.x + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist,
      o.target.y + Math.sin(o.pitch) * o.dist,
      o.target.z + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist,
    );
    cam.lookAt(o.target);
    cam.updateMatrixWorld(true);
  }

  // The free part of the window in NDC: what the panels on the page leave
  // over (measured, so it holds on any window and when the controls hide).
  function safeArea() {
    const h = Math.max(1, innerHeight), w = Math.max(1, innerWidth);
    let top = 12, bottom = h - 12, rightPx = w - 12;
    if (!document.body.classList.contains('bare')) {
      const rect = (sel) => { const el = document.querySelector(sel); if (!el || el.hidden) return null; const r = el.getBoundingClientRect(); return r.width ? r : null; };
      for (const sel of ['header', '#readout', '#actions']) { const r = rect(sel); if (r && r.bottom < h * 0.4) top = Math.max(top, r.bottom + 10); }
      for (const sel of ['#dock', '#time', '#climate']) { const r = rect(sel); if (r && r.top > h * 0.45) bottom = Math.min(bottom, r.top - 8); }
      const pad = rect('#campad .cp-grid');
      if (pad && w > 900) rightPx = Math.min(rightPx, pad.left - 6);
    }
    if (bottom - top < h * 0.42) { const c = (top + bottom) / 2; top = c - h * 0.21; bottom = c + h * 0.21; }
    return { x0: -1 + 24 / w, x1: (2 * rightPx) / w - 1, y0: 1 - (2 * bottom) / h, y1: 1 - (2 * top) / h };
  }

  function bounds(o) {
    probe.fov = camera.fov; probe.aspect = camera.aspect; probe.near = camera.near; probe.far = camera.far;
    probe.updateProjectionMatrix();
    place(probe, o);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of CORNERS) {
      v.copy(c).project(probe);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    return { x0, x1, y0, y1 };
  }

  /** A goal (yaw, pitch → dist, target) that shows the whole case in the free area. */
  function fit(yaw, pitch) {
    const S = safeArea();
    const o = { yaw, pitch, dist: 120, target: new THREE.Vector3(0, (BOX.y0 + BOX.y1) * 0.42, 0) };
    for (let pass = 0; pass < 4; pass++) {
      // the distance where the projected box spans just fit the free area
      let lo = 30, hi = 600;
      for (let i = 0; i < 28; i++) {
        o.dist = (lo + hi) / 2;
        const b = bounds(o);
        const fits = b.x1 - b.x0 <= S.x1 - S.x0 && b.y1 - b.y0 <= S.y1 - S.y0;
        if (fits) hi = o.dist; else lo = o.dist;
      }
      o.dist = hi;
      // then slide the target so the box sits in the middle of the free area
      const b = bounds(o);
      const mx = (b.x0 + b.x1) / 2 - (S.x0 + S.x1) / 2, my = (b.y0 + b.y1) / 2 - (S.y0 + S.y1) / 2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * o.dist;
      right.setFromMatrixColumn(probe.matrixWorld, 0);
      up.setFromMatrixColumn(probe.matrixWorld, 1);
      o.target.addScaledVector(right, mx * halfH * camera.aspect).addScaledVector(up, my * halfH);
    }
    return o;
  }

  const ground = (x, z, lift) => Math.max(heightAt(x, z), 1.25) + lift;
  const VIEWS = {
    whole: () => fit(0.38, 0.36),
    front: () => fit(0.0, 0.1),
    top: () => fit(0.0, 1.32),
    back: () => fit(Math.PI + 0.3, 0.34),
    cabin: () => ({ yaw: 0.62, pitch: 0.26, dist: 40, target: new THREE.Vector3(CABIN.x + 1.5, ground(CABIN.x, CABIN.z, 2.2), CABIN.z) }),
    falls: () => ({ yaw: 0.12, pitch: 0.2, dist: 44, target: new THREE.Vector3(FALLS.x, 6.2, (FALLS.zTop + FALLS.zFoot) / 2) }),
    lake: () => ({ yaw: 0.3, pitch: 0.38, dist: 46, target: new THREE.Vector3(LAKE.x, LAKE.y + 1, LAKE.z - 1.5) }),
    cave: () => ({ yaw: CAVE.dir + 0.25, pitch: 0.2, dist: 30, target: new THREE.Vector3(CAVE.x + Math.sin(CAVE.dir) * 2, caveFloor() + 1.6, CAVE.z + Math.cos(CAVE.dir) * 2) }),
    marsh: () => ({ yaw: 0.2, pitch: 0.32, dist: 34, target: new THREE.Vector3(MARSH.x, MARSH.y + 1, MARSH.z) }),
  };

  function setView(name, snap = false) {
    const o = (VIEWS[name] || VIEWS.whole)();
    view = name;
    maxDist = Math.max(fit(goal.yaw, goal.pitch).dist, fit(0.38, 0.36).dist) * 1.3;
    // turn the short way round
    const turn = Math.atan2(Math.sin(o.yaw - goal.yaw), Math.cos(o.yaw - goal.yaw));
    goal.yaw += turn;
    goal.pitch = o.pitch; goal.dist = o.dist; goal.target.copy(o.target);
    if (snap) { orbit.yaw = goal.yaw; orbit.pitch = goal.pitch; orbit.dist = goal.dist; orbit.target.copy(goal.target); }
  }

  function clampGoal() {
    goal.pitch = THREE.MathUtils.clamp(goal.pitch, 0.04, 1.38);
    goal.dist = THREE.MathUtils.clamp(goal.dist, MIN_DIST, maxDist);
    goal.target.set(
      THREE.MathUtils.clamp(goal.target.x, -CASE.X, CASE.X),
      THREE.MathUtils.clamp(goal.target.y, CASE.BOTTOM, CASE.TOP - 4),
      THREE.MathUtils.clamp(goal.target.z, -CASE.Z, CASE.Z),
    );
  }

  // continuous moves while a button or key is held: rates per second
  const held = new Map();
  function hold(id, on) { if (on) held.set(id, true); else held.delete(id); }

  return {
    orbit, goal,
    get view() { return view; },
    setView, fit, clampGoal,
    /** The user took over: refits stop following the window. */
    manual() { view = 'manual'; },
    rotate(a) { goal.yaw += a; view = 'manual'; },
    tilt(a) { goal.pitch += a; clampGoal(); view = 'manual'; },
    zoom(f) { goal.dist *= f; clampGoal(); view = 'manual'; },
    pan(dx, dy) {
      right.setFromMatrixColumn(camera.matrixWorld, 0); right.y = 0; right.normalize();
      const fwd = new THREE.Vector3(right.z, 0, -right.x);   // away from the camera, on the ground
      const s = goal.dist * 0.5;
      goal.target.addScaledVector(right, dx * s).addScaledVector(fwd, dy * s);
      clampGoal(); view = 'manual';
    },
    hold,
    get holding() { return held.size > 0; },
    /** Refit after a resize when a fitted view is showing. */
    resize() {
      maxDist = fit(0.38, 0.36).dist * 1.3;
      if (['whole', 'front', 'top', 'back'].includes(view)) setView(view, false);
    },
    step(dt) {
      const r = dt;
      if (held.has('left')) this.rotate(0.9 * r);
      if (held.has('right')) this.rotate(-0.9 * r);
      if (held.has('up')) this.tilt(0.6 * r);
      if (held.has('down')) this.tilt(-0.6 * r);
      if (held.has('in')) this.zoom(Math.exp(-1.1 * r));
      if (held.has('out')) this.zoom(Math.exp(1.1 * r));
      if (held.has('panL')) this.pan(-0.6 * r, 0);
      if (held.has('panR')) this.pan(0.6 * r, 0);
      if (held.has('panF')) this.pan(0, 0.6 * r);
      if (held.has('panB')) this.pan(0, -0.6 * r);
      const k = Math.min(1, dt * 6);
      orbit.yaw += (goal.yaw - orbit.yaw) * k;
      orbit.pitch += (goal.pitch - orbit.pitch) * k;
      orbit.dist += (goal.dist - orbit.dist) * k;
      orbit.target.lerp(goal.target, k);
      place(camera, orbit);
    },
    get maxDist() { return maxDist; },
  };
}
