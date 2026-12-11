// ---------- crystal-clear turquoise water ----------
const WAVES = [[43, 0.19, 0.22], [27, 0.125, -0.55], [17.5, 0.082, 0.85], [11, 0.052, -0.12], [6.7, 0.031, 1.4], [4.2, 0.017, -1.15]]
  .map(([len, amp, ang]) => {
    const k = TAU / len;
    return new THREE.Vector4(Math.sin(ang) * k, Math.cos(ang) * k, amp, Math.sqrt(9.8 * k) * 0.82);
  });
function waveHeight(x, z, t) {
  let y = 0;
  for (const w of WAVES) y += w.z * Math.sin(w.x * x + w.y * z - w.w * t);
  return y;
}

// distance to the nearest land (0..40 units) for shoreline foam
const SHORE = { x0: -1500, z0: -3300, w: 3000, h: 3800, n: 1024 };
function makeShoreTexture(statues) {
  const { x0, z0, w, h, n } = SHORE;
  const data = new Uint8Array(n * n * 4);
  const boxes = [statues.female, statues.male].map(s => ({ x: s.group.position.x, z: s.group.position.z, a: s.group.rotation.y, hx: 20.3 * FIG_SCALE, hz: 17.3 * FIG_SCALE }));
  const stacks = SEA_STACKS.map(([side, z, inset, , r]) => ({ x: side * (canyonHalfWidth(z) + Math.min(0, wallOffset(10, z, side) * 0.5) - inset), z, r }));
  for (let j = 0; j < n; j++) {
    const z = z0 + ((j + 0.5) / n) * h;
    const canyon = z > -960;
    const W = canyon ? canyonHalfWidth(z) : 0;
    const wl = canyon ? W + wallOffset(0, z, -1) : 0, wr = canyon ? W + wallOffset(0, z, 1) : 0;
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) / n) * w;
      let d = 60;
      if (canyon) d = x < 0 ? wl + x : wr - x;
      if (z < -820) {
        const dx = x, dz = z - BAY.z, rad = Math.hypot(dx, dz);
        if (rad > BAY.R - 220) {
          const th = Math.atan2(dz, dx);
          let inner = bayShore(th) + 6 - rad;
          if (Math.abs(angDiff(th, SEA_GAP)) < 0.5 || bayHeight(x, z) < -2) inner = 60;
          d = z > -960 ? Math.min(d < 0 ? 60 : d, inner < 0 && bayHeight(x, z) > -2 ? 0 : 60) : inner;
        } else d = 60;
      }
      for (const b of boxes) {
        const px = x - b.x, pz = z - b.z;
        if (Math.abs(px) > 130 || Math.abs(pz) > 130) continue;
        const lx = px * Math.cos(b.a) - pz * Math.sin(b.a), lz = px * Math.sin(b.a) + pz * Math.cos(b.a);
        const qx = Math.abs(lx) - b.hx, qz = Math.abs(lz) - b.hz;
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
        d = Math.min(d, sd);
      }
      for (const s of stacks) {
        if (Math.abs(z - s.z) > 70 || Math.abs(x - s.x) > 70) continue;
        d = Math.min(d, Math.hypot(x - s.x, z - s.z) - s.r * 1.02);
      }
      const k = (j * n + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = clamp((d / 40) * 255, 0, 255);
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const WATER_VS = /* glsl */`
uniform float uTime; uniform vec4 uWaves[6];
out vec3 vWorld; out vec2 vBase;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vBase = w.xz;
  float fadeD = 1.0 - smoothstep(110.0, 340.0, length(position.xz));
  vec3 d = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float ph = dot(uWaves[i].xy, vBase) - uWaves[i].w * uTime;
    d.y += uWaves[i].z * sin(ph);
    d.xz -= normalize(uWaves[i].xy) * uWaves[i].z * 0.7 * cos(ph);
  }
  w.xyz += d * fadeD;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WATER_FS = /* glsl */`
in vec3 vWorld; in vec2 vBase;
uniform sampler2D uRefl, uRefr, uRefrDepth, uShore;
uniform mat4 uReflMat, uInvViewProj;
uniform vec2 uRes;
uniform vec4 uWaves[6];
uniform vec4 uBoat;           // x, z, heading dir
uniform float uBoatSpeed;
uniform vec4 uImpacts[16];
uniform vec2 uTrail[14];       // where the boat has been, newest first

vec2 ripple(vec2 uv) { return (texture(uRipple, uv).rg - 0.502) * 5.31; }
vec3 worldFromDepth(vec2 uv, float z) {
  vec4 w = uInvViewProj * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  return w.xyz / w.w;
}
void main() {
  vec3 P = vWorld;
  vec3 toCam = uCamPos - P;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 slope = vec2(0.0);
  float swellFade = 1.0 - smoothstep(250.0, 900.0, dist);
  for (int i = 0; i < 6; i++) {
    float ph = dot(uWaves[i].xy, vBase) - uWaves[i].w * uTime;
    slope += uWaves[i].xy * uWaves[i].z * cos(ph) * swellFade;
  }
  vec2 r1 = ripple(vBase / 23.0 + uTime * vec2(0.014, 0.008));
  vec2 r2 = ripple(vec2(vBase.y, -vBase.x) / 7.3 + uTime * vec2(-0.027, 0.019));
  vec2 r3 = ripple(vBase / 97.0 - uTime * vec2(0.0035, 0.006));
  float gust = 0.6 + 0.8 * vnoise(vec3(vBase * 0.009 + uTime * vec2(0.03, 0.05), 2.0));
  slope += (r1 * 0.032 + vec2(-r2.y, r2.x) * 0.021) * gust + r3 * 0.030;

  // wake: a V of crests, a foaming track and a long pale trail along the path actually sailed
  float foam = 0.0, aer = 0.0;
  vec2 dir = uBoat.zw, perp = vec2(-dir.y, dir.x);
  vec2 rel = vBase - uBoat.xy;
  float behind = -dot(rel, dir), lat = dot(rel, perp);
  if (behind > 8.0) {
    float xi = uTrail[13].x;
    for (int i = 0; i < 13; i++) {
      vec2 a = uTrail[i], b = uTrail[i + 1];
      if (vBase.y < b.y) { xi = mix(a.x, b.x, clamp((vBase.y - a.y) / max(b.y - a.y, 0.001), 0.0, 1.0)); break; }
    }
    lat = mix(lat, vBase.x - xi, smoothstep(8.0, 26.0, behind));
  }
  if (behind > -6.0 && behind < 300.0 && abs(lat) < 110.0) {
    float bh = max(behind, 0.0);
    float arm = abs(lat) - (0.85 + bh * 0.27);
    float aw = 0.45 + bh * 0.04;
    float armF = exp(-arm * arm / (aw * aw)) * exp(-bh / 130.0) * smoothstep(-4.5, 1.0, behind);
    float inV = smoothstep(0.5, -2.0, arm) * smoothstep(3.0, 7.0, behind) * exp(-bh / 70.0);
    float tw = 0.55 + max(behind - 3.0, 0.0) * 0.05;
    float track = exp(-lat * lat / (tw * tw)) * smoothstep(2.6, 4.4, behind);
    slope += perp * sign(lat) * cos(arm * 3.1) * armF * 0.40 + dir * cos(behind * 2.1 - uTime * 3.2) * inV * 0.075;
    float churn = vnoise(vec3(vBase * 1.7, uTime * 1.3)) * 0.6 + vnoise(vec3(vBase * 4.3, uTime * 2.1)) * 0.4;
    churn = mix(churn, 0.56, smoothstep(90.0, 320.0, dist));
    foam += track * exp(-max(behind - 4.0, 0.0) / 72.0) * smoothstep(0.32, 0.70, churn) * 1.35 + armF * smoothstep(0.44, 0.72, churn) * 1.05;
    aer = track * exp(-max(behind - 4.0, 0.0) / 150.0) * (0.75 + 0.6 * vnoise(vec3(vBase * 0.55, uTime * 0.4))) + armF * 0.45;
    slope *= 1.0 - track * 0.55 * smoothstep(6.0, 20.0, behind);   // a glassy slick down the middle
    // bow and hull wash
    float hull = length(vec2(lat / 1.75, (behind - 0.1) / 4.6));
    foam += smoothstep(0.24, 0.0, abs(hull - 1.03)) * smoothstep(0.47, 0.74, churn) * 0.62;
  }

  float aa = mix(1.0, 0.42, smoothstep(150.0, 2200.0, dist));
  vec3 N = normalize(vec3(-slope.x * aa, 1.0, -slope.y * aa));

  // mirror reflection: broken by ripples, drawn out along the line of sight like real water
  vec2 vh = normalize(V.xz + vec2(1e-5));
  float sAlong = dot(slope, vh), sAcross = dot(slope, vec2(-vh.y, vh.x));
  vec4 rc = uReflMat * vec4(P.x, 0.0, P.z, 1.0);
  vec2 ruv = rc.xy / rc.w * 0.5 + 0.5;
  float nearF = clamp(45.0 / dist, 0.28, 1.0);
  ruv += vec2(sAcross * 0.040, sAlong * 0.135) * nearF;
  float spread = 0.0016 + 0.0052 * smoothstep(12.0, 240.0, dist) + min(length(slope), 0.3) * 0.018;
  vec3 refl = texture(uRefl, clamp(ruv, 0.002, 0.998)).rgb * 0.30
    + texture(uRefl, clamp(ruv + vec2(spread * 0.18, spread), 0.002, 0.998)).rgb * 0.21
    + texture(uRefl, clamp(ruv - vec2(spread * 0.18, spread), 0.002, 0.998)).rgb * 0.21
    + texture(uRefl, clamp(ruv + vec2(-spread * 0.3, spread * 2.7), 0.002, 0.998)).rgb * 0.14
    + texture(uRefl, clamp(ruv - vec2(-spread * 0.3, spread * 2.7), 0.002, 0.998)).rgb * 0.14;
  refl *= vec3(0.80, 0.89, 0.93);

  // refraction down to the seabed
  vec2 suv = gl_FragCoord.xy / uRes;
  float z0 = textureLod(uRefrDepth, suv, 0.0).r;
  vec3 B = worldFromDepth(suv, min(z0, 0.999999));
  float thick = z0 >= 0.999999 ? 60.0 : distance(B, P);
  vec2 duv = clamp(suv + N.xz * vec2(0.022, 0.034) * clamp(thick / 5.0, 0.0, 1.0) * clamp(30.0 / dist, 0.15, 1.0), 0.001, 0.999);
  float z1 = textureLod(uRefrDepth, duv, 0.0).r;
  vec3 B1 = worldFromDepth(duv, min(z1, 0.999999));
  if (z1 < 0.999999 && B1.y < -0.05) { B = B1; thick = distance(B1, P); } else duv = suv;
  float depth = z0 >= 0.999999 ? 40.0 : max(-B.y, 0.0);
  vec3 refr = z0 >= 0.999999 ? vec3(0.004, 0.08, 0.1) : texture(uRefr, duv).rgb;
  vec3 T = exp(-(thick * 0.42 + depth * 0.58) * vec3(0.178, 0.027, 0.024));
  float sh = sunShadow(P + vec3(0.0, 0.3, 0.0), vec3(0.0, 1.0, 0.0));
  vec3 scatter = vec3(0.001, 0.162, 0.180) * (uSunColor * 0.40 * (0.55 + 0.45 * sh) + uSkyAmb * 1.35);
  // deeper, bluer water toward the horizon separates the planes
  scatter *= mix(vec3(1.0), vec3(0.55, 0.72, 0.90), smoothstep(140.0, 1000.0, dist));
  vec3 body = refr * T * (0.8 + 0.25 * sh) + scatter * (1.0 - T.g * 0.92);

  float NoV = max(dot(N, V), 0.001);
  float F = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
  F = min(F * 0.90, 0.76);
  vec3 col = mix(body, refl, F);

  // glitter path
  vec3 H = normalize(V + uSunDir);
  float NoH = max(dot(N, H), 0.0);
  float rough = mix(0.075, 0.2, smoothstep(40.0, 1800.0, dist));
  float a2 = rough * rough * rough * rough;
  float den = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * den * den);
  float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  col += uSunColor * min(D * Fs / (4.0 * max(NoV, 0.12)), 22.0) * sh;

  // needle-sharp sparks dancing across the sun path
  vec2 fine = ripple(vBase / 2.7 + uTime * vec2(0.13, -0.085)) + ripple(vBase.yx / 4.1 - uTime * vec2(0.07, 0.1));
  vec3 Ng = normalize(N + vec3(fine.x, 0.0, fine.y) * 0.085);
  float spark = pow(max(dot(reflect(-V, Ng), uSunDir), 0.0), 1100.0);
  col += uSunColor * spark * 11.0 * sh * smoothstep(10.0, 45.0, dist) * (1.0 - smoothstep(550.0, 1500.0, dist));

  // light glowing through the crests
  vec3 sunH = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
  float sss = pow(max(dot(-V, sunH), 0.0), 3.0) * clamp(P.y * 2.4 + 0.35 + length(slope) * 1.6, 0.0, 1.2);
  col += vec3(0.0, 0.20, 0.17) * uSunColor.r * 0.35 * sss * sh;

  // surf along rock and marble, and where the falls strike
  vec2 suvS = (vBase - vec2(${SHORE.x0.toFixed(1)}, ${SHORE.z0.toFixed(1)})) / vec2(${SHORE.w.toFixed(1)}, ${SHORE.h.toFixed(1)});
  float shore = texture(uShore, suvS).r * 40.0;
  if (shore < 14.0) {
    float n = vnoise(vec3(vBase * 0.6, uTime * 0.45)) * 0.6 + vnoise(vec3(vBase * 2.1, uTime * 0.8)) * 0.4;
    float lap = sin(shore * 1.35 - uTime * 1.7 + n * 5.0);
    foam += smoothstep(9.0, 0.5, shore) * smoothstep(0.52, 0.80, n + lap * 0.14 + (1.0 - smoothstep(0.0, 3.0, shore)) * 0.2);
  }
  for (int i = 0; i < 16; i++) {
    vec4 im = uImpacts[i];
    if (im.w <= 0.0) continue;
    float d = distance(vBase, im.xy);
    if (d > im.z * 4.5) continue;
    // isotropic churn with soft expanding rings (a radially scrolled field read as streaks)
    float n = vnoise(vec3(vBase * 0.32 + vec2(sin(uTime * 0.41), cos(uTime * 0.33)) * 1.8, uTime * 1.15)) * 0.62 + vnoise(vec3(vBase * 1.25, uTime * 1.8)) * 0.38;
    n += 0.07 * sin(d * 0.62 - uTime * 3.4 + n * 7.0);
    foam += smoothstep(im.z * 4.2, im.z * 0.5, d) * smoothstep(0.30, 0.72, n + (1.0 - smoothstep(0.0, im.z * 1.6, d)) * 0.3);
  }
  foam = clamp(foam, 0.0, 1.0);
  // aerated water left in the wake: a pale ribbon that reads even from high above
  vec3 aerCol = vec3(0.34, 0.76, 0.70) * (uSunColor * 0.30 * (0.5 + 0.5 * sh) + uSkyAmb * 1.35);
  col = mix(col, aerCol, clamp(aer, 0.0, 1.0) * 0.68);
  vec3 foamCol = vec3(0.82, 0.90, 0.90) * (uSunColor * 0.27 * sh + uSkyAmb * 0.95);
  col = mix(col, foamCol, foam * 0.92);

  fragColor = vec4(atmosphere(col, P), 1.0);
}`;

function polarGrid(nr, nt, r0, r1) {
  const g = gridGeometry(nt, nr, (u, v, p) => {
    const r = v === 0 ? 0 : r0 * Math.pow(r1 / r0, v), a = u * TAU;
    p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  });
  return g;
}

function buildWater(scene, statues, impacts) {
  const list = Array.from({ length: 16 }, (_, i) => impacts[i] || new THREE.Vector4(0, 0, 0, 0));
  const uniforms = {
    uWaves: val(WAVES), uRefl: val(null), uRefr: val(null), uRefrDepth: val(null), uShore: val(makeShoreTexture(statues)),
    uReflMat: val(new THREE.Matrix4()), uInvViewProj: val(new THREE.Matrix4()), uRes: val(new THREE.Vector2(1, 1)),
    uBoat: val(new THREE.Vector4(0, 0, 0, -1)), uBoatSpeed: val(8), uImpacts: val(list),
    uTrail: val(Array.from({ length: 14 }, () => new THREE.Vector2())),
  };
  const mesh = new THREE.Mesh(polarGrid(230, 420, 0.7, 16000), makeMat({ vs: WATER_VS, fs: WATER_FS, uniforms, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.layers.set(LAYER_WATER);
  mesh.renderOrder = 4;
  mesh.onBeforeRender = () => {
    const t = U.uTime.value;
    uniforms.uTrail.value.forEach((p, k) => p.set(boatX(t - k * 1.7), boatZ(t - k * 1.7)));
  };
  scene.add(mesh);
  return { mesh, uniforms };
}
