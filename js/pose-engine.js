// =========================================================
// Dual-Mode Vision Engine:
// 1. Live Front Camera + MediaPipe PoseLandmarker (33 landmarks)
// 2. Interactive Demo Simulator (same 33-landmark pipeline!)
// =========================================================

import { LM, isVisible } from "./exercise-rules.js";

const POSE_CONNECTIONS = [
  [LM.L_SH, LM.R_SH],
  [LM.L_SH, LM.L_EL], [LM.L_EL, LM.L_WR],
  [LM.R_SH, LM.R_EL], [LM.R_EL, LM.R_WR],
  [LM.L_SH, LM.L_HIP], [LM.R_SH, LM.R_HIP],
  [LM.L_HIP, LM.R_HIP],
  [LM.L_HIP, LM.L_KNEE], [LM.L_KNEE, LM.L_ANK],
  [LM.R_HIP, LM.R_KNEE], [LM.R_KNEE, LM.R_ANK]
];

const MEDIAPIPE_BUNDLE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const MEDIAPIPE_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const POSE_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Build a valid 33-landmark MediaPipe array from key body coordinates (normalized 0..1)
function make33Landmarks(pts) {
  const arr = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.1 }));
  const set = (idx, [x, y], vis = 0.98) => {
    arr[idx] = { x, y, z: 0, visibility: vis };
  };
  set(LM.NOSE, pts.head);
  set(LM.L_SH, pts.lSh); set(LM.R_SH, pts.rSh);
  set(LM.L_EL, pts.lEl); set(LM.R_EL, pts.rEl);
  set(LM.L_WR, pts.lWr); set(LM.R_WR, pts.rWr);
  set(LM.L_HIP, pts.lHip); set(LM.R_HIP, pts.rHip);
  set(LM.L_KNEE, pts.lKn); set(LM.R_KNEE, pts.rKn);
  set(LM.L_ANK, pts.lAn); set(LM.R_ANK, pts.rAn);
  return arr;
}

function synthesizeDemoLandmarks(family, tSec, forceFault, raiseHand) {
  // Wave 0..1..0 for realistic rep cadence
  const fast = ["jumping_jacks", "skipping", "mountain_climber", "claps_under_legs", "same_side_knee", "knee_down_press"].includes(family);
  const speed = fast ? 3.2 : 2.3;
  const w = (1 - Math.cos(tSec * speed)) * 0.5;
  const altLeft = Math.floor((tSec * speed) / (Math.PI * 2)) % 2 === 0;

  let pts;

  if (family === "claps_under_legs") {
    const lift = forceFault ? w * 0.35 : w;
    pts = {
      head: [0.5, 0.17],
      lSh: [0.41, 0.27], rSh: [0.59, 0.27],
      lEl: [lerp(0.32, altLeft ? 0.36 : 0.44, w), lerp(0.35, 0.46, w)],
      rEl: [lerp(0.68, altLeft ? 0.56 : 0.64, w), lerp(0.35, 0.46, w)],
      lWr: [lerp(0.28, altLeft ? 0.43 : 0.53, w), lerp(0.45, 0.57, w)],
      rWr: [lerp(0.72, altLeft ? 0.47 : 0.57, w), lerp(0.45, 0.57, w)],
      lHip: [0.45, 0.52], rHip: [0.55, 0.52],
      lKn: [0.44, altLeft ? lerp(0.71, 0.49, lift) : 0.71],
      rKn: [0.56, !altLeft ? lerp(0.71, 0.49, lift) : 0.71],
      lAn: [0.45, altLeft ? lerp(0.89, 0.68, lift) : 0.89],
      rAn: [0.55, !altLeft ? lerp(0.89, 0.68, lift) : 0.89]
    };
  } else if (family === "same_side_knee") {
    const lift = forceFault ? w * 0.35 : w;
    pts = {
      head: [altLeft ? lerp(0.5, 0.45, lift) : lerp(0.5, 0.55, lift), 0.18],
      lSh: [0.41, altLeft ? lerp(0.28, 0.33, lift) : 0.28],
      rSh: [0.59, !altLeft ? lerp(0.28, 0.33, lift) : 0.28],
      lEl: [0.30, altLeft ? lerp(0.25, 0.43, lift) : 0.25],
      rEl: [0.70, !altLeft ? lerp(0.25, 0.43, lift) : 0.25],
      lWr: [0.40, 0.19], rWr: [0.60, 0.19],
      lHip: [0.45, 0.52], rHip: [0.55, 0.52],
      lKn: [altLeft ? lerp(0.45, 0.31, lift) : 0.45, altLeft ? lerp(0.71, 0.49, lift) : 0.71],
      rKn: [!altLeft ? lerp(0.55, 0.69, lift) : 0.55, !altLeft ? lerp(0.71, 0.49, lift) : 0.71],
      lAn: [altLeft ? lerp(0.45, 0.36, lift) : 0.45, altLeft ? lerp(0.89, 0.67, lift) : 0.89],
      rAn: [!altLeft ? lerp(0.55, 0.64, lift) : 0.55, !altLeft ? lerp(0.89, 0.67, lift) : 0.89]
    };
  } else if (family === "knee_down_press") {
    const lift = forceFault ? w * 0.35 : w;
    pts = {
      head: [0.5, 0.18],
      lSh: [0.41, 0.28], rSh: [0.59, 0.28],
      lEl: [lerp(0.37, 0.35, w), lerp(0.16, 0.45, w)],
      rEl: [lerp(0.63, 0.65, w), lerp(0.16, 0.45, w)],
      lWr: [lerp(0.41, 0.44, w), lerp(0.06, 0.56, w)],
      rWr: [lerp(0.59, 0.56, w), lerp(0.06, 0.56, w)],
      lHip: [0.45, 0.52], rHip: [0.55, 0.52],
      lKn: [0.44, altLeft ? lerp(0.71, 0.49, lift) : 0.71],
      rKn: [0.56, !altLeft ? lerp(0.71, 0.49, lift) : 0.71],
      lAn: [0.45, altLeft ? lerp(0.89, 0.68, lift) : 0.89],
      rAn: [0.55, !altLeft ? lerp(0.89, 0.68, lift) : 0.89]
    };
  } else if (family === "squat_twist") {
    const cycle = (tSec * 0.75) % 2;
    const isSq = cycle < 1;
    const wSq = isSq ? (1 - Math.cos(cycle * Math.PI * 2)) * 0.5 : 0;
    const wTw = !isSq ? (1 - Math.cos((cycle - 1) * Math.PI * 2)) * 0.5 : 0;
    const depth = forceFault ? wSq * 0.48 : wSq;
    pts = {
      head: [0.5, lerp(0.17, 0.36, depth)],
      lSh: [0.41, lerp(0.27, 0.45, depth)], rSh: [0.59, lerp(0.27, 0.45, depth)],
      lEl: [0.33, lerp(0.26, 0.46, depth)], rEl: [lerp(0.67, 0.46, wTw), lerp(0.26, 0.45, Math.max(depth, wTw))],
      lWr: [0.40, lerp(0.19, 0.40, depth)], rWr: [0.60, lerp(0.19, 0.40, depth)],
      lHip: [0.44, lerp(0.51, 0.67, depth)], rHip: [0.56, lerp(0.51, 0.67, depth)],
      lKn: [lerp(0.43, 0.35, depth), isSq ? lerp(0.70, 0.69, depth) : lerp(0.70, 0.49, wTw)],
      rKn: [lerp(0.57, 0.65, depth), 0.70],
      lAn: [0.42, isSq ? 0.89 : lerp(0.89, 0.68, wTw)], rAn: [0.58, 0.89]
    };
  } else if (family === "jumping_jacks") {
    // When forceFault is active, arms stay low (shoulder height) while feet jump wide -> triggers "arms too low" correction!
    const armFactor = forceFault ? w * 0.42 : w;
    pts = {
      head: [0.5, lerp(0.18, 0.15, w)],
      lSh: [0.42, lerp(0.28, 0.25, w)], rSh: [0.58, lerp(0.28, 0.25, w)],
      lEl: [lerp(0.39, 0.30, armFactor), lerp(0.41, 0.17, armFactor)],
      rEl: [lerp(0.61, 0.70, armFactor), lerp(0.41, 0.17, armFactor)],
      lWr: [lerp(0.38, 0.44, armFactor), lerp(0.54, 0.06, armFactor)],
      rWr: [lerp(0.62, 0.56, armFactor), lerp(0.54, 0.06, armFactor)],
      lHip: [0.45, lerp(0.52, 0.49, w)], rHip: [0.55, lerp(0.52, 0.49, w)],
      lKn: [lerp(0.45, 0.36, w), lerp(0.71, 0.68, w)],
      rKn: [lerp(0.55, 0.64, w), lerp(0.71, 0.68, w)],
      lAn: [lerp(0.46, 0.31, w), lerp(0.89, 0.86, w)],
      rAn: [lerp(0.54, 0.69, w), lerp(0.89, 0.86, w)]
    };
  } else if (family === "squat") {
    const depth = forceFault ? w * 0.55 : w;
    const valgus = forceFault ? 0.055 * w : 0;
    pts = {
      head: [0.5, lerp(0.17, 0.36, depth)],
      lSh: [0.41, lerp(0.27, 0.45, depth)], rSh: [0.59, lerp(0.27, 0.45, depth)],
      lEl: [lerp(0.38, 0.36, depth), lerp(0.41, 0.54, depth)],
      rEl: [lerp(0.62, 0.64, depth), lerp(0.41, 0.54, depth)],
      lWr: [lerp(0.37, 0.44, depth), lerp(0.53, 0.48, depth)],
      rWr: [lerp(0.63, 0.56, depth), lerp(0.53, 0.48, depth)],
      lHip: [0.44, lerp(0.51, 0.67, depth)], rHip: [0.56, lerp(0.51, 0.67, depth)],
      lKn: [lerp(0.42, 0.34, depth) + valgus, lerp(0.70, 0.69, depth)],
      rKn: [lerp(0.58, 0.66, depth) - valgus, lerp(0.70, 0.69, depth)],
      lAn: [0.40, 0.89], rAn: [0.60, 0.89]
    };
  } else if (family === "pushup" || family === "plank" || family === "side_plank") {
    const isPlank = family === "plank" || family === "side_plank";
    const d = isPlank ? 0.25 : w;
    const sag = forceFault ? 0.14 : 0;
    const shY = lerp(0.49, 0.66, d);
    const ankY = 0.83;
    // Linear interpolation along shoulder (x=0.31) -> ankle (x=0.84) for true 176-deg plank line
    const hipLineY = lerp(shY, ankY, (0.54 - 0.31) / (0.84 - 0.31));
    const knLineY = lerp(shY, ankY, (0.70 - 0.31) / (0.84 - 0.31));
    pts = {
      head: [0.22, lerp(0.42, 0.60, d)],
      lSh: [0.31, shY], rSh: [0.33, shY + 0.01],
      lEl: [lerp(0.31, 0.41, d), lerp(0.66, 0.62, d)],
      rEl: [lerp(0.33, 0.43, d), lerp(0.66, 0.63, d)],
      lWr: [0.31, 0.83], rWr: [0.33, 0.83],
      lHip: [0.54, hipLineY + sag], rHip: [0.56, hipLineY + 0.01 + sag],
      lKn: [0.70, knLineY + sag * 0.45], rKn: [0.72, knLineY + 0.01 + sag * 0.45],
      lAn: [0.84, ankY], rAn: [0.85, ankY]
    };
  } else if (family === "shoulder_press" || family === "triceps") {
    const asym = forceFault ? 0.12 : 0;
    pts = {
      head: [0.5, 0.22],
      lSh: [0.41, 0.33], rSh: [0.59, 0.33],
      lEl: [lerp(0.33, 0.39, w), lerp(0.38, 0.20, w)],
      rEl: [lerp(0.67, 0.61, w), lerp(0.38, 0.20 + asym, w)],
      lWr: [lerp(0.34, 0.41, w), lerp(0.24, 0.06, w)],
      rWr: [lerp(0.66, 0.59, w), lerp(0.24, 0.06 + asym, w)],
      lHip: [0.45, 0.56], rHip: [0.55, 0.56],
      lKn: [0.45, 0.73], rKn: [0.55, 0.73],
      lAn: [0.45, 0.89], rAn: [0.55, 0.89]
    };
  } else if (family === "curl") {
    const sway = forceFault ? 0.11 * w : 0;
    pts = {
      head: [0.5 + sway, 0.20],
      lSh: [0.42 + sway, 0.31], rSh: [0.58 + sway, 0.31],
      lEl: [0.40, 0.48], rEl: [0.60, 0.48],
      lWr: [0.41, lerp(0.64, 0.34, w)], rWr: [0.59, lerp(0.64, 0.34, w)],
      lHip: [0.45, 0.54], rHip: [0.55, 0.54],
      lKn: [0.45, 0.72], rKn: [0.55, 0.72],
      lAn: [0.45, 0.89], rAn: [0.55, 0.89]
    };
  } else if (family === "lateral_raise") {
    const over = forceFault ? 1.38 : 1.0;
    const lift = w * over;
    pts = {
      head: [0.5, 0.20],
      lSh: [0.42, 0.31], rSh: [0.58, 0.31],
      lEl: [lerp(0.39, 0.26, w), lerp(0.47, 0.31 - (lift - 0.85) * 0.14, lift)],
      rEl: [lerp(0.61, 0.74, w), lerp(0.47, 0.31 - (lift - 0.85) * 0.14, lift)],
      lWr: [lerp(0.38, 0.14, w), lerp(0.62, 0.31 - (lift - 0.85) * 0.25, lift)],
      rWr: [lerp(0.62, 0.86, w), lerp(0.62, 0.31 - (lift - 0.85) * 0.25, lift)],
      lHip: [0.45, 0.54], rHip: [0.55, 0.54],
      lKn: [0.45, 0.72], rKn: [0.55, 0.72],
      lAn: [0.45, 0.89], rAn: [0.55, 0.89]
    };
  } else if (family === "rdl") {
    const kneeBend = forceFault ? 0.14 * w : 0.02 * w;
    pts = {
      head: [lerp(0.48, 0.26, w), lerp(0.18, 0.42, w)],
      lSh: [lerp(0.50, 0.35, w), lerp(0.28, 0.46, w)],
      rSh: [lerp(0.52, 0.37, w), lerp(0.28, 0.46, w)],
      lEl: [lerp(0.48, 0.35, w), lerp(0.44, 0.62, w)],
      rEl: [lerp(0.50, 0.37, w), lerp(0.44, 0.62, w)],
      lWr: [lerp(0.47, 0.36, w), lerp(0.58, 0.75, w)],
      rWr: [lerp(0.49, 0.38, w), lerp(0.58, 0.75, w)],
      lHip: [lerp(0.52, 0.60, w), lerp(0.52, 0.55 + kneeBend * 0.5, w)],
      rHip: [lerp(0.54, 0.62, w), lerp(0.52, 0.55 + kneeBend * 0.5, w)],
      lKn: [0.50 - kneeBend, 0.71], rKn: [0.52 - kneeBend, 0.71],
      lAn: [0.52, 0.89], rAn: [0.54, 0.89]
    };
  } else if (family === "lunge") {
    const lean = forceFault ? 0.12 * w : 0;
    pts = {
      head: [0.47 - lean, lerp(0.18, 0.32, w)],
      lSh: [0.48 - lean, lerp(0.28, 0.42, w)], rSh: [0.52 - lean, lerp(0.28, 0.42, w)],
      lEl: [0.45 - lean, lerp(0.42, 0.55, w)], rEl: [0.55 - lean, lerp(0.42, 0.55, w)],
      lWr: [0.44 - lean, lerp(0.54, 0.64, w)], rWr: [0.56 - lean, lerp(0.54, 0.64, w)],
      lHip: [0.49, lerp(0.52, 0.63, w)], rHip: [0.51, lerp(0.52, 0.63, w)],
      lKn: [lerp(0.48, 0.33, w), lerp(0.70, 0.67, w)],
      rKn: [lerp(0.52, 0.61, w), lerp(0.70, 0.82, w)],
      lAn: [lerp(0.48, 0.32, w), 0.89],
      rAn: [lerp(0.52, 0.74, w), 0.88]
    };
  } else {
    // Row / crunch / skipping / mobility generic clean motion
    pts = {
      head: [0.5, lerp(0.20, 0.17, w)],
      lSh: [0.42, lerp(0.30, 0.28, w)], rSh: [0.58, lerp(0.30, 0.28, w)],
      lEl: [lerp(0.39, 0.34, w), lerp(0.45, 0.36, w)],
      rEl: [lerp(0.61, 0.66, w), lerp(0.45, 0.36, w)],
      lWr: [lerp(0.38, 0.41, w), lerp(0.59, 0.26, w)],
      rWr: [lerp(0.62, 0.59, w), lerp(0.59, 0.26, w)],
      lHip: [0.45, lerp(0.53, 0.50, w)], rHip: [0.55, lerp(0.53, 0.50, w)],
      lKn: [0.45, lerp(0.71, 0.68, w)], rKn: [0.55, lerp(0.71, 0.68, w)],
      lAn: [0.45, 0.89], rAn: [0.55, 0.89]
    };
  }

  if (raiseHand) {
    pts.rEl = [0.68, 0.22];
    pts.rWr = [0.64, 0.05];
  }

  return make33Landmarks(pts);
}

export class PoseEngine {
  constructor(videoEl, canvasEl) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext("2d");
    this.mode = "camera"; // "camera" | "demo"
    this.fitMode = "cover"; // "cover" | "contain"
    this.stream = null;
    this.landmarker = null;
    this._visionMod = null;
    this._fileset = null;
    this._delegate = "GPU";
    this._consecutiveErrors = 0;
    this._rebuildingCpu = false;
    this.smoothed = null;
    this.lastTimestampMs = 0;
    this.lastInferAt = 0;
    this.demoFaultUntil = 0;
    this.demoRaiseHand = false;
    this.demoStartAt = performance.now();
    this.raiseHoldSec = 0;
  }

  setFitMode(mode) {
    this.fitMode = mode === "contain" ? "contain" : "cover";
    if (this.video) {
      this.video.classList.toggle("fit-contain", this.fitMode === "contain");
    }
  }

  async _createLandmarker(delegate) {
    this._delegate = delegate;
    this.landmarker = await this._visionMod.PoseLandmarker.createFromOptions(this._fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45
    });
  }

  async initCamera(onProgress = () => {}) {
    this.stop();
    this.mode = "camera";
    this.smoothed = null;
    this._consecutiveErrors = 0;

    onProgress("Requesting front camera access...");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera API unavailable in this browser. Try Demo Mode or open via HTTPS Safari.");
    }

    const isPortrait = typeof window !== "undefined" && window.innerHeight > window.innerWidth;
    const videoConstraints = isPortrait
      ? { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } }
      : { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } };

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: false
    });

    this.video.srcObject = this.stream;
    this.video.setAttribute("playsinline", "true");
    this.video.muted = true;
    this.video.classList.remove("hidden");
    await this.video.play();

    if (!this.landmarker) {
      onProgress("Loading on-device AI Vision model...");
      this._visionMod = await import(MEDIAPIPE_BUNDLE);
      this._fileset = await this._visionMod.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      try {
        await this._createLandmarker("GPU");
      } catch (gpuErr) {
        onProgress("Switching to compatible CPU Vision mode...");
        await this._createLandmarker("CPU");
      }
    }
    onProgress("AI Vision ready!");
  }

  initDemo() {
    this.stop();
    this.mode = "demo";
    this.smoothed = null;
    this.demoStartAt = performance.now();
    this.demoFaultUntil = 0;
    this.demoRaiseHand = false;
    this.video.classList.add("hidden");
  }

  injectDemoFault(durationMs = 3800) {
    this.demoFaultUntil = performance.now() + durationMs;
  }

  setDemoRaiseHand(flag) {
    this.demoRaiseHand = !!flag;
  }

  stop() {
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.smoothed = null;
    this.raiseHoldSec = 0;
  }

  getAspectRatio() {
    if (this.mode === "camera" && this.video && this.video.videoWidth && this.video.videoHeight) {
      return this.video.videoWidth / this.video.videoHeight;
    }
    const rect = this.canvas ? this.canvas.getBoundingClientRect() : null;
    if (rect && rect.width > 0 && rect.height > 0) {
      return rect.width / rect.height;
    }
    return 0.75;
  }

  // Smooth landmarks using EMA
  _smooth(raw) {
    if (!raw || raw.length < 29) return null;
    if (!this.smoothed) {
      this.smoothed = raw.map(p => ({ ...p }));
      return this.smoothed;
    }
    const alpha = 0.48;
    for (let i = 0; i < raw.length; i++) {
      this.smoothed[i].x = lerp(this.smoothed[i].x, raw[i].x, alpha);
      this.smoothed[i].y = lerp(this.smoothed[i].y, raw[i].y, alpha);
      this.smoothed[i].z = lerp(this.smoothed[i].z || 0, raw[i].z || 0, alpha);
      this.smoothed[i].visibility = raw[i].visibility ?? 1;
    }
    return this.smoothed;
  }

  detectFrame(family, now = performance.now()) {
    if (this.mode === "demo") {
      const tSec = (now - this.demoStartAt) / 1000;
      const forceFault = now < this.demoFaultUntil;
      return synthesizeDemoLandmarks(family, tSec, forceFault, this.demoRaiseHand);
    }

    if (!this.landmarker || this._rebuildingCpu || !this.video || this.video.readyState < 2 || !this.video.videoWidth) {
      return this.smoothed;
    }
    // Cap inference around ~22 FPS to keep iPhone cool and responsive
    if (now - this.lastInferAt < 44) return this.smoothed;

    this.lastInferAt = now;
    const tsMs = Math.max(this.lastTimestampMs + 1, Math.round(now));
    this.lastTimestampMs = tsMs;

    try {
      const res = this.landmarker.detectForVideo(this.video, tsMs);
      this._consecutiveErrors = 0;
      if (res && res.landmarks && res.landmarks[0]) {
        return this._smooth(res.landmarks[0]);
      }
      return null;
    } catch (e) {
      this._consecutiveErrors += 1;
      // Self-heal if iOS Safari WebGL GPU delegate throws at runtime
      if (this._consecutiveErrors >= 3 && this._delegate === "GPU" && !this._rebuildingCpu) {
        this._rebuildingCpu = true;
        this._createLandmarker("CPU")
          .catch(() => {})
          .finally(() => {
            this._rebuildingCpu = false;
            this._consecutiveErrors = 0;
          });
      }
      return this.smoothed;
    }
  }

  checkCalibration(lm, framing) {
    if (!lm) {
      return { headOk: false, torsoOk: false, legsOk: false, allGood: false, hint: "Step in front of the front camera so I can detect your body." };
    }
    const headOk = isVisible(lm, [LM.NOSE], 0.4);
    const torsoOk = isVisible(lm, [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP], 0.4);
    const kneesOk = isVisible(lm, [LM.L_KNEE, LM.R_KNEE], 0.3);
    const anklesOk = isVisible(lm, [LM.L_ANK, LM.R_ANK], 0.28);
    const legsOk = kneesOk || anklesOk;

    const needLegs = framing !== "upper_front";
    const allGood = headOk && torsoOk && (!needLegs || legsOk);

    let hint = "Hold steady — body locked in!";
    if (!headOk) hint = "Center your head inside the camera view.";
    else if (!torsoOk) hint = "Step back slightly so your shoulders and hips are visible.";
    else if (needLegs && !legsOk) hint = "Step back a bit further so I can see your legs.";

    return { headOk, torsoOk, legsOk: needLegs ? legsOk : true, allGood, hint };
  }

  // Hands-free confirm gesture: hold either wrist above nose for 1.2s
  updateRaiseHandGesture(lm, dt) {
    if (!lm || !isVisible(lm, [LM.NOSE, LM.L_WR, LM.R_WR], 0.4)) {
      this.raiseHoldSec = Math.max(0, this.raiseHoldSec - dt * 2);
      return { progress: 0, triggered: false, handPt: null };
    }
    const noseY = lm[LM.NOSE].y;
    const lUp = lm[LM.L_WR].y < noseY - 0.06;
    const rUp = lm[LM.R_WR].y < noseY - 0.06;
    if (lUp || rUp) {
      this.raiseHoldSec += dt;
      const progress = Math.min(1, this.raiseHoldSec / 1.15);
      const handPt = rUp ? lm[LM.R_WR] : lm[LM.L_WR];
      if (progress >= 1) {
        this.raiseHoldSec = 0;
        return { progress: 1, triggered: true, handPt };
      }
      return { progress, triggered: false, handPt };
    }
    this.raiseHoldSec = Math.max(0, this.raiseHoldSec - dt * 2.5);
    return { progress: Math.min(1, this.raiseHoldSec / 1.15), triggered: false, handPt: null };
  }

  // Map normalized landmark [0..1] to canvas pixel accounting for mirror + object-fit (cover or contain)
  _project(pt, W, H) {
    if (this.mode === "demo") {
      return [pt.x * W, pt.y * H];
    }
    const vw = this.video.videoWidth || W;
    const vh = this.video.videoHeight || H;
    const scale = this.fitMode === "contain"
      ? Math.min(W / vw, H / vh)
      : Math.max(W / vw, H / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offsetX = (W - drawW) * 0.5;
    const offsetY = (H - drawH) * 0.5;
    // Mirror horizontally to match scaleX(-1) on <video>
    const mx = 1 - pt.x;
    return [offsetX + mx * drawW, offsetY + pt.y * drawH];
  }

  drawOverlay(lm, jointStatus = {}, gestureInfo = null) {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(200, Math.round(rect.width * dpr));
    const H = Math.max(160, Math.round(rect.height * dpr));
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);

    // Draw clean simulated room backdrop when in Demo Mode
    if (this.mode === "demo") {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#0b1222");
      bg.addColorStop(0.78, "#0f172a");
      bg.addColorStop(1, "#070b14");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Floor horizon line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.89);
      ctx.lineTo(W, H * 0.89);
      ctx.stroke();

      // Subtle "LIVE SIMULATED CAMERA" watermark
      ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
      ctx.font = `600 ${10 * dpr}px -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("DEMO CAMERA FEED · SIMULATED 33-POINT POSE", W * 0.5, H * 0.96);
    }

    if (!lm) return;

    // In demo mode, draw soft silhouette body behind the skeleton
    if (this.mode === "demo") {
      const lSh = this._project(lm[LM.L_SH], W, H);
      const rSh = this._project(lm[LM.R_SH], W, H);
      const lHip = this._project(lm[LM.L_HIP], W, H);
      const rHip = this._project(lm[LM.R_HIP], W, H);
      ctx.save();
      ctx.fillStyle = "rgba(30, 41, 59, 0.65)";
      ctx.beginPath();
      ctx.moveTo(lSh[0], lSh[1]);
      ctx.lineTo(rSh[0], rSh[1]);
      ctx.lineTo(rHip[0], rHip[1]);
      ctx.lineTo(lHip[0], lHip[1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Draw skeleton bones
    POSE_CONNECTIONS.forEach(([aIdx, bIdx]) => {
      const a = lm[aIdx], b = lm[bIdx];
      if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) return;
      const pA = this._project(a, W, H);
      const pB = this._project(b, W, H);

      const stA = jointStatus[aIdx], stB = jointStatus[bIdx];
      const isBad = stA === "bad" || stB === "bad";
      const isWarn = stA === "warn" || stB === "warn";

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineWidth = (isBad || isWarn ? 5 : 3.5) * dpr;
      ctx.strokeStyle = isBad ? "#ef4444" : isWarn ? "#f59e0b" : "#22c55e";
      ctx.shadowColor = isBad ? "rgba(239,68,68,0.65)" : isWarn ? "rgba(245,158,11,0.55)" : "rgba(34,197,94,0.4)";
      ctx.shadowBlur = 8 * dpr;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.stroke();
      ctx.restore();
    });

    // Draw key joints
    [LM.NOSE, LM.L_SH, LM.R_SH, LM.L_EL, LM.R_EL, LM.L_WR, LM.R_WR, LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANK, LM.R_ANK].forEach(idx => {
      const pt = lm[idx];
      if (!pt || (pt.visibility ?? 1) < 0.35) return;
      const [x, y] = this._project(pt, W, H);
      const st = jointStatus[idx];
      const radius = idx === LM.NOSE ? 9 * dpr : (st ? 6.5 * dpr : 4.5 * dpr);

      ctx.save();
      ctx.fillStyle = st === "bad" ? "#ef4444" : st === "warn" ? "#f59e0b" : "#ffffff";
      ctx.strokeStyle = st === "bad" ? "#fecaca" : st === "warn" ? "#fde68a" : "#22c55e";
      ctx.lineWidth = 2.5 * dpr;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // Draw hands-free raised-hand confirmation ring
    if (gestureInfo && gestureInfo.handPt && gestureInfo.progress > 0.05) {
      const [hx, hy] = this._project(gestureInfo.handPt, W, H);
      ctx.save();
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 5 * dpr;
      ctx.beginPath();
      ctx.arc(hx, hy, 22 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * gestureInfo.progress);
      ctx.stroke();
      ctx.restore();
    }
  }
}
