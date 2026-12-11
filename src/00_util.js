// ---------- maths, noise, animation tracks ----------
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, s) => Math.exp(-(x * x) / (s * s));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tick = () => new Promise(r => setTimeout(r, 0));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Perlin noise, -1..1
const PERM = (() => {
  const r = rng(1337), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  return Uint8Array.from({ length: 512 }, (_, i) => p[i & 255]);
})();
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y, z) {
  h &= 15;
  const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
function noise3(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  x -= X; y -= Y; z -= Z;
  const xi = X & 255, yi = Y & 255, zi = Z & 255;
  const u = fade(x), v = fade(y), w = fade(z);
  const A = PERM[xi] + yi, AA = PERM[A] + zi, AB = PERM[A + 1] + zi;
  const B = PERM[xi + 1] + yi, BA = PERM[B] + zi, BB = PERM[B + 1] + zi;
  return lerp(
    lerp(lerp(grad(PERM[AA], x, y, z), grad(PERM[BA], x - 1, y, z), u),
      lerp(grad(PERM[AB], x, y - 1, z), grad(PERM[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(PERM[AA + 1], x, y, z - 1), grad(PERM[BA + 1], x - 1, y, z - 1), u),
      lerp(grad(PERM[AB + 1], x, y - 1, z - 1), grad(PERM[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
function fbm(x, y = 0, z = 0, oct = 4) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; z = z * 2.03 + 3.1; a *= 0.5; }
  return s;
}
function ridged(x, y = 0, z = 0, oct = 4) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise3(x, y, z)); s += a * n * n; x = x * 2.1 + 7.1; y = y * 2.1 + 1.9; z = z * 2.1 + 4.3; a *= 0.5; }
  return s;
}

// Smooth Catmull-Rom track through [[t, value], ...]; mono=true prevents overshoot.
function makeTrack(keys, mono = false) {
  const n = keys.length;
  const m = keys.map((k, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = (k[1] - keys[i - 1][1]) / (k[0] - keys[i - 1][0]);
    const b = (keys[i + 1][1] - k[1]) / (keys[i + 1][0] - k[0]);
    if (mono) return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    return (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  });
  if (mono && n > 1) {
    m[0] = (keys[1][1] - keys[0][1]) / (keys[1][0] - keys[0][0]);
    m[n - 1] = (keys[n - 1][1] - keys[n - 2][1]) / (keys[n - 1][0] - keys[n - 2][0]);
  }
  return t => {
    if (t <= keys[0][0]) return keys[0][1] + (mono ? m[0] * (t - keys[0][0]) : 0);
    if (t >= keys[n - 1][0]) return keys[n - 1][1] + (mono ? m[n - 1] * (t - keys[n - 1][0]) : 0);
    let i = 0; while (t > keys[i + 1][0]) i++;
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1], h = t1 - t0, s = (t - t0) / h, s2 = s * s, s3 = s2 * s;
    return v0 * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + v1 * (-2 * s3 + 3 * s2) + m[i + 1] * h * (s3 - s2);
  };
}

// Build a BufferGeometry from a (nu+1) x (nv+1) parametric grid.
function gridGeometry(nu, nv, fn, { flip = false, extra = null } = {}) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const ex = extra ? new Float32Array((nu + 1) * (nv + 1)) : null;
  const p = V3();
  for (let j = 0, k = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++, k++) {
      const u = i / nu, v = j / nv;
      const e = fn(u, v, p);
      pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
      uv[k * 2] = u; uv[k * 2 + 1] = v;
      if (ex) ex[k] = e;
    }
  }
  const idx = new Uint32Array(nu * nv * 6);
  for (let j = 0, k = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (ex) g.setAttribute(extra, new THREE.BufferAttribute(ex, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

// Merge geometries (position, normal, uv, plus a per-part "aPart" id) after applying matrices.
function mergeParts(parts) {
  const pos = [], nor = [], uv = [], part = [], idx = [];
  let base = 0;
  for (const { geo, matrix, id = 0 } of parts) {
    const g = geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
      part.push(id);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  out.setIndex(idx);
  return out;
}

const mat4TRS = (pos, rot = [0, 0, 0], scl = [1, 1, 1]) => new THREE.Matrix4().compose(
  V3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V3(...scl));
