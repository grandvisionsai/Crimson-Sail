// ---------- volumetric sunlight, motion-blur accumulation, bloom, flare and film grade ----------
const HDR = () => ({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

const VOL_FS = /* glsl */`
in vec2 vUv;
uniform sampler2D uDepth; uniform mat4 uInvViewProj; uniform float uDensity, uSeed;
float lit(vec3 p) {
  vec4 sc = uShadowMatA * vec4(p, 1.0);
  if (sc.x > 0.002 && sc.x < 0.998 && sc.y > 0.002 && sc.y < 0.998 && sc.z < 1.0) return texture(uShadowA, vec3(sc.xy, sc.z - 0.0006));
  sc = uShadowMatB * vec4(p, 1.0);
  if (sc.x > 0.002 && sc.x < 0.998 && sc.y > 0.002 && sc.y < 0.998 && sc.z < 1.0) return texture(uShadowB, vec3(sc.xy, sc.z - 0.0008));
  return 1.0;
}
void main() {
  float z = texture(uDepth, vUv).r;
  vec4 w = uInvViewProj * vec4(vUv * 2.0 - 1.0, min(z, 0.999999) * 2.0 - 1.0, 1.0);
  vec3 target = w.xyz / w.w;
  vec3 rd = target - uCamPos; float len = length(rd); rd /= len;
  len = min(len, 950.0);
  const int N = 44;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed * 17.31, vec2(0.06711056, 0.00583715))));
  vec3 s1 = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), s2 = cross(s1, uSunDir);
  float acc = 0.0, prev = 0.0;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + jit) / float(N);
    float t = len * f * f;                      // finer steps near the lens
    float dt = t - prev; prev = t;
    vec3 p = uCamPos + rd * t;
    float dens = 0.07 + exp(-max(p.y, 0.0) / 34.0) * 0.85;
    dens *= 0.45 + 1.1 * vnoise(p * 0.024 + vec3(uTime * 0.09, -uTime * 0.03, uTime * 0.05));
    // bundles of light running along the sun's own rays: unmistakable shafts in the canyon
    vec2 q = vec2(dot(p, s1), dot(p, s2));
    float beam = vnoise(vec3(q * 0.030, uTime * 0.07)) * 0.64 + vnoise(vec3(q * 0.088 + 7.0, uTime * 0.12)) * 0.36;
    float canyon = smoothstep(-930.0, -640.0, p.z) * (1.0 - smoothstep(240.0, 520.0, p.y)) * smoothstep(12.0, 70.0, t);
    dens += smoothstep(0.55, 0.74, beam) * canyon * 2.7;
    acc += lit(p) * dens * dt * exp(-t * 0.0016);
  }
  float cs = dot(rd, uSunDir);
  float g = 0.62;
  float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.16 + 0.05;
  fragColor = vec4(uSunColor * acc * phase * uDensity, 1.0);
}`;

const ADD_FS = /* glsl */`
in vec2 vUv; uniform sampler2D uColor, uVol; uniform float uWeight;
void main() {
  vec2 t = 1.0 / vec2(textureSize(uVol, 0));
  vec3 v = texture(uVol, vUv).rgb * 4.0;
  v += (texture(uVol, vUv + t * vec2(1.5, 0.5)).rgb + texture(uVol, vUv + t * vec2(-0.5, 1.5)).rgb
      + texture(uVol, vUv + t * vec2(-1.5, -0.5)).rgb + texture(uVol, vUv + t * vec2(0.5, -1.5)).rgb) * 2.0;
  v /= 12.0;
  vec3 c = texture(uColor, vUv).rgb + v;
  c = clamp(c, 0.0, 120.0);
  fragColor = vec4(c * uWeight, 1.0);
}`;

const DOWN_FS = /* glsl */`
in vec2 vUv; uniform sampler2D uSrc; uniform float uKaris;
vec3 tap(vec2 o) {
  vec3 c = texture(uSrc, vUv + o / vec2(textureSize(uSrc, 0))).rgb;
  if (uKaris > 0.5) c /= 1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.18;
  return c;
}
void main() {
  vec3 c = tap(vec2(0.0)) * 0.125;
  c += (tap(vec2(-2, -2)) + tap(vec2(2, -2)) + tap(vec2(-2, 2)) + tap(vec2(2, 2))) * 0.03125;
  c += (tap(vec2(0, -2)) + tap(vec2(-2, 0)) + tap(vec2(2, 0)) + tap(vec2(0, 2))) * 0.0625;
  c += (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.125;
  fragColor = vec4(c, 1.0);
}`;
const UP_FS = /* glsl */`
in vec2 vUv; uniform sampler2D uSrc, uAdd; uniform float uSpread;
void main() {
  vec2 t = 1.0 / vec2(textureSize(uSrc, 0));
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    c += texture(uSrc, vUv + vec2(x, y) * t).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.0;
  fragColor = vec4(texture(uAdd, vUv).rgb + c * uSpread, 1.0);
}`;

const FINAL_FS = /* glsl */`
in vec2 vUv;
uniform sampler2D uColor, uBloom, uBloomMid, uBloomWide;
uniform float uWarmth; uniform vec2 uSunUv; uniform float uSunVis, uExposure, uFade, uBar, uSeed, uBloomAmt, uRays, uAspect;
vec3 aces(vec3 c) {
  const mat3 i = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  vec3 v = i * c;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(o * (a / b), 0.0, 1.0);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float inner = 1.0 - 2.0 * uBar;
  vec2 uv = vec2(vUv.x, (vUv.y - uBar) / inner);
  if (uv.y < 0.0 || uv.y > 1.0) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 d = uv - 0.5;
  vec2 ca = d * dot(d, d) * 0.0065;
  vec3 col = vec3(texture(uColor, uv - ca).r, texture(uColor, uv).g, texture(uColor, uv + ca).b);
  vec2 px = 1.0 / vec2(textureSize(uColor, 0));
  float lc = luma(col);
  float ln = (luma(texture(uColor, uv + vec2(px.x, 0.0)).rgb) + luma(texture(uColor, uv - vec2(px.x, 0.0)).rgb)
            + luma(texture(uColor, uv + vec2(0.0, px.y)).rgb) + luma(texture(uColor, uv - vec2(0.0, px.y)).rgb)) * 0.25;
  col *= 1.0 + clamp((lc - ln) / (lc + ln + 0.04), -0.22, 0.22) * 0.62;          // crisp stone, rigging and foam
  vec3 wide = texture(uBloomMid, uv).rgb / 4.0;
  col *= clamp(pow((luma(col) + 0.03) / (luma(wide) + 0.03), 0.16), 0.84, 1.16);  // local contrast cuts the milkiness
  vec3 bloom = texture(uBloom, uv).rgb / 5.5;
  col = mix(col, bloom, uBloomAmt);
  col += max(wide - 1.1, 0.0) * vec3(0.085, 0.036, 0.012);                       // warm halation round the brights

  // crepuscular streaks toward the sun
  if (uRays > 0.001) {
    vec2 step_ = (uSunUv - uv) / 56.0;
    float jit = hash(gl_FragCoord.xy + uSeed);
    vec2 p = uv + step_ * jit;
    vec3 acc = vec3(0.0); float w = 1.0;
    for (int i = 0; i < 56; i++) {
      vec2 q = clamp(p, 0.001, 0.999);
      vec3 s = texture(uBloomMid, q).rgb / 3.0;
      acc += s * smoothstep(1.1, 4.5, luma(s)) * w;
      p += step_; w *= 0.965;
    }
    float near = 1.0 - smoothstep(0.15, 1.35, length((uv - uSunUv) * vec2(uAspect, 1.0)));
    col += min(acc / 56.0, vec3(4.0)) * uRays * (0.25 + near);
  }
  // anamorphic streak and a few lens ghosts when the sun is in frame
  if (uSunVis > 0.001) {
    vec2 q = (uv - uSunUv) * vec2(uAspect, 1.0);
    float streak = exp(-abs(q.y) * 120.0) * exp(-abs(q.x) * 1.7);
    col += vec3(0.30, 0.45, 1.0) * streak * 0.20 * uSunVis;
    vec2 axis = vec2(0.5) - uSunUv;
    for (int i = 0; i < 4; i++) {
      float k = i == 0 ? 0.55 : i == 1 ? 1.25 : i == 2 ? 1.6 : 1.95;
      float rad = i == 0 ? 0.035 : i == 1 ? 0.085 : i == 2 ? 0.025 : 0.13;
      vec2 c = uSunUv + axis * k;
      float r = length((uv - c) * vec2(uAspect, 1.0));
      float g = smoothstep(rad, rad * 0.82, r) * (0.35 + 0.65 * smoothstep(rad * 0.45, rad, r));
      vec3 tint = i == 0 ? vec3(1.0, 0.6, 0.3) : i == 1 ? vec3(0.35, 0.75, 0.7) : i == 2 ? vec3(0.7, 0.5, 1.0) : vec3(1.0, 0.75, 0.45);
      col += tint * g * 0.022 * uSunVis;
    }
  }
  float vig = 1.0 - smoothstep(0.30, 1.05, length(d * vec2(1.0, 0.82))) * 0.42;
  col *= uExposure * vig;
  col = aces(col);
  // grade: teal in the shadows, amber in the lights, a touch of contrast
  float l = luma(col);
  col = mix(vec3(l), col, 1.10);
  col += vec3(-0.010, 0.006, 0.020) * (1.0 - smoothstep(0.0, 0.45, l));
  col *= mix(vec3(1.0), vec3(1.035, 1.0, 0.945), smoothstep(0.35, 0.9, l));
  col *= mix(vec3(1.0), vec3(1.055, 0.99, 0.875), (0.35 + 0.65 * uWarmth) * smoothstep(0.18, 0.75, l));
  col = max(col - 0.005, 0.0) / 0.995;
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.30);
  col = clamp(col * uFade, 0.0, 1.0);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  float g = hash(gl_FragCoord.xy * 0.731 + fract(uSeed * 7.13) * 91.7) + hash(gl_FragCoord.xy * 1.37 - fract(uSeed * 3.77) * 53.1) - 1.0;
  col += g * (0.018 * (1.0 - l * 0.7)) * uFade + (hash(gl_FragCoord.xy + 0.5) - 0.5) / 255.0;
  fragColor = vec4(col, 1.0);
}`;

function makePipeline(renderer, { samples = 4 } = {}) {
  const post = (fs, uniforms, extra = {}) => makeMat({ vs: FULL_VS, fs, uniforms, depthTest: false, depthWrite: false, ...extra });
  const volMat = post(VOL_FS, { uDepth: val(null), uInvViewProj: val(new THREE.Matrix4()), uDensity: val(0.002), uSeed: val(0) });
  const addMat = post(ADD_FS, { uColor: val(null), uVol: val(null), uWeight: val(1) }, { blending: THREE.AdditiveBlending, transparent: true });
  const downMat = post(DOWN_FS, { uSrc: val(null), uKaris: val(0) });
  const upMat = post(UP_FS, { uSrc: val(null), uAdd: val(null), uSpread: val(1) });
  const finalMat = post(FINAL_FS, {
    uColor: val(null), uBloom: val(null), uBloomMid: val(null), uBloomWide: val(null), uSunUv: val(new THREE.Vector2()),
    uSunVis: val(0), uWarmth: val(0), uExposure: val(1), uFade: val(1), uBar: val(0), uSeed: val(0), uBloomAmt: val(0.07), uRays: val(0.2), uAspect: val(2.2),
  });
  let T = null;

  const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { ...HDR(), ...o });
  const dispose = () => { if (T) for (const v of Object.values(T)) (Array.isArray(v) ? v : [v]).forEach(x => x?.dispose?.()); };

  return {
    final: finalMat.uniforms,
    vol: volMat.uniforms,
    get targets() { return T; },
    resize(w, h, outW, outH) {
      dispose();
      const hw = (w / 2) | 0, hh = (h / 2) | 0;
      const depth = (a, b) => { const d = new THREE.DepthTexture(a, b, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
      T = {
        main: target(w, h, { depthBuffer: true, depthTexture: depth(w, h), samples }),
        refl: target(hw, hh, { depthBuffer: true, samples: Math.min(samples, 4) }),
        refr: target(hw, hh, { depthBuffer: true, depthTexture: depth(hw, hh) }),
        vol: target(hw, hh),
        accum: target(w, h),
        down: Array.from({ length: 6 }, (_, i) => target(w >> (i + 1), h >> (i + 1))),
        up: Array.from({ length: 5 }, (_, i) => target(w >> (i + 1), h >> (i + 1))),
        out: new THREE.WebGLRenderTarget(outW, outH, { depthBuffer: false }),
      };
    },
    volumetrics(invViewProj, seed) {
      volMat.uniforms.uDepth.value = T.main.depthTexture;
      volMat.uniforms.uInvViewProj.value.copy(invViewProj);
      volMat.uniforms.uSeed.value = seed;
      Quad(renderer, volMat, T.vol);
    },
    accumulate(weight, clear) {
      if (clear) { renderer.setRenderTarget(T.accum); renderer.clear(true, false, false); }
      addMat.uniforms.uColor.value = T.main.texture;
      addMat.uniforms.uVol.value = T.vol.texture;
      addMat.uniforms.uWeight.value = weight;
      renderer.autoClear = false;
      Quad(renderer, addMat, T.accum);
      renderer.autoClear = true;
    },
    present(toScreen) {
      let src = T.accum;
      for (let i = 0; i < 6; i++) {
        downMat.uniforms.uSrc.value = src.texture;
        downMat.uniforms.uKaris.value = i === 0 ? 1 : 0;
        Quad(renderer, downMat, T.down[i]);
        src = T.down[i];
      }
      let acc = T.down[5];
      for (let i = 4; i >= 0; i--) {
        upMat.uniforms.uSrc.value = acc.texture;
        upMat.uniforms.uAdd.value = T.down[i].texture;
        Quad(renderer, upMat, T.up[i]);
        acc = T.up[i];
      }
      finalMat.uniforms.uColor.value = T.accum.texture;
      finalMat.uniforms.uBloom.value = T.up[0].texture;
      finalMat.uniforms.uBloomMid.value = T.up[2].texture;
      Quad(renderer, finalMat, toScreen ? null : T.out);
    },
  };
}
