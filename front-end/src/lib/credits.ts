export const CREDIT_RATE_PER_MINUTE = 1;

export type DepthLevel = "brief" | "standard" | "deep";
export type LlmProvider = "groq" | "bedrock";

const DEPTH_MULTIPLIER: Record<DepthLevel, number> = {
  brief: 0.8,
  standard: 1,
  deep: 1.4,
};

export function estimateCredits(totalMinutes: number, depth: DepthLevel) {
  const minutes = Number.isFinite(totalMinutes) ? totalMinutes : 0;
  const raw = minutes * CREDIT_RATE_PER_MINUTE * DEPTH_MULTIPLIER[depth];
  return Math.max(1, Math.ceil(raw));
}
