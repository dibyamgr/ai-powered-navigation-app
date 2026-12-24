import { expect, it, vi } from 'vitest';

import { PLANNER_TOOLS } from '../../../schemas/planner-tools';
import { OpenAiModelProvider } from './openai-model-provider';

const signal = new AbortController().signal;
const request = {
  instructions: 'Plan',
  input: [
    { type: 'message' as const, role: 'user' as const, text: 'gas' },
    { type: 'toolCall' as const, call: { id: 'c0', name: 'search_places', arguments: '{}' } },
    { type: 'toolResult' as const, callId: 'c0', output: '{"places":[]}' },
  ],
  tools: PLANNER_TOOLS,
};
const completed = {
  status: 'completed',
  output: [
    { type: 'message', content: [] },
    { type: 'function_call', call_id: 'c1', name: 'ask_user', arguments: '{"a":1}' },
  ],
  usage: { input_tokens: 12, output_tokens: 3 },
};
const setUp = (...replies: Response[]) => {
  const fetchFn = vi.fn<typeof fetch>();
  for (const reply of replies) fetchFn.mockResolvedValueOnce(reply);
  return { fetchFn, provider: new OpenAiModelProvider('secret-key', 'gpt-test', fetchFn) };
};

it('sends strict tools without storage and reads the tool calls', async () => {
  const { fetchFn, provider } = setUp(Response.json(completed));
  expect(await provider.respond(request, signal)).toEqual({
    calls: [{ id: 'c1', name: 'ask_user', arguments: '{"a":1}' }],
    inputTokens: 12,
    outputTokens: 3,
  });
  const body = JSON.parse(fetchFn.mock.calls[0]?.[1]?.body as string) as Record<string, unknown>;
  expect(body).toMatchObject({ store: false, tool_choice: 'required' });
  expect(body.input).toMatchObject([
    { role: 'user', content: 'gas' },
    { type: 'function_call', call_id: 'c0' },
    { type: 'function_call_output', call_id: 'c0' },
  ]);
});

it('requires every property and allows no others in tool schemas', () => {
  const check = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    if ('properties' in node && 'type' in node && node.type === 'object') {
      expect(node).toMatchObject({
        additionalProperties: false,
        required: Object.keys(node.properties as object),
      });
    }
    Object.values(node).forEach(check);
  };
  for (const tool of PLANNER_TOOLS) check(tool.parameters);
});

it('retries a server error once', async () => {
  const { fetchFn, provider } = setUp(new Response('', { status: 503 }), Response.json(completed));
  await expect(provider.respond(request, signal)).resolves.toBeTruthy();
  expect(fetchFn).toHaveBeenCalledTimes(2);
});

it.each([
  [
    'a rejected key',
    new Response('secret-key', { status: 401 }),
    'OpenAI request failed: status 401',
  ],
  [
    'a truncated reply',
    Response.json({ ...completed, status: 'incomplete' }),
    'Reply ended as incomplete',
  ],
  ['an unexpected shape', Response.json({ hello: 1 }), 'Reply has an unexpected shape'],
])('fails without retrying after %s', async (_case, reply, reason) => {
  const { fetchFn, provider } = setUp(reply);
  await expect(provider.respond(request, signal)).rejects.toMatchObject({ reason });
  expect(fetchFn).toHaveBeenCalledTimes(1);
});
