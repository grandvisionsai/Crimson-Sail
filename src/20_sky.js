// ---------- golden-hour sky with raymarched clouds, baked into a cube map ----------
const FULL_VS = /* glsl */`out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const Quad = (() => {
  let scene, cam, mesh;
  return (renderer, material, target, face) => {
    if (!scene) {
      scene = new THREE.Scene();
      cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    mesh.material = material;
    renderer.setRenderTarget(target, face);
    renderer.render(scene, cam);
  };
})();

const SKY_BAKE_FS = /* glsl */`
uniform int uFace; uniform float uSize;
vec3 faceDir() {
  vec2 st = gl_FragCoord.xy / uSize * 2.0 - 1.0; float u = st.x, v = st.y;
  if (uFace == 0) return vec3(1.0, -v, -u);
  if (uFace == 1) return vec3(-1.0, -v, u);
  if (uFace == 2) return vec3(u, 1.0, v);
  if (uFace == 3) return vec3(u, -1.0, -v);
  if (uFace == 4) return vec3(u, -v, 1.0);
  return vec3(-u, -v, -1.0);
}
vec3 skyBase(vec3 d) {
  float h = d.y;
  float toSun = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz)) * 0.5 + 0.5;
  vec3 zenith = vec3(0.040, 0.125, 0.36);
  vec3 mid = vec3(0.17, 0.37, 0.72);
  vec3 low = mix(vec3(0.46, 0.52, 0.80), vec3(0.98, 0.76, 0.56), pow(toSun, 2.0));
  vec3 horizon = mix(vec3(0.78, 0.48, 0.54), vec3(1.50, 0.68, 0.24), pow(toSun, 3.0));
  vec3 col = mix(horizon, low, smoothstep(0.0, 0.11, h));
  col = mix(col, mid, smoothstep(0.07, 0.34, h));
  col = mix(col, zenith, smoothstep(0.28, 0.85, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += vec3(1.0, 0.56, 0.22) * (pow(s, 6.0) * 0.24 + pow(s, 48.0) * 0.42);
  if (h < 0.0) col = mix(col, vec3(0.13, 0.24, 0.28), smoothstep(0.0, -0.07, h));
  return col;
}
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5) / 12.566; }
float cloudDens(vec3 p, bool detail) {
  float h = (p.y - 1100.0) / 1700.0;
  if (h < 0.0 || h > 1.0) return 0.0;
  float cover = vnoise(vec3(p.x * 0.00026, 3.0, p.z * 0.00026) + 31.0);
  float prof = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.12 + cover * cover * 0.75, 0.34 + cover * cover * 0.75, h));
  if (prof <= 0.0) return 0.0;
  vec3 q = p * 0.00135;
  float f = vnoise(q) * 0.50 + vnoise(q * 2.13 + 3.7) * 0.27 + vnoise(q * 4.31 + 9.2) * 0.14;
  if (detail) f += vnoise(q * 9.7 + 1.3) * 0.075 + vnoise(q * 21.0) * 0.04; else f += 0.055;
  float clearing = smoothstep(0.9915, 0.9994, dot(normalize(p), uSunDir));
  return smoothstep(0.545, 0.70, f + (cover - 0.55) * 0.34) * prof * (1.0 - clearing * 0.96);
}
vec4 clouds(vec3 d, vec3 sky) {
  if (d.y < 0.006) return vec4(0.0, 0.0, 0.0, 1.0);
  float t0 = 1100.0 / d.y, t1 = min(2800.0 / d.y, t0 + 9000.0);
  if (t0 > 70000.0) return vec4(0.0, 0.0, 0.0, 1.0);
  const int N = 72;
  float dt = (t1 - t0) / float(N);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float T = 1.0; vec3 L = vec3(0.0);
  float cs = dot(d, uSunDir);
  float phase = hg(cs, 0.62) * 0.7 + hg(cs, -0.15) * 0.3;
  for (int i = 0; i < N; i++) {
    float t = t0 + (float(i) + jit) * dt;
    vec3 p = d * t;
    float dens = cloudDens(p, true);
    if (dens > 0.002) {
      float od = 0.0;
      for (int j = 0; j < 6; j++) {
        float fj = float(j);
        od += cloudDens(p + uSunDir * (35.0 + fj * fj * 32.0), false) * (55.0 + fj * 55.0);
      }
      float sunT = exp(-od * 0.0072);
      float h = clamp((p.y - 1100.0) / 1700.0, 0.0, 1.0);
      vec3 sunL = vec3(1.0, 0.60, 0.31) * sunT * (phase * 18.0 + 0.52);
      vec3 amb = mix(vec3(0.34, 0.27, 0.43), vec3(0.50, 0.62, 0.92), h) * 0.68;
      float a = 1.0 - exp(-dens * dt * 0.0085);
      L += T * a * (sunL + amb);
      T *= 1.0 - a;
      if (T < 0.02) { T = 0.0; break; }
    }
  }
  float far = 1.0 - exp(-t0 * 0.000042);
  L = mix(L, sky * (1.0 - T), far);
  return vec4(L, T);
}
// great cumulus towers standing on the horizon: silhouettes are art-directed by azimuth
float bump(float az, float c, float w) { float d = atan(sin(az - c), cos(az - c)) / w; return exp(-d * d); }
float billow(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * (1.0 - abs(vnoise(p) * 2.0 - 1.0)); p = p * 2.17 + 7.3; a *= 0.52; } return s; }
float towerDens(vec3 d) {
  if (d.y < -0.02 || d.y > 0.62) return 0.0;
  float az = atan(d.x, -d.z);                 // 0 = down the channel, positive toward the sun side
  float h = 0.040
    + 0.34 * bump(az, -0.60, 0.14) + 0.19 * bump(az, -1.02, 0.17) + 0.20 * bump(az, -0.36, 0.08)
    + 0.235 * bump(az, -0.09, 0.085) + 0.15 * bump(az, 0.17, 0.09) + 0.085 * bump(az, 0.38, 0.09)
    + 0.30 * bump(az, 0.98, 0.115) + 0.355 * bump(az, 1.36, 0.19) + 0.17 * bump(az, 0.82, 0.07)
    + 0.20 * bump(az, 2.4, 0.35) + 0.27 * bump(az, -2.25, 0.4) + 0.15 * bump(az, 3.14, 0.3);
  float b = billow(d * 11.0 + 4.0) - 0.62, b2 = billow(d * 29.0 + 11.0) - 0.62;
  float s = h - d.y + b * (0.055 + h * 0.52) + b2 * 0.038;
  return smoothstep(-0.003, 0.016, s) * smoothstep(-0.012, 0.014, d.y);
}
vec4 towers(vec3 d, vec3 sky) {
  float td = towerDens(d);
  td *= 1.0 - smoothstep(0.9925, 0.9985, dot(d, uSunDir));   // keep a window round the sun
  if (td < 0.002) return vec4(sky, 0.0);
  vec3 t = normalize(uSunDir - d * dot(uSunDir, d));          // direction toward the sun across the sky
  float d1 = towerDens(normalize(d + t * 0.016));
  float d2 = towerDens(normalize(d + t * 0.050 + vec3(0.0, 0.014, 0.0)));
  float core = billow(d * 21.0 + 2.0), fine = billow(d * 55.0 + 8.0);
  float lit = clamp(1.0 - d1 * 0.55 - d2 * 0.45 + (core - 0.62) * 1.5, 0.0, 1.0);
  float s = max(dot(d, uSunDir), 0.0);
  vec3 shade = mix(vec3(0.29, 0.26, 0.47), vec3(0.58, 0.36, 0.38), pow(s, 3.0));
  shade *= 0.72 + 0.55 * core + 0.2 * (fine - 0.6);
  vec3 warm = mix(vec3(1.22, 0.82, 0.66), vec3(1.95, 1.17, 0.52), pow(s, 2.0));
  vec3 col = mix(shade, warm, clamp(lit * (0.82 + 0.4 * fine), 0.0, 1.0));
  col += vec3(2.2, 1.45, 0.68) * (pow(s, 12.0) * 0.65 + pow(s, 3.0) * 0.08) * (1.0 - 0.45 * d1 - 0.55 * d2) * lit;   // gilt edges
  float hz = exp(-max(d.y, 0.0) / 0.035);
  col = mix(col, sky * 0.98, hz * 0.60);
  return vec4(mix(sky, col, td * 0.97), td * 0.97);
}
// faint painted sunbeams fanning out from behind the cloud banks
vec3 sunbeams(vec3 d) {
  vec3 e1 = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), e2 = cross(e1, uSunDir);
  float a = atan(dot(d, e2), dot(d, e1)), rr = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
  vec2 c = vec2(cos(a), sin(a));
  float n = vnoise(vec3(c * 5.0, 3.0)) * 0.65 + vnoise(vec3(c * 13.0, 9.0)) * 0.35;
  return vec3(1.0, 0.70, 0.36) * smoothstep(0.50, 0.82, n) * exp(-rr * 2.9) * smoothstep(0.035, 0.16, rr) * 0.20 * smoothstep(-0.01, 0.05, d.y);
}
void main() {
  vec3 d = normalize(faceDir());
  vec3 sky = skyBase(d);
  // high thin cirrus
  if (d.y > 0.01) {
    vec2 uv = d.xz / (d.y + 0.07);
    float w = fbm3(vec3(uv * 0.9, 4.0));
    float n = fbm3(vec3(uv.x * 0.8 + w * 2.4, uv.y * 3.6 + w * 3.0, 8.0));
    float c = smoothstep(0.46, 0.80, n) * smoothstep(0.02, 0.2, d.y) * 0.72;
    float s = max(dot(d, uSunDir), 0.0);
    vec3 cc = mix(vec3(1.0, 0.66, 0.66), vec3(1.9, 1.15, 0.55), pow(s, 2.5));
    sky = mix(sky, cc, c * (1.0 - smoothstep(0.5, 0.95, d.y) * 0.6));
  }
  vec4 tw = towers(d, sky);
  sky = tw.rgb;
  vec4 c = clouds(d, sky);
  fragColor = vec4(sky * c.a + c.rgb + sunbeams(d), c.a * (1.0 - tw.a));
}
`;

const SKY_VS = /* glsl */`
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FS = /* glsl */`
in vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec4 s = textureLod(uSky, d, 0.0);
  vec3 col = s.rgb;
  float cs = dot(d, uSunDir);
  float disk = smoothstep(0.999906, 0.999945, cs);
  float occ = s.a * s.a * smoothstep(-0.004, 0.004, d.y);
  float low = 1.0 - smoothstep(0.22, 0.45, uSunDir.y);
  col *= mix(vec3(1.0), vec3(1.06, 0.90, 0.68), low * pow(max(cs, 0.0), 9.0));
  col += uSunColor * (disk * 16.0 + pow(max(cs, 0.0), 1400.0) * 1.4 + pow(max(cs, 0.0), 160.0) * 0.08) * occ;
  fragColor = vec4(col, 1.0);
}`;

async function makeSky(renderer, bakeSun, progress) {
  const size = 1024;
  const cube = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
  });
  const bake = makeMat({
    vs: FULL_VS, fs: SKY_BAKE_FS, depthTest: false, depthWrite: false,
    uniforms: { uFace: val(0), uSize: val(size), uSunDir: val(bakeSun.clone()) },
  });
  const T = 4, step = size / T;
  cube.scissorTest = true;
  for (let face = 0; face < 6; face++) {
    bake.uniforms.uFace.value = face;
    for (let ty = 0; ty < T; ty++) for (let tx = 0; tx < T; tx++) {
      cube.scissor.set(tx * step, ty * step, step, step);
      Quad(renderer, bake, cube, face);
    }
    renderer.getContext().finish();
    progress?.((face + 1) / 6);
    await tick();
  }
  cube.scissorTest = false;
  cube.scissor.set(0, 0, size, size);
  U.uSky.value = cube.texture;

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32),
    makeMat({ vs: SKY_VS, fs: SKY_FS, side: THREE.BackSide, depthWrite: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5; // after opaque so hidden sky pixels are skipped
  return mesh;
}
