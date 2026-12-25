(() => {
  "use strict";

  const SAMPLE_CSV = `Platform,Author,Rating,Date,Title,Review
Shopify,Store A,1,2026-11-18,Unexpected tier jump,"Our monthly bill jumped after bot signups filled inactive profiles we never emailed."
Shopify,Store B,2,2026-11-15,No human support,"Could not reach a real person when flows broke unless we upgraded to a higher plan."
Shopify,Store C,1,2026-11-10,Billed after uninstall,"Uninstalled the app inside Shopify and still received a charge the next month."`;

  const PRESETS = {
    pain_points:
      "Act as a senior Product Manager and Customer Researcher. Analyze the customer reviews below and provide:\n" +
      "1. Top 5 recurring pain points (with frequency estimate and direct quotes).\n" +
      "2. Most requested missing features or improvements.\n" +
      "3. Main reasons users switch away or ask for refunds.\n" +
      "4. Concrete opportunities for a competing product to win these users.",
    marketing:
      "Act as a direct-response copywriter. Using the Voice of Customer reviews below, extract:\n" +
      "1. Exact phrases customers use to describe their problem before buying.\n" +
      "2. Top benefits and outcomes customers praise most.\n" +
      "3. Common objections and how to address them on a landing page.\n" +
      "4. 5 headline ideas based on real customer language.",
    summary:
      "Summarize the customer reviews below into an executive brief:\n" +
      "- Overall sentiment breakdown (positive vs negative themes).\n" +
      "- Top 3 strengths.\n" +
      "- Top 3 weaknesses.\n" +
      "- Actionable next steps prioritized by impact."
  };

  const csvInput = document.getElementById("csvInput");
  const csvFile = document.getElementById("csvFile");
  const presetSelect = document.getElementById("presetSelect");
  const promptOut = document.getElementById("promptOut");
  const statusEl = document.getElementById("statusEl");

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    const clean = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { field += '"'; i++; }
        else if (ch === '"') { inQuotes = false; }
        else { field += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === ",") { row.push(field.trim()); field = ""; }
        else if (ch === "\r" && next === "\n") { row.push(field.trim()); rows.push(row); row = []; field = ""; i++; }
        else if (ch === "\n") { row.push(field.trim()); rows.push(row); row = []; field = ""; }
        else { field += ch; }
      }
    }
    if (field.length || row.length) {
      row.push(field.trim());
      rows.push(row);
    }
    return rows.filter((r) => r.some((c) => c.length > 0));
  }

  function buildPrompt() {
    const rows = parseCsv(csvInput.value);
    if (rows.length < 2) {
      promptOut.value = "";
      statusEl.textContent = "Paste a CSV with a header row and at least 1 review row.";
      return;
    }
    const headers = rows[0].map((h) => h.toLowerCase());
    const findIdx = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));
    const iTitle = findIdx(["title", "headline", "subject"]);
    const iBody = findIdx(["review", "body", "text", "comment", "content"]);
    const iRating = findIdx(["rating", "stars", "score"]);
    const iAuthor = findIdx(["author", "user", "name"]);
    const iDate = findIdx(["date", "time"]);

    const items = rows.slice(1);
    const parts = [PRESETS[presetSelect.value] || PRESETS.pain_points, "\n---\n", `# Customer Reviews (${items.length})\n`];
    items.forEach((r, idx) => {
      const title = iTitle >= 0 ? r[iTitle] : "";
      const body = iBody >= 0 ? r[iBody] : r.join(" | ");
      const meta = [
        iRating >= 0 && r[iRating] ? `Rating: ${r[iRating]}` : "",
        iDate >= 0 && r[iDate] ? r[iDate] : "",
        iAuthor >= 0 && r[iAuthor] ? r[iAuthor] : ""
      ].filter(Boolean).join(" | ");
      parts.push(`## ${idx + 1}. ${title || "Review"}`);
      if (meta) parts.push(`*${meta}*`);
      parts.push(body + "\n");
    });
    const out = parts.join("\n").trim() + "\n";
    promptOut.value = out;
    const approxTokens = Math.round(out.length / 4);
    statusEl.textContent = `Built prompt for ${items.length} reviews (~${approxTokens} tokens).`;
  }

  csvFile.addEventListener("change", () => {
    const file = csvFile.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      csvInput.value = String(reader.result || "");
      buildPrompt();
    };
    reader.readAsText(file);
  });

  document.getElementById("sampleBtn").addEventListener("click", () => {
    csvInput.value = SAMPLE_CSV;
    buildPrompt();
  });
  document.getElementById("clearBtn").addEventListener("click", () => {
    csvInput.value = "";
    buildPrompt();
  });
  csvInput.addEventListener("input", buildPrompt);
  presetSelect.addEventListener("change", buildPrompt);

  document.getElementById("copyBtn").addEventListener("click", async () => {
    if (!promptOut.value) return;
    try {
      await navigator.clipboard.writeText(promptOut.value);
      statusEl.textContent = "Prompt copied to clipboard. Paste into ChatGPT or Claude.";
    } catch {
      promptOut.focus();
      promptOut.select();
      statusEl.textContent = "Clipboard access unavailable. Prompt selected: press Ctrl+C (or Cmd+C) to copy manually.";
    }
  });

  csvInput.value = SAMPLE_CSV;
  buildPrompt();
})();
