// Camera tours and the walk viewer, from Pendulum Lab's viewer.js: a closed
// centripetal Catmull-Rom through the stops at a steady walk, the view the
// direction to each stop's look point averaged over ±4 s (Gaussian, σ 1.6 s)
// so the camera eases its turns; the walker: drag to look, W A S D / arrows,
// Shift faster, Q / E rise and sink, pinch zoom, kept on the plan's floor
// and out of the piers, R back to the tour.
import { createTourPath, createViewer, TOUR_PERIOD, tourPose } from '../pendulum/viewer.js';

export { TOUR_PERIOD as AMIENS_TOUR_PERIOD, tourPose as amiensTourPose };

/**
 * waypoints: [[[x, y, z] position, [x, y, z] look-at], …] (a loop). speed
 * m/s (1.05). Returns { period (s), pose(t) → { position, look },
 * nearestTime(point), apply(camera, t) }.
 */
export function createCameraTour(waypoints, { speed = 1.05, lookWindow = 4, lookTaps = 17, lookSigma = 1.6 } = {}) {
  if (!Array.isArray(waypoints) || waypoints.length < 3) throw new Error('createCameraTour: give at least three [position, look] stops');
  const tour = createTourPath(waypoints, { speed, lookWindow, lookTaps, lookSigma });
  const pose = { position: null, look: null };
  return {
    ...tour,
    apply(camera, t) { const p = tour.pose(t); camera.position.copy(p.position); camera.lookAt(p.look); Object.assign(pose, p); return p; }
  };
}

/**
 * A tour of a building from createCathedral(): down the middle at eye
 * height, past each pendulum anchor, up into the apse, back along an aisle.
 */
export function cathedralWaypoints(cathedral, { eye = 1.65 } = {}) {
  const b = cathedral.bounds, z0 = b.min.z + 3, z1 = b.max.z - 4, mid = (b.min.x + b.max.x) / 2, side = (b.max.x - b.min.x) * .28;
  const up = cathedral.crown * .35;
  return [
    [[mid, eye, z0], [mid, up * .6, z1]],
    [[mid + side * .5, eye + .5, z0 + (z1 - z0) * .3], [mid, up, z1]],
    [[mid, up * .5, z0 + (z1 - z0) * .62], [mid, cathedral.crown * .8, z1]],
    [[mid - side * .3, eye + 1, z1 - 2], [mid, up, z0]],
    [[mid - side, eye, z0 + (z1 - z0) * .45], [mid + side, up * .5, z0 + (z1 - z0) * .3]],
    [[mid - side * .4, eye + .4, z0 + 1.5], [mid, up * .5, z1]]
  ];
}

/**
 * The walk viewer on a building: createViewer with that building's tour,
 * floor plan (walkable, piers) and heights. options: tour (createCameraTour
 * result), plan ({ walkable, piers }), ceiling, pierHeight, tourRate, start
 * in the tour (true). update(dt, advance) each frame; reset() back to the tour.
 */
export function createWalkViewer(camera, canvas, { tour, plan = { walkable: [], piers: [] }, ceiling = 40, pierHeight = 15, tourRate = 1, start = true } = {}) {
  return createViewer(camera, canvas, { plan, tour: start, tourRate, path: tour, ceiling, pierHeight });
}
