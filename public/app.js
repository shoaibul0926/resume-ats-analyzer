const form = document.getElementById('analyze-form');
const analyzeBtn = document.getElementById('analyze-btn');
const formError = document.getElementById('form-error');
const resultsSection = document.getElementById('results');
const aiBanner = document.getElementById('ai-banner');
const improveAllBtn = document.getElementById('improve-all-btn');

let lastJobDescription = '';
let lastBullets = [];

function showError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function clearError() {
  formError.hidden = true;
  formError.textContent = '';
}

function dialColor(pct) {
  if (pct >= 80) return 'var(--good)';
  if (pct >= 50) return 'var(--warn)';
  return 'var(--bad)';
}

function renderScore(score) {
  const pct = Math.round((score.overallScore / score.maxScore) * 100);
  const dial = document.getElementById('score-dial');
  dial.style.setProperty('--pct', pct);
  dial.style.setProperty('--dial-color', dialColor(pct));
  document.getElementById('score-number').textContent = pct;

  const breakdown = document.getElementById('score-breakdown');
  breakdown.innerHTML = '';
  for (const section of score.breakdown) {
    const sectionPct = Math.round((section.score / section.max) * 100);
    const row = document.createElement('div');
    row.className = 'breakdown-row';
    row.innerHTML = `
      <div class="breakdown-row-top">
        <span>${section.category}</span>
        <span>${section.score} / ${section.max}</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${sectionPct}%; background:${dialColor(sectionPct)}"></div></div>
      ${section.notes.length ? `<ul class="breakdown-notes">${section.notes.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul>` : ''}
    `;
    breakdown.appendChild(row);
  }
}

function renderKeywords(keywords) {
  const matchedEl = document.getElementById('matched-keywords');
  const missingEl = document.getElementById('missing-keywords');
  matchedEl.innerHTML = keywords.matched.length
    ? keywords.matched.map(k => `<span class="tag matched">${escapeHtml(k.term)}</span>`).join('')
    : '<span class="tag">None found — try pasting a job description.</span>';
  missingEl.innerHTML = keywords.missing.length
    ? keywords.missing.map(k => `<span class="tag missing">${escapeHtml(k.term)}</span>`).join('')
    : '<span class="tag">Nothing missing 🎉</span>';
}

function bulletItemHtml(original, improved, source) {
  return `
    <div class="bullet-item">
      <div class="bullet-original">${escapeHtml(original)}</div>
      ${improved ? `<div class="bullet-improved">${escapeHtml(improved)}<span class="bullet-source">${source === 'ai' ? 'AI rewrite' : 'rule-based'}</span></div>` : ''}
    </div>
  `;
}

function renderBullets(bullets) {
  const listEl = document.getElementById('bullets-list');
  if (!bullets.length) {
    listEl.innerHTML = '<p>No bullet points detected in your resume.</p>';
    improveAllBtn.hidden = true;
    return;
  }
  improveAllBtn.hidden = false;
  listEl.innerHTML = bullets.map(b => bulletItemHtml(b, null, null)).join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function checkAiStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    aiBanner.hidden = Boolean(data.aiConfigured);
  } catch (e) {
    // Non-critical — leave banner hidden on failure.
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const fileInput = document.getElementById('resume-file');
  if (!fileInput.files.length) {
    showError('Choose a resume file first.');
    return;
  }

  lastJobDescription = document.getElementById('job-description').value.trim();

  const formData = new FormData();
  formData.append('resume', fileInput.files[0]);
  formData.append('jobDescription', lastJobDescription);

  analyzeBtn.disabled = true;
  analyzeBtn.textContent = 'Analyzing...';

  try {
    const res = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Something went wrong.');
      return;
    }

    lastBullets = data.bullets;
    renderScore(data.score);
    renderKeywords(data.keywords);
    renderBullets(data.bullets);
    resultsSection.hidden = false;
    resultsSection.scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    showError('Could not reach the server. Is it running?');
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = 'Analyze Resume';
  }
});

improveAllBtn.addEventListener('click', async () => {
  if (!lastBullets.length) return;
  improveAllBtn.disabled = true;
  improveAllBtn.textContent = 'Improving...';

  try {
    const res = await fetch('/api/improve-bullets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bullets: lastBullets, jobDescription: lastJobDescription })
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Could not improve bullets.');
      return;
    }
    const listEl = document.getElementById('bullets-list');
    listEl.innerHTML = data.improved
      .map(item => bulletItemHtml(item.original, item.improved, item.source))
      .join('');
  } catch (e) {
    showError('Could not reach the server. Is it running?');
  } finally {
    improveAllBtn.disabled = false;
    improveAllBtn.textContent = 'Improve All with AI';
  }
});

checkAiStatus();
