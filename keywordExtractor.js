// Extracts candidate keywords/skills from a job description and checks which
// of them are present in a resume. Pure heuristics (frequency + n-grams +
// a small curated skill list) — no external NLP dependency required.

const STOPWORDS = new Set(`
a about above after again against all am an and any are aren't as at be
because been before being below between both but by can't cannot could
couldn't did didn't do does doesn't doing don't down during each few for
from further had hadn't has hasn't have haven't having he he'd he'll he's
her here here's hers herself him himself his how how's i i'd i'll i'm i've
if in into is isn't it it's its itself let's me more most mustn't my myself
no nor not of off on once only or other ought our ours ourselves out over
own same shan't she she'd she'll she's should shouldn't so some such than
that that's the their theirs them themselves then there there's these they
they'd they'll they're they've this those through to too under until up
very was wasn't we we'd we'll we're we've were weren't what what's when
when's where where's which while who who's whom why why's with won't would
wouldn't you you'd you'll you're you've your yours yourself yourselves
job role responsibilities responsibility experience experienced years
year including etc using use used ability including required requirements
preferred plus strong excellent proven demonstrated candidate candidates
opportunity company team teams work working environment across various
including must able looking seeking join within into etc will
`.trim().split(/\s+/));

// Small curated allowlist so short-but-important single-word skills (SQL,
// AWS, Git...) survive frequency ranking even though they're common words.
const SKILL_HINTS = new Set([
  'sql', 'nosql', 'python', 'java', 'javascript', 'typescript', 'react',
  'angular', 'vue', 'node', 'express', 'django', 'flask', 'spring', 'aws',
  'azure', 'gcp', 'docker', 'kubernetes', 'terraform', 'git', 'github',
  'jira', 'agile', 'scrum', 'kanban', 'ci/cd', 'linux', 'html', 'css',
  'rest', 'graphql', 'api', 'apis', 'excel', 'tableau', 'powerbi', 'figma',
  'salesforce', 'sap', 'seo', 'sem', 'crm', 'erp', 'analytics', 'etl',
  'spark', 'hadoop', 'pandas', 'numpy', 'tensorflow', 'pytorch', 'ml',
  'ai', 'nlp', 'leadership', 'communication', 'management', 'stakeholder',
  'budgeting', 'forecasting', 'negotiation', 'mentoring', 'compliance'
]);

function normalize(word) {
  let w = word.toLowerCase();
  if (w.length > 5) {
    w = w.replace(/(ing|ies|ed|es|s)$/, '');
  }
  return w;
}

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+.#/\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// Builds 1-3 word candidate phrases from runs of non-stopword tokens, with a
// frequency count per phrase (using the original casing of its first
// occurrence for display).
function extractCandidatePhrases(text) {
  const rawTokens = (text || '')
    .replace(/[^\w+.#/\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const counts = new Map(); // normalizedPhrase -> { display, count, words }
  const runs = [];
  let current = [];

  for (const raw of rawTokens) {
    const lower = raw.toLowerCase();
    if (STOPWORDS.has(lower) || /^\d+$/.test(lower) || lower.length < 2) {
      if (current.length) runs.push(current);
      current = [];
      continue;
    }
    current.push(raw);
  }
  if (current.length) runs.push(current);

  for (const run of runs) {
    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i + n <= run.length; i++) {
        const words = run.slice(i, i + n);
        const display = words.join(' ');
        const key = words.map(normalize).join(' ');
        if (!counts.has(key)) {
          counts.set(key, { display, count: 0, words: words.length });
        }
        counts.get(key).count += 1;
      }
    }
  }

  return counts;
}

function resumeContainsPhrase(resumeNormalizedTokens, phraseKey) {
  const words = phraseKey.split(' ');
  for (let i = 0; i + words.length <= resumeNormalizedTokens.length; i++) {
    let match = true;
    for (let j = 0; j < words.length; j++) {
      if (resumeNormalizedTokens[i + j] !== words[j]) { match = false; break; }
    }
    if (match) return true;
  }
  return false;
}

// Returns { matched: [...], missing: [...] } keyword lists, ranked by
// relevance, comparing a job description against resume text.
function analyzeKeywords(jobDescription, resumeText, limit = 25) {
  const candidates = extractCandidatePhrases(jobDescription);
  const resumeTokens = tokenize(resumeText).map(normalize);

  const scored = [];
  for (const [key, info] of candidates) {
    if (info.words === 1 && info.count === 1 && !SKILL_HINTS.has(key)) continue;
    const isHint = info.words === 1 && SKILL_HINTS.has(key);
    const score = info.count * (info.words > 1 ? 2 : 1) + (isHint ? 5 : 0);
    scored.push({ key, display: info.display, score, isHint });
  }
  scored.sort((a, b) => b.score - a.score);

  const seen = new Set();
  const matched = [];
  const missing = [];

  for (const item of scored) {
    // Skip near-duplicates where a shorter phrase is a substring of one we
    // already kept (e.g. "data" once "data analysis" is already listed).
    if (seen.has(item.key)) continue;
    let isSubsetOfKept = false;
    for (const s of seen) {
      if (s.includes(item.key) || item.key.includes(s)) { isSubsetOfKept = true; break; }
    }
    if (isSubsetOfKept) continue;
    seen.add(item.key);

    const present = resumeContainsPhrase(resumeTokens, item.key);
    const bucket = { term: item.display, category: item.isHint ? 'skill' : 'keyword' };
    if (present) matched.push(bucket);
    else missing.push(bucket);

    if (matched.length + missing.length >= limit) break;
  }

  return { matched, missing };
}

module.exports = { analyzeKeywords, tokenize, normalize };
