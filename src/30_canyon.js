// ---------- canyon walls, rock-cut architecture, vegetation, seabed, wreck, fish ----------
const STATUE_Z = -560;

// temple fronts cut into the cliffs: [side, z, base height, width, height]
const CARVINGS = [
  [-1, -186, 30, 42, 58], [1, -322, 50, 48, 64], [-1, -405, 84, 36, 48],
  [1, -134, 74, 30, 40], [-1, -694, 42, 36, 54], [1, -698, 84, 30, 44],
];
// sea caves and grottoes: [side, z, height, half-length, half-height, depth]
const GROTTOES = [
  [-1, -122, 5, 20, 25, 48], [1, -228, 3, 17, 21, 42], [-1, -290, 68, 16, 17, 36],
  [1, -392, 7, 21, 26, 46], [-1, -702, 5, 14, 18, 32], [1, -36, 52, 15, 17, 32], [-1, 20, 4, 18, 20, 36],
];
// where the great cascades pour: [side, z, lip height, width, ledge fractions]
const CASCADES = [
  [-1, -88, 112, 15, [0.55]], [1, -262, 150, 13, [0.6, 0.27]], [-1, -348, 204, 20, [0.68, 0.34]],
  [1, -452, 198, 24, [0.62, 0.3]], [1, -636, 236, 29, [0.66, 0.36]], [-1, -655, 220, 24, [0.58, 0.26]],
  [1, -768, 146, 19, [0.5]], [-1, -760, 132, 16, [0.56]],
];
// ruined aqueduct that bridges the narrow gate
const BRIDGE = { z: -724, span: 114, spring: 56, apex: 122, deck: 138, depth: 20, spoutX: 62, spoutY: 120 };

// sea stacks standing out from the walls: [side, z, inset from wall, height, radius]
const SEA_STACKS = [[-1, 74, 30, 150, 21], [1, 56, 26, 84, 14], [-1, -48, 27, 66, 13], [1, -82, 26, 116, 18], [1, -196, 28, 96, 18],
    [-1, -252, 24, 64, 17], [1, -372, 20, 34, 13], [-1, -382, 20, 36, 11], [1, -418, 22, 28, 14], [-1, -452, 20, 32, 13],
    [-1, -792, 14, 74, 15], [1, -796, 12, 58, 13]];
function canyonHalfWidth(z) {
  let w = 132 + 30 * noise3(z * 0.0071 + 3.1) + 13 * noise3(z * 0.023 + 9.4);
  w += 100 * gauss(z - STATUE_Z, 105);       // basin where the colossi stand
  w -= 26 * gauss(z + 722, 48);              // narrow gate before the bay
  w += smooth(-775, -1010, z) * 380;         // mouth flares open
  return w;
}
function canyonHeight(z, side) {
  let h = 214 + 105 * noise3(z * 0.0052 + side * 17.3) + 52 * noise3(z * 0.019 + side * 5.7);
  h += 150 * Math.pow(Math.max(0, noise3(z * 0.031 + side * 3.3, 0.5) - 0.12), 1.4);   // spires
  h -= 110 * Math.pow(Math.max(0, -noise3(z * 0.047 + side * 9.1, 2.5) - 0.14), 1.3);  // gullies
  if (side > 0) h -= 105 * gauss(z + 150, 38) + 80 * gauss(z + 330, 30) + 60 * gauss(z - 60, 30); // notches: sun shafts
  h += 55 * gauss(z + 722, 60);
  h = lerp(h, 105 + 40 * noise3(z * 0.02 + side), smooth(-800, -960, z));
  return Math.max(h, 72);
}
function carveWeight(y, z, side) {
  let w = 0;
  for (const c of CARVINGS) {
    if (c[0] !== side) continue;
    const dz = Math.abs(z - c[1]) - (c[3] / 2 + 5), dy = Math.max(c[2] - 6 - y, y - (c[2] + c[4] + 5));
    if (dz < 12 && dy < 12) w = Math.max(w, (1 - smooth(0, 12, dz)) * (1 - smooth(0, 12, dy)));
  }
  return w;
}
function grotto(y, z, side) {
  let d = 0, w = 0;
  for (const g of GROTTOES) {
    if (g[0] !== side || Math.abs(z - g[1]) > g[3] * 2 || Math.abs(y - g[2]) > g[4] * 2) continue;
    const q = ((z - g[1]) / g[3]) ** 2 + ((y - g[2]) / g[4]) ** 2;
    const k = Math.exp(-q * q * 1.3);
    d += g[5] * k; w = Math.max(w, k);
  }
  return [d, w];
}
// outward displacement of the cliff face (positive = away from the channel)
function wallOffset(y, z, side) {
  const s = side * 31.7;
  const butt = fbm(z * 0.0115 + s, y * 0.0032, s, 3) * 62;
  const flute = (ridged(z * 0.043 + s, y * 0.0065, 2.2, 3) - 0.45) * 31 + (ridged(z * 0.13 + s, y * 0.055, 5.1, 3) - 0.45) * 9;
  const crag = (ridged(z * 0.029 + s, y * 0.031, s, 3) - 0.45) * 19;
  const terr = y * 0.047 + noise3(z * 0.011 + s, y * 0.017) * 1.7;
  const lf = terr - Math.floor(terr);
  const ledge = smooth(0.72, 0.9, lf) * (1 - smooth(0.9, 1.0, lf)) * 13 * clamp(noise3(z * 0.02 + s, y * 0.02) + 0.55, 0, 1);
  // great stone shelves every sixty metres or so, undercut beneath
  const t2 = y * 0.0168 + noise3(z * 0.0063 + s, 0.3) * 0.9, l2 = t2 - Math.floor(t2);
  const shelf = smooth(0.74, 0.9, l2) * (1 - smooth(0.9, 0.985, l2)) * 21 * clamp(noise3(z * 0.012 + s, 1.7) + 0.6, 0, 1);
  const fine = fbm(z * 0.071 + s, y * 0.071, s, 3) * 8;
  let off = butt + flute + crag - ledge - shelf + fine + y * 0.09 + smooth(14, -4, y) * -7;
  off = Math.max(off, -34);
  const cw = carveWeight(y, z, side);
  if (cw > 0) off = lerp(off, butt * 0.5 + y * 0.09 - 3 + fine * 0.25, cw);
  return off + grotto(y, z, side)[0];
}
function wallX(y, z, side) { return side * (canyonHalfWidth(z) + wallOffset(y, z, side)); }

const ROCK_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo;
uniform float uPale, uGreen;
void main() {
  clipWater(vWorld);
  vec3 p = vWorld;
  float dist = length(p - uCamPos);
  vec3 ng = normalize(vNormal);
  vec3 v = normalize(uCamPos - p);
  float bf = 1.0 / (1.0 + dist * 0.0028);
  vec3 n = bumpNormal(ng, p * vec3(1.0, 0.42, 1.0), 0.17, 1.2 * bf + 0.2);
  n = bumpNormal(n, p * vec3(1.0, 1.9, 1.0), 0.42, 0.75 * bf);
  n = bumpNormal(n, p, 1.3, 0.55 * bf * bf);
  float warp = fbm3(p * 0.013) * 17.0;
  float s = (p.y + warp) * 0.082;
  float band = vnoise(vec3(0.5, s, 0.5));
  float band2 = vnoise(vec3(9.5, s * 3.3, 2.5));
  vec3 alb = mix(vec3(0.38, 0.235, 0.14), vec3(0.76, 0.615, 0.43), smoothstep(0.22, 0.78, band));
  alb = mix(alb, vec3(0.45, 0.42, 0.41), smoothstep(0.52, 0.86, band2) * 0.65);
  alb = mix(alb, vec3(0.80, 0.76, 0.68), uPale);
  alb *= 0.70 + 0.60 * fbm3(p * 0.085);
  float iron = smoothstep(0.52, 0.70, fbm3(p * vec3(0.026, 0.019, 0.026) + 21.0));
  alb = mix(alb, alb * vec3(1.45, 0.80, 0.46), iron * (1.0 - uPale) * 0.85);
  float calc = smoothstep(0.57, 0.70, fbm3(vec3(p.x * 0.13, p.y * 0.007, p.z * 0.13) + 5.0));
  alb = mix(alb, vec3(0.82, 0.77, 0.66), calc * 0.42 * (1.0 - uPale * 0.6));
  alb *= 1.0 - smoothstep(0.62, 0.95, abs(fract(s * 3.3) - 0.5) * 2.0) * 0.26 * vnoise(p * 0.05);
  alb *= mix(1.0, 0.56, smoothstep(0.1, -0.5, ng.y));
  float crack = smoothstep(0.045, 0.0, abs(fbm3(p * vec3(0.11, 0.05, 0.11)) - 0.47));
  alb *= 1.0 - crack * 0.45 * bf;
  float stain = fbm3(vec3(p.x * 0.07, p.y * 0.0055, p.z * 0.07));
  alb *= 1.0 - smoothstep(0.47, 0.66, stain) * mix(0.55, 0.2, uPale);
  float veg = smoothstep(0.40, 0.80, n.y + (fbm3(p * 0.055) - 0.5) * 1.15) * smoothstep(2.5, 8.0, p.y);
  float creep = smoothstep(0.58, 0.73, fbm3(p * vec3(0.035, 0.016, 0.035) + 7.0)) * smoothstep(4.0, 30.0, p.y);
  veg = clamp(veg + creep * 0.85, 0.0, 1.0);
  float hills = uGreen * smoothstep(48.0, 95.0, p.y) * smoothstep(0.30, 0.52, fbm3(p * 0.021 + 3.0) + (ng.y - 0.7) * 0.35);
  veg = max(veg, hills);
  float leafy = vnoise(p * 1.7);
  vec3 vegCol = mix(vec3(0.026, 0.066, 0.014), vec3(0.17, 0.21, 0.04), fbm3(p * 0.42)) * (0.65 + 0.7 * leafy);
  alb = mix(alb, vegCol, veg);
  float wet = (1.0 - smoothstep(0.7, 5.0, p.y + (vnoise(p * 0.3) - 0.5) * 2.4)) * smoothstep(-3.0, -0.6, p.y);
  alb *= mix(1.0, 0.40, wet);
  float sunk = smoothstep(-0.6, -2.5, p.y);
  alb = mix(alb, alb * vec3(0.95, 1.0, 0.78) + vec3(0.05, 0.05, 0.02), sunk);
  float ao = vAo * (0.7 + 0.3 * smoothstep(0.0, 55.0, p.y));
  float sh = sunShadow(p, ng);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 light = uSunColor * ndl * sh * (0.55 + 0.45 * min(ao, 1.0))
             + hemi(n) * ao * mix(1.0, ao, 0.45) * 1.25
             + uSunColor * vec3(0.075, 0.052, 0.034) * (1.0 - abs(ng.y)) * ao   // warm bounce off the sunlit side
             + uFillColor * max(dot(n, uFillDir), 0.0) * ao
             + waterBounce(p, ng) * 1.1 * min(ao, 1.0)
             + uSunColor * sunk * causticAt(p.xz * 0.043 + vec2(p.y * 0.02)) * (0.4 + 0.6 * max(ng.y, 0.0)) * exp(p.y * 0.05)
             + uSkyAmb * sunk * 0.6;
  vec3 col = alb * light;
  col += uSunColor * sh * wet * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 40.0) * 0.22;
  // the low sun catching every edge from behind
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0) * pow(max(dot(-v, uSunDir), 0.0), 2.0);
  col += uSunColor * vec3(1.0, 0.78, 0.52) * rim * (0.08 + 0.34 * sh) * ao * (1.0 - veg * 0.4);
  fragColor = vec4(atmosphere(col, p), 1.0);
}`;
const ROCK_VS = /* glsl */`
in float aAo; out vec3 vWorld; out vec3 vNormal; out float vAo;
void main() {
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz; vAo = aAo;
  vNormal = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const makeRockMat = (pale = 0, extra = {}, green = 0) => makeMat({ vs: ROCK_VS, fs: ROCK_FS, uniforms: { uPale: val(pale), uGreen: val(green) }, ...extra });

// ----- foliage -----
const LEAF_VS = /* glsl */`
in vec3 aTint; uniform float uTime, uSway;
out vec3 vWorld; out vec3 vNormal; out vec2 vUv; out vec3 vTint;
void main() {
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  float ph = w.x * 0.13 + w.z * 0.09 + w.y * 0.07;
  w.xyz += vec3(sin(uTime * 1.35 + ph), 0.35 * sin(uTime * 2.3 + ph * 1.7), cos(uTime * 1.1 + ph)) * uSway;
  vWorld = w.xyz; vUv = uv; vTint = aTint;
  vNormal = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LEAF_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vTint;
uniform float uAlpha;
void main() {
  clipWater(vWorld);
  vec2 q = vUv * 2.0 - 1.0;
  if (uAlpha > 0.5 && q.x * q.x * 2.1 + q.y * q.y > 1.0) discard;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCamPos - vWorld);
  float sh = sunShadow(vWorld, n);
  float ndl = max(dot(n, uSunDir) * 0.7 + 0.3, 0.0);
  float trans = pow(max(dot(-v, uSunDir), 0.0), 3.0);
  vec3 alb = vTint * (0.78 + 0.44 * vUv.y) * (1.0 - 0.25 * step(abs(q.x), 0.07));
  vec3 col = alb * (uSunColor * sh * ndl + hemi(n) * 1.25 + uFillColor * (0.35 + 0.5 * max(dot(n, uFillDir), 0.0)) + waterBounce(vWorld, n) * 0.5)
           + alb * vec3(1.25, 1.3, 0.45) * uSunColor * (0.25 + 0.75 * sh) * trans * 1.5;
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;
const makeLeafMat = (sway = 0.08, alpha = 1) => makeMat({
  vs: LEAF_VS, fs: LEAF_FS, side: THREE.DoubleSide, uniforms: { uSway: val(sway), uAlpha: val(alpha) },
});
const leafShadowMat = (sway = 0.08) => makeDepthMat(LEAF_VS, { uSway: val(sway) },
  'in vec2 vUv; void main(){ vec2 q = vUv*2.0-1.0; if (q.x*q.x*2.1+q.y*q.y > 1.0) discard; }');

// a ball of leaf cards, radius ~1
function bushGeometry(count, leaf, seed) {
  const r = rng(seed), pos = [], nor = [], uv = [], idx = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), c = V3(), a = V3(), b = V3(), n = V3();
  for (let i = 0; i < count; i++) {
    const th = r() * TAU, cz = r() * 2 - 1, rad = 0.45 + 0.6 * Math.sqrt(r());
    const s = Math.sqrt(1 - cz * cz);
    c.set(s * Math.cos(th) * rad, cz * rad * 0.75, s * Math.sin(th) * rad);
    e.set(r() * TAU, r() * TAU, r() * TAU); q.setFromEuler(e);
    a.set(leaf * 0.5, 0, 0).applyQuaternion(q); b.set(0, leaf, 0).applyQuaternion(q);
    n.copy(c).normalize().add(V3(0, 0.45, 0)).normalize();
    const base = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      pos.push(c.x + a.x * su + b.x * sv * 0.5, c.y + a.y * su + b.y * sv * 0.5, c.z + a.z * su + b.z * sv * 0.5);
      nor.push(n.x, n.y, n.z); uv.push((su + 1) / 2, (sv + 1) / 2);
    }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Instanced mesh from a list of {m: Matrix4, c?: [r,g,b]}.
function instanced(geo, mat, list, shadowMat) {
  const g = geo.clone();
  const mesh = new THREE.InstancedMesh(g, mat, list.length);
  const tint = new Float32Array(list.length * 3);
  list.forEach((it, i) => { mesh.setMatrixAt(i, it.m); tint.set(it.c || [1, 1, 1], i * 3); });
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  mesh.userData.shadowMat = shadowMat;
  mesh.computeBoundingSphere();
  return mesh;
}

function greens(r) {
  const t = r();
  return t < 0.6 ? [0.045 + 0.05 * r(), 0.11 + 0.08 * r(), 0.022] : t < 0.92 ? [0.14 + 0.09 * r(), 0.17 + 0.08 * r(), 0.03]
    : [0.36 + 0.2 * r(), 0.19 + 0.09 * r(), 0.035];
}
const blossom = r => { const t = r(); return t < 0.58 ? [0.60, 0.028, 0.23] : t < 0.83 ? [0.70, 0.11, 0.045] : t < 0.95 ? [0.34, 0.065, 0.40] : [0.55, 0.36, 0.30]; };

function aoAttr(geo, a = 1) {
  geo.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(a), 1));
  return geo;
}

// umbrella pine, unit height: returns [trunk, crown]
function pineGeometry() {
  const tube = (pts, rad, seg) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), seg, rad, 6);
  const trunk = mergeParts([
    { geo: tube([[0, -0.06, 0], [0.05, 0.28, 0.01], [0.19, 0.6, 0.04], [0.2, 0.93, 0]], 0.036, 12) },
    { geo: tube([[0.1, 0.45, 0.02], [-0.04, 0.66, 0.08], [-0.14, 0.82, 0.14]], 0.02, 8) },
    { geo: tube([[0.18, 0.62, 0.04], [0.36, 0.76, -0.04], [0.46, 0.85, -0.1]], 0.018, 8) },
  ]);
  const b = bushGeometry(90, 0.27, 21);
  const crown = mergeParts([
    { geo: b, matrix: mat4TRS([0.2, 0.97, 0], [0, 0, 0], [0.46, 0.15, 0.46]) },
    { geo: b, matrix: mat4TRS([-0.15, 0.86, 0.15], [0, 1.4, 0], [0.28, 0.1, 0.28]) },
    { geo: b, matrix: mat4TRS([0.47, 0.88, -0.11], [0, 2.7, 0], [0.31, 0.11, 0.31]) },
  ]);
  return [trunk, crown];
}

// a free-standing rock tower, unit radius and height
function stackGeometry(seed) {
  const nu = 64, nv = 90;
  const ao = new Float32Array((nu + 1) * (nv + 1));
  let k = 0;
  const g = gridGeometry(nu, nv, (u, v, p) => {
    const a = (u % 1) * TAU, cx = Math.cos(a), cz = Math.sin(a);
    const n = fbm(cx * 1.5 + seed, v * 3.4, cz * 1.5, 4);
    const rg = ridged(cx * 3.1 + seed, v * 1.3, cz * 3.1, 3) - 0.45;
    const f = v * 11 + n * 2.2, fr = f - Math.floor(f);
    const strata = smooth(0.55, 0.92, fr) * (1 - smooth(0.92, 1.0, fr));
    let rad = (1 - 0.42 * Math.pow(v, 1.5)) * (1 + n * 0.75 + rg * 0.42 + strata * 0.16) + 0.4 * smooth(0.16, 0, v);
    if (v > 0.9) rad *= lerp(1, 0.55, smooth(0.9, 0.985, v));
    if (v > 0.992) rad = 0.02;
    p.set(cx * rad, v + (v > 0.9 ? fbm(cx * 3 + seed, 3, cz * 3) * 0.09 : 0), cz * rad);
    ao[k++] = clamp(0.82 + n * 0.8 + rg * 0.3 - strata * 0.15, 0.4, 1.05);
  }, { flip: true });
  const nr = g.attributes.normal, a = V3(), b = V3();
  for (let j = 0; j <= nv; j++) {
    const i0 = j * (nu + 1), i1 = i0 + nu;
    a.fromBufferAttribute(nr, i0).add(b.fromBufferAttribute(nr, i1)).normalize();
    nr.setXYZ(i0, a.x, a.y, a.z); nr.setXYZ(i1, a.x, a.y, a.z);
  }
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  return g;
}

// a Petra-like temple front, front face toward +z, base at y = 0
function carvedFacade(w, h) {
  const lit = [], dark = [], gilt = [];
  const add = (list, geo, pos, scl = [1, 1, 1], rot = [0, 0, 0]) => list.push({ geo, matrix: mat4TRS(pos, rot, scl) });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const shaft = new THREE.CylinderGeometry(0.8, 1, 1, 14);
  const drum = new THREE.CylinderGeometry(1, 1, 1, 24);
  const cone = new THREE.ConeGeometry(1, 1, 24);
  const ball = new THREE.SphereGeometry(1, 16, 12);
  const cap = new THREE.CylinderGeometry(1.5, 0.9, 1, 12);
  const arch = new THREE.Shape();
  arch.moveTo(-0.5, 0); arch.lineTo(0.5, 0); arch.lineTo(0.5, 0.7); arch.absarc(0, 0.7, 0.5, 0, Math.PI, false); arch.lineTo(-0.5, 0);
  const door = new THREE.ShapeGeometry(arch, 10);
  const tri = new THREE.Shape(); tri.moveTo(-0.5, 0); tri.lineTo(0.5, 0); tri.lineTo(0, 1); tri.closePath();
  const ped = new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }); ped.translate(0, 0, -0.5);
  const column = (x, y, z, rad, hh) => {
    add(lit, box, [x, y + 0.5, z], [rad * 3, 1, rad * 3]);
    add(lit, shaft, [x, y + 1 + hh / 2, z], [rad, hh, rad]);
    add(lit, cap, [x, y + 1 + hh + 0.7, z], [rad, 1.4, rad]);
    add(lit, box, [x, y + 1 + hh + 1.7, z], [rad * 3.2, 0.7, rad * 3.2]);
  };
  // stepped plinth
  add(lit, box, [0, -1, 1.2], [w + 9, 2.4, 9]);
  add(lit, box, [0, 1.1, 0.6], [w + 4, 1.8, 6.4]);
  const n = Math.max(4, Math.round(w / 7.4)), ch = h * 0.36, step = (w - 3) / (n - 1);
  for (let i = 0; i < n; i++) column(-w / 2 + 1.5 + i * step, 2, 2.6, w * 0.027, ch);
  for (let i = 0; i < n - 1; i++) {
    const x = -w / 2 + 1.5 + (i + 0.5) * step, mid = Math.abs(i - (n - 2) / 2) < 0.6;
    const dw = step * (mid ? 0.66 : 0.46), dh = ch * (mid ? 0.88 : 0.62);
    add(dark, door, [x, 2, 0.62], [dw, dh / 1.2, 1]);
    add(lit, box, [x, 2 + dh * 1.02 + 0.4, 0.7], [dw * 1.35, 0.8, 1.2]);
  }
  let y = 2 + ch + 2.1;
  add(lit, box, [0, y + 1.2, 1.4], [w + 3, 2.4, 6]);
  add(gilt, box, [0, y + 2.6, 1.4], [w + 3.4, 0.4, 6.4]);
  add(lit, box, [0, y + 3.8, 0.8], [w + 1.4, 2, 4.8]);
  for (let x = -w / 2; x <= w / 2; x += 1.7) add(lit, box, [x, y + 2.9, 4.4], [0.8, 0.8, 0.8]);
  y += 4.8;
  add(lit, ped, [0, y, 1.0], [w * 0.5, h * 0.12, 4.4]);
  add(gilt, ball, [0, y + h * 0.045, 3.4], [w * 0.032, w * 0.032, 0.7]);
  for (const s of [-1, 1]) add(gilt, box, [s * w * 0.125, y + h * 0.066, 3.1], [w * 0.28, 0.35, 0.5], [0, 0, -s * Math.atan(h * 0.12 / (w * 0.25))]);
  // upper storey: a round shrine between two broken pavilions
  const y2 = y + h * 0.12 + 0.6, th = h * 0.2;
  add(lit, box, [0, y2 - 0.4, 0.6], [w * 0.92, 1.4, 5]);
  add(lit, drum, [0, y2 + th / 2, 0.8], [w * 0.1, th, w * 0.1]);
  for (let i = -2; i <= 2; i++) column(Math.sin(i * 0.55) * w * 0.15, y2, 0.8 + Math.cos(i * 0.55) * w * 0.15, w * 0.016, th - 2.4);
  add(lit, drum, [0, y2 + th + 0.7, 0.8], [w * 0.19, 1.4, w * 0.19]);
  add(lit, cone, [0, y2 + th + 1.4 + h * 0.055, 0.8], [w * 0.17, h * 0.11, w * 0.17]);
  add(gilt, ball, [0, y2 + th + 1.6 + h * 0.125, 0.8], [w * 0.035, w * 0.05, w * 0.035]);
  add(dark, door, [0, y2 + 0.4, 0.82 + w * 0.101], [w * 0.075, th * 0.55, 1]);
  for (const s of [-1, 1]) {
    for (const dx of [0.27, 0.43]) column(s * w * dx, y2, 1.4, w * 0.02, th * 0.78);
    add(lit, box, [s * w * 0.35, y2 + th * 0.78 + 3.2, 0.9], [w * 0.22, 1.6, 4]);
    add(lit, ped, [s * w * 0.35, y2 + th * 0.78 + 4, 0.9], [w * 0.2, h * 0.06, 3.4]);
    add(dark, door, [s * w * 0.35, y2 + 0.6, 0.1], [w * 0.1, th * 0.5, 1]);
    add(lit, new THREE.CapsuleGeometry(0.35, 1.2, 4, 10), [s * w * 0.35, y2 + 2.4, 0.9], [w * 0.05, th * 0.17, w * 0.04]);
  }
  return { lit: aoAttr(mergeParts(lit), 1), dark: aoAttr(mergeParts(dark), 0.07), gilt: aoAttr(mergeParts(gilt), 1) };
}

function buildCarvings(scene, shadowRock, r, extras) {
  const stone = makeRockMat(0.52), shade = makeRockMat(0.1), gold = makeGoldMat(), slab = makeRockMat(0.18);
  for (const [side, z, y0, w, h] of CARVINGS) {
    let inner = 1e9;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      inner = Math.min(inner, Math.abs(wallX(y0 + (h * j) / 6, z + w * (i / 6 - 0.5), side)));
    }
    const geo = carvedFacade(w, h);
    const group = new THREE.Group();
    group.position.set(side * (inner - 1.2), y0, z);
    group.rotation.y = side > 0 ? -Math.PI / 2 + 0.2 : Math.PI / 2 - 0.2;
    const add = (g, m) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.userData.shadowMat = shadowRock;
      group.add(mesh);
    };
    add(geo.lit, stone); add(geo.dark, shade); add(geo.gilt, gold);
    const back = new THREE.BoxGeometry(w + 7, h * 0.94, 22);
    back.translate(0, h * 0.47 - 2, -11.6);
    add(aoAttr(back, 0.72), slab);
    scene.add(group);
    // greenery tumbling over the cornices
    group.updateMatrixWorld(true);
    for (let i = 0; i < 26; i++) {
      const p = group.localToWorld(V3((r() - 0.5) * (w + 6), r() < 0.5 ? h * 0.46 : r() * h * 0.95, 3 + r() * 1.5));
      const s = 0.9 + r() * 2.2;
      extras.bushes.push({ m: mat4TRS([p.x, p.y, p.z], [0, r() * TAU, 0], [s, s * 0.8, s]), c: r() < 0.22 ? blossom(r) : greens(r) });
      if (i < 9) extras.strands.push([p, side, 6 + r() * 18, true]);
    }
  }
}

function buildBridge(scene, shadowRock, r, extras) {
  const { z: Z, span: R, spring, apex, deck, depth: W, spoutX, spoutY } = BRIDGE;
  const under = x => spring + (apex - spring) * (1 - (x / R) * (x / R));
  const marble = makeMarbleMat({ moss: 1, warm: 1 }), gold = makeGoldMat();
  const lit = [], gilt = [];
  const add = (list, geo, pos, scl = [1, 1, 1], rot = [0, 0, 0]) => list.push({ geo, matrix: mat4TRS(pos, rot, scl) });
  const box = new THREE.BoxGeometry(1, 1, 1);
  // the great span
  const sh = new THREE.Shape();
  sh.moveTo(-175, deck); sh.lineTo(175, deck); sh.lineTo(175, -14); sh.lineTo(R, -14); sh.lineTo(R, spring);
  for (let i = 1; i <= 48; i++) { const x = R - (2 * R * i) / 48; sh.lineTo(x, under(x)); }
  sh.lineTo(-R, -14); sh.lineTo(-175, -14); sh.closePath();
  const spanGeo = new THREE.ExtrudeGeometry(sh, { depth: W - 3, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 1 });
  spanGeo.translate(0, 0, Z - (W - 3) / 2);
  // voussoirs
  const nV = 51;
  for (let i = 0; i < nV; i++) {
    const x = -R + ((i + 0.5) / nV) * 2 * R, slope = (-2 * (apex - spring) * x) / (R * R);
    const len = ((2 * R) / nV) * Math.hypot(1, slope);
    const key = i === (nV - 1) / 2;
    add(lit, box, [x, under(x) + 3.4, Z], [len * 0.9, (i % 2 ? 6.4 : 7.4) + (key ? 4 : 0), W + (key ? 2.4 : (i % 2) * 0.8)], [0, 0, Math.atan(slope)]);
  }
  for (const face of [-1, 1]) {
    for (const [lift, rad, reach] of [[0.2, 0.55, 1.0], [7.6, 0.35, 0.74]]) {
      const pts = [];
      for (let i = 0; i <= 40; i++) { const x = (-R + (2 * R * i) / 40) * reach; pts.push(V3(x, under(x) + lift, Z + face * (W / 2 + 0.7))); }
      gilt.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, rad, 6) });
    }
    // a golden sun on the keystone, the sign on the sail
    const cy = apex + 9, cz = Z + face * (W / 2 + 1.6);
    add(gilt, new THREE.SphereGeometry(1, 24, 16), [0, cy, cz], [4.2, 4.2, 1.4]);
    add(gilt, new THREE.TorusGeometry(6.2, 0.5, 8, 48), [0, cy, cz]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, h = i % 2 ? 3.4 : 5.6;
      add(gilt, new THREE.ConeGeometry(0.75, h, 6), [Math.cos(a) * (6.6 + h / 2), cy + Math.sin(a) * (6.6 + h / 2), cz], [1, 1, 0.5], [0, 0, a - Math.PI / 2]);
    }
  }
  // cornice with dentils
  add(lit, box, [0, deck + 1.3, Z], [350, 2.6, W + 5]);
  add(gilt, box, [0, deck + 2.8, Z], [350, 0.45, W + 5.6]);
  for (let x = -150; x <= 150; x += 3.4) for (const f of [-1, 1]) add(lit, box, [x, deck - 0.6, Z + f * (W / 2 + 1.4)], [1.5, 1.4, 1.8]);
  // the water channel: a lighter arcade on top, broken in places
  const torus = new THREE.TorusGeometry(5.4, 1.35, 8, 20, Math.PI);
  const gone = x => (x > 36 && x < 66) || (x < -78 && x > -96);
  for (let x = -150; x <= 150; x += 14) {
    const stub = gone(x);
    add(lit, box, [x, deck + 3 + (stub ? 3 + r() * 3 : 7.5), Z], [3.4, stub ? 6 + r() * 6 : 15, 10]);
    if (!stub && !gone(x + 14) && x < 150) {
      add(lit, torus, [x + 7, deck + 14.5, Z], [1, 1, 3.4]);
      add(lit, box, [x + 7, deck + 20.6, Z], [14, 2.6, 10]);
      add(lit, box, [x + 7, deck + 23, Z], [14.2, 2, 13]);
      add(gilt, box, [x + 7, deck + 24.3, Z], [14.2, 0.45, 13.4]);
    }
  }
  // spouts that feed the falls
  for (const sx of [-1, 1]) {
    for (const f of [1]) {
      add(gilt, new THREE.TorusGeometry(3.4, 1.1, 10, 28), [sx * spoutX, spoutY, Z + f * (W / 2 + 0.8)]);
      add(lit, box, [sx * spoutX, spoutY - 3.8, Z + f * (W / 2 + 1.4)], [9, 1.6, 4.6]);
      add(gilt, new THREE.ConeGeometry(2.2, 3.4, 10), [sx * spoutX, spoutY + 0.2, Z + f * (W / 2 + 1.5)], [1, 1, 1], [Math.PI / 2, 0, 0]);
    }
  }
  const put = (g, m) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.userData.shadowMat = shadowRock;
    mesh.layers.enable(LAYER_UNDER);
    scene.add(mesh);
  };
  put(aoAttr(spanGeo, 0.94), marble);
  put(aoAttr(mergeParts(lit), 1), marble);
  put(aoAttr(mergeParts(gilt), 1), gold);
  // gardens on top, curtains of creeper beneath
  for (let i = 0; i < 150; i++) {
    const x = (r() - 0.5) * 290, onTop = r() < 0.55;
    const y = onTop ? (gone(x) ? deck + 3 : deck + 24) : deck + 2.8;
    const s = 1.4 + r() * r() * 4.5;
    extras.bushes.push({ m: mat4TRS([x, y + s * 0.3, Z + (r() - 0.5) * (onTop ? 11 : 22)], [0, r() * TAU, 0], [s, s * 0.7, s]), c: r() < 0.14 ? blossom(r) : greens(r) });
  }
  for (let i = 0; i < 120; i++) {
    const x = (r() - 0.5) * 2 * R;
    if (Math.abs(x) < 15 || Math.abs(Math.abs(x) - spoutX) < 9) continue;
    const face = r() < 0.7 ? 1 : -1;
    const y = r() < 0.55 ? under(x) + 1 : deck + 1;
    extras.hang.push([V3(x, y, Z + face * (W / 2 + 1.2)), 3 + r() * r() * (y > deck - 2 ? 20 : 30), greens(r)]);
  }
}

function buildCanyon(scene) {
  const rockMat = makeRockMat(0, { side: THREE.DoubleSide });
  const shadowRock = makeDepthMat(ROCK_VS);
  const r = rng(42);
  const bushes = [], strands = [], cypress = [], pines = [], crags = [[], [], []];
  const extras = { bushes, strands, hang: [] };
  const nz = 860, nv = 264, z0 = 560, z1 = -1060;

  const nearFall = (z, side, pad) => CASCADES.some(c => c[0] === side && Math.abs(z - c[1]) < c[3] * 0.8 + pad);
  const clearOfArt = (y, z, side) => carveWeight(y, z, side) < 0.05 && grotto(y, z, side)[1] < 0.15;

  for (const side of [-1, 1]) {
    const geo = gridGeometry(nz, nv, (u, v, p) => {
      const z = lerp(z0, z1, u), H = canyonHeight(z, side), W = canyonHalfWidth(z);
      let y, off;
      if (v < 0.82) {
        y = lerp(-26, H, v / 0.82);
        off = wallOffset(y, z, side);
        // round the lip
        off += Math.pow(smooth(0.70, 0.82, v), 2) * 16;
      } else {
        const t = (v - 0.82) / 0.18;
        y = H + (fbm(z * 0.02, t * 4, side * 3, 3) * 46 + 9) * Math.sin(t * Math.PI * 0.75) - t * t * 22;
        off = wallOffset(H, z, side) + 16 + t * 300 + fbm(z * 0.05, t * 9, side, 3) * 18;
      }
      p.set(side * (W + off), y, z);
      return off;
    }, { flip: side > 0, extra: 'aOff' });

    // ambient occlusion from how recessed each vertex is relative to its neighbourhood
    const pos = geo.attributes.position, off = geo.attributes.aOff.array, ao = new Float32Array(pos.count);
    const row = nz + 1;
    const sat = new Float64Array(row * (nv + 2));
    for (let j = 0; j <= nv; j++) { let s = 0; for (let i = 0; i <= nz; i++) { s += off[j * row + i]; sat[(j + 1) * row + i] = sat[j * row + i] + s; } }
    const boxAvg = (i, j, R) => {
      const a = Math.max(0, i - R), b = Math.min(nz, i + R), c = Math.max(0, j - R), d = Math.min(nv, j + R);
      const sum = sat[(d + 1) * row + b] - (a ? sat[(d + 1) * row + a - 1] : 0) - sat[c * row + b] + (a ? sat[c * row + a - 1] : 0);
      return sum / ((b - a + 1) * (d - c + 1));
    };
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nz; i++, k++) {
      const fine = off[k] - boxAvg(i, j, 7), wide = off[k] - boxAvg(i, j, 22);
      let a = clamp(1.0 - fine * 0.05 - Math.max(-6, wide) * 0.012, 0.36, 1.08);
      const y = pos.getY(k), z = pos.getZ(k);
      a *= 1 - 0.78 * Math.pow(grotto(y, z, side)[1], 1.5);   // darkness inside the caves
      ao[k] = a;
    }
    geo.deleteAttribute('aOff');
    geo.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.userData.shadowMat = shadowRock;
    mesh.layers.enable(LAYER_UNDER);
    scene.add(mesh);

    // dress ledges and rim
    const nor = geo.attributes.normal, p = V3(), n = V3();
    let nCrag = 0, nBloom = 0, nPine = 0;
    for (let tries = 0; tries < 90000; tries++) {
      const k = (r() * pos.count) | 0;
      p.fromBufferAttribute(pos, k); n.fromBufferAttribute(nor, k);
      if (n.x * side > 0 && Math.abs(n.x) > 0.6) n.negate();
      const up = Math.abs(n.y);
      if (p.y < 4 || p.z > 420 || p.z < -1000) continue;
      const H = canyonHeight(p.z, side);
      const bridge = Math.abs(p.z - BRIDGE.z) < 20 && p.y < BRIDGE.deck + 30;
      if (bridge) continue;
      const open = clearOfArt(p.y, p.z, side) && !nearFall(p.z, side, 3);
      if (up > 0.36 && bushes.length < 7600 && open) {
        const s = (1.2 + Math.pow(r(), 2) * 5.2) * (p.y > 190 ? 1.35 : 1);
        bushes.push({ m: mat4TRS([p.x, p.y + s * 0.2, p.z], [0, r() * TAU, 0], [s, s * (0.6 + r() * 0.5), s]), c: greens(r) });
      }
      if (up > 0.3 && nBloom < 170 && p.y < 170 && open && noise3(p.z * 0.05, p.y * 0.05, side) > 0.18) {
        nBloom++;
        const c = blossom(rng(Math.floor((p.z + 2000) / 40) * 7 + side));
        for (let i = 0; i < 4; i++) {
          const s = 1.2 + r() * 2.4;
          bushes.push({ m: mat4TRS([p.x - side * r() * 1.5, p.y + (r() - 0.6) * 5, p.z + (r() - 0.5) * 7], [0, r() * TAU, 0], [s, s * 0.75, s]), c });
        }
      }
      if (up > 0.22 && strands.length < 1000 && p.y > 24 && r() < 0.4 && open) strands.push([p.clone(), side, 8 + r() * r() * 54, false]);
      if (up > 0.6 && p.y > 110 && cypress.length < 300 && r() < 0.15 && open) {
        const h = 9 + r() * 17;
        cypress.push({ m: mat4TRS([p.x, p.y + h * 0.45, p.z], [0, r() * TAU, (r() - 0.5) * 0.08], [h * 0.14, h * 0.5, h * 0.14]), c: [0.028 + r() * 0.03, 0.07 + r() * 0.05, 0.025] });
      }
      const rim = p.y > H - 14;
      if (nPine < 130 && open && ((rim && up > 0.35) || (up > 0.62 && p.y > 45 && r() < 0.12))) {
        nPine++;
        const h = rim ? 17 + r() * 22 : 9 + r() * 11;
        const lean = rim ? 0 : side * (0.25 + r() * 0.4);   // wind-bent, reaching out over the water
        pines.push({ m: mat4TRS([p.x, p.y - 0.8, p.z], [(r() - 0.5) * 0.15, r() * TAU, lean], [h, h, h]), c: [0.04 + r() * 0.05, 0.12 + r() * 0.08, 0.022] });
      }
      // jutting crags that break up the faces
      if (nCrag < 330 && p.y < H - 14 && p.y > 8 && p.z > -820 && open && !nearFall(p.z, side, 14) && Math.abs(p.z - STATUE_Z) > 92) {
        const s = 3.5 + Math.pow(r(), 2.4) * 15;
        if (clearOfArt(p.y, p.z + s, side) && clearOfArt(p.y, p.z - s, side)) {
          nCrag++;
          crags[(r() * 3) | 0].push({ m: mat4TRS([p.x + side * s * 0.5, p.y, p.z], [(r() - 0.5) * 0.3, r() * 0.6 - 0.3, (r() - 0.5) * 0.3], [s * 0.85, s * (0.35 + r() * 0.75), s * (0.8 + r() * 0.7)]) });
        }
      }
    }
  }

  const stacks = SEA_STACKS;
  const stackGeos = [stackGeometry(1.3), stackGeometry(7.9), stackGeometry(15.2), stackGeometry(22.6)];
  const stackLists = [[], [], [], []];
  stacks.forEach(([side, z, inset, H, R], i) => {
    const x = side * (canyonHalfWidth(z) + Math.min(0, wallOffset(10, z, side) * 0.5) - inset);
    stackLists[i % 4].push({ m: mat4TRS([x, -22, z], [0, r() * TAU, 0], [R, H + 22, R * (0.85 + r() * 0.35)]) });
    // crowned with pines and shrubs, vines trailing down
    for (let k = 0; k < 3; k++) {
      const a = r() * TAU, d = r() * R * 0.3, h = 12 + r() * 12;
      pines.push({ m: mat4TRS([x + Math.cos(a) * d, H - 6, z + Math.sin(a) * d], [0, r() * TAU, (r() - 0.5) * 0.3], [h, h, h]), c: [0.045 + r() * 0.04, 0.13 + r() * 0.07, 0.022] });
    }
    for (let k = 0; k < 44; k++) {
      const a = r() * TAU, v = r() < 0.45 ? 0.9 + r() * 0.08 : 0.2 + r() * 0.7;
      const rad = R * (1 - 0.42 * Math.pow(v, 1.5)) * (v > 0.9 ? 0.75 : 1.02);
      const y = -22 + v * (H + 22), s = 1.4 + r() * r() * 3.6;
      if (y < 5) continue;
      const q = V3(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad);
      bushes.push({ m: mat4TRS([q.x, q.y, q.z], [0, r() * TAU, 0], [s, s * 0.7, s]), c: r() < 0.08 ? blossom(r) : greens(r) });
      if (r() < 0.42) extras.hang.push([q, 5 + r() * 22, greens(r)]);
    }
  });

  buildCarvings(scene, shadowRock, r, extras);
  buildBridge(scene, shadowRock, r, extras);

  // hanging vines: strands of leaves dropping from ledges
  const leaves = [];
  const strand = (x, y0, z, len, tint, follow, sway) => {
    const ph = r() * TAU;
    for (let d = 0; d < len; d += 0.85) {
      const y = y0 - d;
      if (y < 3) break;
      const px = follow ? follow(y) : x;
      for (let j = 0; j < 2; j++) {
        const s = (1.6 - 0.8 * d / len) * (0.7 + r() * 0.7);
        leaves.push({ m: mat4TRS([px + (r() - 0.5) * 1.8, y + (r() - 0.5), z + Math.sin(d * 0.11 + ph) * sway + (r() - 0.5) * 1.8], [r() * TAU, r() * TAU, r() * TAU], [s, s * 1.5, s]), c: tint });
      }
    }
  };
  for (const [p, side, len, flat] of strands) {
    const tint = r() < 0.05 ? blossom(r) : greens(r);
    strand(p.x, p.y, p.z, len, tint, flat ? null : y => {
      const inner = canyonHalfWidth(p.z) + wallOffset(y, p.z, side) - 1.4;
      return side * Math.min(Math.abs(p.x) - 1.2, inner + Math.sin((p.y - y) * 0.17) * 0.5);
    }, flat ? 0.8 : 2.4);
  }
  for (const [p, len, tint] of extras.hang) strand(p.x, p.y, p.z, len, tint, null, 1.0);

  const quad = new THREE.PlaneGeometry(1, 1);
  const vines = instanced(quad, makeLeafMat(0.16), leaves, leafShadowMat(0.16));
  const bush = instanced(bushGeometry(110, 0.34, 3), makeLeafMat(0.12), bushes, leafShadowMat(0.12));
  const cy = instanced(cypressGeometry(), makeLeafMat(0.02, 0), cypress, makeDepthMat(LEAF_VS, { uSway: val(0.02) }));
  const [trunk, crown] = pineGeometry();
  const trunks = instanced(trunk, makeLeafMat(0.02, 0), pines.map(p => ({ m: p.m, c: [0.12, 0.065, 0.035] })), makeDepthMat(LEAF_VS, { uSway: val(0.02) }));
  const crowns = instanced(crown, makeLeafMat(0.1), pines, leafShadowMat(0.1));
  scene.add(vines, bush, cy, trunks, crowns);

  const cragShadow = makeDepthMat(ROCK_VS);
  for (let k = 0; k < 3; k++) {
    if (crags[k].length) scene.add(instanced(rockGeometry(k * 29 + 4, 9), rockMat, crags[k], cragShadow));
  }
  for (let k = 0; k < 4; k++) {
    if (!stackLists[k].length) continue;
    const m = instanced(stackGeos[k], rockMat, stackLists[k], shadowRock);
    m.layers.enable(LAYER_UNDER);
    scene.add(m);
  }
}

function cypressGeometry() {
  const g = new THREE.SphereGeometry(1, 18, 28);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = (y + 1) / 2;
    const taper = Math.pow(1 - t, 0.45) * Math.min(1, t * 4 + 0.35) * 1.25;
    const k = 1 + noise3(x * 5, y * 11, z * 5) * 0.34;
    const l = Math.hypot(x, z) || 1;
    p.setXYZ(i, (x / l) * taper * k * Math.min(1, Math.hypot(x, z) * 3), y, (z / l) * taper * k * Math.min(1, Math.hypot(x, z) * 3));
  }
  g.computeVertexNormals();
  return g;
}

// ----- under the water -----
const MOSAIC = { x: -9, z: -24, r: 15 };
function seabedY(x, z) {
  let d;
  if (z > -860) {
    const edge = canyonHalfWidth(z) - Math.abs(x);
    d = 2.6 + 8.5 * smooth(-12, 95, edge);
  } else {
    const dx = x, dz = z - BAY.z, rad = Math.hypot(dx, dz);
    const inShore = bayShore(Math.atan2(dz, dx)) - rad;
    d = 2.5 + 14 * smooth(0, 320, inShore);
    d = lerp(11, d, smooth(-860, -1020, z));
  }
  d += fbm(x * 0.027, 0.5, z * 0.027, 4) * 6.5 + fbm(x * 0.12, 3.3, z * 0.12, 3) * 1.1;
  // an ancient terrace lies level just beneath the surface near the start
  d = lerp(4.6, d, smooth(MOSAIC.r - 1, MOSAIC.r + 24, Math.hypot(x - MOSAIC.x, z - MOSAIC.z)));
  return -Math.max(1.5, d);
}

const SEABED_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vLocal;
uniform vec3 uMosaic;
void main() {
  vec3 p = vWorld;
  vec3 n = normalize(vNormal);
  float warp = fbm3(p * 0.09) * 11.0;
  float rip = sin(p.x * 1.15 + p.z * 0.55 + warp);
  n = normalize(n + vec3(0.30, 0.0, 0.15) * cos(p.x * 1.15 + p.z * 0.55 + warp));
  vec3 alb = mix(vec3(0.74, 0.62, 0.40), vec3(0.95, 0.87, 0.64), fbm3(p * 0.07));
  alb *= 0.84 + 0.16 * rip;
  float rockm = smoothstep(0.53, 0.62, fbm3(p * 0.045 + 3.0));
  vec3 rockCol = mix(vec3(0.16, 0.14, 0.10), vec3(0.46, 0.37, 0.22), fbm3(p * 0.5));
  rockCol = mix(rockCol, vec3(0.34, 0.09, 0.07), smoothstep(0.62, 0.74, fbm3(p * 0.31 + 9.0)));
  alb = mix(alb, rockCol, rockm);
  float grass = smoothstep(0.54, 0.66, fbm3(p * 0.033 + 11.0)) * smoothstep(0.3, 0.6, vnoise(p * 0.7));
  alb = mix(alb, vec3(0.020, 0.105, 0.055), grass);
  // pebbles and shell grit
  float peb = vnoise(p * 2.7);
  alb *= 0.80 + 0.40 * peb;
  alb += vec3(0.25) * smoothstep(0.80, 0.9, vnoise(p * 5.3)) * (1.0 - grass);

  // drowned mosaic of the sun
  vec2 m = p.xz - uMosaic.xy;
  float r = length(m);
  if (r < uMosaic.z + 2.0) {
    float a = atan(m.y, m.x);
    vec2 cell = m * 2.1 + vec2(vnoise(p * 0.8), vnoise(p * 0.8 + 7.0)) * 0.35;
    float tone = vnoise(vec3(floor(cell) * 1.73, 3.0));
    vec2 g = abs(fract(cell) - 0.5);
    float grout = smoothstep(0.40, 0.49, max(g.x, g.y));
    float k = r / uMosaic.z;
    vec3 gold = vec3(0.98, 0.62, 0.10), blue = vec3(0.025, 0.085, 0.26), terra = vec3(0.56, 0.12, 0.05), cream = vec3(0.88, 0.82, 0.66);
    vec3 col = blue;
    float ray = smoothstep(0.05, 0.25, cos(a * 12.0) - (k - 0.2) * 1.5);
    col = mix(col, gold, ray * step(k, 0.64));
    col = mix(col, gold, step(k, 0.20));
    col = mix(col, terra, step(0.20, k) * step(k, 0.245) + step(k, 0.07));
    if (k > 0.64) col = k < 0.70 ? terra : k < 0.73 ? cream : k < 0.89 ? mix(blue, cream, step(0.0, sin(a * 36.0 + step(0.5, fract((k - 0.73) * 12.5)) * 2.2))) : k < 0.93 ? gold : terra;
    col *= 0.78 + 0.44 * tone;
    col = mix(col, vec3(0.20, 0.17, 0.12), grout * 0.75);
    float buried = max(smoothstep(0.56, 0.70, fbm3(p * 0.16 + 4.0)), smoothstep(0.96, 1.08, k));
    alb = mix(col, alb, buried);
    n = normalize(mix(vec3(0.0, 1.0, 0.0), n, buried));
  }
  float sh = sunShadow(p, vec3(0.0, 1.0, 0.0));
  float c = causticAt(p.xz * 0.043 + vec2(p.y * 0.02));
  float att = exp(p.y * 0.055);
  vec3 col = alb * (uSunColor * max(dot(n, uSunDir), 0.0) * sh * (0.62 + c * 2.3 * att) + uSkyAmb * 1.1);
  fragColor = vec4(col, 1.0);
}`;

// weld duplicate corners so displaced rocks shade smoothly
function welded(src) {
  const p = src.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let k = map.get(key);
    if (k === undefined) { k = pos.length / 3; map.set(key, k); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
function rockGeometry(seed, detail = 11) {
  const g = welded(new THREE.IcosahedronGeometry(1, detail));
  const p = g.attributes.position, ao = new Float32Array(p.count), v = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4, 4);
    const k = 1 + n * 0.85 + (ridged(v.x * 2.6, v.y * 2.6 + seed, v.z * 2.6, 3) - 0.5) * 0.3;
    v.multiplyScalar(k);
    v.y *= 0.8;
    p.setXYZ(i, v.x, v.y, v.z);
    ao[i] = clamp(0.8 + n * 0.8, 0.45, 1);
  }
  g.computeVertexNormals();
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  return g;
}

function fallenColumnGeometry(len, rad, seed) {
  return gridGeometry(120, 24, (u, v, p) => {
    const a = u * TAU, y = (v - 0.5) * len;
    const flute = 1 - 0.16 * Math.pow(Math.abs(Math.sin(a * 10)), 0.5);
    const chip = 1 + Math.min(0, noise3(Math.cos(a) * 3 + seed, y * 0.4, Math.sin(a) * 3)) * 0.28;
    const end = v === 0 || v === 1 ? 0.02 : v < 0.06 || v > 0.94 ? 1.14 : 1;
    p.set(Math.cos(a) * rad * flute * chip * end, y + (v < 0.5 ? 1 : -1) * Math.max(0, noise3(a * 3, seed)) * 0.7, -Math.sin(a) * rad * flute * chip * end);
  });
}

// wood, clay and weed seen through the water
const sunkMat = (color, rough = 1) => makeMat({
  side: THREE.DoubleSide, uniforms: { uColor: val(V3(...color)), uRough: val(rough) },
  fs: /* glsl */`
    in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vLocal;
    uniform vec3 uColor; uniform float uRough;
    void main() {
      clipWater(vWorld);
      vec3 p = vWorld, n = normalize(vNormal), v = normalize(uCamPos - p);
      if (dot(n, v) < 0.0) n = -n;
      vec3 alb = uColor * (0.65 + 0.7 * vnoise(p * vec3(1.1, 3.1, 0.7)));
      alb = mix(alb, vec3(0.045, 0.13, 0.065), smoothstep(0.52, 0.72, fbm3(p * 0.5)) * 0.75 * uRough);
      float sh = sunShadow(p, n);
      float c = causticAt(p.xz * 0.043 + vec2(p.y * 0.02));
      vec3 col = alb * (uSunColor * max(dot(n, uSunDir), 0.0) * sh * 0.75 + uSunColor * c * max(n.y, 0.15) * exp(p.y * 0.05) * 0.9 * sh + uSkyAmb * 1.2);
      col += uSunColor * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 18.0) * (1.0 - uRough) * 0.8;
      fragColor = vec4(col, 1.0);
    }`,
});

const GRASS_VS = /* glsl */`
in vec3 aTint; uniform float uTime;
out vec3 vWorld; out vec3 vNormal; out vec2 vUv; out vec3 vTint;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  float ph = w.x * 0.21 + w.z * 0.17;
  w.xz += vec2(sin(uTime * 1.1 + ph), cos(uTime * 0.85 + ph * 1.3)) * uv.y * uv.y * 0.75;
  vWorld = w.xyz; vUv = uv; vTint = aTint;
  vNormal = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GRASS_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vTint;
void main() {
  clipWater(vWorld);
  float c = causticAt(vWorld.xz * 0.043 + vec2(vWorld.y * 0.02));
  vec3 col = vTint * (0.35 + 0.9 * vUv.y) * (uSkyAmb * 1.5 + uSunColor * (0.35 + c * 1.1) * sunShadow(vWorld, vec3(0.0, 1.0, 0.0)));
  fragColor = vec4(col, 1.0);
}`;
function grassClump() {
  const pos = [], nor = [], uv = [], idx = [], r = rng(88);
  for (let b = 0; b < 16; b++) {
    const a = r() * TAU, d = r() * 0.8, h = 0.55 + r() * 0.55, w = 0.055 + r() * 0.04;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d, tilt = r() * TAU, lean = 0.15 + r() * 0.35, base = pos.length / 3;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, k = w * (1 - t * t * 0.8);
      const x = bx + Math.cos(tilt) * lean * t * t, z = bz + Math.sin(tilt) * lean * t * t, y = h * t;
      for (const s of [-1, 1]) { pos.push(x - Math.sin(tilt) * k * s, y, z + Math.cos(tilt) * k * s); nor.push(0, 1, 0); uv.push((s + 1) / 2, t); }
      if (i < 4) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// the ribs of a merchant ship that did not make it through
function buildWreck(under, scene) {
  const ship = new THREE.Group();
  ship.position.set(21, seabedY(21, -108) + 0.6, -108);
  ship.rotation.set(0.04, 0.42, 0.5, 'YXZ');
  const wood = sunkMat([0.20, 0.105, 0.045]), r = rng(63);
  const half = z => 5.4 * Math.sqrt(Math.max(0.04, 1 - (z / 15.5) ** 2));
  const section = (a, z) => V3(Math.cos(a) * half(z), 4.4 - Math.sin(a) * 4.4 + Math.pow(Math.abs(z) / 15, 3) * 2.2, z);
  const parts = [];
  const tube = (pts, rad) => parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, rad, 6) });
  tube([V3(0, 3.4, -16.5), V3(0, 0.4, -12), V3(0, 0, 0), V3(0, 0.4, 12), V3(0, 4.2, 16)], 0.55);
  for (let i = -7; i <= 7; i++) {
    const z = i * 1.95, a0 = r() < 0.3 ? 0.5 + r() * 0.7 : 0.02, pts = [];
    for (let k = 0; k <= 10; k++) pts.push(section(lerp(a0, Math.PI - 0.02, k / 10), z));
    tube(pts, 0.3);
  }
  for (const a of [0.3, 0.62, 0.95, 1.25, 2.0, 2.45, 2.85]) {
    const from = a < 1.5 ? -13 + r() * 5 : -13.5, to = a < 1.5 ? 13 - r() * 6 : 13.5, pts = [];
    for (let k = 0; k <= 8; k++) pts.push(section(a, lerp(from, to, k / 8)));
    tube(pts, 0.26);
  }
  // surviving hull planking, torn along its edges
  for (const [a0, a1, za, zb] of [[0.18, 1.52, -13.5, 12.0], [1.62, 2.35, -13.8, -3.0], [1.62, 2.0, 5.0, 13.5]]) {
    parts.push({ geo: gridGeometry(10, 60, (u, v, p) => {
      const a = lerp(a0, a1, u), torn = noise3(a * 5.0, za) * 3.2;
      const z = lerp(za + torn * (a0 < 1 ? 1 : 0.4), zb + torn, v);
      p.copy(section(a, z));
      const plank = Math.abs(((a * 7.0) % 1) - 0.5);
      p.y -= plank < 0.1 ? 0.14 : 0;
    }) });
  }
  parts.push({ geo: new THREE.CylinderGeometry(0.34, 0.45, 8, 8), matrix: mat4TRS([0.6, 3.6, -1], [0.3, 0, -0.35]) });
  parts.push({ geo: new THREE.CylinderGeometry(0.22, 0.22, 11, 8), matrix: mat4TRS([-5, 0.7, 2], [Math.PI / 2, 0, 0.5]) });
  const hull = new THREE.Mesh(mergeParts(parts), wood);
  ship.add(hull);
  scene.add(ship);
  ship.traverse(o => { if (o.isMesh) o.layers.set(LAYER_UNDER_ONLY); });
}

function buildSeabed(scene) {
  const under = m => { m.layers.set(LAYER_UNDER_ONLY); scene.add(m); return m; };
  const mat = makeMat({ fs: SEABED_FS, uniforms: { uMosaic: val(V3(MOSAIC.x, MOSAIC.z, MOSAIC.r)) } });
  const sheet = (xa, xb, za, zb, nx, nz) => under(new THREE.Mesh(gridGeometry(nx, nz, (u, v, p) => {
    const x = lerp(xa, xb, u), z = lerp(za, zb, v);
    p.set(x, seabedY(x, z), z);
  }), mat));
  sheet(-290, 290, 420, -860, 290, 640);
  sheet(-1250, 1250, -859, -3100, 220, 200);

  // boulders: along both shores, some breaking the surface
  const r = rng(77), rockLists = [[], [], []], surf = [[], [], []];
  for (let i = 0; i < 1500; i++) {
    const z = lerp(320, -840, r()), side = r() < 0.5 ? -1 : 1;
    const nearWall = r() < 0.7;
    const W = canyonHalfWidth(z);
    let x = nearWall ? side * (W - 4 - Math.pow(r(), 2) * 45 + wallOffset(0, z, side) * 0.6) : side * (7 + r() * (W - 20));
    const big = Math.pow(r(), 3);
    const s = nearWall ? 1.5 + big * 11 : 0.6 + big * 3.2;
    if (Math.hypot(x - MOSAIC.x, z - MOSAIC.z) < MOSAIC.r + s + 1) continue;
    if (Math.abs(x - 21) < 9 && Math.abs(z + 108) < 19) continue;
    const y = seabedY(x, z) + s * 0.25;
    const list = y + s * 0.9 > -0.4 ? surf : rockLists;
    list[(r() * 3) | 0].push({ m: mat4TRS([x, y, z], [r() * 0.6, r() * TAU, r() * 0.6], [s, s * (0.55 + r() * 0.7), s * (0.7 + r() * 0.6)]) });
  }
  const rockMat = makeRockMat(0), rockShadow = makeDepthMat(ROCK_VS);
  for (let k = 0; k < 3; k++) {
    const g = rockGeometry(k * 13 + 1);
    if (rockLists[k].length) under(instanced(g, rockMat, rockLists[k]));
    if (surf[k].length) { const m = instanced(g, rockMat, surf[k], rockShadow); m.layers.enable(LAYER_UNDER); scene.add(m); }
  }

  // drowned colonnade: weathered fluted shafts, their capitals lying beside them
  const stone = makeRockMat(0.55);
  const place = (geo, pos, rot, ao = 0.9) => {
    const m = new THREE.Mesh(aoAttr(geo, ao), stone);
    m.position.set(...pos); m.rotation.set(...rot); under(m);
  };
  const col = (len, rad, x, z, ry, seed, lift = 0.7) => {
    place(fallenColumnGeometry(len, rad, seed), [x, seabedY(x, z) + rad * lift, z], [0, ry, Math.PI / 2]);
    const cx = x - Math.cos(ry) * (len / 2 + rad * 1.4), cz = z + Math.sin(ry) * (len / 2 + rad * 1.4);
    place(new THREE.CylinderGeometry(rad * 1.5, rad * 0.95, rad * 1.1, 20), [cx, seabedY(cx, cz) + rad * 0.7, cz], [0.3, ry, 0.5]);
    place(new THREE.BoxGeometry(rad * 3, rad * 0.55, rad * 3), [cx + 1, seabedY(cx + 1, cz + 1) + rad * 0.4, cz + 1.5], [0.15, ry + 0.4, 0.2]);
  };
  col(26, 1.9, 30, -48, 0.5, 1, 1.5); col(11, 1.9, 27, -54, -0.9, 2); col(17, 1.7, -31, -42, 2.1, 3);
  col(14, 1.7, 8, -168, 1.2, 4, 1.4); col(22, 2.2, -16, -205, -0.3, 5); col(9, 2.2, 4, -238, 0.9, 6);
  col(16, 2.0, -22, -300, 0.7, 7); col(20, 2.4, 19, -352, -0.6, 8); col(13, 2.0, -9, -430, 1.8, 9);
  for (let i = 0; i < 5; i++) { // broken stumps still standing on their bases
    const x = -27 - (i % 2) * 8, z = -76 - i * 11, h = 2.2 + ((i * 7) % 4) * 0.7, y = seabedY(x, z);
    place(new THREE.BoxGeometry(5.4, 1.4, 5.4), [x, y + 0.5, z], [0, 0.2, 0]);
    place(fallenColumnGeometry(h, 1.6, 20 + i), [x, y + 1 + h * 0.5, z], [0.05, i, 0.07]);
  }
  buildWreck(under, scene);

  // amphorae spilled from the wreck and strewn along the channel; a few are gold
  const body = new THREE.LatheGeometry([[0, -0.1], [0.1, 0], [0.4, 0.4], [0.52, 0.95], [0.44, 1.42], [0.15, 1.72], [0.13, 2.25], [0.27, 2.34], [0.27, 2.44], [0, 2.44]].map(a => new THREE.Vector2(...a)), 18);
  const handle = new THREE.TorusGeometry(0.34, 0.065, 6, 14, Math.PI * 1.1);
  const jar = mergeParts([{ geo: body },
    { geo: handle, matrix: mat4TRS([0.2, 1.82, 0], [0, 0, -Math.PI * 0.55]) },
    { geo: handle, matrix: mat4TRS([-0.2, 1.82, 0], [0, Math.PI, -Math.PI * 0.55]) }]);
  const clay = [], gold = [];
  const drop = (list, x, z, s) => list.push({ m: mat4TRS([x, seabedY(x, z) + s * 0.42, z], [(r() - 0.5) * 0.5, r() * TAU, (r() < 0.5 ? -1 : 1) * (1.25 + r() * 0.45)], [s, s, s]) });
  for (let i = 0; i < 46; i++) drop(clay, 21 + (r() - 0.65) * 17, -108 + (r() - 0.5) * 34, 1.0 + r() * 0.8);
  for (let i = 0; i < 10; i++) drop(gold, 15 + (r() - 0.5) * 8, -102 + (r() - 0.5) * 16, 0.8 + r() * 0.7);
  for (let i = 0; i < 9; i++) drop(clay, MOSAIC.x - 9 + r() * 7, MOSAIC.z + (r() - 0.5) * 22, 0.9 + r() * 0.6);
  for (let i = 0; i < 4; i++) drop(gold, MOSAIC.x + 8 + r() * 6, MOSAIC.z - 6 + r() * 10, 0.7 + r() * 0.5);
  for (let i = 0; i < 70; i++) drop(clay, (r() - 0.5) * 90, -r() * 520 - 120, 0.9 + r() * 0.9);
  under(instanced(jar, sunkMat([0.50, 0.19, 0.07], 0.7), clay));
  under(instanced(jar, sunkMat([1.0, 0.64, 0.12], 0.05), gold));

  // seagrass meadows
  const grass = [];
  for (let i = 0; i < 12000 && grass.length < 2300; i++) {
    const z = lerp(120, -700, r()), W = canyonHalfWidth(z), x = (r() < 0.5 ? -1 : 1) * (4 + Math.pow(r(), 0.8) * (W - 12));
    if (noise3(x * 0.05, 7.1, z * 0.05) < 0.14 || Math.hypot(x - MOSAIC.x, z - MOSAIC.z) < MOSAIC.r + 1.5) continue;
    const y = seabedY(x, z), h = Math.min(-y - 0.8, 1.6 + r() * 2.8);
    if (h < 0.8) continue;
    const s = 1.2 + r() * 1.6;
    grass.push({ m: mat4TRS([x, y - 0.2, z], [0, r() * TAU, 0], [s, h, s]), c: r() < 0.8 ? [0.035 + r() * 0.05, 0.17 + r() * 0.12, 0.045] : [0.22, 0.17, 0.035] });
  }
  under(instanced(grassClump(), makeMat({ vs: GRASS_VS, fs: GRASS_FS, side: THREE.DoubleSide }), grass));
}

// ----- two schools of fish -----
function buildFish(scene) {
  const g = new THREE.SphereGeometry(1, 10, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 0.12, y = p.getY(i) * 0.26, z = p.getZ(i) * 0.85;
    if (z > 0.4) { const t = (z - 0.4) / 0.45; y *= 0.35 + t * 1.5; x *= 1 - t * 0.7; }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const mat = makeMat({
    vs: /* glsl */`
      uniform float uTime;
      out vec3 vWorld; out vec3 vNormal;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec3 q = position;
        q.x += sin(uTime * 9.0 + q.z * 3.2 + float(gl_InstanceID) * 1.7) * 0.13 * (q.z + 0.85);
        vec4 w = m * vec4(q, 1.0); vWorld = w.xyz; vNormal = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fs: `in vec3 vWorld; in vec3 vNormal;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 alb = mix(vec3(0.5, 0.55, 0.55), vec3(0.03, 0.07, 0.11), smoothstep(-0.3, 0.5, n.y));
        vec3 col = alb * (uSunColor * max(dot(n, uSunDir), 0.0) + uSkyAmb);
        col += uSunColor * pow(max(dot(reflect(-uSunDir, n), normalize(uCamPos - vWorld)), 0.0), 12.0) * 0.6;
        fragColor = vec4(col, 1.0);
      }`,
  });
  const N = 190, mesh = new THREE.InstancedMesh(g, mat, N);
  mesh.frustumCulled = false;
  mesh.layers.set(LAYER_UNDER_ONLY);
  scene.add(mesh);
  const r = rng(9);
  const school = Array.from({ length: N }, (_, i) => ({
    k: i < 120 ? 0 : 1, a: r() * TAU, rad: 1 + r() * 6, h: r(), sp: 0.8 + r() * 0.4, s: 0.6 + r() * 0.55,
  }));
  const dummy = new THREE.Object3D();
  return t => {
    school.forEach((f, i) => {
      const cz = f.k === 0 ? -34 - t * 7.2 : -190 - t * 3.5;
      const cx = f.k === 0 ? -8 + Math.sin(t * 0.33) * 6 : 12 + Math.sin(t * 0.21 + 2) * 9;
      const a = f.a + t * 0.55 * f.sp;
      const x = cx + Math.cos(a) * f.rad, z = cz + Math.sin(a) * f.rad * 1.7;
      dummy.position.set(x, -1.2 - f.h * 2.6 + Math.sin(t * 1.7 + f.a) * 0.2, z);
      dummy.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a) * 1.7), 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
