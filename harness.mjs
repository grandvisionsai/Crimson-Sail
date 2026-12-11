// Drives headless Chrome to render stills / the final video from dist/crimson-sail.html.
//   node harness.mjs stills --times 2,10,24 --w 1280 --ss 2
//   node harness.mjs video  --w 1920 --h 1080 --fps 30 --ss 4
//   node harness.mjs audio
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] || 'stills';
const opt = {};
for (let i = 3; i < process.argv.length; i += 2) opt[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const outDir = path.join(root, 'out');
const stillDir = path.join(outDir, opt.dir || 'stills');
fs.mkdirSync(stillDir, { recursive: true });
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));

let ffmpeg = null, ffDone = null, frames = 0;
const started = Date.now();
const secs = () => ((Date.now() - started) / 1000).toFixed(1);
const videoOnly = path.join(outDir, 'video-only.mp4');
const wavPath = path.join(outDir, 'soundtrack.wav');

function startFfmpeg(w, h, fps) {
  ffmpeg = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'warning',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${w}x${h}`, '-framerate', String(fps), '-i', 'pipe:0',
    '-vf', 'vflip,scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', opt.preset || 'slow', '-crf', opt.crf || '17',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart', videoOnly], { stdio: ['pipe', 'inherit', 'inherit'] });
  ffDone = new Promise(res => ffmpeg.on('close', res));
}

const body = req => new Promise(res => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => res(Buffer.concat(chunks)));
});

let finish;
const finished = new Promise(res => { finish = res; });
let lastActivity = Date.now();

const server = http.createServer(async (req, res) => {
  lastActivity = Date.now();
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET') {
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return fs.createReadStream(path.join(root, 'dist', 'crimson-sail.html')).pipe(res);
    }
    res.writeHead(404); return res.end();
  }
  const data = await body(req);
  lastActivity = Date.now();
  if (url.pathname === '/log') console.log(`[${secs()}s] ${data.toString()}`);
  else if (url.pathname === '/still') {
    const name = path.basename(url.searchParams.get('name'));
    fs.writeFileSync(path.join(stillDir, name), data);
    console.log(`[${secs()}s] saved ${name}`);
  } else if (url.pathname === '/frame') {
    if (!ffmpeg) startFfmpeg(url.searchParams.get('w'), url.searchParams.get('h'), url.searchParams.get('fps'));
    if (!ffmpeg.stdin.write(data)) await new Promise(r => ffmpeg.stdin.once('drain', r));
    frames++;
    if (frames % 60 === 0) console.log(`[${secs()}s] ${frames} frames encoded`);
  } else if (url.pathname === '/audio') {
    fs.writeFileSync(wavPath, data);
    console.log(`[${secs()}s] soundtrack saved (${(data.length / 1048576).toFixed(1)} MB)`);
  } else if (url.pathname === '/error') {
    console.error(`[${secs()}s] PAGE ERROR: ${data.toString()}`);
    res.end('ok');
    return finish(1);
  } else if (url.pathname === '/done') {
    res.end('ok');
    return finish(0);
  }
  res.end('ok');
});

server.listen(0, '127.0.0.1', async () => {
  const q = new URLSearchParams({ harness: mode, ...opt });
  const target = `http://127.0.0.1:${server.address().port}/?${q}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'crimson-chrome-'));
  const child = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-hang-monitor',
    '--window-size=1280,720', '--js-flags=--max-old-space-size=8192', target], { stdio: 'ignore' });
  const watchdog = setInterval(() => {
    if (Date.now() - lastActivity > Number(opt.stall || 180) * 1000) {
      console.error('stalled: no messages from page'); finish(2);
    }
  }, 5000);
  const code = await finished;
  clearInterval(watchdog);
  try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  if (ffmpeg) {
    ffmpeg.stdin.end();
    await ffDone;
    console.log(`[${secs()}s] video encoded: ${frames} frames`);
    if (code === 0 && fs.existsSync(wavPath) && opt.mux !== '0') {
      const final = path.join(outDir, opt.name || 'crimson-sail.mp4');
      execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'warning', '-i', videoOnly,
        ...(opt.from ? ['-ss', opt.from] : []), '-i', wavPath,
        '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest',
        '-movflags', '+faststart', final], { stdio: 'inherit' });
      console.log(`[${secs()}s] muxed -> ${final}`);
    }
  }
  server.close();
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(code); }, 800);
});
