// ---------- white gulls: long slender wings, soaring, flapping, wheeling ----------
function gullGeometry() {
  const pos = [], idx = [], wing = [];
  const addGrid = (nu, nv, fn) => {
    const base = pos.length / 3, p = V3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const w = fn(i / nu, j / nv, p);
      pos.push(p.x, p.y, p.z); wing.push(w);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  };
  // plump teardrop body, nose toward -z
  addGrid(12, 18, (u, v, p) => {
    const a = u * TAU, z = lerp(-0.62, 0.58, v);
    const head = Math.exp(-Math.pow((v - 0.13) / 0.085, 2)) * 0.028;
    const r = 0.118 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, v * 0.88 + 0.045))), 0.9) * (v < 0.2 ? 0.72 : 1) + head;
    p.set(Math.cos(a) * r * 0.9, Math.sin(a) * r * 1.02 + (v < 0.24 ? 0.05 * (1 - v / 0.24) : 0), z);
    return 0;
  });
  for (const s of [-1, 1]) {
    addGrid(18, 4, (u, v, p) => {
      const x = 0.07 + u * 1.86;
      const chord = 0.325 * (1 - 0.38 * u) * (1 - Math.pow(u, 4) * 0.97) + 0.012;
      const lead = -0.14 - 0.17 * Math.sin(Math.PI * Math.min(1, u / 0.82)) + 0.50 * u * u;
      p.set(s * x, 0.045 * Math.sin(v * Math.PI) * (1 - u), lead + v * chord);
      return x;
    });
  }
  // fanned tail
  addGrid(6, 4, (u, v, p) => { p.set((u - 0.5) * (0.10 + v * 0.40), 0.012, 0.44 + v * 0.36 - Math.abs(u - 0.5) * v * 0.16); return 0; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const GULL_VS = /* glsl */`
in float aWing; in vec3 aFlap; uniform float uTime;
out vec3 vWorld; out vec3 vNormal; out float vWing; out vec3 vLocal;
void main() {
  vec3 p = position;
  float ph = aFlap.x, rate = aFlap.y;
  // bursts of beating between long glides
  float g = max(smoothstep(-0.25, 0.55, sin(uTime * 0.62 + ph * 2.7)), aFlap.z);
  float beat = uTime * rate + ph;
  float ang = sin(beat) * 0.62 * g + 0.17 + 0.03 * sin(uTime * 1.9 + ph);
  float ang2 = sin(beat - 1.1) * 0.55 * g - 0.27;
  float x = abs(p.x), s = sign(p.x);
  vec3 n = normal;
  if (aWing > 0.0) {
    float inner = min(x, 0.78), outer = max(x - 0.78, 0.0);
    float tip = ang + ang2;
    p.x = s * (inner * cos(ang) + outer * cos(tip));
    p.y += inner * sin(ang) + outer * sin(tip) + sin(beat) * 0.03 * g;
    float a = x < 0.78 ? ang : tip;
    n = vec3(n.x - s * sin(a) * n.y, n.y * cos(a), n.z);
  } else {
    p.y -= sin(beat) * 0.035 * g;
  }
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(p, 1.0);
  vWorld = w.xyz; vWing = aWing; vLocal = position;
  vNormal = normalize(mat3(m) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GULL_FS = /* glsl */`
in vec3 vWorld; in vec3 vNormal; in float vWing; in vec3 vLocal;
void main() {
  clipWater(vWorld);
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCamPos - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  float under = smoothstep(0.1, -0.15, v.y);            // seen from below: pure white
  vec3 mantle = mix(vec3(0.34, 0.40, 0.52), vec3(0.88, 0.88, 0.89), under);
  vec3 alb = vec3(0.95, 0.945, 0.93);
  alb = mix(alb, mantle, smoothstep(0.16, 0.4, vWing));
  alb = mix(alb, vec3(0.015, 0.017, 0.028), smoothstep(1.40, 1.55, vWing));
  alb *= 1.0 - 0.35 * smoothstep(0.012, 0.0, abs(fract(vWing * 6.0) - 0.5) - 0.44) * step(0.5, vWing) * step(0.06, vLocal.z);
  alb = mix(alb, vec3(0.97), smoothstep(0.014, 0.0, abs(vWing - 1.80) - 0.025));
  if (vLocal.z < -0.575 && vWing == 0.0) alb = vec3(0.95, 0.55, 0.06);
  float back = max(dot(-n, uSunDir), 0.0);
  float thru = pow(max(dot(-v, uSunDir), 0.0), 3.0) * smoothstep(0.1, 0.9, vWing);
  vec3 col = alb * (uSunColor * (max(dot(n, uSunDir), 0.0) * 0.50 + back * 0.16 + 0.04) + hemi(n) * (0.72 + 0.35 * under) + uFillColor * 0.45);
  col += uSunColor * vec3(1.0, 0.78, 0.5) * thru * 0.55 * (1.0 - smoothstep(1.3, 1.55, vWing));
  col += uSunColor * pow(1.0 - max(dot(n, v), 0.0), 3.0) * max(dot(-v, uSunDir), 0.0) * 0.5;
  fragColor = vec4(atmosphere(col, vWorld), 1.0);
}`;

function buildBirds(scene, statues) {
  const r = rng(1234);
  const birds = [];
  const mk = (kind, o) => birds.push({ kind, ph: r() * TAU, rate: 6.6 + r() * 2.8, s: 1, flap: 0, ...o });
  // specks circling the colossal heads: scale
  for (const st of [statues.female, statues.male]) {
    for (let i = 0; i < 26; i++) {
      mk('orbit', { c: st.headWorld.clone().add(V3((r() - 0.5) * 70, (r() - 0.5) * 100, (r() - 0.5) * 70)),
        rad: 22 + r() * 75, w: (r() < 0.5 ? -1 : 1) * (0.09 + r() * 0.14), s: 1.7 + r() * 0.8 });
    }
  }
  // a skein crossing the canyon ahead
  for (let i = 0; i < 17; i++) {
    mk('cross', { off: V3((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4.2 + r() * 3, r() * 6, Math.ceil(i / 2) * 3.4 + r() * 4), s: 1.5 + r() * 0.4 });
  }
  // startled from the gate cliffs as the bay opens
  for (let i = 0; i < 90; i++) {
    const side = r() < 0.5 ? -1 : 1;
    mk('burst', {
      p0: V3(side * (75 + r() * 55), 14 + r() * 62, -712 - r() * 90),
      v: V3(-side * (3 + r() * 15) + (r() - 0.5) * 8, 2 + r() * 8, -4 - r() * 24),
      t0: 45.5 + r() * 6 + (i % 3) * 0.7, s: 1.15 + r() * 0.85,
    });
  }
  // great kettles wheeling over the palaces
  const kettles = [
    { c: V3(-300, 235, -1360), n: 85, rad: [45, 230], h: 170, w: 0.13, s: [2.4, 3.4] },
    { c: V3(60, 285, -2240), n: 60, rad: [50, 260], h: 190, w: -0.10, s: [3.8, 5.0] },
    { c: V3(470, 190, -1150), n: 36, rad: [35, 140], h: 100, w: 0.16, s: [2.0, 2.8] },
    { c: V3(120, 75, -1230), n: 24, rad: [30, 170], h: 70, w: -0.17, s: [1.8, 2.6] },
  ];
  for (const k of kettles) for (let i = 0; i < k.n; i++) {
    const q = r();
    mk('orbit', { c: k.c.clone().add(V3((r() - 0.5) * 40, (q - 0.5) * k.h, (r() - 0.5) * 40)),
      rad: lerp(k.rad[0], k.rad[1], Math.pow(r(), 0.8)) * (0.55 + q * 0.75), w: k.w * (0.7 + r() * 0.7), s: lerp(k.s[0], k.s[1], r()) });
  }
  // a long ribbon of birds streaming across the face of the bay toward the sun
  for (let i = 0; i < 70; i++) {
    const u = i / 70;
    mk('ribbon', { lag: u * 8.5 + r() * 0.6, off: V3((r() - 0.5) * 34, (r() - 0.5) * 20, (r() - 0.5) * 30), s: 2.0 + r() * 1.0, rate: 8 + r() * 2 });
  }
  // close passes in front of the lens, relative to the camera: [start, duration, from, via, to].
  // They stay above the horizon line of the frame so they never cover the boat.
  const heroes = [
    { t0: 6.2, dur: 6.5, a: V3(9, 3.2, 6), b: V3(4.6, 1.8, -13), c: V3(-17, 9, -58), s: 1.15 },
    { t0: 37.0, dur: 6.0, a: V3(-14, 8, 3), b: V3(-5.5, 2.6, -16), c: V3(12, 5, -66), s: 1.2 },
    { t0: 49.0, dur: 5.8, a: V3(-14, 0.5, 4), b: V3(-6.0, 3.2, -14), c: V3(18, 14, -60), s: 1.15 },
    { t0: 50.1, dur: 6.2, a: V3(14, 3, 4), b: V3(8.0, 4.4, -16), c: V3(-6, 15, -80), s: 1.2 },
    { t0: 51.0, dur: 6.0, a: V3(-20, 8, -6), b: V3(-10, 6.5, -24), c: V3(6, 12, -70), s: 1.05 },
    { t0: 54.5, dur: 8.0, a: V3(24, 6, -26), b: V3(9, 6.5, -30), c: V3(-34, 13, -52), s: 1.35 },
    { t0: 57.2, dur: 7.5, a: V3(-26, 12, -20), b: V3(-11, 8, -33), c: V3(12, 9, -62), s: 1.15 },
    { t0: 58.8, dur: 10.0, a: V3(-30, 0.5, -30), b: V3(-14, 6, -34), c: V3(20, 14, -66), s: 1.4 },
    { t0: 61.4, dur: 9.5, a: V3(30, 10, -30), b: V3(14, 9, -38), c: V3(-12, 16, -66), s: 1.25 },
    { t0: 64.0, dur: 8.0, a: V3(-28, 10, -18), b: V3(-12, 5.0, -28), c: V3(10, 9, -58), s: 1.5 },
    { t0: 65.6, dur: 7.0, a: V3(30, 7, -24), b: V3(15, 6, -32), c: V3(0, 12, -58), s: 1.2 },
  ];
  heroes.forEach(h => {
    mk('hero', { h, s: h.s, rate: 7.2 });
    // each leader has a companion trailing behind
    mk('hero', { h: { ...h, t0: h.t0 + 0.9, a: h.a.clone().add(V3(-2, 3.5, -8)), b: h.b.clone().add(V3(-3, 2.8, -10)), c: h.c.clone().add(V3(4, 4, -14)) }, s: h.s * 0.85, rate: 8.1 });
  });

  const geo = gullGeometry();
  const flap = new Float32Array(birds.length * 3);
  birds.forEach((b, i) => { flap.set([b.ph, b.rate, b.kind === 'burst' || b.kind === 'ribbon' ? 0.55 : b.flap], i * 3); });
  geo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(flap, 3));
  const mesh = new THREE.InstancedMesh(geo, makeMat({ vs: GULL_VS, fs: GULL_FS, side: THREE.DoubleSide }), birds.length);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const ribbon = new THREE.CatmullRomCurve3([V3(-560, 130, -1180), V3(-300, 72, -1120), V3(-60, 118, -1320), V3(180, 82, -1420), V3(360, 150, -1700), V3(700, 190, -2000), V3(1100, 250, -2300)]);
  const d = new THREE.Object3D(), p = V3(), nx = V3(), q = V3();
  const posAt = (b, t, cam, out) => {
    if (b.kind === 'orbit') {
      const a = b.ph + t * b.w;
      out.set(b.c.x + Math.cos(a) * b.rad, b.c.y + Math.sin(t * 0.3 + b.ph) * 10, b.c.z + Math.sin(a) * b.rad * 0.85);
    } else if (b.kind === 'cross') {
      const u = t - 12;
      out.set(-190 + u * 15.5, 62 + Math.sin(t * 0.4) * 7 + u * 0.9, -235 - u * 8.5).add(b.off);
    } else if (b.kind === 'burst') {
      const u = Math.max(0, t - b.t0);
      out.copy(b.p0).addScaledVector(b.v, u);
      out.y += u * u * 0.18 + Math.sin(t * 1.3 + b.ph) * 1.2;
      out.x += Math.sin(u * 0.5 + b.ph) * 6;
    } else if (b.kind === 'ribbon') {
      const u = clamp((t - 47 - b.lag) / 27, 0, 1);
      ribbon.getPoint(u, out).add(b.off);
      out.y += Math.sin(u * 22 + b.ph * 0.3) * 9;
    } else {
      const h = b.h, k = clamp((t - h.t0) / h.dur, 0, 1), m = 1 - k;
      const lx = m * m * h.a.x + 2 * m * k * h.b.x + k * k * h.c.x;
      const ly = m * m * h.a.y + 2 * m * k * h.b.y + k * k * h.c.y;
      const lz = m * m * h.a.z + 2 * m * k * h.b.z + k * k * h.c.z;
      out.copy(cam.position)
        .addScaledVector(q.setFromMatrixColumn(cam.matrixWorld, 0), lx)
        .addScaledVector(q.setFromMatrixColumn(cam.matrixWorld, 1), ly)
        .addScaledVector(q.setFromMatrixColumn(cam.matrixWorld, 2), lz);
    }
    return out;
  };
  return (t, cam) => {
    birds.forEach((b, i) => {
      posAt(b, t, cam, p);
      posAt(b, t + 0.12, cam, nx);
      let visible = true;
      if (b.kind === 'burst') visible = t >= b.t0;
      if (b.kind === 'ribbon') visible = t > 47 + b.lag && t < 74 + b.lag;
      if (b.kind === 'hero') visible = t > b.h.t0 && t < b.h.t0 + b.h.dur;
      d.position.copy(p);
      d.lookAt(p.x * 2 - nx.x, p.y * 2 - nx.y, p.z * 2 - nx.z); // nose is -z
      const bank = b.kind === 'orbit' ? -Math.sign(b.w) * (0.5 + 0.18 * Math.sin(t * 0.7 + b.ph))
        : b.kind === 'hero' ? Math.sign(b.h.c.x - b.h.a.x) * (0.72 + 0.22 * Math.sin(t * 1.3 + b.ph)) : Math.sin(t * 0.8 + b.ph) * 0.35;
      d.rotateZ(bank);
      d.scale.setScalar(visible ? b.s : 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
