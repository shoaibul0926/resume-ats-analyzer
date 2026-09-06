// Extracts plain text from an in-memory uploaded resume file (PDF, DOCX, or
// TXT). Operates on buffers only — resumes are never written to disk.

const path = require('path');

async function extractText(buffer, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();

  if (ext === '.pdf') {
    const pdfParse = require('pdf-parse');
    const data = await pdfParse(buffer);
    return data.text;
  }

  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  if (ext === '.txt') {
    return buffer.toString('utf8');
  }

  throw new Error(`Unsupported file type: ${ext}`);
}

module.exports = { extractText };
