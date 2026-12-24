import {
  Camera,
  CalendarDays,
  Dumbbell,
  HelpCircle,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  createElement,
} from 'lucide';
import { PushupFaceTracker } from './detector.js';
import {
  computeStats,
  deleteWorkoutRecord,
  formatDateKey,
  getAllWorkouts,
  saveWorkoutRecord,
} from './db.js';
import { getCheerMessage, getCheatWarningMessage, getPrepMessage, sound } from './sound.js';
import { getLang, t, toggleLang } from './i18n.js';
import { APP_VERSION } from './version.js';

// ---------- State ----------
const state = {
  mode: 'idle', // 'idle' | 'camera' | 'demo'
  target: 10,
  count: 0,
  downRatio: 1.3,
  stream: null,
  rafId: null,
  goalReachedInSet: false,
  demoAnim: null, // { startTime, duration }
  records: [],
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  selectedDate: formatDateKey(new Date()),
  activePhotoRecordId: null,
  activePhotoDataUrl: null,
  activePhotoReps: 0,
  lastAchievePhotoUrl: null,
  lastAchieveReps: 0,
  trainerId: 'iron',
  isPhoneUnstable: false,
  unstableUntil: 0,
  noFaceSince: 0,
  currentPromptType: null, // 'prep' | 'cheat' | null
  candidPhotoUrl: null,
  candidTimerId: null,
};

// ---------- DOM ----------
const el = {
  // Header
  langToggleBtn: document.getElementById('lang-toggle-btn'),
  soundToggleBtn: document.getElementById('sound-toggle-btn'),
  soundIconSlot: document.getElementById('sound-icon-slot'),
  settingsToggleBtn: document.getElementById('settings-toggle-btn'),
  settingsIconSlot: document.getElementById('settings-icon-slot'),
  settingsModal: document.getElementById('settings-modal'),
  settingsModalClose: document.getElementById('settings-modal-close'),
  settingsDoneBtn: document.getElementById('settings-done-btn'),
  quickTargetBtn: document.getElementById('quick-target-btn'),
  quickTargetValue: document.getElementById('quick-target-value'),
  sensitivitySlider: document.getElementById('sensitivity-slider'),
  sensitivityValue: document.getElementById('sensitivity-value'),
  depthThresholdLine: document.getElementById('depth-threshold-line'),

  // Views & Nav
  viewWorkout: document.getElementById('view-workout'),
  viewCalendar: document.getElementById('view-calendar'),
  viewHelp: document.getElementById('view-help'),
  navWorkout: document.getElementById('nav-workout'),
  navCalendar: document.getElementById('nav-calendar'),
  navHelp: document.getElementById('nav-help'),
  navWorkoutIcon: document.getElementById('nav-workout-icon'),
  navCalendarIcon: document.getElementById('nav-calendar-icon'),
  navHelpIcon: document.getElementById('nav-help-icon'),

  // Camera & HUD
  video: document.getElementById('camera-video'),
  canvas: document.getElementById('overlay-canvas'),
  flashOverlay: document.getElementById('flash-overlay'),
  idleOverlay: document.getElementById('camera-idle-overlay'),
  cameraBtnIcon: document.getElementById('camera-btn-icon'),
  startCameraBtn: document.getElementById('start-camera-btn'),
  startDemoBtn: document.getElementById('start-demo-btn'),
  hudTop: document.getElementById('hud-top'),
  poseStatusPill: document.getElementById('pose-status-pill'),
  poseStatusText: document.getElementById('pose-status-text'),
  recalibrateBtn: document.getElementById('recalibrate-btn'),
  trainerStage: document.getElementById('trainer-stage'),
  trainerCorner: document.getElementById('trainer-corner'),
  trainerAvatarImg: document.getElementById('trainer-avatar-img'),
  trainerCards: document.querySelectorAll('.trainer-card[data-trainer]'),
  cheerBubble: document.getElementById('cheer-bubble'),
  cheerText: document.getElementById('cheer-text'),
  depthMeterWrap: document.getElementById('depth-meter-wrap'),
  depthMeterFill: document.getElementById('depth-meter-fill'),
  depthRatioText: document.getElementById('depth-ratio-text'),
  hudBottom: document.getElementById('hud-bottom'),
  repCount: document.getElementById('rep-count'),
  repTargetDisplay: document.getElementById('rep-target-display'),
  repProgressFill: document.getElementById('rep-progress-fill'),
  activeControls: document.getElementById('active-controls'),
  demoRepBtn: document.getElementById('demo-rep-btn'),
  manualCaptureBtn: document.getElementById('manual-capture-btn'),
  stopCameraBtn: document.getElementById('stop-camera-btn'),

  // Target Controls
  targetMinusBtn: document.getElementById('target-minus-btn'),
  targetPlusBtn: document.getElementById('target-plus-btn'),
  targetInput: document.getElementById('target-input'),
  presetChips: document.querySelectorAll('.chip[data-target]'),

  // Today Strip
  todayTotalReps: document.getElementById('today-total-reps'),
  streakDays: document.getElementById('streak-days'),
  monthTotalReps: document.getElementById('month-total-reps'),

  // Calendar
  calMonthReps: document.getElementById('cal-month-reps'),
  calMonthDays: document.getElementById('cal-month-days'),
  calStreak: document.getElementById('cal-streak'),
  calPrevBtn: document.getElementById('cal-prev-btn'),
  calNextBtn: document.getElementById('cal-next-btn'),
  calTodayBtn: document.getElementById('cal-today-btn'),
  calMonthLabel: document.getElementById('cal-month-label'),
  calendarGrid: document.getElementById('calendar-grid'),
  selectedDateLabel: document.getElementById('selected-date-label'),
  selectedDateTotal: document.getElementById('selected-date-total'),
  dayRecordsList: document.getElementById('day-records-list'),
  dayDetailModal: document.getElementById('day-detail-modal'),
  dayDetailClose: document.getElementById('day-detail-close'),

  // Achievement Modal
  achieveModal: document.getElementById('achievement-modal'),
  achieveModalClose: document.getElementById('achieve-modal-close'),
  achieveTrainerImg: document.getElementById('achieve-trainer-img'),
  achieveTrainerQuote: document.getElementById('achieve-trainer-quote'),
  achieveTitle: document.getElementById('achieve-title'),
  achieveSubtitle: document.getElementById('achieve-subtitle'),
  capturedPhotoImg: document.getElementById('captured-photo-img'),
  achieveSaveCalendarBtn: document.getElementById('achieve-save-calendar-btn'),
  achieveShareBtn: document.getElementById('achieve-share-btn'),
  achieveDownloadLink: document.getElementById('achieve-download-link'),
  achieveContinueBtn: document.getElementById('achieve-continue-btn'),

  // Photo Lightbox Modal
  photoModal: document.getElementById('photo-modal'),
  photoModalClose: document.getElementById('photo-modal-close'),
  photoModalImg: document.getElementById('photo-modal-img'),
  photoModalReps: document.getElementById('photo-modal-reps'),
  photoModalTime: document.getElementById('photo-modal-time'),
  photoModalShare: document.getElementById('photo-modal-share'),
  photoModalDownload: document.getElementById('photo-modal-download'),
  photoModalDelete: document.getElementById('photo-modal-delete'),
};

const ctx = el.canvas.getContext('2d');

// ---------- Icons ----------
function renderIcon(slot, iconDef, size = 19) {
  slot.innerHTML = '';
  const svg = createElement(iconDef);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('stroke-width', '2.2');
  slot.appendChild(svg);
}

function initIcons() {
  renderIcon(el.soundIconSlot, sound.enabled ? Volume2 : VolumeX, 19);
  renderIcon(el.settingsIconSlot, SlidersHorizontal, 19);
  renderIcon(el.cameraBtnIcon, Camera, 19);
  renderIcon(el.navWorkoutIcon, Dumbbell, 20);
  renderIcon(el.navCalendarIcon, CalendarDays, 20);
  renderIcon(el.navHelpIcon, HelpCircle, 20);
}

// ---------- Tracker ----------
let cheerTimerId = null;

const tracker = new PushupFaceTracker({
  downRatio: state.downRatio,
  onDown: () => {
    sound.playDownBeep();
    // On the final rep's DOWN phase, 60% chance to snap candidly right at peak strain
    if (
      state.target >= 1 &&
      state.count === state.target - 1 &&
      !state.candidPhotoUrl &&
      Math.random() < 0.6
    ) {
      captureCandidSilently();
    }
  },
  onRep: () => {
    handleRepIncrement();
  },
  onStateChange: ({ phase, ratio, hasFace }) => {
    updateLiveStatus(phase, ratio, hasFace);
  },
});

function clearCandidCapture() {
  if (state.candidTimerId) {
    clearTimeout(state.candidTimerId);
    state.candidTimerId = null;
  }
  state.candidPhotoUrl = null;
}

function captureCandidSilently() {
  if (state.candidPhotoUrl || state.mode === 'idle') return;
  if (state.candidTimerId) {
    clearTimeout(state.candidTimerId);
    state.candidTimerId = null;
  }
  state.candidPhotoUrl = capturePhotoWithStamp(state.target, state.target);
}

function scheduleRandomCandidCapture() {
  clearCandidCapture();
  // Random delay between 250ms and 2200ms after reaching target - 1
  const delayMs = 250 + Math.floor(Math.random() * 1950);
  state.candidTimerId = setTimeout(() => {
    state.candidTimerId = null;
    if (state.mode !== 'idle' && !state.goalReachedInSet && !state.candidPhotoUrl) {
      captureCandidSilently();
    }
  }, delayMs);
}

function shouldShowCheer(count, target) {
  if (count === target) return true;
  if (count > 0 && count % 10 === 0) return true;
  if (target >= 5 && count === target - 1) return true;
  return false;
}

function handleRepIncrement() {
  if (state.mode === 'camera' && state.isPhoneUnstable) {
    return;
  }
  state.count += 1;
  updateCounterUI(true);

  const lang = getLang();
  const msg = getCheerMessage(state.count, state.target, lang, state.trainerId);

  if (state.count === state.target && !state.goalReachedInSet) {
    state.goalReachedInSet = true;
    showCheer(msg, 3000);
    sound.playShutter();
    setTimeout(() => sound.playFanfare(), 160);
    sound.playRepVoice(state.count, state.target, lang, state.trainerId, msg);
    captureAndSaveAchievement(msg);
  } else {
    sound.playRepCount();
    if (shouldShowCheer(state.count, state.target)) {
      showCheer(msg, 2200);
    }
    sound.playRepVoice(state.count, state.target, lang, state.trainerId, msg);

    // Entering the window [target - 1 .. target]: schedule random candid snap!
    if (state.count === state.target - 1) {
      scheduleRandomCandidCapture();
    }
  }
}

function bounceTrainer() {
  if (!el.trainerCorner) return;
  el.trainerCorner.classList.remove('bounce');
  void el.trainerCorner.offsetWidth;
  el.trainerCorner.classList.add('bounce');
  setTimeout(() => el.trainerCorner.classList.remove('bounce'), 220);
}

function showCheer(text, durationMs = 2200) {
  if (cheerTimerId) {
    clearTimeout(cheerTimerId);
    cheerTimerId = null;
  }
  state.currentPromptType = null;
  el.cheerText.textContent = text;
  el.cheerBubble.classList.remove('hidden');
  el.cheerBubble.classList.remove('pop');
  void el.cheerBubble.offsetWidth;
  el.cheerBubble.classList.add('pop');
  bounceTrainer();

  if (durationMs > 0) {
    cheerTimerId = setTimeout(() => {
      el.cheerBubble.classList.add('hidden');
      cheerTimerId = null;
    }, durationMs);
  }
}

function showPersistentPrompt(type, text) {
  if (state.currentPromptType === type && !el.cheerBubble.classList.contains('hidden')) {
    return;
  }
  if (cheerTimerId) {
    clearTimeout(cheerTimerId);
    cheerTimerId = null;
  }
  state.currentPromptType = type;
  el.cheerText.textContent = text;
  el.cheerBubble.classList.remove('hidden');
  el.cheerBubble.classList.remove('pop');
  void el.cheerBubble.offsetWidth;
  el.cheerBubble.classList.add('pop');
  bounceTrainer();
}

function clearPersistentPrompt(type) {
  if (state.currentPromptType === type) {
    state.currentPromptType = null;
    el.cheerBubble.classList.add('hidden');
  }
}

function updateCounterUI(bump = false) {
  el.repCount.textContent = String(state.count);
  el.repTargetDisplay.textContent = String(state.target);
  const pct = Math.min(100, Math.round((state.count / state.target) * 100));
  el.repProgressFill.style.width = `${pct}%`;

  if (bump) {
    el.repCount.classList.remove('bump');
    void el.repCount.offsetWidth;
    el.repCount.classList.add('bump');
    setTimeout(() => el.repCount.classList.remove('bump'), 220);
  }
}

function updateLiveStatus(_phase, ratio, hasFace) {
  const now = performance.now();

  if (state.mode === 'camera') {
    // 1. Check accelerometer anti-cheat (phone must rest flat on the floor)
    if (now < state.unstableUntil) {
      state.isPhoneUnstable = true;
      showPersistentPrompt('cheat', getCheatWarningMessage(getLang(), state.trainerId));
    } else {
      state.isPhoneUnstable = false;
      clearPersistentPrompt('cheat');

      // 2. If no face detected, prompt user to get ready
      if (!hasFace) {
        if (!state.noFaceSince) state.noFaceSince = now;
        if (now - state.noFaceSince > 700) {
          showPersistentPrompt('prep', getPrepMessage(getLang(), state.trainerId));
        }
      } else {
        state.noFaceSince = 0;
        clearPersistentPrompt('prep');
      }
    }
  }

  // Update depth meter (map ratio 1.0 -> 0%, downRatio * 1.15 -> 100%)
  const maxRatio = state.downRatio + 0.25;
  const pct = Math.max(0, Math.min(100, ((ratio - 0.95) / (maxRatio - 0.95)) * 100));
  const thresholdPct = Math.max(
    10,
    Math.min(90, ((state.downRatio - 0.95) / (maxRatio - 0.95)) * 100)
  );
  el.depthThresholdLine.style.bottom = `${thresholdPct}%`;
  el.depthMeterFill.style.height = `${pct}%`;
  el.depthMeterFill.classList.toggle('reached', ratio >= state.downRatio);
  el.depthRatioText.textContent = `${ratio.toFixed(2)}x`;
}

// ---------- Accelerometer Anti-Cheat Guard ----------
function handleDeviceMotion(event) {
  if (state.mode !== 'camera') return;
  const acc = event.acceleration;
  const accG = event.accelerationIncludingGravity;
  let unstable = false;

  // Check sudden linear movement (holding & shaking phone)
  if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
    const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
    if (mag > 1.8) unstable = true;
  }

  // Check if phone is tilted upright instead of flat on the floor (|z| near 9.8 when flat)
  if (accG && accG.z !== null && (accG.x !== null || accG.y !== null)) {
    const absZ = Math.abs(accG.z || 0);
    const total = Math.sqrt((accG.x || 0) ** 2 + (accG.y || 0) ** 2 + (accG.z || 0) ** 2);
    if (total > 5 && absZ < 6.5) {
      unstable = true;
    }
  }

  if (unstable) {
    state.unstableUntil = performance.now() + 1800;
  }
}

async function requestMotionPermissionIfNeeded() {
  if (
    typeof DeviceMotionEvent !== 'undefined' &&
    typeof DeviceMotionEvent.requestPermission === 'function'
  ) {
    try {
      await DeviceMotionEvent.requestPermission();
    } catch {
      // Ignore if denied or unsupported
    }
  }
}

function startMotionGuard() {
  state.isPhoneUnstable = false;
  state.unstableUntil = 0;
  window.addEventListener('devicemotion', handleDeviceMotion);
}

function stopMotionGuard() {
  window.removeEventListener('devicemotion', handleDeviceMotion);
  state.isPhoneUnstable = false;
  state.unstableUntil = 0;
}

// ---------- Camera & Demo Loop ----------
async function startCameraMode() {
  try {
    el.startCameraBtn.disabled = true;
    el.startCameraBtn.textContent = t('preparingCamera');

    await requestMotionPermissionIfNeeded();

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 720 },
        height: { ideal: 960 },
      },
      audio: false,
    });

    state.stream = stream;
    el.video.srcObject = stream;
    await el.video.play();

    await tracker.init();

    enterActiveMode('camera');
    loopCamera();
  } catch (err) {
    console.error('Camera start failed:', err);
    alert(t('cameraError'));
  } finally {
    el.startCameraBtn.disabled = false;
    el.startCameraBtn.innerHTML = '';
    const iconSpan = document.createElement('span');
    renderIcon(iconSpan, Camera, 19);
    const labelSpan = document.createElement('span');
    labelSpan.textContent = t('startCamera');
    el.startCameraBtn.append(iconSpan, labelSpan);
  }
}

function startDemoMode() {
  enterActiveMode('demo');
  loopDemo();
}

function enterActiveMode(mode) {
  state.mode = mode;
  state.count = 0;
  state.goalReachedInSet = false;
  state.noFaceSince = 0;
  state.currentPromptType = null;
  tracker.resetSession();
  updateCounterUI(false);

  if (mode === 'camera') {
    startMotionGuard();
  }

  el.idleOverlay.classList.add('hidden');
  el.hudTop.classList.remove('hidden');
  el.hudBottom.classList.remove('hidden');
  el.depthMeterWrap.classList.remove('hidden');
  el.activeControls.classList.remove('hidden');
  el.trainerStage.classList.remove('hidden');
  el.cheerBubble.classList.add('hidden');
  el.demoRepBtn.classList.toggle('hidden', mode !== 'demo');
}

function stopActiveMode() {
  stopMotionGuard();
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  el.video.srcObject = null;
  ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);

  state.mode = 'idle';
  state.demoAnim = null;

  el.idleOverlay.classList.remove('hidden');
  el.hudTop.classList.add('hidden');
  el.hudBottom.classList.add('hidden');
  el.depthMeterWrap.classList.add('hidden');
  el.trainerStage.classList.add('hidden');
  el.cheerBubble.classList.add('hidden');
  el.activeControls.classList.add('hidden');
}

function syncCanvasSize(width, height) {
  if (el.canvas.width !== width || el.canvas.height !== height) {
    el.canvas.width = width;
    el.canvas.height = height;
  }
}

function drawWhiteFillLightMask(box, canvasW, canvasH, mirrorX) {
  // Fill entire viewport with pure white to illuminate the user's face
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasW, canvasH);

  if (box) {
    const x = mirrorX ? canvasW - box.x - box.width : box.x;
    ctx.clearRect(x, box.y, box.width, box.height);
  } else {
    // Center guide cutout before face is detected
    const gw = canvasW * 0.56;
    const gh = canvasH * 0.42;
    ctx.clearRect((canvasW - gw) / 2, (canvasH - gh) / 2 - canvasH * 0.05, gw, gh);
  }
}

function drawFaceFrame(box, canvasW, canvasH, mirrorX) {
  const x = mirrorX ? canvasW - box.x - box.width : box.x;
  const y = box.y;
  const w = box.width;
  const h = box.height;

  const isDown = tracker.phase === 'DOWN';
  const color = isDown ? '#22c55e' : '#ff3b30';

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.strokeRect(x, y, w, h);

  // Label above face box
  const label = isDown
    ? `DOWN ${tracker.ratio.toFixed(2)}x`
    : `FACE ${tracker.ratio.toFixed(2)}x`;
  ctx.font = '800 14px Outfit, sans-serif';
  const textW = ctx.measureText(label).width;
  ctx.fillStyle = '#111111';
  ctx.fillRect(x, Math.max(8, y - 26), textW + 16, 22);
  ctx.fillStyle = '#ffd60a';
  ctx.fillText(label, x + 8, Math.max(24, y - 10));
  ctx.restore();
}

function loopCamera() {
  if (state.mode !== 'camera') return;
  if (el.video.videoWidth > 0 && el.video.videoHeight > 0) {
    syncCanvasSize(el.video.videoWidth, el.video.videoHeight);
    const box = tracker.detectVideoFrame(el.video, performance.now());

    // White fill-light outside the face box
    drawWhiteFillLightMask(box, el.canvas.width, el.canvas.height, true);
    if (box) {
      drawFaceFrame(box, el.canvas.width, el.canvas.height, true);
    }
  }
  state.rafId = requestAnimationFrame(loopCamera);
}

function loopDemo() {
  if (state.mode !== 'demo') return;
  const w = 480;
  const h = 640;
  syncCanvasSize(w, h);

  // White fill-light background outside face box
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Compute simulated face scale
  let scale = 1.0;
  if (state.demoAnim) {
    const elapsed = performance.now() - state.demoAnim.startTime;
    const t = Math.min(1, elapsed / state.demoAnim.duration);
    scale = 1.0 + Math.sin(t * Math.PI) * 0.48;
    if (t >= 1) {
      state.demoAnim = null;
    }
  } else {
    scale = 1.0 + Math.sin(performance.now() * 0.003) * 0.02;
  }

  const baseW = 150;
  const baseH = 185;
  const fw = baseW * scale;
  const fh = baseH * scale;
  const fx = (w - fw) / 2;
  const fy = (h - fh) / 2 - 20;

  // Dark backdrop strictly inside face box
  ctx.fillStyle = '#27272a';
  ctx.fillRect(fx, fy, fw, fh);

  // Draw stylized pushing face illustration inside face box
  ctx.save();
  ctx.beginPath();
  ctx.rect(fx, fy, fw, fh);
  ctx.clip();

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.ellipse(w / 2, fy + fh / 2, fw * 0.44, fh * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  if (scale > 1.2) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(w / 2 + fw * 0.3, fy + fh * 0.28, 7 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#18181b';
  const eyeY = fy + fh * 0.44;
  ctx.beginPath();
  ctx.arc(w / 2 - fw * 0.16, eyeY, 6 * scale, 0, Math.PI * 2);
  ctx.arc(w / 2 + fw * 0.16, eyeY, 6 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (scale > 1.25) {
    ctx.arc(w / 2, fy + fh * 0.68, 14 * scale, 0, Math.PI, true);
  } else {
    ctx.arc(w / 2, fy + fh * 0.64, 16 * scale, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  ctx.stroke();
  ctx.restore();

  const box = tracker.processBox({ x: fx, y: fy, width: fw, height: fh });
  if (box) {
    drawFaceFrame(box, w, h, false);
  }

  state.rafId = requestAnimationFrame(loopDemo);
}

// ---------- Photo Capture & Save ----------
function capturePhotoWithStamp(reps, target) {
  const cap = document.createElement('canvas');
  const w = 720;
  const h = 540;
  cap.width = w;
  cap.height = h;
  const c = cap.getContext('2d');

  if (state.mode === 'camera' && el.video.videoWidth > 0) {
    // Center-crop video to 4:3 and mirror horizontally
    const vw = el.video.videoWidth;
    const vh = el.video.videoHeight;
    const targetAspect = w / h;
    const videoAspect = vw / vh;
    let sx = 0,
      sy = 0,
      sw = vw,
      sh = vh;
    if (videoAspect > targetAspect) {
      sw = vh * targetAspect;
      sx = (vw - sw) / 2;
    } else {
      sh = vw / targetAspect;
      sy = (vh - sh) / 2;
    }
    c.save();
    c.translate(w, 0);
    c.scale(-1, 1);
    c.drawImage(el.video, sx, sy, sw, sh, 0, 0, w, h);
    c.restore();
  } else {
    // Capture demo canvas
    c.drawImage(el.canvas, 0, 0, w, h);
  }

  // Bottom gradient stamp
  const grad = c.createLinearGradient(0, h - 130, 0, h);
  grad.addColorStop(0, 'rgba(24, 24, 27, 0)');
  grad.addColorStop(1, 'rgba(24, 24, 27, 0.88)');
  c.fillStyle = grad;
  c.fillRect(0, h - 130, w, 130);

  // Stamp text
  const now = new Date();
  const dateStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  c.fillStyle = '#ea580c';
  c.beginPath();
  c.roundRect(24, h - 102, 162, 30, 15);
  c.fill();

  c.fillStyle = '#ffffff';
  c.font = '800 15px Outfit, sans-serif';
  c.fillText('PUSH-UP CHEER', 38, h - 82);

  c.font = '900 40px Outfit, sans-serif';
  c.fillText(`${reps} REPS`, 24, h - 30);

  c.font = '600 18px "Noto Sans JP", sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.textAlign = 'right';
  c.fillText(t('stampGoal', target), w - 24, h - 54);
  c.font = '500 15px Outfit, sans-serif';
  c.fillText(dateStr, w - 24, h - 28);

  return cap.toDataURL('image/jpeg', 0.88);
}

async function captureAndSaveAchievement(cheerNote = '') {
  // Flash effect
  el.flashOverlay.classList.add('flash');
  setTimeout(() => el.flashOverlay.classList.remove('flash'), 120);

  const reps = Math.max(1, state.count);
  const photoDataUrl = state.candidPhotoUrl || capturePhotoWithStamp(reps, state.target);
  clearCandidCapture();

  await saveWorkoutRecord({
    reps,
    target: state.target,
    photoDataUrl,
    cheerNote: cheerNote || t('achieveTitleGoal'),
  });

  await refreshRecordsAndUI();

  // Check achievements & newly unlocked trainers
  const newlyUnlocked = evaluateAndUnlockAchievements(state.records, reps);
  const unlockBanner = document.getElementById('unlock-banner');
  const unlockImg = document.getElementById('unlock-trainer-img');
  const unlockName = document.getElementById('unlock-trainer-name');
  if (unlockBanner) {
    if (newlyUnlocked.length > 0) {
      const firstId = newlyUnlocked[0];
      if (unlockImg) unlockImg.src = TRAINER_SMILE_AVATARS[firstId];
      if (unlockName) unlockName.textContent = TRAINER_META[firstId].name;
      unlockBanner.classList.remove('hidden');
    } else {
      unlockBanner.classList.add('hidden');
    }
  }

  // Show achievement modal with smiling trainer
  el.achieveTitle.textContent =
    reps >= state.target ? t('achieveTitleGoal') : t('achieveTitleSaved', reps);
  el.achieveSubtitle.textContent = t('achieveSubtitle', reps);
  if (el.achieveTrainerImg) {
    el.achieveTrainerImg.src =
      TRAINER_SMILE_AVATARS[state.trainerId] || TRAINER_SMILE_AVATARS.iron;
  }
  if (el.achieveTrainerQuote) {
    el.achieveTrainerQuote.textContent =
      cheerNote || getCheerMessage(reps, state.target, getLang(), state.trainerId);
  }
  state.lastAchievePhotoUrl = photoDataUrl;
  state.lastAchieveReps = reps;
  el.capturedPhotoImg.src = photoDataUrl;
  el.achieveDownloadLink.href = photoDataUrl;
  el.achieveDownloadLink.download = `pushup-${formatDateKey()}-${reps}reps.jpg`;
  el.achieveModal.classList.remove('hidden');
}

async function sharePhotoRecord(photoDataUrl, reps) {
  if (!photoDataUrl) return;
  const text = t('shareText', reps);

  try {
    const res = await fetch(photoDataUrl);
    const blob = await res.blob();
    const file = new File([blob], `pushup-${formatDateKey()}-${reps}reps.jpg`, {
      type: 'image/jpeg',
    });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'PUSH-UP CHEER',
        text,
        files: [file],
      });
      return;
    }

    if (navigator.share) {
      await navigator.share({
        title: 'PUSH-UP CHEER',
        text,
        url: window.location.href,
      });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }

  // Fallback: open X (Twitter) intent with text
  const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(tweetUrl, '_blank', 'noopener,noreferrer');
}

// ---------- Calendar & History ----------
async function refreshRecordsAndUI() {
  state.records = await getAllWorkouts();
  const stats = computeStats(state.records, state.calYear, state.calMonth);

  const repUnit = t('repUnit');
  const dayUnit = t('dayUnit');

  // Today strip (optional)
  if (el.todayTotalReps) {
    el.todayTotalReps.innerHTML = `${stats.todayReps}<small>${repUnit}</small>`;
  }
  if (el.streakDays) {
    el.streakDays.innerHTML = `${stats.streak}<small>${dayUnit}</small>`;
  }
  if (el.monthTotalReps) {
    el.monthTotalReps.innerHTML = `${stats.monthReps}<small>${repUnit}</small>`;
  }

  // Calendar summary
  el.calMonthReps.textContent = String(stats.monthReps);
  el.calMonthDays.innerHTML = `${stats.monthDaysCount}<small>${dayUnit}</small>`;
  el.calStreak.innerHTML = `${stats.streak}<small>${dayUnit}</small>`;

  renderCalendar(stats.byDate);
  renderDayRecords(stats.byDate);
}

function renderCalendar(byDate) {
  const year = state.calYear;
  const month = state.calMonth;
  el.calMonthLabel.textContent = t('monthLabel', year, month + 1);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = formatDateKey(new Date());

  el.calendarGrid.innerHTML = '';

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-cell empty';
    el.calendarGrid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayRecords = byDate.get(dateKey) || [];
    const totalReps = dayRecords.reduce((sum, r) => sum + r.reps, 0);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-cell';
    if (dateKey === todayKey) btn.classList.add('today');
    if (totalReps > 0) btn.classList.add('has-record');

    // Show latest photo thumbnail directly inside the calendar cell
    if (dayRecords.length > 0 && dayRecords[0].photoDataUrl) {
      const thumb = document.createElement('img');
      thumb.className = 'cal-cell-thumb';
      thumb.src = dayRecords[0].photoDataUrl;
      thumb.alt = `${dateKey}`;
      btn.appendChild(thumb);

      const scrim = document.createElement('span');
      scrim.className = 'cal-cell-scrim';
      btn.appendChild(scrim);
    }

    const num = document.createElement('span');
    num.className = 'cal-day-num';
    num.textContent = String(d);
    btn.appendChild(num);

    if (totalReps > 0) {
      const pill = document.createElement('span');
      pill.className = 'cal-rep-pill';
      pill.textContent = `${totalReps}`;
      btn.appendChild(pill);
    }

    btn.addEventListener('click', () => {
      state.selectedDate = dateKey;
      renderDayRecords(byDate);
      el.dayDetailModal.classList.remove('hidden');
    });

    el.calendarGrid.appendChild(btn);
  }
}

function renderDayRecords(byDate) {
  const records = byDate.get(state.selectedDate) || [];
  const totalReps = records.reduce((sum, r) => sum + r.reps, 0);

  const [y, m, d] = state.selectedDate.split('-');
  el.selectedDateLabel.textContent =
    state.selectedDate === formatDateKey(new Date())
      ? t('todayLogLabel', Number(m), Number(d))
      : t('dateLogLabel', y, Number(m), Number(d));
  el.selectedDateTotal.textContent = t('totalRepsBadge', totalReps);

  el.dayRecordsList.innerHTML = '';

  if (records.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-records';
    empty.textContent = t('emptyRecords');
    el.dayRecordsList.appendChild(empty);
    return;
  }

  for (const rec of records) {
    const item = document.createElement('div');
    item.className = 'record-item';

    const img = document.createElement('img');
    img.className = 'record-thumb';
    img.src = rec.photoDataUrl;
    img.alt = `${rec.reps} reps`;

    const info = document.createElement('div');
    info.className = 'record-info';

    const tDate = new Date(rec.timestamp);
    const timeStr = `${String(tDate.getHours()).padStart(2, '0')}:${String(
      tDate.getMinutes()
    ).padStart(2, '0')}`;

    info.innerHTML = `
      <div class="record-reps">${t('recordRepsLine', rec.reps, rec.target)}</div>
      <div class="record-meta">${t('recordTimeLine', timeStr)}</div>
      ${rec.cheerNote ? `<div class="record-note">${rec.cheerNote}</div>` : ''}
    `;

    item.append(img, info);
    item.addEventListener('click', () => openPhotoModal(rec));
    el.dayRecordsList.appendChild(item);
  }
}

function openPhotoModal(rec) {
  state.activePhotoRecordId = rec.id;
  state.activePhotoDataUrl = rec.photoDataUrl;
  state.activePhotoReps = rec.reps;
  el.photoModalImg.src = rec.photoDataUrl;
  if (el.photoModalReps) {
    el.photoModalReps.textContent = t('photoModalReps', rec.reps, rec.target);
  }
  const tDate = new Date(rec.timestamp);
  el.photoModalTime.textContent = `${rec.date.replaceAll('-', '/')} ${String(
    tDate.getHours()
  ).padStart(2, '0')}:${String(tDate.getMinutes()).padStart(2, '0')}`;
  el.photoModalDownload.href = rec.photoDataUrl;
  el.photoModalDownload.download = `pushup-${rec.date}-${rec.reps}reps.jpg`;
  el.photoModal.classList.remove('hidden');
}

function applyLanguage() {
  el.langToggleBtn.textContent = t('langToggleLabel');

  // Start camera button label
  const camSpan = el.startCameraBtn.querySelector('span:last-child');
  if (camSpan) camSpan.textContent = t('startCamera');
  el.startDemoBtn.textContent = t('demoMode');

  // Quick target unit
  if (el.quickTargetValue) {
    el.quickTargetValue.innerHTML = `${state.target}<small>${t('repUnit')}</small>`;
  }

  // Settings & Modals
  const settingsTitle = document.getElementById('settings-modal-title');
  if (settingsTitle) settingsTitle.textContent = t('settingsTitle');
  el.achieveShareBtn.textContent = t('sharePhoto');
  el.achieveSaveCalendarBtn.textContent = t('viewInCalendar');
  el.achieveDownloadLink.textContent = t('savePhoto');
  el.achieveContinueBtn.textContent = t('anotherSet');
  el.photoModalShare.textContent = t('shareBtn');
  el.photoModalDownload.textContent = t('saveBtn');
  el.photoModalDelete.textContent = t('deleteBtn');

  // Help view
  const helpTitle = document.querySelector('.help-hero-title');
  if (helpTitle) helpTitle.textContent = t('helpTitle');
  const steps = t('helpSteps');
  const stepEls = document.querySelectorAll('#view-help .help-step-body');
  stepEls.forEach((node, idx) => {
    if (!steps[idx]) return;
    const h3 = node.querySelector('h3');
    const p = node.querySelector('p');
    if (h3) h3.textContent = steps[idx].title;
    if (p) p.textContent = steps[idx].body;
  });

  refreshRecordsAndUI();
}

// ---------- Navigation & Target ----------
function switchView(viewName) {
  el.viewWorkout.classList.toggle('active', viewName === 'workout');
  el.viewCalendar.classList.toggle('active', viewName === 'calendar');
  el.viewHelp.classList.toggle('active', viewName === 'help');

  el.navWorkout.classList.toggle('active', viewName === 'workout');
  el.navCalendar.classList.toggle('active', viewName === 'calendar');
  el.navHelp.classList.toggle('active', viewName === 'help');

  if (viewName === 'calendar') {
    refreshRecordsAndUI();
  }
}

function setTarget(val) {
  const clamped = Math.max(1, Math.min(200, Number(val) || 10));
  state.target = clamped;
  el.targetInput.value = String(clamped);
  if (el.quickTargetValue) {
    el.quickTargetValue.innerHTML = `${clamped}<small>回</small>`;
  }
  el.presetChips.forEach((chip) => {
    chip.classList.toggle('active', Number(chip.dataset.target) === clamped);
  });
  updateCounterUI(false);
}

function openSettingsModal() {
  el.settingsModal.classList.remove('hidden');
}

function closeSettingsModal() {
  el.settingsModal.classList.add('hidden');
}

// ---------- Event Listeners ----------
function bindEvents() {
  el.langToggleBtn.addEventListener('click', () => {
    toggleLang();
    applyLanguage();
  });

  el.navWorkout.addEventListener('click', () => switchView('workout'));
  el.navCalendar.addEventListener('click', () => switchView('calendar'));
  el.navHelp.addEventListener('click', () => switchView('help'));

  el.soundToggleBtn.addEventListener('click', () => {
    sound.enabled = !sound.enabled;
    el.soundToggleBtn.classList.toggle('muted', !sound.enabled);
    renderIcon(el.soundIconSlot, sound.enabled ? Volume2 : VolumeX, 19);
  });

  el.settingsToggleBtn.addEventListener('click', openSettingsModal);
  el.quickTargetBtn.addEventListener('click', openSettingsModal);
  el.settingsModalClose.addEventListener('click', closeSettingsModal);
  el.settingsDoneBtn.addEventListener('click', closeSettingsModal);
  el.settingsModal.addEventListener('click', (e) => {
    if (e.target === el.settingsModal) closeSettingsModal();
  });

  el.sensitivitySlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.downRatio = val;
    el.sensitivityValue.textContent = `${val.toFixed(2)}x`;
    tracker.setDownRatio(val);
  });

  el.startCameraBtn.addEventListener('click', startCameraMode);
  el.startDemoBtn.addEventListener('click', startDemoMode);
  el.stopCameraBtn.addEventListener('click', stopActiveMode);

  el.recalibrateBtn.addEventListener('click', () => {
    tracker.recalibrate();
    showCheer(t('recalibrated'));
  });

  el.demoRepBtn.addEventListener('click', () => {
    if (state.mode !== 'demo') return;
    if (tracker.phase === 'CALIBRATING') {
      // Fast-forward calibration in demo
      for (let i = 0; i < 12; i++) {
        tracker.processBox({ x: 165, y: 207, width: 150, height: 185 });
      }
    }
    state.demoAnim = { startTime: performance.now(), duration: 950 };
  });

  el.targetMinusBtn.addEventListener('click', () => setTarget(state.target - 1));
  el.targetPlusBtn.addEventListener('click', () => setTarget(state.target + 1));
  el.targetInput.addEventListener('change', (e) => setTarget(e.target.value));
  el.presetChips.forEach((chip) => {
    chip.addEventListener('click', () => setTarget(Number(chip.dataset.target)));
  });

  // Calendar navigation
  el.calPrevBtn.addEventListener('click', () => {
    state.calMonth -= 1;
    if (state.calMonth < 0) {
      state.calMonth = 11;
      state.calYear -= 1;
    }
    refreshRecordsAndUI();
  });

  el.calNextBtn.addEventListener('click', () => {
    state.calMonth += 1;
    if (state.calMonth > 11) {
      state.calMonth = 0;
      state.calYear += 1;
    }
    refreshRecordsAndUI();
  });

  el.calTodayBtn.addEventListener('click', () => {
    const now = new Date();
    state.calYear = now.getFullYear();
    state.calMonth = now.getMonth();
    state.selectedDate = formatDateKey(now);
    refreshRecordsAndUI();
  });

  // Achievement Modal (closing returns to camera-start idle state)
  const closeAchieveToIdle = () => {
    el.achieveModal.classList.add('hidden');
    stopActiveMode();
  };

  el.achieveModalClose.addEventListener('click', closeAchieveToIdle);

  el.achieveModal.addEventListener('click', (e) => {
    if (e.target === el.achieveModal) closeAchieveToIdle();
  });

  el.achieveShareBtn.addEventListener('click', () => {
    sharePhotoRecord(state.lastAchievePhotoUrl, state.lastAchieveReps);
  });

  el.achieveSaveCalendarBtn.addEventListener('click', () => {
    el.achieveModal.classList.add('hidden');
    stopActiveMode();
    state.selectedDate = formatDateKey(new Date());
    switchView('calendar');
  });

  el.achieveContinueBtn.addEventListener('click', () => {
    el.achieveModal.classList.add('hidden');
    state.count = 0;
    state.goalReachedInSet = false;
    updateCounterUI(false);
  });

  // Day Detail Modal
  el.dayDetailClose.addEventListener('click', () => {
    el.dayDetailModal.classList.add('hidden');
  });

  el.dayDetailModal.addEventListener('click', (e) => {
    if (e.target === el.dayDetailModal) el.dayDetailModal.classList.add('hidden');
  });

  // Photo Lightbox Modal
  el.photoModalClose.addEventListener('click', () => {
    el.photoModal.classList.add('hidden');
  });

  el.photoModalShare.addEventListener('click', () => {
    sharePhotoRecord(state.activePhotoDataUrl, state.activePhotoReps);
  });

  el.photoModal.addEventListener('click', (e) => {
    if (e.target === el.photoModal) el.photoModal.classList.add('hidden');
  });

  el.photoModalDelete.addEventListener('click', async () => {
    if (!state.activePhotoRecordId) return;
    await deleteWorkoutRecord(state.activePhotoRecordId);
    state.activePhotoRecordId = null;
    el.photoModal.classList.add('hidden');
    await refreshRecordsAndUI();
  });
}

const TRAINER_STORAGE_KEY = 'pushup_cheer_trainer';
const UNLOCKED_STORAGE_KEY = 'pushup_cheer_unlocked_trainers';
const DEFAULT_UNLOCKED = ['iron', 'thunder', 'titan'];

const TRAINER_AVATARS = {
  iron: '/trainers/iron.png',
  thunder: '/trainers/thunder.png',
  titan: '/trainers/titan.png',
  kong: '/trainers/kong.png',
  zen: '/trainers/zen.png',
  valkyrie: '/trainers/valkyrie.png',
};
const TRAINER_SMILE_AVATARS = {
  iron: '/trainers/iron-smile.jpg',
  thunder: '/trainers/thunder-smile.jpg',
  titan: '/trainers/titan-smile.jpg',
  kong: '/trainers/kong-smile.jpg',
  zen: '/trainers/zen-smile.jpg',
  valkyrie: '/trainers/valkyrie-smile.jpg',
};
const TRAINER_META = {
  iron: { name: 'CAPTAIN IRON' },
  thunder: { name: 'SGT. THUNDER' },
  titan: { name: 'LADY TITAN' },
  kong: {
    name: 'CYBER KONG',
    hintJa: '累計50回',
    hintEn: 'Total 50 reps',
    check: (totalReps) => totalReps >= 50,
  },
  zen: {
    name: 'MASTER ZEN',
    hintJa: '3日連続',
    hintEn: '3-day streak',
    check: (_totalReps, streak) => streak >= 3,
  },
  valkyrie: {
    name: 'GALAXY VALKYRIE',
    hintJa: '1セット30回',
    hintEn: '30+ in 1 set',
    check: (_totalReps, _streak, maxSetReps) => maxSetReps >= 30,
  },
};

function getUnlockedTrainers() {
  try {
    const raw = localStorage.getItem(UNLOCKED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set([...DEFAULT_UNLOCKED, ...parsed]);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return new Set(DEFAULT_UNLOCKED);
}

function saveUnlockedTrainers(set) {
  try {
    localStorage.setItem(UNLOCKED_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage errors
  }
}

function evaluateAndUnlockAchievements(records, currentSetReps = 0) {
  const unlocked = getUnlockedTrainers();
  const newlyUnlocked = [];

  const totalReps = records.reduce((sum, r) => sum + r.reps, 0);
  const maxSetReps = Math.max(currentSetReps, ...records.map((r) => r.reps), 0);
  const stats = computeStats(records, state.calYear, state.calMonth);

  for (const id of ['kong', 'zen', 'valkyrie']) {
    if (!unlocked.has(id) && TRAINER_META[id].check(totalReps, stats.streak, maxSetReps)) {
      unlocked.add(id);
      newlyUnlocked.push(id);
    }
  }

  if (newlyUnlocked.length > 0) {
    saveUnlockedTrainers(unlocked);
  }
  updateTrainerLockUI(unlocked);
  return newlyUnlocked;
}

function updateTrainerLockUI(unlocked = getUnlockedTrainers()) {
  const isEn = getLang() === 'en';
  el.trainerCards.forEach((card) => {
    const id = card.dataset.trainer;
    const isLocked = !unlocked.has(id);
    card.classList.toggle('locked', isLocked);
    const hintEl = card.querySelector('.unlock-hint');
    if (hintEl && TRAINER_META[id]) {
      hintEl.textContent = isEn ? TRAINER_META[id].hintEn : TRAINER_META[id].hintJa;
    }
  });
}

function setTrainer(id) {
  const unlocked = getUnlockedTrainers();
  if (!unlocked.has(id)) {
    const meta = TRAINER_META[id];
    const isEn = getLang() === 'en';
    const cond = isEn ? meta?.hintEn : meta?.hintJa;
    alert(
      isEn
        ? `🔒 Locked! Unlock ${meta?.name} by achieving: ${cond}`
        : `🔒 未解除です！実績「${cond}」を達成すると ${meta?.name} が解放されます！`
    );
    return;
  }

  const validId = TRAINER_AVATARS[id] ? id : 'iron';
  state.trainerId = validId;
  if (el.trainerAvatarImg) {
    el.trainerAvatarImg.src = TRAINER_AVATARS[validId];
  }
  el.trainerCards.forEach((card) => {
    card.classList.toggle('active', card.dataset.trainer === validId);
  });

  // Refresh or clear active speech bubble so old trainer's line never lingers
  sound.stopSpeech();
  if (state.currentPromptType === 'cheat') {
    el.cheerText.textContent = getCheatWarningMessage(getLang(), validId);
  } else if (state.currentPromptType === 'prep') {
    el.cheerText.textContent = getPrepMessage(getLang(), validId);
  } else if (el.cheerBubble && !el.cheerBubble.classList.contains('hidden')) {
    if (cheerTimerId) {
      clearTimeout(cheerTimerId);
      cheerTimerId = null;
    }
    el.cheerBubble.classList.add('hidden');
  }

  try {
    localStorage.setItem(TRAINER_STORAGE_KEY, validId);
  } catch {
    // Ignore storage errors
  }
}

el.trainerCards.forEach((card) => {
  card.addEventListener('click', () => setTrainer(card.dataset.trainer));
});

// Keep unlock hints localized when language toggles
el.langToggleBtn.addEventListener('click', () => {
  updateTrainerLockUI();
});

// ---------- Tutorial Modal (First-run + Settings replay) ----------
const TUTORIAL_DONE_KEY = 'pushup_cheer_tutorial_done';
const tutorialModal = document.getElementById('tutorial-modal');
const tutorialCloseBtn = document.getElementById('tutorial-close-btn');
const tutorialBadge = document.getElementById('tutorial-badge');
const tutorialTrainerImg = document.getElementById('tutorial-trainer-img');
const tutorialTitle = document.getElementById('tutorial-title');
const tutorialBody = document.getElementById('tutorial-body');
const tutorialDots = document.querySelectorAll('#tutorial-dots .dot');
const tutorialPrevBtn = document.getElementById('tutorial-prev-btn');
const tutorialNextBtn = document.getElementById('tutorial-next-btn');
const openTutorialBtn = document.getElementById('open-tutorial-btn');
const appVersionLabel = document.getElementById('app-version-label');

let tutorialStepIndex = 0;
const TUTORIAL_TRAINER_IMGS = [
  '/trainers/iron-smile.jpg',
  '/trainers/thunder-smile.jpg',
  '/trainers/titan-smile.jpg',
];

function renderTutorialStep() {
  const steps = t('tutorialSteps');
  const step = steps[tutorialStepIndex] || steps[0];
  tutorialBadge.textContent = step.badge;
  tutorialTrainerImg.src = TUTORIAL_TRAINER_IMGS[tutorialStepIndex] || TUTORIAL_TRAINER_IMGS[0];
  tutorialTitle.textContent = step.title;
  tutorialBody.textContent = step.body;

  tutorialDots.forEach((dot, idx) => {
    dot.classList.toggle('active', idx === tutorialStepIndex);
  });

  tutorialPrevBtn.textContent = t('tutorialPrev');
  tutorialPrevBtn.classList.toggle('hidden', tutorialStepIndex === 0);
  tutorialNextBtn.textContent =
    tutorialStepIndex === steps.length - 1 ? t('tutorialStart') : t('tutorialNext');
}

function openTutorialModal() {
  tutorialStepIndex = 0;
  renderTutorialStep();
  tutorialModal.classList.remove('hidden');
}

function closeTutorialModal() {
  tutorialModal.classList.add('hidden');
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

tutorialCloseBtn?.addEventListener('click', closeTutorialModal);
tutorialModal?.addEventListener('click', (e) => {
  if (e.target === tutorialModal) closeTutorialModal();
});
tutorialPrevBtn?.addEventListener('click', () => {
  if (tutorialStepIndex > 0) {
    tutorialStepIndex -= 1;
    renderTutorialStep();
  }
});
tutorialNextBtn?.addEventListener('click', () => {
  const steps = t('tutorialSteps');
  if (tutorialStepIndex < steps.length - 1) {
    tutorialStepIndex += 1;
    renderTutorialStep();
  } else {
    closeTutorialModal();
  }
});
openTutorialBtn?.addEventListener('click', () => {
  closeSettingsModal();
  openTutorialModal();
});

// Keep Tutorial replay button & modal localized when language changes
el.langToggleBtn.addEventListener('click', () => {
  if (openTutorialBtn) openTutorialBtn.textContent = t('viewTutorial');
  if (tutorialModal && !tutorialModal.classList.contains('hidden')) {
    renderTutorialStep();
  }
});

// ---------- Init ----------
initIcons();
bindEvents();
setTarget(10);
try {
  setTrainer(localStorage.getItem(TRAINER_STORAGE_KEY) || 'iron');
} catch {
  setTrainer('iron');
}
applyLanguage();
updateTrainerLockUI();
if (openTutorialBtn) openTutorialBtn.textContent = t('viewTutorial');
if (appVersionLabel) appVersionLabel.textContent = `VERSION v${APP_VERSION}`;

try {
  if (!localStorage.getItem(TUTORIAL_DONE_KEY)) {
    openTutorialModal();
  }
} catch {
  // Ignore storage errors
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
