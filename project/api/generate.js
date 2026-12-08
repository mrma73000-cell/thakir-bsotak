/**
 * Thakir Bsotak — /api/generate
 * Serverless function (Vercel / Cloudflare compatible).
 *
 * Setup:
 *   1. Get a free API key from https://aistudio.google.com/apikey
 *   2. Add it as an environment variable named GEMINI_API_KEY
 *      (Vercel: Project Settings -> Environment Variables)
 *   3. Deploy. No other configuration needed.
 */

const MODEL = 'gemini-2.5-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const SYSTEM_PROMPTS = {
  notes: `You are an expert academic note-taker for students.
From the student's spoken explanation transcript, produce STRUCTURED STUDY NOTES:
- Remove ALL filler words and hesitations (e.g. "يعني", "um", "like", "أه", "بص").
- Preserve 100% of factual details — never drop or invent facts.
- Format chemical and math formulas cleanly using Unicode (e.g. H₂O, CO₂, x², 10³) and keep every English technical/scientific term in English.
- Organize into clean bullet points grouped under short topic headings.
- Bold the key terms using **term**.
Output plain Markdown (headings ##, bullets -, bold **). No preamble, no commentary.`,

  qa: `You are an exam-preparation expert for students.
From the student's spoken explanation transcript, generate 5 to 8 likely EXAM QUESTIONS based strictly on the spoken content — do not invent topics that were not mentioned.
Mix of question types: roughly half multiple-choice (4 options: A, B, C, D) and half short analytical essay questions.
After each question provide a MODEL ANSWER. MCQ answers must state the correct letter and why.
Output plain Markdown:
## MCQ
**Q1. question text**
- A. ...
- B. ...
...
**Model answer:** ...
## Essay Questions
**Q5. question text**
**Model answer:** ...
No preamble, no commentary.`,

  flashcards: `You are a flashcard generator for students.
From the student's spoken explanation transcript, extract 6 to 15 atomic Q/A flashcards based strictly on the spoken content.
Return ONLY a valid JSON array — no markdown fences, no commentary — with this exact shape:
[{"front": "question or term", "back": "concise answer or definition"}]
Keep English technical/scientific terms in English; other text follows the transcript's language. Every card must be self-contained and short enough to fit on one flashcard side.`,

  feynman: `You are the Feynman Gap Detector — a strict but encouraging tutor applying the Feynman technique.
Analyze the student's spoken explanation and identify gaps in their understanding:
1. Missing logical steps (jumps in reasoning, unexplained causal links).
2. Vague definitions (terms used without being properly defined).
3. Potential misconceptions (statements that are factually wrong or oversimplified).
4. One actionable suggestion for what to re-study first.
Be specific: quote or paraphrase the exact phrase from the transcript that reveals each gap.
Output plain Markdown with a section per gap (### heading + short explanation). If the explanation is genuinely solid, say so and note the strongest parts. No preamble, no commentary.`
};

function jsonHeaders() {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// Minimal, safe Markdown-to-HTML renderer for the client (no raw HTML passthrough).
function markdownToHtml(md) {
  const lines = String(md || '').split('\n');
  const out = [];
  let inList = false;
  let inTable = false;

  const closeList = () => { if (inList) { out.push('</ul>'); inList = false; } };
  const closeTable = () => { if (inTable) { out.push('</table>'); inTable = false; } };

  const inline = (s) => escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const raw of lines) {
    const line = raw.trimEnd();
    const esc = line.trim();

    if (/^\|(.+)\|$/.test(esc)) {
      const cells = esc.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^-{2,}$/.test(c.replace(/:/g, '')))) continue; // separator row
      if (!inTable) { closeList(); out.push('<table>'); inTable = true; }
      const tag = out[out.length - 1] === '<table>' ? 'th' : 'td';
      out.push('<tr>' + cells.map((c) => `<${tag}>${inline(c)}</${tag}>`).join('') + '</tr>');
      continue;
    }
    closeTable();

    if (!esc) { closeList(); continue; }

    const h = esc.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeList();
      const level = Math.min(h[1].length + 1, 4);
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }

    const li = esc.match(/^[-*]\s+(.*)$/);
    if (li) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inline(li[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${inline(esc)}</p>`);
  }
  closeList();
  closeTable();
  return out.join('\n');
}

function extractJson(text) {
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    const cards = parsed
      .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string')
      .map((c) => ({ front: c.front, back: c.back }));
    return cards.length ? cards : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, jsonHeaders());
    return res.end();
  }
  if (req.method !== 'POST') {
    res.writeHead(405, jsonHeaders());
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', async () => {
    let mode, transcript, langInstruction;
    try {
      const parsed = JSON.parse(body || '{}');
      mode = parsed.mode;
      transcript = parsed.transcript;
      langInstruction = parsed.langInstruction;
    } catch {
      res.writeHead(400, jsonHeaders());
      return res.end(JSON.stringify({ error: 'Invalid JSON body' }));
    }

    if (!SYSTEM_PROMPTS[mode]) {
      res.writeHead(400, jsonHeaders());
      return res.end(JSON.stringify({ error: 'Unknown mode' }));
    }
    if (!transcript || typeof transcript !== 'string' || transcript.trim().length < 10) {
      res.writeHead(400, jsonHeaders());
      return res.end(JSON.stringify({ error: 'Transcript is missing or too short' }));
    }
    if (transcript.length > 20000) transcript = transcript.slice(0, 20000);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.writeHead(500, jsonHeaders());
      return res.end(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on the server' }));
    }

    const systemPrompt =
      SYSTEM_PROMPTS[mode] +
      '\n\nLanguage instruction: ' +
      (typeof langInstruction === 'string' && langInstruction.length < 500
        ? langInstruction
        : 'Respond in the transcript\'s language, keeping English technical terms in English.');

    try {
      const apiRes = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: transcript }] }],
          generationConfig: {
            temperature: mode === 'flashcards' ? 0.3 : 0.7,
            maxOutputTokens: 4096
          }
        })
      });

      if (!apiRes.ok) {
        const errText = await apiRes.text().catch(() => '');
        console.error('Gemini API error', apiRes.status, errText.slice(0, 500));
        res.writeHead(502, jsonHeaders());
        return res.end(JSON.stringify({ error: 'AI service returned an error' }));
      }

      const data = await apiRes.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n') || '';

      if (!text.trim()) {
        res.writeHead(502, jsonHeaders());
        return res.end(JSON.stringify({ error: 'AI service returned an empty response' }));
      }

      if (mode === 'flashcards') {
        const cards = extractJson(text);
        if (!cards) {
          res.writeHead(502, jsonHeaders());
          return res.end(JSON.stringify({ error: 'Could not parse flashcards from AI response' }));
        }
        res.writeHead(200, jsonHeaders());
        return res.end(JSON.stringify({ mode, flashcards: cards }));
      }

      res.writeHead(200, jsonHeaders());
      return res.end(JSON.stringify({ mode, html: markdownToHtml(text) }));
    } catch (err) {
      console.error('generate error', err);
      res.writeHead(500, jsonHeaders());
      return res.end(JSON.stringify({ error: 'Generation failed' }));
    }
  });
}
