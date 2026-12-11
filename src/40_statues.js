// ---------- the two colossi: SDF sculpture + lofted drapery + gold regalia + vines ----------

const MARBLE_VS = /* glsl */`
in float aAo;
#ifdef USE_INSTANCING
in vec3 aTint;
#endif
out vec3 vWorld; out vec3 vNormal; out float vAo; out vec3 vTint; out vec2 vUv;
void main() {
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
    vTint = aTint;
  #else
    mat4 m = modelMatrix;
    vTint = vec3(1.0);
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz; vAo = aAo; vUv = uv;
  vNormal = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const MARBLE_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo; in vec3 vTint; in vec2 vUv;
uniform float uDrowned, uMoss, uWarm, uJoints, uAoPow; uniform vec3 uKeyDir, uKeyColor;
void main() {
  clipWater(vWorld);
  vec3 p = vWorld;
  vec3 ng = normalize(vNormal);
  if (!gl_FrontFacing) ng = -ng;
  float dist = length(p - uCamPos);
  float bf = 1.0 / (1.0 + dist * 0.0032);
  vec3 n = bumpNormal(ng, p, 0.46, 0.30 * bf + 0.05);
  n = bumpNormal(n, p, 2.1, 0.24 * bf * bf);
  float big = fbm3(p * 0.012 + 3.0);                 // broad tonal fields that read from half a mile
  float warp = fbm3(p * 0.027);
  float veinA = 1.0 - abs(sin(p.x * 0.027 + p.y * 0.018 + p.z * 0.022 + warp * 11.0));
  float veinB = 1.0 - abs(sin(p.x * 0.11 - p.y * 0.085 + p.z * 0.07 + fbm3(p * 0.065) * 12.0));
  vec3 alb = mix(vec3(0.76, 0.70, 0.59), vec3(0.96, 0.935, 0.865), smoothstep(0.36, 0.62, fbm3(p * 0.05)));
  alb = mix(alb, vec3(0.90, 0.68, 0.40), smoothstep(0.47, 0.66, big) * 0.55);        // honey patina
  alb = mix(alb, vec3(0.66, 0.68, 0.70), smoothstep(0.50, 0.30, big) * 0.38);        // weathered grey
  alb = mix(alb, vec3(0.27, 0.235, 0.23), pow(veinA, 11.0) * 0.62);
  alb = mix(alb, vec3(0.55, 0.34, 0.18), pow(veinB, 20.0) * 0.6);
  // rain streaks running down from every ledge
  float streak = fbm3(vec3(p.x * 0.11, p.y * 0.0065, p.z * 0.11));
  float streak2 = vnoise(vec3(p.x * 0.44, p.y * 0.018, p.z * 0.44));
  float st = smoothstep(0.47, 0.66, streak) * (0.5 + 0.5 * smoothstep(0.35, 0.7, streak2));
  alb = mix(alb, alb * vec3(0.52, 0.45, 0.36), st * (0.3 + 0.6 * smoothstep(0.55, -0.1, ng.y)));
  // fractures
  float f1 = abs(fbm3(p * vec3(0.034, 0.021, 0.034) + 2.0) - 0.47);
  float crack = smoothstep(0.011, 0.0, f1) * smoothstep(0.40, 0.62, vnoise(p * 0.019 + 9.0));
  float f2 = abs(fbm3(p * vec3(0.12, 0.08, 0.12) + 7.0) - 0.46);
  crack = max(crack, smoothstep(0.02, 0.0, f2) * 0.6 * bf * smoothstep(0.5, 0.72, vnoise(p * 0.05)));
  alb *= 1.0 - crack * 0.72;
  // courses of colossal ashlar: the joints that give the scale away
  float course = p.y / 12.5 + (vnoise(p * 0.021) - 0.5) * 0.09;
  float row = floor(course);
  float along = (p.x * 0.77 + p.z * 0.64) / 19.0 + row * 0.43;
  float jw = clamp(fwidth(course) * 2.2, 0.04, 0.3);
  float joint = max(smoothstep(1.0 - jw, 1.0, abs(fract(course) - 0.5) * 2.0),
                    smoothstep(1.0 - jw * 0.7, 1.0, abs(fract(along) - 0.5) * 2.0) * 0.75);
  alb *= 1.0 - joint * 0.36 * uJoints * mix(0.6, 1.0, bf);
  alb *= 1.0 + (vnoise(vec3(floor(along) * 7.3, row * 3.1, 1.5)) - 0.5) * 0.17 * uJoints;
  float moss = smoothstep(0.52, 0.94, ng.y + (fbm3(p * 0.085) - 0.5) * 1.6) * uMoss;
  moss = max(moss, smoothstep(0.575, 0.69, fbm3(p * 0.027 + 13.0)) * smoothstep(0.9, 0.5, vAo) * uMoss);
  alb = mix(alb, mix(vec3(0.045, 0.082, 0.016), vec3(0.21, 0.25, 0.052), fbm3(p * 0.55)), moss * 0.94);
  alb = mix(alb, vec3(0.15, 0.13, 0.095), smoothstep(0.66, 0.28, vAo) * smoothstep(0.40, 0.66, fbm3(p * 0.07 + 4.0)) * 0.7 * uMoss);
  float wet = (1.0 - smoothstep(0.8, 7.0, p.y + (vnoise(p * 0.25) - 0.5) * 3.0)) * (1.0 - uDrowned);
  alb *= mix(1.0, 0.42, wet);
  alb = mix(alb, vec3(0.30, 0.36, 0.16), uDrowned * smoothstep(0.44, 0.7, fbm3(p * 0.13)) * 0.75);
  alb *= mix(vec3(1.0), vec3(1.04, 0.95, 0.82), uWarm);
  alb *= vTint;
  float ao = pow(clamp(vAo, 0.0, 1.0), uAoPow);
  float sh = sunShadow(p, ng);
  float ndlRaw = dot(n, uSunDir);
  float ndl = clamp((ndlRaw + 0.12) / 1.12, 0.0, 1.0);
  vec3 light = uSunColor * ndl * sh * mix(0.5, 1.0, ao)
             + hemi(n) * ao * 0.98
             + uKeyColor * clamp((dot(n, uKeyDir) + 0.12) / 1.12, 0.0, 1.0) * mix(0.28, 1.14, ao * ao)
             + waterBounce(p, ng) * ao;
  light *= mix(0.5, 1.05, ao);
  light += (uSunColor * causticAt(p.xz * 0.043 + vec2(p.y * 0.02)) * exp(p.y * 0.05) + uSkyAmb * 0.5) * uDrowned * step(p.y, 0.0);
  light += vec3(0.20, 0.145, 0.10) * ao * ao * (1.0 - uDrowned);
  vec3 col = alb * light;
  vec3 v = normalize(uCamPos - p);
  vec3 h = normalize(v + uSunDir);
  col += uSunColor * sh * pow(max(dot(n, h), 0.0), 48.0) * 0.13 * (1.0 - moss);
  col += uKeyColor * pow(max(dot(n, normalize(v + uKeyDir)), 0.0), 36.0) * 0.12 * ao * (1.0 - moss);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.2);
  col += uSunColor * rim * pow(max(dot(-v, uSunDir), 0.0), 2.0) * (0.25 + 0.75 * sh) * 0.46 * ao;
  col += uSkyAmb * rim * 0.20 * ao;
  fragColor = vec4(atmosphere(col, p), 1.0);
}`;

// gilding, optionally worked in relief: 1 = Greek key on lapis, 2 = rosettes on lapis
const GOLD_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo; in vec3 vTint; in vec2 vUv;
uniform vec3 uKeyDir, uKeyColor; uniform float uPattern;
float bar2(vec2 p, vec2 a, vec2 b, float w) { vec2 s = smoothstep(a - w, a + w, p) - smoothstep(b - w, b + w, p); return s.x * s.y; }
float meander(vec2 p, float w) {
  float m = bar2(p, vec2(-0.5, 0.0), vec2(1.5, 0.13), w);
  m = max(m, bar2(p, vec2(-0.5, 0.87), vec2(1.5, 1.2), w));
  m = max(m, bar2(p, vec2(0.07, 0.10), vec2(0.20, 0.74), w));
  m = max(m, bar2(p, vec2(0.07, 0.62), vec2(0.84, 0.74), w));
  m = max(m, bar2(p, vec2(0.71, 0.26), vec2(0.84, 0.74), w));
  m = max(m, bar2(p, vec2(0.34, 0.26), vec2(0.84, 0.38), w));
  m = max(m, bar2(p, vec2(0.34, 0.26), vec2(0.47, 0.50), w));
  return m;
}
void main() {
  clipWater(vWorld);
  vec3 p = vWorld;
  vec3 v = normalize(uCamPos - p);
  vec3 ng = normalize(vNormal);
  if (dot(ng, v) < -0.2) ng = -ng;
  float dist = length(p - uCamPos);
  float bf = 1.0 / (1.0 + dist * 0.005);
  vec3 n = bumpNormal(ng, p, 0.9, 0.22 * bf);
  float relief = 1.0;
  if (uPattern > 0.5) {
    vec2 q = vec2(fract(vUv.x), vUv.y);
    vec2 fw = fwidth(vUv);
    float w = clamp(max(fw.x, fw.y) * 0.7, 0.004, 0.5);
    if (uPattern < 1.5) relief = meander(q, w);
    else {
      vec2 c = q - 0.5; float r = length(c), ang = atan(c.y, c.x);
      float flower = smoothstep(w, -w, r - 0.27 - 0.07 * cos(ang * 8.0)) - smoothstep(w, -w, abs(r - 0.15) - 0.028);
      float rails = smoothstep(w, -w, q.y - 0.11) + smoothstep(-w, w, q.y - 0.89);
      float beads = smoothstep(w, -w, length(vec2(abs(c.x) - 0.5, c.y)) - 0.11);
      relief = clamp(flower + rails + beads, 0.0, 1.0);
    }
    relief = mix(relief, 0.66, smoothstep(0.08, 0.30, w));
    vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    vec3 grad = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
    n = normalize(abs(det) * n - grad * 0.55);
  }
  float patina = smoothstep(0.55, 0.76, fbm3(p * 0.09)) * clamp(1.3 - vAo, 0.0, 1.0);
  float rough = clamp(0.16 + 0.32 * patina + 0.16 * (fbm3(p * 0.8) - 0.4), 0.09, 0.55);
  vec3 F0 = vec3(1.0, 0.70, 0.27);
  vec3 r = reflect(-v, n);
  vec3 env = textureLod(uSky, vec3(r.x, max(r.y, 0.02), r.z), rough * 8.0).rgb * 1.3;
  vec3 cliff = vec3(0.36, 0.23, 0.11) * (0.8 + 1.4 * max(-sign(r.x) * uSunDir.x, 0.0));
  env = mix(cliff, env, smoothstep(-0.02, 0.42, r.y));
  env = mix(env, vec3(0.07, 0.27, 0.26), smoothstep(-0.2, -0.65, r.y));
  float NoV = max(dot(n, v), 0.001);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - NoV, 5.0);
  float sh = sunShadow(p, ng);
  vec3 h = normalize(v + uSunDir);
  float a2 = pow(rough, 4.0), NoH = max(dot(n, h), 0.0);
  float den = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * den * den);
  vec3 spec = F * uSunColor * sh * min(D * 0.25, 16.0) * smoothstep(-0.05, 0.2, dot(n, uSunDir));
  spec += F * uKeyColor * pow(max(dot(n, normalize(v + uKeyDir)), 0.0), 22.0) * 2.1;
  // hammered-leaf glints that wink as the camera glides
  vec3 gn = normalize(n + (vnoise4(p * 1.35).rgb - 0.5) * 0.7);
  float glint = pow(max(dot(reflect(-v, gn), normalize(uSunDir * 0.5 + uKeyDir * 0.5 + vec3(0.0, 0.2, 0.0))), 0.0), 90.0);
  spec += F0 * glint * 5.0 * (1.0 - patina) * bf;
  vec3 col = env * F * mix(0.42, 1.1, vAo) + spec
           + F0 * (hemi(n) * 0.18 + uSunColor * sh * max(dot(n, uSunDir), 0.0) * 0.24
                   + uKeyColor * (max(dot(n, uKeyDir), 0.0) * 0.40 + 0.07)) * vAo;
  col *= mix(vec3(1.0), vec3(0.40, 0.56, 0.42), patina * 0.72);
  if (uPattern > 0.5) {
    vec3 lapis = vec3(0.014, 0.040, 0.20) * (hemi(n) * 1.7 + uSunColor * sh * max(dot(n, uSunDir), 0.0) * 0.5 + uKeyColor * max(dot(n, uKeyDir), 0.0)) + env * 0.04;
    col = mix(lapis, col, relief);
  }
  fragColor = vec4(atmosphere(col * vTint, p), 1.0);
}`;

// inlaid eyes of lapis and obsidian
const IRIS_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo; in vec3 vTint; in vec2 vUv;
void main() {
  clipWater(vWorld);
  vec3 n = normalize(vNormal), v = normalize(uCamPos - vWorld);
  vec3 col = vec3(0.010, 0.022, 0.065) * (hemi(n) + uSunColor * max(dot(n, uSunDir), 0.0));
  col += vec3(1.0, 0.85, 0.6) * pow(max(dot(n, normalize(v + uSunDir)), 0.0), 60.0) * 1.2;
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;
// dim chambers and lamplit windows: the colour comes straight from the instance tint
const GLOW_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo; in vec3 vTint; in vec2 vUv;
void main() {
  clipWater(vWorld);
  fragColor = vec4(atmosphere(vTint, vWorld), 1.0);
}`;
const BARK_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vAo; in vec3 vTint; in vec2 vUv;
void main() {
  clipWater(vWorld);
  vec3 n = normalize(vNormal);
  vec3 alb = mix(vec3(0.20, 0.13, 0.062), vec3(0.42, 0.30, 0.15), fbm3(vWorld * 0.7));
  alb = mix(alb, vec3(0.15, 0.23, 0.05), smoothstep(0.42, 0.66, fbm3(vWorld * 0.35 + 4.0)));
  float sh = sunShadow(vWorld, n);
  vec3 col = alb * (uSunColor * (max(dot(n, uSunDir), 0.0) * 0.8 + 0.12) * (0.35 + 0.65 * sh) + hemi(n) * 1.35 + uFillColor * (0.4 + max(dot(n, uFillDir), 0.0)) + waterBounce(vWorld, n));
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;

function keyUniforms(key) {
  return {
    uKeyDir: val(key ? key.dir : U.uFillDir.value),
    uKeyColor: val(key ? key.color : U.uFillColor.value),
  };
}
function makeMarbleMat({ drowned = 0, moss = 1, warm = 0, key = null, joints = 0, aoPow = 1.2 } = {}) {
  return makeMat({ vs: MARBLE_VS, fs: MARBLE_FS, side: THREE.DoubleSide,
    uniforms: { uDrowned: val(drowned), uMoss: val(moss), uWarm: val(warm), uJoints: val(joints), uAoPow: val(aoPow), ...keyUniforms(key) } });
}
function makeGoldMat(key = null, { pattern = 0 } = {}) {
  return makeMat({ vs: MARBLE_VS, fs: GOLD_FS, side: THREE.DoubleSide, uniforms: { uPattern: val(pattern), ...keyUniforms(key) } });
}

function withAo(geo, a = 1) {
  if (!geo.attributes.aAo) {
    geo.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(a), 1));
  }
  return geo;
}

// ----- signed distance primitives -----
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
const smax = (a, b, k) => -smin(-a, -b, k);
function sdEll(x, y, z, rx, ry, rz) {
  const k0 = len3(x / rx, y / ry, z / rz), k1 = len3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}
function sdCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  let t = ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / (dx * dx + dy * dy + dz * dz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return len3(px - ax - dx * t, py - ay - dy * t, pz - az - dz * t) - (r1 + (r2 - r1) * t);
}

// Naive surface nets with block pruning, smooth normals and ambient occlusion from the field.
function surfaceNets(sdf, min, max, cell, aoStep = 0.9) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1, ny = Math.ceil((max[1] - min[1]) / cell) + 1, nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const g = new Float32Array(nx * ny * nz);
  const B = 6, rad = Math.sqrt(3) * B * cell * 0.5;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const c = sdf(min[0] + (bx + (B - 1) / 2) * cell, min[1] + (by + (B - 1) / 2) * cell, min[2] + (bz + (B - 1) / 2) * cell);
    const skip = Math.abs(c) > rad * 1.5 + cell;
    for (let k = bz; k < Math.min(bz + B, nz); k++) for (let j = by; j < Math.min(by + B, ny); j++) for (let i = bx; i < Math.min(bx + B, nx); i++) {
      g[(k * ny + j) * nx + i] = skip ? c : sdf(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    }
  }
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const vid = new Int32Array(cx * cy * cz).fill(-1);
  const pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const v = new Float64Array(8);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const base = (k * ny + j) * nx + i;
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = g[base + off[c]]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const a = E[e][0], b = E[e][1];
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t;
      sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
      n++;
    }
    vid[(k * cy + j) * cx + i] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
  }
  const cv = (i, j, k) => vid[(k * cy + j) * cx + i];
  const quad = (a, b, c, d, inside) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (inside) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = (k * ny + j) * nx + i, a = g[p] < 0;
    if (i < cx && j > 0 && j < cy && k > 0 && k < cz && a !== (g[p + 1] < 0)) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), a);
    if (j < cy && i > 0 && i < cx && k > 0 && k < cz && a !== (g[p + nx] < 0)) quad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), a);
    if (k < cz && i > 0 && i < cx && j > 0 && j < cy && a !== (g[p + nx * ny] < 0)) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), a);
  }
  const count = pos.length / 3, nor = new Float32Array(count * 3), ao = new Float32Array(count), h = cell * 0.55;
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let gx = sdf(x + h, y, z) - sdf(x - h, y, z), gy = sdf(x, y + h, z) - sdf(x, y - h, z), gz = sdf(x, y, z + h) - sdf(x, y, z - h);
    const l = len3(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
    let occ = 0, w = 1;
    for (let s = 1; s <= 4; s++) {
      const d = aoStep * s * s * 0.35;
      occ += w * clamp((d - sdf(x + gx * d, y + gy * d, z + gz * d)) / d, 0, 1);
      w *= 0.62;
    }
    ao[i] = clamp(1 - occ * 0.48, 0.28, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  geo.setIndex(idx);
  return geo;
}

// ----- head -----
function headSDF(female) {
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = sdEll(x, y - 0.9, z + 0.4, 4.0, 4.9, 4.6);
    d = smin(d, sdEll(x, y + 1.5, z - 0.9, female ? 3.2 : 3.55, female ? 3.9 : 4.05, 3.45), 1.5);
    d = smin(d, len3(x * 0.82, y + 4.2, z - 2.8) - (female ? 0.85 : 1.15), 1.6);
    d = smin(d, len3(ax - 2.1, y + 0.8, z - 2.7) - 1.15, 1.4);
    d = smin(d, sdCone(ax, y, z, 0, 1.3, 3.95, 2.55, 1.2, 3.35, 0.62, 0.48), 0.85);
    d = smax(d, -(len3((ax - 1.62) * 0.82, (y - 0.22) * 1.22, z - 4.68) - 1.12), 0.7);
    d = smin(d, len3(ax - 1.58, y - 0.18, z - 3.36) - 0.8, 0.1);
    d = smin(d, sdCone(ax, y, z, 0.8, 0.36, 4.0, 1.6, 0.66, 4.3, 0.2, 0.25), 0.16);
    d = smin(d, sdCone(ax, y, z, 1.6, 0.66, 4.3, 2.4, 0.34, 3.86, 0.25, 0.18), 0.16);
    d = smin(d, sdCone(ax, y, z, 0.85, -0.1, 3.95, 1.6, -0.3, 4.18, 0.15, 0.18), 0.15);
    d = smin(d, sdCone(ax, y, z, 1.6, -0.3, 4.18, 2.35, 0.0, 3.8, 0.18, 0.14), 0.15);
    d = smin(d, sdCone(x, y, z, 0, 0.95, 4.15, 0, -1.3, 5.35, 0.36, 0.55), 0.6);
    d = smin(d, len3(ax - 0.48, y + 1.46, z - 4.8) - 0.4, 0.34);
    d = smin(d, sdCone(ax, y, z, 0, -2.32, 4.52, 1.15, -2.6, 4.0, 0.31, 0.13), 0.25);
    d = smin(d, sdCone(ax, y, z, 0, -2.96, 4.36, 0.95, -2.74, 3.96, 0.38, 0.14), 0.3);
    d = smax(d, -sdCone(ax, y, z, 0, -2.64, 4.82, 1.25, -2.66, 4.12, 0.11, 0.08), 0.1);
    d = smin(d, sdEll(ax - 3.95, y + 0.35, z + 0.05, 0.55, 1.35, 0.9), 0.4);
    d = smin(d, sdCone(x, y, z, 0, -2.0, -0.7, 0, -7.8, -0.4, female ? 2.1 : 2.8, female ? 2.4 : 3.3), 1.1);
    // hair
    let h = sdEll(x, y - 1.45, z + 0.65, 4.65, 5.15, 5.1);
    h = smax(h, -sdEll(x, y + 1.9, z - 4.5, 3.5, 5.0, 3.6), 0.7);
    h = smax(h, -(y + 3.4 + z * 0.85), 0.7);
    if (h < 1.2) {
      if (female) h += Math.sin(Math.atan2(x, y - 1.4) * 19 + z * 1.6 + Math.sin(z * 0.9 + ax) * 1.6) * 0.17;
      else h += noise3(x * 1.35, y * 1.35, z * 1.35) * 0.75 - 0.1;
    }
    d = smin(d, h, 0.22);
    if (female) {
      let b = len3(x, y + 0.5, z + 5.0) - 2.35;
      if (b < 1.2) b += Math.sin(Math.atan2(x, y + 0.5) * 9 + z * 3.2) * 0.2;
      d = smin(d, b, 0.7);
      let l = sdCone(ax, y, z, 3.7, 0.2, 0.4, 3.9, -9.4, 0.9, 0.95, 0.42);
      if (l < 1) l += Math.sin(y * 2.3 + ax * 2.5 + z * 2) * 0.2;
      d = smin(d, l, 0.4);
    } else {
      let b = sdEll(x, y + 4.5, z - 2.2, 3.25, 3.7, 2.35);
      b = smin(b, sdCone(x, y, z, 0, -5.5, 2.9, 0, -9.2, 3.5, 2.3, 0.7), 1.2);
      if (b < 1.3) b += noise3(x * 1.55, y * 0.85, z * 1.55) * 0.85 + Math.sin(x * 4.2 + Math.sin(y * 1.4) * 1.5) * 0.12;
      b = smax(b, -sdEll(x, y + 2.55, z - 4.7, 1.5, 0.75, 1.7), 0.4);
      d = smin(d, b, 0.3);
      d = smin(d, sdCone(ax, y, z, 0, -2.02, 4.66, 2.05, -3.5, 3.7, 0.48, 0.2), 0.2);
    }
    return d;
  };
}

// ----- torso, arms and hands -----
function handSDF(wrist, fwd, up) {
  const w = V3(...wrist), f = V3(...fwd).normalize(), s = V3().crossVectors(f, V3(...up)).normalize(), u = V3().crossVectors(s, f).normalize();
  const at = (a, b, c) => w.clone().addScaledVector(f, a).addScaledVector(s, b).addScaledVector(u, c);
  const segs = [];
  const seg = (a, b, r1, r2) => segs.push([a.x, a.y, a.z, b.x, b.y, b.z, r1, r2]);
  seg(at(0, -0.3, 0), at(2.0, -0.55, 0), 1.05, 0.72);
  seg(at(0, 0.3, 0), at(2.0, 0.55, 0), 1.05, 0.72);
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 0.66, len = i === 0 || i === 3 ? 0.85 : 1.0;
    seg(at(2.0, o, 0), at(2.0 + 1.35 * len, o * 1.08, -0.15), 0.4, 0.34);
    seg(at(2.0 + 1.35 * len, o * 1.08, -0.15), at(2.0 + 2.35 * len, o * 1.12, -0.85), 0.34, 0.27);
  }
  seg(at(0.5, 0.85, -0.1), at(1.7, 1.75, -0.5), 0.6, 0.42);
  seg(at(1.7, 1.75, -0.5), at(2.7, 1.8, -1.0), 0.42, 0.3);
  return (x, y, z) => {
    if (len3(x - w.x - f.x * 2, y - w.y - f.y * 2, z - w.z - f.z * 2) > 7) return len3(x - w.x - f.x * 2, y - w.y - f.y * 2, z - w.z - f.z * 2) - 4.6;
    let d = 1e9;
    for (const q of segs) d = smin(d, sdCone(x, y, z, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]), 0.28);
    return d;
  };
}

function bodySDF(pose, female) {
  const R = pose.right, L = pose.left;
  const handR = handSDF(R.wrist, R.fwd, R.up), handL = handSDF(L.wrist, L.fwd, L.up);
  const armR = female ? [2.55, 1.8, 1.2] : [3.5, 2.5, 1.55];
  const arm = (x, y, z, a, r) => smin(
    sdCone(x, y, z, ...a.shoulder, ...a.elbow, r[0], r[1]),
    sdCone(x, y, z, ...a.elbow, ...a.wrist, r[1] * 1.04, r[2]), 0.5);
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d;
    if (female) {
      d = sdEll(x, y - 65, z - 0.2, 6.9, 8.6, 4.7);
      d = smin(d, sdCone(x, y, z, 0, 51, 0, 0, 62, 0, 5.0, 5.4), 3);
      d = smin(d, sdCone(ax, y, z, 0, 72.2, -0.4, 7.6, 70.8, -0.3, 3.3, 3.0), 2.2);
      d = smin(d, len3(ax - 2.65, y - 66.4, z - 3.5) - 2.35, 1.6);
      d = smin(d, sdCone(x, y, z, 0, 72, -0.2, 0, 82.5, 0.3, 2.85, 2.1), 1.8);
      d += 0.16 * Math.sin(ax * 1.5 + 0.6) * Math.exp(-((y - 72) * (y - 72)) / 3) * (z > 0 ? 1 : 0);
    } else {
      d = sdEll(x, y - 65, z - 0.1, 8.8, 10.2, 5.6);
      d = smin(d, sdCone(x, y, z, 0, 50, 0, 0, 60, 0, 6.8, 6.6), 3);
      d = smin(d, sdEll(ax - 4.15, y - 68.4, z - 3.5, 4.4, 3.35, 2.6), 0.9);
      d = smin(d, sdCone(ax, y, z, 0, 76.2, -1.2, 9.2, 72.8, -0.6, 3.1, 2.7), 2.0);
      d = smin(d, len3(ax - 10.2, y - 71.6, z + 0.1) - 3.75, 1.6);
      d = smin(d, sdCone(x, y, z, 0, 72, -0.4, 0, 83, 0.4, 4.0, 3.1), 2.0);
      if (z > 1 && y > 50 && y < 66 && ax < 6) {
        const abs = Math.max(0, Math.sin((y - 52) * 1.42)) * Math.exp(-((ax - 1.9) * (ax - 1.9)) / 2.2) * smooth(66, 62, y);
        d -= abs * 0.34;
        d += 0.34 * Math.exp(-(x * x) / 0.2) * smooth(50, 54, y) * smooth(66, 62, y);
      }
    }
    d = smin(d, arm(x, y, z, R, armR), 1.5);
    d = smin(d, arm(x, y, z, L, armR), 1.5);
    d = smin(d, handR(x, y, z), 0.55);
    d = smin(d, handL(x, y, z), 0.55);
    return d;
  };
}

// ----- drapery -----
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// Surface of revolution-ish cloth. fold(theta,y) -> [radial offset, ao]
function loft({ th0 = 0, th1 = TAU, y0, y1, nt = 260, ny = 180, profile, fold }) {
  const aos = new Float32Array((nt + 1) * (ny + 1));
  let k = 0;
  const point = (th, y, out) => {
    const [rx, rz, cx = 0, cz = 0] = profile(y, th);
    const [f, a] = fold(th, y);
    out.set(cx + (rx + f) * Math.sin(th), y, cz + (rz + f) * Math.cos(th));
    return a;
  };
  const geo = gridGeometry(nt, ny, (u, v, p) => {
    const th = lerp(th0, th1, u);
    const lo = typeof y0 === 'function' ? y0(th) : y0, hi = typeof y1 === 'function' ? y1(th) : y1;
    aos[k++] = point(th, lerp(lo, hi, v), p);
  });
  geo.setAttribute('aAo', new THREE.BufferAttribute(aos, 1));
  if (Math.abs(th1 - th0 - TAU) < 1e-6) {
    const n = geo.attributes.normal, a = V3(), b = V3();
    for (let j = 0; j <= ny; j++) {
      const i0 = j * (nt + 1), i1 = i0 + nt;
      a.fromBufferAttribute(n, i0).add(b.fromBufferAttribute(n, i1)).normalize();
      n.setXYZ(i0, a.x, a.y, a.z); n.setXYZ(i1, a.x, a.y, a.z);
    }
  }
  return { geo, point };
}

// flattened band of cloth swept along a curve (sashes, rolls of fabric)
function band(points, width, thick, folds = 4, axisZ = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V3(...p)));
  const aos = [], uvs = [], clen = curve.getLength();
  const geo = gridGeometry(64, 160, (u, v, p) => {
    const P = curve.getPointAt(v), T = curve.getTangentAt(v);
    const N = V3(P.x, 0, P.z - axisZ).normalize();
    N.addScaledVector(T, -N.dot(T)).normalize();
    const B = V3().crossVectors(T, N).normalize();
    const a = u * TAU;
    const w = width * (0.75 + 0.25 * Math.sin(v * Math.PI));
    const s = Math.sin(a * folds + Math.sin(v * 9) * 1.6 + v * 4);
    p.copy(P).addScaledVector(B, Math.cos(a) * w * 0.5).addScaledVector(N, Math.sin(a) * thick * 0.5 + s * 0.42);
    aos.push(clamp(0.74 + s * 0.32, 0.3, 1));
    uvs.push((v * clen) / (width * 0.55), (1 - Math.cos(a)) / 2);
  }, { flip: false });
  geo.setAttribute('aAo', new THREE.Float32BufferAttribute(aos, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function tubeFrom(points, radius, segs = 120, radial = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  return withAo(new THREE.TubeGeometry(curve, segs, radius, radial, closed));
}

// ----- ornament helpers -----
// walk a point onto the offset surface of a distance field
function conform(sdf, p, off) {
  const h = 0.06;
  for (let i = 0; i < 14; i++) {
    const d = sdf(p.x, p.y, p.z) - off;
    if (Math.abs(d) < 0.03) break;
    const gx = sdf(p.x + h, p.y, p.z) - sdf(p.x - h, p.y, p.z), gy = sdf(p.x, p.y + h, p.z) - sdf(p.x, p.y - h, p.z), gz = sdf(p.x, p.y, p.z + h) - sdf(p.x, p.y, p.z - h);
    const l = len3(gx, gy, gz) || 1;
    p.x -= (d * gx) / l; p.y -= (d * gy) / l; p.z -= (d * gz) / l;
  }
  return p;
}
// horizontal ornamental band riding just outside a lofted cloth surface, uv in whole motif repeats
function frieze(point, th0, th1, yLo, yHi, lift, nu = 560, nv = 5) {
  const lo = typeof yLo === 'function' ? yLo : () => yLo, hi = typeof yHi === 'function' ? yHi : () => yHi;
  const L = new Float32Array(nu + 1), a = V3(), b = V3();
  for (let i = 0; i <= nu; i++) {
    const th = lerp(th0, th1, i / nu);
    point(th, (lo(th) + hi(th)) / 2, b);
    L[i] = i ? L[i - 1] + b.distanceTo(a) : 0;
    a.copy(b);
  }
  const mid = (th0 + th1) / 2, h = Math.abs(hi(mid) - lo(mid));
  const reps = Math.max(1, Math.round(L[nu] / (h * 1.15)));
  const geo = gridGeometry(nu, nv, (u, v, p) => {
    const th = lerp(th0, th1, u);
    point(th, lerp(lo(th), hi(th), v), p);
    p.x += Math.sin(th) * lift; p.z += Math.cos(th) * lift;
  });
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (L[Math.round(uv.getX(i) * nu)] / L[nu]) * reps);
  return withAo(geo);
}
// vertical panel hanging down the cloth, motif running top to bottom
function stole(point, th0, th1, y0, y1, lift) {
  const a = V3(), b = V3();
  point(th0, lerp(y0, y1, 0.35), a); point(th1, lerp(y0, y1, 0.35), b);
  const w = a.distanceTo(b) || 1;
  const geo = gridGeometry(12, 300, (u, v, p) => {
    const th = lerp(th0, th1, u);
    point(th, lerp(y0, y1, v), p);
    p.x += Math.sin(th) * lift; p.z += Math.cos(th) * lift;
  });
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, (v * (y1 - y0)) / (w * 1.1), u); }
  return withAo(geo);
}
// broad jewelled collar fitted to the chest
function pectoral(sdf, inner, outer, yTop, drop, off) {
  return (u, t, p) => {
    const ang = u * TAU, front = Math.max(0, Math.cos(ang)), r = lerp(inner, outer, t);
    p.set(Math.sin(ang) * r * 1.1, yTop - t * (1.2 + drop * front * front), Math.cos(ang) * r * 0.8 + 0.4);
    return conform(sdf, p, off + t * 0.12);
  };
}

// ----- pedestal parts -----
function roundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 4, 3, 3);
  const p = g.attributes.position, n = g.attributes.normal, v = V3(), c = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    c.addScaledVector(v, r);
    p.setXYZ(i, c.x, c.y, c.z);
  }
  return withAo(g);
}
// weathered, chipped ashlar
function stoneBlock(w, h, d, seed) {
  const g = new THREE.BoxGeometry(w, h, d, 10, 5, 4);
  const p = g.attributes.position, v = V3(), c = V3(), n = V3(), ao = new Float32Array(p.count), r = 0.1;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    n.copy(v).sub(c).normalize();
    c.addScaledVector(n, r);
    const rough = noise3(v.x * 1.4 + seed, v.y * 1.9, v.z * 1.4) * 0.09;
    const chip = Math.max(0, noise3(v.x * 0.9 + seed * 3.1, v.y * 1.1 + seed, v.z * 0.9) - 0.2) * 0.8;
    c.addScaledVector(n, rough - chip);
    p.setXYZ(i, c.x, c.y, c.z);
    ao[i] = clamp(1 - chip * 1.4 + rough, 0.45, 1);
  }
  g.computeVertexNormals();
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  return g;
}
// a tiny carved figure: the people on the friezes are what make the colossi colossal
function figurineGeometry() {
  const lathe = new THREE.LatheGeometry([[0, 0], [0.46, 0], [0.40, 0.25], [0.28, 1.0], [0.23, 1.14], [0.36, 1.45], [0.15, 1.63], [0, 1.64]].map(a => new THREE.Vector2(...a)), 12);
  const g = mergeParts([
    { geo: lathe },
    { geo: new THREE.SphereGeometry(0.2, 10, 8), matrix: mat4TRS([0, 1.83, 0]) },
    { geo: new THREE.CylinderGeometry(0.065, 0.1, 0.8, 6), matrix: mat4TRS([0.34, 1.52, 0.08], [0, 0, -0.95]) },
    { geo: new THREE.CylinderGeometry(0.035, 0.035, 2.3, 5), matrix: mat4TRS([0.66, 1.15, 0.1]) },
    { geo: new THREE.CylinderGeometry(0.065, 0.09, 0.62, 6), matrix: mat4TRS([-0.3, 1.2, 0.16], [0.5, 0, -0.25]) },
  ]);
  const pos = g.attributes.position, ao = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) ao[i] = clamp(0.66 + pos.getY(i) * 0.19, 0.6, 1);
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  return g;
}
let LION = null;
function lionGeometry() {
  if (LION) return LION;
  const sdf = (x, y, z) => {
    const ax = Math.abs(x);
    let d = sdEll(x, y - 0.12, z, 1.2, 1.18, 0.9);
    d = smin(d, sdEll(x, y + 0.34, z - 0.86, 0.68, 0.48, 0.62), 0.3);
    d = smin(d, len3(x, y + 0.04, z - 1.42) - 0.22, 0.16);
    d = smin(d, sdCone(ax, y, z, 0.12, 0.42, 0.86, 0.78, 0.58, 0.55, 0.2, 0.17), 0.18);
    d = smax(d, -(len3(ax - 0.44, y - 0.24, z - 0.98) - 0.22), 0.08);
    d = smin(d, len3(ax - 0.44, y - 0.23, z - 0.8) - 0.15, 0.03);
    d = smax(d, -sdEll(x, y + 0.74, z - 1.3, 0.4, 0.3, 0.7), 0.1);
    d = smin(d, sdEll(x, y + 1.06, z - 0.66, 0.52, 0.22, 0.6), 0.14);
    d = smin(d, len3(ax - 0.86, y - 1.06, z + 0.05) - 0.3, 0.14);
    const ang = Math.atan2(y, x), rr = Math.sqrt(x * x + y * y);
    let m = sdEll(x, y - 0.05, z + 0.34, 2.0, 2.0, 0.55);
    if (m < 0.7) m += Math.sin(ang * 15 + rr * 3.2) * 0.15 + Math.sin(rr * 9 - ang * 4) * 0.07;
    return smin(d, m, 0.3);
  };
  LION = surfaceNets(sdf, [-2.4, -2.4, -1.2], [2.4, 2.4, 1.9], 0.085, 0.14);
  LION.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(LION.attributes.position.count * 2), 2));
  return LION;
}

// a tapering column of leaf cards, radius ~1, height 2
function cypressTuft(seed) {
  const r = rng(seed), pos = [], nor = [], uv = [], idx = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), a = V3(), b = V3(), c = V3(), n = V3();
  for (let i = 0; i < 230; i++) {
    const h = Math.pow(r(), 1.1), th = r() * TAU;
    const lump = 0.7 + 0.55 * Math.max(0, noise3(h * 9 + seed, th * 2.2));
    const rad = Math.pow(1 - h, 0.55) * Math.min(1, h * 5 + 0.4) * (0.25 + 0.95 * Math.sqrt(r())) * lump;
    c.set(Math.cos(th) * rad, h * 2 - 1, Math.sin(th) * rad);
    e.set((r() - 0.5) * 0.7, r() * TAU, (r() - 0.5) * 0.7); q.setFromEuler(e);
    a.set(0.2, 0, 0).applyQuaternion(q); b.set(0, 0.13, 0).applyQuaternion(q);
    n.set(c.x, 0.35, c.z).normalize();
    const base = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      pos.push(c.x + a.x * su + b.x * sv * 0.7, c.y + a.y * su + b.y * sv * 0.7, c.z + a.z * su + b.z * sv * 0.7);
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

// ----- masonry pedestal (figure-local units, top surface at y = 0, waterline at y = -13.5) -----
function buildPedestal(group, M, seed, flora) {
  const r = rng(seed), W = 36, D = 30;
  const shadow = makeDepthMat(ROCK_VS);
  const keep = m => { m.userData.shadowMat = shadow; m.layers.enable(LAYER_UNDER); group.add(m); return m; };
  const add = (geo, mat, pos, rot = [0, 0, 0], scl = [1, 1, 1]) => {
    const m = new THREE.Mesh(withAo(geo), mat);
    m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
    return keep(m);
  };
  const inst = (geo, mat, list, shadows = true) => {
    if (!list.length) return;
    const m = instanced(geo, mat, list, shadows ? shadow : null);
    m.layers.enable(LAYER_UNDER);
    group.add(m);
  };
  const half = f => (f % 2 ? W / 2 : D / 2), flen = f => (f % 2 ? D : W);
  // position on face f: t along the face, out from the centre
  const at = (f, t, y, out) => { const a = f * Math.PI / 2; return [Math.cos(a) * t + Math.sin(a) * out, y, -Math.sin(a) * t + Math.cos(a) * out]; };
  const fm = (f, t, y, out, rot = [0, 0, 0], scl = [1, 1, 1]) => mat4TRS(at(f, t, y, out), [rot[0], f * Math.PI / 2 + rot[1], rot[2]], scl);
  const box = (w, h, d, rad = 0.22) => roundedBox(w, h, d, rad);

  // crowning cornice
  add(box(W + 3.4, 1.5, D + 3.4), M.marble, [0, -0.75, 0]);
  add(box(W + 3.55, 0.2, D + 3.55, 0.08), M.gold, [0, -1.42, 0]);
  add(box(W + 1.6, 0.7, D + 1.6), M.marble, [0, -1.85, 0]);
  const dent = [];
  for (let f = 0; f < 4; f++) for (let t = -flen(f) / 2 + 0.4; t <= flen(f) / 2; t += 1.15) dent.push({ m: fm(f, t, -2.45, half(f) + 0.42) });
  inst(box(0.62, 0.52, 0.66, 0.08), M.marble, dent);

  // gilded Greek-key frieze
  add(box(W - 0.1, 1.5, D - 0.1), M.marble, [0, -3.35, 0]);
  for (let f = 0; f < 4; f++) {
    const w = flen(f) + 0.5;
    const g = new THREE.PlaneGeometry(w, 1.25);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.round(w / 1.35));
    add(g, M.key, at(f, 0, -3.35, half(f) + 0.16), [0, f * Math.PI / 2, 0]);
  }
  add(box(W + 0.9, 0.18, D + 0.9, 0.07), M.gold, [0, -4.05, 0]);

  // processional relief: rows of small carved attendants
  add(withAo(new THREE.BoxGeometry(W - 0.6, 2.5, D - 0.6), 0.34), M.marble, [0, -5.35, 0]);
  const figs = [];
  for (let f = 0; f < 4; f++) for (let t = -flen(f) / 2 + 0.9; t <= flen(f) / 2 - 0.7; t += 1.32 + r() * 0.2) {
    const k = 0.92 + r() * 0.18, g = 0.96 + r() * 0.16;
    figs.push({ m: fm(f, t, -6.6, half(f) - 0.04, [0, (r() - 0.5) * 1.2, 0], [r() < 0.5 ? k * 0.95 : k, k, k * 0.8]), c: [g * 1.08, g, g * 0.9] });
  }
  inst(figurineGeometry(), M.marble, figs);

  // gallery ledge with a balustrade
  add(box(W + 2.4, 0.5, D + 2.4), M.marble, [0, -6.86, 0]);
  const bal = [];
  for (let f = 0; f < 4; f++) {
    for (let t = -flen(f) / 2 - 0.8; t <= flen(f) / 2 + 0.8; t += 0.56) bal.push({ m: fm(f, t, -6.28, half(f) + 0.98) });
    add(box(flen(f) + 2.2, 0.16, 0.26, 0.05), M.marble, at(f, 0, -5.92, half(f) + 0.98), [0, f * Math.PI / 2, 0]);
  }
  inst(withAo(new THREE.CylinderGeometry(0.1, 0.14, 0.62, 7)), M.marble, bal);

  // wall of chipped ashlar over a shadowed core
  add(withAo(new THREE.BoxGeometry(W - 2.2, 10.6, D - 2.2), 0.28), M.marble, [0, -12.4, 0]);
  const BH = 1.15, BL = 2.75, variants = [[], [], [], []];
  for (let row = 0; row < 9; row++) {
    const y = -7.12 - (row + 0.5) * BH;
    for (let f = 0; f < 4; f++) {
      const n = Math.round(flen(f) / BL), bw = flen(f) / n;
      const shift = row % 2 ? bw / 2 : 0;
      for (let i = 0; i < n - (row % 2); i++) {
        const t = -flen(f) / 2 + (i + 0.5) * bw + shift;
        if (f === 0 && t > 12.5 && row < 2 && r() < 0.5) continue; // a corner broken away
        const g = 0.74 + r() * 0.36, warm = r();
        const wet = row > 4 ? 0.9 : 1;
        variants[(r() * 4) | 0].push({
          m: fm(f, t, y + (r() - 0.5) * 0.05, half(f) - 0.72 + (r() - 0.5) * 0.28, [(r() - 0.5) * 0.02, (r() - 0.5) * 0.02, (r() - 0.5) * 0.015], [(bw - 0.07) / BL, 1, 1]),
          c: [g * wet * (warm > 0.7 ? 1.08 : 1), g * wet, g * wet * (warm > 0.7 ? 0.84 : warm < 0.25 ? 1.06 : 0.97)],
        });
      }
    }
  }
  variants.forEach((list, k) => inst(stoneBlock(BL, BH - 0.06, 1.45, 11.3 * k + seed), M.marble, list));

  // openings: monumental door, niches, lamplit windows
  const arch = (w, h) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
    return new THREE.ShapeGeometry(s, 24);
  };
  const dim = [0.016, 0.012, 0.016];
  inst(withAo(arch(5.2, 4.25)), M.glow, [{ m: fm(0, 0, -11.45, D / 2 + 0.16), c: dim }], false);
  add(new THREE.TorusGeometry(2.78, 0.34, 10, 48, Math.PI), M.gold, [0, -9.8, D / 2 + 0.3]);
  add(new THREE.TorusGeometry(3.28, 0.2, 8, 48, Math.PI), M.marble, [0, -9.8, D / 2 + 0.28]);
  add(new THREE.SphereGeometry(0.5, 18, 12), M.gold, [0, -6.98, D / 2 + 0.55], [0, 0, 0], [1, 1.2, 0.6]);
  for (const s of [-1, 1]) {
    add(box(2.3, 3.4, 0.22, 0.06), M.gold, [s * 1.19, -9.75, D / 2 + 0.24]);
    const studs = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) studs.push({ m: mat4TRS([s * (0.5 + i * 0.68), -11.1 + j * 0.54, D / 2 + 0.37]) });
    inst(withAo(new THREE.SphereGeometry(0.11, 8, 6)), M.gold, studs, false);
  }
  for (const nx of [-10.5, 10.5]) {
    inst(withAo(arch(3.7, 3.7)), M.glow, [{ m: fm(0, nx, -11.0, D / 2 + 0.14), c: dim }], false);
    add(new THREE.TorusGeometry(2.0, 0.28, 10, 36, Math.PI), M.gold, [nx, -9.15, D / 2 + 0.3]);
    add(box(4.8, 0.45, 1.2, 0.1), M.marble, [nx, -11.2, D / 2 + 0.55]);
    add(figurineGeometry(), M.gold, [nx - 0.2, -10.98, D / 2 + 0.7], [0, nx < 0 ? 0.25 : -0.25, 0], [1.55, 1.55, 1.1]);
  }
  const wins = [], lintels = [];
  const windowAt = (f, t, y) => {
    const lit = r() < 0.4;
    wins.push({ m: fm(f, t, y, half(f) + 0.17), c: lit ? [3.4 * (0.6 + r() * 0.6), 1.55 * (0.6 + r() * 0.5), 0.38] : dim });
    lintels.push({ m: fm(f, t, y + 1.12, half(f) + 0.24) }, { m: fm(f, t, y - 0.1, half(f) + 0.3, [0, 0, 0], [1.15, 1, 1.5]) });
  };
  for (const y of [-8.65, -10.65]) {
    for (const t of [-15.4, -5.9, 5.9, 15.4]) windowAt(0, t, y);
    for (const f of [1, 2, 3]) for (let t = -flen(f) / 2 + 3; t <= flen(f) / 2 - 3; t += 3.1) windowAt(f, t, y);
  }
  inst(withAo(arch(0.72, 1.05)), M.glow, wins, false);
  inst(box(1.05, 0.16, 0.22, 0.05), M.gold, lintels);

  // engaged columns with gilded capitals
  const shafts = [], caps = [], bases = [];
  const posts = [[-17.4, -13.5, -7.6, -4.1, 4.1, 7.6, 13.5, 17.4], [-14.2, -9.6, -4.8, 0, 4.8, 9.6, 14.2], [-17.4, -11, -5, 5, 11, 17.4], [-14.2, -9.6, -4.8, 0, 4.8, 9.6, 14.2]];
  posts.forEach((list, f) => list.forEach(t => {
    shafts.push({ m: fm(f, t, -10.35, half(f) + 0.34) });
    caps.push({ m: fm(f, t, -7.34, half(f) + 0.38) });
    bases.push({ m: fm(f, t, -13.1, half(f) + 0.38) });
  }));
  inst(withAo(new THREE.CylinderGeometry(0.34, 0.42, 5.6, 14)), M.marble, shafts);
  inst(box(1.2, 0.46, 1.0, 0.12), M.gold, caps);
  inst(box(1.15, 0.5, 1.0, 0.1), M.marble, bases);

  // quay, bollards and the processional stair up to the door
  add(box(W + 3.8, 1.3, 2.7, 0.25), M.marble, [0, -13.75, D / 2 + 1.0]);
  for (const f of [1, 3]) add(box(D + 0.5, 1.3, 2.2, 0.25), M.marble, at(f, 0, -13.75, W / 2 + 0.8), [0, f * Math.PI / 2, 0]);
  for (let i = 0; i < 6; i++) {
    const top = -11.45 - i * 0.275, h = top + 14.2;
    add(box(5.8 + i * 0.5, h, 0.56, 0.07), M.marble, [0, top - h / 2, D / 2 + 0.34 + i * 0.52]);
  }
  const bollards = [], knobs = [];
  for (let t = -W / 2; t <= W / 2; t += 3.3) {
    if (Math.abs(t) < 5) continue;
    bollards.push({ m: mat4TRS([t, -12.72, D / 2 + 2.05]) });
    knobs.push({ m: mat4TRS([t, -12.3, D / 2 + 2.05]) });
  }
  inst(withAo(new THREE.CylinderGeometry(0.2, 0.26, 0.8, 8)), M.marble, bollards);
  inst(withAo(new THREE.SphereGeometry(0.27, 10, 8)), M.gold, knobs);

  // submerged footing
  add(box(W + 1.8, 1.0, D + 1.8), M.marble, [0, -17.9, 0]);
  add(box(W + 4.6, 5, D + 4.6), M.marble, [0, -20.4, 0]);

  // fallen masonry and snapped columns at the corners
  const rubble = [];
  for (let i = 0; i < 46; i++) {
    const sx = r() < 0.6 ? 1 : -1, s = 0.35 + Math.pow(r(), 2) * 0.9;
    rubble.push({ m: mat4TRS([sx * (9.5 + r() * 10), -13.9 + r() * 0.9 + s * 0.2, D / 2 + 1.4 + r() * 3.4], [r() * 1.4, r() * TAU, r() * 1.4], [s, s * (0.7 + r() * 0.6), s * (0.8 + r())]), c: [0.9, 0.87, 0.8] });
  }
  inst(stoneBlock(2.2, 1.2, 1.5, seed + 71), M.marble, rubble);
  add(fallenColumnGeometry(6.5, 1.05, seed), M.marble, [-14.6, -13.2, D / 2 + 3.6], [0.1, 0.5, Math.PI / 2 - 0.16]);
  add(fallenColumnGeometry(3.2, 1.05, seed + 5), M.marble, [16.8, -12.6, D / 2 + 3.0], [0.22, 0, -0.2]);

  // cypresses on the cornice: another measure of how big all this is
  const cyp = [];
  for (const [x, z] of [[-18.6, 15.6], [-16.4, 15.9], [18.6, 15.6], [16.2, 15.8], [-18.8, 6], [18.8, 4], [-18.6, -3], [18.7, -8], [-18.5, -15], [18.5, -15], [-13.8, 16], [-19, 12]]) {
    const h = 2.6 + r() * 2.6;
    cyp.push({ m: mat4TRS([x, h * 0.5, z], [0, r() * TAU, (r() - 0.5) * 0.08], [h * 0.19, h * 0.5, h * 0.19]), c: [0.022 + r() * 0.025, 0.075 + r() * 0.05, 0.028] });
  }
  group.add(instanced(cypressTuft(seed), makeLeafMat(0.015, 0), cyp, makeDepthMat(ROCK_VS)));

  // lion-mask spouts: the twin falls pour from their jaws
  for (const sx of [-14.6, 14.6]) {
    add(new THREE.CylinderGeometry(2.05, 2.05, 0.5, 40), M.marble, [sx, -2.95, D / 2 + 0.2], [Math.PI / 2, 0, 0]);
    add(lionGeometry().clone(), M.gold, [sx, -2.75, D / 2 - 0.05], [0, 0, 0], [1.08, 1.08, 1.08]);
  }

  // curtains of ivy over the stonework
  const surfaceOut = (f, y) => half(f) + (y > -1.5 ? 1.8 : y > -2.3 ? 0.95 : y > -6.5 ? 0.55 : y > -7.15 ? 1.3 : 0.4);
  const clear = (f, t, y) => !(f === 0 && ((Math.abs(t) < 3.6 && y < -6.4) || (Math.abs(Math.abs(t) - 14.6) < 2.4 && y < -1.2) || (Math.abs(Math.abs(t) - 10.5) < 1.7 && y < -7.6)));
  const faces = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 3, 3, 3, 2, 2];
  faces.forEach((f, ci) => {
    const t0 = (r() - 0.5) * flen(f) * 1.02, y0 = r() < 0.6 ? 0.1 : r() < 0.5 ? -6.7 : -2.3;
    const L = 2.5 + r() * r() * 9.5, wd = 1.2 + r() * 3.0, ph = r() * 9, base = greens(r);
    const n = Math.round(L * wd * 11);
    for (let i = 0; i < n; i++) {
      const s = Math.pow(r(), 1.25);
      const y = y0 - s * L + (r() - 0.5) * 0.5;
      const t = t0 + (r() - 0.5) * wd * (1.15 - s * 0.85) + Math.sin(s * 6 + ph) * 0.5;
      if (y < -13 || !clear(f, t, y) || noise3(t * 1.1, y * 0.9, ci * 3.1) > 0.2) continue;
      const q = 0.28 + r() * 0.34, shade = (0.8 + r() * 0.8) * (1 - s * 0.2);
      flora.leaves.push({ m: fm(f, t, y, surfaceOut(f, y) + r() * 0.4, [(r() - 0.5) * 1.4, (r() - 0.5) * 1.4, r() * TAU], [q * 1.1, q * 1.45, q]), c: [base[0] * shade * 1.3, base[1] * shade * 1.35, base[2] * shade] });
    }
    for (let k = 0; k < 2; k++) {
      const pts = [];
      for (let i = 0; i <= 7; i++) { const s = i / 7, y = y0 - s * L * 0.9, t = t0 + (k - 0.5) * wd * 0.35 + Math.sin(s * 6 + ph + k * 2) * 0.6; if (y > -13 && clear(f, t, y)) pts.push(V3(...at(f, t, y, surfaceOut(f, y) - 0.05))); }
      if (pts.length > 2) flora.stems.push(tubeFrom(pts, 0.085, pts.length * 5, 5));
    }
    // bougainvillea tumbling from the top of the ivy
    if (ci % 2 === 0) {
      const col = ci % 6 === 4 ? [0.80, 0.72, 0.62] : [0.70, 0.030, 0.19];
      for (let i = 0; i < 190; i++) {
        const s = r() * r(), t = t0 + (r() - 0.5) * wd * 1.1 * (1 - s), y = y0 - s * 3.4 + (r() - 0.5) * 0.9;
        if (!clear(f, t, y)) continue;
        const q = 0.2 + r() * 0.24, sh = 0.7 + r() * 0.6;
        flora.blooms.push({ m: fm(f, t, y, surfaceOut(f, y) + 0.4 + r() * 0.35, [(r() - 0.5) * 1.5, (r() - 0.5) * 1.5, r() * TAU], [q, q, q]), c: [col[0] * sh, col[1] * sh, col[2] * sh] });
      }
    }
  });
  // wisteria racemes swinging from the gallery
  for (let i = 0; i < 46; i++) {
    const f = [0, 0, 1, 3, 2][(r() * 5) | 0], t = (r() - 0.5) * flen(f), L = 0.9 + r() * 1.9;
    if (!clear(f, t, -8)) continue;
    raceme(flora.blooms, at(f, t, -7.05, half(f) + 1.25), L, r);
  }
}
function raceme(list, [x, y, z], L, r) {
  const col = r() < 0.75 ? [0.24, 0.11, 0.55] : [0.72, 0.66, 0.80];
  for (let k = 0; k < 34; k++) {
    const s = k / 34, w = (1 - s * 0.85) * 0.42, q = (0.3 - s * 0.16) * (0.8 + r() * 0.5), sh = 0.7 + r() * 0.7;
    list.push({ m: mat4TRS([x + (r() - 0.5) * w, y - s * L, z + (r() - 0.5) * w], [r() * TAU, r() * TAU, r() * TAU], [q, q, q]), c: [col[0] * sh, col[1] * sh, col[2] * sh] });
  }
}

// ----- vines -----
function vinePath(points, leafList, stems, r, { size = 1.15, density = 3.2, spread = 0.7, tint = null } = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const len = curve.getLength();
  stems.push(tubeFrom(points, 0.105, Math.max(8, (len * 1.2) | 0), 5));
  const base = tint || greens(r);
  for (let d = 0; d < len; d += 1 / density) {
    const p = curve.getPointAt(d / len);
    const clump = 0.45 + 0.9 * Math.max(0, noise3(d * 0.23, p.x, p.z) + 0.45);
    const n = Math.round(clump * 2.6);
    for (let i = 0; i < n; i++) {
      const s = size * (0.5 + r() * 0.75) * clump;
      const shade = 0.7 + r() * 0.8;
      leafList.push({
        m: mat4TRS([p.x + (r() - 0.5) * spread * clump, p.y + (r() - 0.5) * spread * clump, p.z + (r() - 0.5) * spread * clump],
          [r() * TAU, r() * TAU, r() * TAU], [s * 0.8, s, s]),
        c: [base[0] * shade * 1.35, base[1] * shade * 1.35, base[2] * shade * 1.2],
      });
    }
  }
}
const sag = (a, b, drop, n = 9) => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1);
  return V3(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t));
});

// ----- assembly -----
const FIG_SCALE = 3.7, FIG_BASE_Y = 50;

const POSES = {
  female: {
    right: { shoulder: [-8.2, 71, -0.2], elbow: [-10.6, 57.5, 5.2], wrist: [-4.0, 50.6, 12.2], fwd: [0.9, 0.35, 0.25], up: [0, 1, -0.3] },
    left: { shoulder: [8.2, 71, -0.2], elbow: [15.2, 62.4, 3.2], wrist: [11.4, 63.0, 10.4], fwd: [-0.75, -0.42, 0.5], up: [0.5, 0.8, 0.2] },
  },
  male: {
    right: { shoulder: [-10.4, 71.5, 0], elbow: [-17.6, 62.6, 1.2], wrist: [-17.2, 69.6, 6.6], fwd: [0.45, 0.5, 0.75], up: [-1, 0, 0.5] },
    left: { shoulder: [10.4, 71.5, 0], elbow: [14.8, 59.6, 4.2], wrist: [13.6, 62.4, 13.4], fwd: [0.0, 0.14, 1], up: [0, 1, 0] },
  },
};

async function buildStatue(scene, female, progress) {
  const pose = female ? POSES.female : POSES.male;
  const key = female
    ? { dir: V3(0.96, 0.36, 0.14).normalize(), color: V3(1.62, 1.08, 0.62) }
    : { dir: V3(-0.92, 0.34, 0.34).normalize(), color: V3(1.28, 0.88, 0.54) };
  const warm = female ? 0 : 0.5;
  const marble = makeMarbleMat({ key, warm });
  const colossal = makeMarbleMat({ key, warm, joints: 1 });
  const M = {
    marble, gold: makeGoldMat(key), key: makeGoldMat(key, { pattern: 1 }), rose: makeGoldMat(key, { pattern: 2 }),
    glow: makeMat({ vs: MARBLE_VS, fs: GLOW_FS, side: THREE.DoubleSide }),
    iris: makeMat({ vs: MARBLE_VS, fs: IRIS_FS }),
    bark: makeMat({ vs: MARBLE_VS, fs: BARK_FS }),
  };
  const gold = M.gold;
  const group = new THREE.Group();
  const shadow = makeDepthMat(ROCK_VS);
  const add = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
    const m = new THREE.Mesh(withAo(geo), mat);
    m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
    m.userData.shadowMat = shadow; group.add(m); return m;
  };
  const headY = female ? 85.2 : 86.4;
  const HS = 1.2, k = HS / 1.06;          // head scale, and the matching scale for what it wears
  const H = (x, y, z) => [x * k, headY + y * k, z * k + 0.25];

  // sculpted body and head
  const bsdf = bodySDF(pose, female);
  const body = surfaceNets(bsdf, female ? [-20, 47, -9] : [-23, 46, -10], female ? [20, 83, 19] : [23, 85, 21], 0.3);
  add(body, colossal);
  progress?.(0.4); await tick();
  const headGeo = surfaceNets(headSDF(female), [-7, -10.5, -8.6], [7, 7.6, 7.4], 0.14, 0.45);
  {
    const head = new THREE.Group();
    head.position.set(0, headY, 0.7); head.rotation.x = female ? 0.12 : 0.08; head.scale.set(HS * (female ? 0.93 : 1), HS * (female ? 1.02 : 1), HS);
    const face = new THREE.Mesh(headGeo, makeMarbleMat({ key, warm, moss: 0.35, aoPow: 2.4 }));
    face.userData.shadowMat = shadow; head.add(face);
    for (const s of [-1, 1]) {
      const iris = new THREE.Mesh(withAo(new THREE.SphereGeometry(0.27, 20, 14)), M.iris);
      iris.position.set(s * 1.55, 0.14, 3.93); head.add(iris);
    }
    group.add(head);
  }
  progress?.(0.8); await tick();

  // drapery
  const knee = female ? 0.5 : -0.5;
  const prof = (keys) => { const rx = makeTrack(keys.map(q => [q[0], q[1]]), true), rz = makeTrack(keys.map(q => [q[0], q[2]]), true); return y => [rx(y), rz(y), 0, 0]; };
  const skirt = loft({
    y0: 0.2, y1: 56.5, nt: 520, ny: 230,
    profile: prof(female
      ? [[0, 14.2, 11.6], [8, 12.0, 9.8], [22, 10.4, 8.5], [38, 9.9, 7.9], [48, 8.3, 6.3], [57, 5.7, 4.8]]
      : [[0, 15.0, 12.3], [8, 12.9, 10.4], [22, 11.3, 9.2], [38, 10.8, 8.6], [47, 9.5, 7.3], [57, 7.2, 5.9]]),
    fold: (th, y) => {
      const t = th + 0.1 * Math.sin(y * 0.105 + th * 2) + (female ? 0 : y * 0.011);
      const n = noise3(Math.sin(th) * 2.4, y * 0.035, Math.cos(th) * 2.4);
      const s = Math.sin(t * (female ? 15 : 12) + 1.6 * Math.sin(t * 3) + n * 3.2);
      const sharp = Math.sign(s) * Math.pow(Math.abs(s), 0.55);
      const gather = Math.pow(Math.max(0, -Math.sin(t * 5 + n * 2.2 + y * 0.022 + 1.7)), 2) * smooth(52, 14, y); // deep shadowed gathers
      const kn = Math.exp(-Math.pow(angDiff(th, knee) / 0.42, 2)) * Math.exp(-Math.pow((y - 27) / 13, 2));
      const amp = lerp(1.8, 0.34, smooth(4, 55, y)) * (1 - kn * 0.85) * (0.7 + 0.6 * clamp(n + 0.5, 0, 1));
      const fine = Math.sin(t * 41 + y * 0.09 + n * 5) * 0.14;
      const cling = female ? 0 : Math.sin((y + th * 9) * 0.46) * 0.55 * smooth(25, 40, y) * Math.max(0, Math.cos(th));
      return [sharp * amp - gather * 1.7 * (1 - kn) + fine + kn * 3.4 + cling,
        clamp(0.70 + sharp * 0.34 * Math.min(1, amp) - gather * 0.46 + kn * 0.22 + cling * 0.15, 0.2, 1)];
    },
  });
  add(skirt.geo, colossal);

  // the outermost cloth at (theta, y), for anything worn over it
  let over = null;
  const tmpB = V3();
  const outer = (th, y, out) => {
    skirt.point(th, y, out);
    if (over && y > over.hem(th)) {
      over.surf.point(th, y, tmpB);
      if (tmpB.x * tmpB.x + tmpB.z * tmpB.z > out.x * out.x + out.z * out.z) out.copy(tmpB);
    }
    return out;
  };
  const trim = (point, y, th0 = 0, th1 = TAU, rad = 0.34, n = 360, lift = 0.15) => {
    const closed = Math.abs(th1 - th0 - TAU) < 1e-6;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const th = lerp(th0, th1, i / (closed ? n : n - 1)), p = V3();
      point(th, typeof y === 'function' ? y(th) : y, p);
      p.x += Math.sin(th) * lift; p.z += Math.cos(th) * lift;
      pts.push(p);
    }
    add(tubeFrom(pts, rad, n, 8, closed), gold);
  };

  // deep gilded hem: greek key on lapis between two rolled mouldings
  const hemTop = female ? 5.2 : 6.0;
  add(frieze(skirt.point, 0, TAU, 0.9, hemTop, 0.28), M.key);
  trim(skirt.point, 0.7, 0, TAU, 0.55);
  trim(skirt.point, hemTop + 0.25, 0, TAU, 0.36, 420, 0.3);
  const bandY = female ? 15.5 : 20.5;
  add(frieze(skirt.point, 0, TAU, bandY, bandY + 1.9, 0.26), M.rose);
  trim(skirt.point, bandY - 0.15, 0, TAU, 0.17, 420, 0.3);
  trim(skirt.point, bandY + 2.05, 0, TAU, 0.17, 420, 0.3);

  if (female) {
    const hem = th => 43.2 + 2.2 * Math.sin(th * 4 + 0.7) + 3.4 * Math.cos(th * 2);
    const surf = loft({
      y0: hem, y1: 57.5, nt: 420, ny: 60,
      profile: y => [lerp(11.4, 6.1, smooth(42, 57, y)), lerp(9.3, 5.2, smooth(42, 57, y))],
      fold: (th, y) => {
        const s = Math.sin(th * 21 + 2 * Math.sin(th * 4) + y * 0.12);
        const a = lerp(0.95, 0.2, smooth(44, 56, y));
        const kn = Math.exp(-Math.pow(angDiff(th, knee) / 0.5, 2)) * smooth(50, 42, y) * 1.4;
        return [s * a + kn, clamp(0.72 + s * 0.34 * a, 0.3, 1)];
      },
    });
    over = { surf, hem };
    add(surf.geo, colossal);
    add(frieze(surf.point, 0, TAU, th => hem(th) + 0.35, th => hem(th) + 3.0, 0.28), M.key);
    trim(surf.point, th => hem(th) + 0.25, 0, TAU, 0.42);
    trim(surf.point, th => hem(th) + 3.15, 0, TAU, 0.22, 420, 0.3);
    const neck = th => 71.2 - 5.2 * Math.exp(-Math.pow(angDiff(th, 0) / 0.3, 2)) - 1.2 * Math.exp(-Math.pow(angDiff(th, Math.PI) / 0.5, 2));
    const chiton = loft({
      y0: 56, y1: neck, nt: 300, ny: 80,
      profile: y => {
        const rx = y < 66 ? lerp(5.9, 7.9, smooth(56, 66, y)) : lerp(7.9, 7.2, smooth(66, 71, y));
        const rz = y < 66 ? lerp(5.0, 5.7, smooth(56, 66, y)) : lerp(5.7, 4.2, smooth(66, 71.5, y));
        return [rx, rz];
      },
      fold: (th, y) => {
        const s = Math.sin(th * 20 + (y - 62) * 0.62 * Math.sign(Math.sin(th)) + Math.sin(y * 0.5) * 0.7);
        const bust = Math.max(Math.exp(-Math.pow(angDiff(th, 0.46) / 0.33, 2)), Math.exp(-Math.pow(angDiff(th, -0.46) / 0.33, 2))) * Math.exp(-Math.pow((y - 66.3) / 2.8, 2));
        return [s * 0.36 * (1 - bust * 0.6) + bust * 1.35, clamp(0.75 + s * 0.27 + bust * 0.2, 0.34, 1)];
      },
    });
    add(chiton.geo, colossal);
    trim(chiton.point, neck, 0, TAU, 0.32);
    // a gilded stole falling from the girdle
    add(stole(outer, -0.30, -0.07, 6.2, 54.5, 0.62), M.key);
    for (const th of [-0.31, -0.06]) {
      const pts = [];
      for (let y = 6.2; y <= 54.5; y += 1.6) { const p = V3(); outer(th, y, p); p.x += Math.sin(th) * 0.72; p.z += Math.cos(th) * 0.72; pts.push(p); }
      add(tubeFrom(pts, 0.2, 200, 6), gold);
    }
    for (let i = 0; i < 5; i++) {
      const p = V3(), th = lerp(-0.29, -0.08, i / 4);
      skirt.point(th, 6.2, p); p.z += 0.75;
      add(new THREE.ConeGeometry(0.34, 1.7, 8), gold, [p.x, 5.4, p.z], [Math.PI, 0, 0]);
      add(new THREE.SphereGeometry(0.3, 10, 8), gold, [p.x, 6.3, p.z]);
    }
  } else {
    // rolled himation at the hips and a gilded sash thrown over the left shoulder
    add(band([[7.6, 55.5, 1.5], [3, 52.5, 7], [-5, 54, 6], [-8.4, 56.5, 0], [-4, 57.5, -6.2], [4, 56.5, -6.4], [8.2, 55.5, -2]], 5.4, 2.6, 5), colossal);
    add(band([[-8.4, 55, 2.6], [-3.5, 59.5, 7.0], [2.5, 65.5, 7.4], [7.4, 72.2, 4.4], [9.2, 76.0, -0.6], [7.8, 71, -5.2], [1.5, 62, -6.4], [-6.5, 55.5, -4.4]], 6.0, 1.5, 6), M.key);
    add(stole(skirt.point, -0.06, 0.17, 6.6, 52.5, 0.62), M.rose);
    for (const th of [-0.07, 0.18]) {
      const pts = [];
      for (let y = 6.6; y <= 52.5; y += 1.6) { const p = V3(); skirt.point(th, y, p); p.x += Math.sin(th) * 0.72; p.z += Math.cos(th) * 0.72; pts.push(p); }
      add(tubeFrom(pts, 0.24, 200, 6), gold);
    }
  }

  // great cloak down the back: gilded for the king, gold-bordered marble for the water bearer
  const cloakLo = th => 7 + 5 * Math.sin(th * 5);
  const cloak = loft({
    th0: Math.PI * 0.55, th1: Math.PI * 1.45, y0: cloakLo, y1: female ? 71.5 : 73.5, nt: 220, ny: 140,
    profile: y => {
      const t = 1 - smooth(8, 72, y);
      return [lerp(9.4, 17.6, t), lerp(6.4, 14.4, t), female ? -t * 1.5 : t * 1.5, -t * 4.5];
    },
    fold: (th, y) => {
      const n = noise3(th * 2, y * 0.04, 7);
      const s = Math.sin(th * 21 + n * 4 + Math.sin(y * 0.09) * 1.4);
      const a = lerp(2.3, 0.45, smooth(10, 70, y));
      return [Math.sign(s) * Math.pow(Math.abs(s), 0.7) * a, clamp(0.66 + s * 0.4, 0.18, 1)];
    },
  });
  add(cloak.geo, female ? colossal : gold);
  add(frieze(cloak.point, Math.PI * 0.55, Math.PI * 1.45, th => cloakLo(th) + 0.3, th => cloakLo(th) + 4.2, 0.3, 320), M.key);
  trim(cloak.point, cloakLo, Math.PI * 0.55, Math.PI * 1.45, 0.45, 260);
  if (!female) {
    for (const th of [0.575, 0.66, 1.34, 1.425]) add(stole(cloak.point, Math.PI * th, Math.PI * (th + 0.028), 12, 72, 0.4), th < 0.6 || th > 1.4 ? M.key : M.rose);
  }
  trim(cloak.point, th => cloakLo(th) + 4.4, Math.PI * 0.55, Math.PI * 1.45, 0.24, 260, 0.35);
  for (const th of [Math.PI * 0.552, Math.PI * 1.448]) {
    const pts = [];
    for (let y = 9; y <= (female ? 70 : 72); y += 2.4) { const p = V3(); cloak.point(th, y, p); pts.push(p); }
    add(tubeFrom(pts, 0.55, 160, 8), gold);
  }

  // broad girdle with a great medallion
  {
    const y0 = 53.8, y1 = female ? 57.4 : 58.4;
    const waist = female ? outer : (th, y, out) => out.set(Math.sin(th) * 8.15, y, Math.cos(th) * 6.95);
    add(frieze(waist, 0, TAU, y0, y1, female ? 0.55 : 0.75), female ? M.rose : M.key);
    trim(waist, y0, 0, TAU, 0.46, 240, female ? 0.6 : 0.8);
    trim(waist, y1, 0, TAU, 0.40, 240, female ? 0.6 : 0.8);
    const p = V3(); waist(female ? -0.18 : 0.05, (y0 + y1) / 2, p);
    const z = p.z + (female ? 0.9 : 1.2), R = female ? 1.9 : 2.7;
    add(new THREE.SphereGeometry(R * 0.55, 28, 18), gold, [p.x, p.y, z], [0, 0, 0], [1, 1, 0.55]);
    add(new THREE.TorusGeometry(R, 0.34, 10, 48), gold, [p.x, p.y, z]);
    add(new THREE.SphereGeometry(R * 0.24, 20, 14), M.iris, [p.x, p.y, z + R * 0.32]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; add(new THREE.SphereGeometry(0.28, 8, 6), gold, [p.x + Math.cos(a) * R * 1.32, p.y + Math.sin(a) * R * 1.32, z - 0.2]); }
  }

  // jewelled broad collar with hanging drops
  {
    const inner = female ? 2.7 : 3.9, outerR = female ? 7.2 : 9.4, yTop = female ? 76.0 : 77.6, drop = female ? 4.4 : 5.0, off = female ? 0.95 : 0.55;
    const fit = pectoral(bsdf, inner, outerR, yTop, drop, off);
    const geo = gridGeometry(200, 16, (u, v, p) => { fit(u, v, p); }, { flip: true });
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (female ? 13 : 16));
    add(geo, M.rose);
    for (const [t, rad] of [[0, 0.3], [0.5, 0.16], [1, 0.36]]) {
      const pts = [];
      for (let i = 0; i < 120; i++) pts.push(fit(i / 120, t, V3()));
      add(tubeFrom(pts, rad, 240, 8, true), gold);
    }
    for (let i = -9; i <= 9; i++) {
      const p = fit(((i * 0.033) + 1) % 1, 1.04, V3());
      add(new THREE.ConeGeometry(0.36, 1.35, 8), gold, [p.x, p.y - 0.75, p.z + 0.15], [Math.PI, 0, 0]);
      add(new THREE.SphereGeometry(0.34, 10, 8), i % 3 ? gold : M.iris, [p.x, p.y - 0.1, p.z + 0.15]);
    }
  }

  // bracers, armlets, brooches, shoulder guards and sandals
  const ring = (a, b, t, rad, tube) => {
    const A = V3(...a), B = V3(...b), p = A.clone().lerp(B, t), dir = B.clone().sub(A).normalize();
    const m = add(new THREE.TorusGeometry(rad, tube, 10, 48), gold, [p.x, p.y, p.z]);
    m.quaternion.setFromUnitVectors(V3(0, 0, 1), dir);
  };
  const cuff = (a, b, t0, t1, r0, r1, mat) => {
    const A = V3(...a), B = V3(...b), p0 = A.clone().lerp(B, t0), p1 = A.clone().lerp(B, t1), len = p0.distanceTo(p1);
    const geo = new THREE.CylinderGeometry(r1, r0, len, 48, 1, true);
    const uv = geo.attributes.uv, reps = Math.max(3, Math.round((TAU * (r0 + r1) * 0.5) / (len * 1.1)));
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * reps);
    const mid = p0.clone().lerp(p1, 0.5);
    const m = add(geo, mat, [mid.x, mid.y, mid.z]);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), p1.clone().sub(p0).normalize());
    ring(a, b, t0, r0 + 0.04, 0.3); ring(a, b, t1, r1 + 0.04, 0.3);
  };
  for (const a of [pose.left, pose.right]) {
    cuff(a.elbow, a.wrist, 0.5, 0.9, female ? 1.86 : 2.5, female ? 1.55 : 2.0, M.key);
    cuff(a.shoulder, a.elbow, 0.46, 0.68, female ? 2.5 : 3.34, female ? 2.28 : 3.04, M.rose);
  }
  for (const s of [-1, 1]) {
    const bx = s * (female ? 6.6 : 8.8), by = female ? 71.9 : 74.8, bz = female ? 3.4 : 2.4;
    add(new THREE.SphereGeometry(female ? 1.3 : 1.5, 22, 16), gold, [bx, by, bz], [0, 0, 0], [1, 1, 0.65]);
    add(new THREE.TorusGeometry(female ? 1.65 : 2.0, 0.24, 8, 36), gold, [bx, by, bz]);
    add(new THREE.SphereGeometry(0.5, 14, 10), M.iris, [bx, by, bz + 0.95]);
    if (!female) {
      // layered pauldrons
      const tilt = -s * 0.62;
      add(new THREE.SphereGeometry(4.35, 48, 24, 0, TAU, 0, Math.PI * 0.5), gold, [s * 11.0, 72.2, -0.1], [0, 0, tilt]);
      const up = V3(0, 1, 0).applyAxisAngle(V3(0, 0, 1), tilt);
      for (const [dy, rr] of [[0.1, 4.45], [1.9, 3.9], [3.3, 2.8]]) {
        const m = add(new THREE.TorusGeometry(rr, 0.28, 8, 56), gold, [s * 11.0 + up.x * dy, 72.2 + up.y * dy, -0.1]);
        m.quaternion.setFromUnitVectors(V3(0, 0, 1), up);
      }
      add(new THREE.ConeGeometry(0.9, 3.0, 10), gold, [s * 11.0 + up.x * 5.4, 72.2 + up.y * 5.4, -0.1], [0, 0, tilt]);
    }
    // feet
    add(new THREE.CapsuleGeometry(1.9, 4.2, 8, 20), marble, [s * 4.4, 1.5, female ? 9.0 : 10.2], [Math.PI / 2, 0, 0], [1, 1, 0.72]);
    add(new THREE.BoxGeometry(4.4, 0.7, 8.6), gold, [s * 4.4, 0.4, female ? 9.0 : 10.2]);
  }

  // crowns
  if (female) {
    add(new THREE.TorusGeometry(4.55 * k, 0.4, 10, 64, Math.PI * 1.15), gold, H(0, 3.3, 0.6), [-Math.PI / 2 + 0.32, 0, -Math.PI * 0.075 + Math.PI]);
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.2, h = 4.0 - Math.abs(i) * 0.48;
      add(new THREE.ConeGeometry(0.52, h, 10), gold, H(Math.sin(a) * 4.5, 4.4 + h / 2 - Math.abs(i) * 0.16, 0.6 + Math.cos(a) * 3.7), [0.12, 0, -a * 0.8]);
      add(new THREE.SphereGeometry(0.4, 10, 8), i % 2 ? M.iris : gold, H(Math.sin(a) * 4.58, 3.9 - Math.abs(i) * 0.16, 0.7 + Math.cos(a) * 3.8));
    }
    for (const s of [-1, 1]) { // pendant earrings
      add(new THREE.TorusGeometry(0.62, 0.17, 8, 20), gold, H(s * 4.3, -1.9, 0.5), [0, Math.PI / 2, 0]);
      add(new THREE.ConeGeometry(0.5, 1.5, 10), gold, H(s * 4.35, -3.2, 0.5));
    }
    // a great nimbus of gold behind her head
    const c = H(0, 1.4, -5.8);
    for (const [R, tube] of [[10.4, 0.62], [8.5, 0.26], [7.3, 0.2]]) add(new THREE.TorusGeometry(R, tube, 12, 120), gold, c);
    const disc = gridGeometry(240, 3, (u, v, p) => { const a = u * TAU, R = lerp(8.55, 10.15, v); p.set(Math.cos(a) * R, Math.sin(a) * R, 0); });
    const uv = disc.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 38);
    add(disc, M.rose, c);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU, len = i % 4 === 0 ? 4.6 : i % 2 === 0 ? 2.9 : 1.6;
      if (Math.sin(a) < -0.72) continue;
      add(new THREE.ConeGeometry(0.46, len, 6), gold, [c[0] + Math.cos(a) * (10.8 + len / 2), c[1] + Math.sin(a) * (10.8 + len / 2), c[2]], [0, 0, a - Math.PI / 2]);
    }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; add(new THREE.SphereGeometry(0.3, 8, 6), gold, [c[0] + Math.cos(a) * 7.9, c[1] + Math.sin(a) * 7.9, c[2]]); }
  } else {
    add(new THREE.CylinderGeometry(4.6 * k, 4.5 * k, 1.9, 56, 1, true), gold, H(0, 4.0, -0.22), [-0.06, 0, 0]);
    add(new THREE.TorusGeometry(4.64 * k, 0.36, 8, 64), gold, H(0, 3.15, -0.22), [Math.PI / 2 - 0.06, 0, 0]);
    add(new THREE.TorusGeometry(4.66 * k, 0.26, 8, 64), gold, H(0, 4.9, -0.22), [Math.PI / 2 - 0.06, 0, 0]);
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * TAU, h = i % 2 ? 4.4 : 7.6;
      const dir = V3(Math.sin(a) * 0.52, 1, Math.cos(a) * 0.52).normalize();
      const base = H(Math.sin(a) * 4.5, 4.7, Math.cos(a) * 4.5 - 0.22);
      const m = add(new THREE.ConeGeometry(0.66, h, 8), gold, [base[0] + dir.x * h / 2, base[1] + dir.y * h / 2, base[2] + dir.z * h / 2]);
      m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
      add(new THREE.SphereGeometry(0.38, 8, 6), i % 2 ? M.iris : gold, H(Math.sin(a) * 4.75, 4.0, Math.cos(a) * 4.75 - 0.22));
    }
    // gilded laurel
    for (let i = 0; i < 70; i++) {
      const a = -2.2 + (i / 69) * 4.4, row = i % 2;
      add(new THREE.SphereGeometry(1, 10, 6), gold, H(Math.sin(a) * 4.75, 2.1 + row * 0.55, Math.cos(a) * 4.75 - 0.4), [0, a, (row ? 0.7 : -0.7) + (i % 3) * 0.1], [0.62, 0.22, 0.12]);
    }
  }

  let mouth = null;
  if (female) {
    // the great golden amphora, tipped to pour
    const prof2 = [[0, -9], [2.7, -9], [2.5, -8.2], [1.5, -7.6], [2.9, -6.4], [5.1, -3.6], [6.1, -0.2], [5.7, 3.0], [4.1, 5.4], [2.5, 6.8], [2.15, 8.8], [2.4, 10.2], [3.6, 11.4], [3.9, 12.0], [3.2, 12.1], [2.0, 10.6], [1.7, 8.5]]
      .map(a => new THREE.Vector2(a[0], a[1]));
    const dir = V3(-0.40, -0.52, 0.75).normalize();
    const centre = V3(3.6, 57.2, 13.4);
    const vase = new THREE.Group();
    vase.position.copy(centre);
    vase.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
    const part = (geo, y = 0, rz = 0, x = 0, rx = 0, mat = gold) => {
      const m = new THREE.Mesh(withAo(geo), mat);
      m.position.set(x, y, 0); m.rotation.set(rx, 0, rz); m.userData.shadowMat = shadow; vase.add(m);
    };
    part(new THREE.LatheGeometry(prof2, 72));
    const wrap = (r0, r1, h, y, reps, mat) => {
      const g = new THREE.CylinderGeometry(r1, r0, h, 96, 1, true), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * reps);
      part(g, y, 0, 0, 0, mat);
    };
    wrap(6.28, 6.12, 2.5, 0.65, 15, M.key);
    wrap(4.75, 5.95, 1.7, -3.0, 19, M.rose);
    for (const [y, rr, t] of [[-3.9, 5.0, 0.24], [-2.1, 6.0, 0.24], [-0.65, 6.3, 0.3], [1.95, 6.15, 0.3], [3.4, 5.65, 0.2], [6.8, 2.52, 0.28], [11.8, 3.85, 0.34], [-8.4, 2.65, 0.3]]) part(new THREE.TorusGeometry(rr, t, 8, 72), y, 0, 0, Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const m = new THREE.Mesh(withAo(new THREE.SphereGeometry(0.46, 10, 8)), i % 2 ? M.iris : gold);
      m.position.set(Math.cos(a) * 5.62, 3.0, Math.sin(a) * 5.62); vase.add(m);
    }
    for (const s of [-1, 1]) part(new THREE.TorusGeometry(2.7, 0.46, 10, 36, Math.PI * 1.25), 6.0, s > 0 ? -Math.PI * 0.62 : Math.PI * 0.37, s * 3.8);
    group.add(vase);
    mouth = { pos: centre.clone().addScaledVector(dir, 11.9), dir };
  } else {
    // trident
    const x = -17, z = 8.6;
    add(new THREE.CylinderGeometry(0.86, 1.0, 112, 20), gold, [x, 58, z]);
    for (const y of [3, 22, 40, 53, 66, 77, 90, 104]) add(new THREE.TorusGeometry(1.15, 0.42, 8, 28), gold, [x, y, z], [Math.PI / 2, 0, 0]);
    add(new THREE.SphereGeometry(2.0, 24, 16), gold, [x, 111, z], [0, 0, 0], [1, 1.25, 1]);
    add(new THREE.TorusGeometry(5.4, 0.86, 12, 56, Math.PI), gold, [x, 117, z], [0, 0, Math.PI]);
    for (const [dx, h, base] of [[-5.4, 8.5, 117], [0, 14, 113], [5.4, 8.5, 117]]) {
      add(new THREE.CylinderGeometry(0.62, 0.72, h * 0.6, 10), gold, [x + dx, base + h * 0.3, z]);
      add(new THREE.ConeGeometry(1.55, h * 0.68, 4), gold, [x + dx, base + h * 0.93, z]);
    }
    // sun disc held out in the left hand
    const c = V3(13.7, 70.2, 17.6);
    add(new THREE.SphereGeometry(2.9, 48, 32), gold, [c.x, c.y, c.z]);
    add(new THREE.TorusGeometry(4.4, 0.4, 10, 64), gold, [c.x, c.y, c.z]);
    add(new THREE.TorusGeometry(5.3, 0.2, 8, 64), gold, [c.x, c.y, c.z]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, h = i % 2 ? 2.0 : 4.2;
      add(new THREE.ConeGeometry(0.46, h, 6), gold, [c.x + Math.cos(a) * (5.2 + h / 2), c.y + Math.sin(a) * (5.2 + h / 2), c.z], [0, 0, a - Math.PI / 2]);
    }
  }

  // vines and garlands
  const r = rng(female ? 301 : 777), flora = { leaves: [], stems: [], blooms: [] };
  const { leaves, stems, blooms } = flora;
  const onSkirt = (th, y, lift = 0.7) => { const p = V3(); outer(th, y, p); p.x += Math.sin(th) * lift; p.z += Math.cos(th) * lift; return p; };
  const climbers = female ? [[-1.7, 40], [-1.15, 24], [-2.6, 49], [1.55, 36], [2.2, 46], [-0.75, 13], [0.95, 19], [3.0, 30], [1.25, 9]]
    : [[1.5, 42], [1.1, 22], [2.5, 50], [-1.55, 35], [-2.3, 45], [0.55, 12], [-0.9, 21], [3.3, 28], [-1.2, 10]];
  for (const [th0, top] of climbers) {
    const ph = r() * 9, pts = [];
    for (let y = 0.5; y <= top; y += 3.5) pts.push(onSkirt(th0 + 0.34 * Math.sin(y * 0.12 + ph) + y * 0.008 * Math.sign(th0), y));
    vinePath(pts, leaves, stems, r, { size: 1.05, density: 3.6, spread: 1.3 });
    for (let i = 1; i < pts.length; i += 3) { // sprays of blossom along the climbing stems
      const white = r() < 0.4;
      for (let j = 0; j < 22; j++) {
        const q = 0.32 + r() * 0.34, p = pts[i];
        blooms.push({ m: mat4TRS([p.x + (r() - 0.5) * 2.0, p.y + (r() - 0.5) * 2.0, p.z + (r() - 0.5) * 2.0], [r() * TAU, r() * TAU, r() * TAU], [q, q, q]), c: white ? [0.82, 0.76, 0.66] : [0.70, 0.032, 0.17] });
      }
    }
  }
  // sweeping garlands across the hips and round the back
  for (const [a, b, y0, y1, drop] of [[-1.9, -0.45, 52, 41, 11], [0.55, 2.0, 40, 55, 11], [1.9, 3.5, 54, 52, 9], [3.4, 4.5, 52, 55, 8]]) {
    const pts = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(onSkirt(lerp(a, b, t), lerp(y0, y1, t) - drop * Math.sin(t * Math.PI), 1.5)); }
    vinePath(pts, leaves, stems, r, { size: 1.0, density: 3.8, spread: 1.0 });
    for (let i = 2; i < 13; i += 2) raceme(blooms, [pts[i].x, pts[i].y - 0.5, pts[i].z], 3.0 + r() * 3.5, r);
  }
  // curtains hanging from the arms
  const arms = female ? [pose.right, pose.left] : [pose.left, pose.right];
  arms.forEach((a, ai) => {
    for (let i = 0; i < (ai ? 8 : 13); i++) {
      const t = 0.12 + r() * 0.85;
      const s = r() < 0.5 ? [a.shoulder, a.elbow] : [a.elbow, a.wrist];
      const x = lerp(s[0][0], s[1][0], t), y = lerp(s[0][1], s[1][1], t) - 1.9, z = lerp(s[0][2], s[1][2], t);
      const L = 4 + r() * r() * 24;
      const pts = [];
      for (let q = 0; q <= 6; q++) pts.push(V3(x + Math.sin(q * 1.3 + i) * 0.5, y - (L * q) / 6, z + 0.8 + Math.sin(q * 0.9 + i * 2) * 0.5));
      vinePath(pts, leaves, stems, r, { size: 0.74, density: 3.4, spread: 0.6 });
      if (i % 3 === 0) raceme(blooms, [pts[6].x, pts[6].y, pts[6].z], 2.4 + r() * 2.5, r);
    }
    vinePath(sag(a.elbow, [female ? (ai ? 4 : -4) : (ai ? -5 : 5), 56, 7.5], 8), leaves, stems, r, { size: 0.8, density: 4.0 });
  });
  // spilling over the cornice
  for (let i = 0; i < 34; i++) {
    const front = r() < 0.62, side = r() < 0.5 ? -1 : 1;
    const x = front ? (r() - 0.5) * 37 : side * 19.8, z = front ? 16.9 : (r() - 0.5) * 31;
    if (front && Math.abs(Math.abs(x) - 14.6) < 2.6) continue;
    const L = 1.5 + r() * r() * 9, pts = [V3(x * 0.86, 0.3, z * 0.86), V3(x, 0.25, z)];
    for (let q = 1; q <= 5; q++) pts.push(V3(x + Math.sin(q + i) * 0.5, -L * q / 5, z + (front ? 0.25 : 0)));
    vinePath(pts, leaves, stems, r, { size: 0.58, density: 4.0, spread: 0.9 });
  }

  buildPedestal(group, M, female ? 11 : 23, flora);

  group.add(instanced(new THREE.PlaneGeometry(1, 1), makeLeafMat(0.14), leaves, leafShadowMat(0.14)));
  for (const s of stems) add(s, M.bark);
  group.add(instanced(new THREE.PlaneGeometry(1, 1), makeLeafMat(0.14), blooms));

  group.position.set(female ? -162 : 162, FIG_BASE_Y, STATUE_Z);
  group.rotation.y = female ? 0.86 : -0.80;
  group.scale.setScalar(FIG_SCALE);
  scene.add(group);
  group.updateMatrixWorld(true);
  const out = { group, headGeo, marble };
  if (mouth) {
    out.mouth = group.localToWorld(mouth.pos.clone());
    out.mouthDir = mouth.dir.clone().applyQuaternion(group.quaternion);
  }
  out.headWorld = group.localToWorld(V3(0, headY, 0));
  return out;
}
