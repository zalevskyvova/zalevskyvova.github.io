(() => {
  "use strict";

  const SAMPLE_CSV = `author,rating,date,body
Northwind Shop,1,2026-11-18,"Billing jumped from $45 to $150 after a quiet plan change. Support took 5 days to reply."
Northwind Shop,1,2026-11-18,"Billing jumped from $45 to $150 after a quiet plan change. Support took 5 days to reply."
Boreal Goods,2,2026-11-20,"Flows work well, but syncing with Shopify Markets breaks every few weeks."
Cedar & Co,5,2026-11-21,"Best segmentation filters we have tested. Recovered abandoned carts in week one."
Harbor Tech,1,2026-11-24,"Cannot cancel without emailing support and waiting three business days."
Loom Studio,3,2026-11-25,"Good templates, but reporting dashboard is slow on large contact lists."`;

  const csvInput = document.getElementById("csvInput");
  const maxRatingSelect = document.getElementById("maxRatingSelect");
  const statsBox = document.getElementById("statsBox");
  const outArea = document.getElementById("outArea");
  const statusEl = document.getElementById("statusEl");
  const fileInput = document.getElementById("fileInput");

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ",") { row.push(cur); cur = ""; }
        else if (ch === "\r" && next === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; i++; }
        else if (ch === "\n" || ch === "\r") { row.push(cur); rows.push(row); row = []; cur = ""; }
        else cur += ch;
      }
    }
    if (cur.length > 0 || row.length > 0) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim().length > 0));
  }

  function escapeCsv(val) {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCsv(rows) {
    return "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\r\n");
  }

  function findCol(headers, patterns) {
    const lower = headers.map((h) => h.toLowerCase().trim());
    for (const p of patterns) {
      const idx = lower.findIndex((h) => h.includes(p));
      if (idx !== -1) return idx;
    }
    return -1;
  }

  function parseRating(val) {
    const m = String(val || "").replace(",", ".").match(/[0-5](?:\.\d+)?/);
    if (!m) return null;
    const n = parseFloat(m[0]);
    return n >= 0 && n <= 5 ? n : null;
  }

  function analyze() {
    const text = csvInput.value.replace(/^\uFEFF/, "");
    if (!text.trim()) {
      outArea.value = "";
      statsBox.textContent = "Load a CSV to see rating breakdown and duplicate count.";
      statusEl.textContent = "Ready. Paste a CSV or click Load Sample.";
      return;
    }
    const rows = parseCsv(text);
    if (rows.length < 2) {
      outArea.value = "";
      statsBox.textContent = "Need a header row plus at least one review row.";
      return;
    }
    const headers = rows[0];
    const dataRows = rows.slice(1);
    const ratingIdx = findCol(headers, ["rating", "star", "score"]);
    const authorIdx = findCol(headers, ["author", "user", "name", "reviewer"]);
    const bodyIdx = findCol(headers, ["body", "text", "review", "comment", "content"]);

    const seen = new Set();
    const unique = [];
    let dupes = 0;
    for (const r of dataRows) {
      const key = [
        authorIdx >= 0 ? (r[authorIdx] || "") : "",
        bodyIdx >= 0 ? (r[bodyIdx] || "") : r.join("|")
      ].join("::").toLowerCase().replace(/\s+/g, " ").trim();
      if (seen.has(key)) { dupes++; continue; }
      seen.add(key);
      unique.push(r);
    }

    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    let rated = 0;
    for (const r of unique) {
      const val = ratingIdx >= 0 ? parseRating(r[ratingIdx]) : null;
      if (val !== null) {
        sum += val;
        rated++;
        const bucket = Math.min(5, Math.max(1, Math.round(val)));
        counts[bucket]++;
      }
    }

    const mode = maxRatingSelect.value;
    const filtered = unique.filter((r) => {
      if (mode === "all" || ratingIdx < 0) return true;
      const val = parseRating(r[ratingIdx]);
      if (val === null) return false;
      if (mode === "2") return val <= 2;
      if (mode === "3") return val <= 3;
      if (mode === "5only") return val >= 4.5;
      return true;
    });

    const avg = rated ? (sum / rated).toFixed(2) : "n/a";
    statsBox.textContent = `Unique: ${unique.length} (removed ${dupes} duplicates) | Avg rating: ${avg} | 5*: ${counts[5]}, 4*: ${counts[4]}, 3*: ${counts[3]}, 2*: ${counts[2]}, 1*: ${counts[1]} | Showing: ${filtered.length}`;
    outArea.value = toCsv([headers, ...filtered]);
    statusEl.textContent = `Ready to copy or download ${filtered.length} filtered reviews (UTF-8 BOM, Excel formula-safe).`;
  }

  document.getElementById("uploadBtn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      csvInput.value = String(reader.result || "");
      analyze();
    };
    reader.readAsText(file);
  });
  document.getElementById("sampleBtn").addEventListener("click", () => {
    csvInput.value = SAMPLE_CSV;
    analyze();
  });
  document.getElementById("clearBtn").addEventListener("click", () => {
    csvInput.value = "";
    analyze();
  });
  csvInput.addEventListener("input", analyze);
  maxRatingSelect.addEventListener("change", analyze);

  document.getElementById("copyBtn").addEventListener("click", async () => {
    if (!outArea.value) return;
    try {
      await navigator.clipboard.writeText(outArea.value);
      statusEl.textContent = "Copied filtered CSV to clipboard.";
    } catch {
      outArea.focus();
      outArea.select();
      statusEl.textContent = "Clipboard access unavailable. Output selected: press Ctrl+C (or Cmd+C) to copy manually.";
    }
  });

  document.getElementById("downloadBtn").addEventListener("click", () => {
    if (!outArea.value) return;
    const blob = new Blob([outArea.value], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reviews-clean.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusEl.textContent = "Downloaded reviews-clean.csv.";
  });

  csvInput.value = SAMPLE_CSV;
  analyze();
})();
