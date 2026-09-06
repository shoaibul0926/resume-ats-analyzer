const test = require('node:test');
const assert = require('node:assert/strict');

const { scoreResume } = require('../atsScorer');

const STRONG_RESUME = `
John Smith
john.smith@example.com | (555) 123-4567 | linkedin.com/in/johnsmith

Summary
Results-driven engineer.

Experience
- Led a team of 5 engineers to launch a new billing platform, reducing latency by 40%.
- Built an automated testing pipeline, cutting release time by 60%.
- Increased customer retention by 15% through targeted onboarding improvements.

Education
B.S. Computer Science, State University

Skills
JavaScript, Python, SQL, AWS
`;

const WEAK_RESUME = `
Jane Doe

- I was responsible for helping with various tasks on my team.
- I worked on some projects that my manager assigned to me.
- I was also in charge of doing other duties without any specific results to report.
`;

test('scores a well-formed, quantified resume highly on formatting and content', () => {
  const result = scoreResume({ resumeText: STRONG_RESUME, matchedKeywords: [], missingKeywords: [] });
  const formatting = result.breakdown.find(s => s.category === 'Formatting & Structure');
  const content = result.breakdown.find(s => s.category === 'Content Quality');
  assert.ok(formatting.score >= 20, `expected strong formatting score, got ${formatting.score}`);
  assert.ok(content.score >= 15, `expected strong content score, got ${content.score}`);
});

test('flags a weak resume with passive phrasing and no metrics', () => {
  const result = scoreResume({ resumeText: WEAK_RESUME, matchedKeywords: [], missingKeywords: [] });
  const content = result.breakdown.find(s => s.category === 'Content Quality');
  const readability = result.breakdown.find(s => s.category === 'Readability');
  assert.ok(content.score < 15, `expected low content score, got ${content.score}`);
  assert.ok(readability.notes.some(n => n.includes('first-person')));
});

test('keyword match score reflects matched/missing ratio', () => {
  const allMatched = scoreResume({
    resumeText: STRONG_RESUME,
    matchedKeywords: [{ term: 'python' }, { term: 'sql' }],
    missingKeywords: []
  });
  const halfMatched = scoreResume({
    resumeText: STRONG_RESUME,
    matchedKeywords: [{ term: 'python' }],
    missingKeywords: [{ term: 'aws' }]
  });
  const keywordAll = allMatched.breakdown.find(s => s.category === 'Keyword Match');
  const keywordHalf = halfMatched.breakdown.find(s => s.category === 'Keyword Match');
  assert.equal(keywordAll.score, 40);
  assert.equal(keywordHalf.score, 20);
});
