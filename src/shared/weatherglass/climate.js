// The climate of the case. A season that blends continuously (0 spring →
// 4, back to spring) through a table of colours and habits; a temperature
// from the season, the hour, the clouds and the storm, falling with height
// so the peaks freeze first; humidity that follows wet ground, mist and
// storms; and a field over the land (wet, snow, mist) that rain and snow
// write into where they actually fall, that melts, dries and lifts over
// time, and that the ground and grass shaders read. It freezes the lake, the
// river and the falls, raises valley mist at dawn and dusk, decides when the
// aurora and the rainbow may show, and breathes condensation onto the glass.

import * as THREE from 'three';
import { MAP, LAKE, heightAt, waterAt } from './world.js';

export const FIELD = { W: MAP.W * 2, D: MAP.D * 2 }; // two cells per unit
const C = (r, g, b) => new THREE.Color(r, g, b);
// spring, summer, autumn, winter
const SEASONS = [
  { temp: 12, hum: 0.5, breeze: 0.3, grassA: C(0.085, 0.19, 0.04), grassB: C(0.2, 0.33, 0.07), dry: 0.1, leaf: C(0.3, 0.46, 0.13), pine: C(0.12, 0.21, 0.1), flowers: 1 },
  { temp: 24, hum: 0.42, breeze: 0.2, grassA: C(0.075, 0.16, 0.035), grassB: C(0.19, 0.29, 0.06), dry: 0.4, leaf: C(0.2, 0.34, 0.1), pine: C(0.1, 0.19, 0.09), flowers: 0.75 },
  { temp: 10, hum: 0.56, breeze: 0.45, grassA: C(0.16, 0.14, 0.05), grassB: C(0.36, 0.3, 0.1), dry: 0.85, leaf: C(0.6, 0.27, 0.06), pine: C(0.1, 0.18, 0.1), flowers: 0.12 },
  { temp: -7, hum: 0.62, breeze: 0.4, grassA: C(0.17, 0.15, 0.1), grassB: C(0.3, 0.27, 0.17), dry: 0.9, leaf: C(0.34, 0.22, 0.1), pine: C(0.09, 0.16, 0.11), flowers: 0 },
];
export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];
// a smoothstep that also runs downhill (a > b), as GLSL's does
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;

/** Leaves on the broadleaf trees through the year (0 bare → 1 full). */
function leafAmount(s) {
  if (s >= 3.55) return ss(3.55, 4.0, s) * 0.7;
  if (s < 0.3) return 0.7 + ss(0, 0.3, s) * 0.3;
  if (s < 1.55) return 1;
  if (s < 2.45) return 1 - ss(1.55, 2.45, s) * 0.88;
  return Math.max(0, 0.12 - ss(2.45, 2.8, s) * 0.12);
}

/** Paint the season's look into the uniforms: grass, leaf and pine colours, flowers,
 * how much leaf is on the trees, blossom and the autumn turn. s: 0 spring → 4. */
export function paintSeason(U, s) {
  s = ((s % 4) + 4) % 4;
  const i0 = Math.floor(s) % 4, i1 = (i0 + 1) % 4, f = ss(0, 1, s - Math.floor(s));
  const A = SEASONS[i0], B = SEASONS[i1];
  U.grassA.value.copy(A.grassA).lerp(B.grassA, f);
  U.grassB.value.copy(A.grassB).lerp(B.grassB, f);
  U.dry.value = lerp(A.dry, B.dry, f);
  U.leafCol.value.copy(A.leaf).lerp(B.leaf, f);
  U.pineCol.value.copy(A.pine).lerp(B.pine, f);
  U.flowers.value = lerp(A.flowers, B.flowers, f);
  U.leafAmount.value = leafAmount(s);
  // autumn colour: the woods turn from late summer, blaze, then drop
  if (U.autumn) U.autumn.value = ss(1.25, 1.75, s) * (1 - ss(2.5, 2.8, s));
  const bd = Math.min(Math.abs(s - 0.12), Math.abs(s - 4.12));
  U.blossom.value = Math.max(0, 1 - bd / 0.4);
}

export function createClimate(shared, panes) {
  const U = shared.uniforms;
  const N = FIELD.W * FIELD.D;
  const wet = new Float32Array(N), snow = new Float32Array(N), fog = new Float32Array(N), hcell = new Float32Array(N), water = new Uint8Array(N), valley = new Float32Array(N);
  for (let j = 0; j < FIELD.D; j++) for (let i = 0; i < FIELD.W; i++) {
    const x = MAP.X0 + (i + 0.5) / 2, z = MAP.Z0 + (j + 0.5) / 2, k = j * FIELD.W + i;
    hcell[k] = heightAt(x, z);
    water[k] = waterAt(x, z) !== null ? 1 : 0;
    valley[k] = THREE.MathUtils.clamp(1 - (hcell[k] - 1.2) / 4, 0, 1);
  }
  const texData = new Uint8Array(N * 4);
  const tex = new THREE.DataTexture(texData, FIELD.W, FIELD.D);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  U.field.value = tex;
  U.fieldBox.value.set(MAP.X0, MAP.Z0, MAP.W, MAP.D);

  const st = {
    season: 0.05, seasonTarget: 0.05, tempOffset: 0, seaTemp: 12, humidity: 0.5,
    wetAvg: 0, snowAvg: 0, fogAvg: 0, storm: 0, cloudCover: 0, rain: 0, snowfall: 0,
    lakeIce: 0, riverIce: 0, fallsIce: 0, mistMemory: 0, sinceRain: 99, rainingFor: 0,
    wind: new THREE.Vector2(0.8, 0.3), windStr: 0.3, gust: 0, breeze: 0.3,
    condensation: 0, frost: 0,
  };
  const cell = (x, z) => {
    const i = Math.floor((x - MAP.X0) * 2), j = Math.floor((z - MAP.Z0) * 2);
    return i < 0 || j < 0 || i >= FIELD.W || j >= FIELD.D ? -1 : j * FIELD.W + i;
  };
  const tempAt = (y) => st.seaTemp - 5 * (y - LAKE.y) / 5.2;
  const snowFracAt = (y) => ss(1.2, -1.2, tempAt(y));
  const precipSnow = () => ss(0.25, -0.25, st.seaTemp);

  function stamp(arr, x, z, r, amt, cap = 1) {
    const r2 = r * r;
    for (let dz = -r; dz <= r; dz += 0.5) for (let dx = -r; dx <= r; dx += 0.5) {
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      const k = cell(x + dx, z + dz);
      if (k < 0) continue;
      arr[k] = Math.min(cap, arr[k] + amt * (1 - d2 / r2));
    }
  }

  let fieldTimer = 0, condTimer = 0;
  const wipes = [];

  return {
    state: st, tempAt, snowFracAt, SEASON_NAMES,
    /** Snow lying at x, z (0 none … 1+ deep). */
    snowAt(x, z) {
      const i = Math.min(FIELD.W - 1, Math.max(0, Math.floor((x - MAP.X0) / MAP.W * FIELD.W)));
      const j = Math.min(FIELD.D - 1, Math.max(0, Math.floor((z - MAP.Z0) / MAP.D * FIELD.D)));
      return snow[j * FIELD.W + i];
    },
    sample(x, z) { const k = cell(x, z); return k < 0 ? { wet: 0, snow: 0, fog: 0 } : { wet: wet[k], snow: snow[k], fog: fog[k] }; },
    /** Precipitation landing on a disc: rain wets, snow settles (by the temperature there). */
    deposit(x, z, r, amount) {
      const sf = precipSnow();
      stamp(wet, x, z, r, amount * (1 - sf) * 0.9);
      stamp(snow, x, z, r, amount * sf * 0.16);
    },
    /** 1 when what falls is snow (thermometer below 0 °C / 32 °F), 0 when rain. */
    precipSnow,
    splatFog(x, z, r, amt) { stamp(fog, x, z, r, amt, 1.2); },
    wipe(pane, u, v) { wipes.push([pane, u, v]); },
    setSeason(s) { st.seasonTarget = ((s % 4) + 4) % 4; },
    reset() {
      st.seasonTarget = 0.05; st.tempOffset = 0; st.lakeIce = 0; st.gust = 0; st.mistMemory = 0;
      wet.fill(0); snow.fill(0); fog.fill(0);
    },
    clearFog() { fog.fill(0); st.mistMemory = 0; },
    update(dt, sky) {
      // ---- the season glides to its target, and paints the world ----
      let d = st.seasonTarget - st.season;
      if (d > 2) d -= 4; else if (d < -2) d += 4;
      const rate = (0.35 + 0.9 * Math.abs(d)) * dt;
      st.season = ((st.season + Math.sign(d) * Math.min(Math.abs(d), rate)) % 4 + 4) % 4;
      const s = st.season, i0 = Math.floor(s) % 4, i1 = (i0 + 1) % 4, f = ss(0, 1, s - Math.floor(s));
      const A = SEASONS[i0], B = SEASONS[i1];
      paintSeason(U, s);
      st.breeze = lerp(A.breeze, B.breeze, f);
      const baseHum = lerp(A.hum, B.hum, f);

      // ---- temperature and humidity ----
      const dayPhase = Math.sin((sky.time - 0.375) * Math.PI * 2);
      st.seaTemp = lerp(A.temp, B.temp, f) + 4.5 * dayPhase * (1 - 0.5 * st.cloudCover) - 4 * st.storm + st.tempOffset;
      const humTarget = baseHum + 0.25 * st.wetAvg + 0.15 * st.fogAvg + 0.2 * st.storm;
      st.humidity += (THREE.MathUtils.clamp(humTarget, 0.1, 1) - st.humidity) * Math.min(1, dt * 0.08);
      U.humidity.value = st.humidity;
      st.cold = THREE.MathUtils.clamp(-st.seaTemp / 10, 0, 1);

      // ---- wind: the season's breeze wandering, stronger in a storm, plus the player's gusts ----
      st.gust = Math.max(0, st.gust - dt * 0.18);
      const amb = st.breeze * (0.7 + 0.3 * Math.sin(sky.clock * 0.07)) + 1.6 * st.storm * 0.35;
      st.windStr += (Math.min(1.6, amb + st.gust) - st.windStr) * Math.min(1, dt * 1.5);
      if (st.gust < 0.05) { const a = Math.atan2(st.wind.y, st.wind.x) + Math.sin(sky.clock * 0.03) * dt * 0.05; st.wind.set(Math.cos(a), Math.sin(a)); }
      U.wind.value.copy(st.wind);
      U.windStr.value = st.windStr;

      // ---- ice ----
      const lakeT = tempAt(LAKE.y);
      st.lakeIce = THREE.MathUtils.clamp(st.lakeIce + (lakeT < 0 ? 0.045 : -0.06 * (1 + Math.max(0, lakeT) * 0.2 + st.rain)) * dt, 0, 1);
      st.riverIce += (ss(-0.5, -6.5, tempAt(3)) - st.riverIce) * Math.min(1, dt * 0.08);
      st.fallsIce += (ss(-2, -7.5, tempAt(7)) - st.fallsIce) * Math.min(1, dt * 0.06);
      U.ice.value = st.lakeIce;
      U.fallsFrozen.value = st.fallsIce;

      // ---- rain memory: mist after storms, the rainbow window ----
      if (st.rain > 0.15) { st.sinceRain = 0; st.rainingFor += dt; } else { st.sinceRain += dt; st.rainingFor = Math.max(0, st.rainingFor - dt * 0.5); }
      st.mistMemory = Math.max(st.storm, st.mistMemory - dt / 48);

      // ---- the ground field, a few times a second ----
      fieldTimer += dt;
      if (fieldTimer > 0.2) {
        const step = fieldTimer; fieldTimer = 0;
        const dusk = Math.max(ss(0.18, 0.25, sky.time) * (1 - ss(0.27, 0.34, sky.time)), ss(0.71, 0.76, sky.time) * (1 - ss(0.8, 0.88, sky.time)));
        const night = sky.night;
        const natural = THREE.MathUtils.clamp((st.humidity - 0.55) * 2.5, 0, 1) * Math.max(dusk, night * 0.6) * (1 - Math.min(1, st.windStr)) + st.mistMemory * 0.5;
        let ws = 0, ss_ = 0, fs = 0;
        for (let k = 0; k < N; k++) {
          const T = st.seaTemp - 5 * (hcell[k] - LAKE.y) / 5.2;
          // lying snow melts once the thermometer is above freezing (faster when warmer and in sun),
          // and the melt wets the ground; below freezing it stays
          const Tm = st.seaTemp;
          if (Tm > 0 && snow[k] > 0) { const m = Math.min(snow[k], step * (0.004 + 0.0035 * Tm) * (0.6 + sky.sun * 0.8)); snow[k] -= m; wet[k] = Math.min(1, wet[k] + m * 0.9); }
          if (snow[k] > 0.8) snow[k] = 0.8;
          // wet ground dries, faster when warm and sunny
          wet[k] = Math.max(0, wet[k] - step * (0.002 + 0.012 * sky.sun * Math.max(0, T) / 20));
          // mist relaxes toward what the hour and the valley want; wind blows it off
          const target = natural * valley[k] * 0.8;
          fog[k] += (target - fog[k]) * Math.min(1, step * (fog[k] > target ? 0.03 + st.windStr * 0.08 + sky.sun * 0.03 : 0.02));
          ws += wet[k]; ss_ += snow[k]; fs += fog[k];
          texData[k * 4] = Math.min(255, wet[k] * 255);
          texData[k * 4 + 1] = Math.min(255, snow[k] * 255);
          texData[k * 4 + 2] = Math.min(255, fog[k] * 212);
          texData[k * 4 + 3] = 255;
        }
        tex.needsUpdate = true;
        st.wetAvg = ws / N; st.snowAvg = ss_ / N; st.fogAvg = fs / N;
        U.wet.value = Math.min(1, st.wetAvg * 2.2);
        U.snow.value = Math.min(1, st.snowAvg * 2.2);
        U.frost.value = THREE.MathUtils.clamp(-st.seaTemp / 6, 0, 1) * (1 - sky.sun * 0.5);
      }

      // ---- condensation on the glass ----
      st.condensation = THREE.MathUtils.clamp((st.humidity - 0.64) * 2.6 + st.fogAvg * 1.5 + st.rain * 0.3 + st.cold * 0.35 + st.storm * 0.3 - sky.sun * 0.25, 0, 1);
      U.glassFrost.value += ((st.seaTemp < 0.5 ? THREE.MathUtils.clamp(-st.seaTemp / 6 + 0.3, 0, 1) : 0) - U.glassFrost.value) * Math.min(1, dt * 0.1);
      condTimer += dt;
      if (panes && (condTimer > 0.25 || wipes.length)) {
        const step = condTimer; condTimer = 0;
        for (const p of panes) {
          const g = p.ctx, w = p.canvas.width, h = p.canvas.height;
          // the film thickens toward the condensation level, or clears
          g.globalCompositeOperation = 'source-over';
          if (st.condensation > 0.02) {
            g.fillStyle = `rgba(255,0,0,${Math.min(0.2, step * 0.05 * st.condensation)})`;
            g.fillRect(0, 0, w, h);
          }
          if (st.condensation < 0.6) {
            g.globalCompositeOperation = 'destination-out';
            g.fillStyle = `rgba(0,0,0,${Math.min(0.3, step * 0.03 * (1 - st.condensation))})`;
            g.fillRect(0, 0, w, h);
            g.globalCompositeOperation = 'source-over';
          }
          // drips run down where the film is heavy
          if (st.condensation > 0.5 && Math.random() < step * 1.5) {
            const x = Math.random() * w, y0 = Math.random() * h * 0.5;
            g.strokeStyle = 'rgba(0,255,0,0.55)'; g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(x, y0);
            let x1 = x;
            for (let y = y0; y < h; y += 4) { x1 += (Math.random() - 0.5) * 1.2; g.lineTo(x1, y); }
            g.stroke();
          }
          p.tex.needsUpdate = true;
        }
        for (const [p, u, v] of wipes.splice(0)) {
          const g = p.ctx, w = p.canvas.width, h = p.canvas.height;
          g.globalCompositeOperation = 'destination-out';
          const r = 0.46 * 5.2 / p.w * w;
          const grd = g.createRadialGradient(u * w, (1 - v) * h, 0, u * w, (1 - v) * h, r);
          grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.75, 'rgba(0,0,0,0.9)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grd; g.beginPath(); g.arc(u * w, (1 - v) * h, r, 0, Math.PI * 2); g.fill();
          g.globalCompositeOperation = 'source-over';
          p.tex.needsUpdate = true;
        }
      }

      // ---- what the sky may show ----
      st.auroraOn = sky.night > 0.7 && st.cloudCover < 0.35 && (st.season > 2.6 || st.seaTemp < -1);
      st.rainbowOn = sky.elev > 0.02 && sky.elev < 0.8 && st.cloudCover < 0.75 && st.rainingFor > 1 && st.rain > 0.05;
    },
  };
}
