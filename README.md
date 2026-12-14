<h1 align="center">📄 Resume ATS Analyzer</h1>
<p align="center">Upload a resume, paste a job description, get an ATS-style score, missing-keyword suggestions, and AI-rewritten bullet points.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white">
  <img src="https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white">
  <img src="https://img.shields.io/badge/Anthropic%20API-D97757?style=flat-square&logo=anthropic&logoColor=white">
  <img src="https://img.shields.io/badge/OpenAI%20API-412991?style=flat-square&logo=openai&logoColor=white">
  <img src="https://img.shields.io/badge/node%3Atest-Unit%20Tests-2ea44f?style=flat-square">
</p>

---

### 📝 What this is

An AI-assisted resume tool: upload a resume, paste a job description, and get an ATS-style score breakdown, missing-keyword suggestions, and AI-rewritten bullet points.

Built with a Node/Express backend (no framework on the frontend — plain HTML/CSS/JS) plus a heuristic scoring engine and an optional Anthropic/OpenAI integration for bullet-point rewriting. If no API key is configured, bullet rewriting falls back to a rule-based rewrite so the app stays fully usable without one.

### 🚀 Running locally

```bash
npm install
npm start
```

Then open **http://localhost:3002**.

To enable AI-powered bullet rewriting, set `ANTHROPIC_API_KEY` and/or `OPENAI_API_KEY` (Anthropic is preferred if both are set) — either in your shell environment or in a `.env` file in this directory (loaded automatically via `--env-file-if-exists`). Without a key, the app still scores resumes and suggests keywords; only bullet rewriting uses the simpler rule-based fallback.

### 🧮 How scoring works

Resumes are never written to disk — the uploaded file is parsed in memory and discarded after the response is sent.

The ATS score (0-100) is a heuristic breakdown across four categories:

- 🔑 **Keyword Match (40 pts)** — extracts candidate keywords/phrases from the job description (frequency + n-grams, with a small curated list of common tech/business skill terms) and checks which appear in the resume
- 📐 **Formatting & Structure (25 pts)** — checks for a detectable email/phone, standard section headers (Experience, Education, Skills), bullet-point usage, and a reasonable word count
- ✨ **Content Quality (20 pts)** — checks what fraction of bullet points open with a strong action verb (vs. passive phrasing like "responsible for") and how many are quantified with a number or metric
- 👁️ **Readability (15 pts)** — flags overly long bullets and first-person pronoun usage

<details>
<summary><b>🗂️ Project structure</b></summary>

```
server.js            Express app: upload + analysis endpoints, serves public/ as static files
resumeParser.js       Extracts text from an in-memory PDF/DOCX/TXT buffer
keywordExtractor.js   Job description keyword extraction + resume gap analysis
atsScorer.js          The heuristic ATS scoring engine
ai.js                 AI bullet-point rewriting (Anthropic/OpenAI) with rule-based fallback
public/
  index.html          UI
  style.css
  app.js
tests/                node:test unit tests for the scoring/keyword/AI-fallback logic
```

</details>

### 🔌 API

| Endpoint | Body | Notes |
|---|---|---|
| `GET /api/status` | — | `{ aiConfigured }` — whether an AI provider key is set |
| `POST /api/analyze` | multipart: `resume` (file), `jobDescription` (text, optional) | returns `{ score, keywords, bullets, aiConfigured, resumeWordCount }` |
| `POST /api/improve-bullets` | `{ bullets: string[], jobDescription?: string }` | returns `{ improved: [{ original, improved, source }] }` — `source` is `"ai"` or `"rule-based"` |

### 🧪 Testing

```bash
npm test
```

Runs `node:test` unit tests covering the scoring heuristics, keyword extraction, and the AI/rule-based bullet rewrite path (AI calls are mocked — no real API key or network access required to run the suite).

---

```
Node.js · Express · Vanilla JS · HTML5 · CSS3 · Anthropic API · OpenAI API · node:test
```
