import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { PLANNER_PROMPT_VERSION } from '../ai';
import { OpenAiModelProvider } from '../ai/infrastructure/providers/openai/openai-model-provider';
import { OpenAiTextEmbedder } from '../ai/infrastructure/providers/openai/openai-text-embedder';
import { createLogger } from '../platform/logging/logger';
import { CASES } from './cases';
import { summarize, toMarkdown } from './report';
import type { CaseResult } from './report';
import { runCase } from './run-case';

/** Runs every case against the live model. Uses paid model calls, but no map calls. */
const ROOT = resolve(import.meta.dirname, '../../../..');
const RESULTS = /(<!-- results:start -->)[\s\S]*(<!-- results:end -->)/;
const { values } = parseArgs({
  options: {
    model: { type: 'string', default: process.env.AI_MODEL ?? 'gpt-6.1-terra' },
    runs: { type: 'string', default: '3' },
    // One at a time by default: fetch in Node 26 queues requests to the same host, which would
    // count waiting time as model latency. Node 24 can use more.
    parallel: { type: 'string', default: '1' },
    only: { type: 'string' },
    write: { type: 'boolean', default: false },
  },
});
const { OPENAI_API_KEY } = process.env;
if (!OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is required for the live evaluation');

const model = new OpenAiModelProvider(OPENAI_API_KEY, values.model);
const embedder = new OpenAiTextEmbedder(OPENAI_API_KEY);
const logger = createLogger('silent');
const cases = CASES.filter(({ id }) => !values.only || values.only.split(',').includes(id));
const results = cases.map((item): CaseResult => ({ item, runs: [] }));

// Scripted cases are deterministic, so once is enough.
const queue = results.flatMap((result) =>
  Array.from({ length: result.item.script ? 1 : Number(values.runs) }, () => result),
);
// Abort timers do not keep Node running, and the case of a silent model has nothing else pending.
const keepAlive = setInterval(() => undefined, 1_000);
await Promise.all(
  Array.from({ length: Number(values.parallel) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const run = await runCase(next.item, model, embedder, logger);
      next.runs.push(run);
      if (run.problems.length > 0) {
        process.stdout.write(`${run.id} failed: ${run.problems.join('; ')}\n`);
        process.stdout.write(`  ${run.actual.join('\n  ')}\n`);
      }
    }
  }),
);
clearInterval(keepAlive);

for (const [metric, value] of summarize(results, values.model)) {
  process.stdout.write(`${metric}: ${value}\n`);
}

const date = new Date().toLocaleDateString('en-CA');
const raw = resolve(ROOT, 'eval-results/raw');
await mkdir(raw, { recursive: true });
await writeFile(
  resolve(raw, `${Date.now()}-${values.model}.json`),
  JSON.stringify(
    results.map(({ item, runs }) => ({ id: item.id, runs })),
    null,
    2,
  ),
);

if (values.write) {
  const file = resolve(ROOT, 'docs/evaluation.md');
  const markdown = toMarkdown(results, {
    model: values.model,
    promptVersion: PLANNER_PROMPT_VERSION,
    date,
  });
  const current = await readFile(file, 'utf8');
  if (!RESULTS.test(current)) throw new Error('docs/evaluation.md has no results section');
  await writeFile(
    file,
    current.replace(
      RESULTS,
      (_all, start: string, end: string) => `${start}\n\n${markdown}\n\n${end}`,
    ),
  );
}
