(function () {
  const els = {
    resumeFile: document.getElementById("rl-file-resume"),
    jdFile: document.getElementById("rl-file-jd"),
    resumeZone: document.getElementById("rl-zone-resume"),
    jdZone: document.getElementById("rl-zone-jd"),
    resumeName: document.getElementById("rl-filename-resume"),
    jdName: document.getElementById("rl-filename-jd"),
    resumeText: document.getElementById("rl-text-resume"),
    jdText: document.getElementById("rl-text-jd"),
    analyze: document.getElementById("rl-analyze"),
    sample: document.getElementById("rl-sample"),
    status: document.getElementById("rl-status"),
    results: document.getElementById("rl-results"),
  };

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15MB
  const MAX_CHARS = 20000; // cap what we send to the model per document
  const ACCEPTED_EXT = ["pdf", "docx", "txt"];

  const SAMPLE_RESUME =
    "Anvesha Garg\nB.Tech Computer Science and Engineering (AI/ML), SRM Institute of Science and Technology\n\nProjects:\n- MRI Brain Tumor Classification System: ResNet50 transfer learning pipeline, Gradio interface, bias detection and fallback mechanisms.\n- AI Document Intelligence Platform: RAG system using LangChain, ChromaDB, Hugging Face embeddings, Streamlit, Groq LLM.\n\nExperience:\n- Opportive, Full Stack Developer Intern (Jul-Aug 2025): MERN stack apps, Git/GitHub CI/CD workflows.\n- ShadowFox, UI/UX Intern (Jun-Jul 2025): Figma wireframes, responsive pages in HTML/CSS/JS.\n\nSkills: Python, JavaScript, React.js, Node.js, TypeScript, PyTorch, LangChain, Git, MongoDB.";
  const SAMPLE_JD =
    "We are looking for a Frontend Engineer proficient in ReactJS and TypeScript to build and optimise dynamic web applications using Next.js. Requirements: strong React/TypeScript, state management (Redux/React Query/Context API), RESTful API integration, responsive design and accessibility, Git workflows. Bonus: Next.js, Tailwind/Shadcn, Docker/cloud, CI/CD, open-source contributions.";

  function setStatus(msg, isError) {
    els.status.textContent = msg || "";
    els.status.style.color = isError ? "var(--red)" : "var(--ink-faint)";
  }

  function updateAnalyzeState() {
    const ok = els.resumeText.value.trim().length > 40 && els.jdText.value.trim().length > 40;
    els.analyze.disabled = !ok;
  }
  els.resumeText.addEventListener("input", updateAnalyzeState);
  els.jdText.addEventListener("input", updateAnalyzeState);

  function truncateText(text) {
    if (text.length <= MAX_CHARS) return text;
    return text.slice(0, MAX_CHARS) + "\n\n[…truncated, document was longer]";
  }

  async function extractText(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (!ACCEPTED_EXT.includes(ext)) throw new Error("unsupported-type");
    if (file.size === 0) throw new Error("empty-file");
    if (file.size > MAX_FILE_BYTES) throw new Error("too-large");

    if (ext === "txt") {
      const text = await file.text();
      return truncateText(text);
    }

    if (ext === "pdf") {
      if (!window.pdfjsLib) throw new Error("pdf-lib-unavailable");
      const buf = await file.arrayBuffer();
      let pdf;
      try {
        pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      } catch (e) {
        throw new Error("pdf-parse-failed");
      }
      let out = "";
      const pageLimit = Math.min(pdf.numPages, 30);
      for (let i = 1; i <= pageLimit; i++) {
        try {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          out += content.items.map((it) => it.str).join(" ") + "\n";
        } catch (e) {
          // skip unreadable page
        }
      }
      if (out.trim().length < 10) throw new Error("pdf-no-text");
      return truncateText(out);
    }

    if (ext === "docx") {
      if (!window.mammoth) throw new Error("docx-lib-unavailable");
      const buf = await file.arrayBuffer();
      let res;
      try {
        res = await mammoth.extractRawText({ arrayBuffer: buf });
      } catch (e) {
        throw new Error("docx-parse-failed");
      }
      if (!res.value || res.value.trim().length < 10) throw new Error("docx-no-text");
      return truncateText(res.value);
    }

    throw new Error("unsupported-type");
  }

  function friendlyFileError(err, filename) {
    const messages = {
      "unsupported-type": "That file type isn't supported — use .pdf, .docx, or .txt.",
      "empty-file": filename + " is empty.",
      "too-large": filename + " is over 15MB — try a smaller file or paste the text instead.",
      "pdf-lib-unavailable": "PDF reader didn't load — check your connection and retry, or paste text instead.",
      "docx-lib-unavailable": "Word reader didn't load — check your connection and retry, or paste text instead.",
      "pdf-parse-failed": "Couldn't open " + filename + " — it may be corrupted or password-protected.",
      "docx-parse-failed": "Couldn't open " + filename + " — it may be corrupted.",
      "pdf-no-text": filename + " looks like a scanned image with no selectable text — paste the text instead.",
      "docx-no-text": filename + " appears to be empty — paste the text instead.",
    };
    return messages[err.message] || "Couldn't read " + filename + " — paste text instead.";
  }

  function wireUpload(zoneEl, inputEl, nameEl, textEl) {
    zoneEl.addEventListener("click", () => inputEl.click());
    ["dragover", "dragenter"].forEach((ev) =>
      zoneEl.addEventListener(ev, (e) => {
        e.preventDefault();
        zoneEl.classList.add("drag");
      })
    );
    ["dragleave", "drop"].forEach((ev) =>
      zoneEl.addEventListener(ev, (e) => {
        e.preventDefault();
        zoneEl.classList.remove("drag");
      })
    );
    zoneEl.addEventListener("drop", (e) => {
      if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });
    inputEl.addEventListener("change", (e) => {
      if (e.target.files[0]) handleFile(e.target.files[0]);
    });

    let readToken = 0;

    async function handleFile(file) {
      const myToken = ++readToken;
      zoneEl.classList.add("busy");
      nameEl.textContent = "Reading " + file.name + "…";
      nameEl.style.color = "var(--ink-faint)";
      try {
        const text = await extractText(file);
        if (myToken !== readToken) return;
        textEl.value = text.trim();
        setFilename(file.name);
        updateAnalyzeState();
      } catch (err) {
        if (myToken !== readToken) return;
        nameEl.textContent = friendlyFileError(err, file.name);
        nameEl.style.color = "var(--red)";
      } finally {
        if (myToken === readToken) zoneEl.classList.remove("busy");
        inputEl.value = "";
      }
    }

    function setFilename(name) {
      nameEl.innerHTML = "";
      const label = document.createElement("span");
      label.textContent = "Loaded " + name;
      label.style.color = "var(--green)";
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "clearlink";
      clear.textContent = "clear";
      clear.addEventListener("click", (e) => {
        e.stopPropagation();
        readToken++;
        textEl.value = "";
        nameEl.textContent = "";
        updateAnalyzeState();
      });
      nameEl.appendChild(label);
      nameEl.appendChild(clear);
    }
  }
  wireUpload(els.resumeZone, els.resumeFile, els.resumeName, els.resumeText);
  wireUpload(els.jdZone, els.jdFile, els.jdName, els.jdText);

  els.sample.addEventListener("click", () => {
    els.resumeText.value = SAMPLE_RESUME;
    els.jdText.value = SAMPLE_JD;
    els.resumeName.textContent = "";
    els.jdName.textContent = "";
    els.results.innerHTML = "";
    updateAnalyzeState();
  });

  function tagHtml(text, tone) {
    const map = {
      match: ["var(--green-bg)", "var(--green)", "\u2713"],
      partial: ["var(--amber-bg)", "var(--amber)", "~"],
      missing: ["var(--red-bg)", "var(--red)", "\u2715"],
    };
    const [bg, fg, mark] = map[tone];
    return (
      '<span class="tag" style="background:' + bg + "; color:" + fg + ';">' +
      '<span style="font-family:var(--mono); font-size:11px;">' + mark + "</span>" +
      text + "</span>"
    );
  }

  function escapeHtml(str) {
    const d = document.createElement("div");
    d.textContent = str || "";
    return d.innerHTML;
  }

  function renderResults(r) {
    const score = Math.max(0, Math.min(100, Math.round(r.score || 0)));
    const angle = (score / 100) * 289;
    const matched = (r.matched || []).map((s) => tagHtml(s, "match")).join("");
    const partial = (r.partial || []).map((s) => tagHtml(s, "partial")).join("");
    const missing = (r.missing || []).map((s) => tagHtml(s, "missing")).join("");
    const suggestions = (r.suggestions || [])
      .map(
        (s, i) =>
          '<div style="display:grid; grid-template-columns:20px 1fr; gap:14px; padding:16px 0; border-top:' +
          (i === 0 ? "none" : "1px solid var(--rule)") +
          ';">' +
          '<div style="font-family:var(--serif); font-size:20px; color:var(--red); line-height:1; padding-top:2px;">\u2227</div>' +
          "<div>" +
          '<p style="font-family:var(--sans); font-size:13px; color:var(--ink-faint); text-decoration:line-through; text-decoration-color:var(--red-soft); margin:0 0 6px;">' +
          escapeHtml(s.original) +
          "</p>" +
          '<p style="font-family:var(--sans); font-size:14px; color:var(--ink); margin:0 0 6px; line-height:1.5;">' +
          escapeHtml(s.rewritten) +
          "</p>" +
          '<p style="font-family:var(--serif); font-size:12px; font-style:italic; color:var(--green); margin:0;">' +
          escapeHtml(s.reason) +
          "</p>" +
          "</div></div>"
      )
      .join("");

    els.results.innerHTML =
      '<div style="display:flex; gap:24px; align-items:center; border-top:1px solid var(--rule); border-bottom:1px solid var(--rule); padding:24px 0; margin:24px 0 28px;">' +
      '<div style="position:relative; width:100px; height:100px; flex-shrink:0;">' +
      '<svg viewBox="0 0 108 108" width="100" height="100">' +
      '<circle cx="54" cy="54" r="46" fill="none" stroke="var(--rule)" stroke-width="2"></circle>' +
      '<circle cx="54" cy="54" r="46" fill="none" stroke="var(--red)" stroke-width="2.5" stroke-dasharray="' +
      angle +
      ' 289" stroke-linecap="round" transform="rotate(-90 54 54)"></circle>' +
      "</svg>" +
      '<div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center;">' +
      '<span style="font-family:var(--serif); font-size:28px; color:var(--ink); line-height:1;">' + score + "</span>" +
      '<span style="font-family:var(--mono); font-size:10px; color:var(--ink-faint); letter-spacing:0.06em; margin-top:2px;">/ 100</span>' +
      "</div></div>" +
      "<div><div class=\"label\">Editor's note</div>" +
      '<p style="font-family:var(--serif); font-size:17px; margin:0; color:var(--ink); max-width:520px;">' +
      escapeHtml(r.verdict || "") +
      "</p></div></div>" +
      '<div style="margin-bottom:28px;">' + matched + partial + missing + "</div>" +
      (suggestions ? '<div class="label">Margin notes</div><div>' + suggestions + "</div>" : "");
  }

  function extractJsonObject(text) {
    const stripped = text.replace(/^```json\s*|^```\s*|```$/g, "").trim();
    const start = stripped.indexOf("{");
    const end = stripped.lastIndexOf("}");
    if (start === -1 || end === -1 || end < start) throw new Error("no-json-found");
    return JSON.parse(stripped.slice(start, end + 1));
  }

  function validateResult(r) {
    if (typeof r !== "object" || r === null) throw new Error("bad-shape");
    if (typeof r.score !== "number" || Number.isNaN(r.score)) r.score = 0;
    r.verdict = typeof r.verdict === "string" ? r.verdict : "";
    r.matched = Array.isArray(r.matched) ? r.matched.filter((x) => typeof x === "string") : [];
    r.partial = Array.isArray(r.partial) ? r.partial.filter((x) => typeof x === "string") : [];
    r.missing = Array.isArray(r.missing) ? r.missing.filter((x) => typeof x === "string") : [];
    r.suggestions = Array.isArray(r.suggestions) ? r.suggestions.filter((s) => s && typeof s === "object") : [];
    return r;
  }

  async function callServerWithRetry(payload, attempts) {
    let lastErr;
    for (let i = 0; i < attempts; i++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 32000);
      try {
        const resp = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (resp.status === 429) {
          lastErr = new Error("rate-limited");
          await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
          continue;
        }
        if (resp.status >= 500) {
          lastErr = new Error("server-error");
          await new Promise((r) => setTimeout(r, 800 * (i + 1)));
          continue;
        }
        if (!resp.ok) {
          let detail = "";
          try {
            const errBody = await resp.json();
            detail = (errBody && errBody.error) || "";
          } catch (e) {}
          throw new Error("request-failed" + (detail ? ": " + detail : ""));
        }

        const data = await resp.json();
        if (!data || !Array.isArray(data.content) || data.content.length === 0) {
          throw new Error("empty-response");
        }
        return data;
      } catch (err) {
        clearTimeout(timeout);
        if (err.name === "AbortError") {
          lastErr = new Error("timeout");
          continue;
        }
        if (err.message && err.message.startsWith("request-failed")) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error("failed");
  }

  const STATUS_MESSAGES = {
    "rate-limited": "The analyzer is busy — please try again in a moment.",
    "server-error": "The analyzer had a hiccup — please try again.",
    timeout: "That took too long — check your connection and try again.",
    "empty-response": "Got an empty response — please try again.",
    "no-json-found": "Couldn't parse the result — please try again.",
    "bad-shape": "Got an unexpected result — please try again.",
  };

  els.analyze.addEventListener("click", async () => {
    if (els.analyze.disabled) return;
    const resumeVal = els.resumeText.value.trim();
    const jdVal = els.jdText.value.trim();
    if (resumeVal.length <= 40 || jdVal.length <= 40) {
      setStatus("Add a bit more text to both fields before analyzing.", true);
      return;
    }

    els.analyze.disabled = true;
    els.sample.disabled = true;
    els.analyze.textContent = "Marking up…";
    setStatus("");
    els.results.innerHTML = "";

    try {
      const data = await callServerWithRetry({ resume: resumeVal, jd: jdVal }, 3);
      const text = data.content.map((b) => b.text || "").join("").trim();
      if (!text) throw new Error("empty-response");
      const parsed = validateResult(extractJsonObject(text));
      renderResults(parsed);
    } catch (err) {
      const key = (err && err.message) || "";
      const msg = STATUS_MESSAGES[key] || err.message || "Something went wrong — try Analyze again.";
      setStatus(msg, true);
    } finally {
      els.analyze.disabled = false;
      els.sample.disabled = false;
      els.analyze.textContent = "Analyze fit";
      updateAnalyzeState();
    }
  });
})();
