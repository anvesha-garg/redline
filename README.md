# Redline

An editorial resume-to-job-description fit analyzer. Upload or paste a resume
and a job description (PDF, Word, or plain text) and get back a fit score,
matched/partial/missing skill tags, and specific rewrite suggestions —
marked up like an editor's margin notes.

## Project structure

```
redline/
├── public/
│   ├── index.html      # page shell
│   ├── style.css        # editorial theme
│   └── script.js        # file parsing (pdf.js/mammoth) + UI logic
├── server.js             # Express server: serves the frontend + proxies Claude API calls
├── package.json
├── .env.example
└── .gitignore
```

The backend exists so your Groq API key never reaches the browser. The
frontend calls `POST /api/analyze` on your own server, and the server calls
the Groq API (running Llama 3.3 70B) with the key from `.env`.

## Setup (in VS Code)

1. Open this folder in VS Code (`File > Open Folder…`).
2. Open a terminal (`` Ctrl+` `` / `` Cmd+` ``) and install dependencies:
   ```bash
   npm install
   ```
3. Copy the env file and add your API key:
   ```bash
   cp .env.example .env
   ```
   Then open `.env` and paste your key from
   [console.groq.com/keys](https://console.groq.com/keys):
   ```
   GROQ_API_KEY=gsk_...
   ```
   Groq's free tier covers this project's usage comfortably — no billing
   setup required. **Never paste your key into a chat, commit it to git, or
   share it anywhere** — if a key is ever exposed, delete it in the Groq
   console and generate a new one.
4. Start the server:
   ```bash
   npm start
   ```
   (or `npm run dev` to auto-restart on file changes)
5. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Notes

- File parsing (PDF via pdf.js, DOCX via mammoth.js) happens entirely in the
  browser — only the extracted text is sent to your server.
- Scanned/image-only PDFs won't extract text (no OCR) — paste the text
  instead if that happens.
- Documents are capped at 20,000 characters and files at 15MB to keep
  requests fast and within model limits.
- The server has a basic in-memory rate limit (20 requests/minute per IP).
  For real deployment, put this behind a proper rate limiter and never
  commit your `.env` file.

## Next steps you could take this project

- Add unit tests (Jest) for the JSON-extraction and validation logic in
  `script.js`
- Swap the in-memory rate limiter for Redis if deploying beyond a single
  instance
- Add authentication if this stops being a personal/local tool
- Deploy `server.js` to Render, Railway, or Fly.io, with `GROQ_API_KEY`
  set as an environment secret
