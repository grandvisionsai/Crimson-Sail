// ---------- the little boat with the crimson sail ----------

const HULL_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vLocal;
void main() {
  clipWater(vWorld);
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCamPos - vWorld);
  bool inside = !gl_FrontFacing;
  if (dot(n, v) < 0.0) n = -n;
  float s = vUv.x, ph = vUv.y;
  float side = abs(ph - 0.5) * 2.0;           // 1 at gunwale, 0 at keel
  float plank = ph * 17.0;
  float seam = smoothstep(0.09, 0.0, abs(fract(plank) - 0.5) - 0.41);
  float grain = vnoise(vec3(s * 26.0, plank * 7.0, floor(plank) * 3.1));
  float tone = vnoise(vec3(floor(plank) * 5.7, s * 3.0, 1.0));
  vec3 alb = mix(vec3(0.105, 0.032, 0.011), vec3(0.34, 0.135, 0.042), tone * 0.6 + grain * 0.4);
  float gloss = 1.0, metal = 0.0;
  if (!inside) {
    // deep blue wale with a running gilt scroll
    float wale = smoothstep(0.745, 0.76, side) * (1.0 - smoothstep(0.915, 0.93, side));
    float y = (side - 0.76) / 0.155;
    alb = mix(alb, vec3(0.018, 0.055, 0.17) * (0.9 + 0.3 * grain), wale);
    float scroll = smoothstep(0.17, 0.07, abs(y - 0.5 - 0.27 * sin(s * 118.0))) + smoothstep(0.17, 0.08, length(vec2(fract(s * 118.0 / 6.2832) - 0.5, (y - 0.5) * 0.8))) * 0.8;
    float lines = smoothstep(0.008, 0.0, abs(side - 0.725) - 0.012) + smoothstep(0.008, 0.0, abs(side - 0.945) - 0.012);
    metal = clamp(scroll * wale + lines, 0.0, 1.0);
    // the painted eye that watches the water
    vec2 e = vec2((s - 0.83) / 0.05, (side - 0.585) / 0.105);
    float lid = length(vec2(e.x, e.y / max(0.18, 1.0 - e.x * e.x * 0.85)));
    alb = mix(alb, vec3(0.86, 0.80, 0.66), smoothstep(1.04, 0.96, lid));
    alb = mix(alb, vec3(0.02, 0.17, 0.36), smoothstep(1.05, 0.95, length((e - vec2(0.12, 0.0)) * vec2(2.4, 1.5))));
    alb = mix(alb, vec3(0.004), smoothstep(1.1, 0.9, length((e - vec2(0.14, 0.0)) * vec2(5.0, 3.1))));
    alb = mix(alb, vec3(0.03, 0.008, 0.004), smoothstep(0.17, 0.06, abs(lid - 1.1)));
    alb = mix(alb, vec3(0.17, 0.020, 0.014), 1.0 - smoothstep(0.08, 0.11, vLocal.y));
    alb = mix(alb, vec3(0.80, 0.50, 0.12), metal);
  } else {
    alb = mix(vec3(0.17, 0.085, 0.037), vec3(0.37, 0.22, 0.10), tone * 0.5 + grain * 0.5);
    alb *= 0.55 + 0.45 * smoothstep(-0.4, 0.8, vLocal.y);
    gloss = 0.25;
  }
  alb *= 1.0 - seam * 0.5 * (1.0 - metal);
  float sh = sunShadow(vWorld, n);
  vec3 col = alb * (uSunColor * max(dot(n, uSunDir), 0.0) * sh + hemi(n) + uFillColor * max(dot(n, uFillDir), 0.0) * 1.4 + waterBounce(vWorld, n) * 1.3);
  vec3 r = reflect(-v, n);
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  col += textureLod(uSky, vec3(r.x, abs(r.y), r.z), 3.0).rgb * mix(fr * 0.55, 0.9, metal) * mix(vec3(1.0), vec3(1.0, 0.68, 0.24), metal) * gloss;
  col += uSunColor * sh * pow(max(dot(r, uSunDir), 0.0), 60.0) * (0.45 + metal * 2.0) * gloss;
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;

const SOLID_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vLocal;
uniform vec3 uColor, uEmit; uniform float uGrain, uSpec;
void main() {
  clipWater(vWorld);
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCamPos - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  vec3 alb = uColor * (1.0 + uGrain * (vnoise(vLocal * vec3(14.0, 2.5, 14.0)) - 0.5));
  float sh = sunShadow(vWorld, n);
  vec3 col = alb * (uSunColor * max(dot(n, uSunDir), 0.0) * sh + hemi(n) + uFillColor * max(dot(n, uFillDir), 0.0) * 1.5);
  vec3 r = reflect(-v, n);
  col += uSunColor * sh * pow(max(dot(r, uSunDir), 0.0), 40.0) * uSpec;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += uSunColor * alb * rim * (0.35 + max(dot(-v, uSunDir), 0.0) * 1.6) + uEmit;
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;
const solidMat = (color, { grain = 0.3, spec = 0.12, emit = [0, 0, 0] } = {}) => makeMat({
  fs: SOLID_FS, side: THREE.DoubleSide,
  uniforms: { uColor: val(V3(...color)), uGrain: val(grain), uSpec: val(spec), uEmit: val(V3(...emit)) },
});

const SAIL_VS = /* glsl */`
uniform float uTime, uPhase, uFlutter;
out vec3 vWorld; out vec3 vNormal; out vec2 vUv; out vec3 vLocal;
void main() {
  float b = uv.x, a = uv.y;
  vec3 p = position;
  float flut;
  if (uFlutter > 1.5) {
    flut = (sin(b * 13.0 - uTime * 9.0 + uPhase) * 0.8 + sin(b * 6.0 - uTime * 5.3 + uPhase * 2.0)) * 0.075 * uFlutter * b;
    p.y += sin(b * 9.0 - uTime * 6.5 + uPhase) * 0.05 * uFlutter * b;
  } else {
    flut = sin(b * 11.0 - uTime * 7.3 + a * 5.0 + uPhase) * 0.085 * smoothstep(0.55, 1.0, b) * (1.0 - a * 0.5)
         + sin(uTime * 2.1 + a * 3.4 + b * 2.0 + uPhase) * 0.085 * sin(b * 3.14159);
  }
  p += normal * flut;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz; vUv = uv; vLocal = position;
  vec3 n = normalize(normal + vec3(0.0, 0.0, cos(b * 11.0 - uTime * 7.3 + a * 5.0 + uPhase) * 0.24 * smoothstep(0.55, 1.0, b)));
  vNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SAIL_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec3 vLocal;
uniform float uEmblem, uHeight, uChord, uGold;
float greekKey(vec2 q) {
  float l = step(q.y, 0.15);
  l = max(l, step(q.x, 0.15));
  l = max(l, step(0.85, q.y) * step(q.x, 0.74));
  l = max(l, step(0.59, q.x) * step(q.x, 0.74) * step(0.31, q.y));
  l = max(l, step(0.29, q.x) * step(q.x, 0.74) * step(0.31, q.y) * step(q.y, 0.46));
  l = max(l, step(0.29, q.x) * step(q.x, 0.44) * step(0.31, q.y) * step(q.y, 0.67));
  return l;
}
void main() {
  clipWater(vWorld);
  float b = vUv.x, a = vUv.y;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCamPos - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  float dist = length(uCamPos - vWorld);
  float near = 1.0 - smoothstep(25.0, 75.0, dist);
  vec3 alb = vec3(0.52, 0.020, 0.015);
  alb *= 0.84 + 0.30 * vnoise(vec3(b * 7.0, a * 19.0, 3.0)) + 0.18 * (vnoise(vec3(b * 40.0, a * 90.0, 9.0)) - 0.5) * near;
  float panel = a * 9.0 + b * 0.8;
  float seam = smoothstep(0.045, 0.0, abs(fract(panel) - 0.5) - 0.455);
  alb *= 1.0 - seam * 0.38;
  alb += vec3(0.20, 0.045, 0.02) * smoothstep(0.014, 0.0, abs(abs(fract(panel) - 0.5) - 0.43)) * step(0.5, fract(b * 60.0)) * near;
  alb *= 0.93 + 0.14 * vnoise(vec3(floor(panel) * 7.0, 1.0, 1.0));
  float hem = max(smoothstep(0.035, 0.015, b), max(smoothstep(0.955, 0.975, b), smoothstep(0.022, 0.008, a)));
  alb = mix(alb, vec3(0.20, 0.008, 0.006), hem);
  float gilt = 0.0;
  if (uEmblem > 0.5) {
    vec2 w = vec2(b * uChord, a * uHeight);
    // creases fanning out from the two lower corners
    for (int i = 0; i < 2; i++) {
      vec2 c = i == 0 ? w - vec2(uChord, 0.0) : w;
      float ang = atan(c.y, abs(c.x) + 1e-3);
      alb *= 1.0 + 0.20 * sin(ang * 24.0 + vnoise(vec3(c * 0.9, 3.0)) * 5.0) * exp(-length(c) / 2.4);
    }
    // Greek-key frieze along the foot and a gilt piping up the leech
    float fy = (w.y - 0.34) / 0.52;
    if (fy > 0.0 && fy < 1.0 && b > 0.04 && b < 0.95) gilt = greekKey(vec2(fract(w.x / 0.55), fy));
    gilt = max(gilt, smoothstep(0.035, 0.015, abs(w.y - 0.22)) + smoothstep(0.035, 0.015, abs(w.y - 0.98)));
    gilt = max(gilt, smoothstep(0.008, 0.002, abs(b - 0.948)) * step(0.01, a));
    // reef points
    for (int i = 0; i < 2; i++) {
      float row = i == 0 ? 1.75 : 7.1;
      vec2 q = vec2((fract(w.x / 0.48) - 0.5) * 0.48, w.y - row);
      alb = mix(alb, vec3(0.55, 0.36, 0.16), smoothstep(0.055, 0.035, length(q * vec2(1.0, 0.55 + step(q.y, 0.0) * -0.25))) * step(b, 0.9));
    }
    // a golden sun stitched into the canvas
    vec2 m = vec2((b - 0.44) * uChord * (1.0 - a * 0.8), (a - 0.38) * uHeight);
    float r = length(m), ang = atan(m.y, m.x);
    float disc = smoothstep(0.50, 0.47, r) - smoothstep(0.37, 0.34, r) + smoothstep(0.24, 0.21, r);
    float rays = smoothstep(0.55, 0.60, r) * smoothstep(1.14, 0.62, r - 0.30 * step(0.0, cos(ang * 8.0)) + 0.1) * smoothstep(0.50, 0.86, cos(ang * 16.0));
    float halo = smoothstep(0.045, 0.02, abs(r - 1.30)) + smoothstep(0.075, 0.045, length(vec2((fract(ang * 24.0 / 6.2832) - 0.5) * 0.37, r - 1.45)));
    gilt = max(gilt, clamp(disc + rays + halo, 0.0, 1.0));
  }
  gilt = max(gilt, uGold);
  alb = mix(alb, vec3(0.95, 0.55, 0.09), clamp(gilt, 0.0, 1.0));
  float sh = sunShadow(vWorld, n);
  float front = max(dot(n, uSunDir), 0.0);
  float back = max(dot(-n, uSunDir), 0.0);
  vec3 col = alb * (uSunColor * front * sh + hemi(n) * 0.85 + uFillColor * max(dot(n, uFillDir), 0.0) * 1.5);
  float glow = pow(max(dot(-v, uSunDir), 0.0), 3.0);
  col += alb * vec3(1.45, 0.80, 0.55) * uSunColor * (back * 0.85 + 0.14) * (0.62 + glow * 0.8) * mix(1.0, sh, 0.65);
  vec3 h = normalize(v + uSunDir);
  col += uSunColor * vec3(1.0, 0.7, 0.3) * gilt * pow(max(dot(n, h), 0.0), 30.0) * 0.8;
  col += uSunColor * vec3(1.0, 0.25, 0.12) * pow(1.0 - max(dot(n, v), 0.0), 4.0) * 0.12;
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;

function sailMat(phase, emblem, height, chord, { flutter = 1, gold = 0 } = {}) {
  const uniforms = { uPhase: val(phase), uFlutter: val(flutter), uEmblem: val(emblem), uHeight: val(height), uChord: val(chord), uGold: val(gold) };
  const m = makeMat({ vs: SAIL_VS, fs: SAIL_FS, side: THREE.DoubleSide, uniforms });
  m.userData.shadow = makeDepthMat(SAIL_VS, { uPhase: uniforms.uPhase, uFlutter: uniforms.uFlutter });
  return m;
}

function buildBoat(scene) {
  const boat = new THREE.Group();
  const solidShadow = makeDepthMat(VS_STD), goldShadow = makeDepthMat(ROCK_VS);
  let parent = boat;
  const add = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], under = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
    m.userData.shadowMat = mat.userData.shadow || solidShadow;
    m.userData.boat = true;
    if (under) m.layers.enable(LAYER_UNDER);
    parent.add(m);
    return m;
  };
  const stick = (a, b, r0, r1, mat, radial = 10) => {
    const A = V3(...a), B = V3(...b), d = B.clone().sub(A), len = d.length();
    const m = add(new THREE.CylinderGeometry(r1, r0, len, radial), mat, [(A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2]);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    return m;
  };
  const curve = (pts, rad, mat, seg = 60) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), seg, rad, 8), mat);

  const wood = solidMat([0.19, 0.072, 0.024], { grain: 0.9, spec: 0.35 });
  const pale = solidMat([0.42, 0.26, 0.115], { grain: 0.7, spec: 0.1 });
  const rope = solidMat([0.30, 0.22, 0.12], { grain: 0.4, spec: 0.0 });
  const gold = makeGoldMat();
  gold.userData.shadow = goldShadow;
  const gild = (geo, pos, rot, scl) => add(withAo(geo), gold, pos, rot, scl);
  const gcurve = (pts, rad, seg = 40) => gild(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), seg, rad, 8));

  // hull
  const zAt = s => lerp(3.9, -4.5, s);
  const beam = s => s < 0.42 ? lerp(1.02, 1.55, smooth(-0.1, 0.42, s)) : 1.55 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.42) / 0.58, 2)), 0.8);
  const sheer = s => 0.74 + 0.62 * Math.pow(s, 3) + 0.36 * Math.pow(1 - s, 2.5);
  const keel = s => -0.66 + 0.78 * Math.pow(smooth(0.62, 1.0, s), 2) + 0.28 * smooth(0.25, 0.0, s);
  const section = (s, ph, p) => {
    const c = Math.cos(ph), sn = Math.sin(ph);
    p.set(beam(s) * Math.sign(c) * Math.pow(Math.abs(c), 0.62), sheer(s) - (sheer(s) - keel(s)) * Math.pow(Math.abs(sn), 1.15), zAt(s));
    return p;
  };
  const hullMat = makeMat({ fs: HULL_FS, side: THREE.DoubleSide });
  add(gridGeometry(110, 56, (u, v, p) => { section(u, v * Math.PI, p); }, { flip: true }), hullMat, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
  // transom (planked horizontally)
  const transom = gridGeometry(44, 1, (u, v, p) => {
    section(0, u * Math.PI, p);
    if (v > 0.5) p.set(0, sheer(0) - 0.02, zAt(0));
  }, { flip: true });
  {
    const tp = transom.attributes.position, tuv = transom.attributes.uv;
    for (let i = 0; i < tp.count; i++) tuv.setXY(i, tp.getX(i) * 0.12, 0.5 + 0.36 * clamp((tp.getY(i) - keel(0)) / (sheer(0) - keel(0)), 0, 1));
  }
  add(transom, hullMat, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);

  // gunwales, wales and keel line
  for (const sx of [-1, 1]) {
    const rail = [], strake = [], cap = [], p = V3();
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      section(s, sx > 0 ? 0 : Math.PI, p);
      rail.push([sx * beam(s), sheer(s) + 0.02, zAt(s)]);
      cap.push([sx * (beam(s) + 0.012), sheer(s) + 0.105, zAt(s)]);
      strake.push([sx * beam(s) * 0.985, sheer(s) - 0.27, zAt(s)]);
    }
    curve(rail, 0.085, wood, 120);
    curve(strake, 0.04, wood, 120);
    gcurve(cap, 0.022, 120);
    for (const s of [0.04, 0.13, 0.22]) { // stern rail
      stick([sx * beam(s), sheer(s), zAt(s)], [sx * beam(s) * 1.02, sheer(s) + 0.36, zAt(s)], 0.035, 0.028, wood, 8);
      gild(new THREE.SphereGeometry(0.058, 12, 8), [sx * beam(s) * 1.02, sheer(s) + 0.39, zAt(s)]);
    }
    curve([0.04, 0.13, 0.22].map(s => [sx * beam(s) * 1.02, sheer(s) + 0.34, zAt(s)]), 0.026, wood, 24);
  }
  curve([[-beam(0), sheer(0) + 0.02, zAt(0)], [0, sheer(0) + 0.03, zAt(0) + 0.02], [beam(0), sheer(0) + 0.02, zAt(0)]], 0.085, wood, 16);
  gcurve([[-beam(0), sheer(0) + 0.1, zAt(0) + 0.03], [0, sheer(0) + 0.11, zAt(0) + 0.05], [beam(0), sheer(0) + 0.1, zAt(0) + 0.03]], 0.024, 16);

  // gilded sunburst and scrolls on the stern
  const tz = zAt(0) + 0.045, cy = 0.56;
  gild(new THREE.SphereGeometry(0.17, 28, 18), [0, cy, tz], [0, 0, 0], [1, 1, 0.32]);
  gild(new THREE.TorusGeometry(0.255, 0.028, 8, 40), [0, cy, tz]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, h = i % 2 ? 0.12 : 0.2;
    gild(new THREE.ConeGeometry(0.032, h, 6), [Math.cos(a) * (0.28 + h / 2), cy + Math.sin(a) * (0.28 + h / 2), tz], [0, 0, a - Math.PI / 2]);
  }
  for (const sx of [-1, 1]) {
    gcurve([[sx * 0.5, cy - 0.1, tz], [sx * 0.7, cy + 0.12, tz], [sx * 0.86, cy + 0.2, tz - 0.01], [sx * 0.94, cy + 0.04, tz - 0.01], [sx * 0.84, cy - 0.05, tz], [sx * 0.76, cy + 0.04, tz]], 0.028);
    gcurve([[sx * 0.5, cy - 0.1, tz], [sx * 0.38, cy - 0.28, tz], [sx * 0.2, cy - 0.34, tz], [0, cy - 0.31, tz]], 0.024);
  }

  // floor boards (kept inside the hull so no water shows in the boat)
  add(gridGeometry(1, 40, (u, v, p) => {
    const s = lerp(0.0, 0.9, v);
    p.set((u * 2 - 1) * beam(s) * 0.9, 0.17, zAt(s));
  }, { flip: false }), pale);
  for (let i = -4; i <= 4; i++) add(new THREE.BoxGeometry(0.014, 0.01, 6.2), wood, [i * 0.22, 0.182, 0.1]);
  for (const s of [0.2, 0.52]) add(new THREE.BoxGeometry(beam(s) * 1.96, 0.09, 0.42), pale, [0, 0.62, zAt(s)]);

  // swan-necked stem and stern posts with curled gilt finials
  curve([[0, 0.1, -4.3], [0, 0.95, -4.55], [0, 1.85, -4.8], [0, 2.4, -4.66], [0, 2.38, -4.34]], 0.095, wood);
  gild(new THREE.TorusGeometry(0.22, 0.062, 10, 28, Math.PI * 1.75), [0, 2.2, -4.46], [0, Math.PI / 2, 0]);
  gild(new THREE.SphereGeometry(0.085, 14, 10), [0, 2.2, -4.46]);
  curve([[0, 0.95, 3.93], [0, 1.45, 4.25], [0, 1.95, 4.36], [0, 2.28, 4.18], [0, 2.24, 3.94]], 0.07, wood);
  gild(new THREE.TorusGeometry(0.15, 0.045, 10, 28, Math.PI * 1.75), [0, 2.1, 4.05], [0, -Math.PI / 2, 0]);
  gild(new THREE.SphereGeometry(0.06, 14, 10), [0, 2.1, 4.05]);

  // spars
  const mastZ = -0.75, mastTop = 10.7;
  stick([0, 0.1, mastZ], [0, mastTop, mastZ], 0.13, 0.065, wood);
  gild(new THREE.SphereGeometry(0.12, 12, 8), [0, mastTop + 0.06, mastZ]);
  for (const y of [1.45, 4.2, 7.4, 9.9]) gild(new THREE.TorusGeometry(0.13 - y * 0.005, 0.022, 8, 24), [0, y, mastZ], [Math.PI / 2, 0, 0]);
  const boomAng = 0.92;
  const boomDir = a => V3(-Math.sin(a), 0, Math.cos(a));
  const bd = boomDir(boomAng);
  stick([0, 1.72, mastZ], [bd.x * 4.45, 1.74, mastZ + bd.z * 4.45], 0.075, 0.055, wood);
  gild(new THREE.SphereGeometry(0.085, 12, 8), [bd.x * 4.5, 1.74, mastZ + bd.z * 4.5]);

  // mainsail
  const H = 8.55, chord = a => 4.25 * Math.pow(1 - a, 0.92) + 0.1 + 0.62 * Math.sin(Math.PI * a) * (1 - a * 0.35);
  add(gridGeometry(80, 120, (u, v, p) => {
    const b = u, a = v;
    const d = boomDir(boomAng + a * 0.2);
    const nrm = V3(-d.z, 0, d.x);
    if (nrm.z > 0) nrm.negate();
    const c = chord(a);
    let camber = Math.pow(Math.sin(Math.PI * b), 0.75) * (0.15 + 0.11 * Math.sin(Math.PI * Math.min(1, a * 0.9 + 0.08))) * c;
    camber += Math.sin(a * H * 3.1) * 0.018 * Math.sin(Math.PI * b);   // slight puckering between seams
    p.set(0, 1.86 + a * H - 0.25 * Math.sin(Math.PI * b) * (1 - a) * 0.3, mastZ)
      .addScaledVector(d, c * b + 0.06)
      .addScaledVector(nrm, camber);
  }), sailMat(0, 1, H, 4.6));
  // jib
  const tack = V3(0, 1.75, -4.45), head = V3(0, 9.3, mastZ - 0.14), clew = V3(-1.75, 2.0, -1.35);
  add(gridGeometry(30, 50, (u, v, p) => {
    const lu = tack.clone().lerp(head, v), le = clew.clone().lerp(head, v);
    p.copy(lu).lerp(le, u);
    const belly = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.1)) * (1 - v) * 0.85;
    p.x -= belly; p.z -= belly * 0.45;
  }), sailMat(2.4, 0, 7.5, 3));

  // rigging
  const top = [0, mastTop - 0.15, mastZ];
  stick(top, [0, 2.35, -4.65], 0.016, 0.016, rope, 5);
  stick(top, [0, 2.25, 4.2], 0.016, 0.016, rope, 5);
  for (const sx of [-1, 1]) for (const dz of [0.35, 0.9]) stick([0, 8.9, mastZ], [sx * 1.47, 0.82, mastZ + dz], 0.014, 0.014, rope, 5);
  stick([bd.x * 4.3, 1.74, mastZ + bd.z * 4.3], [-0.7, 0.9, 3.4], 0.013, 0.013, rope, 5);

  // pennant and a long gilt streamer, both blown forward by the following wind
  add(gridGeometry(36, 4, (u, v, p) => {
    p.set(-u * 0.9, mastTop + 0.08 - v * 0.46 * (1 - u * 0.9) - u * 0.12, mastZ - u * 2.2);
  }), sailMat(1.1, 0, 0.4, 1.9, { flutter: 2.2 }));
  add(gridGeometry(60, 2, (u, v, p) => {
    p.set(-u * 1.5, mastTop - 0.55 - v * 0.14 * (1 - u * 0.75) - u * 0.55, mastZ - u * 3.6);
  }), sailMat(3.7, 0, 0.2, 4, { flutter: 2.8, gold: 0.85 }));

  // helm: tiller and rudder
  stick([0, 1.05, 3.85], [0.18, 1.12, 2.55], 0.045, 0.035, wood);
  gild(new THREE.SphereGeometry(0.055, 10, 8), [0.18, 1.12, 2.55]);
  stick([0, 1.2, 3.97], [0, -0.55, 4.12], 0.06, 0.05, wood);
  add(new THREE.BoxGeometry(0.07, 1.05, 0.55), wood, [0, -0.2, 4.28], [0, 0, 0], [1, 1, 1], true);

  // the lone voyager
  const cloak = solidMat([0.55, 0.41, 0.21], { grain: 0.55, spec: 0.03 });
  const cape = solidMat([0.030, 0.085, 0.20], { grain: 0.45, spec: 0.04 });
  const skin = solidMat([0.40, 0.21, 0.12], { grain: 0.1, spec: 0.05 });
  const leather = solidMat([0.09, 0.040, 0.018], { grain: 0.7, spec: 0.12 });
  const profR = makeTrack([[0, 0.40], [0.22, 0.30], [0.55, 0.235], [0.78, 0.30], [0.9, 0.24], [1, 0.09]], true);
  add(gridGeometry(64, 36, (u, v, p) => {
    const a = u * TAU;
    const fold = 1 + (0.15 * Math.sin(a * 9 + v * 3) + 0.07 * Math.sin(a * 17)) * (1 - v) * (1 - v);
    const r = profR(v) * fold;
    const wide = 1 + 0.45 * Math.exp(-Math.pow((v - 0.8) / 0.12, 2));
    p.set(Math.sin(a) * r * wide, 0.62 + v * 1.13, Math.cos(a) * r * 0.78 - v * 0.14 + 0.07 * Math.sin(v * Math.PI));
  }), cloak, [0.42, 0, 2.72]);
  // short travelling cape over the shoulders
  add(gridGeometry(48, 30, (u, v, p) => {
    const a = (u - 0.5) * 3.1;
    const w = 1 - v;                       // 0 at the shoulders
    const r = lerp(0.30, 0.52, Math.pow(w, 1.2)) * (1 + 0.14 * Math.sin(a * 8 + w * 4) * w);
    p.set(Math.sin(a) * r * 1.08, 1.60 - w * 0.78 + 0.05 * Math.cos(a), Math.cos(a) * r * 0.8 - 0.11 + w * 0.12);
  }), cape, [0.42, 0, 2.72]);
  gild(new THREE.TorusGeometry(0.255, 0.024, 8, 36), [0.42, 1.12, 2.66], [Math.PI / 2, 0, 0], [1.05, 0.85, 1]);
  for (const sx of [-1, 1]) { // legs braced forward, soft boots
    stick([0.42 + sx * 0.13, 0.80, 2.62], [0.42 + sx * 0.19, 0.92, 2.12], 0.12, 0.09, cloak);
    stick([0.42 + sx * 0.19, 0.92, 2.12], [0.42 + sx * 0.2, 0.30, 1.96], 0.085, 0.065, leather);
    add(new THREE.BoxGeometry(0.15, 0.11, 0.28), leather, [0.42 + sx * 0.2, 0.25, 1.88]);
  }
  stick([0.17, 1.50, 2.58], [0.04, 1.27, 2.76], 0.085, 0.068, cloak);
  stick([0.04, 1.27, 2.76], [0.17, 1.13, 2.57], 0.068, 0.048, cloak);
  add(new THREE.SphereGeometry(0.055, 10, 8), skin, [0.17, 1.13, 2.56]);
  stick([0.68, 1.50, 2.55], [0.71, 1.18, 2.35], 0.085, 0.063, cloak);
  stick([0.71, 1.18, 2.35], [0.55, 1.02, 2.15], 0.063, 0.048, cloak);
  // head and hood turn to watch the giants and the city
  const neck = new THREE.Group();
  neck.position.set(0.42, 1.74, 2.57);
  boat.add(neck);
  parent = neck;
  add(new THREE.SphereGeometry(0.148, 22, 16), skin, [0, 0.14, -0.04]);
  add(new THREE.SphereGeometry(0.05, 10, 8), skin, [0, 0.12, -0.18], [0, 0, 0], [0.7, 1, 1]);
  add(new THREE.SphereGeometry(0.192, 28, 18, 0, TAU, 0, Math.PI * 0.66), cape, [0, 0.15, 0.0], [0.62, 0, 0]);
  add(new THREE.ConeGeometry(0.125, 0.40, 16), cape, [0, 0.12, 0.19], [1.95, 0, 0]);
  add(new THREE.TorusGeometry(0.145, 0.07, 10, 28), cape, [0, 0.0, -0.01], [Math.PI / 2 - 0.2, 0, 0], [1.15, 1, 1]);
  parent = boat;
  add(gridGeometry(40, 4, (u, v, p) => {
    p.set(0.34 - u * 0.95, 1.76 - v * 0.15 * (1 - u * 0.6) + u * 0.12, 2.48 - u * 1.45);
  }), sailMat(4.2, 0, 0.3, 1.4, { flutter: 1.9 }));

  // stern lantern and cargo
  stick([-0.72, 0.9, 3.7], [-0.74, 1.72, 3.82], 0.025, 0.025, wood, 6);
  add(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 6), solidMat([0.9, 0.5, 0.15], { emit: [4.2, 2.0, 0.55] }), [-0.74, 1.86, 3.83]);
  gild(new THREE.ConeGeometry(0.17, 0.15, 6), [-0.74, 2.06, 3.83]);
  gild(new THREE.CylinderGeometry(0.12, 0.1, 0.045, 6), [-0.74, 1.72, 3.83]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    gild(new THREE.CylinderGeometry(0.01, 0.01, 0.25, 5), [-0.74 + Math.cos(a) * 0.098, 1.86, 3.83 + Math.sin(a) * 0.098]);
  }
  const jar = new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.28, 0.2], [0.27, 0.42], [0.12, 0.58], [0.1, 0.68], [0.15, 0.72], [0, 0.72]].map(a => new THREE.Vector2(...a)), 24);
  const clay = solidMat([0.42, 0.13, 0.045], { grain: 0.5, spec: 0.15 });
  add(jar, clay, [-0.62, 0.18, 1.1]);
  add(jar, clay, [-0.82, 0.18, 1.62], [0, 0, 0.12], [0.8, 0.8, 0.8]);
  add(new THREE.BoxGeometry(0.55, 0.45, 0.65), wood, [0.65, 0.4, 0.6], [0, 0.3, 0]);
  // a basket of oranges
  add(new THREE.CylinderGeometry(0.34, 0.25, 0.3, 20, 1, true), rope, [-0.62, 0.34, -0.2]);
  add(new THREE.TorusGeometry(0.34, 0.035, 8, 28), rope, [-0.62, 0.49, -0.2], [Math.PI / 2, 0, 0]);
  const orange = solidMat([0.92, 0.33, 0.015], { grain: 0.25, spec: 0.25 });
  const rr = rng(6);
  for (let i = 0; i < 17; i++) {
    const a = rr() * TAU, q = Math.sqrt(rr()) * 0.24;
    add(new THREE.SphereGeometry(0.088, 12, 9), orange, [-0.62 + Math.cos(a) * q, 0.47 + (0.24 - q) * 0.55 * rr(), -0.2 + Math.sin(a) * q]);
  }
  for (const sx of [-1, 1]) { // oars laid along the thwarts
    stick([sx * 0.88, 0.72, -2.1], [sx * 0.97, 0.74, 2.2], 0.032, 0.032, pale, 8);
    add(new THREE.BoxGeometry(0.06, 0.2, 0.85), pale, [sx * 0.86, 0.72, -2.5], [0, sx * 0.02, 0]);
  }
  for (const [r0, y] of [[0.26, 0.23], [0.19, 0.31], [0.12, 0.38]]) add(new THREE.TorusGeometry(r0, 0.052, 8, 28), rope, [0.55, y, -1.9], [Math.PI / 2, 0, 0]);

  scene.add(boat);

  const yaw = makeTrack([[0, 0], [5, 0.35], [9, 0], [18, 0.05], [24, 0.55], [31, 0.62], [34.5, -0.55], [39, -0.45], [43, 0], [50, 0.05], [56, 0.7], [62, 0.2], [66, -0.55], [72, -0.5]]);
  const pitch = makeTrack([[0, 0], [14, 0.05], [20, 0.34], [31, 0.5], [36, 0.5], [42, 0.2], [50, 0], [56, 0.18], [72, 0.12]]);
  return {
    group: boat,
    update: t => neck.rotation.set(pitch(t) + 0.02 * Math.sin(t * 0.9), yaw(t) + 0.04 * Math.sin(t * 0.55), 0, 'YXZ'),
  };
}
