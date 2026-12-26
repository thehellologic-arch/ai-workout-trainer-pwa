// =========================================================
// Adaptive Progressive Overload & Boost Set Engine
// Evaluates set completion + form quality + home equipment
// =========================================================

export function evaluateBoostOffer(ex, exerciseLog, avgFormScore) {
  if (!ex || !exerciseLog) return null;

  const totalSets = exerciseLog.sets.length;
  // Don't offer boost on 1-set warm-ups or already-boosted exercises or walks
  if (totalSets < 2) return null;
  if (exerciseLog.sets.some(s => s.isBoost)) return null;
  if (["ex_walk", "ex_restwalk", "ex_review", "ex_str", "ex_mob"].includes(ex.id)) return null;

  // Trigger boost if user completed planned sets with strong form (>= 75%)
  if (avgFormScore < 75) return null;

  const lastSet = exerciseLog.sets[totalSets - 1] || {};
  const curKg = Number(lastSet.kg || ex.defaultKg || 0);
  const curReps = Number(lastSet.reps || ex.defaultReps || 10);
  const equip = (ex.equipment || "").toLowerCase();

  let suggestedKg = curKg;
  let suggestedReps = curReps;
  let suggestedSec = ex.durationSec || 30;
  let headline = `Bonus Set #${totalSets + 1} — Heavy Overload!`;
  let detail = "";
  let voice = "";

  if (ex.kind === "sets_weighted") {
    if (equip.includes("lifeline")) {
      suggestedKg = curKg + 5;
      suggestedReps = Math.max(6, curReps - 2);
      detail = `Increase pin to ${suggestedKg} kg for ${suggestedReps} controlled reps.`;
      voice = `Awesome! You crushed all ${totalSets} sets with ${Math.round(avgFormScore)} percent form. Now go for one extra heavy set at ${suggestedKg} kilograms for ${suggestedReps} reps! Raise your hand or tap to accept!`;
    } else {
      suggestedKg = curKg > 0 ? +(curKg + 2.5).toFixed(1) : 7.5;
      suggestedReps = curReps + 2;
      detail = `Go heavier (+2.5 kg if available) or push ${suggestedReps} slow-tempo reps at ${curKg} kg.`;
      voice = `Strong work! You nailed ${totalSets} clean sets with ${Math.round(avgFormScore)} percent form. Ready for one extra boost set? Grab heavier weight or push ${suggestedReps} slow reps! Raise your hand or tap to go!`;
    }
  } else if (ex.kind === "sets_reps") {
    suggestedReps = curReps + 3;
    detail = `Push 1 bonus finisher set of ${suggestedReps} clean reps to maximize overload.`;
    voice = `You crushed all ${totalSets} sets with ${Math.round(avgFormScore)} percent form! Now go for one extra boost set of ${suggestedReps} reps! Raise your hand or tap to accept!`;
  } else {
    suggestedSec = (ex.durationSec || 30) + 10;
    detail = `One bonus ${suggestedSec}-second finisher set to push your endurance.`;
    voice = `Great consistency across ${totalSets} sets! Go for one extra ${suggestedSec}-second boost set! Raise your hand or tap to accept!`;
  }

  return {
    setNumber: totalSets + 1,
    suggestedKg,
    suggestedReps,
    suggestedSec,
    avgFormScore: Math.round(avgFormScore),
    headline,
    detail,
    voice
  };
}
