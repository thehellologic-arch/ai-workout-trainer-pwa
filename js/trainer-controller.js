// =========================================================
// FormCoach AI — Full-Screen Split-Screen Autopilot Controller
// Supports 3 modes:
//   1. "camera" — Live Front Camera + MediaPipe AI Posture & Rep Counter + Timer
//   2. "timer"  — Hands-Free Timer + Auto-Pace Rep Counter (No Camera)
//   3. "demo"   — Interactive Simulated AI Camera Preview
// Runs blind Mon–Sun Belly-Fat Routine (Part 1 Core Cardio → Part 2 Dumbbell Strength)
// Pyramid 20 → 15 → 12 sets with 45s auto-rest & 45s next-exercise preview transitions
// =========================================================

import { VoiceCoach } from "./voice-coach.js";
import { getExerciseProfile, createRuleState } from "./exercise-rules.js";
import { AvatarRenderer } from "./avatar-renderer.js";
import { PoseEngine } from "./pose-engine.js";
import { evaluateBoostOffer } from "./boost-engine.js";

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function fmtCountdown(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function extractYouTubeId(url) {
  if (!url || typeof url !== "string") return null;
  const m = url.match(/(?:youtube\.com\/(?:shorts\/|watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : null;
}

class AITrainerController {
  constructor() {
    this.root = null;
    this.rafId = null;
    this.lastFrameAt = 0;
    this.wakeLock = null;

    this.voice = new VoiceCoach((caption) => this._setCaption(caption));
    this.avatar = null;
    this.pose = null;

    // Session state
    this.isOpen = false;
    this.paused = false;
    this.phase = "SETUP"; // SETUP | LOADING | CALIBRATING | COUNTDOWN | ACTIVE | REST | BOOST_OFFER | SUMMARY
    this.inputMode = "camera"; // "camera" | "timer" | "demo"
    this.enableBoost = false; // Default pure blind 20-15-12 autopilot
    this.dayId = "mon";
    this.exercises = [];
    this.exIdx = 0;
    this.setIdx = 0;
    this.profile = null;
    this.ruleState = createRuleState();

    // Live tracking metrics
    this.repsDone = 0;
    this.badRepsInSet = 0;
    this.targetReps = 20;
    this.setElapsedSec = 0;
    this.paceAccumSec = 0;
    this.holdRemaining = 30;
    this.holdTotal = 30;
    this.calibHoldSec = 0;
    this.countdownSec = 3;
    this.lastCountdownInt = 4;
    this.restRemaining = 45;
    this.restTotal = 45;
    this._restTenSecSpoken = false;
    this._restLastBeepInt = 4;
    this.activeFault = null;
    this.faultPersistSec = 0;
    this.faultClearSec = 0;
    this.announcedFaultId = null;
    this.setFormSamples = [];
    this.exFormScores = [];
    this.demoAutoFaultDone = false;
    this.boostOffer = null;
    this.boostCountdown = 10;
    this.showingYouTube = false;
    this.splitModeIdx = 0;

    // Session summary counters
    this.sessionStats = {
      exercisesDone: 0,
      setsDone: 0,
      totalReps: 0,
      boostSetsDone: 0,
      formScores: [],
      startedAt: 0
    };
  }

  _ensureMounted() {
    if (this.root) return;
    this.root = document.getElementById("aiTrainerOverlay");
    if (!this.root) return;

    this.splitModeIdx = 0;
    this.root.innerHTML = `
      <div class="trainer-shell">
        <!-- Ultra-Slim Top Bar -->
        <div class="trainer-topbar">
          <button id="trExitBtn" type="button" class="trainer-icon-btn danger">✕ Exit</button>
          <div class="trainer-topbar-title">
            <div id="trExTitle" class="trainer-topbar-ex">Belly Fat AI Coach</div>
            <div id="trExSub" class="trainer-topbar-sub">Ex 1/11 · Set 1/3 (20 reps)</div>
          </div>
          <div style="display:flex;gap:4px;">
            <button id="trSplitBtn" type="button" class="trainer-icon-btn" title="Resize camera split">⇕</button>
            <button id="trFitBtn" type="button" class="trainer-icon-btn" title="Wide camera fit">⊡</button>
            <button id="trMuteBtn" type="button" class="trainer-icon-btn" title="Toggle voice">🔊</button>
            <button id="trPauseBtn" type="button" class="trainer-icon-btn" title="Pause">⏸</button>
          </div>
        </div>

        <!-- Spacious Split Screen (Default 32% Upper Avatar / 68% Camera or Timer Studio) -->
        <div id="trSplitContainer" class="trainer-split">
          <!-- UPPER STAGE: Athletic Digital Avatar + Live Posture Guide -->
          <div class="trainer-upper">
            <canvas id="trainerAvatarCanvas"></canvas>
            <div id="trYtWrap" class="trainer-yt-wrap hidden"></div>

            <div class="trainer-upper-hud-top">
              <span id="trPhaseChip" class="trainer-chip phase-warmup">Part 1 · Core Cardio</span>
              <div style="display:flex;gap:5px;">
                <button id="trToggleYtBtn" type="button" class="trainer-chip trainer-chip-btn hidden">▶ Short</button>
                <span id="trReadoutChip" class="trainer-chip">Ready</span>
              </div>
            </div>

            <div id="trPostureBar" class="trainer-posture-bar">
              <span class="trainer-posture-dot"></span>
              <span id="trPostureText" class="trainer-posture-text">Follow the digital avatar — posture & reps tracked automatically.</span>
            </div>
          </div>

          <!-- LOWER STAGE: Spacious Camera Feed OR Timer + Pace Studio -->
          <div class="trainer-lower">
            <video id="trainerVideo" playsinline muted autoplay></video>
            <canvas id="trainerPoseCanvas"></canvas>

            <!-- Hands-Free Timer + Auto-Pace Counter Studio (No-Camera Mode) -->
            <div id="trTimerStudio" class="trainer-timer-studio hidden">
              <span id="trTimerModeBadge" class="trainer-chip" style="border-color:rgba(56,189,248,0.4);color:#7dd3fc;">⏱️ TIMER + AUTO-PACE MODE</span>
              <div class="trainer-pace-ring-wrap">
                <svg width="158" height="158" viewBox="0 0 158 158" style="transform:rotate(-90deg);">
                  <circle cx="79" cy="79" r="68" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="10"/>
                  <circle id="trPaceRing" cx="79" cy="79" r="68" fill="none" stroke="#2563eb" stroke-width="10" stroke-linecap="round" stroke-dasharray="427.26" stroke-dashoffset="427.26" style="transition:stroke-dashoffset 0.12s linear;"/>
                </svg>
                <div class="trainer-pace-center">
                  <div style="font-size:0.65rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;">REPS</div>
                  <div id="trTimerRepsBig" style="font-size:2.45rem;font-weight:900;line-height:1.05;font-variant-numeric:tabular-nums;color:#ffffff;">0 / 20</div>
                  <div id="trTimerClockBig" style="font-size:0.82rem;font-weight:700;color:#38bdf8;font-variant-numeric:tabular-nums;margin-top:3px;">00:00</div>
                </div>
              </div>
              <div id="trPyramidPills" class="trainer-pyramid-pills">
                <span class="trainer-pyr-pill active">Set 1: 20</span>
                <span class="trainer-pyr-pill">Set 2: 15</span>
                <span class="trainer-pyr-pill">Set 3: 12</span>
              </div>
              <div id="trTimerHint" style="font-size:0.74rem;color:#94a3b8;max-width:280px;">Follow the avatar pace above — 45s auto-rest & auto-advance enabled.</div>
            </div>

            <!-- Compact Floating Corner Counters (Camera / Demo Mode) -->
            <div id="trCamHudTop" class="trainer-cam-hud-top">
              <div class="trainer-metric-card">
                <div id="trPrimaryLabel" class="trainer-metric-label">REPS</div>
                <div id="trPrimaryValue" class="trainer-metric-value">0 / 20</div>
                <div id="trPrimarySub" class="trainer-metric-sub">S1/3 · 00:00</div>
              </div>
              <div class="trainer-metric-card">
                <div id="trRightLabel" class="trainer-metric-label">POSTURE</div>
                <div id="trFormValue" class="trainer-metric-value trainer-form-good">--%</div>
                <div id="trFormSub" class="trainer-metric-sub">AI Observing</div>
              </div>
            </div>

            <!-- Open-Center Calibration Overlay (never blocks face) -->
            <div id="trCalibOverlay" class="trainer-calibration-overlay hidden">
              <div class="trainer-calib-top">
                <div class="trainer-calib-checks">
                  <span id="trChkHead" class="trainer-calib-pill">Head</span>
                  <span id="trChkTorso" class="trainer-calib-pill">Shoulders & Hips</span>
                  <span id="trChkLegs" class="trainer-calib-pill">Legs</span>
                </div>
                <span id="trCalibLockLabel" class="trainer-chip" style="font-size:0.72rem;padding:4px 10px;">Step back into view</span>
              </div>
              <div id="trFrameBox" class="trainer-frame-box"></div>
              <div style="width:88%;">
                <div class="trainer-progress-track">
                  <div id="trCalibBar" class="trainer-progress-fill" style="width:0%"></div>
                </div>
              </div>
            </div>

            <!-- 3-2-1 Countdown Overlay -->
            <div id="trCountdownBadge" class="trainer-countdown-badge hidden">
              <div id="trCountdownNum" class="trainer-countdown-num">3</div>
              <div id="trCountdownLabel" class="trainer-countdown-label">Get Ready</div>
            </div>

            <!-- Inline 45s Rest / Next-Exercise Transition / Boost Banner -->
            <div id="trStageBanner" class="trainer-stage-banner hidden"></div>

            <!-- Unified Bottom Dock (Caption cleanly stacked above controls — zero overlap!) -->
            <div class="trainer-lower-dock">
              <div id="trCaptionWrap" class="trainer-caption-wrap">
                <div id="trCaptionPill" class="trainer-caption-pill">Ready to begin your daily belly-fat routine.</div>
              </div>
              <div id="trBottomControls" class="trainer-bottom-controls">
                <button id="trFaultTestBtn" type="button" class="trainer-ctrl-btn accent-warn hidden">⚡ Test Fault</button>
                <button id="trRepPlusBtn" type="button" class="trainer-ctrl-btn">+1 Rep</button>
                <button id="trFinishSetBtn" type="button" class="trainer-ctrl-btn primary">Done Set ✓</button>
                <button id="trSkipExBtn" type="button" class="trainer-ctrl-btn">Next Ex →</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Setup / Loading / Summary Modal Layer -->
        <div id="trModalLayer" class="trainer-modal-layer hidden"></div>
      </div>
    `;

    this.avatar = new AvatarRenderer(document.getElementById("trainerAvatarCanvas"));
    this.pose = new PoseEngine(
      document.getElementById("trainerVideo"),
      document.getElementById("trainerPoseCanvas")
    );

    this._bindControls();
  }

  _bindControls() {
    document.getElementById("trExitBtn").onclick = () => this.close();

    document.getElementById("trSplitBtn").onclick = () => {
      const modes = ["", "split-maxcam", "split-balanced"];
      const labels = ["Spacious View (68%)", "Max Lower View (77%)", "Balanced Split (56%)"];
      this.splitModeIdx = (this.splitModeIdx + 1) % modes.length;
      const splitEl = document.getElementById("trSplitContainer");
      splitEl.className = "trainer-split" + (modes[this.splitModeIdx] ? ` ${modes[this.splitModeIdx]}` : "");
      this._setCaption(`Layout: ${labels[this.splitModeIdx]}`);
    };

    document.getElementById("trFitBtn").onclick = () => {
      if (this.inputMode === "timer") return;
      const next = this.pose.fitMode === "contain" ? "cover" : "contain";
      this.pose.setFitMode(next);
      const btn = document.getElementById("trFitBtn");
      btn.classList.toggle("active", next === "contain");
      this._setCaption(next === "contain" ? "Camera: Wide Uncropped Fit" : "Camera: Edge-to-Edge Fill");
    };

    document.getElementById("trMuteBtn").onclick = () => {
      const next = !this.voice.muted;
      this.voice.setMuted(next);
      document.getElementById("trMuteBtn").textContent = next ? "🔇" : "🔊";
    };

    document.getElementById("trPauseBtn").onclick = () => {
      if (this.phase === "SETUP" || this.phase === "LOADING" || this.phase === "SUMMARY") return;
      this.paused = !this.paused;
      const btn = document.getElementById("trPauseBtn");
      btn.textContent = this.paused ? "▶" : "⏸";
      btn.classList.toggle("active", this.paused);
      if (this.paused) {
        this.voice.speak("Workout paused.", { interrupt: true });
      } else {
        this.voice.speak("Resuming — let's keep going!", { interrupt: true });
      }
    };

    document.getElementById("trToggleYtBtn").onclick = () => {
      this._toggleYouTubeView();
    };

    document.getElementById("trFaultTestBtn").onclick = () => {
      if (this.inputMode === "demo") {
        this.pose.injectDemoFault(4000);
      }
    };

    document.getElementById("trRepPlusBtn").onclick = () => {
      if (this.phase !== "ACTIVE") return;
      if (this.profile.mode === "hold") {
        this.holdRemaining = Math.max(0, this.holdRemaining - 5);
        this._updateLiveMetricsUI();
        if (this.holdRemaining <= 0) this._completeCurrentSet();
      } else {
        this._registerRep();
      }
    };

    document.getElementById("trFinishSetBtn").onclick = () => {
      if (this.phase === "CALIBRATING") {
        this._finishCalibration();
      } else if (this.phase === "COUNTDOWN") {
        this._enterActiveSet();
      } else if (this.phase === "ACTIVE") {
        this._completeCurrentSet();
      } else if (this.phase === "REST") {
        this._startNextSetOrExercise();
      }
    };

    document.getElementById("trSkipExBtn").onclick = () => {
      if (this.phase === "SETUP" || this.phase === "LOADING" || this.phase === "SUMMARY") return;
      this._advanceToNextExercise();
    };
  }

  open(options = {}) {
    this._ensureMounted();
    const bridge = window.DailyGuideBridge;
    if (!bridge) return;

    this.dayId = bridge.getSelectedDay();
    const plan = bridge.getDayPlan(this.dayId);
    this.sessionTitle = options.title || `Daily Belly-Fat Routine (${plan.name})`;
    this.enableBoost = !!options.enableBoost;
    this._sessionRecorded = false;

    if (Array.isArray(options.exercises) && options.exercises.length) {
      this.exercises = options.exercises;
    } else {
      this.exercises = plan.exercises.slice();
    }

    if (typeof options.startExId === "string") {
      const found = this.exercises.findIndex(e => e.id === options.startExId);
      this.exIdx = found >= 0 ? found : 0;
    } else {
      // Resume from first incomplete exercise or start from #1
      const firstPending = this.exercises.findIndex(e => {
        const log = bridge.ensureExerciseLog(this.dayId, e);
        return log.status !== "done";
      });
      this.exIdx = firstPending >= 0 ? firstPending : 0;
    }

    this.isOpen = true;
    this.paused = false;
    this.sessionStats = {
      exercisesDone: 0,
      setsDone: 0,
      totalReps: 0,
      boostSetsDone: 0,
      formScores: [],
      startedAt: Date.now()
    };
    this.root.classList.remove("hidden");

    if (options.autoMode === "camera" || options.autoMode === "timer" || options.autoMode === "demo") {
      this.voice.unlock();
      this._bootSession(options.autoMode);
    } else {
      this._showSetupModal(plan);
    }
  }

  _persistSessionSummaryIfNeeded() {
    if (this._sessionRecorded || this.sessionStats.setsDone <= 0) return;
    this._sessionRecorded = true;
    const avgForm = this.sessionStats.formScores.length
      ? Math.round(this.sessionStats.formScores.reduce((a, b) => a + b, 0) / this.sessionStats.formScores.length)
      : (this.inputMode === "timer" ? 100 : 92);
    const durationMin = Math.max(1, Math.round((Date.now() - (this.sessionStats.startedAt || Date.now())) / 60000));
    if (window.DailyGuideBridge && window.DailyGuideBridge.recordSessionSummary) {
      window.DailyGuideBridge.recordSessionSummary({
        dayId: this.dayId,
        title: this.sessionTitle || "Daily Belly-Fat Routine",
        mode: this.inputMode,
        setsDone: this.sessionStats.setsDone,
        exercisesDone: this.sessionStats.exercisesDone,
        totalReps: this.sessionStats.totalReps,
        boostSetsDone: this.sessionStats.boostSetsDone,
        avgForm,
        durationMin,
        ts: Date.now()
      });
    }
  }

  close() {
    this._persistSessionSummaryIfNeeded();
    this.isOpen = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.pose) this.pose.stop();
    this.voice.stop();
    this._releaseWakeLock();
    this._hideYouTube();
    if (this.root) this.root.classList.add("hidden");
    if (window.DailyGuideBridge && window.DailyGuideBridge.onTrainerClosed) {
      window.DailyGuideBridge.onTrainerClosed();
    }
  }

  async _requestWakeLock() {
    try {
      if ("wakeLock" in navigator) {
        this.wakeLock = await navigator.wakeLock.request("screen");
      }
    } catch (e) {}
  }

  _releaseWakeLock() {
    try {
      if (this.wakeLock) {
        this.wakeLock.release().catch(() => {});
        this.wakeLock = null;
      }
    } catch (e) {}
  }

  _showSetupModal(plan) {
    this.phase = "SETUP";
    const modal = document.getElementById("trModalLayer");
    const exOptions = this.exercises.map((ex, i) => `
      <option value="${i}" ${i === this.exIdx ? "selected" : ""}>${i + 1}. ${ex.name} (${ex.section === "strength" ? "Strength" : "Cardio"} · 20-15-12)</option>
    `).join("");

    modal.innerHTML = `
      <div class="trainer-modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:0.7rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#60a5fa;">Belly Fat Autopilot</span>
          <button id="trSetupCloseBtn" type="button" style="background:none;border:none;color:#94a3b8;font-size:0.8rem;cursor:pointer;">Cancel</button>
        </div>
        <h2 style="margin-top:6px;">Choose Full-Screen Mode</h2>
        <p>Auto-flows through Part 1 Core Cardio (6 moves) → Part 2 Dumbbell Strength (5 moves), pyramid <strong>20 → 15 → 12</strong> reps with <strong>45s</strong> automatic rests.</p>

        <div style="margin-top:12px;">
          <label style="display:block;font-size:0.72rem;font-weight:600;color:#cbd5e1;margin-bottom:5px;">Starting Exercise</label>
          <select id="trStartExSelect" style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid #334155;background:#0b1120;color:#f8fafc;font-size:0.82rem;">
            ${exOptions}
          </select>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px;">
          <button id="trStartCameraBtn" type="button" class="trainer-cta-btn trainer-cta-primary">
            📷 Live AI Camera (Posture + Rep + Timer)
          </button>
          <button id="trStartTimerBtn" type="button" class="trainer-cta-btn trainer-cta-boost">
            ⏱️ Timer + Auto-Pace Counter (No Camera)
          </button>
          <button id="trStartDemoBtn" type="button" class="trainer-cta-btn trainer-cta-secondary">
            ⚡ Interactive AI Demo Preview
          </button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");

    document.getElementById("trSetupCloseBtn").onclick = () => this.close();
    document.getElementById("trStartExSelect").onchange = (e) => {
      this.exIdx = Number(e.target.value) || 0;
    };
    document.getElementById("trStartCameraBtn").onclick = () => {
      this.voice.unlock();
      this._bootSession("camera");
    };
    document.getElementById("trStartTimerBtn").onclick = () => {
      this.voice.unlock();
      this._bootSession("timer");
    };
    document.getElementById("trStartDemoBtn").onclick = () => {
      this.voice.unlock();
      this._bootSession("demo");
    };
  }

  async _bootSession(mode) {
    this.inputMode = mode;
    this.phase = "LOADING";
    this._requestWakeLock();

    const modal = document.getElementById("trModalLayer");
    const timerStudio = document.getElementById("trTimerStudio");
    const fitBtn = document.getElementById("trFitBtn");
    const setStatus = (msg) => {
      modal.innerHTML = `
        <div class="trainer-modal-card" style="text-align:center;">
          <h2>${mode === "camera" ? "Starting AI Camera..." : mode === "timer" ? "Starting Timer + Counter..." : "Starting AI Demo..."}</h2>
          <p style="margin-top:8px;">${msg}</p>
        </div>
      `;
    };
    modal.classList.remove("hidden");

    try {
      if (mode === "camera") {
        timerStudio.classList.add("hidden");
        fitBtn.classList.remove("hidden");
        await this.pose.initCamera((msg) => setStatus(msg));
      } else if (mode === "timer") {
        this.pose.stop();
        document.getElementById("trainerVideo").classList.add("hidden");
        timerStudio.classList.remove("hidden");
        fitBtn.classList.add("hidden");
      } else {
        timerStudio.classList.add("hidden");
        fitBtn.classList.add("hidden");
        this.pose.initDemo();
      }
    } catch (err) {
      modal.innerHTML = `
        <div class="trainer-modal-card">
          <h2>Camera Access Unavailable</h2>
          <p>${err.message || "Could not open front camera. You can still run the full Belly-Fat routine hands-free in Timer + Auto-Pace Mode!"}</p>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px;">
            <button id="trFallbackTimerBtn" type="button" class="trainer-cta-btn trainer-cta-boost">⏱️ Start Timer + Auto-Pace Mode</button>
            <button id="trFallbackDemoBtn" type="button" class="trainer-cta-btn trainer-cta-primary">⚡ Preview AI Demo Mode</button>
            <button id="trFallbackExitBtn" type="button" class="trainer-cta-btn trainer-cta-secondary">Back</button>
          </div>
        </div>
      `;
      document.getElementById("trFallbackTimerBtn").onclick = () => this._bootSession("timer");
      document.getElementById("trFallbackDemoBtn").onclick = () => this._bootSession("demo");
      document.getElementById("trFallbackExitBtn").onclick = () => this.close();
      return;
    }

    modal.classList.add("hidden");
    document.getElementById("trFaultTestBtn").classList.toggle("hidden", mode !== "demo");

    // In Timer mode, skip camera calibration and jump straight into 3-2-1 countdown!
    const needCalib = mode === "camera" || mode === "demo";
    this._loadExercise(this.exIdx, needCalib);
    this.lastFrameAt = performance.now();
    this._loop(this.lastFrameAt);
  }

  _currentEx() {
    return this.exercises[this.exIdx];
  }

  _loadExercise(idx, requireCalibration = false) {
    this.exIdx = idx;
    const ex = this._currentEx();
    this.profile = getExerciseProfile(ex);
    this.ruleState = createRuleState();
    this.exFormScores = [];
    this.boostOffer = null;
    this.demoAutoFaultDone = false;
    this._hideYouTube();

    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const firstUndone = log.sets.findIndex(s => !s.done);
    this.setIdx = firstUndone >= 0 ? firstUndone : 0;
    const curSet = log.sets[this.setIdx] || {};

    this.repsDone = 0;
    this.badRepsInSet = 0;
    this.setElapsedSec = 0;
    this.paceAccumSec = 0;
    this.targetReps = Number(curSet.reps || ex.defaultReps || 20);
    this.holdTotal = Number(curSet.durationSec || ex.durationSec || 30);
    this.holdRemaining = this.holdTotal;

    const fVal = document.getElementById("trFormValue");
    const fSub = document.getElementById("trFormSub");
    if (fVal) {
      fVal.textContent = this.inputMode === "timer" ? fmtTime(0) : "--%";
      fVal.className = "trainer-metric-value trainer-form-good";
    }
    if (fSub) fSub.textContent = this.inputMode === "timer" ? "Elapsed" : "Get Ready";

    this.avatar.setExercise(this.profile.avatarKey, this.profile.targetCues);

    const ytBtn = document.getElementById("trToggleYtBtn");
    ytBtn.classList.toggle("hidden", !extractYouTubeId(ex.clipUrl));
    ytBtn.textContent = "▶ Short";

    this._updateTopBar();
    this._updateLiveMetricsUI(null, this.inputMode === "timer" ? "Auto-Pace" : "Ready");
    this._hideStageBanner();

    if (requireCalibration) {
      this._enterCalibration();
    } else {
      this._enterCountdown(false);
    }
  }

  _setCamHudVisible(visible) {
    const hud = document.getElementById("trCamHudTop");
    if (hud) {
      const show = visible && this.inputMode !== "timer";
      hud.style.visibility = show ? "visible" : "hidden";
    }
  }

  _updateTopBar() {
    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const curSet = log.sets[this.setIdx] || {};
    const totalSets = log.sets.length;
    const isBoost = !!curSet.isBoost;
    const isStrength = ex.section === "strength";

    document.getElementById("trExTitle").textContent = ex.name;
    const weightTxt = ex.kind === "sets_weighted" && curSet.kg ? ` · ${curSet.kg}kg` : "";
    const repsTxt = ` (${curSet.reps || ex.defaultReps || 20} reps)`;
    document.getElementById("trExSub").textContent = `Ex ${this.exIdx + 1}/${this.exercises.length} · ${isBoost ? "BOOST" : `Set ${this.setIdx + 1}/${totalSets}`}${repsTxt}${weightTxt}`;

    const chip = document.getElementById("trPhaseChip");
    chip.className = "trainer-chip" + (isBoost || isStrength ? " phase-boost" : " phase-warmup");
    if (isBoost) chip.textContent = "🔥 Bonus Overload";
    else if (ex.sectionLabel) chip.textContent = ex.sectionLabel;
    else chip.textContent = isStrength ? "Part 2 · Strength" : "Part 1 · Core Cardio";

    // Update Timer Studio pyramid pills
    const pillsEl = document.getElementById("trPyramidPills");
    if (pillsEl) {
      pillsEl.innerHTML = log.sets.map((s, idx) => `
        <span class="trainer-pyr-pill ${s.done ? "done" : idx === this.setIdx ? "active" : ""}">
          S${idx + 1}: ${s.reps}${s.done ? " ✓" : ""}
        </span>
      `).join("");
    }
  }

  _enterCalibration() {
    this.phase = "CALIBRATING";
    this.calibHoldSec = 0;
    this._setCamHudVisible(false);
    document.getElementById("trCaptionWrap")?.classList.add("hidden");
    document.getElementById("trCalibOverlay").classList.remove("hidden");
    document.getElementById("trCountdownBadge").classList.add("hidden");
    document.getElementById("trFinishSetBtn").textContent = "Skip Check →";
    this._setPostureBar("neutral", this.profile.framingInstruction);
    this.voice.speak(`Place your phone on your tripod. ${this.profile.framingInstruction}`, { interrupt: true });
  }

  _finishCalibration() {
    document.getElementById("trCalibOverlay").classList.add("hidden");
    document.getElementById("trCaptionWrap")?.classList.remove("hidden");
    this.voice.playTone("fixed");
    this.voice.speak("Body detected! Okay, now let's start your daily belly-fat routine!", { priority: "urgent", interrupt: true });
    this._enterCountdown(true);
  }

  _enterCountdown(afterCalib = false) {
    this.phase = "COUNTDOWN";
    this.countdownSec = afterCalib ? 3.8 : 3.2;
    this.lastCountdownInt = 5;
    this._setCamHudVisible(true);
    document.getElementById("trCaptionWrap")?.classList.remove("hidden");
    document.getElementById("trCountdownBadge").classList.remove("hidden");
    document.getElementById("trFinishSetBtn").textContent = "Start Now";

    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const curSet = log.sets[this.setIdx] || {};
    const isBoost = !!curSet.isBoost;
    this.repsDone = 0;
    this.setElapsedSec = 0;
    this.targetReps = Number(curSet.reps || ex.defaultReps || 20);

    document.getElementById("trCountdownLabel").textContent = isBoost
      ? `Bonus Heavy Set ${this.setIdx + 1}`
      : `${ex.name} · Set ${this.setIdx + 1} (${this.targetReps} reps)`;

    if (!afterCalib) {
      const intro = isBoost
        ? `Bonus overload set! Push heavy with clean form.`
        : (this.setIdx === 0
          ? `${this.profile.introCue} Set 1: ${this.targetReps} repetitions!`
          : `Set ${this.setIdx + 1} of ${ex.name}! Target: ${this.targetReps} repetitions!`);
      this.voice.speak(intro, { interrupt: true });
    } else {
      setTimeout(() => {
        if (this.isOpen && this.phase === "COUNTDOWN") {
          this.voice.speak(`First up: ${ex.name}. Set 1 for ${this.targetReps} reps!`, { interrupt: false });
        }
      }, 1450);
    }

    this._updateTopBar();
    this._updateLiveMetricsUI();
    this._setPostureBar("neutral", `Target: ${this.profile.targetCues[0] || ex.note}`);
  }

  _enterActiveSet() {
    this.phase = "ACTIVE";
    document.getElementById("trCountdownBadge").classList.add("hidden");
    document.getElementById("trCalibOverlay").classList.add("hidden");
    document.getElementById("trFinishSetBtn").textContent = "Done Set ✓";

    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const curSet = log.sets[this.setIdx] || {};

    this.ruleState = createRuleState();
    this.repsDone = 0;
    this.badRepsInSet = 0;
    this.setElapsedSec = 0;
    this.paceAccumSec = 0;
    this.targetReps = Number(curSet.reps || ex.defaultReps || 20);
    this.holdTotal = Number(curSet.durationSec || ex.durationSec || 30);
    this.holdRemaining = this.holdTotal;
    this.activeFault = null;
    this.faultPersistSec = 0;
    this.faultClearSec = 0;
    this.announcedFaultId = null;
    this.setFormSamples = [];

    this._updateTopBar();
    this._updateLiveMetricsUI();
    this.voice.playTone("go");
    const goCue = `Go! ${this.targetReps} reps!`;
    this.voice.speak(goCue, { interrupt: true });
    this._setPostureBar("good", this.inputMode === "timer"
      ? `Follow avatar pace — ${this.profile.targetCues[0] || "stay steady"}`
      : `Counting clean reps — ${this.profile.targetCues[0] || "keep steady form"}`);
  }

  _registerRep() {
    this.repsDone += 1;
    this.sessionStats.totalReps += 1;
    this._updateLiveMetricsUI();

    const isHoldAndReps = this.profile.mode === "hold_and_reps";
    this.voice.speakRep(this.repsDone, isHoldAndReps ? null : this.targetReps);

    if (this.activeFault) {
      this.activeFault = null;
      this.announcedFaultId = null;
      this.avatar.setFault(null);
      this._setPostureBar("good", `✓ Correct posture! Rep ${this.repsDone} counted — keep going!`);
    }

    // In Demo Mode, automatically demonstrate a bad-posture rep on Rep 3 of Set 1
    if (this.inputMode === "demo" && !this.demoAutoFaultDone && this.repsDone === 3) {
      this.demoAutoFaultDone = true;
      setTimeout(() => {
        if (this.isOpen && this.phase === "ACTIVE") {
          this.pose.injectDemoFault(3600);
        }
      }, 250);
    }

    if (!isHoldAndReps && this.repsDone >= this.targetReps) {
      this._completeCurrentSet();
    }
  }

  _registerRejectedRep(fault) {
    this.badRepsInSet = (this.badRepsInSet || 0) + 1;
    this.activeFault = fault;
    this.announcedFaultId = fault.id;
    this.faultClearSec = 0;
    this.avatar.setFault(fault);
    this.voice.playTone("fault");
    this._setPostureBar(fault.severity || "warn", `✗ Not Counted — ${fault.fixCue}`);
    this.voice.speak(`${fault.voice} Correct your posture!`, { priority: "fault", interrupt: true });
  }

  _completeCurrentSet() {
    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const curSet = log.sets[this.setIdx];
    const completedReps = this.repsDone || this.targetReps;
    const avgForm = this.inputMode === "timer"
      ? 100
      : (this.setFormSamples.length
        ? Math.round(this.setFormSamples.reduce((a, b) => a + b, 0) / this.setFormSamples.length)
        : 94);

    if (curSet) {
      curSet.done = true;
      curSet.reps = completedReps;
      curSet.formScore = avgForm;
    }

    this.exFormScores.push(avgForm);
    this.sessionStats.setsDone += 1;
    this.sessionStats.formScores.push(avgForm);
    if (curSet && curSet.isBoost) {
      this.sessionStats.boostSetsDone += 1;
    }

    this.avatar.setFault(null);
    this.activeFault = null;
    window.DailyGuideBridge.saveFromTrainer();
    this.voice.playTone("setDone");

    // More sets remaining in pyramid (20 → 15 → 12)? -> 45s Rest!
    if (this.setIdx < log.sets.length - 1) {
      this.setIdx += 1;
      const nextSetReps = log.sets[this.setIdx]?.reps || 15;
      const restSec = Number(ex.restSec) > 0 ? Number(ex.restSec) : 45;
      this._enterRest(restSec, avgForm, false, completedReps, nextSetReps);
      return;
    }

    // All 3 pyramid sets (20, 15, 12) for this exercise completed!
    const exAvgForm = Math.round(this.exFormScores.reduce((a, b) => a + b, 0) / this.exFormScores.length);
    log.status = "done";
    log.aiFormScore = exAvgForm;
    this.sessionStats.exercisesDone += 1;
    window.DailyGuideBridge.saveFromTrainer();

    // Optional Boost Offer (only if user opted in; default is seamless blind autopilot!)
    if (this.enableBoost) {
      const offer = evaluateBoostOffer(ex, log, exAvgForm);
      if (offer) {
        this._enterBoostOffer(offer);
        return;
      }
    }

    // Last exercise completed -> Workout Summary!
    if (this.exIdx >= this.exercises.length - 1) {
      this._enterSummary();
      return;
    }

    // 45-second Transition Gap to Next Exercise (with live Avatar preview of NEXT exercise!)
    const nextEx = this.exercises[this.exIdx + 1];
    const transitionSec = Number(ex.nextExRestSec) > 0 ? Number(ex.nextExRestSec) : 45;
    this._enterRest(transitionSec, exAvgForm, true, completedReps, nextEx?.defaultReps || 20);
  }

  _enterRest(seconds, lastFormScore, isNextExercise = false, completedReps = 0, nextTargetReps = 15) {
    this.phase = "REST";
    this.restRemaining = seconds;
    this.restTotal = seconds;
    this._restTenSecSpoken = false;
    this._restLastBeepInt = 4;
    this._isTransitioningExercise = isNextExercise;
    this._setCamHudVisible(false);
    document.getElementById("trFinishSetBtn").textContent = "Skip Rest →";

    const curEx = this._currentEx();
    const nextEx = isNextExercise ? this.exercises[this.exIdx + 1] : curEx;
    const crossingToStrength = isNextExercise && curEx.section === "cardio" && nextEx && nextEx.section === "strength";

    // Preview NEXT exercise right on the upper Avatar screen during the 45s transition!
    if (isNextExercise && nextEx) {
      const nextProf = getExerciseProfile(nextEx);
      this.avatar.setExercise(nextProf.avatarKey, nextProf.targetCues);
      document.getElementById("trExTitle").textContent = `Up Next: ${nextEx.name}`;
      document.getElementById("trExSub").textContent = `Ex ${this.exIdx + 2}/${this.exercises.length} · Starts in ${seconds}s`;
      const chip = document.getElementById("trPhaseChip");
      chip.className = "trainer-chip" + (nextEx.section === "strength" ? " phase-boost" : " phase-warmup");
      chip.textContent = nextEx.sectionLabel || "Next Exercise Preview";
      this._setPostureBar("neutral", `Next move preview: ${nextProf.targetCues[0] || nextEx.note}`);
    }

    const nextTitle = isNextExercise && nextEx
      ? `Next Exercise: ${nextEx.name}`
      : `Up Next: Set ${this.setIdx + 1} (${nextTargetReps} reps)`;

    let voiceMsg = "";
    if (crossingToStrength) {
      voiceMsg = `Part 1 Core Cardio complete! Grab your 7.5 kilogram dumbbells. Part 2 Strength starts in ${seconds} seconds with ${nextEx.name}!`;
    } else if (isNextExercise && nextEx) {
      voiceMsg = `${curEx.name} complete! Rest for ${seconds} seconds. Next up: ${nextEx.name}, Set 1 for ${nextTargetReps} reps.`;
    } else {
      voiceMsg = `Awesome! You completed ${completedReps} repetitions. Rest for ${seconds} seconds, then Set ${this.setIdx + 1} for ${nextTargetReps} reps.`;
    }
    this.voice.speak(voiceMsg, { priority: "urgent", interrupt: true });

    const badgeText = crossingToStrength
      ? "🏋️ PART 2 · GRAB 7.5 KG DUMBBELLS"
      : isNextExercise
      ? "NEXT EXERCISE GAP · WATCH AVATAR ABOVE"
      : "SET REST · AUTO-RESUMES";

    const banner = document.getElementById("trStageBanner");
    banner.innerHTML = `
      <span class="trainer-chip ${crossingToStrength ? "phase-boost" : ""}" style="${crossingToStrength ? "" : "border-color:rgba(56,189,248,0.45);color:#7dd3fc;"}">${badgeText}</span>
      <div id="trRestNum" style="font-size:3.3rem;font-weight:900;font-variant-numeric:tabular-nums;line-height:1;">${fmtCountdown(seconds)}</div>
      <div style="font-size:0.9rem;font-weight:800;color:#f8fafc;">${nextTitle}</div>
      <div style="font-size:0.74rem;color:#94a3b8;max-width:295px;">
        Completed ${completedReps} reps${this.inputMode !== "timer" ? ` · Form <strong style="color:#4ade80;">${lastFormScore}%</strong>` : ""} · Auto-advances at 00:00
      </div>
      <div style="display:flex;gap:8px;width:100%;max-width:290px;margin-top:4px;">
        <button id="trRestPlusBtn" type="button" class="trainer-cta-btn trainer-cta-secondary" style="padding:10px;">+15s</button>
        <button id="trRestGoBtn" type="button" class="trainer-cta-btn trainer-cta-primary" style="padding:10px;">Start Now →</button>
      </div>
    `;
    banner.classList.remove("hidden");

    document.getElementById("trRestPlusBtn").onclick = () => {
      this.restRemaining += 15;
    };
    document.getElementById("trRestGoBtn").onclick = () => {
      this._startNextSetOrExercise();
    };
  }

  _enterBoostOffer(offer) {
    this.phase = "BOOST_OFFER";
    this.boostOffer = offer;
    this.boostCountdown = 10;
    this._setCamHudVisible(false);
    this.voice.playTone("boost");
    this.voice.speak(offer.voice, { priority: "urgent", interrupt: true });

    const banner = document.getElementById("trStageBanner");
    banner.innerHTML = `
      <span class="trainer-chip phase-boost">🔥 AI OVERLOAD BOOST</span>
      <div style="font-size:1.25rem;font-weight:800;color:#ffffff;line-height:1.2;">${offer.headline}</div>
      <div style="font-size:0.82rem;color:#cbd5e1;max-width:300px;line-height:1.4;">${offer.detail}</div>
      <div style="font-size:0.72rem;color:#86efac;font-weight:600;">Avg Form: ${offer.avgFormScore}% · Raise hand overhead to accept!</div>
      <div style="display:flex;flex-direction:column;gap:8px;width:100%;max-width:290px;margin-top:6px;">
        <button id="trAcceptBoostBtn" type="button" class="trainer-cta-btn trainer-cta-boost">
          🔥 Accept Bonus Set #${offer.setNumber}
        </button>
        <button id="trDeclineBoostBtn" type="button" class="trainer-cta-btn trainer-cta-secondary" style="padding:10px;">
          <span>Move On (<span id="trBoostTimer">${this.boostCountdown}</span>s)</span>
        </button>
      </div>
    `;
    banner.classList.remove("hidden");

    document.getElementById("trAcceptBoostBtn").onclick = () => this._acceptBoostSet();
    document.getElementById("trDeclineBoostBtn").onclick = () => {
      this._advanceToNextExercise();
    };
  }

  _acceptBoostSet() {
    if (!this.boostOffer) return;
    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    log.sets.push({
      done: false,
      reps: this.boostOffer.suggestedReps,
      kg: this.boostOffer.suggestedKg,
      durationSec: this.boostOffer.suggestedSec,
      isBoost: true
    });
    this.setIdx = log.sets.length - 1;
    this.boostOffer = null;
    window.DailyGuideBridge.saveFromTrainer();
    this._hideStageBanner();
    this.voice.playTone("go");
    this._updateTopBar();
    this._enterCountdown(false);
  }

  _startNextSetOrExercise() {
    this._hideStageBanner();
    if (this._isTransitioningExercise) {
      this._isTransitioningExercise = false;
      this._advanceToNextExercise();
    } else {
      this._updateTopBar();
      this._enterCountdown(false);
    }
  }

  _advanceToNextExercise() {
    this._hideStageBanner();
    if (this.exIdx < this.exercises.length - 1) {
      this.exIdx += 1;
      this._loadExercise(this.exIdx, false);
    } else {
      this._enterSummary();
    }
  }

  _enterSummary() {
    this.phase = "SUMMARY";
    this._hideStageBanner();
    this._persistSessionSummaryIfNeeded();
    const avgForm = this.sessionStats.formScores.length
      ? Math.round(this.sessionStats.formScores.reduce((a, b) => a + b, 0) / this.sessionStats.formScores.length)
      : 95;

    this.voice.playTone("boost");
    this.voice.speak(`Daily belly-fat workout complete! You crushed ${this.sessionStats.setsDone} sets and ${this.sessionStats.totalReps} repetitions! See you tomorrow!`, { priority: "urgent", interrupt: true });

    const modal = document.getElementById("trModalLayer");
    modal.innerHTML = `
      <div class="trainer-modal-card" style="text-align:center;">
        <span class="trainer-chip phase-boost" style="margin-bottom:8px;">DAILY STREAK LOGGED ✓</span>
        <h2>Belly-Fat Routine Complete!</h2>
        <p>Core Cardio + Dumbbell Strength logged automatically to your daily streak.</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;">
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Sets Logged</div>
            <div style="font-size:1.6rem;font-weight:800;color:#ffffff;">${this.sessionStats.setsDone}</div>
          </div>
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Total Reps</div>
            <div style="font-size:1.6rem;font-weight:800;color:#60a5fa;">${this.sessionStats.totalReps}</div>
          </div>
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Avg Posture</div>
            <div style="font-size:1.6rem;font-weight:800;color:#4ade80;">${avgForm}%</div>
          </div>
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Exercises</div>
            <div style="font-size:1.6rem;font-weight:800;color:#fbbf24;">${this.sessionStats.exercisesDone}</div>
          </div>
        </div>
        <button id="trDoneSummaryBtn" type="button" class="trainer-cta-btn trainer-cta-primary" style="margin-top:18px;">
          Finish & View Streak
        </button>
      </div>
    `;
    modal.classList.remove("hidden");
    document.getElementById("trDoneSummaryBtn").onclick = () => this.close();
  }

  _hideStageBanner() {
    document.getElementById("trStageBanner").classList.add("hidden");
  }

  _setCaption(text) {
    const el = document.getElementById("trCaptionPill");
    if (el) el.textContent = text;
  }

  _setPostureBar(status, text) {
    const bar = document.getElementById("trPostureBar");
    const txt = document.getElementById("trPostureText");
    if (!bar || !txt) return;
    bar.className = "trainer-posture-bar" + (status === "good" ? " status-good" : status === "warn" ? " status-warn" : status === "bad" ? " status-bad" : "");
    txt.textContent = text;
  }

  _updateLiveMetricsUI(latestScore = null, readout = null) {
    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const totalSets = log.sets.length;
    const pLabel = document.getElementById("trPrimaryLabel");
    const pVal = document.getElementById("trPrimaryValue");
    const pSub = document.getElementById("trPrimarySub");

    const elapsedStr = fmtTime(this.setElapsedSec);

    if (this.profile.mode === "hold") {
      pLabel.textContent = "HOLD TIME";
      pVal.textContent = fmtCountdown(this.holdRemaining);
      pSub.textContent = `S${this.setIdx + 1}/${totalSets}`;
    } else {
      pLabel.textContent = "REPS";
      pVal.textContent = `${this.repsDone} / ${this.targetReps}`;
      pSub.textContent = `S${this.setIdx + 1}/${totalSets} · ${elapsedStr}`;
    }

    // Update Timer + Auto-Pace Studio UI
    if (this.inputMode === "timer") {
      const bigReps = document.getElementById("trTimerRepsBig");
      const bigClk = document.getElementById("trTimerClockBig");
      const ring = document.getElementById("trPaceRing");
      if (bigReps) bigReps.textContent = `${this.repsDone} / ${this.targetReps}`;
      if (bigClk) bigClk.textContent = `⏱️ ${elapsedStr}`;
      if (ring && this.targetReps > 0) {
        const circ = 2 * Math.PI * 68;
        const pct = Math.min(1, this.repsDone / this.targetReps);
        ring.setAttribute("stroke-dashoffset", String(circ * (1 - pct)));
      }
    }

    if (latestScore !== null) {
      const fVal = document.getElementById("trFormValue");
      const fSub = document.getElementById("trFormSub");
      fVal.textContent = `${Math.round(latestScore)}%`;
      fVal.className = "trainer-metric-value " + (latestScore >= 82 ? "trainer-form-good" : latestScore >= 68 ? "trainer-form-warn" : "trainer-form-bad");
      fSub.textContent = latestScore >= 82 ? "Great Form" : "Adjust Form";
    }

    if (readout) {
      document.getElementById("trReadoutChip").textContent = readout;
    }
  }

  _toggleYouTubeView() {
    const ex = this._currentEx();
    const ytId = extractYouTubeId(ex?.clipUrl);
    if (!ytId) return;
    const wrap = document.getElementById("trYtWrap");
    const btn = document.getElementById("trToggleYtBtn");
    this.showingYouTube = !this.showingYouTube;
    if (this.showingYouTube) {
      wrap.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&playsinline=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
      wrap.classList.remove("hidden");
      btn.textContent = "🧍 Avatar";
    } else {
      this._hideYouTube();
    }
  }

  _hideYouTube() {
    this.showingYouTube = false;
    const wrap = document.getElementById("trYtWrap");
    const btn = document.getElementById("trToggleYtBtn");
    if (wrap) {
      wrap.innerHTML = "";
      wrap.classList.add("hidden");
    }
    if (btn) btn.textContent = "▶ Short";
  }

  // =========================================================
  // MAIN 60FPS ANIMATION + AUTOPILOT / POSE LOOP
  // =========================================================
  _loop(now) {
    if (!this.isOpen) return;
    this.rafId = requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.1, Math.max(0.008, (now - this.lastFrameAt) / 1000));
    this.lastFrameAt = now;

    // Always animate Upper Digital Trainer Avatar
    if (!this.showingYouTube && this.avatar) {
      this.avatar.render(now);
    }

    if (this.paused || this.phase === "SETUP" || this.phase === "LOADING" || this.phase === "SUMMARY") {
      return;
    }

    const lm = this.inputMode === "timer" ? null : this.pose.detectFrame(this.profile?.family || "claps_under_legs", now);
    let jointStatus = {};
    let gestureInfo = null;

    // 1. CALIBRATION PHASE (Camera / Demo only)
    if (this.phase === "CALIBRATING") {
      const cal = this.pose.checkCalibration(lm, this.profile.framing);
      document.getElementById("trChkHead").classList.toggle("ok", cal.headOk);
      document.getElementById("trChkTorso").classList.toggle("ok", cal.torsoOk);
      document.getElementById("trChkLegs").classList.toggle("ok", cal.legsOk);
      document.getElementById("trFrameBox").classList.toggle("locked", cal.allGood);
      document.getElementById("trCalibLockLabel").textContent = cal.allGood ? "Body Detected! Hold still..." : cal.hint;

      if (cal.allGood) this.calibHoldSec += dt;
      else this.calibHoldSec = Math.max(0, this.calibHoldSec - dt * 1.5);

      const pct = Math.min(100, Math.round((this.calibHoldSec / 1.5) * 100));
      document.getElementById("trCalibBar").style.width = `${pct}%`;

      if (this.calibHoldSec >= 1.5) {
        this._finishCalibration();
      }
    }

    // 2. COUNTDOWN PHASE (3 - 2 - 1 - GO!)
    else if (this.phase === "COUNTDOWN") {
      this.countdownSec -= dt;
      const whole = Math.max(1, Math.ceil(this.countdownSec));
      if (whole !== this.lastCountdownInt && whole <= 3) {
        this.lastCountdownInt = whole;
        document.getElementById("trCountdownNum").textContent = String(whole);
        this.voice.playTone("countdown");
      }
      if (this.countdownSec <= 0) {
        this._enterActiveSet();
      }
    }

    // 3. ACTIVE SET PHASE
    else if (this.phase === "ACTIVE") {
      this.setElapsedSec += dt;

      // Mode A: Hands-Free Timer + Auto-Pace Rep Counter (No Camera)
      if (this.inputMode === "timer") {
        const pace = Number(this._currentEx()?.paceSecPerRep) || 1.8;
        this.paceAccumSec += dt;
        if (this.paceAccumSec >= pace) {
          this.paceAccumSec -= pace;
          this._registerRep();
          if (this.phase !== "ACTIVE") return;
        }
        this._updateLiveMetricsUI(null, `⏱️ ${fmtTime(this.setElapsedSec)}`);
      }
      // Mode B: Live AI Camera / Demo Vision
      else if (lm) {
        const aspect = this.pose.getAspectRatio();
        const res = this.profile.evaluate(lm, this.ruleState, dt, now, aspect);
        jointStatus = res.jointStatus || {};
        this.setFormSamples.push(res.formScore);

        if (res.rejectedRep && this.setElapsedSec > 0.7) {
          this._registerRejectedRep(res.rejectedRep);
        }

        if (res.repIncrement > 0) {
          this._registerRep();
          if (this.phase !== "ACTIVE") return;
        }

        if (this.profile.mode === "hold" || this.profile.mode === "hold_and_reps") {
          this.holdRemaining = Math.max(0, this.holdRemaining - (res.activeHoldDelta || 0));
          if (this.holdRemaining <= 0) {
            this._completeCurrentSet();
            return;
          }
        }

        if (res.fault) {
          this.faultPersistSec += dt;
          this.faultClearSec = 0;
          if (this.faultPersistSec >= 0.35) {
            this.activeFault = res.fault;
            this.avatar.setFault(res.fault);
            this._setPostureBar(res.fault.severity, `Fix Posture: ${res.fault.fixCue}`);
            if (this.announcedFaultId !== res.fault.id) {
              this.announcedFaultId = res.fault.id;
              this.voice.playTone("fault");
              this.voice.speak(res.fault.voice, { priority: "fault" });
            }
          }
        } else {
          this.faultPersistSec = 0;
          if (this.activeFault) {
            this.faultClearSec += dt;
            if (this.faultClearSec >= 0.65) {
              this.activeFault = null;
              this.announcedFaultId = null;
              this.avatar.setFault(null);
              this.voice.playTone("fixed");
              this.voice.speak("Now this is correct posture, keep going!", { priority: "normal", interrupt: true });
              this._setPostureBar("good", `✓ Correct posture! Keep going!`);
            }
          }
        }

        this._updateLiveMetricsUI(res.formScore, res.readout);
      } else {
        document.getElementById("trReadoutChip").textContent = "Step Into View";
        this._updateLiveMetricsUI(null, null);
      }
    }

    // 4. REST / NEXT-EXERCISE 45s GAP PHASE
    else if (this.phase === "REST") {
      this.restRemaining -= dt;
      const numEl = document.getElementById("trRestNum");
      if (numEl) numEl.textContent = fmtCountdown(this.restRemaining);

      if (!this._restTenSecSpoken && this.restRemaining <= 10.2 && this.restRemaining > 8) {
        this._restTenSecSpoken = true;
        this.voice.speak("10 seconds left! Get in position!", { interrupt: true });
      }
      const whole = Math.ceil(this.restRemaining);
      if (whole <= 3 && whole >= 1 && whole !== this._restLastBeepInt) {
        this._restLastBeepInt = whole;
        this.voice.playTone("countdown");
      }

      if (this.inputMode !== "timer") {
        gestureInfo = this.pose.updateRaiseHandGesture(lm, dt);
      }
      if ((gestureInfo && gestureInfo.triggered) || this.restRemaining <= 0) {
        this._startNextSetOrExercise();
        return;
      }
    }

    // 5. OPTIONAL BOOST OFFER PHASE
    else if (this.phase === "BOOST_OFFER") {
      this.boostCountdown -= dt;
      const btEl = document.getElementById("trBoostTimer");
      if (btEl) btEl.textContent = String(Math.max(0, Math.ceil(this.boostCountdown)));

      if (this.inputMode !== "timer") {
        gestureInfo = this.pose.updateRaiseHandGesture(lm, dt);
      }
      if (gestureInfo && gestureInfo.triggered) {
        this._acceptBoostSet();
        return;
      }
      if (this.boostCountdown <= 0) {
        this._advanceToNextExercise();
        return;
      }
    }

    if (this.inputMode !== "timer") {
      this.pose.drawOverlay(lm, jointStatus, gestureInfo);
    }
  }
}

window.AITrainer = new AITrainerController();
