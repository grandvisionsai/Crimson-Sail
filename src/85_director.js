// ---------- direction: one unbroken 72-second shot ----------
const DURATION = 72;
const BAR_ASPECT = 2.2;

const boatZ = makeTrack([[0, 0], [8, -74], [14, -146], [22, -262], [32, -405], [40, -515], [44, -570], [50, -668], [55, -742], [62, -832], [72, -944]], true);
const boatX = t => 4.5 * Math.sin(t * 0.085) + 2.2 * Math.sin(t * 0.047 + 1.2) - 2.05;

function boatState(t) {
  const x = boatX(t), z = boatZ(t);
  const yaw = Math.atan2(-(boatX(t + 0.3) - boatX(t - 0.3)), -(boatZ(t + 0.3) - boatZ(t - 0.3)));
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const bow = waveHeight(x + fx * 3.2, z + fz * 3.2, t), stern = waveHeight(x - fx * 3.2, z - fz * 3.2, t);
  const port = waveHeight(x + fz * 1.4, z - fx * 1.4, t), star = waveHeight(x - fz * 1.4, z + fx * 1.4, t);
  return {
    x, z, y: waveHeight(x, z, t) * 0.4 + (bow + stern) * 0.28 + 0.05 + 0.035 * Math.sin(t * 1.9),
    yaw, fx, fz,
    pitch: Math.atan((bow - stern) / 6.4) * 0.8 + 0.014 * Math.sin(t * 1.63),
    roll: Math.atan((star - port) / 2.8) * 0.45 + 0.068 + 0.018 * Math.sin(t * 1.17),
  };
}

//            t    behind height side   tx   ty  ahead fov
const SHOTS = [
  [0.0, 15.4, 6.2, 3.6, -1.5, 2.9, 21, 52],
  [6.0, 15.5, 4.5, 1.2, 0, 6.0, 42, 52],
  [12.0, 28, 6.8, -2.2, 0, 27, 150, 55],
  [18.0, 72, 14, -3, -2, 96, 330, 59],
  [24.5, 118, 21, 0, 0, 160, 345, 62],
  [29.5, 114, 11, 9, -108, 170, 262, 61],
  [34.5, 126, 10, -7, 104, 166, 188, 63],
  [39.5, 56, 10, -4, 8, 74, 128, 62],
  [43.5, 34, 7, 2, 0, 38, 100, 61],
  [47.5, 25, 7.2, 0, 0, 25, 160, 57],
  [51.5, 36, 14, -4, 16, 21, 300, 57],
  [57.0, 68, 30, -9, 82, 1, 600, 56],
  [64.0, 96, 41, -15, 150, -6, 780, 53],
  [72.0, 126, 55, -24, 214, -12, 900, 50],
];
const SHOT_TRACKS = [1, 2, 3, 4, 5, 6, 7].map(i => makeTrack(SHOTS.map(k => [k[0], k[i]])));

const trk = {
  sunAz: makeTrack([[0, 17], [38, 22], [52, 34], [72, 36]], true),
  sunEl: makeTrack([[0, 37], [30, 33], [44, 22], [52, 12.5], [72, 11]], true),
  fog: makeTrack([[0, 0.0009], [10, 0.0007], [36, 0.0008], [45, 0.0012], [53, 0.00024], [72, 0.00022]], true),
  haze: makeTrack([[0, 0.00019], [40, 0.00020], [53, 0.000062], [72, 0.000055]], true),
  exposure: makeTrack([[0, 0.96], [12, 0.86], [24, 0.70], [34, 0.60], [41, 0.70], [46, 0.78], [49.8, 0.96], [53, 0.79], [60, 0.68], [72, 0.66]], true),
  vol: makeTrack([[0, 0.0015], [14, 0.0017], [28, 0.0011], [37, 0.0011], [44, 0.0024], [53, 0.0006], [72, 0.00048]], true),
  rays: makeTrack([[0, 0.14], [16, 0.18], [26, 0.27], [36, 0.22], [44, 0.30], [50, 0.46], [58, 0.32], [66, 0.38], [72, 0.40]], true),
  bloom: makeTrack([[0, 0.055], [46, 0.065], [50, 0.11], [54, 0.07], [72, 0.07]], true),
};

function sunVector(azDeg, elDeg, out = V3()) {
  const a = azDeg * DEG, e = elDeg * DEG;
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

// everything the renderer needs at time t
function direct(t) {
  const boat = boatState(t);
  const [behind, height, side, tx, ty, ahead, fov] = SHOT_TRACKS.map(f => f(t));
  const hh = (a, s) => noise3(t * s, a, 3.7);
  const sm = boatState(t).x * 0.2 + boatX(t) * 0.8;
  const cam = V3(sm * 0.65 + side + hh(1, 0.31) * 0.5, Math.max(2.2, height + hh(2, 0.27) * 0.32), boat.z + behind + hh(3, 0.21) * 0.4);
  const target = V3(sm * 0.35 + tx + hh(4, 0.2) * 1.6, ty + hh(5, 0.17) * 1.1, boat.z - ahead);
  const roll = hh(6, 0.13) * 0.016;
  const gold = smooth(39, 55, t);
  return {
    t, boat, cam, target, fov, roll, gold,
    sun: sunVector(trk.sunAz(t), trk.sunEl(t)),
    sunColor: V3(lerp(3.7, 4.1, gold), lerp(2.55, 2.38, gold), lerp(1.50, 1.10, gold)),
    fogWarm: V3(lerp(0.92, 1.10, gold), lerp(0.64, 0.64, gold), lerp(0.42, 0.38, gold)),
    fogCool: V3(lerp(0.24, 0.36, gold), lerp(0.40, 0.45, gold), lerp(0.62, 0.70, gold)),
    fog: trk.fog(t), haze: trk.haze(t), exposure: trk.exposure(t), vol: trk.vol(t), rays: trk.rays(t), bloom: trk.bloom(t),
    fade: smooth(0.02, 2.6, t) * (1 - smooth(DURATION - 2.2, DURATION - 0.12, t)),
  };
}
