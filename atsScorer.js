// Heuristic ATS-friendliness + content-quality scorer for a resume, optionally
// weighted against a job description's keyword match. No external service —
// mirrors the checks a real ATS parser and a hiring manager both apply.

const STRONG_VERBS = new Set([
  'led', 'managed', 'built', 'developed', 'designed', 'implemented',
  'launched', 'increased', 'decreased', 'reduced', 'created', 'optimized',
  'achieved', 'delivered', 'drove', 'spearheaded', 'orchestrated',
  'streamlined', 'automated', 'negotiated', 'mentored', 'architected',
  'improved', 'established', 'directed', 'coordinated', 'executed',
  'generated', 'accelerated', 'scaled', 'transformed', 'resolved',
  'analyzed', 'engineered', 'authored', 'presented', 'trained', 'won'
]);

const WEAK_PHRASES = [
  'responsible for', 'duties included', 'worked on', 'helped with',
  'in charge of', 'tasked with', 'assisted with', 'participated in'
];

const SECTION_PATTERNS = {
  contact: /email|phone|linkedin|@/i,
  experience: /\b(experience|employment|work history|professional experience)\b/i,
  education: /\beducation\b/i,
  skills: /\b(skills|technical skills|core competencies)\b/i,
  summary: /\b(summary|objective|profile)\b/i
};

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(\+?\d[\d\s().-]{8,}\d)/;

function getLines(text) {
  return (text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
}

function getBullets(lines) {
  return lines.filter(l => /^[-•*▪●○◦‣]/.test(l) || /^\d+[.)]\s/.test(l));
}

function wordCount(text) {
  return (text.match(/\b[a-z0-9']+\b/gi) || []).length;
}

function scoreKeywordMatch(matched, missing) {
  const total = matched.length + missing.length;
  const ratio = total > 0 ? matched.length / total : 1;
  const score = Math.round(ratio * 40);
  const notes = [];
  if (total === 0) {
    notes.push('No job description provided — keyword match not scored.');
  } else if (ratio >= 0.7) {
    notes.push(`Strong keyword coverage: ${matched.length}/${total} job-description terms found in your resume.`);
  } else if (ratio >= 0.4) {
    notes.push(`Moderate keyword coverage: ${matched.length}/${total} terms found. Add more of the missing keywords below.`);
  } else {
    notes.push(`Low keyword coverage: only ${matched.length}/${total} terms found. Your resume likely won't rank well for this job.`);
  }
  return { category: 'Keyword Match', score, max: 40, notes };
}

function scoreFormatting(text, lines) {
  let score = 0;
  const max = 25;
  const notes = [];

  if (EMAIL_RE.test(text)) score += 5;
  else notes.push('No email address detected — make sure your contact info is plain text, not in an image or header/footer.');

  if (PHONE_RE.test(text)) score += 5;
  else notes.push('No phone number detected.');

  const foundSections = Object.entries(SECTION_PATTERNS)
    .filter(([key, re]) => key !== 'contact' && re.test(text))
    .map(([key]) => key);
  const sectionScore = Math.min(10, foundSections.length * 3);
  score += sectionScore;
  const missingSections = ['experience', 'education', 'skills'].filter(s => !foundSections.includes(s));
  if (missingSections.length) {
    notes.push(`Missing standard section header(s): ${missingSections.join(', ')}. ATS parsers rely on these labels to categorize your content.`);
  }

  const bullets = getBullets(lines);
  if (bullets.length >= 3) score += 5;
  else notes.push('Use bullet points (•, -, etc.) for experience entries — ATS parsers and recruiters both expect them.');

  const words = wordCount(text);
  if (words < 150) notes.push(`Resume looks very short (${words} words) — ATS may not have enough content to match against.`);
  else if (words > 1200) notes.push(`Resume looks long (${words} words) — consider trimming to 1-2 pages of relevant content.`);

  return { category: 'Formatting & Structure', score: Math.min(score, max), max, notes };
}

function scoreContentQuality(lines) {
  let score = 0;
  const max = 20;
  const notes = [];
  const bullets = getBullets(lines);

  if (bullets.length === 0) {
    notes.push('No bullet points found to evaluate for strong verbs or quantified impact.');
    return { category: 'Content Quality', score: 0, max, notes };
  }

  const strongCount = bullets.filter(b => {
    const firstWord = b.replace(/^[-•*▪●○◦‣\d.)\s]+/, '').split(/\s+/)[0] || '';
    return STRONG_VERBS.has(firstWord.toLowerCase().replace(/[^a-z]/g, ''));
  }).length;
  const weakCount = bullets.filter(b => WEAK_PHRASES.some(p => b.toLowerCase().includes(p))).length;

  const strongRatio = strongCount / bullets.length;
  score += Math.round(strongRatio * 10);
  if (strongRatio < 0.4) {
    notes.push(`Only ${strongCount}/${bullets.length} bullets start with a strong action verb (e.g. Led, Built, Increased). Rewrite the rest.`);
  }
  if (weakCount > 0) {
    notes.push(`${weakCount} bullet(s) use passive phrasing like "responsible for" — replace with what you actually did and achieved.`);
  }

  const quantifiedCount = bullets.filter(b => /\d/.test(b)).length;
  const quantRatio = quantifiedCount / bullets.length;
  score += Math.round(quantRatio * 10);
  if (quantRatio < 0.3) {
    notes.push(`Only ${quantifiedCount}/${bullets.length} bullets include a number or metric. Quantify impact (%, $, time saved, team size) wherever possible.`);
  }

  return { category: 'Content Quality', score: Math.min(score, max), max, notes };
}

function scoreReadability(text, lines) {
  let score = 15;
  const max = 15;
  const notes = [];
  const bullets = getBullets(lines);

  const longBullets = bullets.filter(b => b.length > 220).length;
  if (longBullets > 0) {
    score -= Math.min(8, longBullets * 2);
    notes.push(`${longBullets} bullet(s) are very long — keep each to one line of impact, not a paragraph.`);
  }

  const pronounMatches = (text.match(/\b(I|me|my|myself)\b/g) || []).length;
  if (pronounMatches > 3) {
    score -= Math.min(7, pronounMatches);
    notes.push(`Avoid first-person pronouns ("I", "my") — resumes conventionally drop the subject (e.g. "Led a team" not "I led a team").`);
  }

  return { category: 'Readability', score: Math.max(0, score), max, notes };
}

function scoreResume({ resumeText, matchedKeywords = [], missingKeywords = [] }) {
  const lines = getLines(resumeText);
  const sections = [
    scoreKeywordMatch(matchedKeywords, missingKeywords),
    scoreFormatting(resumeText, lines),
    scoreContentQuality(lines),
    scoreReadability(resumeText, lines)
  ];

  const overallScore = sections.reduce((sum, s) => sum + s.score, 0);
  const maxScore = sections.reduce((sum, s) => sum + s.max, 0);

  return {
    overallScore,
    maxScore,
    breakdown: sections
  };
}

module.exports = { scoreResume, getLines, getBullets, STRONG_VERBS, WEAK_PHRASES };
