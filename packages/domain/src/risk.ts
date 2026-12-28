/**
 * The onboarding questions about risk. Each has four options in the app,
 * ordered from most cautious (0) to most comfortable with risk (3).
 */
export const RISK_QUESTIONS = ['horizon', 'loss', 'range', 'experience', 'cushion'] as const;
export type RiskQuestion = (typeof RISK_QUESTIONS)[number];

export const RISK_OPTION_COUNT = 4;

export type RiskAnswers = Readonly<Record<RiskQuestion, number>>;

export const RISK_APPETITES = ['cautious', 'balanced', 'adventurous'] as const;
export type RiskAppetite = (typeof RISK_APPETITES)[number];

/**
 * Adds up the answers: 0-5 is cautious, 6-10 balanced, 11-15 adventurous.
 *
 * Two questions are about means rather than nerve: how soon the money is needed
 * (horizon) and how long savings would last without income (cushion). The
 * lowest answer to either keeps the result at balanced or below, however bold
 * the rest are.
 */
export function riskAppetite(answers: RiskAnswers): RiskAppetite {
  const points = RISK_QUESTIONS.map((q) => answers[q]);
  if (points.some((p) => !Number.isInteger(p) || p < 0 || p >= RISK_OPTION_COUNT)) {
    throw new RangeError('Risk answers must be whole numbers from 0 to 3');
  }
  const total = points.reduce((a, b) => a + b, 0);
  if (total <= 5) return 'cautious';
  if (total <= 10 || answers.horizon === 0 || answers.cushion === 0) return 'balanced';
  return 'adventurous';
}
