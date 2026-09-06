const test = require('node:test');
const assert = require('node:assert/strict');

const ai = require('../ai');

function withoutEnvKey(name, run) {
  const original = process.env[name];
  delete process.env[name];
  return Promise.resolve(run()).finally(() => {
    if (original !== undefined) process.env[name] = original;
  });
}

function withEnvKey(name, run) {
  const original = process.env[name];
  process.env[name] = 'test-key-not-a-real-credential';
  return Promise.resolve(run()).finally(() => {
    if (original === undefined) delete process.env[name];
    else process.env[name] = original;
  });
}

function withoutAnyProviderKeys(run) {
  return withoutEnvKey('ANTHROPIC_API_KEY', () => withoutEnvKey('OPENAI_API_KEY', run));
}

function withMockFetch(mockFn, run) {
  const original = global.fetch;
  global.fetch = mockFn;
  return Promise.resolve(run()).finally(() => {
    global.fetch = original;
  });
}

test('isAIConfigured reflects whether a provider key is set', async () => {
  await withoutAnyProviderKeys(() => {
    assert.equal(ai.isAIConfigured(), false);
  });
  await withEnvKey('ANTHROPIC_API_KEY', () => {
    assert.equal(ai.isAIConfigured(), true);
  });
});

test('falls back to rule-based rewrite when no provider is configured', async () => {
  await withoutAnyProviderKeys(async () => {
    const result = await ai.improveBullets(['Responsible for managing the team budget.'], '');
    assert.equal(result.length, 1);
    assert.equal(result[0].source, 'rule-based');
    assert.ok(!result[0].improved.toLowerCase().startsWith('responsible for'));
  });
});

test('uses AI rewrite when a provider key is configured and the call succeeds', async () => {
  await withEnvKey('ANTHROPIC_API_KEY', async () => {
    await withMockFetch(async () => ({
      ok: true,
      json: async () => ({ content: [{ text: '["Led a cross-functional team to cut costs by 20%."]' }] })
    }), async () => {
      const result = await ai.improveBullets(['Helped with cost reduction.'], '');
      assert.equal(result[0].source, 'ai');
      assert.equal(result[0].improved, 'Led a cross-functional team to cut costs by 20%.');
    });
  });
});

test('falls back to rule-based rewrite if the AI call fails', async () => {
  await withEnvKey('ANTHROPIC_API_KEY', async () => {
    await withMockFetch(async () => ({ ok: false, status: 500, text: async () => 'error' }), async () => {
      const result = await ai.improveBullets(['Worked on the reporting dashboard.'], '');
      assert.equal(result[0].source, 'rule-based');
    });
  });
});
