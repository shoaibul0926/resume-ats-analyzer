// AI bullet-point rewriting. Same convention as other projects in this
// workspace: raw fetch, no SDK, one env var per provider, Anthropic preferred
// over OpenAI when both are set. Falls back to a rule-based rewrite when no
// API key is configured so the app stays usable without one.

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
const ANTHROPIC_VERSION = '2023-06-01';
const ANTHROPIC_MODEL = 'claude-sonnet-5';
const OPENAI_MODEL = 'gpt-5-mini';

const { STRONG_VERBS, WEAK_PHRASES } = require('./atsScorer');

function isAIConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY);
}

function buildPrompt(bullets, jobDescription) {
  const jdBlock = jobDescription
    ? `Target job description (tailor the rewrites toward it, but never invent employers, skills, or facts not implied by the original bullet):\n"""\n${jobDescription.slice(0, 4000)}\n"""\n\n`
    : '';
  return `You are a resume writing expert. Rewrite each of the following resume bullet points to:
- Start with a strong past-tense action verb
- Quantify impact with a metric if one is plausibly implied (use a realistic placeholder like "[X]%" only if you cannot infer a number — never fabricate a specific number)
- Stay truthful to the original content — do not invent new responsibilities, tools, or employers
- Stay concise: one line, no more than ~200 characters

${jdBlock}Bullets to rewrite:
${bullets.map((b, i) => `${i + 1}. ${b}`).join('\n')}

Respond with ONLY a JSON array of strings, the rewritten bullets in the same order, no other text.`;
}

function parseJsonArray(raw) {
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) throw new Error('No JSON array found in AI response');
  const parsed = JSON.parse(match[0]);
  if (!Array.isArray(parsed)) throw new Error('AI response was not an array');
  return parsed.map(String);
}

async function callAnthropic(prompt) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const res = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 2048,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Anthropic request failed: ${res.status} ${body}`);
  }
  const data = await res.json();
  const text = (data.content || []).map(c => c.text || '').join('');
  return parseJsonArray(text);
}

async function callOpenAI(prompt) {
  const apiKey = process.env.OPENAI_API_KEY;
  const res = await fetch(OPENAI_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`OpenAI request failed: ${res.status} ${body}`);
  }
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  return parseJsonArray(text);
}

// Simple, transparent fallback used when no AI provider is configured:
// strips weak leading phrases and prepends a suggested strong verb. Clearly
// weaker than an AI rewrite, but keeps the feature functional offline.
function ruleBasedRewrite(bullet) {
  let text = bullet.replace(/^[-•*▪●○◦‣]\s*/, '').trim();
  const lower = text.toLowerCase();

  // Match the weak phrase even when preceded by a subject/tense word, e.g.
  // "I was responsible for..." or "Was tasked with..." — not just an exact
  // string start.
  for (const phrase of WEAK_PHRASES) {
    const idx = lower.indexOf(phrase);
    if (idx !== -1 && idx <= 12) {
      text = text.slice(idx + phrase.length).trim();
      break;
    }
  }

  const firstWord = text.split(/\s+/)[0] || '';
  const alreadyStrong = STRONG_VERBS.has(firstWord.toLowerCase().replace(/[^a-z]/g, ''));
  if (!alreadyStrong) {
    text = `Drove ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  }

  if (!/\d/.test(text)) {
    text = `${text.replace(/\.$/, '')}, improving efficiency by [X]%`;
  }

  return text;
}

async function improveBullets(bullets, jobDescription) {
  if (!bullets.length) return [];

  if (isAIConfigured()) {
    const prompt = buildPrompt(bullets, jobDescription);
    try {
      const rewritten = process.env.ANTHROPIC_API_KEY
        ? await callAnthropic(prompt)
        : await callOpenAI(prompt);
      if (rewritten.length === bullets.length) {
        return bullets.map((original, i) => ({ original, improved: rewritten[i], source: 'ai' }));
      }
    } catch (e) {
      // Fall through to rule-based rewrite below on any AI failure.
    }
  }

  return bullets.map(original => ({ original, improved: ruleBasedRewrite(original), source: 'rule-based' }));
}

module.exports = { isAIConfigured, improveBullets };
