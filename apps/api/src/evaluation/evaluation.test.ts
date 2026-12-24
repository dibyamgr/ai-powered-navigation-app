import { describe, expect, it } from 'vitest';

import { FakeModelProvider } from '../ai/testing/fake-model-provider';
import { FakeTextEmbedder } from '../ai/testing/fake-text-embedder';
import { createLogger } from '../platform/logging/logger';
import { CASES } from './cases';
import { summarize, toMarkdown } from './report';
import { runCase } from './run-case';

const logger = createLogger('silent');
const embedder = new FakeTextEmbedder();
const offline = CASES.filter((item) => item.script ?? item.offline);

describe('evaluation cases that need no live model', () => {
  it.each(offline)('$id $title', async (item) => {
    const run = await runCase(item, new FakeModelProvider(), embedder, logger);
    expect(run.problems, run.actual.join('\n')).toEqual([]);
  });
});

describe('evaluation report', () => {
  it('shows the failed run and leaves scripted cases out of the model metrics', async () => {
    const [item] = CASES;
    const scripted = CASES.find(({ script }) => script);
    if (!item || !scripted) throw new Error('Cases are missing');
    const passed = await runCase(item, new FakeModelProvider(), embedder, logger);
    const failed = { ...passed, problems: ['wrong stops or order'], actual: ['Proposes: X'] };
    const results = [
      { item, runs: [passed, failed] },
      {
        item: scripted,
        runs: [await runCase(scripted, new FakeModelProvider(), embedder, logger)],
      },
    ];
    const metrics = new Map(summarize(results, 'gpt-6.1-terra'));
    expect(metrics.get('Task success')).toBe('50% (1 of 2)');
    expect(metrics.get('Tool calls accepted by the server')).toMatch(/^100%/);
    const markdown = toMarkdown(results, { model: 'm', promptVersion: 'p', date: 'd' });
    expect(markdown).toContain('Proposes: X **Problem:** wrong stops or order.');
    expect(markdown).toContain('Fail 1/2');
  });

  it('keeps every case ID unique', () => {
    expect(new Set(CASES.map(({ id }) => id)).size).toBe(CASES.length);
  });
});
