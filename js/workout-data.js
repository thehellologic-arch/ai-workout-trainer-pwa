// =========================================================
// FormCoach AI — Standalone Workout Catalog, 7-Day Split & Quick Drills
// =========================================================

export const EQUIPMENT_PROFILE = [
  "Pull-up bar",
  "Lifeline full-body machine",
  "Pair of 7.5 kg dumbbells",
  "Skipping rope",
  "Resistance / stretching band",
  "Yoga mat"
];

export const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const QUICK_DRILLS = [
  {
    id: "drill_tripod_intro",
    title: "Tripod AI Starter",
    subtitle: "2×20 Jumping Jacks + Push-Ups + Plank",
    durationLabel: "~6 min",
    badge: "Best First Test",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "Full-body warm-up — raise hands overhead, only clean reps count." },
      { id: "ex_pu", name: "Push-Ups", kind: "sets_reps", sets: 3, defaultReps: 10, targetReps: "10", restSec: 20, equipment: "Bodyweight", note: "Straight plank line from shoulders to ankles." },
      { id: "ex_pl", name: "Plank Hold", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec", restSec: 20, equipment: "Yoga mat", note: "Neutral spine — timer pauses if hips sag." }
    ]
  },
  {
    id: "drill_upper_pump",
    title: "Upper Body Pump",
    subtitle: "Shoulders + Arms",
    durationLabel: "~10 min",
    badge: "Front View",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "Loosen shoulders and elevate heart rate." },
      { id: "ex_dsp", name: "Dumbbell Shoulder Press", kind: "sets_weighted", sets: 3, defaultReps: 10, defaultKg: 7.5, targetReps: "10", restSec: 45, equipment: "7.5 kg DBs", note: "Press evenly overhead without leaning back." },
      { id: "ex_curl", name: "Dumbbell Bicep Curls", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, targetReps: "12", restSec: 40, equipment: "7.5 kg DBs", note: "Keep elbows pinned to ribs — no torso swing." },
      { id: "ex_latr", name: "Dumbbell Lateral Raises", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, targetReps: "12", restSec: 40, equipment: "7.5 kg DBs", note: "Raise smoothly to shoulder height." }
    ]
  },
  {
    id: "drill_legs_burn",
    title: "Legs & Hinge Burn",
    subtitle: "Lower Body + Core",
    durationLabel: "~12 min",
    badge: "Full Body",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "Warm up ankles, hips, and knees." },
      { id: "ex_sq", name: "Bodyweight Squats", kind: "sets_reps", sets: 3, defaultReps: 15, targetReps: "15", restSec: 45, equipment: "Bodyweight", note: "Drop to parallel with chest proud and knees tracking out." },
      { id: "ex_rdl", name: "Dumbbell Romanian Deadlift", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, targetReps: "12", restSec: 45, equipment: "7.5 kg DBs", note: "Turn sideways — flat back, soft knees, push hips back." },
      { id: "ex_lunge", name: "Reverse Lunges", kind: "sets_reps", sets: 3, defaultReps: 10, targetReps: "10 / leg", restSec: 45, equipment: "Bodyweight", note: "Keep torso upright throughout each lunge." }
    ]
  }
];

export const BASE_WEEK_PLAN = {
  mon: {
    id: "mon", short: "Mon", name: "Monday", focus: "Push + Core",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 clean reps (10s rest) — raise arms all the way overhead." },
      { id: "ex_pu", name: "Push-Ups", kind: "sets_reps", sets: 3, targetReps: "10–12", defaultReps: 12, restSec: 45, equipment: "Bodyweight", note: "Keep core tight and a straight line from shoulders to ankles." },
      { id: "ex_dfp", name: "Dumbbell Floor Press", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Press smoothly from the mat using 7.5 kg dumbbells." },
      { id: "ex_dsp", name: "Dumbbell Shoulder Press", kind: "sets_weighted", sets: 3, targetReps: "10", defaultReps: 10, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Avoid arching lower back; press evenly overhead." },
      { id: "ex_tri", name: "Triceps Extensions", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DB", note: "Keep elbows tucked close to your head." },
      { id: "ex_rc", name: "Reverse Crunches", kind: "sets_reps", sets: 3, targetReps: "15", defaultReps: 15, restSec: 40, equipment: "Yoga mat", note: "Curl hips off mat slowly without swinging." },
      { id: "ex_pl", name: "Plank", kind: "sets_timer", sets: 3, durationSec: 30, targetLabel: "30–45 sec", restSec: 30, equipment: "Yoga mat", note: "Neutral spine, squeeze glutes and abs." }
    ]
  },
  tue: {
    id: "tue", short: "Tue", name: "Tuesday", focus: "Back + Biceps",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 clean reps (10s rest) — warm up shoulders and back." },
      { id: "ex_pull", name: "Pull-Ups (or Band-Assisted)", kind: "sets_reps", sets: 3, targetReps: "6–8", defaultReps: 6, restSec: 60, equipment: "Pull-up bar", note: "Secure bar before use; full stretch at bottom." },
      { id: "ex_row", name: "One-Arm Dumbbell Rows", kind: "sets_weighted", sets: 3, targetReps: "12 / side", defaultReps: 12, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DB", note: "Pull elbow toward hip while keeping torso steady." },
      { id: "ex_lat", name: "Lifeline Machine Row / Pulldown", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 25, restSec: 45, progressiveTargets: [{ reps: 15, kg: 20 }, { reps: 12, kg: 25 }, { reps: 10, kg: 30 }], equipment: "Lifeline machine", note: "Progressive overload — AI offers +5 kg bonus set on clean form." },
      { id: "ex_curl", name: "Dumbbell Curls", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DBs", note: "Pin elbows to ribs; zero torso swing." },
      { id: "ex_hcurl", name: "Hammer Curls", kind: "sets_weighted", sets: 2, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DBs", note: "Neutral grip throughout every rep." },
      { id: "ex_dbug", name: "Dead Bug", kind: "sets_reps", sets: 3, targetReps: "10 / side", defaultReps: 10, restSec: 40, equipment: "Yoga mat", note: "Press lower back flat into the mat." }
    ]
  },
  wed: {
    id: "wed", short: "Wed", name: "Wednesday", focus: "Cardio + Core",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 clean reps (10s rest) — prime calves and shoulders." },
      { id: "ex_skip", name: "Skipping Rope", kind: "sets_timer", sets: 5, durationSec: 60, targetLabel: "1 min round", restSec: 30, equipment: "Skipping rope", note: "Light bouncy hops on balls of your feet." },
      { id: "ex_mc", name: "Mountain Climbers", kind: "sets_reps", sets: 3, targetReps: "20", defaultReps: 20, restSec: 40, equipment: "Yoga mat", note: "Brisk pace while keeping hips level." },
      { id: "ex_bc", name: "Bicycle Crunches", kind: "sets_reps", sets: 3, targetReps: "20", defaultReps: 20, restSec: 40, equipment: "Yoga mat", note: "Controlled twist; don't pull your neck." },
      { id: "ex_lr", name: "Leg Raises", kind: "sets_reps", sets: 3, targetReps: "12", defaultReps: 12, restSec: 40, equipment: "Yoga mat", note: "Lower legs slowly without arching your back." },
      { id: "ex_pl", name: "Plank", kind: "sets_timer", sets: 3, durationSec: 30, targetLabel: "30 sec", restSec: 30, equipment: "Yoga mat", note: "Hold steady breathing and flat hips." }
    ]
  },
  thu: {
    id: "thu", short: "Thu", name: "Thursday", focus: "Legs + Shoulders",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 clean reps (10s rest) — get blood flowing before squats." },
      { id: "ex_sq", name: "Bodyweight Squats", kind: "sets_reps", sets: 3, targetReps: "15", defaultReps: 15, restSec: 45, equipment: "Bodyweight", note: "Full controlled depth, heels flat, knees out." },
      { id: "ex_rdl", name: "Dumbbell Romanian Deadlift", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Hinge at hips with flat back; feel hamstring stretch." },
      { id: "ex_lunge", name: "Reverse Lunges", kind: "sets_reps", sets: 3, targetReps: "10 / leg", defaultReps: 10, restSec: 45, equipment: "Bodyweight", note: "Step back gently with upright torso." },
      { id: "ex_calf", name: "Calf Raises", kind: "sets_reps", sets: 3, targetReps: "20", defaultReps: 20, restSec: 35, equipment: "Bodyweight", note: "Pause briefly at peak height." },
      { id: "ex_latr", name: "Dumbbell Lateral Raises", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DBs", note: "Raise to shoulder height with slight elbow bend." },
      { id: "ex_sp", name: "Shoulder Press", kind: "sets_weighted", sets: 2, targetReps: "10", defaultReps: 10, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Controlled overhead press." },
      { id: "ex_spl", name: "Side Plank (Both Sides)", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec / side", restSec: 25, equipment: "Yoga mat", note: "Keep hips stacked and lifted." }
    ]
  },
  fri: {
    id: "fri", short: "Fri", name: "Friday", focus: "Full Body",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 clean reps (10s rest) — full-body activation." },
      { id: "ex_dsq", name: "Dumbbell Squats", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Hold dumbbells at sides or shoulders." },
      { id: "ex_pu", name: "Push-Ups", kind: "sets_reps", sets: 3, targetReps: "10", defaultReps: 10, restSec: 45, equipment: "Bodyweight", note: "Clean chest-to-floor form." },
      { id: "ex_row", name: "Dumbbell Rows", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Keep torso steady, squeeze shoulder blades." },
      { id: "ex_life", name: "Lifeline Chest Press or Row", kind: "sets_weighted", sets: 3, targetReps: "12", defaultReps: 12, defaultKg: 25, restSec: 45, equipment: "Lifeline machine", note: "Use familiar Lifeline attachments safely." },
      { id: "ex_curl", name: "Dumbbell Curls", kind: "sets_weighted", sets: 2, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DBs", note: "Controlled tempo." },
      { id: "ex_otri", name: "Overhead Triceps Extensions", kind: "sets_weighted", sets: 2, targetReps: "12", defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DB", note: "Full stretch at bottom." },
      { id: "ex_pl", name: "Plank", kind: "sets_timer", sets: 3, durationSec: 30, targetLabel: "30–45 sec", restSec: 30, equipment: "Yoga mat", note: "Brace core firmly." }
    ]
  },
  sat: {
    id: "sat", short: "Sat", name: "Saturday", focus: "Active Conditioning + Mobility",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 clean reps (10s rest) — raise arms all the way overhead." },
      { id: "ex_sq", name: "Bodyweight Squats", kind: "sets_reps", sets: 3, defaultReps: 15, targetReps: "15", restSec: 20, equipment: "Bodyweight", note: "Controlled depth, chest proud, knees tracking over toes." },
      { id: "ex_band", name: "Easy Resistance Band Work", kind: "sets_reps", sets: 2, targetReps: "12", defaultReps: 12, restSec: 20, equipment: "Band", note: "Light band pull-aparts for shoulder health." },
      { id: "ex_mr_yogi", name: "Yogi Squat Hold", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec", restSec: 15, equipment: "Yoga mat", note: "Deep squat hold with upright chest." },
      { id: "ex_mr_pump", name: "Pump Stretch", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec", restSec: 15, equipment: "Yoga mat", note: "Open hamstrings, shoulders, and spine." }
    ]
  },
  sun: {
    id: "sun", short: "Sun", name: "Sunday", focus: "Light Warm-Up + Recovery Flow",
    exercises: [
      { id: "ex_jj", name: "Warm-Up: Jumping Jacks", kind: "sets_reps", sets: 2, defaultReps: 20, targetReps: "20", restSec: 10, equipment: "Bodyweight", note: "2 sets × 20 light warm-up reps (10s rest)." },
      { id: "ex_mr_pump", name: "Pump Stretch", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec", restSec: 15, equipment: "Yoga mat", note: "Gentle morning flow." },
      { id: "ex_mr_yogi", name: "Yogi Squat", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec", restSec: 15, equipment: "Yoga mat", note: "Relax hips and breathe steadily." },
      { id: "ex_mr_wipers", name: "Windshield Wipers", kind: "sets_timer", sets: 2, durationSec: 30, targetLabel: "30 sec", restSec: 15, equipment: "Yoga mat", note: "Gentle lower-back mobility." }
    ]
  }
};

// Complete library of AI-supported movements for instant single-move training
export const EXERCISE_LIBRARY = [
  { id: "ex_jj", name: "Jumping Jacks", muscle: "Warm-Up · Cardio", kind: "sets_reps", sets: 2, defaultReps: 20, restSec: 25, equipment: "Bodyweight", note: "Reach both hands overhead and jump feet wide." },
  { id: "ex_pu", name: "Push-Ups", muscle: "Chest · Triceps · Core", kind: "sets_reps", sets: 3, defaultReps: 12, restSec: 45, equipment: "Bodyweight", note: "Straight plank body line — AI detects hip sag & depth." },
  { id: "ex_sq", name: "Bodyweight Squats", muscle: "Quads · Glutes", kind: "sets_reps", sets: 3, defaultReps: 15, restSec: 45, equipment: "Bodyweight", note: "AI tracks knee valgus, squat depth, and upright chest." },
  { id: "ex_pl", name: "Plank Hold", muscle: "Core Stability", kind: "sets_timer", sets: 3, durationSec: 30, restSec: 35, equipment: "Yoga mat", note: "Active hold timer pauses automatically if hips drop." },
  { id: "ex_dsp", name: "Dumbbell Shoulder Press", muscle: "Shoulders · Triceps", kind: "sets_weighted", sets: 3, defaultReps: 10, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Tracks overhead lockout and left/right arm symmetry." },
  { id: "ex_curl", name: "Dumbbell Bicep Curls", muscle: "Biceps", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DBs", note: "Counts full curls and warns if your torso swings." },
  { id: "ex_latr", name: "Dumbbell Lateral Raises", muscle: "Side Delts", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DBs", note: "Stops you from shrugging or raising past 90°." },
  { id: "ex_rdl", name: "Dumbbell Romanian Deadlift", muscle: "Hamstrings · Glutes", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, restSec: 50, equipment: "7.5 kg DBs", note: "Monitors hip hinge angle and guards against knee squatting." },
  { id: "ex_lunge", name: "Reverse Lunges", muscle: "Legs · Balance", kind: "sets_reps", sets: 3, defaultReps: 10, restSec: 45, equipment: "Bodyweight", note: "Checks lunge knee bend and upright torso alignment." },
  { id: "ex_row", name: "Dumbbell Rows", muscle: "Upper Back", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, restSec: 45, equipment: "7.5 kg DBs", note: "Tracks pulling range of motion at 45° side angle." },
  { id: "ex_lat", name: "Lifeline Machine Row / Pulldown", muscle: "Back · Lats", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 25, restSec: 60, equipment: "Lifeline machine", note: "Progressive overload sets with +5 kg AI boost prompt." },
  { id: "ex_tri", name: "Overhead Triceps Extensions", muscle: "Triceps", kind: "sets_weighted", sets: 3, defaultReps: 12, defaultKg: 7.5, restSec: 40, equipment: "7.5 kg DB", note: "Tracks full overhead elbow lockout." },
  { id: "ex_pull", name: "Pull-Ups", muscle: "Back · Biceps", kind: "sets_reps", sets: 3, defaultReps: 6, restSec: 75, equipment: "Pull-up bar", note: "Tracks vertical pull range from hang to bar." },
  { id: "ex_skip", name: "Skipping Rope", muscle: "Cardio · Calves", kind: "sets_timer", sets: 5, durationSec: 60, restSec: 45, equipment: "Skipping rope", note: "Counts live jump cadence during 60s rounds." },
  { id: "ex_mc", name: "Mountain Climbers", muscle: "Core · Conditioning", kind: "sets_reps", sets: 3, defaultReps: 20, restSec: 40, equipment: "Yoga mat", note: "Alternating knee-drive rep tracking on your mat." },
  { id: "ex_rc", name: "Reverse Crunches", muscle: "Lower Abs", kind: "sets_reps", sets: 3, defaultReps: 15, restSec: 40, equipment: "Yoga mat", note: "Hip flexion tracking for slow controlled reps." },
  { id: "ex_mr_yogi", name: "Yogi Squat Mobility", muscle: "Hips · Ankles", kind: "sets_timer", sets: 3, durationSec: 30, restSec: 20, equipment: "Yoga mat", note: "Deep mobility hold with animated posture demo." }
];
