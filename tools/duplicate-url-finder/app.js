(() => {
  "use strict";

  const SAMPLE = [
    "https://example.org/rail/timetable/ | Rail Timetable",
    "https://example.org/rail/timetable?utm_source=email | Rail Timetable Email",
    "https://example.org/hotels/shortlist | City Hotel",
    "https://example.org/hotels/shortlist#rates | City Hotel Rates",
    "https://example.com/research/notes | Research Notes",
    "https://example.org/rail/timetable | Rail Timetable Duplicate"
  ].join("\n");

  function safeHttpUrl(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      if (u.username || u.password) return null;
      return u;
    } catch {
      return null;
    }
  }

  function normalizeUrl(raw, opts) {
    const u = safeHttpUrl(raw);
    if (!u) return null;
    if (opts && opts.stripUtm) {
      Array.from(u.searchParams.keys()).forEach((k) => {
        if (/^utm_/i.test(k)) u.searchParams.delete(k);
      });
    }
    if (opts && opts.stripHash) u.hash = "";
    let s = u.toString();
    if (opts && opts.stripTrailingSlash && u.pathname.length > 1 && u.pathname.endsWith("/")) {
      u.pathname = u.pathname.replace(/\/+$/, "");
      s = u.toString();
    } else if (opts && opts.stripTrailingSlash && u.pathname === "/" && !u.search && !u.hash) {
      s = u.origin;
    }
    return s;
  }

  function extractEntries(text) {
    const raw = String(text || "").trim();
    if (!raw) return [];
    const entries = [];
    if (raw.startsWith("{") || raw.startsWith("[")) {
      try {
        const obj = JSON.parse(raw);
        const walk = (node) => {
          if (!node || typeof node !== "object") return;
          if (Array.isArray(node)) { node.forEach(walk); return; }
          if (typeof node.url === "string") {
            const u = safeHttpUrl(node.url);
            if (u) entries.push({ url: u.href, title: typeof node.title === "string" && node.title.trim() ? node.title.trim() : u.href });
          }
          Object.values(node).forEach((v) => { if (v && typeof v === "object") walk(v); });
        };
        walk(obj);
        if (entries.length > 0) return entries;
      } catch {
        // Fall through to line extraction
      }
    }
    if (/<A\b[^>]*HREF=/i.test(raw)) {
      const re = /<A\b[^>]*HREF\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/A>/gi;
      let m;
      while ((m = re.exec(raw)) !== null) {
        const href = (m[1] || m[2] || m[3] || "").replace(/&amp;/gi, "&");
        const u = safeHttpUrl(href);
        if (u) {
          const title = (m[4] || "").replace(/<[^>]+>/g, "").trim() || u.href;
          entries.push({ url: u.href, title });
        }
      }
      if (entries.length > 0) return entries;
    }
    raw.split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) return;
      const pipe = t.indexOf("|");
      if (pipe > 0) {
        const u = safeHttpUrl(t.slice(0, pipe).trim());
        if (u) {
          entries.push({ url: u.href, title: t.slice(pipe + 1).trim() || u.href });
          return;
        }
      }
      const match = t.match(/https?:\/\/[^\s)>"']+/i);
      if (match) {
        const u = safeHttpUrl(match[0]);
        if (u) entries.push({ url: u.href, title: u.href });
      }
    });
    return entries;
  }

  function findDuplicates(text, opts) {
    const entries = extractEntries(text);
    const map = new Map();
    const unique = [];
    entries.forEach((e) => {
      const key = normalizeUrl(e.url, opts);
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, [e]);
        unique.push({ key, title: e.title, url: e.url });
      } else {
        map.get(key).push(e);
      }
    });
    const groups = [];
    let extraCopies = 0;
    map.forEach((items, key) => {
      if (items.length > 1) {
        extraCopies += items.length - 1;
        groups.push({ key, count: items.length, items });
      }
    });
    groups.sort((a, b) => b.count - a.count);
    return { total: entries.length, uniqueCount: unique.length, groupCount: groups.length, extraCopies, groups, unique };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { findDuplicates, normalizeUrl, extractEntries, safeHttpUrl };
  }
  if (typeof document === "undefined") return;

  const inputEl = document.getElementById("url-input");
  const fileEl = document.getElementById("dup-file");
  const loadSampleBtn = document.getElementById("load-sample-btn");
  const analyzeBtn = document.getElementById("analyze-btn");
  const clearBtn = document.getElementById("clear-btn");
  const optSlash = document.getElementById("opt-slash");
  const optHash = document.getElementById("opt-hash");
  const optUtm = document.getElementById("opt-utm");
  const statusEl = document.getElementById("file-status");
  const errEl = document.getElementById("error-banner");
  const resultsEl = document.getElementById("results-section");
  const dupesList = document.getElementById("dupes-list");
  const copyCleanBtn = document.getElementById("copy-clean-btn");
  const dlTxtBtn = document.getElementById("dl-txt-btn");
  const dlMdBtn = document.getElementById("dl-md-btn");

  let lastRes = null;

  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function runAnalyze() {
    errEl.hidden = true;
    const text = inputEl.value;
    if (!text.trim()) {
      resultsEl.hidden = true;
      lastRes = null;
      statusEl.textContent = "Paste URLs or load a file first.";
      return;
    }
    const res = findDuplicates(text, {
      stripTrailingSlash: optSlash.checked,
      stripHash: optHash.checked,
      stripUtm: optUtm.checked,
    });
    lastRes = res;
    if (res.total === 0) {
      errEl.textContent = "No valid HTTP or HTTPS URLs found.";
      errEl.hidden = false;
      resultsEl.hidden = true;
      return;
    }
    resultsEl.hidden = false;
    document.getElementById("stat-total").textContent = String(res.total);
    document.getElementById("stat-unique").textContent = String(res.uniqueCount);
    document.getElementById("stat-groups").textContent = String(res.groupCount);
    document.getElementById("stat-extra").textContent = String(res.extraCopies);
    dupesList.textContent = "";
    if (res.groups.length === 0) {
      const p = document.createElement("p");
      p.className = "muted-note";
      p.textContent = "No duplicate URLs found with the current options.";
      dupesList.appendChild(p);
    } else {
      res.groups.slice(0, 200).forEach((g) => {
        const card = document.createElement("div");
        card.className = "dupe-group";
        const head = document.createElement("div");
        head.className = "dupe-head";
        const uEl = document.createElement("strong");
        uEl.className = "tree-leaf-url";
        uEl.textContent = g.key;
        const badge = document.createElement("span");
        badge.className = "dupe-badge";
        badge.textContent = `${g.count}x`;
        head.appendChild(uEl);
        head.appendChild(badge);
        card.appendChild(head);
        g.items.slice(0, 5).forEach((it) => {
          const line = document.createElement("div");
          line.className = "tree-leaf-title";
          line.textContent = it.title !== it.url ? `${it.title} (${it.url})` : it.url;
          card.appendChild(line);
        });
        dupesList.appendChild(card);
      });
    }
    statusEl.textContent = `Checked ${res.total} URL(s): ${res.extraCopies} duplicate(s) found.`;
  }

  loadSampleBtn.addEventListener("click", () => { inputEl.value = SAMPLE; runAnalyze(); });
  analyzeBtn.addEventListener("click", runAnalyze);
  [optSlash, optHash, optUtm].forEach((el) => el.addEventListener("change", () => { if (inputEl.value.trim()) runAnalyze(); }));
  clearBtn.addEventListener("click", () => {
    inputEl.value = "";
    fileEl.value = "";
    lastRes = null;
    errEl.hidden = true;
    resultsEl.hidden = true;
    dupesList.textContent = "";
    statusEl.textContent = "Cleared.";
  });
  fileEl.addEventListener("change", () => {
    const f = fileEl.files && fileEl.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      inputEl.value = String(reader.result || "");
      statusEl.textContent = `Loaded file: ${f.name}`;
      runAnalyze();
    };
    reader.readAsText(f);
  });
  copyCleanBtn.addEventListener("click", () => {
    if (!lastRes) return;
    const txt = lastRes.unique.map((u) => u.url).join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => { statusEl.textContent = `Copied ${lastRes.uniqueCount} unique URL(s).`; }).catch(() => {});
    }
  });
  dlTxtBtn.addEventListener("click", () => {
    if (!lastRes) return;
    downloadFile("unique-urls.txt", lastRes.unique.map((u) => `${u.url} | ${u.title}`).join("\n"), "text/plain;charset=utf-8");
  });
  dlMdBtn.addEventListener("click", () => {
    if (!lastRes) return;
    downloadFile("unique-urls.md", lastRes.unique.map((u) => `- [${u.title.replace(/[\[\]]/g, "")}](${u.url})`).join("\n"), "text/markdown;charset=utf-8");
  });
})();
