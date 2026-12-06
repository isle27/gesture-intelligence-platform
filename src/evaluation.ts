export type Trial = { expected: string; predicted: string; expectedHands: number; detectedHands: number };
export function evaluate(trials: Trial[], vocabulary: readonly string[]) {
  const labels = [...new Set([...vocabulary, 'None', ...trials.flatMap(t => [t.expected, t.predicted])])];
  const matrix = labels.map(expected => labels.map(predicted =>
    trials.filter(trial => trial.expected === expected && trial.predicted === predicted).length));
  const ratio = (n: number, d: number) => d ? n / d : null;
  const perGesture = labels.map((label, i) => {
    const tp = matrix[i][i];
    const support = matrix[i].reduce((sum, n) => sum + n, 0);
    const predictions = matrix.reduce((sum, row) => sum + row[i], 0);
    return { label, support, predictions, tp, precision: ratio(tp, predictions),
      recall: ratio(tp, support), f1: ratio(2 * tp, support + predictions) };
  });
  const scored = perGesture.filter(row => vocabulary.includes(row.label) && row.support > 0);
  const visible = trials.filter(t => t.expectedHands > 0);
  const unknown = trials.filter(t => t.expected === 'None' && t.expectedHands > 0);
  return {
    samples: trials.length, labels, matrix, perGesture,
    macroF1: scored.length === vocabulary.length ? ratio(scored.reduce((sum, row) => sum + (row.f1 ?? 0), 0), scored.length) : null,
    detection: { successes: visible.filter(t => t.detectedHands >= t.expectedHands).length, trials: visible.length },
    unknownRejection: { successes: unknown.filter(t => t.predicted === 'None' && t.detectedHands > 0).length, trials: unknown.length },
  };
}
