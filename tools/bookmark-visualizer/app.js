(() => {
  "use strict";

  const MAX_RENDER = 500;

  const SAMPLE_HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3>Bookmarks Bar</H3>
  <DL><p>
    <DT><H3>Research</H3>
    <DL><p>
      <DT><A HREF="https://example.org/paper-1">Paper 1 - Browser Memory</A>
      <DT><A HREF="https://example.org/paper-2">Paper 2 - Context Switching</A>
      <DT><H3>Deep Archive</H3>
      <DL><p>
        <DT><A HREF="https://developer.mozilla.org/en-US/docs/Web/HTML">MDN HTML Reference</A>
      </DL><p>
    </DL><p>
    <DT><H3>Empty Folder</H3>
    <DL><p></DL><p>
    <DT><A HREF="https://example.com/reading-list">Weekend Reading</A>
  </DL><p>
</DL><p>`;

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'");
  }

  function validateHttpUrl(raw) {
    try {
      const u = new URL(decodeEntities(raw).trim());
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      if (u.username || u.password) return null;
      return u;
    } catch {
      return null;
    }
  }

  function parseBookmarksHtml(html) {
    if (!/<!DOCTYPE\s+NETSCAPE-Bookmark-file-1|<DL\b/i.test(html)) {
      throw new Error("This file does not look like a Netscape Bookmarks HTML export.");
    }
    const root = { type: "folder", title: "Root", children: [] };
    const stack = [root];
    let pendingFolder = null;
    let folderCount = 0;
    let linkCount = 0;
    let maxDepth = 0;
    const domainCounts = new Map();

    const tokenRe = /<DL\b[^>]*>|<\/DL>|<H3\b[^>]*>([\s\S]*?)<\/H3>|<A\b([^>]*)>([\s\S]*?)<\/A>/gi;
    let m;
    while ((m = tokenRe.exec(html)) !== null) {
      const tok = m[0];
      if (/^<DL\b/i.test(tok)) {
        if (pendingFolder) {
          stack.push(pendingFolder);
          if (stack.length - 1 > maxDepth) maxDepth = stack.length - 1;
          pendingFolder = null;
        }
      } else if (/^<\/DL>/i.test(tok)) {
        if (stack.length > 1) stack.pop();
        pendingFolder = null;
      } else if (m[1] !== undefined) {
        const title = decodeEntities(m[1].replace(/<[^>]+>/g, "")).trim() || "Untitled Folder";
        const folder = { type: "folder", title, children: [] };
        stack[stack.length - 1].children.push(folder);
        pendingFolder = folder;
        folderCount += 1;
      } else if (m[2] !== undefined) {
        const hrefMatch = /HREF\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[2]);
        const rawHref = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "") : "";
        const u = validateHttpUrl(rawHref);
        if (!u) continue;
        const title = decodeEntities((m[3] || "").replace(/<[^>]+>/g, "")).trim() || u.href;
        stack[stack.length - 1].children.push({ type: "link", title, url: u.href });
        linkCount += 1;
        domainCounts.set(u.hostname, (domainCounts.get(u.hostname) || 0) + 1);
      }
    }

    let emptyFolders = 0;
    function walkEmpty(node) {
      if (node.type !== "folder") return;
      if (node !== root && node.children.length === 0) emptyFolders += 1;
      node.children.forEach(walkEmpty);
    }
    walkEmpty(root);

    const topDomains = Array.from(domainCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
    return { root, folderCount, linkCount, maxDepth, emptyFolders, domainCount: domainCounts.size, topDomains };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { parseBookmarksHtml, validateHttpUrl };
  }
  if (typeof document === "undefined") return;

  const fileInput = document.getElementById("bm-file");
  const dropZone = document.getElementById("drop-zone");
  const loadSampleBtn = document.getElementById("load-sample-btn");
  const clearBtn = document.getElementById("clear-btn");
  const statusEl = document.getElementById("file-status");
  const errEl = document.getElementById("error-banner");
  const summarySection = document.getElementById("summary-section");
  const treePanel = document.getElementById("tree-panel");
  const domainsList = document.getElementById("domains-list");
  const searchInput = document.getElementById("search-input");

  let current = null;

  function renderTree(filter) {
    treePanel.textContent = "";
    if (!current) return;
    const q = (filter || "").trim().toLowerCase();
    let rendered = 0;
    let truncated = false;

    function build(node) {
      if (node.type === "link") {
        if (q && !node.title.toLowerCase().includes(q) && !node.url.toLowerCase().includes(q)) return null;
        if (rendered >= MAX_RENDER) {
          truncated = true;
          return null;
        }
        rendered += 1;
        const row = document.createElement("div");
        row.className = "tree-leaf";
        const t = document.createElement("span");
        t.className = "tree-leaf-title";
        t.textContent = node.title;
        const u = document.createElement("span");
        u.className = "tree-leaf-url";
        u.textContent = node.url;
        row.appendChild(t);
        row.appendChild(u);
        return row;
      }
      const kids = [];
      node.children.forEach((ch) => {
        const el = build(ch);
        if (el) kids.push(el);
      });
      const titleHit = !q || node.title.toLowerCase().includes(q);
      if (node === current.root) {
        const wrap = document.createElement("div");
        kids.forEach((k) => wrap.appendChild(k));
        return wrap;
      }
      if (kids.length === 0 && !titleHit) return null;
      const det = document.createElement("details");
      det.className = "tree-node";
      det.open = node.children.length > 0;
      const sum = document.createElement("summary");
      sum.textContent = `${node.title} (${node.children.length} items)`;
      det.appendChild(sum);
      const inner = document.createElement("div");
      inner.className = "tree-children";
      if (kids.length === 0) {
        const em = document.createElement("span");
        em.className = "muted-note";
        em.textContent = node.children.length === 0 ? "(empty folder)" : "(no matches)";
        inner.appendChild(em);
      } else {
        kids.forEach((k) => inner.appendChild(k));
      }
      det.appendChild(inner);
      return det;
    }

    const dom = build(current.root);
    if (dom) treePanel.appendChild(dom);
    if (truncated) {
      const p = document.createElement("p");
      p.className = "muted-note";
      p.textContent = `Preview capped at ${MAX_RENDER} bookmarks. Counts above include the entire file.`;
      treePanel.appendChild(p);
    }
  }

  function showParsed(parsed, label) {
    current = parsed;
    errEl.hidden = true;
    summarySection.hidden = false;
    statusEl.textContent = `Loaded: ${label}`;
    document.getElementById("stat-folders").textContent = String(parsed.folderCount);
    document.getElementById("stat-links").textContent = String(parsed.linkCount);
    document.getElementById("stat-depth").textContent = String(parsed.maxDepth);
    document.getElementById("stat-empty").textContent = String(parsed.emptyFolders);
    document.getElementById("stat-domains").textContent = String(parsed.domainCount);
    domainsList.textContent = "";
    parsed.topDomains.forEach(([dom, cnt]) => {
      const item = document.createElement("div");
      item.className = "domain-item";
      const d = document.createElement("span");
      d.textContent = dom;
      const c = document.createElement("strong");
      c.textContent = String(cnt);
      item.appendChild(d);
      item.appendChild(c);
      domainsList.appendChild(item);
    });
    renderTree(searchInput.value);
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        showParsed(parseBookmarksHtml(String(reader.result || "")), file.name);
      } catch (e) {
        errEl.textContent = e && e.message ? e.message : "Could not parse bookmarks HTML.";
        errEl.hidden = false;
        summarySection.hidden = true;
        current = null;
      }
    };
    reader.readAsText(file);
  }

  fileInput.addEventListener("change", () => handleFile(fileInput.files && fileInput.files[0]));
  loadSampleBtn.addEventListener("click", () => showParsed(parseBookmarksHtml(SAMPLE_HTML), "synthetic-bookmarks-sample.html"));
  clearBtn.addEventListener("click", () => {
    current = null;
    fileInput.value = "";
    searchInput.value = "";
    errEl.hidden = true;
    summarySection.hidden = true;
    treePanel.textContent = "";
    domainsList.textContent = "";
    statusEl.textContent = "No file loaded.";
  });
  searchInput.addEventListener("input", () => renderTree(searchInput.value));

  ["dragenter", "dragover"].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.add("is-dragover"); }));
  ["dragleave", "drop"].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.remove("is-dragover"); }));
  dropZone.addEventListener("drop", (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });
})();
