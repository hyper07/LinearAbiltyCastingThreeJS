// Daylight in physical units, pure maths (three's Color only): the sun's
// illuminance and colour through the air at an elevation, the clear sky's
// illuminance on level ground, black-body colours, and the sun's direction
// from elevation and azimuth. Moved verbatim out of Pendulum Lab's sky.js
// and furnishings.js (mrdoob's codevember-2026/18 "Pendulum", MIT —
// src/shared/pendulum/LICENSE), which import it back.
import { Color, Vector3 } from 'three';

// The sun's light above the atmosphere (128,000 lux, a 5,778 K black body).
export const SOLAR = 128000, SOLAR_KELVIN = 5778;
// Effective wavelengths of the red, green and blue primaries (µm), and the
// clear day's air: Ångström's turbidity β (aerosols), α, ozone (cm).
export const WAVELENGTHS = [.61, .55, .465], TURBIDITY = .06, ANGSTROM = 1.3, OZONE = .3, OZONE_ABSORPTION = [.12, .085, .01];
// Krochmann and Seidl: diffuse illuminance on level ground from a clear sky
// (12,500 lux with the sun 35° up).
export const skyIlluminance = elevation => (.8 + 15.5 * Math.sqrt(Math.max(0, Math.sin(elevation * Math.PI / 180)))) * 1000;

// Black-body colour (Kang et al. 2002 fit of the Planckian locus to CIE xy),
// converted to linear sRGB and normalised to unit luminance.
export function kelvinToLinear(kelvin, target = new Color()) {
  const T = Math.max(1667, Math.min(25000, kelvin)), t = 1e3 / T, t2 = t * t, t3 = t2 * t;
  const x = T <= 4000 ? -.2661239 * t3 - .234358 * t2 + .8776956 * t + .17991 : -3.0258469 * t3 + 2.1070379 * t2 + .2226347 * t + .24039;
  const x2 = x * x, x3 = x2 * x;
  const y = T <= 2222 ? -1.1063814 * x3 - 1.3481102 * x2 + 2.18555832 * x - .20219683
    : T <= 4000 ? -.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - .16748867
    : 3.081758 * x3 - 5.8733867 * x2 + 3.75112997 * x - .37001483;
  const X = x / y, Z = (1 - x - y) / y;
  const r = 3.2404542 * X - 1.5371385 - .4985314 * Z, g = -.969266 * X + 1.8760108 + .041556 * Z, b = .0556434 * X - .2040259 + 1.0572252 * Z;
  const luminance = .2126 * r + .7152 * g + .0722 * b;
  return target.setRGB(Math.max(0, r) / luminance, Math.max(0, g) / luminance, Math.max(0, b) / luminance);
}

// The sun's light at normal incidence (lux) and its colour (unit luminance),
// at `elevation` degrees: dimmed along its path through the air — Rayleigh
// scattering, aerosols and ozone, per channel, over Kasten and Young's air
// mass. With the sun 35° up, 82,000 lux at about 5,000 K; low, much less and
// redder.
export function sunlight(elevation, color = new Color()) {
  const h = Math.max(0, elevation);
  const airMass = 1 / (Math.sin(h * Math.PI / 180) + .50572 * (h + 6.07995) ** -1.6364);
  kelvinToLinear(SOLAR_KELVIN, color);
  const transmitted = WAVELENGTHS.map((l, i) => Math.exp(-(.008735 * l ** -4.08 + TURBIDITY * l ** -ANGSTROM + OZONE * OZONE_ABSORPTION[i]) * airMass));
  color.setRGB(color.r * transmitted[0], color.g * transmitted[1], color.b * transmitted[2]);
  const luminance = .2126 * color.r + .7152 * color.g + .0722 * color.b;
  color.multiplyScalar(1 / luminance);
  return { illuminance: elevation > 0 ? SOLAR * luminance : 0, color };
}

// Towards the sun, from `sunElevation` and `sunAzimuth` in degrees (the
// azimuth clockwise from north); north is +x and east +z (the nave runs west
// to east along +z).
export function sunDirection(settings, target = new Vector3()) {
  const elevation = settings.sunElevation * Math.PI / 180, azimuth = settings.sunAzimuth * Math.PI / 180;
  return target.set(Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth));
}

// A camera's exposure at an EV100 (ISO 12232 saturation-based): what
// Pendulum Lab multiplies scene radiance by before its tone curve.
export const ev100ToExposure = ev100 => 1 / (1.2 * 2 ** ev100);
