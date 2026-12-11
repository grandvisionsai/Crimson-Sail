// Packs three.js + src/*.js into one self-contained HTML file (no network, no assets).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(root, ...p));
const files = fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js')).sort();
const app = files.map(f => `\n// ================= ${f} =================\n` + read('src', f).toString()).join('\n');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const checkFile = path.join(root, 'dist', '_check.mjs');
fs.writeFileSync(checkFile, 'const THREE = {};\n' + app);
try {
  execFileSync(process.execPath, ['--check', checkFile], { stdio: 'pipe' });
} catch (e) {
  console.error(String(e.stderr));
  process.exit(1);
}
fs.unlinkSync(checkFile);

const core = read('node_modules', 'three', 'build', 'three.core.js').toString('base64');
const mod = read('node_modules', 'three', 'build', 'three.module.js').toString('base64');
const html = read('src', 'shell.html').toString()
  .replace('__THREE_CORE__', () => core)
  .replace('__THREE_MODULE__', () => mod)
  .replace('/*__APP__*/', () => app);
const out = path.join(root, 'dist', 'crimson-sail.html');
fs.writeFileSync(out, html);
console.log(`built ${out} (${(html.length / 1048576).toFixed(2)} MB from ${files.length} sources)`);
