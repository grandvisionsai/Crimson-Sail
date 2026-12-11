// ---------- original score and sound design, synthesised with Web Audio ----------
const SR = 48000;
const BEAT = 60 / 72;
const bar = (n, beat = 0) => ((n - 1) * 4 + beat) * BEAT; // bar numbers start at 1; bar 16 lands on 50.0 s
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

function noiseBuffer(ac, seconds, color, seed) {
  const buf = ac.createBuffer(2, seconds * SR, SR);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch), r = rng(seed + ch * 17);
    let b0 = 0, b1 = 0, b2 = 0, br = 0;
    for (let i = 0; i < d.length; i++) {
      const w = r() * 2 - 1;
      if (color === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      } else if (color === 'brown') { br = (br + 0.02 * w) / 1.02; d[i] = br * 3.2; }
      else d[i] = w * 0.7;
    }
  }
  return buf;
}

// a large stone hall by the sea
function impulseResponse(ac) {
  const len = Math.floor(4.6 * SR), buf = ac.createBuffer(2, len, SR);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch), r = rng(900 + ch);
    let lp = 0;
    const pre = Math.floor(0.028 * SR);
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / SR;
      const k = 0.82 * Math.exp(-t * 1.5) + 0.09;   // high frequencies die first
      lp += k * ((r() * 2 - 1) - lp);
      d[i] = lp * Math.exp(-t * 1.42) * Math.min(1, t * 22 + 0.25);
    }
    for (const [ms, g] of [[31, 0.5], [47, 0.38], [71, 0.3], [103, 0.24], [149, 0.18]]) {
      d[Math.floor(((ms + ch * 7) / 1000) * SR)] += g * (r() < 0.5 ? -1 : 1);
    }
  }
  return buf;
}

// Karplus-Strong plucked string
function pluck(ac, midi, cache) {
  if (cache.has(midi)) return cache.get(midi);
  const f = hz(midi), L = SR / f - 0.5, N = Math.floor(L), fr = L - N, len = Math.floor(3.2 * SR);
  const buf = ac.createBuffer(1, len, SR), y = buf.getChannelData(0), r = rng(midi * 31);
  let s = 0;
  for (let i = 0; i <= N + 1; i++) { s += 0.55 * ((r() * 2 - 1) - s); y[i] = s; }
  const decay = Math.pow(0.001, 1 / (f * clamp(4.2 - (midi - 48) * 0.05, 1.4, 4.5)));
  let prev = y[1];
  for (let i = N + 2; i < len; i++) {
    const v = y[i - N] * (1 - fr) + y[i - N - 1] * fr;
    y[i] = decay * 0.5 * (v + prev);
    prev = v;
  }
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
  for (let i = 0; i < len; i++) y[i] = (y[i] / peak) * Math.min(1, i / 40) * Math.min(1, (len - i) / 4000);
  cache.set(midi, buf);
  return buf;
}

// The score is rendered as three stems on parallel audio threads, then mixed and mastered here.
async function renderSoundtrack(progress) {
  let done = 0;
  const stems = await Promise.all([0, 1, 2].map(async k => {
    const b = await renderStem(k);
    progress?.(++done / 3);
    return b;
  }));
  const out = new AudioBuffer({ length: stems[0].length, numberOfChannels: 2, sampleRate: SR });
  const L = out.getChannelData(0), R = out.getChannelData(1);
  for (const st of stems) {
    const l = st.getChannelData(0), r = st.getChannelData(1);
    for (let i = 0; i < L.length; i++) { L[i] += l[i]; R[i] += r[i]; }
  }
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  // bus compressor with a little look-ahead, then soft saturation
  const att = 1 - Math.exp(-1 / (0.008 * SR)), rel = 1 - Math.exp(-1 / (0.35 * SR));
  const thr = peak * 0.30, ahead = Math.floor(0.006 * SR);
  let env = 0, top = 0;
  const gains = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) {
    const j = Math.min(L.length - 1, i + ahead);
    const x = Math.max(Math.abs(L[j]), Math.abs(R[j]));
    env += (x - env) * (x > env ? att : rel);
    gains[i] = env > thr ? Math.pow(env / thr, -0.45) : 1;
  }
  for (let i = 0; i < L.length; i++) { L[i] *= gains[i]; R[i] *= gains[i]; top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); }
  const drive = 1.2, norm = 0.89 / Math.tanh(drive);
  for (let i = 0; i < L.length; i++) {
    L[i] = Math.tanh((L[i] / top) * drive) * norm;
    R[i] = Math.tanh((R[i] / top) * drive) * norm;
  }
  return out;
}

async function renderStem(stem) {
  const ac = new OfflineAudioContext(2, Math.ceil(DURATION * SR), SR);
  const rand = rng(4242);
  const G = (v = 1) => { const g = ac.createGain(); g.gain.value = v; return g; };
  const F = (type, freq, q = 0.7, gain = 0) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = gain; return f; };
  const P = v => { const p = ac.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };
  const white = noiseBuffer(ac, 9, 'white', 1), pink = noiseBuffer(ac, 11, 'pink', 2), brown = noiseBuffer(ac, 13, 'brown', 3);
  const noise = (buf, t0, t1, offset = rand() * 5) => {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(Math.max(0, t0), offset); s.stop(Math.min(DURATION, t1)); return s;
  };

  // ---- mix bus ----
  const master = G(0.9);
  chain(master, F('highpass', 34), F('highshelf', 6500, 0.7, 1.5), ac.destination);
  const reverb = ac.createConvolver(); reverb.buffer = impulseResponse(ac);
  const revIn = G(1);
  chain(revIn, reverb, G(0.8), master);
  const bus = (level, send) => { const g = G(level); g.connect(master); const s = G(send); g.connect(s); s.connect(revIn); return g; };
  const stringsBus = bus(0.86, 0.42), brassBus = bus(0.66, 0.42), choirBus = bus(0.92, 0.75), harpBus = bus(0.62, 0.45);
  const soloBus = bus(0.85, 0.60), percBus = bus(0.74, 0.34), sfxBus = bus(0.46, 0.10), gullBus = bus(0.40, 0.55);

  // attack / hold / release envelope
  const env = (node, t, dur, peak, a, r) => {
    const p = node.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + a);
    p.setValueAtTime(peak, t + Math.max(a, dur));
    p.setTargetAtTime(0, t + Math.max(a, dur), r / 3.2);
    return t + Math.max(a, dur) + r * 1.4;
  };
  const wave = h => ac.createPeriodicWave(new Float32Array(h.length + 1), Float32Array.from([0, ...h]));
  const stringWave = wave(Array.from({ length: 40 }, (_, i) => Math.pow(i + 1, -1.12) * (i % 7 === 6 ? 0.4 : 1)));
  const reedWave = wave([1, 0.62, 0.42, 0.30, 0.16, 0.12, 0.06, 0.04, 0.02]);
  const brassWave = wave(Array.from({ length: 24 }, (_, i) => Math.pow(i + 1, -0.85)));
  const osc = (w, f, detune = 0) => {
    const o = ac.createOscillator();
    if (typeof w === 'string') o.type = w; else o.setPeriodicWave(w);
    o.frequency.value = f; o.detune.value = detune; return o;
  };

  // ---- instruments ----
  function strings(midi, t, dur, vel, { a = 0.9, r = 1.6, bright = 2300, pan = null } = {}) {
    if (stem !== 0) return;
    const f = hz(midi), lp = F('lowpass', bright * (0.6 + vel), 0.4), amp = G(0);
    const place = pan ?? clamp((midi - 60) / 30, -0.55, 0.55);
    chain(lp, amp, P(place), stringsBus);
    const end = env(amp, t, dur, vel * 0.085, a, r);
    lp.frequency.setValueAtTime(bright * 0.45, t);
    lp.frequency.linearRampToValueAtTime(bright * (0.6 + vel), t + a * 1.3);
    const lfo = osc('sine', 4.6 + rand() * 1.1), depth = G(0);
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(7, t + 1.1);
    chain(lfo, depth); lfo.start(t); lfo.stop(end);
    [-13, -4, 5, 12].forEach((c, i) => {
      const o = osc(stringWave, f, c + (rand() - 0.5) * 3);
      depth.connect(o.detune);
      if (i % 2) chain(o, lp); else o.connect(lp);
      o.start(t + rand() * 0.02); o.stop(end);
    });
  }
  // short bowed notes for the ostinato
  function spicc(midi, t, vel) {
    if (stem !== 0) return;
    const lp = F('lowpass', 2600, 0.8), amp = G(0);
    chain(lp, amp, P((rand() - 0.5) * 0.5), stringsBus);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(vel * 0.13, t + 0.025); amp.gain.setTargetAtTime(0, t + 0.07, 0.085);
    for (const c of [-8, 8]) { const o = osc(stringWave, hz(midi), c); o.connect(lp); o.start(t); o.stop(t + 0.6); }
  }
  function brass(midi, t, dur, vel, pan = 0) {
    if (stem !== 1) return;
    const f = hz(midi), lp = F('lowpass', 500, 1.1), amp = G(0);
    chain(lp, amp, P(pan), brassBus);
    const end = env(amp, t, dur, vel * 0.13, 0.09, 0.55);
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.linearRampToValueAtTime(600 + 2600 * vel, t + 0.16);
    lp.frequency.setTargetAtTime(500 + 1500 * vel, t + 0.2, 0.5);
    const lfo = osc('sine', 5.2), depth = G(0);
    depth.gain.setValueAtTime(0, t + 0.35); depth.gain.linearRampToValueAtTime(8, t + 1.2);
    chain(lfo, depth); lfo.start(t); lfo.stop(end);
    for (const [c, mul] of [[-6, 1], [6, 1], [0, 0.5]]) {
      const o = osc(brassWave, f * mul, c);
      o.detune.setValueAtTime(c - 38, t); o.detune.linearRampToValueAtTime(c, t + 0.1);
      depth.connect(o.detune); o.connect(lp); o.start(t); o.stop(end);
    }
  }
  // wordless choir: detuned voices through "aah" formants
  const formants = (list, pan) => {
    const input = G(1), out = P(pan);
    for (const [f, q, g] of list) chain(input, F('bandpass', f, q), G(g), out);
    out.connect(choirBus);
    return input;
  };
  const sopr = formants([[850, 7, 1.0], [1220, 9, 0.75], [2900, 11, 0.28], [3900, 12, 0.16]], -0.25);
  const men = formants([[640, 7, 1.0], [1040, 9, 0.62], [2450, 11, 0.2], [3300, 12, 0.1]], 0.25);
  function choir(midi, t, dur, vel, { a = 1.2, r = 2.0 } = {}) {
    if (stem !== 0) return;
    const amp = G(0);
    amp.connect(midi >= 60 ? sopr : men);
    const end = env(amp, t, dur, vel * 0.30, a, r);
    for (let i = 0; i < 3; i++) {
      const o = osc(brassWave, hz(midi), (i - 1) * 11 + (rand() - 0.5) * 5);
      const lfo = osc('sine', 4.9 + rand() * 1.3), d = G(13 + rand() * 6);
      chain(lfo, d); d.connect(o.detune);
      o.connect(amp); o.start(t); o.stop(end); lfo.start(t); lfo.stop(end);
    }
  }
  // a lone reed pipe that carries the theme, sliding between notes
  function solo(notes, vel, { breath = 0.012, pan = -0.1, shape = reedWave, cutoff = 2600 } = {}) {
    if (stem !== 1) return;
    const t0 = notes[0][1], last = notes[notes.length - 1], t1 = last[1] + last[2];
    const o = osc(shape, hz(notes[0][0])), amp = G(0), lp = F('lowpass', cutoff, 0.6), body = F('peaking', 980, 1.4, 5);
    chain(o, lp, body, amp, P(pan), soloBus);
    const lfo = osc('sine', 5.1), depth = G(0);
    chain(lfo, depth); depth.connect(o.detune);
    amp.gain.setValueAtTime(0, t0);
    notes.forEach(([m, t, d], i) => {
      if (i === 0) o.frequency.setValueAtTime(hz(m), t);
      else { o.frequency.setValueAtTime(hz(notes[i - 1][0]), t - 0.05); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.045); }
      amp.gain.linearRampToValueAtTime(vel * 0.09, t + 0.12);
      amp.gain.linearRampToValueAtTime(vel * 0.15, t + d * 0.55);
      amp.gain.linearRampToValueAtTime(vel * 0.07, t + d - 0.03);
      depth.gain.setValueAtTime(2, t); depth.gain.linearRampToValueAtTime(d > 1 ? 22 : 8, t + d * 0.8);
    });
    amp.gain.linearRampToValueAtTime(0, t1 + 0.7);
    const n = noise(white, t0, t1 + 0.7), nf = F('bandpass', 2100, 1.2), na = G(0);
    chain(n, nf, na, soloBus);
    env(na, t0, t1 - t0, breath * vel, 0.2, 0.5);
    o.start(t0); o.stop(t1 + 1); lfo.start(t0); lfo.stop(t1 + 1);
  }
  const plucks = new Map();
  function harp(midi, t, vel) {
    if (stem !== 1) return;
    const s = ac.createBufferSource();
    s.buffer = pluck(ac, midi, plucks);
    chain(s, G(vel * 0.34), P(clamp((midi - 66) / 26, -0.7, 0.7)), harpBus);
    s.start(t + (rand() - 0.5) * 0.012);
  }
  function bell(midi, t, vel, pan = 0) {
    if (stem !== 1) return;
    const f = hz(midi);
    [[1, 1, 4.5], [2.0, 0.5, 3.0], [2.76, 0.34, 2.0], [3.76, 0.2, 1.3], [5.4, 0.12, 0.8]].forEach(([k, g, d]) => {
      const o = osc('sine', f * k), a = G(0);
      chain(o, a, P(pan), harpBus);
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vel * 0.07 * g, t + 0.006); a.gain.setTargetAtTime(0, t + 0.01, d / 4);
      o.start(t); o.stop(t + d * 1.4);
    });
  }
  function timpani(midi, t, vel) {
    if (stem !== 1) return;
    const f = hz(midi);
    for (const [k, g, d] of [[1, 1, 0.55], [1.5, 0.42, 0.32], [1.98, 0.24, 0.22]]) {
      const o = osc('sine', f * k), a = G(0);
      o.frequency.setValueAtTime(f * k * 1.22, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.09);
      chain(o, a, percBus);
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vel * 0.55 * g, t + 0.008); a.gain.setTargetAtTime(0, t + 0.02, d);
      o.start(t); o.stop(t + d * 7);
    }
    const n = noise(brown, t, t + 0.4), a = G(0);
    chain(n, F('lowpass', 420), a, percBus);
    a.gain.setValueAtTime(vel * 0.7, t); a.gain.setTargetAtTime(0, t + 0.01, 0.05);
  }
  const roll = (midi, t0, t1, v0, v1) => {
    for (let t = t0; t < t1; t += 0.068) timpani(midi, t + rand() * 0.012, lerp(v0, v1, Math.pow((t - t0) / (t1 - t0), 1.8)) * (0.8 + rand() * 0.4));
  };
  function boom(t, vel) {
    if (stem !== 1) return;
    const o = osc('sine', 68), a = G(0);
    o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(34, t + 1.6);
    chain(o, a, percBus);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vel * 0.7, t + 0.02); a.gain.setTargetAtTime(0, t + 0.08, 0.75);
    o.start(t); o.stop(t + 5);
    const n = noise(brown, t, t + 3), na = G(0);
    chain(n, F('lowpass', 150), na, percBus);
    na.gain.setValueAtTime(vel * 0.8, t); na.gain.setTargetAtTime(0, t + 0.05, 0.5);
  }
  function cymbal(t, vel, decay = 1.3) {
    if (stem !== 1) return;
    const n = noise(white, t, t + decay * 5), a = G(0);
    chain(n, F('highpass', 3200), F('peaking', 8200, 1, 6), a, percBus);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vel * 0.2, t + 0.012); a.gain.setTargetAtTime(0, t + 0.03, decay);
  }
  function swell(t0, t1, vel, from = 300, to = 6500) {
    if (stem !== 1) return;
    const n = noise(white, t0, t1 + 0.2), a = G(0), bp = F('bandpass', from, 1.1);
    chain(n, bp, a, percBus);
    bp.frequency.setValueAtTime(from, t0); bp.frequency.exponentialRampToValueAtTime(to, t1);
    a.gain.setValueAtTime(0.0001, t0); a.gain.exponentialRampToValueAtTime(vel * 0.3, t1); a.gain.linearRampToValueAtTime(0, t1 + 0.12);
  }
  const pad = (t, dur, notes, vel, o) => notes.forEach(m => strings(m, t, dur, vel, o));
  const chorus = (t, dur, notes, vel, o) => notes.forEach(m => choir(m, t, dur, vel, o));
  const arp = (t0, count, step, notes, vel) => { for (let i = 0; i < count; i++) harp(notes[i % notes.length], t0 + i * step, vel * (i % 4 === 0 ? 1.15 : 0.85)); };
  const melody = (fn, base, list) => list.forEach(([m, beat, d, v = 1]) => fn(m, base + beat * BEAT, d * BEAT, v));

  // ================= SCORE =================
  // I. drifting (bars 1-4): drone, harp drops, a lone pipe
  pad(0, 12.6, [38, 45], 0.55, { a: 3.5, r: 2.5, bright: 900 });
  pad(bar(2), 9.4, [50, 57, 62], 0.28, { a: 3, r: 2, bright: 1500 });
  [[62, 0.6], [69, 1.45], [74, 2.3], [69, 4.2], [77, 5.0], [74, 5.85], [70, 7.6], [74, 8.45], [77, 9.3], [76, 10.9], [73, 11.6], [69, 12.3]]
    .forEach(([m, t]) => harp(m, t, 0.55));
  solo([[69, bar(2), 2 * BEAT], [74, bar(2, 2), 1.5 * BEAT], [72, bar(2, 3.5), 0.5 * BEAT], [69, bar(3), 2.5 * BEAT], [67, bar(3, 2.5), 0.5 * BEAT],
    [69, bar(3, 3), BEAT], [65, bar(4), 1.5 * BEAT], [67, bar(4, 1.5), 0.5 * BEAT], [64, bar(4, 2), BEAT], [62, bar(4, 3), 1.05 * BEAT]], 0.95);
  chorus(bar(3), 6.2, [50, 57], 0.18, { a: 3, r: 2.2 });
  roll(38, bar(4, 1.5), bar(5) - 0.05, 0.03, 0.34);
  swell(bar(4, 1), bar(5), 0.22, 200, 3200);

  // II. the colossi (bars 5-8): Dm - Bb - F - C
  boom(bar(5), 0.6); timpani(38, bar(5), 0.62); cymbal(bar(5), 0.34, 1.1);
  const II = [[[38, 50, 57], [62, 65, 69, 74], [50, 57], [62, 65, 69]], [[34, 46, 53], [62, 65, 70, 74], [46, 53], [62, 65, 70]],
    [[41, 48, 57], [60, 65, 69, 72], [48, 53], [60, 65, 69]], [[36, 48, 55], [60, 64, 67, 72], [48, 55], [60, 64, 67]]];
  II.forEach(([low, high, mc, wc], i) => {
    const t = bar(5 + i);
    pad(t, 4 * BEAT - 0.1, low, 0.6, { a: 0.45, r: 1.2, bright: 1300 });
    pad(t, 4 * BEAT - 0.1, high, 0.5, { a: 0.6, r: 1.4, bright: 2600 });
    chorus(t, 4 * BEAT - 0.2, [...mc, ...wc], 0.34, { a: 0.7, r: 1.5 });
    arp(t, 8, BEAT / 2, [high[0], high[1], high[2], high[3], high[2] + 12, high[3], high[2], high[1]], 0.5);
    timpani(low[0] + 12 > 46 ? low[0] : low[0] + 12, t, 0.34);
  });
  melody((m, t, d) => { brass(m, t, d * 0.97, 0.62, -0.25); brass(m - 12, t, d * 0.97, 0.45, 0.25); }, bar(5),
    [[62, 0, 1.5], [69, 1.5, 2.5], [70, 4, 1.5], [69, 5.5, 0.5], [65, 6, 2], [72, 8, 1.5], [70, 9.5, 0.5], [69, 10, 1], [67, 11, 1], [67, 12, 3], [64, 15, 1]]);

  // III. beneath their gaze (bars 9-12): Gm - Dm - Bb - A, ostinato rising
  const III = [[43, [55, 62, 67], [62, 70, 74], 74], [38, [50, 57, 62], [62, 65, 69], 77], [46, [58, 62, 65], [65, 70, 74], 79], [45, [57, 61, 64], [64, 69, 73], 81]];
  III.forEach(([root, ost, chord, top], i) => {
    const t = bar(9 + i), v = 0.36 + i * 0.07;
    pad(t, 4 * BEAT - 0.08, [root - 12 < 31 ? root : root - 12, root], 0.62, { a: 0.35, r: 0.9, bright: 1100 });
    pad(t, 4 * BEAT - 0.08, chord, 0.30 + i * 0.07, { a: 1.1, r: 1.2 });
    strings(top, t, 4 * BEAT - 0.05, 0.42 + i * 0.09, { a: 1.4, r: 0.9, bright: 3600, pan: -0.4 });
    chorus(t, 4 * BEAT - 0.15, chord, 0.24 + i * 0.07, { a: 1.0, r: 1.2 });
    for (let e = 0; e < 8; e++) spicc(ost[[0, 1, 2, 1, 0, 2, 1, 2][e]] - (e % 4 === 0 ? 12 : 0), t + e * BEAT / 2, v * (e % 2 ? 0.75 : 1));
    arp(t + BEAT * 2, 6, BEAT / 3, [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12], 0.5);
    timpani(root < 40 ? root + 12 : root, t, 0.3 + i * 0.08);
    brass(root, t, 3.6 * BEAT, 0.24 + i * 0.07, 0.35);
  });
  bell(86, 29.6, 0.7, -0.4); bell(81, 30.05, 0.45, -0.3);   // her face
  bell(74, 34.6, 0.8, 0.4); bell(81, 35.05, 0.4, 0.3);      // his

  // IV. the narrows (bars 13-15): suspense over an A pedal, everything climbing
  pad(bar(13), 12 * BEAT - 0.1, [33, 45], 0.72, { a: 1.2, r: 0.4, bright: 800 });
  const IV = [[[57, 62, 64], 76], [[58, 62, 67], 79], [[57, 61, 64, 67], 81]];
  IV.forEach(([chord, top], i) => {
    const t = bar(13 + i);
    pad(t, 4 * BEAT - 0.06, chord, 0.30 + i * 0.16, { a: 1.6, r: 0.4, bright: 1800 + i * 800 });
    strings(top, t, 4 * BEAT - 0.06, 0.34 + i * 0.2, { a: 2.0, r: 0.3, bright: 4200 });
    chorus(t, 4 * BEAT - 0.1, chord.slice(0, 3), 0.18 + i * 0.13, { a: 1.5, r: 0.6 });
    const n = i === 2 ? 16 : 8;
    for (let e = 0; e < n; e++) spicc([57, 64, 69, 64][e % 4] + (i === 2 && e > 7 ? 12 : 0), t + e * (4 * BEAT / n), 0.34 + i * 0.16 + (e / n) * 0.18);
  });
  solo([[69, bar(13), 2 * BEAT], [74, bar(13, 2), 2 * BEAT], [76, bar(14), 3 * BEAT], [73, bar(14, 3), 1.6 * BEAT]], 0.7);
  roll(33, bar(14, 2), 49.78, 0.03, 0.34);
  swell(bar(14), 49.9, 0.34);
  swell(47.4, 49.92, 0.24, 2500, 11000);
  [57, 61, 64, 69, 73, 76, 81, 85].forEach((m, i) => harp(m, 49.42 + i * 0.072, 0.75));

  // V. the bay (bars 16-20): D - A/C# - Bm - G - D/F#, G, A. The theme, now in the light.
  boom(bar(16), 1.0); cymbal(bar(16), 1.0, 1.9); timpani(38, bar(16), 1.0); timpani(45, bar(16, 0.5), 0.6);
  const V = [
    [bar(16), 4, [38, 50], [57, 62, 66, 69, 74], [50, 57, 62, 66, 69]],
    [bar(17), 4, [37, 49], [57, 61, 64, 69, 73], [49, 57, 61, 64, 69]],
    [bar(18), 4, [35, 47], [54, 59, 62, 66, 71], [47, 54, 62, 66, 71]],
    [bar(19), 4, [31, 43], [55, 59, 62, 67, 74], [43, 55, 62, 67, 71]],
    [bar(20), 2, [42, 54], [57, 62, 66, 69, 74], [54, 57, 62, 66]],
    [bar(20, 2), 1, [43, 55], [59, 62, 67, 71], [55, 62, 67, 71]],
    [bar(20, 3), 1, [45, 57], [61, 64, 67, 69, 73], [57, 61, 64, 69]],
  ];
  V.forEach(([t, beats, low, mid, voices]) => {
    const d = beats * BEAT - 0.06;
    pad(t, d, low, 0.85, { a: 0.18, r: 0.9, bright: 1500 });
    pad(t, d, mid, 0.74, { a: 0.22, r: 1.0, bright: 3800 });
    chorus(t, d, voices, 0.55, { a: 0.3, r: 1.1 });
    arp(t, beats * 4, BEAT / 4, [mid[0], mid[1], mid[2], mid[3], mid[1] + 12, mid[2] + 12, mid[3] + 12, mid[2] + 12], 0.44);
    timpani(low[0] < 40 ? low[0] + 12 : low[0], t, 0.55);
    brass(low[1], t, d, 0.45, 0.4);
  });
  cymbal(bar(18), 0.4, 1.2);
  roll(45, bar(20, 2), bar(21), 0.08, 0.42);
  const theme = [[74, 0, 1.5], [81, 1.5, 2.5], [83, 4, 1.5], [81, 5.5, 0.5], [76, 6, 2], [78, 8, 1.5], [79, 9.5, 0.5], [81, 10, 1], [83, 11, 1],
    [86, 12, 2.5], [85, 14.5, 0.5], [83, 15, 1], [81, 16, 1.5], [79, 17.5, 0.5], [78, 18, 1], [76, 19, 1]];
  melody((m, t, d) => {
    brass(m - 12, t, d * 0.97, 0.85, -0.3);
    brass(m - 24, t, d * 0.97, 0.5, 0.2);
    strings(m, t, d, 0.75, { a: 0.14, r: 0.6, bright: 4200, pan: 0.3 });
  }, bar(16), theme);
  [[86, 0], [93, 1.5], [88, 6], [90, 8], [98, 12], [93, 16]].forEach(([m, beat]) => bell(m, bar(16) + beat * BEAT, 0.55, (rand() - 0.5) * 0.8));

  // VI. home (bars 21-22): the chord opens and drifts away
  cymbal(bar(21), 0.45, 1.6); timpani(38, bar(21), 0.65); boom(bar(21), 0.4);
  pad(bar(21), 3.9, [38, 50, 57], 0.55, { a: 0.5, r: 2.6, bright: 1100 });
  pad(bar(21), 3.9, [62, 66, 69, 74, 78], 0.34, { a: 0.8, r: 2.6, bright: 2400 });
  chorus(bar(21), 3.6, [50, 57, 66, 69, 74], 0.30, { a: 0.8, r: 2.6 });
  [50, 57, 62, 66, 69, 74, 78, 81, 86, 90].forEach((m, i) => harp(m, bar(21, 0.4) + i * 0.135, 0.65));
  solo([[81, bar(21, 0.5), 1.5 * BEAT], [78, bar(21, 2), 1.5 * BEAT], [74, bar(21, 3.5), 2.4 * BEAT]], 0.6, { pan: 0.15, cutoff: 3400 });
  bell(86, bar(22), 0.4);

  // ================= SOUND DESIGN =================
  if (stem === 2) {
  // where the camera is decides what you hear
  const falls = [[-104, -85, 0.6], [128, -262, 0.55], [-128, -348, 0.8], [140, -452, 0.9], [-92, -515, 1.9], [175, -636, 1.0], [-180, -655, 0.9], [112, -768, 0.65], [-108, -760, 0.6], [62, -710, 0.8], [-62, -710, 0.8]];
  const fallL = G(0), fallR = G(0);
  for (const [g, pan] of [[fallL, -0.8], [fallR, 0.8]]) {
    chain(noise(pink, 0, DURATION), F('lowpass', 3600), F('highpass', 160), g, P(pan), sfxBus);
    chain(noise(brown, 0, DURATION), F('highpass', 55), F('lowpass', 300), G(0.2), g);
  }
  const wind = G(0), windBP = F('bandpass', 480, 0.7), water = G(0);
  chain(noise(pink, 0, DURATION), windBP, wind, sfxBus);
  chain(noise(pink, 0, DURATION), F('lowpass', 950), F('highpass', 90), water, sfxBus);
  for (let t = 0; t <= DURATION; t += 0.25) {
    const s = direct(t);
    const fx = s.target.x - s.cam.x, fz = s.target.z - s.cam.z, fl = Math.hypot(fx, fz) || 1, rx = -fz / fl, rz = fx / fl;
    let L = 0, R = 0;
    for (const [x, z, w] of falls) {
      const dx = x - s.cam.x, dz = z - s.cam.z, d = Math.hypot(dx, dz);
      const g = w / (1 + Math.pow(d / 80, 2));
      const pan = clamp((dx * rx + dz * rz) / Math.max(d, 1), -1, 1);
      L += g * (1 - pan * 0.8) * 0.5; R += g * (1 + pan * 0.8) * 0.5;
    }
    const duck = t > 50 && t < 68 ? 0.55 : 1;
    const at = Math.max(0.001, t), fadeIn = smooth(0, 2.5, t) * (1 - smooth(DURATION - 4, DURATION - 0.3, t));
    fallL.gain.linearRampToValueAtTime(Math.min(0.5, L * 0.34) * fadeIn * duck, at);
    fallR.gain.linearRampToValueAtTime(Math.min(0.5, R * 0.34) * fadeIn * duck, at);
    const high = smooth(6, 90, s.cam.y);
    wind.gain.linearRampToValueAtTime((0.035 + high * 0.13 + 0.03 * noise3(t * 0.4, 2)) * fadeIn * duck, at);
    windBP.frequency.linearRampToValueAtTime(420 + high * 320 + 130 * noise3(t * 0.3, 8), at);
    water.gain.linearRampToValueAtTime((0.16 * (1 - high * 0.65) + 0.025 * Math.sin(t * 1.7)) * fadeIn * duck, at);
  }
  // little waves slapping the hull
  for (let t = 0.5; t < DURATION - 3; t += 0.22 + rand() * 0.75) {
    const high = smooth(8, 70, direct(t).cam.y);
    const n = noise(white, t, t + 0.5), bp = F('bandpass', 380 + rand() * 1300, 1.6 + rand() * 2), a = G(0);
    chain(n, bp, a, P((rand() - 0.5) * 0.7), sfxBus);
    bp.frequency.setTargetAtTime(220 + rand() * 200, t + 0.02, 0.09);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime((0.05 + rand() * 0.13) * (1 - high * 0.8), t + 0.018 + rand() * 0.03); a.gain.setTargetAtTime(0, t + 0.05, 0.07 + rand() * 0.08);
  }
  // timber and rigging
  for (const t of [1.7, 4.9, 9.6, 12.4, 17.8, 33.2, 40.3, 45.8]) {
    const o = osc('sawtooth', 31 + rand() * 16), a = G(0), mix = G(1);
    o.frequency.linearRampToValueAtTime(48 + rand() * 20, t + 0.45);
    for (const [f, q, g] of [[620, 14, 1], [1380, 12, 0.5], [2300, 10, 0.2]]) chain(o, F('bandpass', f + rand() * 120, q), G(g), mix);
    chain(mix, a, P((rand() - 0.5) * 0.4), sfxBus);
    a.gain.setValueAtTime(0, t);
    for (let k = 0; k < 8; k++) a.gain.linearRampToValueAtTime((0.04 + rand() * 0.2) * Math.sin(((k + 0.5) / 8) * Math.PI), t + 0.05 + k * 0.055);
    a.gain.linearRampToValueAtTime(0, t + 0.55);
    o.start(t); o.stop(t + 0.7);
  }
  // the canvas cracking in the wind
  for (const t of [3.1, 7.6, 11.2, 19.4, 39.1, 51.4, 53.0, 60.5]) {
    for (const [dt, v] of [[0, 1], [0.13, 0.55], [0.3, 0.3]]) {
      const n = noise(brown, t + dt, t + dt + 0.35), a = G(0);
      chain(n, F('lowpass', 1100), a, sfxBus);
      a.gain.setValueAtTime(0, t + dt); a.gain.linearRampToValueAtTime(0.4 * v, t + dt + 0.012); a.gain.setTargetAtTime(0, t + dt + 0.02, 0.045);
    }
  }
  }
  // gulls
  function cry(t, vel, pan, pitch = 1) {
    if (stem !== 2) return;
    const mix = G(1), a = G(0), am = G(1);
    chain(mix, am, a, P(pan), gullBus);
    const l = osc('square', 38 + rand() * 14), ld = G(0.28);
    chain(l, ld); ld.connect(am.gain); l.start(t); l.stop(t + 0.6);
    for (const [type, k, g] of [['sawtooth', 1, 0.55], ['sine', 2.01, 0.3]]) {
      const o = osc(type, 1000 * pitch * k), bp = F('bandpass', 2300 * pitch, 2.2);
      chain(o, bp, G(g), mix);
      o.frequency.setValueAtTime(980 * pitch * k, t);
      o.frequency.exponentialRampToValueAtTime(1680 * pitch * k, t + 0.075);
      o.frequency.exponentialRampToValueAtTime(1470 * pitch * k, t + 0.17);
      o.frequency.exponentialRampToValueAtTime(900 * pitch * k, t + 0.37);
      o.start(t); o.stop(t + 0.6);
    }
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vel, t + 0.045); a.gain.setValueAtTime(vel, t + 0.2); a.gain.linearRampToValueAtTime(0, t + 0.42);
  }
  const calls = (t, n, vel, pan, pitch = 1) => { for (let i = 0; i < n; i++) cry(t + i * (0.43 + rand() * 0.1), vel * (1 - i * 0.14), pan + i * 0.05, pitch * (1 - i * 0.025)); };
  calls(2.4, 2, 0.05, -0.6, 1.1); calls(7.6, 3, 0.16, 0.5); calls(15.9, 2, 0.06, -0.7, 0.92); calls(23.0, 3, 0.06, 0.4, 1.08);
  calls(38.4, 3, 0.15, -0.45, 0.96); calls(49.9, 4, 0.24, -0.5); calls(51.1, 3, 0.2, 0.55, 1.12); calls(53.4, 2, 0.1, 0.1, 0.9);
  calls(56.3, 3, 0.15, 0.4, 1.04); calls(60.4, 3, 0.13, -0.35); calls(64.8, 3, 0.11, 0.3, 1.1); calls(68.9, 2, 0.1, -0.2, 0.95);
  // the rush of air as the canyon lets go
  swell(48.4, 49.95, 0.18, 150, 900);

  // a gentle overall shape: quiet opening, the climax on top
  master.gain.setValueAtTime(0.0001, 0);
  master.gain.exponentialRampToValueAtTime(0.9, 1.6);
  master.gain.setValueAtTime(0.9, DURATION - 3.6);
  master.gain.linearRampToValueAtTime(0.0001, DURATION - 0.05);

  return ac.startRendering();
}

function encodeWav(audio) {
  const n = audio.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, audio.sampleRate, true); v.setUint32(28, audio.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  const L = audio.getChannelData(0), R = audio.getChannelData(1), r = rng(8);
  for (let i = 0, o = 44; i < n; i++, o += 4) {
    v.setInt16(o, clamp(Math.round(L[i] * 32767 + r() - r()), -32768, 32767), true);
    v.setInt16(o + 2, clamp(Math.round(R[i] * 32767 + r() - r()), -32768, 32767), true);
  }
  return new Uint8Array(buf);
}
