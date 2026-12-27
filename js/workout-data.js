// =========================================================
// FormCoach AI — Daily Belly-Fat Reduction Routine (Mon–Sun)
// Simplified 2-Part Autopilot Program:
//   Part 1: Core Cardio (6 exercises)
//   Part 2: Dumbbell Strength (5 exercises @ 7.5 kg)
// Every exercise: 3 pyramid sets (20 → 15 → 12 reps), 45s rest
// & 45s transition gap between exercises.
// =========================================================

export const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const DAY_LABELS = {
  mon: { short: "Mon", name: "Monday" },
  tue: { short: "Tue", name: "Tuesday" },
  wed: { short: "Wed", name: "Wednesday" },
  thu: { short: "Thu", name: "Thursday" },
  fri: { short: "Fri", name: "Friday" },
  sat: { short: "Sat", name: "Saturday" },
  sun: { short: "Sun", name: "Sunday" }
};

export const PYRAMID_SETS = [20, 15, 12];
export const REST_BETWEEN_SETS_SEC = 45;
export const REST_BETWEEN_EXERCISES_SEC = 45;

export const EQUIPMENT_PROFILE = [
  "Bodyweight (Core Cardio)",
  "Pull-up bar",
  "Pair of 7.5 kg dumbbells",
  "Yoga mat"
];

function makePyramidTargets(repsArr = PYRAMID_SETS, kg = 0) {
  return repsArr.map(reps => ({ reps, kg }));
}

export const DAILY_BELLY_FAT_EXERCISES = [
  // =======================================================
  // PART 1: CORE CARDIO (6 Exercises — Belly Fat Torch)
  // =======================================================
  {
    id: "ex_clap_under",
    section: "cardio",
    sectionLabel: "Part 1 · Core Cardio",
    name: "Claps Under the Legs",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 20,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 0),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 1.4,
    equipment: "Bodyweight",
    note: "Stand tall, lift knee high above waist and clap both hands underneath your thigh. Alternate legs."
  },
  {
    id: "ex_same_side_knee",
    section: "cardio",
    sectionLabel: "Part 1 · Core Cardio",
    name: "Same-Side Knee Raises",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 20,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 0),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 1.5,
    equipment: "Bodyweight",
    note: "Hands by ears, drive your knee out to the side and crunch your same-side elbow down to target side belly fat."
  },
  {
    id: "ex_knee_press",
    section: "cardio",
    sectionLabel: "Part 1 · Core Cardio",
    name: "Knee Lifts with Downward Press",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 20,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 0),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 1.5,
    equipment: "Bodyweight",
    note: "Reach arms overhead, then pull both hands firmly downward as you drive your knee high and crunch your abs."
  },
  {
    id: "ex_squat_twist",
    section: "cardio",
    sectionLabel: "Part 1 · Core Cardio",
    name: "Squat with Torso Twist",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 20,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 0),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.4,
    equipment: "Bodyweight",
    note: "Drop into a full squat, stand tall and twist your opposite elbow across to your raised knee."
  },
  {
    id: "ex_pu",
    section: "cardio",
    sectionLabel: "Part 1 · Core Cardio",
    name: "Push-Ups",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 20,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 0),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.2,
    equipment: "Bodyweight",
    note: "Straight plank line from shoulders to ankles — brace abs tight on every rep."
  },
  {
    id: "ex_pull",
    section: "cardio",
    sectionLabel: "Part 1 · Core Cardio",
    name: "Pull-Ups (or Band-Assisted)",
    kind: "sets_reps",
    sets: 3,
    defaultReps: 20,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 0),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.8,
    equipment: "Pull-up bar",
    note: "Full stretch at bottom, drive chest toward bar. Use resistance band assist if needed to hit your pyramid reps."
  },

  // =======================================================
  // PART 2: DUMBBELL STRENGTH (5 Exercises · 7.5 kg DBs)
  // =======================================================
  {
    id: "ex_dsq",
    section: "strength",
    sectionLabel: "Part 2 · Dumbbell Strength",
    name: "Dumbbell Squats",
    kind: "sets_weighted",
    sets: 3,
    defaultReps: 20,
    defaultKg: 7.5,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 7.5),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.5,
    equipment: "7.5 kg DBs",
    note: "Hold 7.5 kg dumbbells at your sides, keep chest proud, knees tracking over toes, and drop to parallel."
  },
  {
    id: "ex_dsp",
    section: "strength",
    sectionLabel: "Part 2 · Dumbbell Strength",
    name: "Dumbbell Shoulder Press",
    kind: "sets_weighted",
    sets: 3,
    defaultReps: 20,
    defaultKg: 7.5,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 7.5),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.3,
    equipment: "7.5 kg DBs",
    note: "Brace your core tight so your lower back doesn't arch; press both dumbbells evenly overhead."
  },
  {
    id: "ex_rdl",
    section: "strength",
    sectionLabel: "Part 2 · Dumbbell Strength",
    name: "Dumbbell Romanian Deadlift",
    kind: "sets_weighted",
    sets: 3,
    defaultReps: 20,
    defaultKg: 7.5,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 7.5),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.6,
    equipment: "7.5 kg DBs",
    note: "Turn sideways — soft knees, flat neutral spine, push hips back to torch hamstrings and glutes."
  },
  {
    id: "ex_row",
    section: "strength",
    sectionLabel: "Part 2 · Dumbbell Strength",
    name: "Dumbbell Bent-Over Rows",
    kind: "sets_weighted",
    sets: 3,
    defaultReps: 20,
    defaultKg: 7.5,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 7.5),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.2,
    equipment: "7.5 kg DBs",
    note: "Hinge forward with a flat back, pull elbows straight toward hips, and squeeze your shoulder blades."
  },
  {
    id: "ex_curl",
    section: "strength",
    sectionLabel: "Part 2 · Dumbbell Strength",
    name: "Dumbbell Bicep Curls",
    kind: "sets_weighted",
    sets: 3,
    defaultReps: 20,
    defaultKg: 7.5,
    targetReps: "20 → 15 → 12",
    progressiveTargets: makePyramidTargets([20, 15, 12], 7.5),
    restSec: REST_BETWEEN_SETS_SEC,
    nextExRestSec: REST_BETWEEN_EXERCISES_SEC,
    paceSecPerRep: 2.2,
    equipment: "7.5 kg DBs",
    note: "Pin elbows at your ribs, zero torso swing, and lower slowly under control."
  }
];

export function buildDailyPlanForAllDays() {
  const plan = {};
  for (const d of DAY_ORDER) {
    plan[d] = {
      id: d,
      short: DAY_LABELS[d].short,
      name: DAY_LABELS[d].name,
      focus: "Belly Fat · Core Cardio + Dumbbell Strength",
      exercises: JSON.parse(JSON.stringify(DAILY_BELLY_FAT_EXERCISES))
    };
  }
  return plan;
}
