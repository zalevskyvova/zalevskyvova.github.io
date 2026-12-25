(() => {
  "use strict";

  const SAMPLE_HTML = `<table>
  <tr><th>Region</th><th colspan="2">2026 Revenue</th></tr>
  <tr><td rowspan="2">Europe</td><td>Q1: $124,500</td><td>+14%</td></tr>
  <tr><td>Q2: $148,200</td><td>+19%</td></tr>
  <tr><td>North America</td><td>$310,000</td><td>+22%</td></tr>
</table>`;

  const htmlInput = document.getElementById("htmlInput");
  const formatSelect = document.getElementById("formatSelect");
  const outArea = document.getElementById("outArea");
  const statusEl = document.getElementById("statusEl");

  function parseTableMatrix(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const table = doc.querySelector("table");
    if (!table) return [];
    const rows = Array.from(table.querySelectorAll("tr"));
    const grid = [];
    rows.forEach((tr, rIdx) => {
      if (!grid[rIdx]) grid[rIdx] = [];
      let cIdx = 0;
      for (const cell of Array.from(tr.children)) {
        if (cell.tagName !== "TD" && cell.tagName !== "TH") continue;
        while (grid[rIdx][cIdx] !== undefined) cIdx++;
        const cs = Math.max(1, parseInt(cell.getAttribute("colspan") || "1", 10) || 1);
        const rs = Math.max(1, parseInt(cell.getAttribute("rowspan") || "1", 10) || 1);
        const clone = cell.cloneNode(true);
        clone.querySelectorAll("script, style").forEach((n) => n.remove());
        const text = (clone.textContent || "").replace(/\s+/g, " ").trim();
        for (let r = 0; r < rs; r++) {
          if (!grid[rIdx + r]) grid[rIdx + r] = [];
          for (let c = 0; c < cs; c++) {
            grid[rIdx + r][cIdx + c] = text;
          }
        }
        cIdx += cs;
      }
    });
    const width = grid.reduce((m, r) => Math.max(m, r.length), 0);
    return grid
      .filter((r) => r.some((v) => v && v.length > 0))
      .map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
  }

  function escapeCsv(val) {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(m) {
    return "\uFEFF" + m.map((r) => r.map(escapeCsv).join(",")).join("\r\n");
  }

  function toTSV(m) {
    return m.map((r) => r.map((c) => String(c ?? "").replace(/[\t\r\n]+/g, " ").trim()).join("\t")).join("\n");
  }

  function toMarkdown(m) {
    if (!m.length) return "";
    const cols = m[0].length;
    const esc = (v) => String(v ?? "").replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ").trim();
    const rowStr = (r) => "| " + Array.from({ length: cols }, (_, i) => esc(r[i])).join(" | ") + " |";
    return [rowStr(m[0]), "| " + Array(cols).fill("---").join(" | ") + " |", ...m.slice(1).map(rowStr)].join("\n") + "\n";
  }

  function toJSON(m) {
    if (!m.length) return "[]";
    const used = new Map();
    const headers = m[0].map((h, i) => {
      const base = String(h || "").trim() || `Column_${i + 1}`;
      const n = used.get(base) || 0;
      used.set(base, n + 1);
      return n === 0 ? base : `${base}_${n + 1}`;
    });
    const out = m.slice(1).map((r) => {
      const obj = {};
      headers.forEach((k, i) => { obj[k] = r[i] ?? ""; });
      return obj;
    });
    return JSON.stringify(out, null, 2);
  }

  function convert() {
    const m = parseTableMatrix(htmlInput.value);
    if (!m.length) {
      outArea.value = "";
      statusEl.textContent = htmlInput.value.trim()
        ? "No <table> element found in input HTML."
        : "Ready. Paste an HTML <table> or click Load Sample.";
      return;
    }
    const fmt = formatSelect.value;
    outArea.value = fmt === "csv" ? toCSV(m) : fmt === "tsv" ? toTSV(m) : fmt === "json" ? toJSON(m) : toMarkdown(m);
    statusEl.textContent = `Converted ${m.length} rows x ${m[0].length} columns to ${fmt.toUpperCase()}.`;
  }

  document.getElementById("sampleBtn").addEventListener("click", () => {
    htmlInput.value = SAMPLE_HTML;
    convert();
  });
  document.getElementById("clearBtn").addEventListener("click", () => {
    htmlInput.value = "";
    convert();
  });
  htmlInput.addEventListener("input", convert);
  formatSelect.addEventListener("change", convert);

  document.getElementById("copyBtn").addEventListener("click", async () => {
    if (!outArea.value) return;
    try {
      await navigator.clipboard.writeText(outArea.value);
      statusEl.textContent = "Copied output to clipboard.";
    } catch {
      outArea.focus();
      outArea.select();
      statusEl.textContent = "Clipboard access unavailable. Output selected: press Ctrl+C (or Cmd+C) to copy manually.";
    }
  });

  document.getElementById("downloadBtn").addEventListener("click", () => {
    if (!outArea.value) return;
    const extMap = { markdown: "md", csv: "csv", tsv: "tsv", json: "json" };
    const ext = extMap[formatSelect.value] || "txt";
    const blob = new Blob([outArea.value], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `table-export.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusEl.textContent = `Downloaded table-export.${ext}.`;
  });

  htmlInput.value = SAMPLE_HTML;
  convert();
})();
