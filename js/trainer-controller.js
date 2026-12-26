// =========================================================
// Daily Guide PWA v2 — Persistent Split-Screen AI Trainer Controller
// Coordinates Camera/Pose, Avatar, Voice Coach, Rep/Form State & Boost Engine
// =========================================================

import { VoiceCoach } from "./voice-coach.js";
import { getExerciseProfile, createRuleState } from "./exercise-rules.js";
import { AvatarRenderer } from "./avatar-renderer.js";
import { PoseEngine } from "./pose-engine.js";
import { evaluateBoostOffer } from "./boost-engine.js";

function fmtTime(sec) {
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
    this.inputMode = "camera"; // "camera" | "demo"
    this.dayId = "mon";
    this.exercises = [];
    this.exIdx = 0;
    this.setIdx = 0;
    this.profile = null;
    this.ruleState = createRuleState();

    // Live tracking metrics
    this.repsDone = 0;
    this.targetReps = 12;
    this.holdRemaining = 30;
    this.holdTotal = 30;
    this.calibHoldSec = 0;
    this.countdownSec = 3;
    this.lastCountdownInt = 4;
    this.restRemaining = 0;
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

    // Session summary counters
    this.sessionStats = {
      exercisesDone: 0,
      setsDone: 0,
      totalReps: 0,
      boostSetsDone: 0,
      formScores: []
    };
  }

  _ensureMounted() {
    if (this.root) return;
    this.root = document.getElementById("aiTrainerOverlay");
    if (!this.root) return;

    this.splitModeIdx = 0; // 0: 32/68 spacious cam, 1: 23/77 max cam, 2: 44/56 balanced
    this.root.innerHTML = `
      <div class="trainer-shell">
        <!-- Ultra-Slim Top Bar -->
        <div class="trainer-topbar">
          <button id="trExitBtn" type="button" class="trainer-icon-btn danger">✕ Exit</button>
          <div class="trainer-topbar-title">
            <div id="trExTitle" class="trainer-topbar-ex">AI Camera Trainer</div>
            <div id="trExSub" class="trainer-topbar-sub">Set 1 / 3 · Ready</div>
          </div>
          <div style="display:flex;gap:4px;">
            <button id="trSplitBtn" type="button" class="trainer-icon-btn" title="Resize camera split">⇕</button>
            <button id="trFitBtn" type="button" class="trainer-icon-btn" title="Wide camera fit">⊡</button>
            <button id="trMuteBtn" type="button" class="trainer-icon-btn" title="Toggle voice">🔊</button>
            <button id="trPauseBtn" type="button" class="trainer-icon-btn" title="Pause">⏸</button>
          </div>
        </div>

        <!-- Spacious Split Screen (Default 32% Upper Avatar / 68% Camera View) -->
        <div id="trSplitContainer" class="trainer-split">
          <!-- UPPER STAGE: Compact Athletic Avatar + Live Posture Guide -->
          <div class="trainer-upper">
            <canvas id="trainerAvatarCanvas"></canvas>
            <div id="trYtWrap" class="trainer-yt-wrap hidden"></div>

            <div class="trainer-upper-hud-top">
              <span id="trPhaseChip" class="trainer-chip">AI Trainer Avatar</span>
              <div style="display:flex;gap:5px;">
                <button id="trToggleYtBtn" type="button" class="trainer-chip trainer-chip-btn hidden">▶ Short</button>
                <span id="trReadoutChip" class="trainer-chip">Ready</span>
              </div>
            </div>

            <div id="trPostureBar" class="trainer-posture-bar">
              <span class="trainer-posture-dot"></span>
              <span id="trPostureText" class="trainer-posture-text">Upper stage demonstrates ideal posture and live form fixes.</span>
            </div>
          </div>

          <!-- LOWER STAGE: Spacious Edge-to-Edge Mirrored Camera + Pose Skeleton -->
          <div class="trainer-lower">
            <video id="trainerVideo" playsinline muted autoplay></video>
            <canvas id="trainerPoseCanvas"></canvas>

            <!-- Compact Floating Corner Counters -->
            <div id="trCamHudTop" class="trainer-cam-hud-top">
              <div class="trainer-metric-card">
                <div id="trPrimaryLabel" class="trainer-metric-label">REPS</div>
                <div id="trPrimaryValue" class="trainer-metric-value">0 / 20</div>
                <div id="trPrimarySub" class="trainer-metric-sub">Set 1 of 2</div>
              </div>
              <div class="trainer-metric-card">
                <div class="trainer-metric-label">POSTURE</div>
                <div id="trFormValue" class="trainer-metric-value trainer-form-good">--%</div>
                <div id="trFormSub" class="trainer-metric-sub">AI Observing</div>
              </div>
            </div>

            <!-- Open-Center Calibration Overlay (never blocks your face!) -->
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

            <!-- Inline Rest / Boost Banner -->
            <div id="trStageBanner" class="trainer-stage-banner hidden"></div>

            <!-- Unified Bottom Dock (Caption cleanly stacked above controls — zero overlap!) -->
            <div class="trainer-lower-dock">
              <div id="trCaptionWrap" class="trainer-caption-wrap">
                <div id="trCaptionPill" class="trainer-caption-pill">Put your phone on a tripod and step into view.</div>
              </div>
              <div id="trBottomControls" class="trainer-bottom-controls">
                <button id="trFaultTestBtn" type="button" class="trainer-ctrl-btn accent-warn hidden">⚡ Test Fault</button>
                <button id="trRepPlusBtn" type="button" class="trainer-ctrl-btn">+1 Rep</button>
                <button id="trFinishSetBtn" type="button" class="trainer-ctrl-btn primary">Done Set ✓</button>
                <button id="trSkipExBtn" type="button" class="trainer-ctrl-btn">Skip Ex →</button>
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
      const labels = ["Spacious Cam (68%)", "Max Camera (77%)", "Balanced Split (56%)"];
      this.splitModeIdx = (this.splitModeIdx + 1) % modes.length;
      const splitEl = document.getElementById("trSplitContainer");
      splitEl.className = "trainer-split" + (modes[this.splitModeIdx] ? ` ${modes[this.splitModeIdx]}` : "");
      this._setCaption(`Layout: ${labels[this.splitModeIdx]}`);
    };

    document.getElementById("trFitBtn").onclick = () => {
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
        this.pose.injectDemoFault(4200);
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
    this.sessionTitle = options.title || `${plan.name} · ${plan.focus}`;
    this._sessionRecorded = false;

    if (Array.isArray(options.exercises) && options.exercises.length) {
      this.exercises = options.exercises;
    } else {
      this.exercises = plan.exercises.filter(e => !["ex_walk", "ex_restwalk", "ex_review"].includes(e.id));
    }
    if (!this.exercises.length) {
      this.exercises = [
        { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 1, defaultReps: 15, targetReps: "15", restSec: 20, equipment: "Bodyweight", note: "Full-body warm-up." }
      ];
    }

    // Determine starting index
    if (typeof options.startExId === "string") {
      const found = this.exercises.findIndex(e => e.id === options.startExId);
      this.exIdx = found >= 0 ? found : 0;
    } else {
      this.exIdx = 0;
    }

    this.isOpen = true;
    this.paused = false;
    this.sessionStats = { exercisesDone: 0, setsDone: 0, totalReps: 0, boostSetsDone: 0, formScores: [] };
    this.root.classList.remove("hidden");

    if (options.autoMode === "camera" || options.autoMode === "demo") {
      this.voice.unlock();
      this._bootSession(options.autoMode);
    } else {
      this._showSetupModal({ name: this.sessionTitle, focus: options.subtitle || plan.focus });
    }
  }

  _persistSessionSummaryIfNeeded() {
    if (this._sessionRecorded || this.sessionStats.setsDone <= 0) return;
    this._sessionRecorded = true;
    const avgForm = this.sessionStats.formScores.length
      ? Math.round(this.sessionStats.formScores.reduce((a, b) => a + b, 0) / this.sessionStats.formScores.length)
      : 92;
    if (window.DailyGuideBridge && window.DailyGuideBridge.recordSessionSummary) {
      window.DailyGuideBridge.recordSessionSummary({
        title: this.sessionTitle || "AI Camera Session",
        mode: this.inputMode,
        setsDone: this.sessionStats.setsDone,
        totalReps: this.sessionStats.totalReps,
        boostSetsDone: this.sessionStats.boostSetsDone,
        avgForm,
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
      <option value="${i}" ${i === this.exIdx ? "selected" : ""}>${i + 1}. ${ex.name} (${ex.sets} sets)</option>
    `).join("");

    modal.innerHTML = `
      <div class="trainer-modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:0.7rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#60a5fa;">AI Camera Trainer · v2 Prototype</span>
          <button id="trSetupCloseBtn" type="button" style="background:none;border:none;color:#94a3b8;font-size:0.8rem;cursor:pointer;">Cancel</button>
        </div>
        <h2 style="margin-top:6px;">Tripod Split-Screen Coach</h2>
        <p>Set your phone on a tripod and open the front camera. The AI detects your body, demos each move on the upper screen, corrects your posture live, counts every rep, and challenges you with bonus heavy sets.</p>

        <div style="margin-top:14px;">
          <label style="display:block;font-size:0.72rem;font-weight:600;color:#cbd5e1;margin-bottom:5px;">Start Exercise (${plan.name} · ${plan.focus})</label>
          <select id="trStartExSelect" style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid #334155;background:#0b1120;color:#f8fafc;font-size:0.82rem;">
            ${exOptions}
          </select>
        </div>

        <div style="margin-top:14px;padding:10px 12px;border-radius:12px;background:#0b1120;border:1px solid #1e293b;font-size:0.74rem;color:#94a3b8;line-height:1.45;">
          <strong style="color:#e2e8f0;">100% On-Device Vision:</strong> Uses MediaPipe 33-point pose tracking directly on your device — video never leaves your phone.
        </div>

        <div style="display:flex;flex-direction:column;gap:9px;margin-top:16px;">
          <button id="trStartCameraBtn" type="button" class="trainer-cta-btn trainer-cta-primary">
            📷 Start Live Front Camera
          </button>
          <button id="trStartDemoBtn" type="button" class="trainer-cta-btn trainer-cta-secondary">
            ⚡ Preview in Interactive Demo Mode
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
    const setStatus = (msg) => {
      modal.innerHTML = `
        <div class="trainer-modal-card" style="text-align:center;">
          <h2>${mode === "camera" ? "Starting AI Camera..." : "Starting Interactive Demo..."}</h2>
          <p id="trLoadMsg" style="margin-top:8px;">${msg}</p>
        </div>
      `;
    };
    modal.classList.remove("hidden");

    try {
      if (mode === "camera") {
        await this.pose.initCamera((msg) => setStatus(msg));
      } else {
        this.pose.initDemo();
      }
    } catch (err) {
      modal.innerHTML = `
        <div class="trainer-modal-card">
          <h2>Camera Access Unavailable</h2>
          <p>${err.message || "Could not open front camera. Make sure camera permissions are allowed on HTTPS."}</p>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px;">
            <button id="trFallbackDemoBtn" type="button" class="trainer-cta-btn trainer-cta-primary">⚡ Launch Interactive Demo Mode</button>
            <button id="trFallbackExitBtn" type="button" class="trainer-cta-btn trainer-cta-secondary">Back to Plan</button>
          </div>
        </div>
      `;
      document.getElementById("trFallbackDemoBtn").onclick = () => this._bootSession("demo");
      document.getElementById("trFallbackExitBtn").onclick = () => this.close();
      return;
    }

    modal.classList.add("hidden");
    document.getElementById("trFaultTestBtn").classList.toggle("hidden", mode !== "demo");

    this._loadExercise(this.exIdx, true);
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

    // Find first incomplete set or start at Set 0
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const firstUndone = log.sets.findIndex(s => !s.done);
    this.setIdx = firstUndone >= 0 ? firstUndone : 0;
    const curSet = log.sets[this.setIdx] || {};

    // Reset live card metrics immediately so no stale numbers appear during calibration/countdown
    this.repsDone = 0;
    this.targetReps = Number(curSet.reps || ex.defaultReps || 12);
    this.holdTotal = Number(curSet.durationSec || window.DailyGuideBridge.getExerciseTimerSec(this.dayId, ex) || 30);
    this.holdRemaining = this.holdTotal;
    const fVal = document.getElementById("trFormValue");
    const fSub = document.getElementById("trFormSub");
    if (fVal) { fVal.textContent = "--%"; fVal.className = "trainer-metric-value trainer-form-good"; }
    if (fSub) fSub.textContent = "Get Ready";

    // Configure Avatar
    this.avatar.setExercise(this.profile.avatarKey, this.profile.targetCues);

    // Toggle YouTube reference button if clipUrl exists
    const ytBtn = document.getElementById("trToggleYtBtn");
    ytBtn.classList.toggle("hidden", !extractYouTubeId(ex.clipUrl));
    ytBtn.textContent = "▶ Short";

    this._updateTopBar();
    this._updateLiveMetricsUI(null, "Ready");
    this._hideStageBanner();

    if (requireCalibration) {
      this._enterCalibration();
    } else {
      this._enterCountdown();
    }
  }

  _setCamHudVisible(visible) {
    const hud = document.getElementById("trCamHudTop");
    if (hud) hud.style.visibility = visible ? "visible" : "hidden";
  }

  _updateTopBar() {
    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const curSet = log.sets[this.setIdx] || {};
    const totalSets = log.sets.length;
    const isBoost = !!curSet.isBoost;
    const isWarmup = ex.id === "ex_jj" || ex.id.startsWith("ex_mr_");

    document.getElementById("trExTitle").textContent = ex.name;
    const weightTxt = ex.kind === "sets_weighted" && curSet.kg ? ` · ${curSet.kg} kg` : "";
    document.getElementById("trExSub").textContent = `Ex ${this.exIdx + 1}/${this.exercises.length} · ${isBoost ? "BOOST SET" : `Set ${this.setIdx + 1}/${totalSets}`}${weightTxt}`;

    const chip = document.getElementById("trPhaseChip");
    chip.className = "trainer-chip" + (isBoost ? " phase-boost" : isWarmup ? " phase-warmup" : "");
    chip.textContent = isBoost ? "🔥 Bonus Overload Set" : isWarmup ? "Warm-Up Demo" : "AI Trainer Avatar";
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
    this.voice.speak("Body detected! You look great in frame. Okay, now let's get started!", { priority: "urgent", interrupt: true });
    this._enterCountdown(true);
  }

  _enterCountdown(afterCalib = false) {
    this.phase = "COUNTDOWN";
    this.countdownSec = afterCalib ? 4.2 : 3.2;
    this.lastCountdownInt = 5;
    this._setCamHudVisible(true);
    document.getElementById("trCaptionWrap")?.classList.remove("hidden");
    document.getElementById("trCountdownBadge").classList.remove("hidden");
    document.getElementById("trFinishSetBtn").textContent = "Start Now";

    const ex = this._currentEx();
    const log = window.DailyGuideBridge.ensureExerciseLog(this.dayId, ex);
    const curSet = log.sets[this.setIdx] || {};
    const isBoost = !!curSet.isBoost;

    document.getElementById("trCountdownLabel").textContent = isBoost
      ? `Bonus Heavy Set ${this.setIdx + 1}`
      : `${ex.name} · Set ${this.setIdx + 1}`;

    if (!afterCalib) {
      const intro = isBoost
        ? `Bonus overload set! Push heavy with clean form. Get ready!`
        : (this.setIdx === 0
          ? this.profile.introCue
          : `Resuming Set ${this.setIdx + 1} of ${ex.name}! Let's count ${this.targetReps} clean repetitions!`);
      this.voice.speak(intro, { interrupt: true });
    } else {
      setTimeout(() => {
        if (this.isOpen && this.phase === "COUNTDOWN") {
          this.voice.speak(`First up: ${this.profile.introCue}`, { interrupt: false });
        }
      }, 1500);
    }

    this._setPostureBar("neutral", `Target: ${this.profile.targetCues[0] || "Controlled form"}`);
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
    this.targetReps = Number(curSet.reps || ex.defaultReps || 12);
    this.holdTotal = Number(curSet.durationSec || window.DailyGuideBridge.getExerciseTimerSec(this.dayId, ex) || 30);
    this.holdRemaining = this.holdTotal;
    this.activeFault = null;
    this.faultPersistSec = 0;
    this.faultClearSec = 0;
    this.announcedFaultId = null;
    this.setFormSamples = [];

    this._updateTopBar();
    this._updateLiveMetricsUI();
    this.voice.playTone("go");
    const goCue = this.profile.mode === "hold"
      ? `Go! Hold steady for ${this.holdTotal} seconds.`
      : `Go! Let's count ${this.targetReps} clean reps!`;
    this.voice.speak(goCue, { interrupt: true });
    this._setPostureBar("good", `Counting clean reps — ${this.profile.targetCues[0] || "keep steady form"}`);
  }

  _registerRep() {
    this.repsDone += 1;
    this.sessionStats.totalReps += 1;
    this._updateLiveMetricsUI();

    const isHoldAndReps = this.profile.mode === "hold_and_reps";
    this.voice.speakRep(this.repsDone, isHoldAndReps ? null : this.targetReps);

    // Clear active fault state if user just landed a clean rep after correcting posture
    if (this.activeFault) {
      this.activeFault = null;
      this.announcedFaultId = null;
      this.avatar.setFault(null);
      this._setPostureBar("good", `✓ Correct posture! Rep ${this.repsDone} counted — keep going!`);
    }

    // In Demo Mode, automatically demonstrate a bad-posture rep on Rep 3 of Set 1 so user sees rejection & recovery!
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
    const completedReps = this.repsDone;
    const avgForm = this.setFormSamples.length
      ? Math.round(this.setFormSamples.reduce((a, b) => a + b, 0) / this.setFormSamples.length)
      : 92;

    if (curSet) {
      curSet.done = true;
      if (this.profile.mode !== "hold" && completedReps > 0) {
        curSet.reps = completedReps;
      }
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

    // Check if more planned sets remain
    if (this.setIdx < log.sets.length - 1) {
      this.setIdx += 1;
      const baseRest = Number(ex.restSec) > 0 ? Number(ex.restSec) : 20;
      const restSec = this.inputMode === "demo" ? Math.min(10, baseRest) : baseRest;
      this._enterRest(restSec, avgForm, false, completedReps);
      return;
    }

    // All currently scheduled sets for this exercise are done!
    const exAvgForm = Math.round(this.exFormScores.reduce((a, b) => a + b, 0) / this.exFormScores.length);
    log.status = "done";
    log.aiFormScore = exAvgForm;
    window.DailyGuideBridge.saveFromTrainer();

    // Evaluate Adaptive Boost / Overload Set Offer!
    const offer = evaluateBoostOffer(ex, log, exAvgForm);
    if (offer) {
      this._enterBoostOffer(offer);
    } else {
      this.sessionStats.exercisesDone += 1;
      const repSummary = this.profile.mode === "hold"
        ? `Hold complete`
        : `You have completed ${completedReps || this.targetReps} repetitions`;
      this.voice.speak(`Awesome! ${repSummary} of ${ex.name} with ${exAvgForm} percent form!`, { priority: "urgent", interrupt: true });
      this._enterRest(this.inputMode === "demo" ? 6 : 10, exAvgForm, true, completedReps);
    }
  }

  _enterRest(seconds, lastFormScore, isNextExercise = false, completedReps = 0) {
    this.phase = "REST";
    this.restRemaining = seconds;
    this._isTransitioningExercise = isNextExercise;
    this._setCamHudVisible(false);
    document.getElementById("trFinishSetBtn").textContent = "Skip Rest →";

    const nextTitle = isNextExercise
      ? (this.exIdx < this.exercises.length - 1 ? `Next: ${this.exercises[this.exIdx + 1].name}` : "Workout Complete!")
      : `Up Next: Set ${this.setIdx + 1} of ${this._currentEx().name}`;

    if (!isNextExercise) {
      const donePhrase = this.profile.mode === "hold"
        ? `Hold complete`
        : `Okay, you have completed ${completedReps || this.targetReps} repetitions`;
      this.voice.speak(`${donePhrase}! Rest for ${seconds} seconds, then we'll resume again.`, { priority: "urgent", interrupt: true });
    }

    const banner = document.getElementById("trStageBanner");
    banner.innerHTML = `
      <span class="trainer-chip" style="border-color:rgba(56,189,248,0.45);color:#7dd3fc;">RECOVERY REST</span>
      <div id="trRestNum" style="font-size:3.2rem;font-weight:900;font-variant-numeric:tabular-nums;line-height:1;">${fmtTime(seconds)}</div>
      <div style="font-size:0.86rem;font-weight:700;color:#f8fafc;">${nextTitle}</div>
      <div style="font-size:0.74rem;color:#94a3b8;">${completedReps > 0 ? `Completed ${completedReps} clean reps · ` : ""}Form: <strong style="color:#4ade80;">${lastFormScore}%</strong> · Raise hand or tap to resume early</div>
      <div style="display:flex;gap:8px;width:100%;max-width:290px;margin-top:4px;">
        <button id="trRestPlusBtn" type="button" class="trainer-cta-btn trainer-cta-secondary" style="padding:10px;">+10s</button>
        <button id="trRestGoBtn" type="button" class="trainer-cta-btn trainer-cta-primary" style="padding:10px;">Resume Now →</button>
      </div>
    `;
    banner.classList.remove("hidden");

    document.getElementById("trRestPlusBtn").onclick = () => {
      this.restRemaining += 10;
    };
    document.getElementById("trRestGoBtn").onclick = () => {
      this._startNextSetOrExercise();
    };
  }

  _enterBoostOffer(offer) {
    this.phase = "BOOST_OFFER";
    this.boostOffer = offer;
    this.boostCountdown = 12;
    this._setCamHudVisible(false);
    this.voice.playTone("boost");
    this.voice.speak(offer.voice, { priority: "urgent", interrupt: true });

    const banner = document.getElementById("trStageBanner");
    banner.innerHTML = `
      <span class="trainer-chip phase-boost">🔥 AI OVERLOAD BOOST</span>
      <div style="font-size:1.25rem;font-weight:800;color:#ffffff;line-height:1.2;">${offer.headline}</div>
      <div style="font-size:0.82rem;color:#cbd5e1;max-width:300px;line-height:1.4;">${offer.detail}</div>
      <div style="font-size:0.72rem;color:#86efac;font-weight:600;">Avg Form: ${offer.avgFormScore}% · Raise your hand overhead to accept hands-free!</div>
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
      this.sessionStats.exercisesDone += 1;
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
      const prevFraming = this.profile?.framing;
      this.exIdx += 1;
      const nextProf = getExerciseProfile(this._currentEx());
      const framingChanged = prevFraming !== nextProf.framing;
      this._loadExercise(this.exIdx, false);
      if (framingChanged) {
        this._setPostureBar("neutral", nextProf.framingInstruction);
      }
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
      : 92;

    this.voice.playTone("boost");
    this.voice.speak(`Workout complete! You logged ${this.sessionStats.setsDone} sets and ${this.sessionStats.totalReps} reps with an average posture score of ${avgForm} percent!`, { interrupt: true });

    const modal = document.getElementById("trModalLayer");
    modal.innerHTML = `
      <div class="trainer-modal-card" style="text-align:center;">
        <span class="trainer-chip phase-boost" style="margin-bottom:8px;">SESSION SAVED TO PROGRESS</span>
        <h2>Workout Complete!</h2>
        <p>Your sets, reps, posture scores, and boost sets have been saved automatically.</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;">
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Sets Logged</div>
            <div style="font-size:1.6rem;font-weight:800;color:#ffffff;">${this.sessionStats.setsDone}</div>
          </div>
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Avg Posture</div>
            <div style="font-size:1.6rem;font-weight:800;color:#4ade80;">${avgForm}%</div>
          </div>
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Total Reps</div>
            <div style="font-size:1.6rem;font-weight:800;color:#60a5fa;">${this.sessionStats.totalReps}</div>
          </div>
          <div style="background:#0b1120;border:1px solid #1e293b;border-radius:14px;padding:12px;">
            <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Boost Sets</div>
            <div style="font-size:1.6rem;font-weight:800;color:#fbbf24;">${this.sessionStats.boostSetsDone}</div>
          </div>
        </div>
        <button id="trDoneSummaryBtn" type="button" class="trainer-cta-btn trainer-cta-primary" style="margin-top:18px;">
          Return to FormCoach AI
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

    if (this.profile.mode === "hold") {
      pLabel.textContent = "HOLD TIME";
      pVal.textContent = fmtTime(this.holdRemaining);
      pSub.textContent = `Set ${this.setIdx + 1} of ${totalSets}`;
    } else if (this.profile.mode === "hold_and_reps") {
      pLabel.textContent = "REPS · TIME";
      pVal.textContent = `${this.repsDone} · ${fmtTime(this.holdRemaining)}`;
      pSub.textContent = `Set ${this.setIdx + 1} of ${totalSets}`;
    } else {
      pLabel.textContent = "REPS";
      pVal.textContent = `${this.repsDone} / ${this.targetReps}`;
      pSub.textContent = `Set ${this.setIdx + 1} of ${totalSets}`;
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
  // MAIN 60FPS ANIMATION + POSE INFERENCE LOOP
  // =========================================================
  _loop(now) {
    if (!this.isOpen) return;
    this.rafId = requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.1, Math.max(0.008, (now - this.lastFrameAt) / 1000));
    this.lastFrameAt = now;

    // Always animate Upper Trainer Avatar smoothly (unless YouTube Short is active)
    if (!this.showingYouTube && this.avatar) {
      this.avatar.render(now);
    }

    if (this.paused || this.phase === "SETUP" || this.phase === "LOADING" || this.phase === "SUMMARY") {
      return;
    }

    // Detect landmarks on lower camera feed
    const lm = this.pose.detectFrame(this.profile?.family || "jumping_jacks", now);
    let jointStatus = {};
    let gestureInfo = null;

    // 1. CALIBRATION PHASE (Body Detection Gate)
    if (this.phase === "CALIBRATING") {
      const cal = this.pose.checkCalibration(lm, this.profile.framing);
      document.getElementById("trChkHead").classList.toggle("ok", cal.headOk);
      document.getElementById("trChkTorso").classList.toggle("ok", cal.torsoOk);
      document.getElementById("trChkLegs").classList.toggle("ok", cal.legsOk);
      document.getElementById("trFrameBox").classList.toggle("locked", cal.allGood);
      document.getElementById("trCalibLockLabel").textContent = cal.allGood ? "Body Detected! Hold still..." : cal.hint;

      if (cal.allGood) {
        this.calibHoldSec += dt;
      } else {
        this.calibHoldSec = Math.max(0, this.calibHoldSec - dt * 1.5);
      }
      const pct = Math.min(100, Math.round((this.calibHoldSec / 1.6) * 100));
      document.getElementById("trCalibBar").style.width = `${pct}%`;

      if (this.calibHoldSec >= 1.6) {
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

    // 3. ACTIVE SET PHASE (Live Posture Coaching + Posture-Gated Rep Counting)
    else if (this.phase === "ACTIVE") {
      this.setElapsedSec = (this.setElapsedSec || 0) + dt;
      if (lm) {
        const aspect = this.pose.getAspectRatio();
        const res = this.profile.evaluate(lm, this.ruleState, dt, now, aspect);
        jointStatus = res.jointStatus || {};
        this.setFormSamples.push(res.formScore);

        // Handle rejected bad-posture rep (DO NOT count; skip initial 0.7s grace window when starting set)
        if (res.rejectedRep && this.setElapsedSec > 0.7) {
          this._registerRejectedRep(res.rejectedRep);
        }

        // Handle clean valid rep count
        if (res.repIncrement > 0) {
          this._registerRep();
          if (this.phase !== "ACTIVE") return;
        }

        // Handle timed holds / warm-up timers
        if (this.profile.mode === "hold" || this.profile.mode === "hold_and_reps") {
          this.holdRemaining = Math.max(0, this.holdRemaining - (res.activeHoldDelta || 0));
          // Auto-inject demo fault once on timed holds too
          if (this.inputMode === "demo" && !this.demoAutoFaultDone && this.holdTotal - this.holdRemaining >= 3.5) {
            this.demoAutoFaultDone = true;
            this.pose.injectDemoFault(3800);
          }
          if (this.holdRemaining <= 0) {
            this._completeCurrentSet();
            return;
          }
        }

        // Debounced Posture Correction Engine (prevents false-positive spam)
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
      }
    }

    // 4. REST PHASE (with hands-free Raise-Hand skip)
    else if (this.phase === "REST") {
      this.restRemaining -= dt;
      const numEl = document.getElementById("trRestNum");
      if (numEl) numEl.textContent = fmtTime(this.restRemaining);

      gestureInfo = this.pose.updateRaiseHandGesture(lm, dt);
      if (gestureInfo.triggered || this.restRemaining <= 0) {
        this._startNextSetOrExercise();
        return;
      }
    }

    // 5. BOOST OFFER PHASE (with hands-free Raise-Hand accept!)
    else if (this.phase === "BOOST_OFFER") {
      this.boostCountdown -= dt;
      const btEl = document.getElementById("trBoostTimer");
      if (btEl) btEl.textContent = String(Math.max(0, Math.ceil(this.boostCountdown)));

      gestureInfo = this.pose.updateRaiseHandGesture(lm, dt);
      if (gestureInfo.triggered) {
        this._acceptBoostSet();
        return;
      }
      if (this.boostCountdown <= 0) {
        this.sessionStats.exercisesDone += 1;
        this._advanceToNextExercise();
        return;
      }
    }

    // Render live camera pose skeleton overlay
    this.pose.drawOverlay(lm, jointStatus, gestureInfo);
  }
}

// Expose singleton controller for index.html launch buttons
window.AITrainer = new AITrainerController();
