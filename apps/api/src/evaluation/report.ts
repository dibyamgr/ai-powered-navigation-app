import type { EvaluationCase } from './cases';
import type { CaseRun } from './run-case';

/** US dollars per million tokens, from OpenAI's price list on 2026-12-22. */
const PRICES: Record<string, { input: number; output: number }> = {
  'gpt-6.1-terra': { input: 1, output: 5 },
  'gpt-6-luna': { input: 0.1, output: 0.5 },
};

export interface CaseResult {
  item: EvaluationCase;
  runs: CaseRun[];
}

const percent = (part: number, whole: number) =>
  whole === 0 ? 'n/a' : `${Math.round((part / whole) * 100)}% (${part} of ${whole})`;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const percentile = (values: number[], share: number) =>
  values.toSorted((a, b) => a - b)[Math.max(0, Math.ceil(values.length * share) - 1)] ?? 0;

const seconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(1)} s`;

const hasPassed = (run: CaseRun) => run.problems.length === 0;

/** Metrics describe the model, so cases with a scripted model or a planned fault are left out. */
export function summarize(results: CaseResult[], model: string): [string, string][] {
  const runs = results.filter(({ item }) => !item.script).flatMap((result) => result.runs);
  const turns = runs.flatMap((run) => run.turns);
  const calls = sum(turns.map((turn) => turn.toolCalls.length));
  const rejected = sum(turns.map((turn) => turn.rejectedCalls));
  const decided = runs.filter((run) => run.isQuestionRight !== undefined);
  const latencies = turns.map((turn) => turn.latencyMs);
  const price = PRICES[model];
  const cost =
    price &&
    sum(turns.map((turn) => turn.inputTokens * price.input + turn.outputTokens * price.output)) /
      1_000_000;
  const average = (values: number[]) => Math.round(sum(values) / Math.max(1, values.length));

  return [
    ['Task success', percent(runs.filter(hasPassed).length, runs.length)],
    ['Tool calls accepted by the server', percent(calls - rejected, calls)],
    [
      'Asked a question only when needed',
      percent(decided.filter((run) => run.isQuestionRight).length, decided.length),
    ],
    [
      'Turns that fell back',
      percent(turns.filter((turn) => turn.outcome === 'unavailable').length, turns.length),
    ],
    [
      'Latency per turn: median / 95th percentile / slowest',
      [0.5, 0.95, 1].map((share) => seconds(percentile(latencies, share))).join(' / '),
    ],
    [
      'Tokens per turn: input / output',
      `${average(turns.map((t) => t.inputTokens))} / ${average(turns.map((t) => t.outputTokens))}`,
    ],
    [
      'Estimated cost: per turn / whole run',
      cost === undefined
        ? 'price unknown'
        : `$${(cost / Math.max(1, turns.length)).toFixed(4)} / $${cost.toFixed(3)}`,
    ],
  ];
}

const cell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');

const table = (header: string[], rows: string[][]) =>
  [header, header.map(() => '---'), ...rows]
    .map((row) => `| ${row.map(cell).join(' | ')} |`)
    .join('\n');

export function toMarkdown(
  results: CaseResult[],
  { model, promptVersion, date }: { model: string; promptVersion: string; date: string },
): string {
  const rows = results.map(({ item, runs }) => {
    const passed = runs.filter(hasPassed).length;
    // A failed run says more than a successful one.
    const shown = runs.find((run) => !hasPassed(run)) ?? runs[0];
    const problems = shown?.problems.length ? ` **Problem:** ${shown.problems.join('; ')}.` : '';
    return [
      item.id,
      item.title,
      item.kind,
      item.covers,
      item.expected,
      `${shown?.actual.join(' Then: ') ?? 'not run'}${problems}`,
      `${passed === runs.length ? 'Pass' : 'Fail'} ${passed}/${runs.length}`,
    ];
  });
  return [
    `Model \`${model}\`, instructions \`${promptVersion}\`, run on ${date}.`,
    table(['Metric', 'Result'], summarize(results, model)),
    table(['ID', 'Case', 'Kind', 'Covers', 'Expected', 'Actual', 'Result'], rows),
  ].join('\n\n');
}
