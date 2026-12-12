// A skinned-geometry accumulator for the bird builders: vertices carry
// position, colour, uv, four bone weights and the plumage attributes.
import * as THREE from 'three';

export class SkinGeo {
  constructor() {
    this.pos = [];
    this.col = [];
    this.uv = [];
    this.si = [];
    this.sw = [];
    this.iri = [];
    this.iri2 = [];
    this.lift = [];
    this.bare = [];
    this.idx = [];
    this.count = 0;
  }
  /**
   * Add a vertex. skin: [[boneIndex, weight], …] (≤ 4). colour linear rgb.
   * iri: [r, g, b, strength] head-on, iri2: [r, g, b, rnd] grazing, lift: [x, y, z, w],
   * bare: [kind, a, b, c] for the bare parts' shading (iridescence.js BARE_GLSL: 1 upper bill,
   * 2 lower bill, 3 tarsus, 4 toe, 5 claw, 6 bare eye skin; 0 feathered).
   */
  vert(p, colour = [1, 1, 1], uv = [0.5, 0.5], skin = [[0, 1]], iri = null, iri2 = null, lift = null, bare = null) {
    this.pos.push(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]);
    this.col.push(colour[0], colour[1], colour[2]);
    this.uv.push(uv[0], uv[1]);
    let tot = 0;
    for (let k = 0; k < 4; k++) tot += skin[k] ? skin[k][1] : 0;
    tot = tot || 1;
    for (let k = 0; k < 4; k++) {
      this.si.push(skin[k] ? skin[k][0] : 0);
      this.sw.push(skin[k] ? skin[k][1] / tot : 0);
    }
    this.iri.push(...(iri ?? [0, 0, 0, 0]));
    this.iri2.push(...(iri2 ?? [0, 0, 0, 0.5]));
    this.lift.push(...(lift ?? [0, 0, 0, 0]));
    this.bare.push(...(bare ?? [0, 0, 0, 0]));
    return this.count++;
  }
  tri(a, b, c) {
    this.idx.push(a, b, c);
  }
  quad(a, b, c, d) {
    // a b / c d  (a-b along the first edge)
    this.idx.push(a, b, c, b, d, c);
  }
  build({ normals = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    if (this.iri.some((x, i) => i % 4 === 3 && x > 0)) {
      g.setAttribute('aIri', new THREE.Float32BufferAttribute(this.iri, 4));
      g.setAttribute('aIri2', new THREE.Float32BufferAttribute(this.iri2, 4));
    }
    if (this.lift.some((x) => x !== 0)) g.setAttribute('aLift', new THREE.Float32BufferAttribute(this.lift, 4));
    if (this.bare.some((x) => x !== 0)) g.setAttribute('aBare', new THREE.Float32BufferAttribute(this.bare, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    if (normals) g.computeVertexNormals();
    return g;
  }
}

/** sRGB hex → linear [r, g, b] */
export function lin(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}
export function linMul(rgb, k) {
  return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
}
/** sRGB 0…1 triple → linear triple */
export function srgbToLin(c) {
  const f = (x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return [f(c[0]), f(c[1]), f(c[2])];
}
