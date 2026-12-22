import type { FitType, PreferredFit, SizeCode, SizeRecommendation } from '../src/types.ts';

const SIZE_ORDER: SizeCode[] = ['S', 'M', 'L', 'XL'];

const SIZE_CENTERS: Record<SizeCode, number> = {
  S: 1.0,
  M: 2.0,
  L: 3.0,
  XL: 4.0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Deterministic rule-based size and fit-confidence calculator.
 * Uses zero AI/LLM calls—combines anthropometric height/weight scoring,
 * preferred ease (Slim / Regular / Relaxed), and garment fit tendency.
 */
export function calculateSizeRecommendation(params: {
  heightCm: number;
  weightKg: number;
  preferredFit: PreferredFit;
  fitType?: FitType;
}): SizeRecommendation {
  const heightCm = clamp(Number(params.heightCm) || 172, 140, 210);
  const weightKg = clamp(Number(params.weightKg) || 68, 38, 130);
  const preferredFit: PreferredFit =
    params.preferredFit === 'Slim' || params.preferredFit === 'Relaxed'
      ? params.preferredFit
      : 'Regular';
  const fitType: FitType =
    params.fitType === 'Runs Small' || params.fitType === 'Runs Large'
      ? params.fitType
      : 'True to Size';

  const heightM = heightCm / 100;
  const bmi = Number((weightKg / (heightM * heightM)).toFixed(1));

  // Estimated garment-relevant body metrics (cm) from height/weight regressions
  const estimatedChestCm = Math.round(clamp(56 + weightKg * 0.56 + (heightCm - 165) * 0.12, 82, 124));
  const estimatedWaistCm = Math.round(clamp(44 + weightKg * 0.49 + (heightCm - 165) * 0.04, 66, 114));

  // Continuous size index centered around S=1, M=2, L=3, XL=4
  const weightScore = (weightKg - 54) / 11.5 + 1.15;
  const heightScore = (heightCm - 158) / 10.5 + 1.1;
  let continuousScore = weightScore * 0.68 + heightScore * 0.32;

  // Preferred fit ease adjustment
  if (preferredFit === 'Slim') {
    continuousScore -= 0.22;
  } else if (preferredFit === 'Relaxed') {
    continuousScore += 0.28;
  }

  // Garment pattern fit tendency adjustment
  if (fitType === 'Runs Small') {
    continuousScore += 0.34;
  } else if (fitType === 'Runs Large') {
    continuousScore -= 0.3;
  }

  continuousScore = clamp(continuousScore, 0.75, 4.35);

  // Convert distance from each size center into normalized confidence weights
  const rawWeights: Record<SizeCode, number> = { S: 0, M: 0, L: 0, XL: 0 };
  let totalWeight = 0;

  for (const size of SIZE_ORDER) {
    const dist = Math.abs(continuousScore - SIZE_CENTERS[size]);
    // Tight Gaussian kernel gives realistic confidence spreads
    const weight = Math.exp(-Math.pow(dist, 2) / 0.52);
    rawWeights[size] = weight;
    totalWeight += weight;
  }

  const breakdown: Record<SizeCode, number> = { S: 0, M: 0, L: 0, XL: 0 };
  let sumRounded = 0;
  for (const size of SIZE_ORDER) {
    const pct = Math.max(1, Math.round((rawWeights[size] / totalWeight) * 100));
    breakdown[size] = pct;
    sumRounded += pct;
  }

  // Sort sizes by confidence descending
  const ranked = [...SIZE_ORDER].sort((a, b) => breakdown[b] - breakdown[a]);
  const recommendedSize = ranked[0];
  const altSize = ranked[1];

  // Ensure sum equals exactly 100
  breakdown[recommendedSize] += 100 - sumRounded;

  // Calibrate display confidence slightly more intuitively (62–96% range)
  const rawTop = breakdown[recommendedSize];
  const confidencePct = clamp(Math.round(rawTop * 0.92 + 12), 58, 96);
  const altConfidencePct = breakdown[altSize];

  let fitNote = `Balanced ${preferredFit.toLowerCase()} drape based on ${heightCm} cm and ${weightKg} kg measurements.`;
  if (fitType === 'Runs Small') {
    fitNote = `This piece runs slightly small; sized upward for a comfortable ${preferredFit.toLowerCase()} fit.`;
  } else if (fitType === 'Runs Large') {
    fitNote = `Cut with generous atelier ease; sized cleanly to avoid excess fabric.`;
  } else if (altConfidencePct >= 28) {
    fitNote = `You sit between ${recommendedSize} and ${altSize}; pick ${altSize} if you prefer extra layering room.`;
  }

  return {
    recommendedSize,
    confidencePct,
    altSize,
    altConfidencePct,
    breakdown,
    fitNote,
    productFitType: fitType,
    bodyIndex: {
      bmi,
      estimatedChestCm,
      estimatedWaistCm,
    },
  };
}
