// ---------- waterfalls, droplets, spray, mist, clouds and rainbows ----------

const FALL_VS = /* glsl */`
in float aS; out vec3 vWorld; out vec2 vUv; out float vS;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz; vUv = uv; vS = aS;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FALL_FS = /* glsl */`
in vec3 vWorld; in vec2 vUv; in float vS;
uniform float uSeed, uOpacity, uFreq, uVeil;
void main() {
  clipWater(vWorld);
  float u = vUv.x, d = vUv.y, s = vS, t = uTime;
  float dd = pow(max(d, 0.0), 0.62) * 2.4;     // water gathers speed, so the streaks draw out as it falls
  // torn, restless edges
  float en = vnoise(vec3(d * 0.09 - t * 2.4, uSeed, u * 2.0)) - 0.5 + (vnoise(vec3(d * 0.37 - t * 6.0, uSeed * 2.3, u * 5.0)) - 0.5) * 0.55;
  float uu = u + en * (0.2 + 0.34 * s);
  float ew = mix(0.09, 0.36, s);
  float edge = smoothstep(0.0, ew, uu) * smoothstep(1.0, 1.0 - ew, uu) * smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.95, u);
  if (edge < 0.002) discard;
  vec3 v = normalize(vWorld - uCamPos);
  float fwd = pow(max(dot(v, uSunDir), 0.0), 4.0);
  float sh = sunShadow(vWorld, -v);
  vec3 lit = uSkyAmb * 1.15 + uSunColor * sh * (0.40 + fwd * 1.1) + uFillColor * 0.45 + vec3(0.05, 0.10, 0.11);
  float a; vec3 col;
  if (uVeil > 0.5) {                           // the halo of blown spray around the fall
    float m = fbm3(vec3(u * 3.4 + uSeed, dd * 0.32 - t * 0.85, uSeed));
    a = edge * smoothstep(0.34, 0.74, m) * smoothstep(0.02, 0.4, s) * uOpacity;
    col = vec3(0.84, 0.92, 0.95) * lit;
  } else {
    float x = u * uFreq;
    float w1 = vnoise(vec3(x * 0.55 + uSeed, dd * 0.5 - t * 2.4, uSeed));
    float w2 = vnoise(vec3(x * 1.05 + w1 * 1.2, dd * 1.1 - t * 4.6, 3.0));
    float w3 = vnoise(vec3(x * 2.3, dd * 2.2 - t * 8.0 + w2 * 1.2, 7.0));
    float clump = vnoise(vec3(u * 3.0 + uSeed, d * 0.04 - t * 1.5, 5.0));
    float f = w1 * 0.46 + w2 * 0.38 + w3 * 0.16;
    float tongue = smoothstep(0.37, 0.76, f + (clump - 0.5) * 0.36);
    float lip = smoothstep(0.075, 0.0, s);
    float low = smoothstep(0.25, 1.0, s);
    float sheet = smoothstep(0.08, 0.78, clump * 0.5 + w1 * 0.5) * mix(0.84, 0.40, low);
    a = edge * clamp(sheet + tongue * (0.72 - 0.12 * low) + lip * 0.7, 0.0, 1.0) * uOpacity;
    a *= mix(1.0, smoothstep(0.10, 0.62, clump + w2 * 0.5), low * 0.5);   // tearing apart as it drops
    float wm = clamp(tongue * 0.9 + lip + low * 0.34 + (w2 - 0.5) * 0.35, 0.0, 1.0);
    col = mix(vec3(0.22, 0.52, 0.61), vec3(0.95, 0.98, 0.98), wm) * lit * (0.84 + 0.30 * w3);
    col += uSunColor * sh * (0.2 + fwd) * smoothstep(0.74, 0.95, w3) * tongue * 0.45;
  }
  a *= smoothstep(0.0, 0.012, s) * smoothstep(-0.5, 8.0, vWorld.y);
  float lens = distance(vWorld, uCamPos);
  a *= mix(0.68, 1.0, smoothstep(25.0, 220.0, lens));
  if (uVeil > 0.5) a *= 0.2 + 0.8 * smoothstep(60.0, 230.0, lens);   // no ghost curtains across the lens
  if (a < 0.012) discard;
  fragColor = vec4(atmosphere(col, vWorld), a);
}`;

const PATH_N = 96, PATH_ROWS = 24;

// resample a polyline to n evenly spaced points
function resample(raw, n) {
  const dist = [0];
  for (let i = 1; i < raw.length; i++) dist[i] = dist[i - 1] + raw[i].distanceTo(raw[i - 1]);
  const total = dist[raw.length - 1], out = [];
  for (let k = 0, i = 0; k < n; k++) {
    const d = (k / (n - 1)) * total;
    while (i < raw.length - 2 && dist[i + 1] < d) i++;
    const f = clamp((d - dist[i]) / Math.max(1e-6, dist[i + 1] - dist[i]), 0, 1);
    out.push(raw[i].clone().lerp(raw[i + 1], f));
  }
  return out;
}

function ribbonGeometry(pts, across, outward, widthAt, shift, seed, cross = 12) {
  const segs = pts.length - 1, dist = [0];
  for (let j = 1; j <= segs; j++) dist[j] = dist[j - 1] + pts[j].distanceTo(pts[j - 1]);
  const total = dist[segs];
  const aS = [], uv = [];
  const geo = gridGeometry(cross, segs, (u, v, p) => {
    const j = Math.round(v * segs), s = dist[j] / total;
    const W = widthAt(s) * (1 + 0.3 * noise3(s * 13 + seed, seed * 0.7));
    const c = u * 2 - 1;
    p.copy(pts[j]).add(shift)
      .addScaledVector(across, c * W * 0.5 + noise3(s * 7 + seed, 3.1) * s * W * 0.22)
      .addScaledVector(outward, (1 - c * c) * W * 0.18);
    aS.push(s); uv.push(u, dist[j]);
  });
  geo.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

const DROP_VS = /* glsl */`
in vec4 aSeed; in float aFall;
uniform highp sampler2D uPaths; uniform vec3 uAcross[${PATH_ROWS}], uOut[${PATH_ROWS}]; uniform float uDur[${PATH_ROWS}];
uniform float uTime;
out vec3 vWorld; out vec2 vUv; out float vA;
void main() {
  int f = int(aFall + 0.5);
  float s = pow(fract(aSeed.x + uTime / uDur[f] * (0.85 + 0.3 * aSeed.y)), 1.65);
  float x = s * ${(PATH_N - 1).toFixed(1)};
  int i = int(x), j = min(i + 1, ${PATH_N - 1});
  vec4 A = texelFetch(uPaths, ivec2(i, f), 0), B = texelFetch(uPaths, ivec2(j, f), 0);
  vec3 p = mix(A.xyz, B.xyz, fract(x));
  float W = mix(A.w, B.w, fract(x));
  p += uAcross[f] * (aSeed.z - 0.5) * W * (0.95 + s * 0.85) + uOut[f] * (aSeed.w * aSeed.w - 0.1) * W * (0.15 + 0.55 * s);
  p.x += sin(uTime * 2.7 + aSeed.w * 40.0) * s * 1.1;
  p.z += cos(uTime * 2.3 + aSeed.x * 50.0) * s * 1.1;
  vec3 tang = normalize(B.xyz - A.xyz + vec3(0.0, -0.001, 0.0));
  vec3 side = normalize(cross(tang, normalize(cameraPosition - p)));
  float size = mix(0.13, 0.55, aSeed.y * aSeed.y) * (0.65 + s * 0.8);
  vec3 w = p + side * position.x * size + tang * position.y * size * (3.5 + 8.0 * s);
  vWorld = w; vUv = uv;
  vA = smoothstep(0.0, 0.09, s) * (1.0 - smoothstep(0.93, 1.0, s));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const DROP_FS = /* glsl */`
in vec3 vWorld; in vec2 vUv; in float vA;
void main() {
  clipWater(vWorld);
  vec2 q = vUv * 2.0 - 1.0;
  float r = dot(q, q);
  if (r > 1.0) discard;
  float lens = distance(vWorld, uCamPos);
  float a = (1.0 - r) * vA * 0.52 * smoothstep(-0.3, 4.0, vWorld.y) * smoothstep(16.0, 90.0, lens);
  if (a < 0.012) discard;
  vec3 v = normalize(vWorld - uCamPos);
  float fwd = pow(max(dot(v, uSunDir), 0.0), 3.0);
  float sh = sunShadow(vWorld, -v);
  vec3 col = vec3(0.90, 0.96, 0.97) * (uSkyAmb * 1.2 + uSunColor * sh * (0.45 + fwd * 1.6) + uFillColor * 0.45);
  fragColor = vec4(atmosphere(col, vWorld), a);
}`;

const PUFF_VS = /* glsl */`
in vec3 aBase; in vec4 aSeed; in vec3 aShape;
uniform float uTime, uMode;
out vec3 vWorld; out vec2 vUv; out vec2 vQ; out float vAlpha; out float vSeed;
void main() {
  float size = aShape.x, rad = aShape.y, h = aShape.z;
  vec3 c = aBase;
  float alpha = 1.0, ang = aSeed.z * 6.28318;
  if (uMode < 0.5) {                      // spray flung up and falling back
    float age = fract(uTime * mix(0.13, 0.30, aSeed.y) + aSeed.x);
    float r = rad * (0.15 + age * 1.15) * sqrt(aSeed.w);
    c += vec3(cos(ang) * r, h * (age * 1.9 - age * age * 1.35) * (0.25 + aSeed.w), sin(ang) * r);
    size *= 0.4 + age * 1.35;
    alpha = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.5, 1.0, age));
  } else if (uMode < 1.5) {               // slow drifting banks
    float ph = aSeed.x * 6.28318;
    c += vec3(sin(uTime * 0.045 + ph) * rad, sin(uTime * 0.07 + ph * 2.0) * h, cos(uTime * 0.037 + ph) * rad * 0.6);
    alpha = 0.75 + 0.25 * sin(uTime * 0.11 + ph * 3.0);
  } else if (uMode < 2.5) {               // surge rolling out across the water
    float age = fract(uTime * mix(0.10, 0.19, aSeed.y) + aSeed.x);
    float r = rad * (0.3 + age * 2.2);
    c += vec3(cos(ang) * r, h * age * (0.4 + aSeed.w), sin(ang) * r);
    size *= 0.55 + age * 1.15;
    alpha = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.4, 1.0, age));
  } else {                                // plume billowing upward
    float age = fract(uTime * mix(0.055, 0.095, aSeed.y) + aSeed.x);
    c += vec3((aSeed.z - 0.5) * rad * (1.0 + age * 2.2) + age * rad * 0.8, h * pow(age, 0.7), (aSeed.w - 0.5) * rad * (1.0 + age * 2.2));
    size *= 0.45 + age * 1.6;
    alpha = smoothstep(0.0, 0.22, age) * (1.0 - smoothstep(0.35, 1.0, age));
  }
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  bool bank = uMode > 0.5 && uMode < 1.5;
  float squash = bank ? 0.55 : 1.0;
  float rot = bank ? 0.0 : ang + uTime * (aSeed.y - 0.5) * 0.4;
  vec2 q = mat2(cos(rot), sin(rot), -sin(rot), cos(rot)) * position.xy;
  vec3 w = c + (right * q.x + up * q.y * squash) * size;
  vWorld = w; vUv = uv; vQ = q * 2.0; vAlpha = alpha; vSeed = aSeed.w * 23.0 + aSeed.x * 7.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const PUFF_FS = /* glsl */`
in vec3 vWorld; in vec2 vUv; in vec2 vQ; in float vAlpha; in float vSeed;
uniform float uOpacity, uSoft; uniform vec3 uColor;
void main() {
  clipWater(vWorld);
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0) discard;
  float n = vnoise(vec3(vUv * 3.2 + vSeed, uTime * 0.2)) * 0.62 + vnoise(vec3(vUv * 8.0 + vSeed, uTime * 0.36)) * 0.38;
  float a = smoothstep(1.0, 0.05, r + (n - 0.5) * 1.6) * smoothstep(1.0, 0.6, r) * vAlpha * uOpacity;
  a *= smoothstep(-0.3, uSoft, vWorld.y);
  a *= smoothstep(6.0, 55.0, distance(vWorld, uCamPos));
  if (a < 0.004) discard;
  vec3 v = normalize(vWorld - uCamPos);
  // light each puff as a soft ball so the mist has volume
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 nrm = normalize(right * vQ.x + up * vQ.y - v * sqrt(max(0.05, 1.0 - r * r)));
  float diff = clamp(dot(nrm, uSunDir) * 0.5 + 0.5 + (n - 0.5) * 0.8, 0.0, 1.0);
  float fwd = pow(max(dot(v, uSunDir), 0.0), 5.0);
  float sh = sunShadow(vWorld, -v);
  vec3 col = uColor * (uSkyAmb * (0.95 + 0.28 * nrm.y) + uSunColor * (0.08 + sh * (0.08 + 0.40 * diff * diff + fwd * 0.42)) + uFillColor * 0.3) * (0.8 + 0.4 * n);
  fragColor = vec4(atmosphere(col, vWorld), a);
}`;

function puffSystem(list, { mode = 0, opacity = 0.3, soft = 6, color = [0.92, 0.95, 0.97] }) {
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  const r = rng(list.length * 7 + mode);
  const b = new Float32Array(list.length * 3), s = new Float32Array(list.length * 4), sh = new Float32Array(list.length * 3);
  list.forEach((p, i) => { b.set(p.base, i * 3); s.set([r(), r(), r(), r()], i * 4); sh.set([p.size, p.rad, p.h], i * 3); });
  g.setAttribute('aBase', new THREE.InstancedBufferAttribute(b, 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
  g.setAttribute('aShape', new THREE.InstancedBufferAttribute(sh, 3));
  g.instanceCount = list.length;
  const m = new THREE.Mesh(g, makeMat({
    vs: PUFF_VS, fs: PUFF_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uMode: val(mode), uOpacity: val(opacity), uSoft: val(soft), uColor: val(V3(...color)) },
  }));
  m.frustumCulled = false;
  return m;
}

function rainbowArc(scene, centre, radius, width, strength, faceX, faceZ, order) {
  const bow = new THREE.Mesh(new THREE.RingGeometry(radius, radius + width, 160, 1, 0, Math.PI), makeMat({
    vs: /* glsl */`
      out vec3 vWorld; out vec2 vP;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vP = position.xy;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fs: /* glsl */`
      in vec3 vWorld; in vec2 vP; uniform float uR0, uW, uStrength;
      void main() {
        clipWater(vWorld);
        float k = (length(vP) - uR0) / uW;
        vec3 c = clamp(vec3(1.5 - abs(k * 4.0 - 3.0), 1.5 - abs(k * 4.0 - 2.0), 1.5 - abs(k * 4.0 - 1.0)), 0.0, 1.0);
        c.r += 0.35 * clamp(1.0 - abs(k * 4.0 - 0.4), 0.0, 1.0);   // violet inner edge
        float a = sin(clamp(k, 0.0, 1.0) * 3.14159);
        a *= smoothstep(0.0, 42.0, vWorld.y) * (0.45 + 1.1 * vnoise(vec3(vWorld.xy * 0.035, uTime * 0.22)));
        a *= smoothstep(10.0, 90.0, distance(vWorld, uCamPos));
        fragColor = vec4(c * a * uStrength, 1.0);
      }`,
    uniforms: { uR0: val(radius), uW: val(width), uStrength: val(strength) },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  bow.position.copy(centre);
  bow.rotation.y = Math.atan2(faceX - centre.x, faceZ - centre.z);
  bow.renderOrder = order;
  scene.add(bow);
}

function buildWaterFx(scene, statues) {
  const impacts = [], emitters = [];
  const spray = [], surge = [], plume = [], banks = [], drops = [], ledges = [];
  const r = rng(555);
  const pathData = new Float32Array(PATH_N * PATH_ROWS * 4);
  const acrossU = Array.from({ length: PATH_ROWS }, () => V3(0, 0, 1)), outU = Array.from({ length: PATH_ROWS }, () => V3(1, 0, 0));
  const durU = new Array(PATH_ROWS).fill(4);
  let row = 0;

  const addFall = (pts, across, outward, w0, w1, order, { nDrops = 0, strands = false, veil = true } = {}) => {
    const widthAt = s => lerp(w0, w1, Math.pow(s, 0.75));
    const sheet = (shift, scale, opacity, isVeil) => {
      const seed = r() * 40;
      const mat = makeMat({ vs: FALL_VS, fs: FALL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uSeed: val(seed), uOpacity: val(opacity), uFreq: val(Math.max(2.5, w1 * scale * 0.5)), uVeil: val(isVeil) } });
      const mesh = new THREE.Mesh(ribbonGeometry(pts, across, outward, s => widthAt(s) * scale, shift, seed), mat);
      mesh.renderOrder = 10 + order + (isVeil ? 3 : 0);
      scene.add(mesh);
    };
    sheet(V3(), 1.0, 0.97, 0);
    sheet(outward.clone().multiplyScalar(1.6), 0.62, 0.8, 0);
    if (veil) sheet(outward.clone().multiplyScalar(3.2), 2.2, 0.36, 1);
    if (strands) {
      for (const s of [-1, 1]) sheet(across.clone().multiplyScalar(s * (w1 * 0.62 + r() * 4)).addScaledVector(outward, 0.6), 0.17 + r() * 0.1, 0.85, 0);
    }
    if (nDrops && row < PATH_ROWS) {
      pts.forEach((p, i) => pathData.set([p.x, p.y, p.z, widthAt(i / (pts.length - 1))], (row * PATH_N + i) * 4));
      acrossU[row].copy(across); outU[row].copy(outward);
      durU[row] = clamp(Math.sqrt(2 * Math.max(10, pts[0].y) / 16), 1.6, 6);
      for (let i = 0; i < nDrops; i++) drops.push([row, r(), r(), r(), r()]);
      row++;
    }
  };

  const impact = (x, z, w, h) => {
    if (impacts.length < 16) impacts.push(new THREE.Vector4(x, z, w * 0.62, 1));
    emitters.push({ x, z, w, h });
    const n = Math.min(220, Math.round(36 + w * 5.5));
    for (let i = 0; i < n; i++) {
      spray.push({ base: [x + (r() - 0.5) * w * 0.8, 0.4, z + (r() - 0.5) * w * 0.9], size: w * (0.22 + r() * 0.38), rad: w * 1.05, h: w * (0.6 + r() * 1.0) + h * 0.04 });
    }
    for (let i = 0; i < Math.round(10 + w * 0.8); i++) surge.push({ base: [x + (r() - 0.5) * w * 0.5, 1.5 + r() * w * 0.12, z + (r() - 0.5) * w * 0.5], size: w * (0.6 + r() * 0.6), rad: w * 0.85, h: w * 0.3 });
    for (let i = 0; i < Math.round(4 + w * 0.35); i++) plume.push({ base: [x + (r() - 0.5) * w, 2 + r() * w * 0.3, z + (r() - 0.5) * w], size: w * (1.1 + r()), rad: w * 0.5, h: w * 1.8 + h * 0.12 });
    for (let i = 0; i < 4; i++) banks.push({ base: [x + (r() - 0.5) * w * 3, 3 + r() * w * 0.6, z + (r() - 0.5) * w * 3], size: w * (2.2 + r() * 1.8), rad: w * 0.6, h: 2 });
  };

  // the great cascades, leaping from ledge to ledge down the canyon walls
  CASCADES.forEach(([side, z, y0, width, tiers], idx) => {
    const raw = [];
    let inner = Math.abs(wallX(y0, z, side)) - 0.5;
    const levels = [y0, ...tiers.map(f => y0 * f), -1.5];
    for (let t = 0; t < levels.length - 1; t++) {
      const ya = t ? levels[t] - 4.5 : levels[0], yb = levels[t + 1];
      const n = Math.max(10, Math.round((ya - yb) / 3));
      for (let j = 0; j <= n; j++) {
        const y = ya - (ya - yb) * Math.pow(j / n, 1.5);
        const wz = z + Math.sin((y0 - y) * 0.021 + idx) * width * 0.1;
        let rock = 1e9;
        for (const dz of [-width * 0.45, 0, width * 0.45]) rock = Math.min(rock, Math.abs(wallX(y, wz + dz, side)));
        inner = Math.min(inner - (0.05 * (ya - yb)) / n, rock - 3.0);
        raw.push(V3(side * inner, y, wz));
      }
      if (t < levels.length - 2) {
        const jut = 3.5 + width * 0.3, last = raw[raw.length - 1];
        ledges.push({ x: side * inner, y: yb, z: last.z, w: width, side, jut });
        raw.push(V3(side * (inner - jut * 0.65), yb - 0.3, last.z), V3(side * (inner - jut), yb - 3.8, last.z));
        inner -= jut;
      }
    }
    const pts = resample(raw, PATH_N);
    addFall(pts, V3(0, 0, 1), V3(-side, 0, 0), width * 0.55, width * 1.2, idx % 3, { nDrops: Math.round(width * 8), strands: true });
    const end = pts[pts.length - 1];
    impact(end.x, end.z, width, y0);
  });

  // the stone ledges the water strikes, and the burst on each
  const ledgeRocks = [[], []];
  ledges.forEach((l, i) => {
    ledgeRocks[i % 2].push({ m: mat4TRS([l.x + l.side * l.jut * 0.65, l.y - 5.2, l.z], [0, r() * 0.5 - 0.25, l.side * 0.08], [l.jut * 1.15, 4.6, l.w * 0.8]) });
    const n = Math.round(14 + l.w * 1.3);
    for (let k = 0; k < n; k++) {
      spray.push({ base: [l.x - l.side * l.jut * 0.45 + (r() - 0.5) * 3, l.y, l.z + (r() - 0.5) * l.w * 0.9], size: l.w * (0.18 + r() * 0.28), rad: l.w * 0.55, h: l.w * (0.3 + r() * 0.4) });
    }
  });
  const ledgeMat = makeRockMat(0), ledgeShadow = makeDepthMat(ROCK_VS);
  ledgeRocks.forEach((list, k) => { if (list.length) scene.add(instanced(rockGeometry(51 + k * 8, 10), ledgeMat, list, ledgeShadow)); });

  // arcs of water under gravity: from a mouth, with a velocity
  const arc = (p0, vel, g) => {
    const T = (vel.y + Math.sqrt(vel.y * vel.y + 2 * g * (p0.y + 1))) / g;
    return resample(Array.from({ length: 80 }, (_, i) => {
      const t = (T * i) / 79;
      return V3(p0.x + vel.x * t, p0.y + vel.y * t - 0.5 * g * t * t, p0.z + vel.z * t);
    }), PATH_N);
  };

  // the river poured from the great amphora
  {
    const f = statues.female, dir = f.mouthDir.clone();
    const pts = arc(f.mouth.clone(), dir.clone().multiplyScalar(27), 22);
    const across = V3().crossVectors(V3(dir.x, 0, dir.z).normalize(), V3(0, 1, 0)).normalize();
    addFall(pts, across, dir, 9, 23, 3, { nDrops: 380, strands: true });
    const end = pts[pts.length - 1];
    impact(end.x, end.z, 25, f.mouth.y);
    f.splash = V3(end.x, 0, end.z);
  }
  // twin spouts from each pedestal
  for (const st of [statues.female, statues.male]) {
    for (const sx of [-14.6, 14.6]) {
      const a = st.group.localToWorld(V3(sx, -3.6, 16.4));
      const out = V3(0, 0, 1).applyQuaternion(st.group.quaternion);
      const pts = arc(a, out.clone().multiplyScalar(9), 20);
      addFall(pts, V3().crossVectors(out, V3(0, 1, 0)).normalize(), out, 2.8, 7, 1, { nDrops: 28 });
      impact(pts[pts.length - 1].x, pts[pts.length - 1].z, 5.5, a.y);
    }
  }
  // two falls pouring from the aqueduct, a curtain either side of the way out
  for (const side of [-1, 1]) {
    const p0 = V3(side * BRIDGE.spoutX, BRIDGE.spoutY, BRIDGE.z + BRIDGE.depth / 2 + 3);
    const pts = arc(p0, V3(-side * 0.6, 1.5, 7), 19);
    addFall(pts, V3(1, 0, 0), V3(0, 0, 1), 5, 15, 2, { nDrops: 130, strands: true });
    impact(pts[pts.length - 1].x, pts[pts.length - 1].z, 12, BRIDGE.spoutY);
  }

  // thousands of falling droplets give the sheets their body and sparkle
  {
    const tex = new THREE.DataTexture(pathData, PATH_N, PATH_ROWS, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    const fall = new Float32Array(drops.length), seed = new Float32Array(drops.length * 4);
    drops.forEach((d, i) => { fall[i] = d[0]; seed.set(d.slice(1), i * 4); });
    g.setAttribute('aFall', new THREE.InstancedBufferAttribute(fall, 1));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = drops.length;
    const mesh = new THREE.Mesh(g, makeMat({
      vs: DROP_VS, fs: DROP_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uPaths: val(tex), uAcross: val(acrossU), uOut: val(outU), uDur: val(durU) },
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 21;
    scene.add(mesh);
  }

  // clouds wrapped around the colossi: the thing that sells their size
  const clouds = [];
  for (const st of [statues.female, statues.male]) {
    const c = st.group.position;
    const side = Math.sign(c.x);
    for (let i = 0; i < 20; i++) {
      const a = r() * TAU, rad = 40 + r() * 52;
      clouds.push({ base: [c.x + Math.cos(a) * rad - side * 6, 118 + r() * 58 + (i % 5) * 5, c.z + 14 + Math.sin(a) * rad * 0.9], size: 52 + r() * 70, rad: 18, h: 3 });
    }
  }
  for (let i = 0; i < 46; i++) {
    const z = -40 - r() * 760, side = r() < 0.5 ? -1 : 1;
    const y = r() < 0.5 ? 2 + r() * 6 : 150 + r() * 130;
    const x = side * (canyonHalfWidth(z) * (y < 20 ? 0.45 + r() * 0.45 : 0.75 + r() * 0.2));
    (y < 20 ? banks : clouds).push({ base: [x, y, z], size: y < 20 ? 35 + r() * 45 : 70 + r() * 80, rad: 16, h: 2 });
  }

  const layers = [
    [puffSystem(clouds, { mode: 1, opacity: 0.25, soft: 20, color: [1.0, 0.95, 0.92] }), 16],
    [puffSystem(banks, { mode: 1, opacity: 0.10, soft: 9 }), 17],
    [puffSystem(plume, { mode: 3, opacity: 0.13, soft: 8 }), 18],
    [puffSystem(surge, { mode: 2, opacity: 0.30, soft: 4 }), 19],
    [puffSystem(spray, { mode: 0, opacity: 0.34, soft: 4 }), 20],
  ];
  for (const [mesh, order] of layers) { mesh.renderOrder = order; scene.add(mesh); }

  // rainbows standing in the spray
  const splash = statues.female.splash;
  rainbowArc(scene, V3(splash.x + 12, -6, splash.z + 22), 66, 13, 0.20, -10, -200, 22);
  rainbowArc(scene, V3(splash.x + 12, -6, splash.z + 22), 90, 10, 0.055, -10, -200, 22);
  rainbowArc(scene, V3(-BRIDGE.spoutX + 12, -8, BRIDGE.z + 34), 44, 8, 0.13, 0, -520, 22);

  return { impacts, emitters };
}
