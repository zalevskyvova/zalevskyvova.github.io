(() => {
  "use strict";

  const SAMPLE_CSV = `Platform,Export Format,Merged Cells,Price
Wikipedia,Google Sheets TSV,Expanded automatically,Free
Yahoo Finance,UTF-8 Excel CSV,Formula-safe,Free
React ARIA Grid,"Markdown | JSON",Supported,Free`;

  const rawInput = document.getElementById("rawInput");
  const delimSelect = document.getElementById("delimSelect");
  const alignSelect = document.getElementById("alignSelect");
  const padCheck = document.getElementById("padCheck");
  const outArea = document.getElementById("outArea");
  const statusEl = document.getElementById("statusEl");
  const fileInput = document.getElementById("fileInput");

  function detectDelimiter(text) {
    const sample = text.split(/\r?\n/).slice(0, 5).join("\n");
    const counts = { "\t": 0, ",": 0, ";": 0 };
    let inQuotes = false;
    for (let i = 0; i < sample.length; i++) {
      const ch = sample[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && counts[ch] !== undefined) counts[ch]++;
    }
    if (counts["\t"] >= counts[","] && counts["\t"] >= counts[";"] && counts["\t"] > 0) return "\t";
    if (counts[";"] > counts[","]) return ";";
    return ",";
  }

  function parseDelimited(text, delim) {
    const rows = [];
    let row = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delim) {
          row.push(cur);
          cur = "";
        } else if (ch === "\r" && next === "\n") {
          row.push(cur);
          rows.push(row);
          row = [];
          cur = "";
          i++;
        } else if (ch === "\n" || ch === "\r") {
          row.push(cur);
          rows.push(row);
          row = [];
          cur = "";
        } else {
          cur += ch;
        }
      }
    }
    if (cur.length > 0 || row.length > 0) {
      row.push(cur);
      rows.push(row);
    }
    return rows.filter((r) => r.some((c) => c.trim().length > 0));
  }

  function toMarkdown(rows, align, pad) {
    if (!rows.length) return "";
    const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const norm = rows.map((r) =>
      Array.from({ length: colCount }, (_, i) =>
        String(r[i] ?? "").replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ").trim()
      )
    );
    const widths = Array.from({ length: colCount }, (_, c) =>
      Math.max(3, ...norm.map((r) => r[c].length))
    );
    const fmtCell = (val, c) => (pad ? val.padEnd(widths[c], " ") : val);
    const sepCell = (c) => {
      const w = pad ? widths[c] : 3;
      if (align === "center") return ":" + "-".repeat(Math.max(1, w - 2)) + ":";
      if (align === "right") return "-".repeat(Math.max(2, w - 1)) + ":";
      return "-".repeat(w);
    };
    const rowStr = (r) => "| " + r.map((v, c) => fmtCell(v, c)).join(" | ") + " |";
    const sepStr = "| " + Array.from({ length: colCount }, (_, c) => sepCell(c)).join(" | ") + " |";
    return [rowStr(norm[0]), sepStr, ...norm.slice(1).map(rowStr)].join("\n") + "\n";
  }

  function convert() {
    const text = rawInput.value.replace(/^\uFEFF/, "");
    if (!text.trim()) {
      outArea.value = "";
      statusEl.textContent = "Ready. Paste CSV/TSV or click Load Sample.";
      return;
    }
    const delim = delimSelect.value === "auto" ? detectDelimiter(text) : delimSelect.value;
    const rows = parseDelimited(text, delim);
    if (!rows.length) {
      outArea.value = "";
      statusEl.textContent = "No rows detected.";
      return;
    }
    outArea.value = toMarkdown(rows, alignSelect.value, padCheck.checked);
    const delimName = delim === "\t" ? "TAB" : delim === ";" ? "SEMICOLON" : "COMMA";
    const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    statusEl.textContent = `Converted ${rows.length} rows x ${cols} columns (delimiter: ${delimName}).`;
  }

  document.getElementById("uploadBtn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      rawInput.value = String(reader.result || "");
      convert();
    };
    reader.readAsText(file);
  });
  document.getElementById("sampleBtn").addEventListener("click", () => {
    rawInput.value = SAMPLE_CSV;
    convert();
  });
  document.getElementById("clearBtn").addEventListener("click", () => {
    rawInput.value = "";
    convert();
  });
  rawInput.addEventListener("input", convert);
  delimSelect.addEventListener("change", convert);
  alignSelect.addEventListener("change", convert);
  padCheck.addEventListener("change", convert);

  document.getElementById("copyBtn").addEventListener("click", async () => {
    if (!outArea.value) return;
    try {
      await navigator.clipboard.writeText(outArea.value);
      statusEl.textContent = "Copied Markdown table to clipboard.";
    } catch {
      outArea.focus();
      outArea.select();
      statusEl.textContent = "Clipboard access unavailable. Output selected: press Ctrl+C (or Cmd+C) to copy manually.";
    }
  });

  document.getElementById("downloadBtn").addEventListener("click", () => {
    if (!outArea.value) return;
    const blob = new Blob([outArea.value], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "table.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusEl.textContent = "Downloaded table.md.";
  });

  rawInput.value = SAMPLE_CSV;
  convert();
})();
