require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

const SYSTEM_PROMPT =
  'You are a precise, honest resume-to-job-description fit analyzer. Compare the resume against the job description. Return ONLY valid JSON, no markdown fences, no preamble, matching exactly this schema: {"score": <integer 0-100>, "verdict": "<one short sentence, plain, honest>", "matched": [<max 6 short strings>], "partial": [<max 5 short strings>], "missing": [<max 6 short strings>], "suggestions": [{"original": "<short excerpt or gap, under 12 words>", "rewritten": "<specific rewrite or addition, under 25 words>", "reason": "<why this helps, under 14 words>"}]} Give at most 4 suggestions, the most impactful ones. Be honest about seniority gaps, do not inflate the score. Keep every string concise. If the resume or job description text looks garbled or incomplete (e.g. from imperfect file extraction), still do your best and mention it briefly in verdict.';

// Simple in-memory rate limit: max 20 requests per minute per IP
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const windowMs = 60_000;
  const entry = hits.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  hits.set(ip, entry);
  return entry.count > 20;
}

app.post("/api/analyze", async (req, res) => {
  const ip = req.ip || "unknown";
  if (rateLimited(ip)) {
    return res.status(429).json({ error: "Too many requests. Wait a moment and try again." });
  }

  const { resume, jd } = req.body || {};
  if (typeof resume !== "string" || typeof jd !== "string") {
    return res.status(400).json({ error: "Request must include resume and jd as strings." });
  }
  if (resume.trim().length <= 40 || jd.trim().length <= 40) {
    return res.status(400).json({ error: "Resume and job description need more text to analyze." });
  }
  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({
      error: "Server is missing GROQ_API_KEY. Add it to your .env file and restart the server.",
    });
  }

  // Cap what we forward, mirroring the client-side cap
  const MAX_CHARS = 20000;
  const resumeText = resume.slice(0, MAX_CHARS);
  const jdText = jd.slice(0, MAX_CHARS);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        max_tokens: 1000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `RESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jdText}` },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const data = await response.json();
    if (!response.ok) {
      const message = (data && data.error && data.error.message) || "Groq API error";
      return res.status(response.status).json({ error: message });
    }
    // Normalize to the { content: [{ text }] } shape the frontend expects
    const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
    return res.json({ content: [{ type: "text", text }] });
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === "AbortError") {
      return res.status(504).json({ error: "The request to Groq timed out. Try again." });
    }
    console.error("Groq request failed:", err);
    return res.status(502).json({ error: "Couldn't reach the Groq API. Check your connection and try again." });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GROQ_API_KEY) });
});

app.listen(PORT, () => {
  console.log(`Redline running at http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("Warning: ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.");
  }
});
