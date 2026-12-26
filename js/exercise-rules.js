// =========================================================
// Biomechanical Exercise Rules & Rep / Posture Evaluators
// MediaPipe Pose 33-Landmark indices:
// 0:nose, 11/12:shoulders, 13/14:elbows, 15/16:wrists,
// 23/24:hips, 25/26:knees, 27/28:ankles
// =========================================================

export const LM = {
  NOSE: 0,
  L_SH: 11, R_SH: 12,
  L_EL: 13, R_EL: 14,
  L_WR: 15, R_WR: 16,
  L_HIP: 23, R_HIP: 24,
  L_KNEE: 25, R_KNEE: 26,
  L_ANK: 27, R_ANK: 28
};

export function angle2D(a, b, c) {
  if (!a || !b || !c) return 180;
  const abx = a.x - b.x, aby = a.y - b.y;
  const cbx = c.x - b.x, cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (mag < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function dist2D(a, b) {
  if (!a || !b) return 0;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function avgPoint(a, b) {
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    z: ((a.z || 0) + (b.z || 0)) * 0.5,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1)
  };
}

export function isVisible(lm, indices, minVis = 0.45) {
  if (!lm || lm.length < 29) return false;
  return indices.every(i => lm[i] && (lm[i].visibility ?? 1) >= minVis);
}

// Determine which side (left or right) is more visible for side-profile moves
function bestSide(lm) {
  const lScore = (lm[LM.L_SH]?.visibility ?? 0) + (lm[LM.L_HIP]?.visibility ?? 0) + (lm[LM.L_KNEE]?.visibility ?? 0);
  const rScore = (lm[LM.R_SH]?.visibility ?? 0) + (lm[LM.R_HIP]?.visibility ?? 0) + (lm[LM.R_KNEE]?.visibility ?? 0);
  if (lScore >= rScore) {
    return { sh: lm[LM.L_SH], el: lm[LM.L_EL], wr: lm[LM.L_WR], hip: lm[LM.L_HIP], knee: lm[LM.L_KNEE], ank: lm[LM.L_ANK], ids: [LM.L_SH, LM.L_EL, LM.L_WR, LM.L_HIP, LM.L_KNEE, LM.L_ANK] };
  }
  return { sh: lm[LM.R_SH], el: lm[LM.R_EL], wr: lm[LM.R_WR], hip: lm[LM.R_HIP], knee: lm[LM.R_KNEE], ank: lm[LM.R_ANK], ids: [LM.R_SH, LM.R_EL, LM.R_WR, LM.R_HIP, LM.R_KNEE, LM.R_ANK] };
}

export function createRuleState() {
  return {
    stage: "start", // "start" | "peak"
    lastRepAt: 0,
    peakFormFault: null,
    faultHoldSec: 0,
    activeFaultId: null,
    prevHipY: null,
    bounceDir: 0,
    prevMotionPts: null,
    motionEnergy: 0,
    badFrames: 0,
    totalFrames: 0
  };
}

// =========================================================
// EVALUATORS BY BIOMECHANICAL FAMILY
// =========================================================

function evalJumpingJacks(lm, st, dt, now) {
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoLen = Math.max(0.12, dist2D(shMid, hipMid));
  const shWidth = Math.max(0.08, dist2D(lm[LM.L_SH], lm[LM.R_SH]));

  const lArmUp = (shMid.y - lm[LM.L_WR].y) / torsoLen; // > 0.35 means overhead
  const rArmUp = (shMid.y - lm[LM.R_WR].y) / torsoLen;
  const avgArmUp = (lArmUp + rArmUp) * 0.5;
  const ankSpread = dist2D(lm[LM.L_ANK], lm[LM.R_ANK]) / shWidth;

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};

  const progress = Math.max(0, Math.min(1, (avgArmUp + 0.55) / 1.15));

  // Detect open phase (hands rising or legs spreading)
  if (st.stage === "start" && (avgArmUp > 0.12 || ankSpread > 1.35)) {
    // Check posture fault at top/mid-open: arms not high enough while feet are wide
    if (ankSpread > 1.3 && avgArmUp < 0.28) {
      fault = {
        id: "jj_arms_low",
        severity: "warn",
        voice: "Lift your arms higher overhead on every jump!",
        fixCue: "Raise both hands above your head",
        guideType: "arms_overhead",
        joints: [LM.L_EL, LM.R_EL, LM.L_WR, LM.R_WR]
      };
    } else if (avgArmUp > 0.32 && ankSpread < 1.05) {
      fault = {
        id: "jj_feet_narrow",
        severity: "warn",
        voice: "Jump your feet wider apart as your hands go up.",
        fixCue: "Step or jump feet wider than shoulders",
        guideType: "feet_wide",
        joints: [LM.L_ANK, LM.R_ANK, LM.L_KNEE, LM.R_KNEE]
      };
    }
    if (avgArmUp > 0.24 && ankSpread > 1.1) {
      st.stage = "peak";
    }
  } else if (st.stage === "peak") {
    // Still check arms height while near peak
    if (avgArmUp < 0.34 && ankSpread > 1.2) {
      fault = {
        id: "jj_arms_low",
        severity: "warn",
        voice: "Reach all the way overhead — clap or touch hands at the top.",
        fixCue: "Extend arms fully overhead",
        guideType: "arms_overhead",
        joints: [LM.L_WR, LM.R_WR, LM.L_EL, LM.R_EL]
      };
    }
    if (avgArmUp < -0.15 && ankSpread < 1.05 && now - st.lastRepAt > 420) {
      st.stage = "start";
      st.lastRepAt = now;
      repIncrement = 1;
    }
  }

  // Check arm asymmetry
  if (!fault && Math.abs(lArmUp - rArmUp) > 0.42) {
    fault = {
      id: "jj_uneven",
      severity: "warn",
      voice: "Keep both arms moving evenly together.",
      fixCue: "Raise both arms symmetrically",
      guideType: "arms_overhead",
      joints: [LM.L_WR, LM.R_WR]
    };
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity === "bad" ? "bad" : "warn"; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "OPEN" : "CLOSE",
    progress,
    formScore: fault ? 68 : 96,
    fault,
    jointStatus,
    readout: `Arms ${Math.round(progress * 100)}%`
  };
}

function evalSquat(lm, st, dt, now) {
  const lKnee = angle2D(lm[LM.L_HIP], lm[LM.L_KNEE], lm[LM.L_ANK]);
  const rKnee = angle2D(lm[LM.R_HIP], lm[LM.R_KNEE], lm[LM.R_ANK]);
  const kneeAng = (lKnee + rKnee) * 0.5;
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoTilt = Math.abs(Math.atan2(shMid.x - hipMid.x, hipMid.y - shMid.y) * 180 / Math.PI);

  const kneeDist = dist2D(lm[LM.L_KNEE], lm[LM.R_KNEE]);
  const ankDist = Math.max(0.05, dist2D(lm[LM.L_ANK], lm[LM.R_ANK]));

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};

  const progress = Math.max(0, Math.min(1, (170 - kneeAng) / 80));

  if (kneeAng < 135) {
    if (kneeDist < ankDist * 0.78) {
      fault = {
        id: "sq_valgus",
        severity: "bad",
        voice: "Push your knees out — don't let them cave inward.",
        fixCue: "Track knees out over your toes",
        guideType: "knees_out",
        joints: [LM.L_KNEE, LM.R_KNEE]
      };
    } else if (torsoTilt > 34) {
      fault = {
        id: "sq_chest_drop",
        severity: "warn",
        voice: "Keep your chest proud and upright as you squat.",
        fixCue: "Lift chest up, avoid leaning forward",
        guideType: "chest_up",
        joints: [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP]
      };
    }
  }

  if (st.stage === "start" && kneeAng <= 108) {
    st.stage = "peak";
  } else if (st.stage === "peak" && kneeAng >= 156 && now - st.lastRepAt > 650) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  } else if (st.stage === "start" && kneeAng < 132 && kneeAng > 112 && !fault) {
    fault = {
      id: "sq_depth",
      severity: "warn",
      voice: "Drop your hips a little lower — aim for parallel.",
      fixCue: "Lower hips until thighs are parallel",
      guideType: "squat_depth",
      joints: [LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE]
    };
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "BOTTOM" : "STAND",
    progress,
    formScore: fault ? (fault.severity === "bad" ? 60 : 75) : 95,
    fault,
    jointStatus,
    readout: `Knee ${Math.round(kneeAng)}°`
  };
}

function evalPushUp(lm, st, dt, now) {
  const s = bestSide(lm);
  const elbowAng = angle2D(s.sh, s.el, s.wr);
  const bodyLine = angle2D(s.sh, s.hip, s.ank); // ideal ~170-180

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (165 - elbowAng) / 80));

  if (bodyLine < 156) {
    // Determine sag vs pike from y coordinates (smaller y = higher on screen)
    const midY = (s.sh.y + s.ank.y) * 0.5;
    if (s.hip.y > midY + 0.03) {
      fault = {
        id: "pu_sag",
        severity: "bad",
        voice: "Brace your core! Your hips are sagging down.",
        fixCue: "Lift hips into a straight plank line",
        guideType: "straight_spine",
        joints: [s.ids[0], s.ids[3], s.ids[5]]
      };
    } else {
      fault = {
        id: "pu_pike",
        severity: "warn",
        voice: "Lower your hips slightly to keep a flat plank line.",
        fixCue: "Align shoulders, hips, and ankles",
        guideType: "straight_spine",
        joints: [s.ids[0], s.ids[3], s.ids[5]]
      };
    }
  }

  if (st.stage === "start" && elbowAng <= 98) {
    st.stage = "peak";
  } else if (st.stage === "peak" && elbowAng >= 152 && now - st.lastRepAt > 600) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "LOWERED" : "UP",
    progress,
    formScore: fault ? (fault.severity === "bad" ? 58 : 74) : 96,
    fault,
    jointStatus,
    readout: `Elbow ${Math.round(elbowAng)}°`
  };
}

function evalPlank(lm, st, dt) {
  const s = bestSide(lm);
  const bodyLine = angle2D(s.sh, s.hip, s.ank);
  let fault = null;
  const jointStatus = {};
  let validHold = true;

  if (bodyLine < 156) {
    validHold = false;
    const midY = (s.sh.y + s.ank.y) * 0.5;
    if (s.hip.y > midY + 0.025) {
      fault = {
        id: "pl_sag",
        severity: "bad",
        voice: "Your hips are dropping! Squeeze your glutes and lift them up.",
        fixCue: "Raise hips — flat line from head to heels",
        guideType: "straight_spine",
        joints: [s.ids[0], s.ids[3], s.ids[5]]
      };
    } else {
      fault = {
        id: "pl_pike",
        severity: "warn",
        voice: "Hips are a bit too high — lower them in line with your shoulders.",
        fixCue: "Lower hips to neutral straight line",
        guideType: "straight_spine",
        joints: [s.ids[0], s.ids[3], s.ids[5]]
      };
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement: 0,
    activeHoldDelta: validHold ? dt : 0,
    phase: validHold ? "HOLDING" : "FIX FORM",
    progress: validHold ? 1 : 0.35,
    formScore: validHold ? 97 : 55,
    fault,
    jointStatus,
    readout: `Spine ${Math.round(bodyLine)}°`
  };
}

function evalShoulderPress(lm, st, dt, now) {
  const lElb = angle2D(lm[LM.L_SH], lm[LM.L_EL], lm[LM.L_WR]);
  const rElb = angle2D(lm[LM.R_SH], lm[LM.R_EL], lm[LM.R_WR]);
  const elbAng = (lElb + rElb) * 0.5;
  const wristsAboveSh = ((lm[LM.L_SH].y - lm[LM.L_WR].y) + (lm[LM.R_SH].y - lm[LM.R_WR].y)) * 0.5;
  const asym = Math.abs(lm[LM.L_WR].y - lm[LM.R_WR].y);

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (elbAng - 80) / 85));

  if (asym > 0.085) {
    fault = {
      id: "sp_asym",
      severity: "warn",
      voice: "Press both dumbbells evenly — keep wrists level.",
      fixCue: "Press both arms symmetrically overhead",
      guideType: "arms_overhead",
      joints: [LM.L_WR, LM.R_WR, LM.L_EL, LM.R_EL]
    };
  }

  if (st.stage === "start" && elbAng >= 154 && wristsAboveSh > 0.1) {
    st.stage = "peak";
  } else if (st.stage === "peak" && elbAng <= 102 && now - st.lastRepAt > 650) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "OVERHEAD" : "RACK",
    progress,
    formScore: fault ? 72 : 95,
    fault,
    jointStatus,
    readout: `Press ${Math.round(elbAng)}°`
  };
}

function evalCurl(lm, st, dt, now) {
  const lElb = angle2D(lm[LM.L_SH], lm[LM.L_EL], lm[LM.L_WR]);
  const rElb = angle2D(lm[LM.R_SH], lm[LM.R_EL], lm[LM.R_WR]);
  const elbAng = Math.min(lElb, rElb);
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const sway = Math.abs(shMid.x - hipMid.x);

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (165 - elbAng) / 115));

  if (sway > 0.09) {
    fault = {
      id: "curl_swing",
      severity: "warn",
      voice: "Stop swinging your torso — pin your elbows to your ribs.",
      fixCue: "Keep elbows tucked and torso steady",
      guideType: "elbows_tucked",
      joints: [LM.L_EL, LM.R_EL, LM.L_SH, LM.R_SH]
    };
  }

  if (st.stage === "start" && elbAng <= 58) {
    st.stage = "peak";
  } else if (st.stage === "peak" && elbAng >= 145 && now - st.lastRepAt > 600) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "SQUEEZE" : "EXTEND",
    progress,
    formScore: fault ? 72 : 96,
    fault,
    jointStatus,
    readout: `Curl ${Math.round(elbAng)}°`
  };
}

function evalLateralRaise(lm, st, dt, now) {
  const lAbd = angle2D(lm[LM.L_HIP], lm[LM.L_SH], lm[LM.L_WR]);
  const rAbd = angle2D(lm[LM.R_HIP], lm[LM.R_SH], lm[LM.R_WR]);
  const avgAbd = (lAbd + rAbd) * 0.5;

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (avgAbd - 15) / 75));

  if (avgAbd > 108) {
    fault = {
      id: "lat_too_high",
      severity: "warn",
      voice: "Stop at shoulder height — don't raise past parallel.",
      fixCue: "Raise arms level with shoulders (90°)",
      guideType: "arms_parallel",
      joints: [LM.L_SH, LM.R_SH, LM.L_WR, LM.R_WR]
    };
  }

  if (st.stage === "start" && avgAbd >= 74) {
    st.stage = "peak";
  } else if (st.stage === "peak" && avgAbd <= 28 && now - st.lastRepAt > 600) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "RAISED" : "LOWER",
    progress,
    formScore: fault ? 74 : 95,
    fault,
    jointStatus,
    readout: `Raise ${Math.round(avgAbd)}°`
  };
}

function evalRDL(lm, st, dt, now) {
  const s = bestSide(lm);
  const hipAng = angle2D(s.sh, s.hip, s.knee);
  const kneeAng = angle2D(s.hip, s.knee, s.ank);

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (172 - hipAng) / 70));

  if (hipAng < 145 && kneeAng < 130) {
    fault = {
      id: "rdl_knee_bend",
      severity: "warn",
      voice: "Less knee bend — push your hips back into a clean hinge.",
      fixCue: "Keep soft knees and hinge at hips",
      guideType: "hip_hinge",
      joints: [s.ids[3], s.ids[4]]
    };
  }

  if (st.stage === "start" && hipAng <= 118) {
    st.stage = "peak";
  } else if (st.stage === "peak" && hipAng >= 160 && now - st.lastRepAt > 700) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "HINGE" : "STAND",
    progress,
    formScore: fault ? 72 : 95,
    fault,
    jointStatus,
    readout: `Hinge ${Math.round(hipAng)}°`
  };
}

function evalLunge(lm, st, dt, now) {
  const lKnee = angle2D(lm[LM.L_HIP], lm[LM.L_KNEE], lm[LM.L_ANK]);
  const rKnee = angle2D(lm[LM.R_HIP], lm[LM.R_KNEE], lm[LM.R_ANK]);
  const minKnee = Math.min(lKnee, rKnee);
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const tilt = Math.abs(Math.atan2(shMid.x - hipMid.x, hipMid.y - shMid.y) * 180 / Math.PI);

  let repIncrement = 0;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (168 - minKnee) / 75));

  if (minKnee < 130 && tilt > 26) {
    fault = {
      id: "lunge_lean",
      severity: "warn",
      voice: "Keep your torso tall as you drop into the lunge.",
      fixCue: "Stack shoulders directly over hips",
      guideType: "chest_up",
      joints: [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP]
    };
  }

  if (st.stage === "start" && minKnee <= 108) {
    st.stage = "peak";
  } else if (st.stage === "peak" && minKnee >= 156 && now - st.lastRepAt > 650) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "LUNGE" : "STAND",
    progress,
    formScore: fault ? 75 : 95,
    fault,
    jointStatus,
    readout: `Knee ${Math.round(minKnee)}°`
  };
}

function evalRowOrPull(lm, st, dt, now) {
  const s = bestSide(lm);
  const elbAng = angle2D(s.sh, s.el, s.wr);
  let repIncrement = 0;
  const progress = Math.max(0, Math.min(1, (165 - elbAng) / 85));

  if (st.stage === "start" && elbAng <= 88) {
    st.stage = "peak";
  } else if (st.stage === "peak" && elbAng >= 145 && now - st.lastRepAt > 650) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "PULL" : "EXTEND",
    progress,
    formScore: 93,
    fault: null,
    jointStatus: {},
    readout: `Pull ${Math.round(elbAng)}°`
  };
}

function evalMatCoreReps(lm, st, dt, now) {
  const s = bestSide(lm);
  const hipAng = angle2D(s.sh, s.hip, s.knee);
  let repIncrement = 0;
  const progress = Math.max(0, Math.min(1, (160 - hipAng) / 80));

  if (st.stage === "start" && hipAng <= 95) {
    st.stage = "peak";
  } else if (st.stage === "peak" && hipAng >= 135 && now - st.lastRepAt > 450) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "CRUNCH" : "EXTEND",
    progress,
    formScore: 93,
    fault: null,
    jointStatus: {},
    readout: `Core ${Math.round(hipAng)}°`
  };
}

function evalBounceOrCalf(lm, st, dt, now) {
  const hipY = (lm[LM.L_HIP].y + lm[LM.R_HIP].y) * 0.5;
  let repIncrement = 0;
  if (st.prevHipY !== null) {
    const dy = st.prevHipY - hipY; // positive when moving up
    if (st.stage === "start" && dy > 0.012) {
      st.stage = "peak";
    } else if (st.stage === "peak" && dy < -0.01 && now - st.lastRepAt > 360) {
      st.stage = "start";
      st.lastRepAt = now;
      repIncrement = 1;
    }
  }
  st.prevHipY = hipY;
  return {
    repIncrement,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "UP" : "LAND",
    progress: st.stage === "peak" ? 0.9 : 0.2,
    formScore: 94,
    fault: null,
    jointStatus: {},
    readout: "Active Rhythm"
  };
}

function evalStretchOrActivity(lm, st, dt) {
  // Verify user is visible and present; track gentle movement/hold
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const present = isVisible(lm, [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP], 0.35);
  return {
    repIncrement: 0,
    activeHoldDelta: present ? dt : 0,
    phase: present ? "FLOW" : "IN FRAME",
    progress: present ? 0.85 : 0.1,
    formScore: present ? 95 : 65,
    fault: present ? null : {
      id: "framing_lost",
      severity: "warn",
      voice: "Step back into camera view so I can keep tracking your set.",
      fixCue: "Stay centered inside the camera frame",
      guideType: "center_frame",
      joints: [LM.L_SH, LM.R_SH]
    },
    jointStatus: {},
    readout: present ? "Tracked" : "Re-center"
  };
}

// =========================================================
// EXERCISE PROFILE REGISTRY (MAPS EVERY DAILY GUIDE EXERCISE)
// =========================================================

export function getExerciseProfile(ex) {
  const id = ex?.id || "";
  const name = (ex?.name || "").toLowerCase();
  const isTimed = ex?.kind === "sets_timer" || ex?.kind === "video_timer";

  // 1. Jumping Jacks Warm-Up
  if (id === "ex_jj" || name.includes("jumping jack")) {
    return {
      family: "jumping_jacks",
      avatarKey: "jumping_jacks",
      mode: isTimed ? "hold_and_reps" : "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera about 2 meters back so I can see your head to your feet.",
      introCue: "Warm-up time: Jumping Jacks! Hands all the way overhead and feet out wide. Here we go!",
      targetCues: ["Touch hands overhead", "Land softly on balls of feet", "Keep steady rhythm"],
      evaluate: evalJumpingJacks
    };
  }

  // 2. Push-Ups
  if (id === "ex_pu" || name.includes("push-up") || name.includes("push up")) {
    return {
      family: "pushup",
      avatarKey: "pushup",
      mode: "reps",
      framing: "side_mat",
      framingInstruction: "Turn sideways on your yoga mat so the camera sees your full body line.",
      introCue: "Push-Ups! Keep a straight line from shoulders to ankles and lower with control.",
      targetCues: ["Core tight, no hip sag", "Chest near floor", "Full lockout at top"],
      evaluate: evalPushUp
    };
  }

  // 3. Planks
  if (id === "ex_pl" || id === "ex_spl" || name.includes("plank")) {
    const isSide = id === "ex_spl" || name.includes("side plank");
    return {
      family: isSide ? "side_plank" : "plank",
      avatarKey: isSide ? "side_plank" : "plank",
      mode: "hold",
      framing: "side_mat",
      framingInstruction: isSide
        ? "Face the camera on your mat in a side plank position."
        : "Position yourself sideways on the mat so I can check your hip alignment.",
      introCue: isSide
        ? "Side Plank hold! Lift those hips high and keep your body stacked."
        : "Plank hold! Neutral spine, squeeze glutes and abs. Timer runs while your form is clean!",
      targetCues: ["Straight line shoulder to heel", "Squeeze glutes & core", "Steady breathing"],
      evaluate: evalPlank
    };
  }

  // 4. Squats
  if (id === "ex_sq" || id === "ex_dsq" || name.includes("squat") && !name.includes("yogi")) {
    return {
      family: "squat",
      avatarKey: "squat",
      mode: "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera (or at a slight 45-degree angle) with feet shoulder-width.",
      introCue: `${ex.name}! Chest proud, knees tracking over toes, and drop to parallel.`,
      targetCues: ["Thighs parallel at bottom", "Knees out over toes", "Heels flat on floor"],
      evaluate: evalSquat
    };
  }

  // 5. Shoulder Press
  if (id === "ex_dsp" || id === "ex_sp" || name.includes("shoulder press")) {
    return {
      family: "shoulder_press",
      avatarKey: "shoulder_press",
      mode: "reps",
      framing: "upper_front",
      framingInstruction: "Stand facing the camera with full overhead space visible.",
      introCue: "Dumbbell Shoulder Press! Brace your core, don't arch your lower back, and press smoothly overhead.",
      targetCues: ["Press evenly overhead", "Ribs down, core braced", "Controlled lower to ears"],
      evaluate: evalShoulderPress
    };
  }

  // 6. Curls
  if (id === "ex_curl" || id === "ex_hcurl" || name.includes("curl")) {
    return {
      family: "curl",
      avatarKey: "curl",
      mode: "reps",
      framing: "upper_front",
      framingInstruction: "Stand facing the camera (or 45 degrees) with arms clearly visible.",
      introCue: `${ex.name}! Pin your elbows at your sides and squeeze at the top without swinging.`,
      targetCues: ["Elbows pinned to ribs", "Zero torso swing", "Slow controlled lower"],
      evaluate: evalCurl
    };
  }

  // 7. Lateral Raises
  if (id === "ex_latr" || name.includes("lateral raise")) {
    return {
      family: "lateral_raise",
      avatarKey: "lateral_raise",
      mode: "reps",
      framing: "upper_front",
      framingInstruction: "Stand facing the camera with room to raise both arms wide.",
      introCue: "Lateral Raises! Slight bend in elbows, raise smoothly to shoulder height.",
      targetCues: ["Stop at shoulder height", "Relax traps, don't shrug", "Control the descent"],
      evaluate: evalLateralRaise
    };
  }

  // 8. Triceps Extensions
  if (id === "ex_tri" || id === "ex_otri" || name.includes("tricep")) {
    return {
      family: "triceps",
      avatarKey: "triceps",
      mode: "reps",
      framing: "upper_front",
      framingInstruction: "Face the camera or turn slightly sideways so I can track your elbows.",
      introCue: `${ex.name}! Keep elbows tucked close and lock out smoothly at the top.`,
      targetCues: ["Keep elbows tucked", "Full stretch at bottom", "Smooth lockout"],
      evaluate: evalShoulderPress
    };
  }

  // 9. Romanian Deadlift
  if (id === "ex_rdl" || name.includes("deadlift") || name.includes("rdl")) {
    return {
      family: "rdl",
      avatarKey: "rdl",
      mode: "reps",
      framing: "side_standing",
      framingInstruction: "Turn sideways to the camera so I can check your flat back and hip hinge.",
      introCue: "Dumbbell Romanian Deadlift! Soft knees, push hips back, keep your back completely flat.",
      targetCues: ["Hinge hips back", "Flat neutral spine", "Feel hamstring stretch"],
      evaluate: evalRDL
    };
  }

  // 10. Reverse Lunges
  if (id === "ex_lunge" || name.includes("lunge")) {
    return {
      family: "lunge",
      avatarKey: "lunge",
      mode: "reps",
      framing: "side_standing",
      framingInstruction: "Stand at a 45-degree or side angle so I can watch both knees and your upright torso.",
      introCue: "Reverse Lunges! Step back smoothly, torso tall, and drive up through the front heel.",
      targetCues: ["Torso tall & upright", "90-degree front knee", "Gentle back knee tap"],
      evaluate: evalLunge
    };
  }

  // 11. Rows, Pull-Ups, Lifeline Machine, Floor Press
  if (id === "ex_row" || id === "ex_lat" || id === "ex_life" || id === "ex_pull" || id === "ex_dfp" || name.includes("row") || name.includes("pull") || name.includes("press")) {
    const avatarKey = id === "ex_pull" ? "pullup" : id === "ex_dfp" ? "pushup" : "row";
    return {
      family: "row",
      avatarKey,
      mode: "reps",
      framing: "side_standing",
      framingInstruction: "Position the camera at a 45-degree angle so your pulling/pressing arm stays in view.",
      introCue: `${ex.name}! Control each rep and squeeze hard at the peak contraction.`,
      targetCues: ["Controlled tempo", "Full range of motion", "Keep torso steady"],
      evaluate: evalRowOrPull
    };
  }

  // 12. Skipping Rope / Calf Raises
  if (id === "ex_skip" || id === "ex_calf" || name.includes("skip") || name.includes("calf")) {
    const isSkip = id === "ex_skip" || name.includes("skip");
    return {
      family: isSkip ? "skipping" : "calf_raise",
      avatarKey: isSkip ? "skipping" : "calf_raise",
      mode: isSkip ? "hold_and_reps" : "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera with feet and ankles visible.",
      introCue: isSkip ? "Skipping Rope round! Light quick hops on the balls of your feet." : "Calf Raises! Drive high onto your toes and pause briefly at the top.",
      targetCues: isSkip ? ["Light bouncy hops", "Elbows close to sides", "Steady breathing"] : ["Pause at peak height", "Slow controlled lower", "Full ankle range"],
      evaluate: evalBounceOrCalf
    };
  }

  // 13. Mat Core Reps (Reverse Crunch, Mountain Climbers, Bicycle, Leg Raises, Dead Bug)
  if (["ex_rc", "ex_mc", "ex_bc", "ex_lr", "ex_dbug"].includes(id) || name.includes("crunch") || name.includes("climber") || name.includes("leg raise") || name.includes("dead bug")) {
    const isClimber = id === "ex_mc" || name.includes("climber");
    return {
      family: isClimber ? "mountain_climber" : "crunch",
      avatarKey: isClimber ? "mountain_climber" : "crunch",
      mode: "reps",
      framing: "side_mat",
      framingInstruction: "Place your yoga mat sideways to the camera so your hips and legs are clearly visible.",
      introCue: `${ex.name}! Move with control and keep your core braced throughout.`,
      targetCues: ["Keep lower back controlled", "Avoid swinging momentum", "Exhale on effort"],
      evaluate: evalMatCoreReps
    };
  }

  // 14. Morning Routine Mobility Stretches
  if (id.startsWith("ex_mr_")) {
    const keyMap = {
      ex_mr_pump: "stretch_pump",
      ex_mr_wgs: "stretch_wgs",
      ex_mr_yogi: "stretch_yogi",
      ex_mr_crab: "stretch_crab",
      ex_mr_wipers: "stretch_wipers"
    };
    return {
      family: "mobility",
      avatarKey: keyMap[id] || "stretch_yogi",
      mode: "hold",
      framing: "side_mat",
      framingInstruction: "Get on your yoga mat in view of the camera for your Morning Routine stretch.",
      introCue: `Morning Routine: ${ex.name}. Breathe deeply and move smoothly through the range.`,
      targetCues: ["Smooth controlled breathing", "Stay in comfortable stretch", "Keep spine long"],
      evaluate: evalStretchOrActivity
    };
  }

  // 15. Band Work & Fallback
  return {
    family: "generic",
    avatarKey: name.includes("band") ? "lateral_raise" : (isTimed ? "stretch_yogi" : "jumping_jacks"),
    mode: isTimed ? "hold" : "reps",
    framing: "full_front",
    framingInstruction: "Step into full view of the camera so I can coach your set.",
    introCue: `Next up: ${ex?.name || "Exercise"}! Maintain controlled form and breathe steadily.`,
    targetCues: ["Controlled tempo", "Full range of motion", "Keep core engaged"],
    evaluate: isTimed ? evalStretchOrActivity : evalJumpingJacks
  };
}
