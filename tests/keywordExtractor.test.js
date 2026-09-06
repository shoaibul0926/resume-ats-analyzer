const test = require('node:test');
const assert = require('node:assert/strict');

const { analyzeKeywords } = require('../keywordExtractor');

test('finds keywords present in the resume as matched', () => {
  const jd = 'Looking for a Python developer with strong SQL and AWS experience.';
  const resume = 'Built data pipelines using Python and SQL for three years.';
  const { matched, missing } = analyzeKeywords(jd, resume);

  const matchedTerms = matched.map(k => k.term.toLowerCase());
  assert.ok(matchedTerms.includes('python'));
  assert.ok(matchedTerms.includes('sql'));

  const missingTerms = missing.map(k => k.term.toLowerCase());
  assert.ok(missingTerms.includes('aws'));
});

test('handles plural/singular variation via normalization', () => {
  const jd = 'Manages stakeholder relationships and leads project teams.';
  const resume = 'Managed stakeholder relationships across five teams and led project delivery.';
  const { matched } = analyzeKeywords(jd, resume);
  const matchedTerms = matched.map(k => k.term.toLowerCase());
  assert.ok(matchedTerms.some(t => t.includes('stakeholder')));
});

test('returns empty result gracefully for empty job description', () => {
  const { matched, missing } = analyzeKeywords('', 'Some resume text here.');
  assert.deepEqual(matched, []);
  assert.deepEqual(missing, []);
});
