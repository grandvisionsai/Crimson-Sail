// ---------- the sunlit bay: white limestone headlands, cliffside palaces, hazed ranges ----------
const BAY = { z: -1900, R: 1100 };
const SEA_GAP = -0.28; // angle (atan2(z, x) from the bay centre) left open to the sea, toward the sun

// terraced headlands standing in the bay. tiers = [ledge height, radius fraction above that ledge]
const BAY_CRAGS = [
  { x: -318, z: -1378, rad: 168, tiers: [[42, 0.80], [86, 0.60], [128, 0]], seed: 1.7 },
  { x: 70, z: -2290, rad: 186, tiers: [[46, 0.77], [94, 0.52], [138, 0]], seed: 5.3 },
  { x: 492, z: -1140, rad: 118, tiers: [[30, 0.76], [58, 0.52], [84, 0]], seed: 9.1 },
];

function bayShore(th) {
  return BAY.R + noise3(Math.cos(th) * 2.6, Math.sin(th) * 2.6, 4) * 130 + noise3(Math.cos(th) * 8, Math.sin(th) * 8, 9) * 45;
}
// land height at polar (th, rho = distance beyond the shoreline): sheer white cliffs, then terraces
function bayLand(th, rho, x, z) {
  const gap = 1 - smooth(0.40, 0.58, Math.abs(angDiff(th, SEA_GAP)));
  const Hc = 62 + 96 * clamp(noise3(th * 4.1, 2.2) + 0.45, 0, 1) + 14 * noise3(th * 17, 5);
  const Hm = 40 + 100 * clamp(noise3(th * 2.7 + 4, 7.7) + 0.45, 0, 1);
  let y = rho < 0 ? rho * 0.35 - 1 : 0;
  if (rho >= 0) {
    y = Hc * smooth(-3, 17, rho + noise3(x * 0.026, z * 0.026) * 13);
    const up = smooth(55, 620, rho) * Hm;
    const step = 30, f = up / step - Math.floor(up / step);
    y += (Math.floor(up / step) + smooth(0.62, 1.0, f)) * step;
    y += fbm(x * 0.0105, 1.5, z * 0.0105, 4) * 44 * smooth(10, 110, rho) + fbm(x * 0.05, 8, z * 0.05, 3) * 8 * smooth(0, 30, rho);
    y -= smooth(820, 1100, rho) * y * 1.05;
  }
  y = lerp(y, -28, gap);
  // keep the canyon mouth open
  if (z > -1240) {
    const mouth = 1 - smooth(170, 250, Math.abs(x) - Math.max(0, -z - 830) * 0.55);
    y = lerp(y, -24, mouth * smooth(-1240, -1130, z));
  }
  return y;
}
function bayHeight(x, z) {
  const th = Math.atan2(z - BAY.z, x), rho = Math.hypot(x, z - BAY.z) - bayShore(th);
  return bayLand(th, rho, x, z);
}

const cragRadius = (c, a) => c.rad * (1 + 0.30 * noise3(Math.cos(a) * 1.5 + c.seed, Math.sin(a) * 1.5, 0.5) + 0.13 * noise3(Math.cos(a) * 3.8, Math.sin(a) * 3.8, c.seed));
const cragFlute = (c, a, y) => (ridged(Math.cos(a) * 8 + c.seed, y * 0.016, Math.sin(a) * 8, 3) - 0.5) * c.rad * 0.085
  + noise3(Math.cos(a) * 28, y * 0.11, Math.sin(a) * 28 + c.seed) * c.rad * 0.018;
const cragPoint = (c, a, rf, y, extra = 0, out = V3()) => {
  const r = cragRadius(c, a) * rf + extra;
  return out.set(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r);
};

function cragGeometry(c) {
  const prof = [[1.15, -30, 0.8], [1.07, -3, 0.9], [1.02, 5, 0.8]];
  let rfPrev = 1.0, yPrev = 5;
  for (const [H, rf] of c.tiers) {
    for (let j = 1; j <= 18; j++) {
      const t = j / 18;
      prof.push([rfPrev * (1 - 0.035 * t) + (j > 15 ? 0.012 : 0), lerp(yPrev, H, t), 0.7 + 0.36 * smooth(0, 0.45, t)]);
    }
    const lip = prof[prof.length - 1][0];
    prof.push([lip, H, 1.05]);
    if (rf > 0) {
      for (let j = 1; j <= 4; j++) prof.push([lerp(lip, rf, j / 4), H + 0.02 * j, 0.98 - 0.16 * smooth(0.5, 1, j / 4)]);
      prof.push([rf, H + 0.08, 0.7]);
    } else {
      for (let j = 1; j <= 8; j++) { const t = j / 8; prof.push([lip * (1 - t), H + 3 * Math.sin(t * 1.5708), 0.95]); }
    }
    rfPrev = rf; yPrev = H;
  }
  const nu = 300, n = prof.length - 1;
  const geo = gridGeometry(nu, n, (u, v, p) => {
    const j = Math.round(v * n), [rf, y, ao] = prof[j], a = u * TAU;
    const fl = cragFlute(c, a, y) * Math.min(1, rf * 2.2);
    const r = cragRadius(c, a) * rf + fl;
    p.set(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r);
    return clamp(ao * (1 + (fl / c.rad) * 3.2), 0.4, 1.1);
  }, { flip: true, extra: 'aAo' });
  const nor = geo.attributes.normal, a = V3(), b = V3();
  for (let j = 0; j <= n; j++) {
    const i0 = j * (nu + 1), i1 = i0 + nu;
    a.fromBufferAttribute(nor, i0).add(b.fromBufferAttribute(nor, i1)).normalize();
    nor.setXYZ(i0, a.x, a.y, a.z); nor.setXYZ(i1, a.x, a.y, a.z);
  }
  return geo;
}

const LIME_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo;
uniform float uGreen;
void main() {
  clipWater(vWorld);
  vec3 p = vWorld;
  vec3 ng = normalize(vNormal);
  if (!gl_FrontFacing) ng = -ng;
  float dist = length(p - uCamPos);
  float bf = 1.0 / (1.0 + dist * 0.0014);
  vec3 n = bumpNormal(ng, p * vec3(1.0, 0.3, 1.0), 0.11, 0.85 * bf + 0.15);
  n = bumpNormal(n, p * vec3(1.0, 1.7, 1.0), 0.34, 0.5 * bf);
  float s = (p.y + fbm3(p * 0.018) * 16.0) * 0.12;
  float band = vnoise(vec3(0.5, s, 0.5));
  vec3 alb = mix(vec3(0.72, 0.58, 0.43), vec3(0.93, 0.87, 0.75), smoothstep(0.22, 0.72, band));
  alb *= 0.84 + 0.32 * fbm3(p * 0.055);
  alb *= 1.0 - 0.16 * smoothstep(0.66, 0.96, abs(fract(s * 2.3) - 0.5) * 2.0);
  float side = 1.0 - smoothstep(0.35, 0.8, abs(ng.y));
  float stain = fbm3(vec3(p.x * 0.085, p.y * 0.007, p.z * 0.085));
  alb = mix(alb, vec3(0.42, 0.34, 0.27), smoothstep(0.52, 0.68, stain) * 0.62 * side);
  alb = mix(alb, vec3(0.80, 0.52, 0.30), smoothstep(0.55, 0.72, fbm3(p * 0.012 + 7.0)) * 0.45);
  float veg = smoothstep(0.62, 0.92, ng.y + (fbm3(p * 0.055) - 0.5) * 1.3) * smoothstep(5.0, 14.0, p.y);
  float scrub = smoothstep(0.565, 0.67, fbm3(p * vec3(0.032, 0.016, 0.032) + 3.0) + (ng.y - 0.2) * 0.12) * smoothstep(10.0, 40.0, p.y);
  veg = max(veg, scrub * uGreen);
  alb = mix(alb, mix(vec3(0.045, 0.080, 0.028), vec3(0.19, 0.21, 0.062), fbm3(p * 0.23)), veg);
  float wet = (1.0 - smoothstep(0.6, 4.5, p.y)) * smoothstep(-3.0, -0.6, p.y);
  alb *= mix(1.0, 0.42, wet);
  float sh = sunShadow(p, ng);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 glow = uSunColor * vec3(0.27, 0.19, 0.13) * max(dot(n, normalize(vec3(-uSunDir.x * 0.6, 0.12, 1.0))), 0.0);
  vec3 col = alb * (uSunColor * ndl * sh * 0.9 + (hemi(n) * 0.72 + glow * 0.85) * vAo
    + uFillColor * max(dot(n, uFillDir), 0.0) * 0.55 * vAo + waterBounce(p, ng) * 0.7);
  vec3 v = normalize(uCamPos - p);
  col += uSunColor * alb * pow(1.0 - max(dot(n, v), 0.0), 3.0) * pow(max(dot(-v, uSunDir), 0.0), 2.0) * 0.5 * (0.35 + 0.65 * sh);
  fragColor = vec4(atmosphere(col, p), 1.0);
}`;

const CRAG_FOAM_VS = /* glsl */`
in float aV; out vec3 vWorld; out float vV;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz; vV = aV;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CRAG_FOAM_FS = /* glsl */`
in vec3 vWorld; in float vV;
void main() {
  clipWater(vWorld);
  float n = vnoise(vec3(vWorld.xz * 0.11, uTime * 0.45)) * 0.6 + vnoise(vec3(vWorld.xz * 0.37, uTime * 0.8)) * 0.4;
  float lap = sin(vV * 13.0 - uTime * 1.6 + n * 6.0);
  float a = smoothstep(1.0, 0.1, vV) * smoothstep(0.44, 0.76, n + lap * 0.13 + (1.0 - smoothstep(0.0, 0.35, vV)) * 0.24);
  if (a < 0.01) discard;
  vec3 col = vec3(0.84, 0.91, 0.92) * (uSunColor * 0.26 * sunShadow(vWorld, vec3(0.0, 1.0, 0.0)) + uSkyAmb * 0.95);
  fragColor = vec4(atmosphere(col, vWorld), a * 0.9);
}`;

// little silver cascades spilling from the palace gardens
const CASCADE_FS = /* glsl */`
in vec3 vWorld; in vec2 vUv;
void main() {
  clipWater(vWorld);
  float n = vnoise(vec3(vUv.x * 7.0, vUv.y * 0.07 - uTime * 2.2, 3.0)) * 0.6 + vnoise(vec3(vUv.x * 17.0, vUv.y * 0.22 - uTime * 4.6, 9.0)) * 0.4;
  float a = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.28, 0.62, n) * smoothstep(0.0, 4.0, vWorld.y);
  vec3 v = normalize(vWorld - uCamPos);
  vec3 col = vec3(0.86, 0.93, 0.95) * (uSkyAmb * 1.2 + uSunColor * (0.35 + pow(max(dot(v, uSunDir), 0.0), 4.0)));
  fragColor = vec4(atmosphere(col, vWorld), a * 0.92);
}`;
const CASCADE_VS = /* glsl */`
out vec3 vWorld; out vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const RANGE_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo;
uniform float uHazeMix; uniform vec3 uTone;
void main() {
  clipWater(vWorld);
  vec3 p = vWorld, n = normalize(vNormal);
  n = bumpNormal(n, p, 0.013, 2.4);
  vec3 alb = uTone * (0.75 + 0.7 * fbm3(p * 0.007));
  alb = mix(alb, vec3(0.50, 0.40, 0.36), smoothstep(0.52, 0.74, (1.0 - n.y) + fbm3(p * 0.016) * 0.45) * 0.55);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 col = alb * (uSunColor * ndl * 0.62 + hemi(n) * 0.62);
  vec3 rd = normalize(p - uCamPos);
  vec3 haze = textureLod(uSky, vec3(rd.x, 0.05, rd.z), 5.0).rgb * vec3(0.78, 0.80, 0.98);
  float h = clamp(uHazeMix + exp(-max(p.y, 0.0) / 110.0) * 0.26, 0.0, 0.93);
  col = mix(col, haze, h);
  col += uSunColor * vec3(1.0, 0.7, 0.4) * pow(1.0 - abs(n.z), 2.0) * pow(max(dot(rd, uSunDir), 0.0), 8.0) * 0.07;
  fragColor = vec4(col, 1.0);
}`;

const STUCCO_VS = /* glsl */`
in vec3 aTint;
out vec3 vWorld; out vec3 vNormal; out vec3 vTint; out vec3 vLocal;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz; vTint = aTint; vLocal = position;
  vNormal = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const STUCCO_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec3 vTint; in vec3 vLocal;
uniform float uGold, uBaseAo;
void main() {
  clipWater(vWorld);
  vec3 p = vWorld, n = normalize(vNormal);
  vec3 v = normalize(uCamPos - p);
  if (dot(n, v) < -0.25) n = -n;
  float sh = sunShadow(p, n);
  vec3 col;
  if (uGold > 0.5) {
    vec3 r = reflect(-v, n);
    vec3 env = textureLod(uSky, vec3(r.x, abs(r.y), r.z), 2.0).rgb;
    vec3 F = vTint + (1.0 - vTint) * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    float glint = pow(max(dot(r, uSunDir), 0.0), 60.0) * 14.0 + pow(max(dot(r, uSunDir), 0.0), 7.0) * 1.4;
    col = F * (env * 0.95 + uSunColor * (glint * (0.3 + 0.7 * sh) + max(dot(n, uSunDir), 0.0) * sh * 0.5) + hemi(n) * 0.3
      + uSunColor * 0.16);
  } else {
    vec3 alb = vTint * (0.93 + 0.14 * vnoise(p * 0.21)) * (0.96 + 0.08 * vnoise(p * 1.3));
    alb *= 1.0 - smoothstep(0.54, 0.72, fbm3(vec3(p.x * 0.18, p.y * 0.025, p.z * 0.18))) * 0.13;
    float ao = mix(1.0, mix(0.55, 1.0, smoothstep(-0.5, -0.20, vLocal.y)), uBaseAo);
    // warm light thrown back by the glittering bay onto the facades that face you
    vec3 seaGlow = uSunColor * vec3(0.28, 0.205, 0.14) * max(dot(n, normalize(vec3(-uSunDir.x * 0.6, 0.12, 1.0))), 0.0);
    col = alb * (uSunColor * max(dot(n, uSunDir), 0.0) * sh * 1.0 + hemi(n) * 0.70 * ao + seaGlow * ao
      + uFillColor * max(dot(n, uFillDir), 0.0) * 0.6 + waterBounce(p, n) * 0.55);
    col += uSunColor * alb * pow(1.0 - max(dot(n, v), 0.0), 2.5) * pow(max(dot(-v, uSunDir), 0.0), 2.0) * 0.65 * (0.4 + 0.6 * sh);
  }
  fragColor = vec4(atmosphere(col, p), 1.0);
}`;
const WINDOW_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec3 vTint; in vec3 vLocal;
void main() {
  clipWater(vWorld);
  vec3 v = normalize(uCamPos - vWorld);
  vec3 r = reflect(-v, normalize(vNormal));
  vec3 col = vec3(0.085, 0.068, 0.082) * (1.0 + 1.2 * smoothstep(0.55, 0.0, vLocal.y)) + textureLod(uSky, vec3(r.x, abs(r.y), r.z), 3.0).rgb * 0.06
    + vTint * (1.15 - vLocal.y * 0.7) * (0.86 + 0.14 * sin(uTime * 3.0 + vWorld.x));
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;

function buildBay(scene) {
  const r = rng(2024);
  const limeMat = (green, extra = {}) => makeMat({ vs: ROCK_VS, fs: LIME_FS, uniforms: { uGreen: val(green) }, side: THREE.DoubleSide, ...extra });
  const rockShadow = makeDepthMat(ROCK_VS);
  const solid = (geo, mat, under = true, casts = true) => {
    const m = new THREE.Mesh(geo, mat);
    if (casts) m.userData.shadowMat = rockShadow;
    if (under) m.layers.enable(LAYER_UNDER);
    scene.add(m);
    return m;
  };

  // ---- the ring of white cliffs ----
  const terrain = (nu, nv, fn) => {
    const geo = gridGeometry(nu, nv, (u, v, p) => { fn(u * TAU, v, p); });
    const pos = geo.attributes.position, ao = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) ao[i] = clamp(0.74 + noise3(pos.getX(i) * 0.03, pos.getY(i) * 0.04, pos.getZ(i) * 0.03) * 0.55 + smooth(0, 90, pos.getY(i)) * 0.22, 0.5, 1.08);
    geo.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
    return geo;
  };
  const land = terrain(1500, 150, (th, v, p) => {
    const rho = -50 + 1160 * Math.pow(v, 1.9);
    const rr = bayShore(th) + rho;
    const x = Math.cos(th) * rr, z = BAY.z + Math.sin(th) * rr;
    const y = bayLand(th, rho, x, z);
    // buttresses and chimneys in the cliff face
    const jut = ((ridged(x * 0.034, y * 0.012, z * 0.034, 3) - 0.5) * 30 + fbm(x * 0.09, y * 0.09, z * 0.09, 3) * 7) * gauss(rho - 9, 34);
    p.set(x - Math.cos(th) * jut, y, z - Math.sin(th) * jut);
  });
  solid(land, limeMat(1.0));

  // ---- layered ranges fading into the evening ----
  const ranges = [[2350, 3150, 310, 3, 0.26, [0.070, 0.095, 0.042]], [3500, 4600, 520, 11, 0.52, [0.095, 0.092, 0.115]], [5300, 6900, 800, 23, 0.72, [0.10, 0.105, 0.185]]];
  for (const [r0, r1, h, seed, hz, tone] of ranges) {
    const geo = terrain(900, 36, (th, v, p) => {
      const rr = lerp(r0, r1, v), x = Math.cos(th) * rr, z = BAY.z + Math.sin(th) * rr;
      const gap = 1 - smooth(0.40, 0.72, Math.abs(angDiff(th, SEA_GAP)));
      const front = 1 - smooth(0.22, 0.62, Math.abs(angDiff(th, Math.PI / 2)));
      const f = 1.5 / h;
      const ridge = Math.pow(Math.sin(Math.PI * v), 1.15) * h * clamp(0.50 + 0.85 * fbm(x * f * 0.55, seed, z * f * 0.55, 4) + 0.40 * (ridged(x * f * 1.4, seed + 2, z * f * 1.4, 4) - 0.45) + 0.07 * fbm(x * f * 7, seed, z * f * 7, 3), 0.08, 1.2);
      const isle = Math.max(0, noise3(x * 0.0021, 9 + seed, z * 0.0021) - 0.24) * h * 0.42 * Math.sin(Math.PI * v);
      p.set(x, lerp(lerp(ridge, isle - 16, gap), -40, front) - 8, z);
    });
    solid(geo, makeMat({ vs: ROCK_VS, fs: RANGE_FS, side: THREE.DoubleSide, uniforms: { uHazeMix: val(hz), uTone: val(V3(...tone)) } }), false, false);
  }

  // ---- headlands ----
  const foamMat = makeMat({ vs: CRAG_FOAM_VS, fs: CRAG_FOAM_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  for (const c of BAY_CRAGS) {
    solid(cragGeometry(c), limeMat(0.7));
    const foam = new THREE.Mesh(gridGeometry(300, 3, (u, v, p) => {
      const a = u * TAU;
      cragPoint(c, a, lerp(1.0, 1.12, v), 0.55, cragFlute(c, a, 0) + v * 9, p);
      return v;
    }, { extra: 'aV' }), foamMat);
    foam.renderOrder = 8;
    scene.add(foam);
  }

  // ---- architecture kit ----
  const parts = { box: [], col: [], dome: [], gdome: [], gold: [], cone: [], drum: [], ped: [], win: [], arch: [], cyp: [], bloom: [], pine: [] };
  const white = () => { const t = r(), k = 0.80 + r() * 0.12; return t < 0.72 ? [k, k * 0.955, k * 0.875] : t < 0.9 ? [k, k * 0.865, k * 0.69] : [k * 0.99, k * 0.815, k * 0.70]; };
  const trim = [0.94, 0.89, 0.77];
  const terra = () => [0.56 + r() * 0.15, 0.17 + r() * 0.08, 0.07];
  const blue = [0.06, 0.20, 0.50];
  const goldC = [1.0, 0.70, 0.25];
  const winCol = () => (r() < 0.26 ? [2.8, 1.3, 0.36] : [0, 0, 0]);
  const green = () => [0.022 + r() * 0.025, 0.068 + r() * 0.045, 0.026];
  const base = new THREE.Matrix4(), tmp = new THREE.Matrix4();
  const put = (list, x, y, z, sx, sy, sz, c, ry = 0, rx = 0) => {
    tmp.copy(base).multiply(mat4TRS([x, y, z], [rx, ry, 0], [sx, sy, sz]));
    parts[list].push({ m: tmp.clone(), c });
  };
  const frame = (x, y, z, face, S) => base.copy(mat4TRS([x, y, z], [0, face, 0], [S, S, S]));
  const opening = (x, y, z, w, h, c = [0, 0, 0], ry = 0) => put('win', x, y, z, w, h / 1.2, 1, c, ry);
  const cypress = (x, y, z, h) => put('cyp', x, y + h * 0.46, z, h * 0.13, h * 0.5, h * 0.13, green());
  const pine = (x, y, z, h) => {
    put('drum', x, y + h * 0.4, z, h * 0.045, h * 0.8, h * 0.045, [0.18, 0.09, 0.05]);
    put('pine', x, y + h * 0.84, z, h * 0.56, h * 0.20, h * 0.56, green());
    put('pine', x + h * 0.22, y + h * 0.76, z - h * 0.1, h * 0.32, h * 0.13, h * 0.32, green());
  };
  const bougain = (x, y, z, w, h) => put('bloom', x, y, z, w, h, w * 0.5, r() < 0.7 ? [0.66, 0.035, 0.24] : [0.78, 0.15, 0.06]);

  // a row of tall round-headed arches between pilasters, with a cornice above
  const arcade = (x0, x1, y0, z, n, h, lit = 0.12) => {
    const bay = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      opening(x0 + (i + 0.5) * bay, y0 + 0.2, z + 0.12, bay * 0.66, h * 0.80, r() < lit ? [2.4, 1.1, 0.3] : [0, 0, 0]);
    }
    for (let i = 0; i <= n; i++) put('box', x0 + i * bay, y0 + h / 2, z + 0.4, bay * 0.17, h, 1.7, trim);
    put('box', (x0 + x1) / 2, y0 + h - 0.35, z + 0.3, x1 - x0 + bay * 0.2, h * 0.09 + 0.3, 2.6, trim);
  };
  const balustrade = (x0, x1, y, z) => {
    const n = Math.round((x1 - x0) / 2.6);
    for (let i = 0; i <= n; i++) put('box', lerp(x0, x1, i / n), y + 0.8, z, 0.7, 1.6, 0.7, trim);
    put('box', (x0 + x1) / 2, y + 1.85, z, x1 - x0 + 0.7, 0.55, 1.2, trim);
  };
  const windows = (cx, y, z, w, n, ww, wh) => {
    for (let i = 0; i < n; i++) {
      const x = cx - w / 2 + (i + 0.5) * (w / n);
      put('box', x, y + wh * 0.5, z - 0.05, ww * 1.45, wh * 1.2, 0.5, trim);
      opening(x, y, z + 0.26, ww, wh, winCol());
    }
  };
  const block = (x, y0, z, w, h, d, c, storeys = 1) => {
    put('box', x, y0 + h / 2, z, w, h, d, c);
    put('box', x, y0 + h + 0.55, z, w + 1.8, 1.1, d + 1.8, trim);
    const sh = h / storeys;
    const n = Math.max(2, Math.round(w / 7)), m = Math.max(1, Math.round(d / 8));
    for (let s = 0; s < storeys; s++) {
      windows(x, y0 + s * sh + sh * 0.18, z + d / 2, w * 0.9, n, Math.min(3.4, (w / n) * 0.48), sh * 0.62);
      if (s) put('box', x, y0 + s * sh, z, w + 0.9, 0.5, d + 0.9, trim);
      for (const dir of [-1, 1]) for (let i = 0; i < m; i++) opening(x + dir * (w / 2 + 0.25), y0 + s * sh + sh * 0.18, z - (d * 0.85) / 2 + (i + 0.5) * ((d * 0.85) / m), Math.min(3, (d / m) * 0.4), sh * 0.6, winCol(), dir * Math.PI / 2);
    }
  };
  const colonnade = (x, y, z, w, h, n, pediment) => {
    for (let i = 0; i < n; i++) put('col', x - w / 2 + (i / (n - 1)) * w, y, z, h * 0.058, h, h * 0.058, trim);
    put('box', x, y + h + h * 0.07, z - h * 0.15, w + h * 0.28, h * 0.14, h * 0.5, trim);
    put('box', x, y - 0.6, z - h * 0.15, w + h * 0.35, 1.2, h * 0.6, trim);
    if (pediment) {
      put('ped', x, y + h * 1.14, z - h * 0.15, w * 0.64, h * 0.38, h * 0.5, trim);
      put('gdome', x, y + h * 1.52, z + h * 0.1, h * 0.06, h * 0.09, h * 0.06, goldC);
    }
  };
  const finial = (x, y, z, s) => {
    put('gdome', x, y, z, s, s * 1.1, s, goldC);
    put('gold', x, y + s * 2.6, z, s * 0.22, s * 3.4, s * 0.22, goldC);
  };
  // drum ringed with columns under a ribbed dome
  const dome = (x, y, z, rad, gilded, peristyle = true) => {
    put('drum', x, y + rad * 0.45, z, rad * 0.86, rad * 0.9, rad * 0.86, white());
    if (peristyle) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        put('col', x + Math.sin(a) * rad * 1.06, y, z + Math.cos(a) * rad * 1.06, rad * 0.062, rad * 0.84, rad * 0.062, trim);
      }
      put('drum', x, y + rad * 0.91, z, rad * 1.18, rad * 0.14, rad * 1.18, trim);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.31;
      opening(x + Math.sin(a) * rad * 0.875, y + rad * 0.12, z + Math.cos(a) * rad * 0.875, rad * 0.22, rad * 0.55, winCol(), a);
    }
    put('drum', x, y + rad * 1.12, z, rad * 0.92, rad * 0.3, rad * 0.92, white());
    put(gilded ? 'gdome' : 'dome', x, y + rad * 1.25, z, rad * 0.93, rad * 1.14, rad * 0.93, gilded ? goldC : [0.93, 0.92, 0.88]);
    put('drum', x, y + rad * 2.46, z, rad * 0.16, rad * 0.34, rad * 0.16, trim);
    finial(x, y + rad * 2.66, z, rad * 0.2);
  };
  const campanile = (x, y0, z, w, h, roof) => {
    const c = white();
    put('box', x, y0 + h / 2, z, w, h, w, c);
    const n = Math.max(2, Math.round(h / 17));
    for (let s = 1; s <= n; s++) {
      const y = y0 + (h / n) * s;
      put('box', x, y, z, w * 1.14, 0.9, w * 1.14, trim);
      for (const [dx, dz, ry] of [[0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) opening(x + dx * (w / 2 + 0.2), y - (h / n) * 0.72, z + dz * (w / 2 + 0.2), w * 0.3, (h / n) * 0.5, winCol(), ry);
    }
    const top = y0 + h;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('box', x + dx * w * 0.39, top + w * 0.62, z + dz * w * 0.39, w * 0.2, w * 1.24, w * 0.2, c);
    put('drum', x, top + w * 0.5, z, w * 0.14, w * 0.9, w * 0.14, goldC);
    put('box', x, top + w * 1.34, z, w * 1.18, w * 0.2, w * 1.18, trim);
    if (roof === 0) dome(x, top + w * 1.4, z, w * 0.55, true, false);
    else {
      put('cone', x, top + w * 2.5, z, w * 0.82, w * 2.1, w * 0.82, roof === 1 ? terra() : goldC, Math.PI / 4);
      finial(x, top + w * 3.55, z, w * 0.13);
    }
  };
  const rotunda = (x, y, z, rad, gilded) => {
    for (let k = 0; k < 3; k++) put('drum', x, y + 0.7 + k * 1.4, z, rad * (1.32 - k * 0.08), 1.4, rad * (1.32 - k * 0.08), trim);
    const y1 = y + 4.2, h = rad * 1.15;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      put('col', x + Math.sin(a) * rad, y1, z + Math.cos(a) * rad, rad * 0.068, h, rad * 0.068, trim);
    }
    put('drum', x, y1 + h + rad * 0.1, z, rad * 1.14, rad * 0.2, rad * 1.14, trim);
    put('drum', x, y1 + h * 0.5, z, rad * 0.55, h, rad * 0.55, white());
    put('drum', x, y1 + h + rad * 0.34, z, rad * 0.92, rad * 0.3, rad * 0.92, white());
    put(gilded ? 'gdome' : 'dome', x, y1 + h + rad * 0.48, z, rad * 0.92, rad * 0.86, rad * 0.92, gilded ? goldC : [0.93, 0.92, 0.88]);
    finial(x, y1 + h + rad * 1.38, z, rad * 0.14);
  };
  const house = (w, h, d, drop = -3) => {
    const c = white();
    put('box', 0, (h + drop) / 2, 0, w, h - drop, d, c);
    const n = Math.max(2, Math.round(w / 5.5));
    for (let i = 0; i < n; i++) {
      opening(-w / 2 + (i + 0.5) * (w / n), h * 0.52, d / 2 + 0.25, w / n * 0.4, h * 0.3, winCol());
      opening(-w / 2 + (i + 0.5) * (w / n), h * 0.08, d / 2 + 0.25, w / n * 0.46, h * 0.32, winCol());
    }
    const t = r();
    if (t < 0.22) { put('drum', 0, h + 1.4, 0, w * 0.27, 2.8, w * 0.27, c); put('dome', 0, h + 2.8, 0, w * 0.3, w * 0.33, w * 0.3, r() < 0.4 ? blue : [0.93, 0.92, 0.88]); }
    else if (t < 0.56) put('cone', 0, h + 2.9, 0, w * 0.76, 5.8, d * 0.76, terra(), Math.PI / 4);
    else {
      put('box', 0, h + 0.5, 0, w + 1, 1, d + 1, trim);
      if (r() < 0.55) { put('box', w * 0.18, h + 4, -d * 0.1, w * 0.46, 7, d * 0.62, white()); put('cone', w * 0.18, h + 9.4, -d * 0.1, w * 0.36, 3.8, d * 0.5, terra(), Math.PI / 4); opening(w * 0.18, h + 2, d * 0.21 + 0.25, 2.2, 4, winCol()); }
    }
  };
  const groundUnder = (w, d) => {
    let lo = 1e9;
    const p = V3();
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0], [0, 0.5], [0, 0.7]]) {
      p.set(a * w, 0, b * d).applyMatrix4(base);
      lo = Math.min(lo, bayHeight(p.x, p.z));
    }
    return Math.max(1, lo) - base.elements[13];
  };

  // A great palace in local space: front is +z, floor of the main block at y = 13.
  // drop = how far (negative) the arcaded substructure reaches below y = 0.
  const palace = (x, y, z, face, S, { grand = false, drop = -6, towers = true, gild = false } = {}) => {
    frame(x, y, z, face, S);
    const c = white();
    const w = 104, bottom = drop;
    put('box', 0, (12 + bottom) / 2, -5, w, 12 - bottom, 46, c);
    const tiers = Math.max(1, Math.round((12 - bottom) / 17)), th = (12 - bottom) / tiers;
    for (let t = 0; t < tiers; t++) {
      arcade(-w / 2, w / 2, bottom + t * th, 18.1, t === tiers - 1 ? 13 : 9, th, 0.1);
      if (tiers > 1 && t < tiers - 1 && r() < 0.7) bougain((r() - 0.5) * 90, bottom + (t + 1) * th - 3, 21, 4 + r() * 4, 4 + r() * 5);
    }
    put('box', 0, 12.7, -4, w + 3, 1.4, 50, trim);
    balustrade(-w / 2, w / 2, 13.2, 20.4);
    const H = grand ? 36 : 27;
    block(0, 13, -10, 62, H, 24, c, 3);
    for (const s of [-1, 1]) {
      block(s * 41, 13, -7, 19, H + (grand ? 6 : 3), 27, white(), 3);
      dome(s * 41, 13 + H + (grand ? 6 : 3) + 1, -7, 7.8, grand || gild, false);
      if (grand) dome(s * 19, 13 + H + 1, -12, 6.5, false);
    }
    colonnade(0, 14, 9.5, 46, grand ? 21 : 17, grand ? 12 : 9, true);
    dome(0, 13 + H + 1.1, -11, grand ? 16 : 12.5, grand || gild);
    if (towers) for (const s of [-1, 1]) campanile(s * 57, bottom, -18, 8.5, (grand ? 78 : 56) + r() * 14 - bottom, grand ? 0 : 1 + ((r() * 2) | 0));
    for (let i = 0; i < 18; i++) {
      const cx = -48 + i * 5.7;
      if (Math.abs(cx) < 27) continue;
      cypress(cx, 13.4, 14 + r() * 3, 12 + r() * 5);
    }
    for (let i = 0; i < 5; i++) bougain(-46 + r() * 92, 9 - r() * 5, 20.6, 3 + r() * 4, 4 + r() * 6);
  };

  // ---- dressing the headlands: quay, arcaded retaining walls, stairs, terraces, crowning palace ----
  const eye = V3(-20, 45, -780);
  const worldFrame = () => base.identity();
  const outward = a => Math.atan2(Math.cos(a), Math.sin(a));
  const arcAlong = (c, a0, a1, rf, extra, bayW, fn) => {
    const n = Math.max(1, Math.round(((a1 - a0) * c.rad * rf) / bayW));
    for (let i = 0; i < n; i++) {
      const aa = a0 + ((a1 - a0) * i) / n, ab = a0 + ((a1 - a0) * (i + 1)) / n;
      const p = cragPoint(c, aa, rf, 0, extra), q = cragPoint(c, ab, rf, 0, extra);
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const face = Math.atan2(p.z - q.z, q.x - p.x); // local x runs along the chord, +z points outward
      fn((p.x + q.x) / 2, (p.z + q.z) / 2, Math.atan2(-(q.z - p.z), q.x - p.x), len, i, n, face);
    }
  };
  const chordFrame = (x, y, z, c) => {
    const face = Math.atan2(x - c.x, z - c.z);
    frame(x, y, z, face, 1);
    return face;
  };
  const retaining = (c, a0, a1, rf, y0, y1, bayW, extra) => {
    arcAlong(c, a0, a1, rf, extra, bayW, (x, z, _ry, len) => {
      chordFrame(x, y0, z, c);
      const h = y1 - y0;
      put('box', 0, h / 2, -5.5, len + 1.5, h, 8, white());
      opening(0, 1.2, -1.28, len * 0.62, h * 0.74, r() < 0.14 ? [2.6, 1.2, 0.32] : [0, 0, 0]);
      put('box', -len / 2, h / 2, -0.8, len * 0.2, h, 2.6, trim);
      put('box', 0, h - 0.4, -2.4, len + 1.2, 2.0, 7, trim);
      put('box', 0, h * 0.5, -1.2, len + 0.2, 0.5, 0.7, trim);
      balustrade(-len / 2, len / 2, h + 0.5, 0.3);
      if (r() < 0.16) bougain((r() - 0.5) * len, h * (0.5 + r() * 0.45), 0.8, 4 + r() * 4, 5 + r() * 9);
    });
  };
  const stairs = (c, a0, y0, a1, y1, rf, extra) => {
    worldFrame();
    const n = Math.ceil((y1 - y0) / 1.7);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a = lerp(a0, a1, t), y = lerp(y0, y1, t);
      const p = cragPoint(c, a, rf, 0, extra);
      const len = (Math.abs(a1 - a0) * cragRadius(c, a) * rf) / n;
      const face = Math.atan2(p.x - c.x, p.z - c.z);
      put('box', p.x, y - 2.2, p.z, len * 1.25, 4.4, 9, i % 2 ? trim : [0.66, 0.57, 0.43], face);
      if (i % 4 === 0) {
        const q = cragPoint(c, a, rf, 0, extra + 4.4);
        put('box', q.x, y + 1.6, q.z, 1.1, 3.2, 1.1, trim, face);
        put('gdome', q.x, y + 3.2, q.z, 0.8, 1.0, 0.8, goldC, face);
      }
    }
  };
  const terraceRow = (c, a0, a1, rfIn, rfOut, y, spacing) => {
    const rf = lerp(rfIn, rfOut, 0.42);
    const room = (rfOut - rfIn) * c.rad;
    arcAlong(c, a0, a1, rf, 0, spacing, (x, z, _ry, len) => {
      const face = chordFrame(x, y + 0.2, z, c);
      const t = r(), w = len * (0.52 + r() * 0.24), d = Math.min(room * 0.42, 14);
      if (t < 0.14) { for (let i = 0; i < 3; i++) cypress((i - 1) * 4.4, 0, 2 + r() * 3, 15 + r() * 8); }
      else if (t < 0.24) pine(0, 0, 0, 20 + r() * 7);
      else if (t < 0.34) { frame(x, y, z, face, 1); rotunda(0, 0, 0, Math.min(8.5, room * 0.28), r() < 0.5); }
      else {
        house(w, 11 + r() * 13, d);
        if (r() < 0.45) colonnade(0, 0.8, d / 2 + 4, w * 0.8, 8, Math.max(4, Math.round(w / 4)), false);
        if (r() < 0.5) cypress(w / 2 + 2, 0, 3, 13 + r() * 7);
      }
      if (r() < 0.35) bougain((r() - 0.5) * len, -2 - r() * 4, room * 0.28 + 3, 4 + r() * 4, 6 + r() * 8);
    });
  };

  const dressCrag = (c, { S, grand = false, spread = 1.0, bay = 15 }) => {
    const aEye = Math.atan2(eye.z - c.z, eye.x - c.x);
    const [[h0, rf1], [h1, rf2], [h2]] = c.tiers;
    // quay and its lamps at the waterline
    arcAlong(c, aEye - 1.35 * spread, aEye + 1.25 * spread, 1.02, 9, 20, (x, z, _ry, len, i) => {
      chordFrame(x, 0, z, c);
      put('box', 0, 0.2, -6, len + 1.6, 6.4, 19, trim);
      for (let k = 0; k < 3; k++) put('box', 0, 0.6 - k * 0.9, 4.4 + k * 1.5, len * 0.7, 1.0, 1.7, white());
      if (i % 2 === 0) { put('col', -len / 2, 3.4, 2.4, 0.75, 8.5, 0.75, trim); put('gdome', -len / 2, 11.9, 2.4, 1.3, 1.7, 1.3, goldC); }
      if (i % 5 === 2) { for (let k = 0; k < 6; k++) put('col', -len / 2 + (k * len) / 5, 3.4, -8, 0.8, 11, 0.8, trim); put('box', 0, 15.2, -9.5, len + 3, 1.8, 8, trim); put('cone', 0, 18.4, -9.5, len * 0.76, 4.6, 7, terra(), Math.PI / 4); }
    });
    // two storeys of arcaded walls holding up the terraces
    retaining(c, aEye - 1.05 * spread, aEye + 0.32 * spread, 1.0, 3.4, h0, bay, 7);
    retaining(c, aEye - 0.2 * spread, aEye + 0.9 * spread, rf1, h0, h1, bay * 0.82, 6);
    retaining(c, aEye - 0.72 * spread, aEye - 0.02 * spread, rf2, h1, h2 - 2, bay * 0.7, 5);
    // the processional stair, switching back up the cliff
    stairs(c, aEye + 1.12 * spread, 3, aEye + 0.5 * spread, h0, 1.0, 9);
    stairs(c, aEye - 1.2 * spread, h0, aEye - 0.6 * spread, h1, rf1, 8);
    stairs(c, aEye + 0.72 * spread, h1, aEye + 0.22 * spread, h2, rf2, 7);
    // terraces thick with villas, temples and cypress
    terraceRow(c, aEye - 2.2, aEye + 2.3, rf1, 1.0, h0, 27);
    terraceRow(c, aEye - 2.1, aEye + 2.1, rf2, rf1, h1, 25);
    // crown
    const top = h2 + 1.5, face = outward(aEye);
    palace(c.x + Math.cos(aEye) * c.rad * 0.1, top - 3, c.z + Math.sin(aEye) * c.rad * 0.1, face, S, { grand, drop: -4, towers: true, gild: true });
    for (const [da, rf, kind] of [[-1.25, 0.82, 0], [1.25, 0.8, 1], [2.5, 0.6, 0], [-2.4, 0.6, 1], [0.62, 0.9, 2], [-0.66, 0.9, 2]]) {
      const p = cragPoint(c, aEye + da, rf2 * rf, 0);
      frame(p.x, top, p.z, outward(aEye + da), 1);
      if (kind === 0) rotunda(0, -2, 0, 12 * S, true);
      else if (kind === 1) campanile(0, -4, 0, 10 * S, 62 * S, 0);
      else for (let i = 0; i < 4; i++) cypress((i - 1.5) * 6, -1, 0, (17 + r() * 8) * S);
    }
    // cypresses and pines clinging to the shoulders
    worldFrame();
    for (let i = 0; i < 90; i++) {
      const a = r() * TAU, tier = (r() * 2) | 0;
      const rf = tier === 0 ? lerp(rf1, 1.0, 0.7 + r() * 0.25) : lerp(rf2, rf1, 0.7 + r() * 0.25);
      const p = cragPoint(c, a, rf, tier === 0 ? h0 : h1);
      if (r() < 0.78) cypress(p.x, p.y - 0.5, p.z, 9 + r() * 11); else pine(p.x, p.y - 0.5, p.z, 12 + r() * 8);
    }
  };
  dressCrag(BAY_CRAGS[0], { S: 1.18 });
  dressCrag(BAY_CRAGS[1], { S: 1.38, grand: true, bay: 19 });
  dressCrag(BAY_CRAGS[2], { S: 0.8, spread: 1.05, bay: 14 });

  // ---- the great viaduct striding from the near headland to the island acropolis ----
  const viaduct = (A, B, deck) => {
    worldFrame();
    const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz), n = Math.round(len / 50), span = len / n;
    const along = Math.atan2(dx, dz), c = [0.90, 0.83, 0.68];
    const at = t => [A.x + dx * t, A.z + dz * t];
    for (let i = 0; i <= n; i++) {
      const [x, z] = at(i / n);
      put('box', x, (deck - 24) / 2, z, 17, deck + 24, 10, c, along);
      put('box', x, 2.5, z, 21, 5, 15, trim, along);
      put('box', x, deck - 24, z, 19, 1.6, 12.5, trim, along);
      put('box', x, deck + 4.4, z, 20, 4.4, 4, trim, along);
      put('gdome', x, deck + 6.6, z, 1.6, 2.6, 1.6, goldC);
    }
    for (let i = 0; i < n; i++) {
      const [x, z] = at((i + 0.5) / n);
      put('arch', x, deck - 24, z, span - 9, 22.4, 15, c, along - Math.PI / 2);
      for (const s of [-1, 1]) {
        const ox = Math.cos(along) * s * 8.2, oz = -Math.sin(along) * s * 8.2;
        for (let k = 0; k < 3; k++) {
          const [wx, wz] = at((i + (k + 0.5) / 3) / n);
          opening(wx + ox, deck + 4.8, wz + oz, span / 6, 5, [0, 0, 0], along + (s > 0 ? Math.PI / 2 : -Math.PI / 2));
        }
      }
    }
    const [mx, mz] = at(0.5);
    put('box', mx, deck, mz, 18, 3.2, len, trim, along);
    for (const s of [-1, 1]) {
      put('box', mx + Math.cos(along) * s * 7, deck + 7.2, mz - Math.sin(along) * s * 7, 2.4, 11.2, len, c, along);
      put('box', mx + Math.cos(along) * s * 7, deck + 13.2, mz - Math.sin(along) * s * 7, 3.4, 1.0, len, trim, along);
    }
  };
  {
    const [near, isle] = BAY_CRAGS;
    const a = Math.atan2(isle.z - near.z, isle.x - near.x);
    viaduct(cragPoint(near, a, 0.9, 0), cragPoint(isle, a + Math.PI, 0.9, 0), 44);
  }

  // ---- palaces along the far cliffs, their substructures striding down into the sea ----
  const gapDist = th => Math.abs(angDiff(th, SEA_GAP));
  const at = (th, rho) => {
    const rr = bayShore(th) + rho, x = Math.cos(th) * rr, z = BAY.z + Math.sin(th) * rr;
    return { x, z, y: bayHeight(x, z), face: Math.atan2(-Math.cos(th), -Math.sin(th)) };
  };
  const onCliff = (th, rho, S, o = {}) => {
    const q = at(th, rho);
    if (q.y < 20) return;
    const floor = q.y - 11 * S;
    // push the substructure all the way to the water
    palace(q.x, floor, q.z, q.face, S, { ...o, drop: Math.max(-110, (1 - floor) / S) });
  };
  {
    const TH = -1.86;
    onCliff(TH, 38, 2.1, { grand: true });
    for (const [dth, rho, S] of [[-0.13, 30, 1.15], [0.14, 34, 1.2], [-0.04, 230, 1.5], [0.09, 330, 1.2]]) onCliff(TH + dth, rho, S, { gild: true });
    for (let th = -3.02; th < -0.86; th += 0.125) {
      if (Math.abs(angDiff(th, TH)) < 0.21) continue;
      onCliff(th + (r() - 0.5) * 0.035, 22 + r() * 22, 0.66 + r() * 0.5, { towers: r() < 0.7, gild: r() < 0.45 });
      if (r() < 0.65) {
        const u = at(th + 0.062, 190 + r() * 240);
        palace(u.x, u.y - 8, u.z, u.face, 0.62 + r() * 0.5, { drop: -26, towers: r() < 0.6 });
      }
    }
    for (const th of [0.42, 0.62, 2.55, 2.8]) onCliff(th, 30, 0.8 + r() * 0.3);
  }
  // the white town: houses stacked on every ledge, densest along the cliff lip
  for (let i = 0, made = 0; i < 12000 && made < 1500; i++) {
    const th = r() < 0.82 ? -3.05 + r() * 2.2 : r() * TAU - Math.PI;
    if (gapDist(th) < 0.6) continue;
    const clusters = noise3(th * 11, 3.3);
    const rho = 14 + Math.pow(r(), 1.8) * (clusters > 0 ? 380 : 170);
    const q = at(th, rho);
    if (q.y < 12) continue;
    frame(q.x, q.y - 1.5, q.z, q.face + (r() - 0.5) * 0.5, 1.25 + r() * 0.8);
    house(10 + r() * 12, 8 + r() * 14, 10 + r() * 8, clamp(groundUnder(18, 16) / 1.5, -22, -4));
    if (r() < 0.5) cypress(10 + r() * 3, 0, 4, 12 + r() * 12);
    if (r() < 0.04) campanile(-11, -6, 0, 5.5, 34 + r() * 20, 1);
    made++;
  }
  // hanging gardens and groves
  worldFrame();
  const pos = land.attributes.position, nor = land.attributes.normal;
  const bushes = [];
  for (let i = 0; i < 80000 && bushes.length < 6500; i++) {
    const k = (r() * pos.count) | 0;
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    if (y < 8 || z > -1000 && Math.abs(x) < 400) continue;
    const up = Math.abs(nor.getY(k));
    if (up < 0.35 && r() > 0.1) continue;
    if (noise3(x * 0.011, 5, z * 0.011) < -0.04) continue;
    const s = 3 + r() * 7;
    bushes.push({ m: mat4TRS([x, y + s * 0.2, z], [0, r() * TAU, 0], [s, s * (up < 0.35 ? 1.4 : 0.75), s]), c: greens(r) });
    if (up > 0.5 && r() < 0.28) cypress(x + 5, y - 1, z, 15 + r() * 18);
  }
  // cascades from the two nearer headlands
  const fallMat = makeMat({ vs: CASCADE_VS, fs: CASCADE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const cascade = (c, da, yTop, rf, w) => {
    const aEye = Math.atan2(eye.z - c.z, eye.x - c.x), a = aEye + da;
    const geo = gridGeometry(6, 40, (u, v, p) => {
      const y = lerp(yTop, -1, v);
      cragPoint(c, a + ((u - 0.5) * w * (1 + v * 0.8)) / (c.rad * rf), lerp(rf, rf * 1.04, v), y, 9 + v * v * 9, p);
    });
    const uvs = geo.attributes.uv;
    for (let i = 0; i < uvs.count; i++) uvs.setY(i, uvs.getY(i) * (yTop + 1));
    const m = new THREE.Mesh(geo, fallMat);
    m.renderOrder = 9;
    scene.add(m);
  };
  cascade(BAY_CRAGS[0], 0.62, 86, 0.84, 10);
  cascade(BAY_CRAGS[0], -1.28, 42, 1.01, 13);
  cascade(BAY_CRAGS[2], -0.7, 58, 0.78, 8);

  // ---- instance everything ----
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const colGeo = new THREE.LatheGeometry([[0, 0], [1.5, 0], [1.5, 0.035], [1.15, 0.07], [1.0, 0.1], [0.8, 0.9], [1.12, 0.935], [1.45, 0.96], [1.45, 1.0], [0, 1.0]].map(a => new THREE.Vector2(...a)), 8);
  const domeGeo = new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2);
  const drumGeo = new THREE.CylinderGeometry(1, 1, 1, 16);
  const coneGeo = new THREE.ConeGeometry(1, 1, 4);
  const spike = new THREE.ConeGeometry(1, 1, 6);
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0); shape.lineTo(0.5, 0); shape.lineTo(0.5, 0.7); shape.absarc(0, 0.7, 0.5, 0, Math.PI, false); shape.lineTo(-0.5, 0);
  const winGeo = new THREE.ShapeGeometry(shape, 7);
  const tri = new THREE.Shape(); tri.moveTo(-0.5, 0); tri.lineTo(0.5, 0); tri.lineTo(0, 1); tri.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false });
  pedGeo.translate(0, 0, -0.5);
  const arch = new THREE.Shape();
  arch.moveTo(-0.5, 0); arch.lineTo(-0.5, 1); arch.lineTo(0.5, 1); arch.lineTo(0.5, 0); arch.lineTo(0.455, 0);
  arch.absellipse(0, 0, 0.455, 0.8, 0, Math.PI, false); arch.lineTo(-0.5, 0);
  const archGeo = new THREE.ExtrudeGeometry(arch, { depth: 1, bevelEnabled: false, curveSegments: 14 });
  archGeo.translate(0, 0, -0.5);

  const stuccoU = (gold, baseAo) => ({ uGold: val(gold), uBaseAo: val(baseAo) });
  const stucco = makeMat({ vs: STUCCO_VS, fs: STUCCO_FS, uniforms: stuccoU(0, 1), side: THREE.DoubleSide });
  const stuccoFlat = makeMat({ vs: STUCCO_VS, fs: STUCCO_FS, uniforms: stuccoU(0, 0), side: THREE.DoubleSide });
  const gilded = makeMat({ vs: STUCCO_VS, fs: STUCCO_FS, uniforms: stuccoU(1, 0) });
  const winMat = makeMat({ vs: STUCCO_VS, fs: WINDOW_FS });
  const sShadow = makeDepthMat(STUCCO_VS);
  const emit = (name, geo, mat, shadow = sShadow, under = false) => {
    if (!parts[name].length) return;
    const m = instanced(geo, mat, parts[name], shadow);
    if (under) m.layers.enable(LAYER_UNDER);
    scene.add(m);
  };
  emit('box', unit, stucco, sShadow, true);
  emit('col', colGeo, stuccoFlat);
  emit('dome', domeGeo, stuccoFlat);
  emit('gdome', domeGeo, gilded);
  emit('drum', drumGeo, stuccoFlat);
  emit('cone', coneGeo, stuccoFlat);
  emit('gold', spike, gilded, null);
  emit('ped', pedGeo, stuccoFlat);
  emit('arch', archGeo, stuccoFlat);
  emit('win', winGeo, winMat, null);
  scene.add(instanced(cypressGeometry(), makeLeafMat(0.05, 0), parts.cyp, makeDepthMat(LEAF_VS, { uSway: val(0.05) })));
  scene.add(instanced(bushGeometry(70, 0.4, 8), makeLeafMat(0.25), bushes, leafShadowMat(0.25)));
  scene.add(instanced(bushGeometry(60, 0.38, 9), makeLeafMat(0.1), parts.bloom));
  scene.add(instanced(bushGeometry(90, 0.36, 11), makeLeafMat(0.12), parts.pine, leafShadowMat(0.12)));
}
