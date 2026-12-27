// =========================================================
// FormCoach AI — Simplified Daily Belly-Fat Workout App
// Same 2-Part Routine Every Day (Mon–Sun):
//   Part 1: Core Cardio (6 moves)
//   Part 2: Dumbbell Strength (5 moves)
//   Sets: 3 pyramid sets (20 → 15 → 12), 45s auto-rest & 45s gap
// =========================================================

import {
  buildDailyPlanForAllDays,
  DAY_ORDER,
  EQUIPMENT_PROFILE,
  REST_BETWEEN_SETS_SEC,
  REST_BETWEEN_EXERCISES_SEC
} from "./workout-data.js";
import { getExerciseProfile } from "./exercise-rules.js";
import "./trainer-controller.js";

const STORAGE_KEY = "formcoach_bellyfat_v3";
const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

function getTodayId() {
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date().getDay()];
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function framingLabel(framing) {
  const map = {
    full_front: "Front",
    upper_front: "Front",
    side_standing: "Side",
    side_mat: "Side · Mat"
  };
  return map[framing] || "Front";
}

function defaultState() {
  return {
    selectedDay: getTodayId(),
    activeTab: "train", // train | progress
    enableBoost: false,
    plan: buildDailyPlanForAllDays(),
    logs: {}, // dayId -> { exId -> { status, aiFormScore, sets: [{ done, reps, kg }] } }
    sessions: [] // [{ dayId, title, mode, setsDone, exercisesDone, totalReps, boostSetsDone, avgForm, durationMin, ts }]
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const st = {
      ...defaultState(),
      ...parsed,
      plan: parsed.plan || buildDailyPlanForAllDays(),
      logs: parsed.logs || {},
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
    };
    st.selectedDay = getTodayId();
    if (st.activeTab !== "train" && st.activeTab !== "progress") st.activeTab = "train";
    return st;
  } catch (e) {
    return defaultState();
  }
}

let state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function ensureExerciseLog(dayId, ex) {
  if (!state.logs[dayId]) state.logs[dayId] = {};
  if (!state.logs[dayId][ex.id]) {
    const sets = Array.from({ length: ex.sets || 3 }, (_, i) => {
      const prog = ex.progressiveTargets && ex.progressiveTargets[i];
      return {
        done: false,
        reps: prog ? prog.reps : [20, 15, 12][i] || (ex.defaultReps || 15),
        kg: prog ? prog.kg : (ex.defaultKg || 0),
        durationSec: ex.durationSec || 30
      };
    });
    state.logs[dayId][ex.id] = { status: "pending", aiFormScore: null, sets };
  }
  return state.logs[dayId][ex.id];
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2200);
}

function openModal(html) {
  document.getElementById("modalSheet").innerHTML = html;
  document.getElementById("modalBackdrop").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
}

function getDayStats(dayId) {
  const dp = state.plan[dayId];
  const dayLogs = state.logs[dayId] || {};
  const total = dp.exercises.length;
  const done = dp.exercises.filter(e => dayLogs[e.id]?.status === "done").length;
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

// =========================================================
// RENDER HEADER & MON–SUN STREAK STRIP
// =========================================================
function renderChrome() {
  const dp = state.plan[state.selectedDay];
  const todayId = getTodayId();
  const st = getDayStats(state.selectedDay);
  document.getElementById("headerSub").textContent = `${dp.name}${state.selectedDay === todayId ? " (Today)" : ""} · Belly-Fat Routine (${st.done}/${st.total})`;

  const strip = document.getElementById("dayStrip");
  strip.classList.toggle("hidden", state.activeTab !== "train");

  if (state.activeTab === "train") {
    strip.innerHTML = DAY_ORDER.map(dayId => {
      const p = state.plan[dayId];
      const ds = getDayStats(dayId);
      const isAct = dayId === state.selectedDay;
      const isToday = dayId === todayId;
      const dotCls = ds.pct === 100 ? "done" : (ds.done > 0 ? "partial" : "");
      return `
        <button type="button" data-day="${dayId}" class="day-pill ${isAct ? "active" : ""} ${isToday ? "today" : ""}">
          <span>${p.short}${ds.pct === 100 ? "✓" : isToday && !isAct ? "•" : ""}</span>
          <span class="day-dot ${dotCls}"></span>
        </button>
      `;
    }).join("");

    strip.querySelectorAll("[data-day]").forEach(btn => {
      btn.onclick = () => {
        state.selectedDay = btn.dataset.day;
        saveState();
        render();
      };
    });
  }

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
  });
}

// =========================================================
// TAB 1: DAILY BELLY-FAT WORKOUT (BLIND AUTOPILOT)
// =========================================================
function renderExerciseRow(ex, idx, dayLogs) {
  const log = dayLogs[ex.id];
  const isDone = log?.status === "done";
  const profile = getExerciseProfile(ex);
  const weightTag = ex.kind === "sets_weighted" && ex.defaultKg ? ` · ${ex.defaultKg}kg` : "";
  const repSeq = log?.sets?.length
    ? log.sets.slice(0, 3).map(s => s.reps).join("→")
    : (ex.targetReps || "20→15→12");

  return `
    <div class="ex-row">
      <div class="ex-idx ${isDone ? "done" : ""}">${isDone ? "✓" : idx + 1}</div>
      <div class="ex-body" data-edit-ex="${idx}">
        <div class="ex-name">${escapeHtml(ex.name)}</div>
        <div class="ex-meta tabular-nums">
          <span>3 sets (${repSeq})${weightTag}</span>
          <span>·</span>
          <span class="framing-tag">${framingLabel(profile.framing)}</span>
          ${typeof log?.aiFormScore === "number" ? `<span style="color:#4ade80;font-weight:700;">${log.aiFormScore}%</span>` : ""}
        </div>
      </div>
      <button type="button" data-train-ex="${ex.id}" class="ex-launch-btn">Start</button>
    </div>
  `;
}

function renderTrain() {
  const dp = state.plan[state.selectedDay];
  const stats = getDayStats(state.selectedDay);
  const dayLogs = state.logs[state.selectedDay] || {};

  const cardioRows = [];
  const strengthRows = [];
  dp.exercises.forEach((ex, idx) => {
    const html = renderExerciseRow(ex, idx, dayLogs);
    if (ex.section === "strength") strengthRows.push(html);
    else cardioRows.push(html);
  });

  const resumeText = stats.done > 0 && stats.done < stats.total
    ? `Resume from Ex ${stats.done + 1}`
    : "Full-Screen Autopilot";

  return `
    <section class="hero-card">
      <div class="hero-eyebrow">Daily Belly-Fat Reduction · Same Mon–Sun</div>
      <h2 class="hero-title">Core Cardio + Dumbbell Strength</h2>
      <p class="hero-desc">Tap once for full-screen blind autopilot. Pyramid <strong>20 → 15 → 12</strong> sets with automatic <strong>${REST_BETWEEN_SETS_SEC}s</strong> set rest and <strong>${REST_BETWEEN_EXERCISES_SEC}s</strong> transition gap to the next move.</p>
      <div class="hero-stats">
        <span class="meta-tag warm">6 Core Cardio</span>
        <span class="meta-tag good">5 Dumbbell Strength</span>
        <span class="meta-tag tabular-nums">${stats.done}/${stats.total} done</span>
      </div>
      <div class="hero-actions">
        <button id="launchLiveCameraBtn" type="button" class="btn btn-primary">
          📷 Live AI Camera · ${resumeText}
        </button>
        <button id="launchTimerModeBtn" type="button" class="btn btn-secondary" style="border-color:rgba(34,197,94,0.4);color:#bbf7d0;">
          ⏱️ Timer + Auto-Count Mode (No Camera)
        </button>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;">
          <button id="launchDemoModeBtn" type="button" class="btn btn-secondary btn-sm" style="flex:1;">
            ⚡ Preview Demo
          </button>
          <button id="toggleBoostOptBtn" type="button" class="btn btn-secondary btn-sm" style="flex:1;${state.enableBoost ? "border-color:rgba(34,197,94,0.6);color:#86efac;" : ""}">
            🔥 4th Boost Set: ${state.enableBoost ? "ON" : "OFF"}
          </button>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="section-head" style="margin-bottom:10px;">
        <div>
          <h3 class="section-title" style="color:#fde68a;">Part 1 · Core Cardio (6 Moves)</h3>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px;">20 → 15 → 12 reps · 45s rest · Belly-fat burn</div>
        </div>
        <span class="meta-tag">Bodyweight</span>
      </div>
      <div class="ex-list">${cardioRows.join("")}</div>
    </section>

    <section class="card">
      <div class="section-head" style="margin-bottom:10px;">
        <div>
          <h3 class="section-title" style="color:#86efac;">Part 2 · Dumbbell Strength (5 Moves)</h3>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px;">20 → 15 → 12 reps · 45s rest · 7.5 kg DBs</div>
        </div>
        <span class="meta-tag good">7.5 kg DBs</span>
      </div>
      <div class="ex-list">${strengthRows.join("")}</div>
    </section>
  `;
}

// =========================================================
// TAB 2: STREAK & LOG
// =========================================================
function renderProgress() {
  const daysCompletedThisWeek = DAY_ORDER.filter(d => getDayStats(d).pct === 100).length;
  const totalSessions = state.sessions.length;
  const totalReps = state.sessions.reduce((acc, s) => acc + (s.totalReps || 0), 0);
  const avgForm = totalSessions
    ? Math.round(state.sessions.reduce((acc, s) => acc + (s.avgForm || 95), 0) / totalSessions)
    : null;

  const weekBadges = DAY_ORDER.map(d => {
    const ds = getDayStats(d);
    const label = state.plan[d].short;
    return `
      <div style="flex:1;padding:8px 4px;border-radius:11px;text-align:center;border:1px solid ${ds.pct === 100 ? "rgba(34,197,94,0.55)" : "var(--border)"};background:${ds.pct === 100 ? "rgba(34,197,94,0.16)" : "var(--surface-subtle)"};">
        <div style="font-size:0.68rem;font-weight:700;color:${ds.pct === 100 ? "#86efac" : "var(--text-muted)"};">${label}</div>
        <div style="font-size:0.8rem;font-weight:800;margin-top:3px;color:${ds.pct === 100 ? "#4ade80" : "var(--text-dim)"};">${ds.pct === 100 ? "✓" : `${ds.pct}%`}</div>
      </div>
    `;
  }).join("");

  const historyHtml = state.sessions.length
    ? state.sessions.slice().reverse().slice(0, 12).map(s => {
        const dt = new Date(s.ts);
        const dateStr = dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
        const modeTag = s.mode === "timer" ? "Timer" : s.mode === "demo" ? "Demo" : "AI Cam";
        return `
          <div class="ex-row">
            <div class="ex-idx done">${s.avgForm}%</div>
            <div class="ex-body">
              <div class="ex-name">${escapeHtml(s.title)}</div>
              <div class="ex-meta tabular-nums">
                <span>${dateStr}</span>
                <span>·</span>
                <span>${s.setsDone} sets · ${s.totalReps} reps</span>
                ${s.durationMin ? `<span>· ${s.durationMin}m</span>` : ""}
              </div>
            </div>
            <span class="meta-tag">${modeTag}</span>
          </div>
        `;
      }).join("")
    : `<p style="margin:6px 0 0;font-size:0.78rem;color:var(--text-muted);line-height:1.45;">No daily sessions logged yet. Start today's Belly-Fat Autopilot workout to track your Mon–Sun streak here.</p>`;

  return `
    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">Mon–Sun Completed</div>
        <div class="kpi-val tabular-nums" style="color:var(--success);">${daysCompletedThisWeek} / 7</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Avg AI Posture</div>
        <div class="kpi-val tabular-nums" style="color:var(--sky);">${avgForm !== null ? `${avgForm}%` : "--"}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Total Reps Done</div>
        <div class="kpi-val tabular-nums">${totalReps}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Sessions Logged</div>
        <div class="kpi-val tabular-nums" style="color:var(--warning);">${totalSessions}</div>
      </div>
    </div>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:10px;">Weekly Zero-Miss Tracker (Mon–Sun)</h3>
      <div style="display:flex;gap:5px;">${weekBadges}</div>
    </section>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:8px;">Completed Sessions</h3>
      <div class="ex-list">${historyHtml}</div>
    </section>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:8px;">Equipment Used</h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${EQUIPMENT_PROFILE.map(eq => `<span class="meta-tag">${escapeHtml(eq)}</span>`).join("")}
      </div>
    </section>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:6px;">On-Device Backup</h3>
      <p style="margin:0 0 12px;font-size:0.75rem;color:var(--text-muted);line-height:1.4;">100% private on your phone. Camera video never leaves your device.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="exportJsonBtn" type="button" class="btn btn-secondary btn-sm">Export JSON</button>
        <button id="resetDataBtn" type="button" class="btn btn-secondary btn-sm" style="color:#fca5a5;">Reset Week</button>
      </div>
    </section>
  `;
}

// =========================================================
// MODALS (GUIDE & QUICK PYRAMID EDITOR)
// =========================================================
function openTripodGuideModal() {
  openModal(`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <h3 style="margin:0;font-size:1rem;font-weight:800;">Daily Blind Autopilot Guide</h3>
      <button id="closeModalBtn" type="button" class="header-pill-btn">Close</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:9px;font-size:0.8rem;color:#cbd5e1;line-height:1.45;">
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#fde68a;">Part 1 · Core Cardio (6 Moves)</strong><br/>
        Claps Under Legs → Same-Side Knee Raises → Knee Lifts w/ Downward Press → Squat w/ Torso Twist → Push-Ups → Pull-Ups.
      </div>
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#86efac;">Part 2 · Dumbbell Strength (5 Moves · 7.5 kg)</strong><br/>
        DB Squats → DB Shoulder Press → DB Romanian Deadlift → DB Bent-Over Rows → DB Bicep Curls.
      </div>
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#ffffff;">Pyramid 20 → 15 → 12 + 45s Auto-Flow</strong><br/>
        Set 1 (20 reps) → 45s rest → Set 2 (15 reps) → 45s rest → Set 3 (12 reps) → 45s gap (with next Avatar preview) → auto-advances through all 11 moves hands-free!
      </div>
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#7dd3fc;">Two Full-Screen Modes</strong><br/>
        <strong>📷 Live AI Camera:</strong> Detects posture, counts only clean reps, runs live timer.<br/>
        <strong>⏱️ Timer + Auto-Count:</strong> No camera needed — counts paced reps aloud with timer & 45s rests.
      </div>
    </div>
  `);
  document.getElementById("closeModalBtn").onclick = closeModal;
}

function openPyramidEditor(exIdx) {
  const dp = state.plan[state.selectedDay];
  const ex = dp.exercises[exIdx];
  if (!ex) return;
  const log = ensureExerciseLog(state.selectedDay, ex);
  const s1 = log.sets[0]?.reps ?? 20;
  const s2 = log.sets[1]?.reps ?? 15;
  const s3 = log.sets[2]?.reps ?? 12;

  openModal(`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
      <h3 style="margin:0;font-size:0.98rem;font-weight:800;">${escapeHtml(ex.name)}</h3>
      <button id="closeModalBtn" type="button" class="header-pill-btn">Close</button>
    </div>
    <p style="margin:0 0 12px;font-size:0.76rem;color:var(--text-muted);line-height:1.4;">${escapeHtml(ex.note)}</p>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
      <div>
        <label class="field-label">Set 1 Reps</label>
        <input id="edS1" class="field-input tabular-nums" type="number" min="1" value="${s1}" />
      </div>
      <div>
        <label class="field-label">Set 2 Reps</label>
        <input id="edS2" class="field-input tabular-nums" type="number" min="1" value="${s2}" />
      </div>
      <div>
        <label class="field-label">Set 3 Reps</label>
        <input id="edS3" class="field-input tabular-nums" type="number" min="1" value="${s3}" />
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
      <div>
        <label class="field-label">Rest (sec)</label>
        <input id="edRest" class="field-input tabular-nums" type="number" min="10" step="5" value="${ex.restSec || 45}" />
      </div>
      <div>
        <label class="field-label">Weight (kg)</label>
        <input id="edKg" class="field-input tabular-nums" type="number" min="0" step="0.5" value="${ex.defaultKg || 0}" />
      </div>
    </div>
    <button id="saveExBtn" type="button" class="btn btn-primary" style="width:100%;margin-top:14px;">Save for All Days (Mon–Sun)</button>
  `);

  document.getElementById("closeModalBtn").onclick = closeModal;
  document.getElementById("saveExBtn").onclick = () => {
    const r1 = Math.max(1, Number(document.getElementById("edS1").value) || 20);
    const r2 = Math.max(1, Number(document.getElementById("edS2").value) || 15);
    const r3 = Math.max(1, Number(document.getElementById("edS3").value) || 12);
    const rest = Math.max(10, Number(document.getElementById("edRest").value) || 45);
    const kg = Math.max(0, Number(document.getElementById("edKg").value) || 0);

    // Apply consistently across Mon–Sun so daily routine stays unified
    DAY_ORDER.forEach(dId => {
      const targetEx = state.plan[dId].exercises[exIdx];
      if (!targetEx) return;
      targetEx.defaultReps = r1;
      targetEx.defaultKg = kg;
      targetEx.restSec = rest;
      targetEx.nextExRestSec = rest;
      targetEx.targetReps = `${r1} → ${r2} → ${r3}`;
      targetEx.progressiveTargets = [{ reps: r1, kg }, { reps: r2, kg }, { reps: r3, kg }];
      if (state.logs[dId] && state.logs[dId][targetEx.id]) {
        const l = state.logs[dId][targetEx.id];
        if (l.sets[0]) { l.sets[0].reps = r1; l.sets[0].kg = kg; }
        if (l.sets[1]) { l.sets[1].reps = r2; l.sets[1].kg = kg; }
        if (l.sets[2]) { l.sets[2].reps = r3; l.sets[2].kg = kg; }
      }
    });
    saveState();
    closeModal();
    render();
    showToast("Saved across Mon–Sun");
  };
}

// =========================================================
// MASTER RENDER & EVENT BINDINGS
// =========================================================
function render() {
  renderChrome();
  const main = document.getElementById("mainContent");
  if (state.activeTab === "train") main.innerHTML = renderTrain();
  else main.innerHTML = renderProgress();
  bindEvents();
}

function bindEvents() {
  if (state.activeTab === "train") {
    const dp = state.plan[state.selectedDay];

    document.getElementById("launchLiveCameraBtn").onclick = () => {
      window.AITrainer.open({
        title: `Daily Belly-Fat Routine (${dp.short})`,
        autoMode: "camera",
        enableBoost: state.enableBoost
      });
    };

    document.getElementById("launchTimerModeBtn").onclick = () => {
      window.AITrainer.open({
        title: `Daily Belly-Fat Routine (${dp.short})`,
        autoMode: "timer",
        enableBoost: state.enableBoost
      });
    };

    document.getElementById("launchDemoModeBtn").onclick = () => {
      window.AITrainer.open({
        title: `Daily Belly-Fat Routine (${dp.short})`,
        autoMode: "demo",
        enableBoost: state.enableBoost
      });
    };

    document.getElementById("toggleBoostOptBtn").onclick = () => {
      state.enableBoost = !state.enableBoost;
      saveState();
      render();
      showToast(state.enableBoost ? "Optional 4th Boost Set enabled" : "Pure 20→15→12 autopilot mode");
    };

    document.querySelectorAll("[data-train-ex]").forEach(btn => {
      btn.onclick = () => {
        window.AITrainer.open({
          title: `Daily Belly-Fat Routine (${dp.short})`,
          startExId: btn.dataset.trainEx,
          enableBoost: state.enableBoost
        });
      };
    });

    document.querySelectorAll("[data-edit-ex]").forEach(el => {
      el.onclick = () => openPyramidEditor(Number(el.dataset.editEx));
    });
  }

  if (state.activeTab === "progress") {
    document.getElementById("exportJsonBtn").onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "formcoach-bellyfat-backup.json";
      a.click();
      showToast("Backup JSON downloaded");
    };
    document.getElementById("resetDataBtn").onclick = () => {
      localStorage.removeItem(STORAGE_KEY);
      state = defaultState();
      saveState();
      render();
      showToast("Weekly logs reset");
    };
  }
}

// =========================================================
// BRIDGE FOR AI TRAINER ENGINE
// =========================================================
window.DailyGuideBridge = {
  getSelectedDay: () => state.selectedDay,
  getDayPlan: (dayId) => state.plan[dayId],
  ensureExerciseLog: (dayId, ex) => ensureExerciseLog(dayId, ex),
  getExerciseTimerSec: (dayId, ex) => ex.durationSec || 30,
  saveFromTrainer: () => saveState(),
  recordSessionSummary: (summary) => {
    state.sessions.push(summary);
    saveState();
  },
  onTrainerClosed: () => {
    saveState();
    render();
  }
};

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    state.activeTab = btn.dataset.tab;
    saveState();
    render();
    document.getElementById("mainContent").scrollTop = 0;
  });
});

document.getElementById("openGuideBtn").addEventListener("click", openTripodGuideModal);
document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});

render();
