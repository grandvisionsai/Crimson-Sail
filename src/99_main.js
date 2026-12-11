// ---------- assembly, rendering, playback and export ----------
const params = new URLSearchParams(location.search);
const HARNESS = params.get('harness');
const canvas = document.getElementById('film');
const post = (path, body) => fetch(path, { method: 'POST', body });
const log = msg => { console.log(msg); if (HARNESS) return post('/log', String(msg)); };
if (HARNESS) {
  const report = m => post('/error', String(m));
  window.addEventListener('error', e => report(e.message + ' @' + e.lineno));
  window.addEventListener('unhandledrejection', e => report(e.reason?.stack || e.reason));
  for (const k of ['warn', 'error']) {
    const old = console[k].bind(console);
    console[k] = (...a) => { old(...a); post('/log', `console.${k}: ` + a.map(String).join(' ').slice(0, 2400)); };
  }
}

function makeShadow(size) {
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
  cam.layers.enableAll();
  const matrix = new THREE.Matrix4();
  const corners = Array.from({ length: 8 }, () => V3());
  return {
    rt, cam, depth, matrix,
    fit(sun, min, max, lift = 900) {
      const c = V3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      cam.position.copy(c).addScaledVector(sun, 3000);
      cam.lookAt(c);
      cam.updateMatrixWorld();
      const lo = V3(1e9, 1e9, 1e9), hi = V3(-1e9, -1e9, -1e9);
      corners.forEach((p, i) => {
        p.set(i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]).applyMatrix4(cam.matrixWorldInverse);
        lo.min(p); hi.max(p);
      });
      cam.left = lo.x; cam.right = hi.x; cam.bottom = lo.y; cam.top = hi.y;
      cam.near = Math.max(1, -hi.z - lift); cam.far = -lo.z + 60;
      cam.updateProjectionMatrix();
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    },
  };
}

async function buildFilm(progress) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  await log('GPU: ' + (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'));

  const step = async (p, text) => { progress(p, text); await log(text); await tick(); };
  await step(0.02, 'mixing pigments');
  U.uNoise3.value = makeNoise3D();
  U.uRipple.value = makeRippleTexture();
  U.uCaustic.value = makeCausticTexture();

  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = true;
  await step(0.07, 'painting the sky');
  const sky = await makeSky(renderer, sunVector(37, 12.5), p => progress(0.07 + p * 0.13, 'painting the sky'));
  scene.add(sky);

  await step(0.22, 'carving the canyon');
  buildCanyon(scene);
  await step(0.34, 'sculpting the water bearer');
  const female = await buildStatue(scene, true, p => progress(0.34 + p * 0.12, 'sculpting the water bearer'));
  await step(0.47, 'sculpting the sun king');
  const male = await buildStatue(scene, false, p => progress(0.47 + p * 0.12, 'sculpting the sun king'));
  const statues = { female, male };

  await step(0.60, 'flooding the sea floor');
  buildSeabed(scene);
  {
    // a fallen colossus' face, gazing up through the clear water
    const head = new THREE.Mesh(female.headGeo, makeMarbleMat({ drowned: 1 }));
    head.scale.setScalar(1.3);
    head.position.set(-10.5, -8.0, -50);
    head.rotation.set(-1.28, 0.18, 0.5);
    head.layers.set(LAYER_UNDER_ONLY);
    scene.add(head);
  }
  const fish = buildFish(scene);

  await step(0.66, 'raising the white city');
  buildBay(scene);
  await step(0.80, 'rigging the crimson sail');
  const boat = buildBoat(scene);
  await step(0.83, 'releasing the gulls and the falls');
  const birds = buildBirds(scene, statues);
  const fx = buildWaterFx(scene, statues);
  await step(0.86, 'charting the water');
  const water = buildWater(scene, statues, fx.impacts);

  // ---- shadows ----
  const shadowA = makeShadow(4096), shadowB = makeShadow(4096), shadowC = makeShadow(1024);
  U.uShadowA.value = shadowA.depth; U.uShadowB.value = shadowB.depth; U.uShadowC.value = shadowC.depth;
  U.uShadowMatA.value = shadowA.matrix; U.uShadowMatB.value = shadowB.matrix; U.uShadowMatC.value = shadowC.matrix;
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const renderShadow = (shadow, boatOnly) => {
    const saved = meshes.map(o => [o.material, o.visible]);
    for (const o of meshes) {
      const sm = o.userData.shadowMat;
      if (sm && !!o.userData.boat === boatOnly) o.material = sm; else o.visible = false;
    }
    renderer.setRenderTarget(shadow.rt);
    renderer.clear();
    renderer.render(scene, shadow.cam);
    meshes.forEach((o, i) => { o.material = saved[i][0]; o.visible = saved[i][1]; });
  };

  const pipeline = makePipeline(renderer, { samples: 4 });
  const camera = new THREE.PerspectiveCamera(55, BAR_ASPECT, 0.6, 40000);
  camera.layers.enable(LAYER_WATER);
  const reflCam = camera.clone(), refrCam = camera.clone();
  // the mirror must never see the water itself, or it feeds back into its own reflection frame after frame
  reflCam.layers.set(0);
  const view = { w: 0, h: 0, outW: 0, outH: 0, bar: 0 };
  const lastSun = V3();
  const invVP = new THREE.Matrix4();
  const fwd = V3(), up = V3(), tmp = V3();

  function resize(outW, outH, scale = 1) {
    view.outW = outW; view.outH = outH;
    view.bar = Math.max(0, (1 - outW / outH / BAR_ASPECT) / 2);
    view.w = Math.round(outW * scale / 2) * 2;
    view.h = Math.round(outH * (1 - 2 * view.bar) * scale / 2) * 2;
    renderer.setSize(outW, outH, false);
    pipeline.resize(view.w, view.h, outW, outH);
  }

  function renderSubframe(t, jx, jy, weight, first, seed) {
    const s = direct(t);
    const T = pipeline.targets;
    U.uTime.value = t;
    U.uSunDir.value.copy(s.sun);
    U.uSunColor.value.copy(s.sunColor);
    U.uFogWarm.value.copy(s.fogWarm);
    U.uFogCool.value.copy(s.fogCool);
    U.uFogDensity.value = s.fog;
    U.uHaze.value = s.haze;

    const b = s.boat;
    boat.group.position.set(b.x, b.y, b.z);
    boat.group.rotation.set(b.pitch, b.yaw, b.roll, 'YXZ');
    boat.update(t);

    camera.position.copy(s.cam);
    camera.up.set(0, 1, 0);
    camera.lookAt(s.target);
    camera.rotateZ(s.roll);
    camera.fov = s.fov;
    camera.aspect = view.w / view.h;
    camera.setViewOffset(view.w, view.h, jx, jy, view.w, view.h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    birds(t, camera);
    fish(t);
    water.mesh.position.set(camera.position.x, 0, camera.position.z);
    water.uniforms.uBoat.value.set(b.x, b.z, b.fx, b.fz);

    if (lastSun.distanceTo(s.sun) > 0.0015) {
      lastSun.copy(s.sun);
      shadowA.fit(s.sun, [-340, -15, -960], [340, 560, 300]);
      shadowB.fit(s.sun, [-1400, -10, -3250], [1400, 460, -700]);
      boat.group.updateMatrixWorld(true);
      renderShadow(shadowA, false);
      renderShadow(shadowB, false);
    }
    shadowC.fit(s.sun, [b.x - 9, -2, b.z - 10], [b.x + 9, 13, b.z + 10], 20);
    renderShadow(shadowC, true);

    // mirrored view for reflections
    reflCam.fov = camera.fov;
    reflCam.projectionMatrix.copy(camera.projectionMatrix);
    reflCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    camera.getWorldDirection(fwd);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    reflCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    reflCam.up.set(up.x, -up.y, up.z);
    reflCam.lookAt(tmp.set(reflCam.position.x + fwd.x, reflCam.position.y - fwd.y, reflCam.position.z + fwd.z));
    reflCam.updateMatrixWorld();
    U.uCamPos.value.copy(reflCam.position);
    U.uClipDir.value = 1;
    U.uFogOn.value = 1;
    renderer.setRenderTarget(T.refl);
    renderer.render(scene, reflCam);

    // what lies beneath
    refrCam.position.copy(camera.position);
    refrCam.quaternion.copy(camera.quaternion);
    refrCam.projectionMatrix.copy(camera.projectionMatrix);
    refrCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    refrCam.layers.set(LAYER_UNDER);
    refrCam.layers.enable(LAYER_UNDER_ONLY);
    refrCam.updateMatrixWorld();
    U.uCamPos.value.copy(camera.position);
    U.uClipDir.value = -1;
    U.uFogOn.value = 0;
    renderer.setRenderTarget(T.refr);
    renderer.render(scene, refrCam);

    U.uClipDir.value = 0;
    U.uFogOn.value = 1;
    const w = water.uniforms;
    w.uRefl.value = T.refl.texture;
    w.uRefr.value = T.refr.texture;
    w.uRefrDepth.value = T.refr.depthTexture;
    w.uReflMat.value.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);
    invVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    w.uInvViewProj.value.copy(invVP);
    w.uRes.value.set(view.w, view.h);
    renderer.setRenderTarget(T.main);
    renderer.render(scene, camera);

    pipeline.vol.uDensity.value = s.vol;
    pipeline.volumetrics(invVP, seed);
    pipeline.accumulate(weight, first);
    return s;
  }

  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = (i / b) | 0; } return r; };

  // one finished frame: `samples` sub-frames give anti-aliasing and 180-degree motion blur
  function renderFrame(t, samples = 1, fps = 30, toScreen = true) {
    let state;
    for (let i = 0; i < samples; i++) {
      const ts = samples > 1 ? Math.max(0, t + ((i + 0.5) / samples - 0.5) * (0.5 / fps)) : t;
      const jx = samples > 1 ? halton(i + 1, 2) - 0.5 : 0, jy = samples > 1 ? halton(i + 1, 3) - 0.5 : 0;
      const seed = samples > 1 ? (Math.floor(t * fps) % 7) + i / samples : 0.37;
      state = renderSubframe(ts, jx, jy, 1 / samples, i === 0, seed);
    }
    const f = pipeline.final;
    const sunPos = tmp.copy(camera.position).addScaledVector(state.sun, 10000);
    camera.getWorldDirection(fwd);
    const facing = fwd.dot(state.sun);
    sunPos.project(camera);
    f.uSunUv.value.set(sunPos.x * 0.5 + 0.5, sunPos.y * 0.5 + 0.5);
    const inFrame = facing > 0.2 ? clamp(1.25 - Math.max(Math.abs(sunPos.x), Math.abs(sunPos.y)), 0, 1) : 0;
    f.uSunVis.value = inFrame * smooth(40, 52, t);
    f.uRays.value = facing > 0.25 ? state.rays * smooth(0.25, 0.7, facing) : 0;
    f.uExposure.value = state.exposure;
    f.uWarmth.value = smooth(46, 60, t);
    f.uFade.value = state.fade;
    f.uBar.value = view.bar;
    f.uSeed.value = (Math.floor(t * fps) % 97) / 97;
    f.uBloomAmt.value = state.bloom;
    f.uAspect.value = view.w / view.h;
    pipeline.present(toScreen);
  }

  const read = async () => {
    const buf = new Uint8Array(view.outW * view.outH * 4);
    await renderer.readRenderTargetPixelsAsync(pipeline.targets.out, 0, 0, view.outW, view.outH, buf);
    return buf;
  };
  return { renderer, resize, renderFrame, read, view };
}

// ---------- export jobs driven by harness.mjs ----------
async function runHarness() {
  const num = (k, d) => (params.has(k) ? Number(params.get(k)) : d);
  if (HARNESS === 'audio') {
    await post('/audio', encodeWav(await renderSoundtrack(() => {})));
    return post('/done', '');
  }
  const film = await buildFilm(() => {});
  const w = num('w', HARNESS === 'video' ? 1920 : 1280), h = Math.round((w * 9) / 16);
  const ss = num('ss', HARNESS === 'video' ? 4 : 2), fps = num('fps', 30);
  film.resize(w, h);
  await log(`rendering ${w}x${h}, ${ss} sub-frames`);
  if (HARNESS === 'stills') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    for (const t of params.get('times').split(',').map(Number)) {
      const t0 = performance.now();
      film.renderFrame(t, ss, fps, false);
      const buf = await film.read();
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      ctx.putImageData(img, 0, 0);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      await post(`/still?name=t${t.toFixed(1).padStart(5, '0')}.png`, blob);
      await log(`still t=${t} in ${(performance.now() - t0).toFixed(0)} ms`);
    }
  } else {
    if (typeof renderSoundtrack === 'function' && params.get('audio') !== '0') {
      await log('composing soundtrack');
      await post('/audio', encodeWav(await renderSoundtrack(() => {})));
    }
    const from = num('from', 0), to = num('to', DURATION);
    const total = Math.round((to - from) * fps);
    for (let i = 0; i < total; i++) {
      film.renderFrame(from + i / fps, ss, fps, false);
      await post(`/frame?w=${w}&h=${h}&fps=${fps}`, await film.read());
    }
  }
  await post('/done', '');
}

// ---------- interactive player ----------
async function runPlayer() {
  const ui = document.getElementById('ui'), btn = document.getElementById('play');
  const fill = document.getElementById('fill'), status = document.getElementById('status');
  const progress = (p, text) => { fill.style.width = `${(p * 100).toFixed(0)}%`; status.textContent = text; };
  let film, soundtrack;
  try {
    const score = renderSoundtrack(); // renders on audio threads while the world is built
    score.catch(() => {});
    film = await buildFilm((p, t) => progress(p * 0.88, t));
    progress(0.9, 'composing the score');
    await tick();
    soundtrack = await score;
  } catch (e) {
    console.error(e);
    status.textContent = 'could not build the film: ' + e.message;
    return;
  }

  let scale = 1, size = [0, 0];
  const fit = () => {
    const w = Math.min(window.innerWidth, (window.innerHeight * 16) / 9);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const outW = Math.min(1920, Math.round((w * dpr) / 2) * 2), outH = Math.round((outW * 9) / 32) * 2;
    canvas.style.width = `${Math.round(w)}px`;
    canvas.style.height = `${Math.round((w * 9) / 16)}px`;
    size = [outW, outH];
    film.resize(outW, outH, scale);
  };
  fit();
  film.renderFrame(8, 1);
  progress(1, 'ready');
  btn.disabled = false;

  let ac = null, source = null, startedAt = 0, playing = false, paused = false, now = 0;
  let frames = 0, acc = 0, last = 0;
  const startAudio = at => {
    source?.stop();
    source = ac.createBufferSource();
    source.buffer = soundtrack;
    source.connect(ac.destination);
    source.start(0, at);
    startedAt = ac.currentTime - at;
  };
  const loop = ts => {
    if (!playing) return;
    requestAnimationFrame(loop);
    if (paused) return;
    now = Math.min(DURATION, ac.currentTime - startedAt);
    film.renderFrame(now, 1);
    // keep it smooth on slower machines
    if (last) { acc += ts - last; frames++; }
    last = ts;
    if (frames >= 45) {
      const ms = acc / frames; frames = 0; acc = 0;
      const next = ms > 24 ? Math.max(0.5, scale - 0.12) : ms < 17.5 ? Math.min(1, scale + 0.06) : scale;
      if (Math.abs(next - scale) > 0.01) { scale = next; film.resize(size[0], size[1], scale); }
    }
    if (now >= DURATION) {
      playing = false;
      btn.textContent = 'Watch again';
      ui.classList.remove('hidden');
    }
  };
  const play = async () => {
    ac ||= new AudioContext();
    await ac.resume();
    startAudio(0);
    ui.classList.add('hidden');
    paused = false; last = 0;
    if (!playing) { playing = true; requestAnimationFrame(loop); }
  };
  btn.onclick = play;
  window.addEventListener('keydown', async e => {
    if (e.code === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    if (!ac) return;
    if (e.code === 'Space' && playing) { e.preventDefault(); paused = !paused; paused ? await ac.suspend() : await ac.resume(); last = 0; }
    if (e.code === 'KeyR') play();
  });
  window.addEventListener('resize', () => { fit(); if (!playing || paused) film.renderFrame(playing ? now : 8, 1); });
  window.__film = { film, seek: t => { film.renderFrame(t, 1); ui.classList.add('hidden'); } };
}

if (HARNESS) runHarness().catch(e => post('/error', e.stack || String(e)));
else runPlayer();
