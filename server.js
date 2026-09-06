const express = require('express');
const multer = require('multer');
const path = require('path');

const { extractText } = require('./resumeParser');
const { analyzeKeywords } = require('./keywordExtractor');
const { scoreResume, getLines, getBullets } = require('./atsScorer');
const { isAIConfigured, improveBullets } = require('./ai');

const PORT = process.env.PORT || 3002;
const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, ALLOWED_EXTENSIONS.includes(ext));
  }
});

app.get('/api/status', (req, res) => {
  res.json({ aiConfigured: isAIConfigured() });
});

app.post('/api/analyze', upload.single('resume'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Upload a .pdf, .docx, or .txt resume file.' });
    }

    const jobDescription = (req.body.jobDescription || '').trim();
    let resumeText;
    try {
      resumeText = await extractText(req.file.buffer, req.file.originalname);
    } catch (e) {
      return res.status(400).json({ error: 'Could not read that file. Try a different .pdf, .docx, or .txt export.' });
    }

    if (!resumeText || !resumeText.trim()) {
      return res.status(400).json({ error: 'No readable text found in that file — is it a scanned image?' });
    }

    const { matched, missing } = jobDescription
      ? analyzeKeywords(jobDescription, resumeText)
      : { matched: [], missing: [] };

    const scoreResult = scoreResume({
      resumeText,
      matchedKeywords: matched,
      missingKeywords: missing
    });

    const lines = getLines(resumeText);
    const bullets = getBullets(lines).map(b => b.replace(/^[-•*▪●○◦‣]\s*/, '').replace(/^\d+[.)]\s*/, ''));

    res.json({
      score: scoreResult,
      keywords: { matched, missing },
      bullets,
      aiConfigured: isAIConfigured(),
      resumeWordCount: (resumeText.match(/\b\w+\b/g) || []).length
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Something went wrong analyzing that resume.' });
  }
});

app.post('/api/improve-bullets', express.json({ limit: '1mb' }), async (req, res) => {
  try {
    const bullets = Array.isArray(req.body.bullets) ? req.body.bullets.filter(Boolean).slice(0, 20) : [];
    const jobDescription = (req.body.jobDescription || '').trim();
    if (!bullets.length) {
      return res.status(400).json({ error: 'No bullets provided.' });
    }
    const improved = await improveBullets(bullets, jobDescription);
    res.json({ improved });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Something went wrong improving those bullets.' });
  }
});

app.listen(PORT, () => {
  console.log(`Resume ATS Analyzer running at http://localhost:${PORT}`);
});
