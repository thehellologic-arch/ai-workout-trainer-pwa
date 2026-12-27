// =========================================================
// Procedural Articulated Trainer Avatar + Posture Structure Overlay
// Renders smooth 60fps exercise demos + live posture correction guides
// =========================================================

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpPose(pA, pB, t) {
  const out = {};
  for (const k of Object.keys(pA)) {
    out[k] = [lerp(pA[k][0], pB[k][0], t), lerp(pA[k][1], pB[k][1], t)];
  }
  return out;
}

// Normalized coordinates inside avatar stage: x in [-1, 1], y in [-1, 1] (y=+1 is floor)
const POSES = {
  // Standing front-facing neutral
  stand_neutral: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.21, -0.50], rSh: [0.21, -0.50],
    lEl: [-0.26, -0.18], rEl: [0.26, -0.18],
    lWr: [-0.27, 0.14], rWr: [0.27, 0.14],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.15, 0.48],
    lAn: [-0.15, 0.88], rAn: [0.15, 0.88]
  },
  // Jumping jack open
  jj_open: {
    head: [0, -0.80], neck: [0, -0.62],
    lSh: [-0.21, -0.56], rSh: [0.21, -0.56],
    lEl: [-0.36, -0.80], rEl: [0.36, -0.80],
    lWr: [-0.10, -0.98], rWr: [0.10, -0.98],
    lHip: [-0.14, -0.02], rHip: [0.14, -0.02],
    lKn: [-0.30, 0.40], rKn: [0.30, 0.40],
    lAn: [-0.46, 0.82], rAn: [0.46, 0.82]
  },
  // Squat bottom
  squat_down: {
    head: [0, -0.34], neck: [0, -0.18],
    lSh: [-0.22, -0.14], rSh: [0.22, -0.14],
    lEl: [-0.30, 0.08], rEl: [0.30, 0.08],
    lWr: [-0.16, -0.02], rWr: [0.16, -0.02],
    lHip: [-0.18, 0.34], rHip: [0.18, 0.34],
    lKn: [-0.36, 0.44], rKn: [0.36, 0.44],
    lAn: [-0.26, 0.88], rAn: [0.26, 0.88]
  },
  // Shoulder press rack & overhead
  sp_rack: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.22, -0.50], rSh: [0.22, -0.50],
    lEl: [-0.40, -0.44], rEl: [0.40, -0.44],
    lWr: [-0.38, -0.72], rWr: [0.38, -0.72],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.16, 0.48], rKn: [0.16, 0.48],
    lAn: [-0.16, 0.88], rAn: [0.16, 0.88]
  },
  sp_top: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.22, -0.50], rSh: [0.22, -0.50],
    lEl: [-0.28, -0.78], rEl: [0.28, -0.78],
    lWr: [-0.22, -1.04], rWr: [0.22, -1.04],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.16, 0.48], rKn: [0.16, 0.48],
    lAn: [-0.16, 0.88], rAn: [0.16, 0.88]
  },
  // Bicep curl top
  curl_top: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.21, -0.50], rSh: [0.21, -0.50],
    lEl: [-0.25, -0.14], rEl: [0.25, -0.14],
    lWr: [-0.22, -0.44], rWr: [0.22, -0.44],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.15, 0.48],
    lAn: [-0.15, 0.88], rAn: [0.15, 0.88]
  },
  // Lateral raise top
  lat_top: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.21, -0.50], rSh: [0.21, -0.50],
    lEl: [-0.54, -0.48], rEl: [0.54, -0.48],
    lWr: [-0.84, -0.50], rWr: [0.84, -0.50],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.15, 0.48],
    lAn: [-0.15, 0.88], rAn: [0.15, 0.88]
  },
  // Triceps overhead
  tri_down: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.20, -0.50], rSh: [0.20, -0.50],
    lEl: [-0.16, -0.86], rEl: [0.16, -0.86],
    lWr: [-0.08, -0.60], rWr: [0.08, -0.60],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.15, 0.48],
    lAn: [-0.15, 0.88], rAn: [0.15, 0.88]
  },
  // Side-profile Push-Up UP & DOWN
  pushup_up: {
    head: [-0.66, 0.08], neck: [-0.52, 0.18],
    lSh: [-0.46, 0.24], rSh: [-0.42, 0.26],
    lEl: [-0.48, 0.56], rEl: [-0.44, 0.56],
    lWr: [-0.46, 0.86], rWr: [-0.42, 0.86],
    lHip: [0.08, 0.44], rHip: [0.10, 0.46],
    lKn: [0.46, 0.62], rKn: [0.48, 0.64],
    lAn: [0.80, 0.84], rAn: [0.82, 0.84]
  },
  pushup_down: {
    head: [-0.70, 0.44], neck: [-0.54, 0.52],
    lSh: [-0.46, 0.58], rSh: [-0.42, 0.60],
    lEl: [-0.28, 0.52], rEl: [-0.24, 0.54],
    lWr: [-0.46, 0.86], rWr: [-0.42, 0.86],
    lHip: [0.10, 0.66], rHip: [0.12, 0.68],
    lKn: [0.48, 0.76], rKn: [0.50, 0.78],
    lAn: [0.80, 0.86], rAn: [0.82, 0.86]
  },
  // Side-profile Plank
  plank_hold: {
    head: [-0.66, 0.34], neck: [-0.52, 0.42],
    lSh: [-0.46, 0.46], rSh: [-0.42, 0.48],
    lEl: [-0.46, 0.84], rEl: [-0.42, 0.84],
    lWr: [-0.70, 0.84], rWr: [-0.66, 0.84],
    lHip: [0.08, 0.56], rHip: [0.10, 0.58],
    lKn: [0.46, 0.70], rKn: [0.48, 0.72],
    lAn: [0.80, 0.84], rAn: [0.82, 0.84]
  },
  // Side-profile RDL Stand & Hinge
  rdl_stand: {
    head: [-0.04, -0.74], neck: [-0.02, -0.56],
    lSh: [0.0, -0.48], rSh: [0.04, -0.48],
    lEl: [-0.04, -0.14], rEl: [0.0, -0.14],
    lWr: [-0.08, 0.16], rWr: [-0.04, 0.16],
    lHip: [0.04, 0.04], rHip: [0.08, 0.04],
    lKn: [0.0, 0.48], rKn: [0.04, 0.48],
    lAn: [0.04, 0.88], rAn: [0.08, 0.88]
  },
  rdl_hinge: {
    head: [-0.58, -0.22], neck: [-0.42, -0.14],
    lSh: [-0.34, -0.10], rSh: [-0.30, -0.10],
    lEl: [-0.34, 0.24], rEl: [-0.30, 0.24],
    lWr: [-0.32, 0.56], rWr: [-0.28, 0.56],
    lHip: [0.22, 0.06], rHip: [0.26, 0.06],
    lKn: [0.08, 0.48], rKn: [0.12, 0.48],
    lAn: [0.06, 0.88], rAn: [0.10, 0.88]
  },
  // Lunge down (side profile)
  lunge_down: {
    head: [-0.08, -0.46], neck: [-0.06, -0.30],
    lSh: [-0.06, -0.24], rSh: [-0.02, -0.24],
    lEl: [-0.10, 0.04], rEl: [0.04, 0.04],
    lWr: [-0.14, 0.22], rWr: [0.08, 0.22],
    lHip: [-0.04, 0.24], rHip: [0.0, 0.24],
    lKn: [-0.42, 0.34], rKn: [0.24, 0.72],
    lAn: [-0.44, 0.88], rAn: [0.54, 0.86]
  },
  // Bent-over Row
  row_ext: {
    head: [-0.52, -0.34], neck: [-0.38, -0.24],
    lSh: [-0.30, -0.18], rSh: [-0.26, -0.18],
    lEl: [-0.30, 0.16], rEl: [-0.26, 0.16],
    lWr: [-0.30, 0.46], rWr: [-0.26, 0.46],
    lHip: [0.20, 0.04], rHip: [0.24, 0.04],
    lKn: [0.08, 0.48], rKn: [0.12, 0.48],
    lAn: [0.12, 0.88], rAn: [0.16, 0.88]
  },
  row_pull: {
    head: [-0.52, -0.34], neck: [-0.38, -0.24],
    lSh: [-0.30, -0.18], rSh: [-0.26, -0.18],
    lEl: [-0.02, -0.16], rEl: [0.02, -0.16],
    lWr: [-0.06, 0.08], rWr: [-0.02, 0.08],
    lHip: [0.20, 0.04], rHip: [0.24, 0.04],
    lKn: [0.08, 0.48], rKn: [0.12, 0.48],
    lAn: [0.12, 0.88], rAn: [0.16, 0.88]
  },
  // Supine Crunch / Leg raise
  crunch_ext: {
    head: [-0.68, 0.70], neck: [-0.54, 0.76],
    lSh: [-0.44, 0.78], rSh: [-0.40, 0.80],
    lEl: [-0.18, 0.82], rEl: [-0.14, 0.84],
    lWr: [0.08, 0.84], rWr: [0.12, 0.84],
    lHip: [0.06, 0.80], rHip: [0.10, 0.82],
    lKn: [0.46, 0.76], rKn: [0.48, 0.78],
    lAn: [0.80, 0.70], rAn: [0.82, 0.72]
  },
  crunch_in: {
    head: [-0.62, 0.56], neck: [-0.50, 0.68],
    lSh: [-0.42, 0.74], rSh: [-0.38, 0.76],
    lEl: [-0.18, 0.82], rEl: [-0.14, 0.84],
    lWr: [0.08, 0.84], rWr: [0.12, 0.84],
    lHip: [0.04, 0.72], rHip: [0.08, 0.74],
    lKn: [-0.10, 0.30], rKn: [-0.06, 0.32],
    lAn: [0.22, 0.36], rAn: [0.26, 0.38]
  },
  // Mountain climber
  mc_a: {
    head: [-0.66, 0.14], neck: [-0.52, 0.22],
    lSh: [-0.46, 0.28], rSh: [-0.42, 0.30],
    lEl: [-0.46, 0.58], rEl: [-0.42, 0.58],
    lWr: [-0.46, 0.86], rWr: [-0.42, 0.86],
    lHip: [0.08, 0.44], rHip: [0.10, 0.46],
    lKn: [-0.18, 0.56], rKn: [0.48, 0.66],
    lAn: [0.08, 0.78], rAn: [0.80, 0.84]
  },
  mc_b: {
    head: [-0.66, 0.14], neck: [-0.52, 0.22],
    lSh: [-0.46, 0.28], rSh: [-0.42, 0.30],
    lEl: [-0.46, 0.58], rEl: [-0.42, 0.58],
    lWr: [-0.46, 0.86], rWr: [-0.42, 0.86],
    lHip: [0.08, 0.44], rHip: [0.10, 0.46],
    lKn: [0.48, 0.66], rKn: [-0.18, 0.56],
    lAn: [0.80, 0.84], rAn: [0.08, 0.78]
  },
  // Skipping hop
  skip_up: {
    head: [0, -0.84], neck: [0, -0.66],
    lSh: [-0.20, -0.60], rSh: [0.20, -0.60],
    lEl: [-0.28, -0.28], rEl: [0.28, -0.28],
    lWr: [-0.40, -0.20], rWr: [0.40, -0.20],
    lHip: [-0.13, -0.06], rHip: [0.13, -0.06],
    lKn: [-0.14, 0.34], rKn: [0.14, 0.34],
    lAn: [-0.14, 0.72], rAn: [0.14, 0.72]
  },
  // Pull-up hang & top
  pull_hang: {
    head: [0, -0.44], neck: [0, -0.28],
    lSh: [-0.22, -0.24], rSh: [0.22, -0.24],
    lEl: [-0.26, -0.58], rEl: [0.26, -0.58],
    lWr: [-0.30, -0.92], rWr: [0.30, -0.92],
    lHip: [-0.13, 0.24], rHip: [0.13, 0.24],
    lKn: [-0.14, 0.58], rKn: [0.14, 0.58],
    lAn: [-0.10, 0.88], rAn: [0.10, 0.88]
  },
  pull_top: {
    head: [0, -0.92], neck: [0, -0.76],
    lSh: [-0.22, -0.72], rSh: [0.22, -0.72],
    lEl: [-0.42, -0.52], rEl: [0.42, -0.52],
    lWr: [-0.30, -0.92], rWr: [0.30, -0.92],
    lHip: [-0.13, -0.24], rHip: [0.13, -0.24],
    lKn: [-0.14, 0.14], rKn: [0.14, 0.14],
    lAn: [-0.10, 0.46], rAn: [0.10, 0.46]
  },
  // Yogi squat deep hold
  yogi_hold: {
    head: [0, -0.14], neck: [0, 0.02],
    lSh: [-0.20, 0.06], rSh: [0.20, 0.06],
    lEl: [-0.28, 0.34], rEl: [0.28, 0.34],
    lWr: [-0.04, 0.22], rWr: [0.04, 0.22],
    lHip: [-0.16, 0.58], rHip: [0.16, 0.58],
    lKn: [-0.40, 0.42], rKn: [0.40, 0.42],
    lAn: [-0.26, 0.88], rAn: [0.26, 0.88]
  },
  // Pump stretch (downward dog to cobra)
  pump_dog: {
    head: [-0.30, 0.26], neck: [-0.22, 0.18],
    lSh: [-0.18, 0.22], rSh: [-0.14, 0.24],
    lEl: [-0.36, 0.54], rEl: [-0.32, 0.54],
    lWr: [-0.54, 0.86], rWr: [-0.50, 0.86],
    lHip: [0.12, -0.16], rHip: [0.16, -0.14],
    lKn: [0.36, 0.36], rKn: [0.40, 0.38],
    lAn: [0.58, 0.86], rAn: [0.62, 0.86]
  },
  // Crab pulse
  crab_up: {
    head: [-0.52, 0.08], neck: [-0.38, 0.18],
    lSh: [-0.32, 0.24], rSh: [-0.28, 0.26],
    lEl: [-0.42, 0.54], rEl: [-0.38, 0.54],
    lWr: [-0.48, 0.86], rWr: [-0.44, 0.86],
    lHip: [0.08, 0.26], rHip: [0.12, 0.28],
    lKn: [0.42, 0.34], rKn: [0.46, 0.36],
    lAn: [0.48, 0.86], rAn: [0.52, 0.86]
  },
  // Move 1: Claps Under the Legs (alternating left/right high knee + clap beneath thigh)
  clap_open: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.21, -0.50], rSh: [0.21, -0.50],
    lEl: [-0.42, -0.34], rEl: [0.42, -0.34],
    lWr: [-0.54, -0.14], rWr: [0.54, -0.14],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.15, 0.48],
    lAn: [-0.15, 0.88], rAn: [0.15, 0.88]
  },
  clap_left: {
    head: [0, -0.72], neck: [0, -0.54],
    lSh: [-0.21, -0.48], rSh: [0.21, -0.48],
    lEl: [-0.32, -0.10], rEl: [0.26, -0.10],
    lWr: [-0.14, 0.20], rWr: [-0.08, 0.20],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.18, -0.04], rKn: [0.15, 0.48],
    lAn: [-0.20, 0.38], rAn: [0.15, 0.88]
  },
  clap_right: {
    head: [0, -0.72], neck: [0, -0.54],
    lSh: [-0.21, -0.48], rSh: [0.21, -0.48],
    lEl: [-0.26, -0.10], rEl: [0.32, -0.10],
    lWr: [0.08, 0.20], rWr: [0.14, 0.20],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.18, -0.04],
    lAn: [-0.15, 0.88], rAn: [0.20, 0.38]
  },
  // Move 2: Same-Side Knee Raises (hands by ears, alternating oblique crunch)
  ssk_neutral: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.21, -0.50], rSh: [0.21, -0.50],
    lEl: [-0.46, -0.56], rEl: [0.46, -0.56],
    lWr: [-0.22, -0.72], rWr: [0.22, -0.72],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.16, 0.48], rKn: [0.16, 0.48],
    lAn: [-0.16, 0.88], rAn: [0.16, 0.88]
  },
  ssk_left: {
    head: [-0.12, -0.68], neck: [-0.08, -0.52],
    lSh: [-0.28, -0.38], rSh: [0.16, -0.54],
    lEl: [-0.44, -0.16], rEl: [0.42, -0.62],
    lWr: [-0.26, -0.54], rWr: [0.14, -0.74],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.44, -0.06], rKn: [0.16, 0.48],
    lAn: [-0.32, 0.36], rAn: [0.16, 0.88]
  },
  ssk_right: {
    head: [0.12, -0.68], neck: [0.08, -0.52],
    lSh: [-0.16, -0.54], rSh: [0.28, -0.38],
    lEl: [-0.42, -0.62], rEl: [0.44, -0.16],
    lWr: [-0.14, -0.74], rWr: [0.26, -0.54],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.16, 0.48], rKn: [0.44, -0.06],
    lAn: [-0.16, 0.88], rAn: [0.32, 0.36]
  },
  // Move 3: Knee Lifts with Downward Press (arms overhead -> press down to raised knee)
  kdp_up: {
    head: [0, -0.74], neck: [0, -0.56],
    lSh: [-0.21, -0.50], rSh: [0.21, -0.50],
    lEl: [-0.26, -0.78], rEl: [0.26, -0.78],
    lWr: [-0.18, -1.02], rWr: [0.18, -1.02],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.15, 0.48],
    lAn: [-0.15, 0.88], rAn: [0.15, 0.88]
  },
  kdp_left: {
    head: [0, -0.68], neck: [0, -0.52],
    lSh: [-0.22, -0.46], rSh: [0.22, -0.46],
    lEl: [-0.30, -0.14], rEl: [0.30, -0.14],
    lWr: [-0.14, 0.14], rWr: [0.10, 0.14],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.18, -0.04], rKn: [0.15, 0.48],
    lAn: [-0.20, 0.40], rAn: [0.15, 0.88]
  },
  kdp_right: {
    head: [0, -0.68], neck: [0, -0.52],
    lSh: [-0.22, -0.46], rSh: [0.22, -0.46],
    lEl: [-0.30, -0.14], rEl: [0.30, -0.14],
    lWr: [-0.10, 0.14], rWr: [0.14, 0.14],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.15, 0.48], rKn: [0.18, -0.04],
    lAn: [-0.15, 0.88], rAn: [0.20, 0.40]
  },
  // Move 4: Squat with Torso Twist (cross-body elbow-to-opposite-knee twist)
  twist_left: {
    head: [-0.06, -0.72], neck: [-0.04, -0.54],
    lSh: [-0.22, -0.50], rSh: [0.12, -0.44],
    lEl: [-0.42, -0.54], rEl: [-0.08, -0.14],
    lWr: [-0.20, -0.68], rWr: [-0.02, -0.46],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.14, -0.04], rKn: [0.16, 0.48],
    lAn: [-0.18, 0.40], rAn: [0.16, 0.88]
  },
  twist_right: {
    head: [0.06, -0.72], neck: [0.04, -0.54],
    lSh: [-0.12, -0.44], rSh: [0.22, -0.50],
    lEl: [0.08, -0.14], rEl: [0.42, -0.54],
    lWr: [0.02, -0.46], rWr: [0.20, -0.68],
    lHip: [-0.14, 0.04], rHip: [0.14, 0.04],
    lKn: [-0.16, 0.48], rKn: [0.14, -0.04],
    lAn: [-0.16, 0.88], rAn: [0.18, 0.40]
  }
};

function getAnimatedPose(avatarKey, timeSec) {
  // Smooth ease-in-out cycle 0..1..0
  const fastKeys = ["jumping_jacks", "skipping", "mountain_climber", "claps_under_legs", "same_side_knee", "knee_down_press"];
  const speed = fastKeys.includes(avatarKey) ? 2.8 : 1.7;
  const wave = (1 - Math.cos(timeSec * speed)) * 0.5;
  const altLeft = Math.floor((timeSec * speed) / (Math.PI * 2)) % 2 === 0;

  switch (avatarKey) {
    case "claps_under_legs":
      return lerpPose(POSES.clap_open, altLeft ? POSES.clap_left : POSES.clap_right, wave);
    case "same_side_knee":
      return lerpPose(POSES.ssk_neutral, altLeft ? POSES.ssk_left : POSES.ssk_right, wave);
    case "knee_down_press":
      return lerpPose(POSES.kdp_up, altLeft ? POSES.kdp_left : POSES.kdp_right, wave);
    case "squat_twist": {
      // 3-phase smooth cycle: squat down -> stand -> twist across -> stand
      const cycle = (timeSec * 0.52) % 2;
      const side = Math.floor((timeSec * 0.52) / 2) % 2 === 0 ? POSES.twist_left : POSES.twist_right;
      if (cycle < 1) {
        const wSq = (1 - Math.cos(cycle * Math.PI * 2)) * 0.5;
        return lerpPose(POSES.ssk_neutral, POSES.squat_down, wSq);
      }
      const wTw = (1 - Math.cos((cycle - 1) * Math.PI * 2)) * 0.5;
      return lerpPose(POSES.ssk_neutral, side, wTw);
    }
    case "jumping_jacks":
      return lerpPose(POSES.stand_neutral, POSES.jj_open, wave);
    case "squat":
      return lerpPose(POSES.stand_neutral, POSES.squat_down, wave);
    case "pushup":
      return lerpPose(POSES.pushup_up, POSES.pushup_down, wave);
    case "plank":
    case "side_plank": {
      // Subtle breathing micro-motion
      const breath = Math.sin(timeSec * 2) * 0.012;
      const p = lerpPose(POSES.plank_hold, POSES.plank_hold, 0);
      p.lHip = [p.lHip[0], p.lHip[1] + breath];
      p.rHip = [p.rHip[0], p.rHip[1] + breath];
      return p;
    }
    case "shoulder_press":
      return lerpPose(POSES.sp_rack, POSES.sp_top, wave);
    case "curl":
      return lerpPose(POSES.stand_neutral, POSES.curl_top, wave);
    case "lateral_raise":
      return lerpPose(POSES.stand_neutral, POSES.lat_top, wave);
    case "triceps":
      return lerpPose(POSES.tri_down, POSES.sp_top, wave);
    case "rdl":
      return lerpPose(POSES.rdl_stand, POSES.rdl_hinge, wave);
    case "lunge":
      return lerpPose(POSES.rdl_stand, POSES.lunge_down, wave);
    case "row":
      return lerpPose(POSES.row_ext, POSES.row_pull, wave);
    case "crunch":
    case "stretch_wipers":
      return lerpPose(POSES.crunch_ext, POSES.crunch_in, wave);
    case "mountain_climber":
      return lerpPose(POSES.mc_a, POSES.mc_b, wave);
    case "skipping":
    case "calf_raise":
      return lerpPose(POSES.stand_neutral, POSES.skip_up, wave);
    case "pullup":
      return lerpPose(POSES.pull_hang, POSES.pull_top, wave);
    case "stretch_pump":
      return lerpPose(POSES.pushup_up, POSES.pump_dog, wave);
    case "stretch_crab":
      return lerpPose(POSES.plank_hold, POSES.crab_up, wave);
    case "stretch_wgs":
      return lerpPose(POSES.lunge_down, POSES.pushup_up, wave * 0.7);
    case "stretch_yogi":
    default:
      return lerpPose(POSES.yogi_hold, POSES.squat_down, wave * 0.25);
  }
}

export class AvatarRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.avatarKey = "jumping_jacks";
    this.activeFault = null;
    this.targetCues = [];
    this.startTime = performance.now();
  }

  setExercise(avatarKey, targetCues = []) {
    this.avatarKey = avatarKey || "jumping_jacks";
    this.targetCues = targetCues;
    this.activeFault = null;
  }

  setFault(fault) {
    this.activeFault = fault;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(200, Math.round(rect.width * dpr));
    const h = Math.max(160, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  render(now = performance.now()) {
    this.resize();
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const t = (now - this.startTime) / 1000;

    ctx.clearRect(0, 0, W, H);

    // Subtle studio floor ellipse for grounding
    const isFloorEx = ["pushup", "plank", "side_plank", "crunch", "mountain_climber", "stretch_pump", "stretch_crab", "stretch_wipers"].includes(this.avatarKey);
    const cx = W * 0.5;
    const cy = isFloorEx ? H * 0.42 : H * 0.46;
    const scale = Math.min(W * 0.30, H * 0.34);

    const floorY = cy + scale * 0.92;
    ctx.save();
    const floorGrad = ctx.createRadialGradient(cx, floorY, scale * 0.05, cx, floorY, scale * 1.15);
    floorGrad.addColorStop(0, "rgba(56, 189, 248, 0.16)");
    floorGrad.addColorStop(0.65, "rgba(37, 99, 235, 0.05)");
    floorGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(cx, floorY, scale * 1.15, scale * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle mat line for floor exercises
    if (isFloorEx) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
      ctx.lineWidth = 3 * dpr;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - scale * 1.05, floorY);
      ctx.lineTo(cx + scale * 1.05, floorY);
      ctx.stroke();
    }

    // Pull-up bar graphic
    if (this.avatarKey === "pullup") {
      const barY = cy - scale * 0.92;
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 5 * dpr;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - scale * 0.8, barY);
      ctx.lineTo(cx + scale * 0.8, barY);
      ctx.stroke();
    }
    ctx.restore();

    // Compute projected coordinates
    const raw = getAnimatedPose(this.avatarKey, t);
    const pt = (k) => [cx + raw[k][0] * scale, cy + raw[k][1] * scale];

    // Draw dynamic CORRECT POSTURE STRUCTURE overlays behind/over avatar when fault active
    if (this.activeFault) {
      this._drawPostureGuide(ctx, pt, cx, cy, scale, dpr, t, this.activeFault.guideType);
    }

    // Draw Torso Capsule (Athletic silhouette)
    const lSh = pt("lSh"), rSh = pt("rSh"), lHip = pt("lHip"), rHip = pt("rHip");
    ctx.save();
    ctx.fillStyle = this.activeFault ? "rgba(59, 130, 246, 0.25)" : "rgba(56, 189, 248, 0.22)";
    ctx.strokeStyle = this.activeFault ? "#60a5fa" : "#38bdf8";
    ctx.lineWidth = 2.5 * dpr;
    ctx.beginPath();
    ctx.moveTo(lSh[0], lSh[1]);
    ctx.lineTo(rSh[0], rSh[1]);
    ctx.lineTo(rHip[0], rHip[1]);
    ctx.lineTo(lHip[0], lHip[1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Determine highlighted limb groups if a fault is active
    const gt = this.activeFault?.guideType || "";
    const armHighlight = ["arms_overhead", "elbows_tucked", "arms_parallel"].includes(gt);
    const legHighlight = ["feet_wide", "knees_out", "squat_depth"].includes(gt);
    const spineHighlight = ["straight_spine", "chest_up", "hip_hinge"].includes(gt);

    const drawLimb = (aKey, bKey, width, highlight) => {
      const a = pt(aKey), b = pt(bKey);
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineWidth = width * dpr;
      ctx.strokeStyle = highlight ? "#4ade80" : "#e2e8f0";
      if (highlight) {
        ctx.shadowColor = "rgba(74, 222, 128, 0.6)";
        ctx.shadowBlur = 12 * dpr;
      }
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.restore();
    };

    // Legs
    drawLimb("lHip", "lKn", 10, legHighlight);
    drawLimb("lKn", "lAn", 8.5, legHighlight);
    drawLimb("rHip", "rKn", 10, legHighlight);
    drawLimb("rKn", "rAn", 8.5, legHighlight);

    // Spine center line
    const shMid = [(lSh[0] + rSh[0]) * 0.5, (lSh[1] + rSh[1]) * 0.5];
    const hipMid = [(lHip[0] + rHip[0]) * 0.5, (lHip[1] + rHip[1]) * 0.5];
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = (spineHighlight ? 6 : 4) * dpr;
    ctx.strokeStyle = spineHighlight ? "#4ade80" : "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(shMid[0], shMid[1]);
    ctx.lineTo(hipMid[0], hipMid[1]);
    ctx.stroke();
    ctx.restore();

    // Arms
    drawLimb("lSh", "lEl", 8.5, armHighlight);
    drawLimb("lEl", "lWr", 7, armHighlight);
    drawLimb("rSh", "rEl", 8.5, armHighlight);
    drawLimb("rEl", "rWr", 7, armHighlight);

    // Head
    const head = pt("head");
    ctx.save();
    ctx.fillStyle = "#f8fafc";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5 * dpr;
    ctx.beginPath();
    ctx.arc(head[0], head[1], scale * 0.145, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Joint nodes
    ["lSh", "rSh", "lEl", "rEl", "lWr", "rWr", "lHip", "rHip", "lKn", "rKn", "lAn", "rAn"].forEach(k => {
      const p = pt(k);
      ctx.save();
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  _drawPostureGuide(ctx, pt, cx, cy, scale, dpr, t, guideType) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 6);
    ctx.save();
    ctx.strokeStyle = `rgba(74, 222, 128, ${0.55 + pulse * 0.4})`;
    ctx.fillStyle = `rgba(74, 222, 128, ${0.15 + pulse * 0.1})`;
    ctx.lineWidth = 3 * dpr;
    ctx.setLineDash([6 * dpr, 5 * dpr]);

    if (guideType === "arms_overhead") {
      // Ideal overhead target zone above head
      const targetY = cy - scale * 0.96;
      ctx.beginPath();
      ctx.arc(cx, targetY, scale * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Upward arrows from wrists
      ctx.setLineDash([]);
      this._drawArrow(ctx, cx - scale * 0.42, cy - scale * 0.45, cx - scale * 0.22, targetY + scale * 0.08, dpr);
      this._drawArrow(ctx, cx + scale * 0.42, cy - scale * 0.45, cx + scale * 0.22, targetY + scale * 0.08, dpr);
    } else if (guideType === "straight_spine") {
      // Ideal straight plank/push-up alignment line from shoulder to ankle
      const sh = pt("lSh"), an = pt("lAn"), hip = pt("lHip");
      ctx.beginPath();
      ctx.moveTo(sh[0], sh[1]);
      ctx.lineTo(an[0], an[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      // Upward correction arrow under hip
      this._drawArrow(ctx, hip[0], hip[1] + scale * 0.28, hip[0], hip[1] + scale * 0.04, dpr);
    } else if (guideType === "squat_depth") {
      // Parallel thigh target line
      const kn = pt("lKn");
      ctx.beginPath();
      ctx.moveTo(cx - scale * 0.65, kn[1]);
      ctx.lineTo(cx + scale * 0.65, kn[1]);
      ctx.stroke();
    } else if (guideType === "knees_out") {
      const lKn = pt("lKn"), rKn = pt("rKn");
      ctx.setLineDash([]);
      this._drawArrow(ctx, lKn[0] + scale * 0.12, lKn[1], lKn[0] - scale * 0.14, lKn[1], dpr);
      this._drawArrow(ctx, rKn[0] - scale * 0.12, rKn[1], rKn[0] + scale * 0.14, rKn[1], dpr);
    } else if (guideType === "arms_parallel") {
      const sh = pt("lSh");
      ctx.beginPath();
      ctx.moveTo(cx - scale * 0.9, sh[1]);
      ctx.lineTo(cx + scale * 0.9, sh[1]);
      ctx.stroke();
    } else if (guideType === "chest_up" || guideType === "hip_hinge") {
      const sh = pt("lSh"), hip = pt("lHip");
      ctx.beginPath();
      ctx.moveTo(sh[0], sh[1]);
      ctx.lineTo(hip[0], hip[1]);
      ctx.stroke();
    } else if (guideType === "knee_high") {
      // Waist-height target line + upward lift arrows for high knees / claps under legs
      const hip = pt("lHip");
      ctx.beginPath();
      ctx.moveTo(cx - scale * 0.72, hip[1]);
      ctx.lineTo(cx + scale * 0.72, hip[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      this._drawArrow(ctx, cx - scale * 0.25, hip[1] + scale * 0.34, cx - scale * 0.25, hip[1] + scale * 0.02, dpr);
      this._drawArrow(ctx, cx + scale * 0.25, hip[1] + scale * 0.34, cx + scale * 0.25, hip[1] + scale * 0.02, dpr);
    } else if (guideType === "feet_wide") {
      const floorY = cy + scale * 0.86;
      ctx.setLineDash([]);
      this._drawArrow(ctx, cx - scale * 0.18, floorY, cx - scale * 0.48, floorY, dpr);
      this._drawArrow(ctx, cx + scale * 0.18, floorY, cx + scale * 0.48, floorY, dpr);
    }
    ctx.restore();
  }

  _drawArrow(ctx, x1, y1, x2, y2, dpr) {
    const headLen = 9 * dpr;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = "#4ade80";
    ctx.fillStyle = "#4ade80";
    ctx.lineWidth = 3 * dpr;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(ang - Math.PI / 6), y2 - headLen * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x2 - headLen * Math.cos(ang + Math.PI / 6), y2 - headLen * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }
}
