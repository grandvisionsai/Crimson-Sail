// frame-by-frame quality gate: dead water, black frames, flicker and one-frame pops
import { execFileSync } from 'node:child_process';
const file = process.argv[2];
const W = 192, H = 80, F = W * H * 3;
const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-vf', `crop=iw:ih*0.74:0:ih*0.13,scale=${W}:${H}:flags=area,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 29 });
const n = b.length / F, dead = [], luma = [], diff = [0];
for (let f = 0; f < n; f++) {
  let k = 0, y = 0, d = 0;
  for (let i = 0; i < F; i += 3) {
    const o = f * F + i;
    y += 0.2126 * b[o] + 0.7152 * b[o + 1] + 0.0722 * b[o + 2];
    if (i >= F / 2 && b[o] < 10 && b[o + 1] < 26 && b[o + 2] > 18 && b[o + 2] < 48) k++;
    if (f) d += Math.abs(b[o] - b[o - F]) + Math.abs(b[o + 1] - b[o + 1 - F]) + Math.abs(b[o + 2] - b[o + 2 - F]);
  }
  dead.push(k / (W * H / 2)); luma.push(y / (W * H));
  if (f) diff.push(d / F);
}
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const pops = [];
for (let f = 2; f < n - 2; f++) {
  const m = median(diff.slice(Math.max(1, f - 12), f + 13));
  if (diff[f] > Math.max(m * 2.2, m + 2.5)) pops.push(`${(f / 30).toFixed(2)}s(${diff[f].toFixed(1)} vs ${m.toFixed(1)})`);
}
const t = i => (i / 30).toFixed(1);
const deadFrames = dead.map((v, i) => [i, v]).filter(([i, v]) => v > 0.02 && i > 60 && i < n - 60);
const dark = luma.map((v, i) => [i, v]).filter(([i, v]) => v < 25 && i > 60 && i < n - 60);
console.log(`frames ${n}`);
console.log(`dead-water frames: ${deadFrames.length}${deadFrames.length ? ' first at ' + t(deadFrames[0][0]) + 's' : ''}`);
console.log(`black frames mid-film: ${dark.length}`);
console.log(`one-frame pops/flicker: ${pops.length} ${pops.slice(0, 20).join(' ')}`);
console.log('mean luma every 4s: ' + luma.filter((_, i) => i % 120 === 0).map(v => v.toFixed(0)).join(' '));
