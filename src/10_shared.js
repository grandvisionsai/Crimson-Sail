// ---------- generated textures, shared uniforms and shader library ----------
const LAYER_WATER = 3, LAYER_UNDER = 1, LAYER_UNDER_ONLY = 2;

function makeNoise3D() {
  const n = 64, d = new Uint8Array(n * n * n * 4), r = rng(99);
  for (let i = 0; i < d.length; i++) d[i] = (r() * 256) | 0;
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

function dataTex(data, n) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Tileable ripple map: slopes of many periodic waves (RG = d/dx, d/dy).
function makeRippleTexture() {
  const n = 512, r = rng(5), waves = [];
  for (let i = 0; i < 70; i++) {
    const k = 3 + Math.pow(r(), 1.6) * 34, a = r() * TAU;
    const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k);
    if (!kx && !ky) continue;
    waves.push([kx, ky, r() * TAU, Math.pow(Math.hypot(kx, ky), -1.65)]);
  }
  const sx = new Float32Array(n * n), sy = new Float32Array(n * n);
  for (const [kx, ky, ph, amp] of waves) {
    for (let y = 0, i = 0; y < n; y++) {
      for (let x = 0; x < n; x++, i++) {
        const c = Math.cos(TAU * (kx * x + ky * y) / n + ph);
        // sharpen crests a little
        const s = Math.sin(TAU * (kx * x + ky * y) / n + ph);
        const d = c * (1 + 0.45 * s) * amp * TAU;
        sx[i] += d * kx; sy[i] += d * ky;
      }
    }
  }
  let m = 0;
  for (let i = 0; i < n * n; i++) m += sx[i] * sx[i] + sy[i] * sy[i];
  const rms = Math.sqrt(m / (n * n));
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    d[i * 4] = clamp(128 + (sx[i] / rms) * 48, 0, 255);
    d[i * 4 + 1] = clamp(128 + (sy[i] / rms) * 48, 0, 255);
    d[i * 4 + 2] = 128; d[i * 4 + 3] = 255;
  }
  return dataTex(d, n);
}

// Tileable caustic web (warped Worley ridges).
function makeCausticTexture() {
  const n = 512, cells = 7, r = rng(21);
  const pts = Array.from({ length: cells * cells }, () => [r(), r()]);
  const d = new Uint8Array(n * n * 4);
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++) {
      let u = (x / n) * cells, v = (y / n) * cells;
      u += 0.22 * Math.sin(TAU * (y / n) * 3 + 1.3) + 0.12 * Math.sin(TAU * ((x + y) / n) * 5);
      v += 0.22 * Math.sin(TAU * (x / n) * 4) + 0.12 * Math.sin(TAU * ((x - y) / n) * 6 + 2.1);
      const cu = Math.floor(u), cv = Math.floor(v);
      let f1 = 9, f2 = 9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const gx = cu + ox, gy = cv + oy;
        const p = pts[((gy % cells + cells) % cells) * cells + ((gx % cells + cells) % cells)];
        const dist = Math.hypot(gx + p[0] - u, gy + p[1] - v);
        if (dist < f1) { f2 = f1; f1 = dist; } else if (dist < f2) f2 = dist;
      }
      const c = Math.pow(clamp(1 - (f2 - f1) / 0.55, 0, 1), 4.0);
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(c * 255); d[i * 4 + 3] = 255;
    }
  }
  return dataTex(d, n);
}

const val = v => ({ value: v });
const U = {
  uTime: val(0), uClipDir: val(0), uFogOn: val(1), uCamPos: val(V3()),
  uSunDir: val(V3(0.4, 0.4, -0.8).normalize()), uSunColor: val(V3(3.4, 2.5, 1.55)),
  uSkyAmb: val(V3(0.30, 0.43, 0.66)), uGroundAmb: val(V3(0.26, 0.24, 0.22)),
  uFillDir: val(V3(-0.55, 0.3, 0.75).normalize()), uFillColor: val(V3(0.42, 0.29, 0.2)),
  uFogCool: val(V3(0.36, 0.50, 0.68)), uFogWarm: val(V3(1.15, 0.72, 0.42)),
  uFogDensity: val(0.0009), uFogFalloff: val(0.022), uHaze: val(0.00022),
  uNoise3: val(null), uSky: val(null), uCaustic: val(null), uRipple: val(null),
  uShadowA: val(null), uShadowB: val(null), uShadowC: val(null),
  uShadowMatA: val(new THREE.Matrix4()), uShadowMatB: val(new THREE.Matrix4()), uShadowMatC: val(new THREE.Matrix4()),
};

const FS_HEAD = /* glsl */`
precision highp float; precision highp sampler3D; precision highp sampler2D;
precision highp sampler2DShadow; precision highp samplerCube;
layout(location = 0) out vec4 fragColor;
uniform float uTime, uClipDir, uFogOn, uFogDensity, uFogFalloff, uHaze;
uniform vec3 uCamPos, uSunDir, uSunColor, uSkyAmb, uGroundAmb, uFillDir, uFillColor, uFogCool, uFogWarm;
uniform sampler3D uNoise3;
uniform samplerCube uSky;
uniform sampler2D uCaustic, uRipple;
uniform sampler2DShadow uShadowA, uShadowB, uShadowC;
uniform mat4 uShadowMatA, uShadowMatB, uShadowMatC;

vec4 vnoise4(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise3, (i + f + 0.5) / 64.0, 0.0);
}
float vnoise(vec3 p) { return vnoise4(p).r; }
float fbm3(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.13; a *= 0.5; } return s; }
float fbm2o(vec3 p) { return vnoise(p) * 0.65 + vnoise(p * 2.07 + 9.1) * 0.35; }

vec3 bumpNormal(vec3 n, vec3 p, float freq, float amount) {
  vec3 q = p * freq; float e = 0.3, h = vnoise(q);
  vec3 g = vec3(vnoise(q + vec3(e,0,0)) - h, vnoise(q + vec3(0,e,0)) - h, vnoise(q + vec3(0,0,e)) - h) / e;
  g -= n * dot(g, n);
  return normalize(n - g * amount);
}

float shadowTap(sampler2DShadow map, mat4 m, vec3 wp, float bias, float radius, out float inside) {
  vec4 sc = m * vec4(wp, 1.0);
  vec3 c = sc.xyz / sc.w;
  inside = 0.0;
  if (c.x <= 0.002 || c.x >= 0.998 || c.y <= 0.002 || c.y >= 0.998 || c.z >= 1.0) return 1.0;
  inside = 1.0;
  vec2 tx = radius / vec2(textureSize(map, 0));
  float z = c.z - bias;
  float s = texture(map, vec3(c.xy, z)) * 2.0;
  s += texture(map, vec3(c.xy + tx * vec2( 0.9, 0.35), z));
  s += texture(map, vec3(c.xy + tx * vec2(-0.35, 0.9), z));
  s += texture(map, vec3(c.xy + tx * vec2(-0.9,-0.35), z));
  s += texture(map, vec3(c.xy + tx * vec2( 0.35,-0.9), z));
  return s / 6.0;
}
float sunShadow(vec3 wp, vec3 n) {
  float ia, ib, ic;
  float s = shadowTap(uShadowA, uShadowMatA, wp + n * 1.4, 0.0004, 1.6, ia);
  if (ia < 0.5) s = shadowTap(uShadowB, uShadowMatB, wp + n * 3.0, 0.0006, 1.4, ib);
  s = min(s, shadowTap(uShadowC, uShadowMatC, wp + n * 0.05, 0.0015, 1.6, ic));
  return s;
}

vec3 hemi(vec3 n) { return mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5); }

float causticAt(vec2 p) {
  float a = texture(uCaustic, p + vec2(uTime * 0.021, uTime * 0.013)).r;
  float b = texture(uCaustic, p * 1.31 - vec2(uTime * 0.018, -uTime * 0.016)).r;
  return min(a, b) * 2.2;
}
// turquoise light thrown back up by the sea, with dancing reflections near the waterline
vec3 waterBounce(vec3 wp, vec3 n) {
  float near = exp(-max(wp.y, 0.0) / 42.0);
  float facing = clamp(0.62 - n.y * 0.6, 0.0, 1.0);
  float c = causticAt(vec2(wp.x + wp.z * 0.6, wp.y * 1.3 - wp.z * 0.25) * 0.016);
  return vec3(0.09, 0.36, 0.34) * near * facing * (0.35 + c * 1.5);
}

vec3 atmosphere(vec3 col, vec3 wp) {
  if (uFogOn < 0.5) return col;
  vec3 rd = wp - uCamPos; float d = length(rd); rd /= max(d, 1e-4);
  float b = uFogFalloff, ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y;
  float x = max(b * d * ry, -30.0);
  float hf = uFogDensity * exp(-b * max(uCamPos.y, 0.0)) * (1.0 - exp(-x)) / (b * ry);
  float T = exp(-(clamp(hf, 0.0, 6.0) + d * uHaze));
  float s = max(dot(rd, uSunDir), 0.0);
  vec3 fc = mix(uFogCool, uFogWarm, pow(s, 2.6)) + uSunColor * pow(s, 22.0) * 0.14;
  return col * T + fc * (1.0 - T);
}
void clipWater(vec3 wp) {
  if (uClipDir > 0.5 && wp.y < -0.35) discard;
  if (uClipDir < -0.5 && wp.y > 0.6) discard;
}
`;

const VS_STD = /* glsl */`
out vec3 vWorld; out vec3 vNormal; out vec2 vUv; out vec3 vLocal;
void main() {
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz; vLocal = position; vUv = uv;
  vNormal = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

function makeMat({ vs = VS_STD, fs, uniforms = {}, ...rest }) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: FS_HEAD + fs,
    uniforms: Object.assign({}, U, uniforms), ...rest,
  });
}

// depth-only material for shadow maps (vs must set gl_Position)
function makeDepthMat(vs = VS_STD, uniforms = {}, fs = 'void main(){}', rest = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs,
    uniforms: Object.assign({ uTime: U.uTime }, uniforms), side: THREE.DoubleSide, colorWrite: false, ...rest,
  });
}
