/** How a choice is shown: every option in sight where that fits. */
export type ChoiceStyle = 'chips' | 'list' | 'menu';

/**
 * Short labels become chips, a few long ones a list of options, and anything
 * longer stays a menu. A placeholder ("Choose a zone…") means the choice can be
 * empty, which a menu shows best.
 */
export function choiceStyle(labels: readonly string[]): ChoiceStyle {
  if (labels.length < 2 || labels.some((l) => l.endsWith('…'))) return 'menu';
  const longest = Math.max(...labels.map((l) => l.length));
  if (labels.length <= 12 && longest <= 22) return 'chips';
  if (labels.length <= 5) return 'list';
  return 'menu';
}
