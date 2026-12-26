// =========================================================
// FormCoach AI — Standalone App Controller & State Store
// =========================================================

import { BASE_WEEK_PLAN, DAY_ORDER, EQUIPMENT_PROFILE, EXERCISE_LIBRARY, QUICK_DRILLS } from "./workout-data.js";
import { getExerciseProfile } from "./exercise-rules.js";
import "./trainer-controller.js";

const STORAGE_KEY = "formcoach_ai_pwa_v1";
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
    full_front: "Front View",
    upper_front: "Front · Upper",
    side_standing: "Side View",
    side_mat: "Mat · Side",
    activity: "Camera Active"
  };
  return map[framing] || "Front View";
}

function defaultState() {
  return {
    selectedDay: getTodayId(),
    activeTab: "train", // train | library | progress
    libFilter: "all",
    plan: deepClone(BASE_WEEK_PLAN),
    logs: {}, // dayId -> { exId -> { status, aiFormScore, sets: [{ done, reps, kg, isBoost, formScore }] } }
    sessions: [] // [{ title, mode, setsDone, totalReps, boostSetsDone, avgForm, ts }]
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
      plan: parsed.plan || deepClone(BASE_WEEK_PLAN),
      logs: parsed.logs || {},
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
    };
    st.selectedDay = getTodayId();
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
        reps: prog ? prog.reps : (ex.defaultReps || 12),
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
// RENDER HEADER & CHROME
// =========================================================
function renderChrome() {
  const dp = state.plan[state.selectedDay];
  const todayId = getTodayId();
  document.getElementById("headerSub").textContent = `${dp.name}${state.selectedDay === todayId ? " (Today)" : ""} · ${dp.focus}`;

  const strip = document.getElementById("dayStrip");
  strip.classList.toggle("hidden", state.activeTab !== "train");

  if (state.activeTab === "train") {
    strip.innerHTML = DAY_ORDER.map(dayId => {
      const p = state.plan[dayId];
      const st = getDayStats(dayId);
      const isAct = dayId === state.selectedDay;
      const isToday = dayId === todayId;
      const dotCls = st.pct === 100 ? "done" : (st.done > 0 ? "partial" : "");
      return `
        <button type="button" data-day="${dayId}" class="day-pill ${isAct ? "active" : ""} ${isToday ? "today" : ""}">
          <span>${p.short}${isToday && !isAct ? "•" : ""}</span>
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
// TAB 1: TRAIN (CAMERA-FIRST WORKOUT STUDIO)
// =========================================================
function renderTrain() {
  const dp = state.plan[state.selectedDay];
  const stats = getDayStats(state.selectedDay);
  const dayLogs = state.logs[state.selectedDay] || {};

  const exRows = dp.exercises.map((ex, idx) => {
    const log = dayLogs[ex.id];
    const isDone = log?.status === "done";
    const profile = getExerciseProfile(ex);
    const hasBoost = log?.sets?.some(s => s.isBoost && s.done);
    const targetTxt = ex.kind === "sets_weighted"
      ? `${ex.sets}×${ex.targetReps || ex.defaultReps} @ ${ex.defaultKg}kg`
      : ex.kind === "sets_reps"
      ? `${ex.sets}×${ex.targetReps || ex.defaultReps}`
      : `${ex.sets}×${ex.durationSec || 30}s`;

    return `
      <div class="ex-row">
        <div class="ex-idx ${isDone ? "done" : ""}">${isDone ? "✓" : idx + 1}</div>
        <div class="ex-body" data-edit-ex="${idx}">
          <div class="ex-name">${escapeHtml(ex.name)}</div>
          <div class="ex-meta tabular-nums">
            <span>${targetTxt}</span>
            <span>·</span>
            <span class="framing-tag">${framingLabel(profile.framing)}</span>
            ${typeof log?.aiFormScore === "number" ? `<span style="color:#4ade80;font-weight:700;">${log.aiFormScore}% form</span>` : ""}
            ${hasBoost ? `<span style="color:#fbbf24;font-weight:700;">🔥 Boost</span>` : ""}
          </div>
        </div>
        <button type="button" data-train-ex="${ex.id}" class="ex-launch-btn">📷 Start</button>
      </div>
    `;
  }).join("");

  const drillsHtml = QUICK_DRILLS.map(dr => `
    <button type="button" data-drill="${dr.id}" class="drill-card">
      <div>
        <div class="drill-badge">${escapeHtml(dr.badge)} · ${escapeHtml(dr.durationLabel)}</div>
        <div class="drill-name">${escapeHtml(dr.title)}</div>
        <div class="drill-sub">${escapeHtml(dr.subtitle)}</div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:#93c5fd;">Launch Split-Screen →</div>
    </button>
  `).join("");

  return `
    <section class="hero-card">
      <div class="hero-eyebrow">${dp.name} Split · On-Device Vision</div>
      <h2 class="hero-title">${escapeHtml(dp.focus)}</h2>
      <p class="hero-desc">Put your phone on a tripod and open the front camera. FormCoach AI detects your full body, guides your warm-up, corrects posture live on the split screen, counts reps, and pushes bonus heavy sets.</p>
      <div class="hero-stats">
        <span class="meta-tag tabular-nums">${dp.exercises.length} exercises</span>
        <span class="meta-tag ${stats.done > 0 ? "good" : ""} tabular-nums">${stats.done}/${stats.total} completed</span>
        <span class="meta-tag warm">Hands-Free Voice + Gestures</span>
      </div>
      <div class="hero-actions">
        <button id="launchLiveCameraBtn" type="button" class="btn btn-primary">
          📷 Start Live Front-Camera Session
        </button>
        <button id="launchDemoModeBtn" type="button" class="btn btn-secondary">
          ⚡ Preview Interactive Demo Mode
        </button>
      </div>
    </section>

    <div class="section-head">
      <h3 class="section-title">Quick AI Camera Drills</h3>
      <span style="font-size:0.72rem;color:var(--text-muted);">Tap to launch</span>
    </div>
    <div class="drills-row no-scrollbar">${drillsHtml}</div>

    <section class="card">
      <div class="section-head" style="margin-bottom:10px;">
        <h3 class="section-title">${dp.name} Guided Queue</h3>
        <button id="addExBtn" type="button" class="btn btn-secondary btn-sm">+ Add Move</button>
      </div>
      <div class="ex-list">${exRows}</div>
    </section>
  `;
}

// =========================================================
// TAB 2: LIBRARY (ALL AI-TRACKED MOVES)
// =========================================================
function renderLibrary() {
  const filters = [
    { id: "all", label: "All Moves" },
    { id: "front", label: "Front View" },
    { id: "side", label: "Side View" },
    { id: "mat", label: "Mat Floor" },
    { id: "db", label: "Dumbbells" },
    { id: "bw", label: "Bodyweight" }
  ];

  const items = EXERCISE_LIBRARY.filter(ex => {
    const prof = getExerciseProfile(ex);
    if (state.libFilter === "front") return prof.framing === "full_front" || prof.framing === "upper_front";
    if (state.libFilter === "side") return prof.framing === "side_standing";
    if (state.libFilter === "mat") return prof.framing === "side_mat";
    if (state.libFilter === "db") return (ex.equipment || "").toLowerCase().includes("db");
    if (state.libFilter === "bw") return (ex.equipment || "").toLowerCase().includes("bodyweight");
    return true;
  });

  return `
    <div class="section-head">
      <div>
        <h2 class="section-title" style="font-size:1.05rem;">AI-Tracked Movement Library</h2>
        <p style="margin:3px 0 0;font-size:0.75rem;color:var(--text-muted);">Pick any exercise to train solo with live posture guides & rep counting.</p>
      </div>
    </div>

    <div class="chip-row no-scrollbar">
      ${filters.map(f => `
        <button type="button" data-libfilter="${f.id}" class="filter-chip ${state.libFilter === f.id ? "active" : ""}">${f.label}</button>
      `).join("")}
    </div>

    <div style="display:flex;flex-direction:column;gap:10px;">
      ${items.map(ex => {
        const prof = getExerciseProfile(ex);
        return `
          <article class="lib-card">
            <div class="lib-card-top">
              <div style="min-width:0;">
                <div style="font-size:0.9rem;font-weight:700;">${escapeHtml(ex.name)}</div>
                <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(ex.muscle)} · ${escapeHtml(ex.equipment)}</div>
              </div>
              <span class="framing-tag">${framingLabel(prof.framing)}</span>
            </div>
            <p style="margin:0;font-size:0.76rem;line-height:1.4;color:#cbd5e1;">${escapeHtml(ex.note)}</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${prof.targetCues.map(c => `<span class="meta-tag" style="font-size:0.66rem;padding:3px 7px;">✓ ${escapeHtml(c)}</span>`).join("")}
            </div>
            <div style="display:flex;gap:8px;margin-top:2px;">
              <button type="button" data-lib-train="${ex.id}" data-lib-mode="camera" class="btn btn-primary btn-sm" style="flex:1;">📷 Train with Camera</button>
              <button type="button" data-lib-train="${ex.id}" data-lib-mode="demo" class="btn btn-secondary btn-sm">⚡ Demo</button>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

// =========================================================
// TAB 3: PROGRESS & AI FORM ANALYTICS
// =========================================================
function renderProgress() {
  const totalSessions = state.sessions.length;
  const totalReps = state.sessions.reduce((acc, s) => acc + (s.totalReps || 0), 0);
  const totalBoosts = state.sessions.reduce((acc, s) => acc + (s.boostSetsDone || 0), 0);
  const avgForm = totalSessions
    ? Math.round(state.sessions.reduce((acc, s) => acc + (s.avgForm || 90), 0) / totalSessions)
    : null;

  const historyHtml = state.sessions.length
    ? state.sessions.slice().reverse().slice(0, 12).map(s => {
        const dt = new Date(s.ts);
        const dateStr = dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
        return `
          <div class="ex-row">
            <div class="ex-idx done">${s.avgForm}%</div>
            <div class="ex-body">
              <div class="ex-name">${escapeHtml(s.title)}</div>
              <div class="ex-meta tabular-nums">
                <span>${dateStr}</span>
                <span>·</span>
                <span>${s.setsDone} sets · ${s.totalReps} reps</span>
                ${s.boostSetsDone > 0 ? `<span style="color:#fbbf24;font-weight:700;">· 🔥${s.boostSetsDone} Boost</span>` : ""}
              </div>
            </div>
            <span class="meta-tag">${s.mode === "demo" ? "Demo" : "Camera"}</span>
          </div>
        `;
      }).join("")
    : `<p style="margin:6px 0 0;font-size:0.78rem;color:var(--text-muted);line-height:1.45;">No AI camera sessions logged yet. Start a live front-camera workout or run Interactive Demo Mode on the Train tab to see your posture scores and bonus overload sets here.</p>`;

  return `
    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">Avg AI Posture</div>
        <div class="kpi-val tabular-nums" style="color:var(--success);">${avgForm !== null ? `${avgForm}%` : "--"}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Boost Sets Won</div>
        <div class="kpi-val tabular-nums" style="color:var(--warning);">🔥 ${totalBoosts}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">AI-Counted Reps</div>
        <div class="kpi-val tabular-nums" style="color:var(--sky);">${totalReps}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Sessions Logged</div>
        <div class="kpi-val tabular-nums">${totalSessions}</div>
      </div>
    </div>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:8px;">Recent AI Trainer Sessions</h3>
      <div class="ex-list">${historyHtml}</div>
    </section>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:8px;">Home Equipment Profile</h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${EQUIPMENT_PROFILE.map(eq => `<span class="meta-tag">${escapeHtml(eq)}</span>`).join("")}
      </div>
    </section>

    <section class="card">
      <h3 class="section-title" style="margin-bottom:6px;">On-Device Data & Backup</h3>
      <p style="margin:0 0 12px;font-size:0.75rem;color:var(--text-muted);line-height:1.4;">All workout logs stay privately on your phone. Camera video is processed 100% on-device and never uploaded.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="exportJsonBtn" type="button" class="btn btn-secondary btn-sm">Export JSON</button>
        <button id="resetDataBtn" type="button" class="btn btn-secondary btn-sm" style="color:#fca5a5;">Reset Data</button>
      </div>
    </section>
  `;
}

// =========================================================
// EXERCISE EDITOR MODAL & TRIPOD GUIDE MODAL
// =========================================================
function openTripodGuideModal() {
  openModal(`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <h3 style="margin:0;font-size:1rem;font-weight:800;">Tripod & Hands-Free Setup</h3>
      <button id="closeModalBtn" type="button" class="header-pill-btn">Close</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;font-size:0.8rem;color:#cbd5e1;line-height:1.45;">
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#ffffff;">1. Place Phone 2–2.5m Away</strong><br/>
        Prop your iPhone vertically in a tripod at waist-to-chest height using the front camera.
      </div>
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#ffffff;">2. Auto Body Calibration</strong><br/>
        Step into view until Head, Torso, and Legs turn green — the AI announces <em>"Okay, now let's get started!"</em> automatically.
      </div>
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#ffffff;">3. Split-Screen Coaching</strong><br/>
        Upper half shows the ideal Avatar + glowing green posture-fix guides. Lower half mirrors you with live joint tracking & rep counts.
      </div>
      <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
        <strong style="color:#ffffff;">4. Hands-Free Raise-Hand Control</strong><br/>
        During Rest or a <strong>🔥 Bonus Overload Boost</strong> prompt, hold either hand overhead for 1.2s to accept or skip without walking to your phone.
      </div>
    </div>
  `);
  document.getElementById("closeModalBtn").onclick = closeModal;
}

function openExerciseEditor(existingIdx) {
  const dp = state.plan[state.selectedDay];
  const isEdit = existingIdx !== null && existingIdx !== undefined;
  const ex = isEdit ? dp.exercises[existingIdx] : {
    id: `ex_custom_${Date.now()}`,
    name: "",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 12,
    defaultKg: 7.5,
    durationSec: 30,
    restSec: 45,
    equipment: "Bodyweight",
    note: ""
  };

  openModal(`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
      <h3 style="margin:0;font-size:1rem;font-weight:800;">${isEdit ? "Edit Exercise" : "Add Exercise"} (${dp.short})</h3>
      <button id="closeModalBtn" type="button" class="header-pill-btn">Cancel</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div>
        <label class="field-label">Exercise Name</label>
        <input id="edName" class="field-input" type="text" value="${escapeHtml(ex.name)}" placeholder="e.g. Dumbbell Squats" />
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div>
          <label class="field-label">Tracking Type</label>
          <select id="edKind" class="field-input">
            <option value="sets_reps" ${ex.kind === "sets_reps" ? "selected" : ""}>Sets + Reps</option>
            <option value="sets_weighted" ${ex.kind === "sets_weighted" ? "selected" : ""}>Weighted (kg)</option>
            <option value="sets_timer" ${ex.kind === "sets_timer" ? "selected" : ""}>Timed Hold</option>
          </select>
        </div>
        <div>
          <label class="field-label">Sets</label>
          <input id="edSets" class="field-input tabular-nums" type="number" min="1" max="10" value="${ex.sets}" />
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
        <div>
          <label class="field-label">Reps</label>
          <input id="edReps" class="field-input tabular-nums" type="number" min="1" value="${ex.defaultReps || 12}" />
        </div>
        <div>
          <label class="field-label">Weight (kg)</label>
          <input id="edKg" class="field-input tabular-nums" type="number" min="0" step="0.5" value="${ex.defaultKg || 0}" />
        </div>
        <div>
          <label class="field-label">Timer (s)</label>
          <input id="edSec" class="field-input tabular-nums" type="number" min="10" step="5" value="${ex.durationSec || 30}" />
        </div>
      </div>
      <div>
        <label class="field-label">Equipment</label>
        <input id="edEquip" class="field-input" type="text" value="${escapeHtml(ex.equipment)}" placeholder="Bodyweight / 7.5 kg DBs" />
      </div>
      <div style="display:flex;gap:8px;margin-top:4px;">
        <button id="saveExBtn" type="button" class="btn btn-primary" style="flex:1;">Save</button>
        ${isEdit && dp.exercises.length > 1 ? `<button id="delExBtn" type="button" class="btn btn-secondary" style="color:#fca5a5;">Delete</button>` : ""}
      </div>
    </div>
  `);

  document.getElementById("closeModalBtn").onclick = closeModal;
  document.getElementById("saveExBtn").onclick = () => {
    const name = document.getElementById("edName").value.trim();
    if (!name) { showToast("Enter an exercise name"); return; }
    const kind = document.getElementById("edKind").value;
    const sets = Math.max(1, Math.min(10, Number(document.getElementById("edSets").value) || 3));
    const defaultReps = Math.max(1, Number(document.getElementById("edReps").value) || 12);
    const defaultKg = Math.max(0, Number(document.getElementById("edKg").value) || 0);
    const durationSec = Math.max(10, Number(document.getElementById("edSec").value) || 30);
    const equipment = document.getElementById("edEquip").value.trim() || "Bodyweight";

    const updated = {
      ...ex,
      name, kind, sets, defaultReps, targetReps: String(defaultReps), defaultKg, durationSec, equipment
    };
    if (isEdit) dp.exercises[existingIdx] = updated;
    else dp.exercises.push(updated);
    if (state.logs[state.selectedDay]) delete state.logs[state.selectedDay][updated.id];
    saveState();
    closeModal();
    render();
    showToast(isEdit ? "Exercise updated" : "Exercise added");
  };

  const delBtn = document.getElementById("delExBtn");
  if (delBtn) {
    delBtn.onclick = () => {
      dp.exercises.splice(existingIdx, 1);
      saveState();
      closeModal();
      render();
      showToast("Exercise removed");
    };
  }
}

// =========================================================
// MASTER RENDER & EVENT BINDINGS
// =========================================================
function render() {
  renderChrome();
  const main = document.getElementById("mainContent");
  if (state.activeTab === "train") main.innerHTML = renderTrain();
  else if (state.activeTab === "library") main.innerHTML = renderLibrary();
  else main.innerHTML = renderProgress();
  bindEvents();
}

function bindEvents() {
  if (state.activeTab === "train") {
    const dp = state.plan[state.selectedDay];

    document.getElementById("launchLiveCameraBtn").onclick = () => {
      window.AITrainer.open({ title: `${dp.name} · ${dp.focus}`, autoMode: "camera" });
    };

    document.getElementById("launchDemoModeBtn").onclick = () => {
      window.AITrainer.open({ title: `${dp.name} · ${dp.focus}`, autoMode: "demo" });
    };

    document.getElementById("addExBtn").onclick = () => openExerciseEditor(null);

    document.querySelectorAll("[data-drill]").forEach(btn => {
      btn.onclick = () => {
        const drill = QUICK_DRILLS.find(d => d.id === btn.dataset.drill);
        if (!drill) return;
        window.AITrainer.open({
          title: drill.title,
          subtitle: drill.subtitle,
          exercises: deepClone(drill.exercises)
        });
      };
    });

    document.querySelectorAll("[data-train-ex]").forEach(btn => {
      btn.onclick = () => {
        window.AITrainer.open({
          title: `${dp.name} · ${dp.focus}`,
          startExId: btn.dataset.trainEx
        });
      };
    });

    document.querySelectorAll("[data-edit-ex]").forEach(el => {
      el.onclick = () => openExerciseEditor(Number(el.dataset.editEx));
    });
  }

  if (state.activeTab === "library") {
    document.querySelectorAll("[data-libfilter]").forEach(btn => {
      btn.onclick = () => {
        state.libFilter = btn.dataset.libfilter;
        render();
      };
    });
    document.querySelectorAll("[data-lib-train]").forEach(btn => {
      btn.onclick = () => {
        const ex = EXERCISE_LIBRARY.find(e => e.id === btn.dataset.libTrain);
        if (!ex) return;
        window.AITrainer.open({
          title: ex.name,
          subtitle: ex.muscle,
          exercises: [deepClone(ex)],
          autoMode: btn.dataset.libMode
        });
      };
    });
  }

  if (state.activeTab === "progress") {
    document.getElementById("exportJsonBtn").onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "formcoach-ai-backup.json";
      a.click();
      showToast("Backup JSON downloaded");
    };
    document.getElementById("resetDataBtn").onclick = () => {
      localStorage.removeItem(STORAGE_KEY);
      state = defaultState();
      saveState();
      render();
      showToast("All workout data cleared");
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

// Global navigation & modal bindings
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
