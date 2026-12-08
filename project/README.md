# Thakir Bsotak — ذاكر بصوتك

Voice-to-Studying micro-SaaS for students in Egypt. Record your explanation,
turn it into structured notes, exam Q&A, flashcards (with Anki CSV export), or
run the Feynman Gap Detector.

## Local development

```bash
npm install
npm run dev
```

Open the printed local URL in **Chrome or Edge** (speech recognition requires
the Web Speech API). The preview server proxies `/api/generate` to the
serverless function in `api/generate.js`.

## API key setup

1. Get a free Gemini API key: https://aistudio.google.com/apikey
2. Add it as an environment variable named `GEMINI_API_KEY`:
   - **Locally:** create `.env` with `GEMINI_API_KEY=your_key_here`
   - **Vercel:** Project Settings → Environment Variables → add `GEMINI_API_KEY`

## Deploy to Vercel (free)

1. Push this folder to a GitHub repo.
2. Go to https://vercel.com/new and import the repo (framework: **Other** — no build step needed).
3. Add the `GEMINI_API_KEY` environment variable.
4. Deploy. `index.html`, `style.css`, `app.js` are served statically and
   `api/generate.js` becomes the `/api/generate` endpoint automatically.

## Project structure

```
index.html        — page layout (bilingual AR/EN, RTL/LTR)
style.css         — light/dark theme via CSS variables
app.js            — speech recognition, credits, history, flashcards, CSV
api/generate.js   — serverless Gemini 2.5 Flash endpoint (4 modes)
```
