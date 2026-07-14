# Redline

An editorial resume-to-job-description fit analyzer. Upload or paste a resume
and a job description (PDF, Word, or plain text) and get back a fit score,
matched/partial/missing skill tags, and specific rewrite suggestions —
marked up like an editor's margin notes.

**Live demo:** [redline-1.onrender.com](https://redline-1.onrender.com)
*(free-tier hosting — the first request after a period of inactivity can
take 30–50 seconds to wake up)*

## How it works

1. Upload or paste a resume and a job description
2. The browser extracts text client-side (PDF via pdf.js, DOCX via mammoth.js)
3. The extracted text is sent to a small Express server
4. The server calls the Groq API (Llama 3.3 70B) with a structured prompt
   and returns a JSON verdict: score, matched/partial/missing skills, and
   targeted rewrite suggestions
5. Results render inline as an editorial "margin notes" layout

## Project structure

```
redline-project/
├── public/
│   ├── index.html      # page shell
│   ├── style.css        # editorial theme
│   └── script.js        # file parsing (pdf.js/mammoth) + UI logic
├── server.js             # Express server: serves the frontend + proxies Groq API calls
├── package.json
├── .env.example
└── .gitignore
```

The backend exists so the API key never reaches the browser. The frontend
calls `POST /api/analyze` on the server, and the server calls the Groq API
with the key from `.env` (locally) or from the hosting platform's
environment variables (in production).

## Setup (local development in VS Code)

1. Open this folder in VS Code (`File > Open Folder…`).
2. Open a terminal and install dependencies:
   ```bash
   npm install
   ```
3. Create your local env file:
   ```bash
   cp .env.example .env
   ```
   (On Windows Command Prompt: `copy .env.example .env`)
4. Open `.env` and add your key from
   [console.groq.com/keys](https://console.groq.com/keys):
   ```
   GROQ_API_KEY=gsk_your_key_here
   PORT=3000
   ```
   Groq's free tier covers this project's usage comfortably.
5. Start the server:
   ```bash
   npm start
   ```
6. Open [http://localhost:3000](http://localhost:3000).

## Deployment

Deployed on [Render](https://render.com) as a free web service:
- **Build command:** `npm install`
- **Start command:** `npm start`
- **Environment variable:** `GROQ_API_KEY` set in Render's dashboard
  (never committed to the repo)

## Security notes

- `.env` is git-ignored and never committed — only `.env.example`
  (a placeholder template) is tracked
- The API key lives in exactly two places: the local `.env` file and the
  hosting platform's environment variables — nowhere else
- The server applies a basic in-memory rate limit (20 requests/minute per IP)
- Uploaded documents are capped at 15MB, and extracted text is capped at
  20,000 characters per document before being sent to the model

## Limitations

- No OCR — scanned/image-only PDFs won't extract text; paste the text instead
- Free-tier Render hosting spins down when idle, so the first request after
  inactivity is slow
- Groq's free tier has its own rate limits; heavy usage may hit them

## Possible next steps

- Add unit tests (Jest) for the JSON-extraction and validation logic in
  `script.js`
- Add authentication if this stops being a personal/portfolio tool
- Swap the in-memory rate limiter for Redis if traffic grows
