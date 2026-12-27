// =========================================================
// Biomechanical Exercise Rules & Posture-Gated Rep Evaluators
// Counts ONLY valid/correct reps; flags & rejects bad-posture reps
// Aspect-ratio corrected for portrait iPhone & landscape webcams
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

// Aspect-corrected 2D angle (aspect = videoWidth / videoHeight)
export function angle2D(a, b, c, aspect = 1) {
  if (!a || !b || !c) return 180;
  const abx = (a.x - b.x) * aspect, aby = a.y - b.y;
  const cbx = (c.x - b.x) * aspect, cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (mag < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function dist2D(a, b, aspect = 1) {
  if (!a || !b) return 0;
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

export function avgPoint(a, b) {
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    z: ((a.z || 0) + (b.z || 0)) * 0.5,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1)
  };
}

export function isVisible(lm, indices, minVis = 0.4) {
  if (!lm || lm.length < 29) return false;
  return indices.every(i => lm[i] && (lm[i].visibility ?? 1) >= minVis);
}

function bestSide(lm) {
  const lScore = (lm[LM.L_SH]?.visibility ?? 0) + (lm[LM.L_HIP]?.visibility ?? 0) + (lm[LM.L_KNEE]?.visibility ?? 0);
  const rScore = (lm[LM.R_SH]?.visibility ?? 0) + (lm[LM.R_HIP]?.visibility ?? 0) + (lm[LM.R_KNEE]?.visibility ?? 0);
  if (lScore >= rScore) {
    return {
      sh: lm[LM.L_SH], el: lm[LM.L_EL], wr: lm[LM.L_WR],
      hip: lm[LM.L_HIP], knee: lm[LM.L_KNEE], ank: lm[LM.L_ANK],
      ids: [LM.L_SH, LM.L_EL, LM.L_WR, LM.L_HIP, LM.L_KNEE, LM.L_ANK]
    };
  }
  return {
    sh: lm[LM.R_SH], el: lm[LM.R_EL], wr: lm[LM.R_WR],
    hip: lm[LM.R_HIP], knee: lm[LM.R_KNEE], ank: lm[LM.R_ANK],
    ids: [LM.R_SH, LM.R_EL, LM.R_WR, LM.R_HIP, LM.R_KNEE, LM.R_ANK]
  };
}

export function createRuleState() {
  return {
    stage: "start", // "start" | "attempt" | "peak"
    lastRepAt: 0,
    lastRejectAt: 0,
    attemptPeak: -999,
    attemptMin: 999,
    repFault: null,
    prevHipY: null
  };
}

// =========================================================
// EVALUATORS BY BIOMECHANICAL FAMILY
// =========================================================

function evalJumpingJacks(lm, st, dt, now, aspect) {
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoLen = Math.max(0.10, dist2D(shMid, hipMid, aspect));
  const shWidth = Math.max(0.06, dist2D(lm[LM.L_SH], lm[LM.R_SH], aspect));

  // Positive when wrist is ABOVE shoulder line; ~0 at shoulder height; ~+0.55 overhead; ~-0.85 at sides
  const lArmUp = (shMid.y - lm[LM.L_WR].y) / torsoLen;
  const rArmUp = (shMid.y - lm[LM.R_WR].y) / torsoLen;
  const avgArmUp = (lArmUp + rArmUp) * 0.5;

  const anklesVis = isVisible(lm, [LM.L_ANK, LM.R_ANK], 0.35);
  const ankSpread = anklesVis ? dist2D(lm[LM.L_ANK], lm[LM.R_ANK], aspect) / shWidth : 1.4;

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};

  const progress = Math.max(0, Math.min(1, (avgArmUp + 0.65) / 1.15));

  const lowArmsFault = {
    id: "jj_arms_low",
    severity: "warn",
    voice: "Wrong posture! Raise both arms all the way overhead.",
    fixCue: "Raise both hands above your head",
    guideType: "arms_overhead",
    joints: [LM.L_EL, LM.R_EL, LM.L_WR, LM.R_WR]
  };

  const narrowFeetFault = {
    id: "jj_feet_narrow",
    severity: "warn",
    voice: "Wrong posture! Jump your feet wider apart.",
    fixCue: "Jump feet wider than shoulders",
    guideType: "feet_wide",
    joints: [LM.L_ANK, LM.R_ANK, LM.L_KNEE, LM.R_KNEE]
  };

  const unevenFault = {
    id: "jj_uneven",
    severity: "warn",
    voice: "Wrong posture! Lift both arms evenly together.",
    fixCue: "Raise both arms evenly overhead",
    guideType: "arms_overhead",
    joints: [LM.L_WR, LM.R_WR]
  };

  // Start tracking a rep attempt as soon as arms begin rising OR feet jump wide
  if (st.stage === "start") {
    if (avgArmUp > -0.20 || (anklesVis && ankSpread > 1.25)) {
      st.stage = "attempt";
      st.attemptPeak = avgArmUp;
      st.maxAnkSpread = ankSpread;
      st.repFault = null;
    }
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (avgArmUp > st.attemptPeak) st.attemptPeak = avgArmUp;
    if (ankSpread > (st.maxAnkSpread || 0)) st.maxAnkSpread = ankSpread;

    if (avgArmUp >= 0.22) {
      st.stage = "peak";
    }

    // Live posture warnings during active motion (never false-trigger low-arms after already hitting peak!)
    if (Math.abs(lArmUp - rArmUp) > 0.48) {
      fault = unevenFault;
      st.repFault = unevenFault;
    } else if (st.stage === "attempt" && anklesVis && ankSpread > 1.35 && avgArmUp < 0.14) {
      // Feet are already wide open, yet arms still haven't reached shoulder height!
      fault = lowArmsFault;
    } else if (st.stage === "peak" && anklesVis && st.maxAnkSpread < 0.90) {
      fault = narrowFeetFault;
    }

    // Rep completion when arms return down AND (if ankles visible) feet come back closer
    const armsClosed = avgArmUp < -0.25;
    const feetClosed = !anklesVis || ankSpread < 1.32;
    if (armsClosed && feetClosed) {
      if (st.stage === "peak" && !st.repFault && (!anklesVis || st.maxAnkSpread >= 0.92) && now - st.lastRepAt > 380) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if ((st.attemptPeak > -0.05 || (anklesVis && st.maxAnkSpread > 1.25)) && now - st.lastRejectAt > 1200) {
        // User performed an incomplete / bad-posture rep -> DO NOT COUNT & coach!
        if (st.repFault) rejectedRep = st.repFault;
        else if (st.attemptPeak < 0.22) rejectedRep = lowArmsFault;
        else rejectedRep = narrowFeetFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptPeak = -999;
      st.maxAnkSpread = 0;
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "OPEN" : st.stage === "attempt" ? "RISING" : "CLOSE",
    progress,
    formScore: fault ? 64 : 96,
    fault,
    jointStatus,
    readout: `Arms ${Math.round(progress * 100)}%`
  };
}

function evalSquat(lm, st, dt, now, aspect) {
  const lKnee = angle2D(lm[LM.L_HIP], lm[LM.L_KNEE], lm[LM.L_ANK], aspect);
  const rKnee = angle2D(lm[LM.R_HIP], lm[LM.R_KNEE], lm[LM.R_ANK], aspect);
  const kneeAng = (lKnee + rKnee) * 0.5;
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoTilt = Math.abs(Math.atan2((shMid.x - hipMid.x) * aspect, hipMid.y - shMid.y) * 180 / Math.PI);

  const kneeDist = dist2D(lm[LM.L_KNEE], lm[LM.R_KNEE], aspect);
  const ankDist = Math.max(0.05, dist2D(lm[LM.L_ANK], lm[LM.R_ANK], aspect));

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (170 - kneeAng) / 80));

  const valgusFault = {
    id: "sq_valgus",
    severity: "bad",
    voice: "Wrong posture! Push your knees out — don't let them cave inward.",
    fixCue: "Track knees out over your toes",
    guideType: "knees_out",
    joints: [LM.L_KNEE, LM.R_KNEE]
  };
  const chestFault = {
    id: "sq_chest_drop",
    severity: "warn",
    voice: "Wrong posture! Keep your chest up as you squat.",
    fixCue: "Lift chest up, avoid leaning forward",
    guideType: "chest_up",
    joints: [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP]
  };
  const shallowFault = {
    id: "sq_depth",
    severity: "warn",
    voice: "Wrong posture — too shallow! Drop your hips lower to count the rep.",
    fixCue: "Lower hips until thighs are parallel",
    guideType: "squat_depth",
    joints: [LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE]
  };

  if (st.stage === "start" && kneeAng < 145) {
    st.stage = "attempt";
    st.attemptMin = kneeAng;
    st.repFault = null;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (kneeAng < st.attemptMin) st.attemptMin = kneeAng;

    if (kneeAng < 138) {
      if (kneeDist < ankDist * 0.76) {
        fault = valgusFault;
        st.repFault = valgusFault;
      } else if (torsoTilt > 34) {
        fault = chestFault;
        st.repFault = chestFault;
      }
    }

    if (kneeAng <= 112) {
      st.stage = "peak";
    }

    if (kneeAng >= 154) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 550) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if ((st.attemptMin < 136 || st.repFault) && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault || shallowFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "BOTTOM" : st.stage === "attempt" ? "DESCEND" : "STAND",
    progress,
    formScore: fault ? (fault.severity === "bad" ? 58 : 72) : 96,
    fault,
    jointStatus,
    readout: `Knee ${Math.round(kneeAng)}°`
  };
}

function evalPushUp(lm, st, dt, now, aspect) {
  const s = bestSide(lm);
  const elbowAng = angle2D(s.sh, s.el, s.wr, aspect);
  const bodyLine = angle2D(s.sh, s.hip, s.ank, aspect);

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (165 - elbowAng) / 78));

  const sagFault = {
    id: "pu_sag",
    severity: "bad",
    voice: "Wrong posture! Brace your core — your hips are sagging.",
    fixCue: "Lift hips into a straight plank line",
    guideType: "straight_spine",
    joints: [s.ids[0], s.ids[3], s.ids[5]]
  };
  const pikeFault = {
    id: "pu_pike",
    severity: "warn",
    voice: "Wrong posture! Lower your hips into a flat line.",
    fixCue: "Align shoulders, hips, and ankles",
    guideType: "straight_spine",
    joints: [s.ids[0], s.ids[3], s.ids[5]]
  };
  const depthFault = {
    id: "pu_depth",
    severity: "warn",
    voice: "Go lower! Bend your elbows further to count the push-up.",
    fixCue: "Lower chest closer to floor",
    guideType: "straight_spine",
    joints: [s.ids[1]]
  };

  if (bodyLine < 154) {
    const midY = (s.sh.y + s.ank.y) * 0.5;
    fault = s.hip.y > midY + 0.025 ? sagFault : pikeFault;
  }

  if (st.stage === "start" && elbowAng < 142) {
    st.stage = "attempt";
    st.attemptMin = elbowAng;
    st.repFault = fault;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (elbowAng < st.attemptMin) st.attemptMin = elbowAng;
    if (fault) st.repFault = fault;

    if (elbowAng <= 104) {
      st.stage = "peak";
    }

    if (elbowAng >= 150) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 550) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if ((st.attemptMin < 130 || st.repFault) && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault || depthFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "BOTTOM" : st.stage === "attempt" ? "LOWER" : "UP",
    progress,
    formScore: fault ? (fault.severity === "bad" ? 56 : 72) : 96,
    fault,
    jointStatus,
    readout: `Elbow ${Math.round(elbowAng)}°`
  };
}

function evalPlank(lm, st, dt, now, aspect) {
  const s = bestSide(lm);
  const bodyLine = angle2D(s.sh, s.hip, s.ank, aspect);
  let fault = null;
  const jointStatus = {};
  let validHold = true;

  if (bodyLine < 154) {
    validHold = false;
    const midY = (s.sh.y + s.ank.y) * 0.5;
    if (s.hip.y > midY + 0.022) {
      fault = {
        id: "pl_sag",
        severity: "bad",
        voice: "Wrong posture! Your hips are dropping — lift them up!",
        fixCue: "Raise hips — flat line from head to heels",
        guideType: "straight_spine",
        joints: [s.ids[0], s.ids[3], s.ids[5]]
      };
    } else {
      fault = {
        id: "pl_pike",
        severity: "warn",
        voice: "Wrong posture! Lower your hips in line with your shoulders.",
        fixCue: "Lower hips to neutral straight line",
        guideType: "straight_spine",
        joints: [s.ids[0], s.ids[3], s.ids[5]]
      };
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement: 0,
    rejectedRep: null,
    activeHoldDelta: validHold ? dt : 0,
    phase: validHold ? "HOLDING" : "FIX FORM",
    progress: validHold ? 1 : 0.35,
    formScore: validHold ? 97 : 54,
    fault,
    jointStatus,
    readout: `Spine ${Math.round(bodyLine)}°`
  };
}

function evalShoulderPress(lm, st, dt, now, aspect) {
  const lElb = angle2D(lm[LM.L_SH], lm[LM.L_EL], lm[LM.L_WR], aspect);
  const rElb = angle2D(lm[LM.R_SH], lm[LM.R_EL], lm[LM.R_WR], aspect);
  const elbAng = (lElb + rElb) * 0.5;
  const wristsAboveSh = ((lm[LM.L_SH].y - lm[LM.L_WR].y) + (lm[LM.R_SH].y - lm[LM.R_WR].y)) * 0.5;
  const asym = Math.abs(lm[LM.L_WR].y - lm[LM.R_WR].y);

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (elbAng - 80) / 85));

  const asymFault = {
    id: "sp_asym",
    severity: "warn",
    voice: "Wrong posture! Press both arms evenly together.",
    fixCue: "Press both arms symmetrically overhead",
    guideType: "arms_overhead",
    joints: [LM.L_WR, LM.R_WR, LM.L_EL, LM.R_EL]
  };

  if (asym > 0.085) {
    fault = asymFault;
  }

  if (st.stage === "start" && elbAng > 118) {
    st.stage = "attempt";
    st.attemptPeak = elbAng;
    st.repFault = fault;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (elbAng > st.attemptPeak) st.attemptPeak = elbAng;
    if (fault) st.repFault = fault;
    if (elbAng >= 150 && wristsAboveSh > 0.08) st.stage = "peak";

    if (elbAng <= 106) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 550) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if (st.repFault && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptPeak = -999;
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "OVERHEAD" : "RACK",
    progress,
    formScore: fault ? 70 : 96,
    fault,
    jointStatus,
    readout: `Press ${Math.round(elbAng)}°`
  };
}

function evalCurl(lm, st, dt, now, aspect) {
  const lElb = angle2D(lm[LM.L_SH], lm[LM.L_EL], lm[LM.L_WR], aspect);
  const rElb = angle2D(lm[LM.R_SH], lm[LM.R_EL], lm[LM.R_WR], aspect);
  const elbAng = Math.min(lElb, rElb);
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const sway = Math.abs((shMid.x - hipMid.x) * aspect);

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (165 - elbAng) / 110));

  const swingFault = {
    id: "curl_swing",
    severity: "warn",
    voice: "Wrong posture! Stop swinging your torso — keep elbows pinned.",
    fixCue: "Keep elbows tucked and torso steady",
    guideType: "elbows_tucked",
    joints: [LM.L_EL, LM.R_EL, LM.L_SH, LM.R_SH]
  };

  if (sway > 0.085) fault = swingFault;

  if (st.stage === "start" && elbAng < 125) {
    st.stage = "attempt";
    st.repFault = fault;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (fault) st.repFault = fault;
    if (elbAng <= 64) st.stage = "peak";

    if (elbAng >= 140) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 550) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if (st.repFault && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "SQUEEZE" : "EXTEND",
    progress,
    formScore: fault ? 70 : 96,
    fault,
    jointStatus,
    readout: `Curl ${Math.round(elbAng)}°`
  };
}

function evalLateralRaise(lm, st, dt, now, aspect) {
  const lAbd = angle2D(lm[LM.L_HIP], lm[LM.L_SH], lm[LM.L_WR], aspect);
  const rAbd = angle2D(lm[LM.R_HIP], lm[LM.R_SH], lm[LM.R_WR], aspect);
  const avgAbd = (lAbd + rAbd) * 0.5;

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (avgAbd - 15) / 75));

  const highFault = {
    id: "lat_too_high",
    severity: "warn",
    voice: "Wrong posture! Stop at shoulder height — don't raise too high.",
    fixCue: "Raise arms level with shoulders (90°)",
    guideType: "arms_parallel",
    joints: [LM.L_SH, LM.R_SH, LM.L_WR, LM.R_WR]
  };

  if (avgAbd > 110) fault = highFault;

  if (st.stage === "start" && avgAbd >= 42) {
    st.stage = "attempt";
    st.repFault = fault;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (fault) st.repFault = fault;
    if (avgAbd >= 72) st.stage = "peak";

    if (avgAbd <= 30) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 550) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if (st.repFault && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "RAISED" : "LOWER",
    progress,
    formScore: fault ? 72 : 96,
    fault,
    jointStatus,
    readout: `Raise ${Math.round(avgAbd)}°`
  };
}

function evalRDL(lm, st, dt, now, aspect) {
  const s = bestSide(lm);
  const hipAng = angle2D(s.sh, s.hip, s.knee, aspect);
  const kneeAng = angle2D(s.hip, s.knee, s.ank, aspect);

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (172 - hipAng) / 68));

  const kneeFault = {
    id: "rdl_knee_bend",
    severity: "warn",
    voice: "Wrong posture! Less knee bend — hinge at your hips.",
    fixCue: "Keep soft knees and hinge at hips",
    guideType: "hip_hinge",
    joints: [s.ids[3], s.ids[4]]
  };

  if (hipAng < 145 && kneeAng < 130) fault = kneeFault;

  if (st.stage === "start" && hipAng < 148) {
    st.stage = "attempt";
    st.repFault = fault;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (fault) st.repFault = fault;
    if (hipAng <= 122) st.stage = "peak";

    if (hipAng >= 158) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 650) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if (st.repFault && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "HINGE" : "STAND",
    progress,
    formScore: fault ? 70 : 96,
    fault,
    jointStatus,
    readout: `Hinge ${Math.round(hipAng)}°`
  };
}

function evalLunge(lm, st, dt, now, aspect) {
  const lKnee = angle2D(lm[LM.L_HIP], lm[LM.L_KNEE], lm[LM.L_ANK], aspect);
  const rKnee = angle2D(lm[LM.R_HIP], lm[LM.R_KNEE], lm[LM.R_ANK], aspect);
  const minKnee = Math.min(lKnee, rKnee);
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const tilt = Math.abs(Math.atan2((shMid.x - hipMid.x) * aspect, hipMid.y - shMid.y) * 180 / Math.PI);

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (168 - minKnee) / 72));

  const leanFault = {
    id: "lunge_lean",
    severity: "warn",
    voice: "Wrong posture! Keep your torso tall and upright.",
    fixCue: "Stack shoulders directly over hips",
    guideType: "chest_up",
    joints: [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP]
  };

  if (minKnee < 132 && tilt > 26) fault = leanFault;

  if (st.stage === "start" && minKnee < 140) {
    st.stage = "attempt";
    st.repFault = fault;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (fault) st.repFault = fault;
    if (minKnee <= 112) st.stage = "peak";

    if (minKnee >= 154) {
      if (st.stage === "peak" && !st.repFault && now - st.lastRepAt > 600) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if (st.repFault && now - st.lastRejectAt > 1500) {
        rejectedRep = st.repFault;
        fault = rejectedRep;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "LUNGE" : "STAND",
    progress,
    formScore: fault ? 72 : 96,
    fault,
    jointStatus,
    readout: `Knee ${Math.round(minKnee)}°`
  };
}

function evalRowOrPull(lm, st, dt, now, aspect) {
  const s = bestSide(lm);
  const elbAng = angle2D(s.sh, s.el, s.wr, aspect);
  let repIncrement = 0;
  const progress = Math.max(0, Math.min(1, (165 - elbAng) / 85));

  if (st.stage === "start" && elbAng <= 92) {
    st.stage = "peak";
  } else if (st.stage === "peak" && elbAng >= 142 && now - st.lastRepAt > 580) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  return {
    repIncrement,
    rejectedRep: null,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "PULL" : "EXTEND",
    progress,
    formScore: 94,
    fault: null,
    jointStatus: {},
    readout: `Pull ${Math.round(elbAng)}°`
  };
}

function evalMatCoreReps(lm, st, dt, now, aspect) {
  const s = bestSide(lm);
  const hipAng = angle2D(s.sh, s.hip, s.knee, aspect);
  let repIncrement = 0;
  const progress = Math.max(0, Math.min(1, (160 - hipAng) / 80));

  if (st.stage === "start" && hipAng <= 100) {
    st.stage = "peak";
  } else if (st.stage === "peak" && hipAng >= 132 && now - st.lastRepAt > 420) {
    st.stage = "start";
    st.lastRepAt = now;
    repIncrement = 1;
  }

  return {
    repIncrement,
    rejectedRep: null,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "CRUNCH" : "EXTEND",
    progress,
    formScore: 94,
    fault: null,
    jointStatus: {},
    readout: `Core ${Math.round(hipAng)}°`
  };
}

function evalBounceOrCalf(lm, st, dt, now) {
  const hipY = (lm[LM.L_HIP].y + lm[LM.R_HIP].y) * 0.5;
  let repIncrement = 0;
  if (st.prevHipY !== null) {
    const dy = st.prevHipY - hipY;
    if (st.stage === "start" && dy > 0.011) {
      st.stage = "peak";
    } else if (st.stage === "peak" && dy < -0.009 && now - st.lastRepAt > 340) {
      st.stage = "start";
      st.lastRepAt = now;
      repIncrement = 1;
    }
  }
  st.prevHipY = hipY;
  return {
    repIncrement,
    rejectedRep: null,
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
  const present = isVisible(lm, [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP], 0.3);
  return {
    repIncrement: 0,
    rejectedRep: null,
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
// BELLY-FAT CORE CARDIO EVALUATORS (4 SCREENSHOT MOVES)
// =========================================================

// Move 1: Claps Under the Legs
function evalClapsUnderLegs(lm, st, dt, now, aspect) {
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoLen = Math.max(0.10, dist2D(shMid, hipMid, aspect));
  const shWidth = Math.max(0.06, dist2D(lm[LM.L_SH], lm[LM.R_SH], aspect));

  // Knee lift relative to hip (0 = knee at hip height, negative = knee below hip, positive = above hip)
  const lKneeLift = (hipMid.y - lm[LM.L_KNEE].y) / torsoLen;
  const rKneeLift = (hipMid.y - lm[LM.R_KNEE].y) / torsoLen;
  const maxKneeLift = Math.max(lKneeLift, rKneeLift);
  const wrDist = dist2D(lm[LM.L_WR], lm[LM.R_WR], aspect) / shWidth;

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (maxKneeLift + 0.65) / 0.72));

  const lowKneeFault = {
    id: "clap_low_knee",
    severity: "warn",
    voice: "Wrong posture! Lift your knee higher above waist and clap underneath.",
    fixCue: "Lift knee to waist height & clap under thigh",
    guideType: "knee_high",
    joints: [LM.L_KNEE, LM.R_KNEE, LM.L_WR, LM.R_WR]
  };

  if (st.stage === "start" && (maxKneeLift > -0.42 || wrDist < 0.72)) {
    st.stage = "attempt";
    st.attemptPeak = maxKneeLift;
    st.minWrDist = wrDist;
    st.repFault = null;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (maxKneeLift > st.attemptPeak) st.attemptPeak = maxKneeLift;
    if (wrDist < (st.minWrDist ?? 9)) st.minWrDist = wrDist;

    // Valid peak: knee lifted near hip height (>= -0.18) AND hands brought together (< 1.15 shoulder widths)
    if (maxKneeLift >= -0.18 && wrDist <= 1.15) {
      st.stage = "peak";
    } else if (st.stage === "attempt" && wrDist < 0.65 && maxKneeLift < -0.28) {
      // Hands clapping low without lifting knee high enough
      fault = lowKneeFault;
    }

    // Rep ends when knee lowers back down
    if (maxKneeLift < -0.45) {
      if (st.stage === "peak" && now - st.lastRepAt > 360) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if ((st.attemptPeak > -0.34 || (st.minWrDist ?? 9) < 0.72) && now - st.lastRejectAt > 1200) {
        rejectedRep = lowKneeFault;
        fault = lowKneeFault;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptPeak = -999;
      st.minWrDist = 9;
      st.repFault = null;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "CLAP" : st.stage === "attempt" ? "LIFT" : "STAND",
    progress,
    formScore: fault ? 66 : 96,
    fault,
    jointStatus,
    readout: `Knee ${Math.round(progress * 100)}%`
  };
}

// Move 2: Same-Side Knee Raises (Standing Oblique Crunch)
function evalSameSideKnee(lm, st, dt, now, aspect) {
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoLen = Math.max(0.10, dist2D(shMid, hipMid, aspect));

  const lGap = dist2D(lm[LM.L_EL], lm[LM.L_KNEE], aspect) / torsoLen;
  const rGap = dist2D(lm[LM.R_EL], lm[LM.R_KNEE], aspect) / torsoLen;
  const minGap = Math.min(lGap, rGap);

  const lKneeLift = (hipMid.y - lm[LM.L_KNEE].y) / torsoLen;
  const rKneeLift = (hipMid.y - lm[LM.R_KNEE].y) / torsoLen;
  const maxKneeLift = Math.max(lKneeLift, rKneeLift);

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (1.65 - minGap) / 0.85));

  const shallowCrunchFault = {
    id: "ssk_shallow",
    severity: "warn",
    voice: "Wrong posture! Bring your knee higher and crunch your elbow to your knee.",
    fixCue: "Crunch same-side elbow & knee together",
    guideType: "knee_high",
    joints: [LM.L_EL, LM.R_EL, LM.L_KNEE, LM.R_KNEE]
  };

  if (st.stage === "start" && (minGap < 1.52 || maxKneeLift > -0.50)) {
    st.stage = "attempt";
    st.attemptMin = minGap;
    st.attemptPeak = maxKneeLift;
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (minGap < st.attemptMin) st.attemptMin = minGap;
    if (maxKneeLift > st.attemptPeak) st.attemptPeak = maxKneeLift;

    if (minGap <= 1.05 && maxKneeLift >= -0.22) {
      st.stage = "peak";
    } else if (st.stage === "attempt" && minGap < 1.46 && maxKneeLift < -0.32) {
      fault = shallowCrunchFault;
    }

    if (minGap >= 1.54 && maxKneeLift < -0.52) {
      if (st.stage === "peak" && now - st.lastRepAt > 360) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if (st.attemptMin < 1.46 && now - st.lastRejectAt > 1200) {
        rejectedRep = shallowCrunchFault;
        fault = shallowCrunchFault;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
      st.attemptPeak = -999;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "CRUNCH" : st.stage === "attempt" ? "LIFT" : "OPEN",
    progress,
    formScore: fault ? 66 : 96,
    fault,
    jointStatus,
    readout: `Crunch ${Math.round(progress * 100)}%`
  };
}

// Move 3: Knee Lifts with Downward Press
function evalKneeDownPress(lm, st, dt, now, aspect) {
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoLen = Math.max(0.10, dist2D(shMid, hipMid, aspect));

  const avgArmUp = ((shMid.y - lm[LM.L_WR].y) + (shMid.y - lm[LM.R_WR].y)) * 0.5 / torsoLen;
  const maxKneeLift = Math.max(
    (hipMid.y - lm[LM.L_KNEE].y) / torsoLen,
    (hipMid.y - lm[LM.R_KNEE].y) / torsoLen
  );

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (maxKneeLift + 0.65) / 0.72));

  const pressFault = {
    id: "kdp_range",
    severity: "warn",
    voice: "Wrong posture! Reach arms overhead, then press hands down as your knee drives up.",
    fixCue: "Arms overhead → press down to raised knee",
    guideType: "arms_overhead",
    joints: [LM.L_WR, LM.R_WR, LM.L_KNEE, LM.R_KNEE]
  };

  // Start state expects arms raised/extended, then pressing down while knee drives up
  if (st.stage === "start") {
    if (avgArmUp > 0.08) st.armsWereHigh = true;
    if (maxKneeLift > -0.38 && avgArmUp < 0.05) {
      st.stage = "attempt";
      st.attemptPeak = maxKneeLift;
      st.minArmDown = avgArmUp;
    }
  }

  if (st.stage === "attempt" || st.stage === "peak") {
    if (maxKneeLift > st.attemptPeak) st.attemptPeak = maxKneeLift;
    if (avgArmUp < (st.minArmDown ?? 9)) st.minArmDown = avgArmUp;

    if (maxKneeLift >= -0.18 && avgArmUp <= -0.22) {
      st.stage = "peak";
    } else if (st.stage === "attempt" && avgArmUp < -0.25 && maxKneeLift < -0.30) {
      fault = pressFault;
    }

    if (maxKneeLift < -0.44 && avgArmUp > -0.05) {
      if (st.stage === "peak" && now - st.lastRepAt > 360) {
        repIncrement = 1;
        st.lastRepAt = now;
      } else if ((st.attemptPeak > -0.32 || (st.minArmDown ?? 9) < -0.25) && now - st.lastRejectAt > 1200) {
        rejectedRep = pressFault;
        fault = pressFault;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptPeak = -999;
      st.minArmDown = 9;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "peak" ? "PRESS" : st.stage === "attempt" ? "DRIVE" : "REACH",
    progress,
    formScore: fault ? 66 : 96,
    fault,
    jointStatus,
    readout: `Press ${Math.round(progress * 100)}%`
  };
}

// Move 4: Squat with Torso Twist
function evalSquatTwist(lm, st, dt, now, aspect) {
  const lKnee = angle2D(lm[LM.L_HIP], lm[LM.L_KNEE], lm[LM.L_ANK], aspect);
  const rKnee = angle2D(lm[LM.R_HIP], lm[LM.R_KNEE], lm[LM.R_ANK], aspect);
  const kneeAng = (lKnee + rKnee) * 0.5;
  const shMid = avgPoint(lm[LM.L_SH], lm[LM.R_SH]);
  const hipMid = avgPoint(lm[LM.L_HIP], lm[LM.R_HIP]);
  const torsoLen = Math.max(0.10, dist2D(shMid, hipMid, aspect));

  const maxKneeLift = Math.max(
    (hipMid.y - lm[LM.L_KNEE].y) / torsoLen,
    (hipMid.y - lm[LM.R_KNEE].y) / torsoLen
  );
  // Cross-body elbow-to-opposite-knee distance for twist detection
  const crossGap = Math.min(
    dist2D(lm[LM.L_EL], lm[LM.R_KNEE], aspect),
    dist2D(lm[LM.R_EL], lm[LM.L_KNEE], aspect)
  ) / torsoLen;

  let repIncrement = 0;
  let rejectedRep = null;
  let fault = null;
  const jointStatus = {};
  const progress = Math.max(0, Math.min(1, (170 - kneeAng) / 78));

  const shallowSqFault = {
    id: "sqtw_shallow",
    severity: "warn",
    voice: "Wrong posture! Drop deeper into your squat, then stand and twist!",
    fixCue: "Full squat depth → stand & twist torso",
    guideType: "squat_depth",
    joints: [LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE]
  };

  if (st.stage === "start" && kneeAng < 142) {
    st.stage = "attempt";
    st.attemptMin = kneeAng;
  }

  if (st.stage === "attempt") {
    if (kneeAng < st.attemptMin) st.attemptMin = kneeAng;
    if (kneeAng <= 116) {
      st.stage = "squatted";
    } else if (kneeAng >= 154) {
      if (st.attemptMin < 134 && now - st.lastRejectAt > 1400) {
        rejectedRep = shallowSqFault;
        fault = shallowSqFault;
        st.lastRejectAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
    }
  } else if (st.stage === "squatted") {
    // Wait for standing back up + knee twist (or full upright stand + twist)
    if (kneeAng >= 148 && (maxKneeLift > -0.28 || crossGap < 1.25)) {
      if (now - st.lastRepAt > 650) {
        repIncrement = 1;
        st.lastRepAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
    } else if (kneeAng >= 158) {
      // Allow completing twist smoothly or prompt twist
      st.stage = "wait_twist";
      st.waitTwistSec = 0;
    }
  } else if (st.stage === "wait_twist") {
    st.waitTwistSec = (st.waitTwistSec || 0) + dt;
    if (maxKneeLift > -0.28 || crossGap < 1.25) {
      if (now - st.lastRepAt > 650) {
        repIncrement = 1;
        st.lastRepAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
    } else if (kneeAng < 135 || st.waitTwistSec > 2.0) {
      // User went straight to next squat without twisting — still count clean squat if >1.4s or remind twist
      if (now - st.lastRepAt > 650) {
        repIncrement = 1;
        st.lastRepAt = now;
      }
      st.stage = "start";
      st.attemptMin = 999;
    }
  }

  if (fault) fault.joints.forEach(j => { jointStatus[j] = fault.severity; });

  return {
    repIncrement,
    rejectedRep,
    activeHoldDelta: dt,
    phase: st.stage === "squatted" || st.stage === "wait_twist" ? "TWIST" : st.stage === "attempt" ? "SQUAT" : "STAND",
    progress,
    formScore: fault ? 70 : 96,
    fault,
    jointStatus,
    readout: `Knee ${Math.round(kneeAng)}°`
  };
}

// =========================================================
// EXERCISE PROFILE REGISTRY
// =========================================================

export function getExerciseProfile(ex) {
  const id = ex?.id || "";
  const name = (ex?.name || "").toLowerCase();
  const isTimed = ex?.kind === "sets_timer" || ex?.kind === "video_timer";

  if (id === "ex_clap_under" || name.includes("clap")) {
    return {
      family: "claps_under_legs",
      avatarKey: "claps_under_legs",
      mode: "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera so I can see your knees lifting and hands clapping underneath.",
      introCue: "Claps Under the Legs! Stand tall, drive your knee high and clap both hands underneath your thigh!",
      targetCues: ["Lift knee to waist height", "Clap hands under thigh", "Keep chest upright"],
      evaluate: evalClapsUnderLegs
    };
  }

  if (id === "ex_same_side_knee" || name.includes("same-side") || name.includes("same side")) {
    return {
      family: "same_side_knee",
      avatarKey: "same_side_knee",
      mode: "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera with full torso and knees visible.",
      introCue: "Same-Side Knee Raises! Hands by your ears — crunch your elbow to your raised knee on the same side!",
      targetCues: ["Hands behind ears", "Drive knee out & up", "Squeeze side obliques"],
      evaluate: evalSameSideKnee
    };
  }

  if (id === "ex_knee_press" || name.includes("downward press") || name.includes("knee lift")) {
    return {
      family: "knee_down_press",
      avatarKey: "knee_down_press",
      mode: "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera with space to reach arms overhead and lift knees high.",
      introCue: "Knee Lifts with Downward Press! Reach arms overhead, then press both hands down as your knee drives up!",
      targetCues: ["Start hands overhead", "Press down strongly", "Crunch abs on each knee lift"],
      evaluate: evalKneeDownPress
    };
  }

  if (id === "ex_squat_twist" || (name.includes("squat") && name.includes("twist"))) {
    return {
      family: "squat_twist",
      avatarKey: "squat_twist",
      mode: "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera with feet shoulder-width apart.",
      introCue: "Squat with Torso Twist! Drop deep into a squat, stand tall and twist your opposite elbow to your raised knee!",
      targetCues: ["Full squat depth", "Stand & lift knee high", "Twist opposite elbow across"],
      evaluate: evalSquatTwist
    };
  }

  if (id === "ex_jj" || name.includes("jumping jack")) {
    return {
      family: "jumping_jacks",
      avatarKey: "jumping_jacks",
      mode: isTimed ? "hold_and_reps" : "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera so I can see your arms overhead and legs.",
      introCue: `Warm-up: Jumping Jacks! Raise both arms all the way overhead. Let's count ${ex?.defaultReps || 20} clean repetitions!`,
      targetCues: ["Raise hands all the way overhead", "Jump feet wider than shoulders", "Only clean reps count"],
      evaluate: evalJumpingJacks
    };
  }

  if (id === "ex_pu" || name.includes("push-up") || name.includes("push up")) {
    return {
      family: "pushup",
      avatarKey: "pushup",
      mode: "reps",
      framing: "side_mat",
      framingInstruction: "Turn sideways on your yoga mat so the camera sees your full body line.",
      introCue: `Push-Ups! Straight plank line from shoulders to ankles. Let's count ${ex?.defaultReps || 12} clean reps!`,
      targetCues: ["Core tight, no hip sag", "Chest near floor", "Full lockout at top"],
      evaluate: evalPushUp
    };
  }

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
        : "Plank hold! Neutral spine, squeeze glutes and abs. Timer only runs while your posture is straight!",
      targetCues: ["Straight line shoulder to heel", "Squeeze glutes & core", "Steady breathing"],
      evaluate: evalPlank
    };
  }

  if (id === "ex_sq" || id === "ex_dsq" || (name.includes("squat") && !name.includes("yogi"))) {
    return {
      family: "squat",
      avatarKey: "squat",
      mode: "reps",
      framing: "full_front",
      framingInstruction: "Stand facing the camera (or at a 45-degree angle) with feet shoulder-width.",
      introCue: `${ex.name}! Chest proud, knees out, drop to parallel. Let's count ${ex?.defaultReps || 15} clean reps!`,
      targetCues: ["Thighs parallel at bottom", "Knees out over toes", "Heels flat on floor"],
      evaluate: evalSquat
    };
  }

  if (id === "ex_dsp" || id === "ex_sp" || name.includes("shoulder press")) {
    return {
      family: "shoulder_press",
      avatarKey: "shoulder_press",
      mode: "reps",
      framing: "upper_front",
      framingInstruction: "Stand facing the camera with full overhead space visible.",
      introCue: "Dumbbell Shoulder Press! Press evenly overhead without arching your back.",
      targetCues: ["Press evenly overhead", "Ribs down, core braced", "Controlled lower to ears"],
      evaluate: evalShoulderPress
    };
  }

  if (id === "ex_curl" || id === "ex_hcurl" || name.includes("curl")) {
    return {
      family: "curl",
      avatarKey: "curl",
      mode: "reps",
      framing: "upper_front",
      framingInstruction: "Stand facing the camera with arms clearly visible.",
      introCue: `${ex.name}! Pin your elbows at your sides and curl smoothly without swinging.`,
      targetCues: ["Elbows pinned to ribs", "Zero torso swing", "Slow controlled lower"],
      evaluate: evalCurl
    };
  }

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

  if (id === "ex_rdl" || name.includes("deadlift") || name.includes("rdl")) {
    return {
      family: "rdl",
      avatarKey: "rdl",
      mode: "reps",
      framing: "side_standing",
      framingInstruction: "Turn sideways to the camera so I can check your flat back and hip hinge.",
      introCue: "Dumbbell Romanian Deadlift! Soft knees, push hips back, keep your back flat.",
      targetCues: ["Hinge hips back", "Flat neutral spine", "Feel hamstring stretch"],
      evaluate: evalRDL
    };
  }

  if (id === "ex_lunge" || name.includes("lunge")) {
    return {
      family: "lunge",
      avatarKey: "lunge",
      mode: "reps",
      framing: "side_standing",
      framingInstruction: "Stand at a 45-degree or side angle so I can watch both knees and your torso.",
      introCue: "Reverse Lunges! Step back smoothly, torso tall, and drive up through the front heel.",
      targetCues: ["Torso tall & upright", "90-degree front knee", "Gentle back knee tap"],
      evaluate: evalLunge
    };
  }

  if (id === "ex_row" || id === "ex_lat" || id === "ex_life" || id === "ex_pull" || id === "ex_dfp" || name.includes("row") || name.includes("pull") || name.includes("press")) {
    const avatarKey = id === "ex_pull" ? "pullup" : id === "ex_dfp" ? "pushup" : "row";
    return {
      family: "row",
      avatarKey,
      mode: "reps",
      framing: "side_standing",
      framingInstruction: "Position the camera at a 45-degree angle so your arm stays clearly in view.",
      introCue: `${ex.name}! Control each rep and squeeze hard at peak contraction.`,
      targetCues: ["Controlled tempo", "Full range of motion", "Keep torso steady"],
      evaluate: evalRowOrPull
    };
  }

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

  if (["ex_rc", "ex_mc", "ex_bc", "ex_lr", "ex_dbug"].includes(id) || name.includes("crunch") || name.includes("climber") || name.includes("leg raise") || name.includes("dead bug")) {
    const isClimber = id === "ex_mc" || name.includes("climber");
    return {
      family: isClimber ? "mountain_climber" : "crunch",
      avatarKey: isClimber ? "mountain_climber" : "crunch",
      mode: "reps",
      framing: "side_mat",
      framingInstruction: "Place your yoga mat sideways to the camera so your hips and legs are visible.",
      introCue: `${ex.name}! Move with control and keep your core braced throughout.`,
      targetCues: ["Keep lower back controlled", "Avoid swinging momentum", "Exhale on effort"],
      evaluate: evalMatCoreReps
    };
  }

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
      framingInstruction: "Get on your yoga mat in view of the camera for your mobility stretch.",
      introCue: `Mobility: ${ex.name}. Breathe deeply and hold steady.`,
      targetCues: ["Smooth controlled breathing", "Stay in comfortable stretch", "Keep spine long"],
      evaluate: evalStretchOrActivity
    };
  }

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
