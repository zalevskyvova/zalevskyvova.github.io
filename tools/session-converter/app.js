(() => {
  "use strict";

  const SAMPLE = [
    "https://example.org/rail/timetable | Central Rail Timetable",
    "https://example.org/hotels/shortlist | City Hotel Shortlist",
    "",
    "https://developer.mozilla.org/en-US/docs/Web/HTML | MDN HTML Reference",
    "https://developer.chrome.com/docs/extensions/reference/api/sidePanel | Chrome Side Panel API"
  ].join("\n");

  function safeUrl(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      if (u.username || u.password) return null;
      return u.href;
    } catch {
      return null;
    }
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseInputToGroups(text) {
    const raw = String(text || "").trim();
    if (!raw) throw new Error("Input is empty.");

    // JSON: Session Buddy collections or TabSpine simple export
    if (raw.startsWith("{") || raw.startsWith("[")) {
      let data;
      try { data = JSON.parse(raw); } catch { throw new Error("Invalid JSON input."); }
      const groups = [];
      if (data && Array.isArray(data.collections)) {
        data.collections.forEach((col, ci) => {
          if (!col || col.private || col.isPrivate) return;
          const colTitle = (col.title || `Collection ${ci + 1}`).trim();
          const fols = Array.isArray(col.folders) ? col.folders : [];
          fols.forEach((fol, fi) => {
            if (!fol || fol.private || fol.isPrivate) return;
            const links = [];
            (fol.links || fol.tabs || []).forEach((ln) => {
              const u = safeUrl(typeof ln === "string" ? ln : ln && ln.url);
              if (u) links.push({ title: (ln && ln.title && ln.title.trim()) || u, url: u });
            });
            if (links.length) groups.push({ title: `${colTitle} / ${(fol.title || `Folder ${fi + 1}`).trim()}`, links });
          });
          const direct = [];
          (col.links || []).forEach((ln) => {
            const u = safeUrl(typeof ln === "string" ? ln : ln && ln.url);
            if (u) direct.push({ title: (ln && ln.title && ln.title.trim()) || u, url: u });
          });
          if (direct.length) groups.push({ title: colTitle, links: direct });
        });
      } else if (data && Array.isArray(data.nodes)) {
        const links = [];
        data.nodes.forEach((n) => {
          if (n && n.url) {
            const u = safeUrl(n.url);
            if (u) links.push({ title: (n.title || u).trim(), url: u });
          }
        });
        if (links.length) groups.push({ title: "TabSpine Export", links });
      } else {
        throw new Error("Unsupported JSON shape. Expected Session Buddy collections or TabSpine JSON.");
      }
      if (!groups.length) throw new Error("No valid HTTP(S) links found in JSON.");
      return groups;
    }

    // Bookmarks HTML
    if (/<DL\b/i.test(raw) || /<A\b[^>]*HREF=/i.test(raw)) {
      const links = [];
      const re = /<A\b[^>]*HREF\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/A>/gi;
      let m;
      while ((m = re.exec(raw)) !== null) {
        const u = safeUrl((m[1] || m[2] || m[3] || "").replace(/&amp;/gi, "&"));
        if (u) {
          const title = (m[4] || "").replace(/<[^>]+>/g, "").replace(/&amp;/gi, "&").trim() || u;
          links.push({ title, url: u });
        }
      }
      if (!links.length) throw new Error("No valid HTTP(S) links found in HTML.");
      return [{ title: "Imported Bookmarks", links }];
    }

    // OneTab .txt or plain / Markdown URLs separated by blank lines
    const blocks = raw.split(/\r?\n\s*\r?\n/);
    const groups = [];
    blocks.forEach((blk, idx) => {
      const links = [];
      let heading = "";
      blk.split(/\r?\n/).forEach((line) => {
        const t = line.trim();
        if (!t) return;
        const hMatch = t.match(/^#+\s+(.+)/);
        if (hMatch && !heading) { heading = hMatch[1].trim(); return; }
        const mdMatch = t.match(/^-\s*\[([^\]]*)\]\((https?:\/\/[^)]+)\)/i);
        if (mdMatch) {
          const u = safeUrl(mdMatch[2]);
          if (u) links.push({ title: mdMatch[1].trim() || u, url: u });
          return;
        }
        const pipe = t.indexOf("|");
        if (pipe > 0) {
          const u = safeUrl(t.slice(0, pipe).trim());
          if (u) { links.push({ title: t.slice(pipe + 1).trim() || u, url: u }); return; }
        }
        const u = safeUrl(t);
        if (u) links.push({ title: u, url: u });
      });
      if (links.length) groups.push({ title: heading || `Session ${idx + 1}`, links });
    });
    if (!groups.length) throw new Error("No valid HTTP(S) URLs found.");
    return groups;
  }

  function convertGroups(groups, format) {
    if (format === "markdown") {
      return groups.map((g) => `## ${g.title}\n\n` + g.links.map((l) => `- [${l.title.replace(/[\[\]]/g, "")}](${l.url})`).join("\n")).join("\n\n");
    }
    if (format === "onetab") {
      return groups.map((g) => g.links.map((l) => `${l.url} | ${l.title}`).join("\n")).join("\n\n");
    }
    if (format === "bookmarks") {
      const body = groups.map((g) => {
        const items = g.links.map((l) => `    <DT><A HREF="${escapeHtml(l.url)}">${escapeHtml(l.title)}</A>`).join("\n");
        return `  <DT><H3>${escapeHtml(g.title)}</H3>\n  <DL><p>\n${items}\n  </DL><p>`;
      }).join("\n");
      return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${body}\n</DL><p>\n`;
    }
    if (format === "session-buddy") {
      return JSON.stringify({
        collections: groups.map((g) => ({
          title: g.title,
          folders: [{ title: "Links", links: g.links.map((l) => ({ title: l.title, url: l.url })) }],
        })),
      }, null, 2);
    }
    if (format === "tabspine-json") {
      const nodes = [];
      let order = 0;
      groups.forEach((g, gi) => {
        const winId = `win-${gi + 1}`;
        nodes.push({ id: winId, parentId: null, kind: "window", title: g.title, order: order++ });
        g.links.forEach((l, li) => {
          nodes.push({ id: `tab-${gi + 1}-${li + 1}`, parentId: winId, kind: "tab", title: l.title, url: l.url, order: order++ });
        });
      });
      return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), source: "session-converter", nodes }, null, 2);
    }
    throw new Error(`Unsupported output format: ${format}`);
  }

  const EXT_MAP = {
    markdown: ["converted-sessions.md", "text/markdown;charset=utf-8"],
    onetab: ["converted-onetab.txt", "text/plain;charset=utf-8"],
    bookmarks: ["converted-bookmarks.html", "text/html;charset=utf-8"],
    "session-buddy": ["converted-session-buddy.json", "application/json;charset=utf-8"],
    "tabspine-json": ["converted-tabspine.json", "application/json;charset=utf-8"],
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { parseInputToGroups, convertGroups };
  }
  if (typeof document === "undefined") return;

  const srcEl = document.getElementById("src-input");
  const fileEl = document.getElementById("conv-file");
  const fmtEl = document.getElementById("out-format");
  const outSec = document.getElementById("output-section");
  const outEl = document.getElementById("out-preview");
  const errEl = document.getElementById("error-banner");
  const statusEl = document.getElementById("file-status");

  function runConvert() {
    errEl.hidden = true;
    try {
      const groups = parseInputToGroups(srcEl.value);
      const total = groups.reduce((a, g) => a + g.links.length, 0);
      outEl.value = convertGroups(groups, fmtEl.value);
      outSec.hidden = false;
      statusEl.textContent = `Converted ${groups.length} group(s), ${total} link(s) to ${fmtEl.value}.`;
    } catch (e) {
      errEl.textContent = e && e.message ? e.message : "Conversion failed.";
      errEl.hidden = false;
      outSec.hidden = true;
    }
  }

  document.getElementById("load-sample-btn").addEventListener("click", () => { srcEl.value = SAMPLE; runConvert(); });
  document.getElementById("convert-btn").addEventListener("click", runConvert);
  fmtEl.addEventListener("change", () => { if (srcEl.value.trim()) runConvert(); });
  document.getElementById("clear-btn").addEventListener("click", () => {
    srcEl.value = "";
    fileEl.value = "";
    outEl.value = "";
    outSec.hidden = true;
    errEl.hidden = true;
    statusEl.textContent = "Cleared.";
  });
  fileEl.addEventListener("change", () => {
    const f = fileEl.files && fileEl.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      srcEl.value = String(reader.result || "");
      statusEl.textContent = `Loaded: ${f.name}`;
      runConvert();
    };
    reader.readAsText(f);
  });
  document.getElementById("copy-out-btn").addEventListener("click", () => {
    if (!outEl.value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(outEl.value).then(() => { statusEl.textContent = "Copied output."; }).catch(() => {});
    }
  });
  document.getElementById("dl-out-btn").addEventListener("click", () => {
    if (!outEl.value) return;
    const [fname, mime] = EXT_MAP[fmtEl.value] || ["converted.txt", "text/plain;charset=utf-8"];
    const blob = new Blob([outEl.value], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
})();
