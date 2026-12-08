/**
 * TrendFX Studio — Main Browser Controller
 *
 * Runs 100% client-side (Vercel Free Tier compatible):
 *   - MediaPipe HandLandmarker (2-hand gesture detection)
 *   - MediaPipe ImageSegmenter (Selfie Segmenter, active ONLY for Laser/Disco behind-person mode)
 *   - Portrait (9:16) default + Landscape (16:9) live switch
 *   - Reference background music starts automatically when clicking "Mulai"
 *   - Live video recording with effects + music baked in
 */

import { GestureTracker, HAND_CONNECTIONS } from './gestures.js';
import { EffectsManager } from './effects.js';

const MP_VISION_BUNDLE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const MP_WASM_ROOT =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const SEG_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

// DOM references
const els = {
  body: document.body,
  video: document.getElementById('webcam'),
  canvas: document.getElementById('outputCanvas'),
  stageFrame: document.getElementById('stageFrame'),
  startOverlay: document.getElementById('startOverlay'),
  btnStart: document.getElementById('btnStart'),
  btnStopCamera: document.getElementById('btnStopCamera'),
  loadingStatus: document.getElementById('loadingStatus'),
  loadingText: document.getElementById('loadingText'),
  errorBox: document.getElementById('errorBox'),

  btnPortrait: document.getElementById('btnPortrait'),
  btnLandscape: document.getElementById('btnLandscape'),
  cameraSelect: document.getElementById('cameraSelect'),
  statusPill: document.getElementById('statusPill'),
  statusText: document.getElementById('statusText'),

  holdBar: document.getElementById('holdBar'),
  holdFill: document.getElementById('holdFill'),
  camTopHud: document.getElementById('camTopHud'),
  camBottomHud: document.getElementById('camBottomHud'),
  fpsLabel: document.getElementById('fpsLabel'),
  orientLabel: document.getElementById('orientLabel'),
  recBadge: document.getElementById('recBadge'),
  recTimer: document.getElementById('recTimer'),
  activeEffectPill: document.getElementById('activeEffectPill'),
  activeEffectEmoji: document.getElementById('activeEffectEmoji'),
  activeEffectText: document.getElementById('activeEffectText'),

  bgmAudio: document.getElementById('bgmAudio'),
  btnMusicToggle: document.getElementById('btnMusicToggle'),
  btnMusicRestart: document.getElementById('btnMusicRestart'),
  iconPlay: document.getElementById('iconPlay'),
  iconPause: document.getElementById('iconPause'),
  eqBars: document.getElementById('eqBars'),
  musicTime: document.getElementById('musicTime'),
  volumeSlider: document.getElementById('volumeSlider'),
  chkLoop: document.getElementById('chkLoop'),

  btnRecord: document.getElementById('btnRecord'),
  btnRecordLabel: document.getElementById('btnRecordLabel'),
  btnMirror: document.getElementById('btnMirror'),
  btnSkeleton: document.getElementById('btnSkeleton'),
  btnBehindLaser: document.getElementById('btnBehindLaser'),
  btnHud: document.getElementById('btnHud'),
  btnClearEffect: document.getElementById('btnClearEffect'),
  gestureButtons: Array.from(document.querySelectorAll('.gesture-item')),
};

// App state
const state = {
  running: false,
  orientation: 'portrait', // 'portrait' (9:16) | 'landscape' (16:9)
  mirror: true,
  showSkeleton: false,
  behindLaser: true,
  showHud: true,
  stream: null,
  selectedDeviceId: '',
  rafId: 0,
  lastFrameTime: 0,
  lastVideoTs: -1,
  fpsSmooth: 30,

  // MediaPipe models
  handLandmarker: null,
  imageSegmenter: null,
  modelsReady: false,

  // Music & Recording state
  wantMusicPlaying: false,
  audioCtx: null,
  audioBuffer: null,
  recAudioSource: null,
  recorder: null,
  recordedChunks: [],
  recStartMs: 0,
};

const tracker = new GestureTracker({ holdSeconds: 0.25, lingerSeconds: 2.8 });
const effects = new EffectsManager();

// Offscreen cropped & mirrored camera canvas (keeps landmarks & mask pixel-aligned!)
const sourceCanvas = document.createElement('canvas');
const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: false });
const outCtx = els.canvas.getContext('2d');

// Mask buffers for smooth behind-the-person laser segmentation
const segInputCanvas = document.createElement('canvas');
const segInputCtx = segInputCanvas.getContext('2d');
const rawMaskCanvas = document.createElement('canvas');
const rawMaskCtx = rawMaskCanvas.getContext('2d');
const featherMaskCanvas = document.createElement('canvas');
const featherMaskCtx = featherMaskCanvas.getContext('2d');
let smoothMaskArr = null;
let maskImageData = null;

function getTargetSize() {
  return state.orientation === 'portrait' ? { w: 540, h: 960 } : { w: 960, h: 540 };
}

function applyOrientation(mode) {
  state.orientation = mode;
  els.body.dataset.orientation = mode;
  els.stageFrame.classList.toggle('portrait', mode === 'portrait');
  els.stageFrame.classList.toggle('landscape', mode === 'landscape');
  els.btnPortrait.classList.toggle('active', mode === 'portrait');
  els.btnLandscape.classList.toggle('active', mode === 'landscape');
  els.orientLabel.textContent = mode === 'portrait' ? '9:16' : '16:9';

  const { w, h } = getTargetSize();
  els.canvas.width = w;
  els.canvas.height = h;
  sourceCanvas.width = w;
  sourceCanvas.height = h;
  smoothMaskArr = null;
}

function setStatus(label, mode = 'idle') {
  els.statusText.textContent = label;
  els.statusPill.classList.toggle('live', mode === 'live');
  els.statusPill.classList.toggle('recording', mode === 'recording');
}

function showError(msg) {
  if (!msg) {
    els.errorBox.classList.add('hidden');
    els.errorBox.textContent = '';
    return;
  }
  els.errorBox.textContent = msg;
  els.errorBox.classList.remove('hidden');
}

function setLoading(visible, text = '') {
  els.loadingStatus.classList.toggle('hidden', !visible);
  if (text) els.loadingText.textContent = text;
}

/* ==========================================================================
   Music Player (Native <audio> playback — 100% reliable on Android & iOS!)
   ========================================================================== */
function playMusic(restart = false) {
  state.wantMusicPlaying = true;
  if (restart) {
    try {
      els.bgmAudio.currentTime = 0;
    } catch {
      // Ignore if metadata not loaded yet
    }
  }
  els.bgmAudio.muted = false;
  els.bgmAudio.volume = parseFloat(els.volumeSlider.value);
  els.bgmAudio.loop = els.chkLoop.checked;

  // Call .play() synchronously inside user gesture (no await before play!)
  const playPromise = els.bgmAudio.play();
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise
      .then(() => {
        updateMusicUI();
      })
      .catch((err) => {
        console.warn('[Audio] Playback blocked or interrupted:', err);
        updateMusicUI();
      });
  } else {
    updateMusicUI();
  }
}

function pauseMusic() {
  state.wantMusicPlaying = false;
  els.bgmAudio.pause();
  updateMusicUI();
}

async function getRecordingAudioStream() {
  // 1. Chrome (Desktop & Android): captureStream() taps <audio> without muting speakers
  if (typeof els.bgmAudio.captureStream === 'function') {
    try {
      const s = els.bgmAudio.captureStream();
      if (s && s.getAudioTracks().length > 0) return { stream: s, cleanup: () => {} };
    } catch (err) {
      console.warn('[Audio] captureStream fallback:', err);
    }
  }

  // 2. Fallback (Safari / Firefox): decode MP3 into a separate Web Audio buffer ONLY for recorder
  try {
    const AudioContextCls = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCls) return { stream: null, cleanup: () => {} };
    if (!state.audioCtx) state.audioCtx = new AudioContextCls();
    if (state.audioCtx.state === 'suspended') await state.audioCtx.resume();
    if (!state.audioBuffer) {
      const resp = await fetch('./audio/bgm.mp3');
      const arr = await resp.arrayBuffer();
      state.audioBuffer = await state.audioCtx.decodeAudioData(arr);
    }
    const dest = state.audioCtx.createMediaStreamDestination();
    const src = state.audioCtx.createBufferSource();
    src.buffer = state.audioBuffer;
    src.loop = els.chkLoop.checked;
    const gain = state.audioCtx.createGain();
    gain.gain.value = els.bgmAudio.paused ? 0 : parseFloat(els.volumeSlider.value);
    src.connect(gain);
    gain.connect(dest);
    const offset = state.audioBuffer.duration > 0
      ? (els.bgmAudio.currentTime % state.audioBuffer.duration)
      : 0;
    src.start(0, offset);
    return {
      stream: dest.stream,
      cleanup: () => {
        try { src.stop(); } catch {}
        try { src.disconnect(); } catch {}
      },
    };
  } catch (err) {
    console.warn('[Audio] Recorder audio fallback failed:', err);
    return { stream: null, cleanup: () => {} };
  }
}

function updateMusicUI() {
  const playing = !els.bgmAudio.paused && !els.bgmAudio.ended;
  els.iconPlay.classList.toggle('hidden', playing);
  els.iconPause.classList.toggle('hidden', !playing);
  els.eqBars.classList.toggle('paused', !playing);
}

function fmtTime(sec) {
  if (!Number.isFinite(sec)) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

els.bgmAudio.addEventListener('timeupdate', () => {
  els.musicTime.textContent = `${fmtTime(els.bgmAudio.currentTime)} / ${fmtTime(els.bgmAudio.duration || 16)}`;
});
els.bgmAudio.addEventListener('play', updateMusicUI);
els.bgmAudio.addEventListener('pause', updateMusicUI);
els.bgmAudio.addEventListener('ended', updateMusicUI);

/* ==========================================================================
   MediaPipe Models Initialization (HandLandmarker + Selfie ImageSegmenter)
   ========================================================================== */
async function initModels() {
  if (state.modelsReady) return;
  setLoading(true, 'Memuat engine AI MediaPipe...');

  const vision = await import(MP_VISION_BUNDLE);
  const { FilesetResolver, HandLandmarker, ImageSegmenter } = vision;
  const fileset = await FilesetResolver.forVisionTasks(MP_WASM_ROOT);

  setLoading(true, 'Memuat model deteksi tangan...');
  try {
    state.handLandmarker = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  } catch {
    state.handLandmarker = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  setLoading(true, 'Memuat segmentasi orang (Laser Belakang)...');
  try {
    state.imageSegmenter = await ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: SEG_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  } catch {
    try {
      state.imageSegmenter = await ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: SEG_MODEL_URL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } catch (err) {
      console.warn('[Segmenter] Unavailable, falling back to full-frame laser:', err);
      state.imageSegmenter = null;
    }
  }

  state.modelsReady = true;
  setLoading(false);
}

/* ==========================================================================
   Camera Stream & Device Enumeration (supports Laptop, DroidCam, Mobile)
   ========================================================================== */
async function populateCameraList() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const cams = devices.filter((d) => d.kind === 'videoinput');

  const prev = state.selectedDeviceId || els.cameraSelect.value;
  els.cameraSelect.innerHTML = '';
  if (cams.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Kamera Default';
    els.cameraSelect.appendChild(opt);
    return;
  }

  cams.forEach((cam, idx) => {
    const opt = document.createElement('option');
    opt.value = cam.deviceId;
    opt.textContent = cam.label || `Kamera ${idx + 1}`;
    els.cameraSelect.appendChild(opt);
  });

  if (prev && cams.some((c) => c.deviceId === prev)) {
    els.cameraSelect.value = prev;
  }
}

async function startCameraStream(deviceId = '') {
  stopCameraStream();

  const videoConstraints = deviceId
    ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
    : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };

  const stream = await navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: false,
  });

  state.stream = stream;
  els.video.srcObject = stream;
  await els.video.play();

  const track = stream.getVideoTracks()[0];
  if (track?.getSettings) {
    const settings = track.getSettings();
    if (settings.deviceId) state.selectedDeviceId = settings.deviceId;
  }
  await populateCameraList();
}

function stopCameraStream() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  els.video.srcObject = null;
}

/* ==========================================================================
   Frame Cropping (Cover), Segmentation Mask, Skeleton Drawing & Render Loop
   ========================================================================== */
function drawCroppedVideoToSource(w, h) {
  const vw = els.video.videoWidth;
  const vh = els.video.videoHeight;
  if (!vw || !vh) return false;

  // Object-fit: cover crop so portrait 9:16 & landscape 16:9 never stretch
  const srcRatio = vw / vh;
  const dstRatio = w / h;
  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (srcRatio > dstRatio) {
    sw = vh * dstRatio;
    sx = (vw - sw) * 0.5;
  } else {
    sh = vw / dstRatio;
    sy = (vh - sh) * 0.5;
  }

  sourceCtx.save();
  if (state.mirror) {
    sourceCtx.translate(w, 0);
    sourceCtx.scale(-1, 1);
  }
  sourceCtx.drawImage(els.video, sx, sy, sw, sh, 0, 0, w, h);
  sourceCtx.restore();
  return true;
}

function computePersonMaskCanvas(w, h, tsMs) {
  if (!state.imageSegmenter || !state.behindLaser) return null;

  // Downscale to ~256px on longest edge for blazing-fast segmentation
  const scale = Math.min(1, 256 / Math.max(w, h));
  const sw = Math.max(64, Math.round(w * scale));
  const sh = Math.max(64, Math.round(h * scale));

  if (segInputCanvas.width !== sw || segInputCanvas.height !== sh) {
    segInputCanvas.width = sw;
    segInputCanvas.height = sh;
    rawMaskCanvas.width = sw;
    rawMaskCanvas.height = sh;
    featherMaskCanvas.width = sw;
    featherMaskCanvas.height = sh;
    smoothMaskArr = null;
    maskImageData = rawMaskCtx.createImageData(sw, sh);
  }

  segInputCtx.drawImage(sourceCanvas, 0, 0, sw, sh);
  const segResult = state.imageSegmenter.segmentForVideo(segInputCanvas, tsMs);
  if (!segResult?.confidenceMasks?.length) {
    segResult?.close?.();
    return null;
  }

  const conf = segResult.confidenceMasks[0].getAsFloat32Array();
  const len = sw * sh;
  if (!smoothMaskArr || smoothMaskArr.length !== len) {
    smoothMaskArr = new Float32Array(conf);
  } else {
    for (let i = 0; i < len; i++) {
      smoothMaskArr[i] = smoothMaskArr[i] * 0.25 + conf[i] * 0.75;
    }
  }
  segResult.close();

  // Fill alpha channel of rawMaskCanvas with crisp feathered silhouette
  const px = maskImageData.data;
  for (let i = 0; i < len; i++) {
    const m = Math.max(0, Math.min(1, (smoothMaskArr[i] - 0.18) / 0.66));
    const p4 = i * 4;
    px[p4] = 255;
    px[p4 + 1] = 255;
    px[p4 + 2] = 255;
    px[p4 + 3] = Math.round(m * 255);
  }
  rawMaskCtx.putImageData(maskImageData, 0, 0);

  // Soft edge feathering around hair & shoulders
  featherMaskCtx.clearRect(0, 0, sw, sh);
  featherMaskCtx.save();
  featherMaskCtx.filter = 'blur(2.5px)';
  featherMaskCtx.drawImage(rawMaskCanvas, 0, 0);
  featherMaskCtx.restore();
  return featherMaskCanvas;
}

function drawHandSkeleton(ctx, hands, w, h) {
  ctx.save();
  for (const lm of hands) {
    ctx.strokeStyle = '#3ceb5a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
    }
    ctx.stroke();

    for (const p of lm) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function syncEffectUI(activeGesture, holdProgress) {
  els.body.dataset.effect = activeGesture || 'none';

  // Hold progress indicator at top of stage
  if (holdProgress > 0.03 && holdProgress < 0.99) {
    els.holdBar.classList.add('visible');
    els.holdFill.style.width = `${Math.round(holdProgress * 100)}%`;
  } else {
    els.holdBar.classList.remove('visible');
    els.holdFill.style.width = '0%';
  }

  // Active gesture pill inside camera
  if (activeGesture && EffectsManager.LABELS[activeGesture]) {
    const info = EffectsManager.LABELS[activeGesture];
    els.activeEffectEmoji.textContent = info.emoji;
    els.activeEffectText.textContent = `${info.hint} → ${info.title}`;
    els.activeEffectPill.classList.add('active');
  } else {
    els.activeEffectEmoji.textContent = '🙌';
    els.activeEffectText.textContent = 'Tunjukkan gestur 2 tangan';
    els.activeEffectPill.classList.remove('active');
  }

  // Highlight active gesture card in control panel
  for (const btn of els.gestureButtons) {
    btn.classList.toggle('active', btn.dataset.effect === activeGesture);
  }
}

function renderLoop(nowMs) {
  if (!state.running) return;
  state.rafId = requestAnimationFrame(renderLoop);

  const dt = state.lastFrameTime ? Math.max(0.001, (nowMs - state.lastFrameTime) / 1000) : 1 / 30;
  state.lastFrameTime = nowMs;
  state.fpsSmooth = state.fpsSmooth * 0.9 + (1 / dt) * 0.1;

  const { w, h } = getTargetSize();
  if (!drawCroppedVideoToSource(w, h)) return;

  // Monotonically increasing timestamp for MediaPipe VIDEO mode
  let tsMs = Math.round(nowMs);
  if (tsMs <= state.lastVideoTs) tsMs = state.lastVideoTs + 1;
  state.lastVideoTs = tsMs;

  // 1. Hand landmark detection
  let hands = [];
  if (state.handLandmarker) {
    const res = state.handLandmarker.detectForVideo(sourceCanvas, tsMs);
    hands = res?.landmarks || [];
  }

  // 2. Gesture classification & iPhone-style hold/linger smoothing
  const gRes = tracker.update(hands, w, h, nowMs / 1000);

  // 3. Draw base webcam frame onto output canvas
  outCtx.clearRect(0, 0, w, h);
  outCtx.drawImage(sourceCanvas, 0, 0, w, h);

  // 4. Segment person ONLY when Laser/Disco effect is active or fading out
  let personMaskCanvas = null;
  if (effects.needsPersonMask(gRes.activeGesture)) {
    personMaskCanvas = computePersonMaskCanvas(w, h, tsMs);
  } else {
    smoothMaskArr = null;
  }

  // 5. Render active visual effects
  effects.render(
    outCtx,
    sourceCanvas,
    w,
    h,
    gRes.activeGesture,
    dt,
    gRes.origin,
    personMaskCanvas
  );

  // 6. Optional hand skeleton overlay
  if (state.showSkeleton && hands.length) {
    drawHandSkeleton(outCtx, hands, w, h);
  }

  // 7. Update HUDs
  els.fpsLabel.textContent = `${Math.round(state.fpsSmooth)} FPS`;
  syncEffectUI(gRes.activeGesture, gRes.holdProgress);

  if (state.recorder && state.recorder.state === 'recording') {
    els.recTimer.textContent = fmtTime((performance.now() - state.recStartMs) / 1000);
  }
}

/* ==========================================================================
   Start / Stop Experience (Triggers Camera + Reference Music Together!)
   ========================================================================== */
async function startStudio() {
  showError('');
  els.btnStart.disabled = true;

  // Start music IMMEDIATELY inside click gesture so browser autoplay is guaranteed!
  playMusic(true);

  try {
    setLoading(true, 'Meminta izin kamera...');
    await startCameraStream(els.cameraSelect.value);
    // On Android, opening the camera hardware can briefly interrupt <audio>; ensure it keeps playing
    if (state.wantMusicPlaying && els.bgmAudio.paused) {
      els.bgmAudio.play().catch(() => {});
    }
    await initModels();
    if (state.wantMusicPlaying && els.bgmAudio.paused) {
      els.bgmAudio.play().catch(() => {});
    }

    state.running = true;
    state.lastFrameTime = 0;
    els.startOverlay.classList.add('hidden');
    els.btnStopCamera.classList.remove('hidden');
    els.btnRecord.disabled = false;
    updateHudVisibility();
    setStatus('Kamera Aktif', 'live');

    state.rafId = requestAnimationFrame(renderLoop);
  } catch (err) {
    console.error(err);
    pauseMusic();
    stopCameraStream();
    setLoading(false);
    showError(
      err?.name === 'NotAllowedError'
        ? 'Izin kamera ditolak. Mohon izinkan akses kamera di browser lalu klik Mulai lagi.'
        : `Gagal memulai studio: ${err?.message || err}`
    );
  } finally {
    els.btnStart.disabled = false;
  }
}

function stopStudio() {
  if (state.recorder && state.recorder.state === 'recording') {
    stopRecording();
  }
  state.running = false;
  if (state.rafId) cancelAnimationFrame(state.rafId);
  stopCameraStream();
  pauseMusic();
  tracker.clear();
  syncEffectUI(null, 0);

  els.startOverlay.classList.remove('hidden');
  els.btnStopCamera.classList.add('hidden');
  els.camTopHud.classList.add('hidden');
  els.camBottomHud.classList.add('hidden');
  els.btnRecord.disabled = true;
  setStatus('Siap', 'idle');
}

function updateHudVisibility() {
  const show = state.running && state.showHud;
  els.camTopHud.classList.toggle('hidden', !show);
  els.camBottomHud.classList.toggle('hidden', !show);
}

/* ==========================================================================
   Video Recording (Canvas + Background Music Combined!)
   ========================================================================== */
async function startRecording() {
  if (!state.running || state.recorder) return;

  const videoStream = els.canvas.captureStream(30);
  const tracks = [...videoStream.getVideoTracks()];
  const audioBundle = await getRecordingAudioStream();
  state.recAudioSource = audioBundle.cleanup;
  if (audioBundle.stream) {
    tracks.push(...audioBundle.stream.getAudioTracks());
  }
  const combined = new MediaStream(tracks);

  const mimeCandidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

  state.recordedChunks = [];
  state.recorder = new MediaRecorder(combined, mimeType ? { mimeType } : undefined);
  state.recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) state.recordedChunks.push(e.data);
  };
  state.recorder.onstop = () => {
    if (state.recAudioSource) {
      state.recAudioSource();
      state.recAudioSource = null;
    }
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(state.recordedChunks, { type: mimeType || 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `trendfx_${state.orientation}_${stamp}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    state.recorder = null;
  };

  state.recStartMs = performance.now();
  state.recorder.start(250);
  els.btnRecord.classList.add('recording');
  els.btnRecordLabel.textContent = 'Stop & Simpan Video';
  els.recBadge.classList.remove('hidden');
  setStatus('Merekam...', 'recording');
}

function stopRecording() {
  if (!state.recorder) return;
  state.recorder.stop();
  els.btnRecord.classList.remove('recording');
  els.btnRecordLabel.textContent = 'Rekam Video + Musik';
  els.recBadge.classList.add('hidden');
  if (state.running) setStatus('Kamera Aktif', 'live');
}

/* ==========================================================================
   Event Listeners & Keyboard Shortcuts
   ========================================================================== */
els.btnStart.addEventListener('click', startStudio);
els.btnStopCamera.addEventListener('click', stopStudio);

els.btnPortrait.addEventListener('click', () => applyOrientation('portrait'));
els.btnLandscape.addEventListener('click', () => applyOrientation('landscape'));

els.cameraSelect.addEventListener('change', async () => {
  state.selectedDeviceId = els.cameraSelect.value;
  if (state.running) {
    try {
      await startCameraStream(state.selectedDeviceId);
    } catch (err) {
      showError(`Gagal mengganti kamera: ${err?.message || err}`);
    }
  }
});

els.btnMusicToggle.addEventListener('click', () => {
  if (els.bgmAudio.paused) playMusic(false);
  else pauseMusic();
});

els.btnMusicRestart.addEventListener('click', () => playMusic(true));

els.volumeSlider.addEventListener('input', () => {
  els.bgmAudio.volume = parseFloat(els.volumeSlider.value);
});

els.chkLoop.addEventListener('change', () => {
  els.bgmAudio.loop = els.chkLoop.checked;
});

els.btnRecord.addEventListener('click', () => {
  if (state.recorder && state.recorder.state === 'recording') stopRecording();
  else startRecording();
});

els.btnMirror.addEventListener('click', () => {
  state.mirror = !state.mirror;
  els.btnMirror.classList.toggle('active', state.mirror);
});

els.btnSkeleton.addEventListener('click', () => {
  state.showSkeleton = !state.showSkeleton;
  els.btnSkeleton.classList.toggle('active', state.showSkeleton);
});

els.btnBehindLaser.addEventListener('click', () => {
  state.behindLaser = !state.behindLaser;
  els.btnBehindLaser.classList.toggle('active', state.behindLaser);
});

els.btnHud.addEventListener('click', () => {
  state.showHud = !state.showHud;
  els.btnHud.classList.toggle('active', state.showHud);
  updateHudVisibility();
});

els.btnClearEffect.addEventListener('click', () => tracker.clear());

// Manual preview clicks on gesture cards
for (const btn of els.gestureButtons) {
  btn.addEventListener('click', () => {
    const effect = btn.dataset.effect;
    const { w, h } = getTargetSize();
    const origin = effect === 'love' ? [w * 0.5, h * 0.60] : [w * 0.5, h * 0.35];
    tracker.triggerManual(effect, origin);
  });
}

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  const { w, h } = getTargetSize();
  if (k === '1') tracker.triggerManual('rain', [w * 0.5, h * 0.12]);
  else if (k === '2') tracker.triggerManual('love', [w * 0.5, h * 0.60]);
  else if (k === '3') tracker.triggerManual('laser', [w * 0.5, h * 0.35]);
  else if (k === '4') tracker.triggerManual('fireworks', [w * 0.5, h * 0.45]);
  else if (k === '5') tracker.triggerManual('confetti', [w * 0.5, h * 0.20]);
  else if (k === '0' || k === ' ') {
    if (state.running) e.preventDefault();
    tracker.clear();
  } else if (k === 'm') els.btnMirror.click();
  else if (k === 'l') els.btnSkeleton.click();
  else if (k === 'h') els.btnHud.click();
  else if (k === 'p') applyOrientation('portrait');
  else if (k === 'r' && state.running) els.btnRecord.click();
});

// Initialize default portrait viewport & populate cameras if already permitted
applyOrientation('portrait');
populateCameraList().catch(() => {});
