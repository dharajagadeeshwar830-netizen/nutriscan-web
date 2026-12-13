export type HealthProfile =
  | "General Wellness (Standard)"
  | "Diabetes / Low Sugar"
  | "Hypertension / Low Sodium"
  | "High Protein / Fitness";

export interface ExtractedNutrition {
  productName: string;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  totalFat: number;
  sugars: number;
  sodium: number;
  protein: number;
  fiber: number;
}

export interface InsightItem {
  type: "warning" | "positive";
  title: string;
  badge: string;
  description: string;
}

export interface BreakdownItem {
  label: string;
  delta: number;
  reason: string;
}

export interface ScanResult extends ExtractedNutrition {
  profile: HealthProfile;
  score: number;
  verdictLabel: string;
  insights: InsightItem[];
  breakdown: BreakdownItem[];
}

export function analyzeNutrition(
  raw: ExtractedNutrition,
  profile: HealthProfile
): ScanResult {
  let score = 100;
  const insights: InsightItem[] = [];
  const breakdown: BreakdownItem[] = [
    { label: "Base Wellness Score", delta: 100, reason: "Starting baseline" },
  ];

  const sugarDv = Math.round((raw.sugars / 50) * 100);
  const sodiumDv = Math.round((raw.sodium / 2300) * 100);

  // 1. Sugar evaluation (stricter under Diabetes profile)
  const highSugarLimit = profile === "Diabetes / Low Sugar" ? 8 : 15;
  const modSugarLimit = profile === "Diabetes / Low Sugar" ? 4 : 8;

  if (raw.sugars >= highSugarLimit) {
    const penalty = profile === "Diabetes / Low Sugar" ? -32 : -22;
    score += penalty;
    breakdown.push({
      label: `High Sugar (${raw.sugars}g)`,
      delta: penalty,
      reason: `${sugarDv}% DV exceeds threshold for ${profile}`,
    });
    insights.push({
      type: "warning",
      title: "High Sugar Load",
      badge: `${raw.sugars}g • ${sugarDv}% DV`,
      description:
        "Triggers a sharp blood-glucose rise. Keep portions small or pair with high-fiber foods.",
    });
  } else if (raw.sugars >= modSugarLimit) {
    const penalty = profile === "Diabetes / Low Sugar" ? -16 : -8;
    score += penalty;
    breakdown.push({
      label: `Moderate Sugar (${raw.sugars}g)`,
      delta: penalty,
      reason: `${sugarDv}% of 50g daily sugar cap`,
    });
    insights.push({
      type: "warning",
      title: "Moderate Sugar",
      badge: `${raw.sugars}g • ${sugarDv}% DV`,
      description:
        "Contributes noticeably to daily sugar limits. Pair with protein or fiber to steady absorption.",
    });
  }

  // 2. Sodium evaluation (stricter under Hypertension profile)
  const highSodiumLimit = profile === "Hypertension / Low Sodium" ? 250 : 450;
  if (raw.sodium >= highSodiumLimit) {
    const penalty = profile === "Hypertension / Low Sodium" ? -28 : -15;
    score += penalty;
    breakdown.push({
      label: `Elevated Sodium (${raw.sodium}mg)`,
      delta: penalty,
      reason: `${sodiumDv}% DV sodium per serving`,
    });
    insights.push({
      type: "warning",
      title: "Elevated Sodium",
      badge: `${raw.sodium}mg • ${sodiumDv}% DV`,
      description:
        "High sodium density per serving; balance with potassium-rich whole foods today.",
    });
  } else if (raw.sodium <= 140) {
    insights.push({
      type: "positive",
      title: "Low Sodium Profile",
      badge: `${raw.sodium}mg • ${sodiumDv}% DV`,
      description: "Fits comfortably within heart-healthy daily sodium limits.",
    });
  }

  // 3. Fiber bonus
  if (raw.fiber >= 3) {
    const bonus = 5;
    score += bonus;
    breakdown.push({
      label: `Dietary Fiber (${raw.fiber}g)`,
      delta: bonus,
      reason: "Slows glucose absorption and improves satiety",
    });
    insights.push({
      type: "positive",
      title: "Good Fiber Source",
      badge: `${raw.fiber}g fiber`,
      description:
        "Slows carbohydrate digestion and helps blunt the sugar curve.",
    });
  }

  // 4. Protein bonus / check
  if (raw.protein >= 10) {
    const bonus = profile === "High Protein / Fitness" ? 8 : 4;
    score += bonus;
    breakdown.push({
      label: `Strong Protein (${raw.protein}g)`,
      delta: bonus,
      reason: "Supports muscle maintenance and fullness",
    });
    insights.push({
      type: "positive",
      title: "High Protein Density",
      badge: `${raw.protein}g protein`,
      description: "Supports sustained satiety and lean tissue recovery.",
    });
  } else if (profile === "High Protein / Fitness" && raw.protein < 5) {
    score -= 12;
    breakdown.push({
      label: `Low Protein (${raw.protein}g)`,
      delta: -12,
      reason: "Below target for High Protein / Fitness profile",
    });
  }

  // 5. Saturated / total fat check
  if (raw.totalFat >= 15) {
    score -= 10;
    breakdown.push({
      label: `Calorie-Dense Fat (${raw.totalFat}g)`,
      delta: -10,
      reason: "High fat load per serving",
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const verdictLabel =
    clampedScore >= 80
      ? "Good Fit"
      : clampedScore >= 55
      ? "Moderate"
      : "Limit Intake";

  if (insights.length === 0) {
    insights.push({
      type: "positive",
      title: "Balanced Macro Profile",
      badge: `${raw.calories} kcal`,
      description:
        "No excessive sugar or sodium flags detected for this serving size.",
    });
  }

  return {
    ...raw,
    profile,
    score: clampedScore,
    verdictLabel,
    insights,
    breakdown,
  };
}
