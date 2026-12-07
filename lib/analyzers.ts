export interface NutritionInfo {
  productName: string;
  servingSize: string;
  calories: number;
  totalFatGrams: number;
  sugarGrams: number;
  sodiumMilligrams: number;
  proteinGrams: number;
}

export interface AnalysisResult {
  healthScore: number;
  rating: string;
  warnings: string[];
  positives: string[];
  analyzedAt: string;
}

export abstract class HealthAnalyzer {
  abstract readonly profileName: string;
  abstract analyze(info: NutritionInfo): AnalysisResult;

  protected getRatingFromScore(score: number): string {
    if (score >= 80) return "Healthy Choice";
    if (score >= 50) return "Consume in Moderation";
    return "High Nutritional Risk";
  }
}

export class StandardHealthAnalyzer extends HealthAnalyzer {
  readonly profileName = "General Wellness";

  analyze(info: NutritionInfo): AnalysisResult {
    let score = 100;
    const warnings: string[] = [];
    const positives: string[] = [];

    if (info.sugarGrams > 15) {
      score -= 25;
      warnings.push(`[-25 pts] High Sugar: ${info.sugarGrams}g per serving (recommended <= 15g).`);
    } else if (info.sugarGrams > 5) {
      score -= 5;
      warnings.push(`[-5 pts] Moderate Sugar: ${info.sugarGrams}g per serving — watch added sugars.`);
    } else {
      positives.push(`[0 pts] Low Sugar: Only ${info.sugarGrams}g per serving.`);
    }

    if (info.sodiumMilligrams > 500) {
      score -= 20;
      warnings.push(`[-20 pts] High Sodium: ${info.sodiumMilligrams}mg per serving.`);
    } else if (info.sodiumMilligrams <= 140) {
      positives.push(`[0 pts] Low Sodium: ${info.sodiumMilligrams}mg supports healthy blood pressure.`);
    }

    if (info.totalFatGrams > 15) {
      score -= 15;
      warnings.push(`[-15 pts] Elevated Fat: ${info.totalFatGrams}g per serving.`);
    } else if (info.totalFatGrams <= 3) {
      positives.push(`[0 pts] Low Fat: Only ${info.totalFatGrams}g total fat per serving.`);
    }

    if (info.proteinGrams >= 10) {
      score = Math.min(100, score + 10);
      positives.push(`[+10 pts] Good Protein Source: ${info.proteinGrams}g per serving.`);
    }

    if (info.calories > 0 && info.calories <= 200) {
      positives.push(`[0 pts] Light Serving: ${info.calories} kcal fits easily into a balanced meal.`);
    }

    score = Math.max(0, Math.min(100, score));
    return {
      healthScore: score,
      rating: this.getRatingFromScore(score),
      warnings,
      positives,
      analyzedAt: new Date().toLocaleString(),
    };
  }
}

export class LowSugarHealthAnalyzer extends HealthAnalyzer {
  readonly profileName = "Low-Sugar / Diabetic Guard";

  analyze(info: NutritionInfo): AnalysisResult {
    const res = new StandardHealthAnalyzer().analyze(info);
    if (info.sugarGrams > 5) {
      res.healthScore = Math.max(0, res.healthScore - 30);
      res.warnings.unshift(`[-30 pts] Strict Diabetic Alert: ${info.sugarGrams}g sugar exceeds the 5g low-glycemic limit.`);
      res.positives.push("Tip: Pair with fiber or protein (nuts/seeds) to slow blood sugar spikes.");
    } else {
      res.positives.unshift(`[0 pts] Diabetic-Friendly: ${info.sugarGrams}g sugar is safely within the 5g limit.`);
    }
    res.rating = this.getRatingFromScore(res.healthScore);
    return res;
  }
}

export class HighProteinHealthAnalyzer extends HealthAnalyzer {
  readonly profileName = "High-Protein / Fitness Builder";

  analyze(info: NutritionInfo): AnalysisResult {
    const res = new StandardHealthAnalyzer().analyze(info);
    const proteinPer100 = info.calories > 0 ? Number(((info.proteinGrams / info.calories) * 100).toFixed(1)) : 0;

    if (info.proteinGrams >= 15) {
      res.healthScore = Math.min(100, res.healthScore + 15);
      res.positives.unshift(`[+15 pts] Muscle-Fuel Boost: High protein (${info.proteinGrams}g | ${proteinPer100}g per 100 kcal).`);
    } else if (info.proteinGrams < 5) {
      res.healthScore = Math.max(0, res.healthScore - 35);
      res.warnings.unshift(`[-35 pts] Very Low Protein: Only ${info.proteinGrams}g (${proteinPer100}g per 100 kcal) — not ideal as a standalone fitness meal.`);
      res.positives.push("Fitness Tip: Add milk, Greek yogurt, egg whites, or whey to reach 15g+ protein.");
    } else if (info.proteinGrams < 10) {
      res.healthScore = Math.max(0, res.healthScore - 20);
      res.warnings.unshift(`[-20 pts] Below Fitness Target: ${info.proteinGrams}g protein (target >= 15g per serving).`);
      res.positives.push("Fitness Tip: Combine with a lean protein source to complete this meal.");
    }

    res.rating = this.getRatingFromScore(res.healthScore);
    return res;
  }
}

export class LowSodiumHealthAnalyzer extends HealthAnalyzer {
  readonly profileName = "Low-Sodium / Heart Health";

  analyze(info: NutritionInfo): AnalysisResult {
    const res = new StandardHealthAnalyzer().analyze(info);
    if (info.sodiumMilligrams > 140) {
      res.healthScore = Math.max(0, res.healthScore - 25);
      res.warnings.unshift(`[-25 pts] Cardiac Alert: ${info.sodiumMilligrams}mg sodium exceeds the 140mg FDA low-sodium threshold.`);
    } else {
      res.positives.unshift(`[0 pts] Heart-Safe Sodium: ${info.sodiumMilligrams}mg is well below the 140mg strict limit.`);
    }
    if (info.totalFatGrams > 10) {
      res.healthScore = Math.max(0, res.healthScore - 15);
      res.warnings.push(`[-15 pts] Heart Watch: ${info.totalFatGrams}g fat exceeds the 10g cardiac limit.`);
    }
    res.rating = this.getRatingFromScore(res.healthScore);
    return res;
  }
}

export class CalorieWatchHealthAnalyzer extends HealthAnalyzer {
  readonly profileName = "Calorie Watch / Weight Management";

  analyze(info: NutritionInfo): AnalysisResult {
    const res = new StandardHealthAnalyzer().analyze(info);
    if (info.calories > 250) {
      res.healthScore = Math.max(0, res.healthScore - 25);
      res.warnings.unshift(`[-25 pts] Calorie Dense: ${info.calories} kcal exceeds the 250 kcal serving target.`);
      res.positives.push("Portion Tip: Consider splitting into a half-serving to stay in a calorie deficit.");
    } else if (info.calories > 0 && info.calories <= 160) {
      res.healthScore = Math.min(100, res.healthScore + 10);
      res.positives.unshift(`[+10 pts] Weight-Loss Friendly: Only ${info.calories} kcal per serving.`);
    }
    res.rating = this.getRatingFromScore(res.healthScore);
    return res;
  }
}

export function getAnalyzer(mode: string): HealthAnalyzer {
  switch (mode) {
    case "low-sugar": return new LowSugarHealthAnalyzer();
    case "high-protein": return new HighProteinHealthAnalyzer();
    case "low-sodium": return new LowSodiumHealthAnalyzer();
    case "calorie-watch": return new CalorieWatchHealthAnalyzer();
    default: return new StandardHealthAnalyzer();
  }
}
