(() => {
  "use strict";

  const MAX_RENDER = 500;

  const SAMPLE = {
    collections: [
      {
        title: "Trip Planning 2027",
        folders: [
          {
            title: "Trains & Hotels",
            links: [
              { title: "Central Rail Timetable", url: "https://example.org/rail/timetable" },
              { title: "City Hotel Shortlist", url: "https://example.org/hotels/shortlist" },
              { title: "Central Rail Timetable (duplicate)", url: "https://example.org/rail/timetable" }
            ]
          },
          {
            title: "Packing",
            links: [
              { title: "Carry-on Checklist", url: "https://example.com/packing/checklist" }
            ]
          }
        ]
      },
      {
        title: "Frontend Research",
        folders: [
          {
            title: "Docs",
            links: [
              { title: "MDN Web Extensions", url: "https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions" },
              { title: "Chrome Side Panel API", url: "https://developer.chrome.com/docs/extensions/reference/api/sidePanel" }
            ]
          }
        ]
      }
    ]
  };

  function validateHttpUrl(raw) {
    if (typeof raw !== "string") return null;
    const s = raw.trim();
    if (!s) return null;
    try {
      const u = new URL(s);
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      if (u.username || u.password) return null;
      return u;
    } catch {
      return null;
    }
  }

  function parseSessionBuddyJson(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("This file is not valid JSON.");
    }
    if (!data || typeof data !== "object") {
      throw new Error("Expected a Session Buddy collections JSON object.");
    }
    if (Array.isArray(data.sessions) && !Array.isArray(data.collections)) {
      throw new Error("Full Session Buddy backups and history exports are unsupported here. Export All collections as JSON instead.");
    }
    const rawCols = Array.isArray(data) ? data : (Array.isArray(data.collections) ? data.collections : null);
    if (!rawCols) {
      throw new Error("Missing 'collections' array. Use Export > All collections > JSON in Session Buddy 4.x.");
    }

    const warnings = [];
    const collections = [];
    let folderCount = 0;
    let linkCount = 0;
    const urlCounts = new Map();
    const domainCounts = new Map();
    let skippedInvalid = 0;

    rawCols.forEach((col, ci) => {
      if (!col || typeof col !== "object") return;
      if (col.private === true || col.isPrivate === true) {
        warnings.push(`Skipped private collection #${ci + 1}. Remove private folders before importing into TabSpine.`);
        return;
      }
      const cTitle = typeof col.title === "string" && col.title.trim() ? col.title.trim() : `Collection ${ci + 1}`;
      const folders = [];
      const rawFolders = Array.isArray(col.folders) ? col.folders : [];
      rawFolders.forEach((fol, fi) => {
        if (!fol || typeof fol !== "object") return;
        if (fol.private === true || fol.isPrivate === true) {
          warnings.push(`Skipped private folder inside "${cTitle}".`);
          return;
        }
        const fTitle = typeof fol.title === "string" && fol.title.trim() ? fol.title.trim() : `Folder ${fi + 1}`;
        const rawLinks = Array.isArray(fol.links) ? fol.links : (Array.isArray(fol.tabs) ? fol.tabs : []);
        const links = [];
        rawLinks.forEach((ln) => {
          const rawUrl = typeof ln === "string" ? ln : (ln && typeof ln.url === "string" ? ln.url : "");
          const u = validateHttpUrl(rawUrl);
          if (!u) {
            if (rawUrl) skippedInvalid += 1;
            return;
          }
          const href = u.href;
          const lTitle = (ln && typeof ln.title === "string" && ln.title.trim()) ? ln.title.trim() : href;
          links.push({ title: lTitle, url: href });
          linkCount += 1;
          urlCounts.set(href, (urlCounts.get(href) || 0) + 1);
          domainCounts.set(u.hostname, (domainCounts.get(u.hostname) || 0) + 1);
        });
        folderCount += 1;
        folders.push({ title: fTitle, links });
      });

      const directLinks = Array.isArray(col.links) ? col.links : [];
      if (directLinks.length > 0) {
        const links = [];
        directLinks.forEach((ln) => {
          const rawUrl = typeof ln === "string" ? ln : (ln && typeof ln.url === "string" ? ln.url : "");
          const u = validateHttpUrl(rawUrl);
          if (!u) {
            if (rawUrl) skippedInvalid += 1;
            return;
          }
          const lTitle = (ln && typeof ln.title === "string" && ln.title.trim()) ? ln.title.trim() : u.href;
          links.push({ title: lTitle, url: u.href });
          linkCount += 1;
          urlCounts.set(u.href, (urlCounts.get(u.href) || 0) + 1);
          domainCounts.set(u.hostname, (domainCounts.get(u.hostname) || 0) + 1);
        });
        if (links.length) {
          folderCount += 1;
          folders.push({ title: "Ungrouped links", links });
        }
      }

      collections.push({ title: cTitle, folders });
    });

    if (skippedInvalid > 0) {
      warnings.push(`Ignored ${skippedInvalid} non-HTTP(S) or credentialed URL(s).`);
    }

    let dupes = 0;
    urlCounts.forEach((cnt) => {
      if (cnt > 1) dupes += cnt - 1;
    });

    const topDomains = Array.from(domainCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    return { collections, folderCount, linkCount, dupes, domainCount: domainCounts.size, topDomains, warnings };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { parseSessionBuddyJson, validateHttpUrl };
  }
  if (typeof document === "undefined") return;

  const fileInput = document.getElementById("sb-file");
  const dropZone = document.getElementById("drop-zone");
  const loadSampleBtn = document.getElementById("load-sample-btn");
  const clearBtn = document.getElementById("clear-btn");
  const statusEl = document.getElementById("file-status");
  const errEl = document.getElementById("error-banner");
  const summarySection = document.getElementById("summary-section");
  const warningsBox = document.getElementById("warnings-box");
  const treePanel = document.getElementById("tree-panel");
  const domainsList = document.getElementById("domains-list");
  const searchInput = document.getElementById("search-input");

  let currentParsed = null;

  function showError(msg) {
    errEl.textContent = msg;
    errEl.hidden = false;
    summarySection.hidden = true;
    currentParsed = null;
  }

  function renderTree(filter) {
    treePanel.textContent = "";
    if (!currentParsed) return;
    const q = (filter || "").trim().toLowerCase();
    let rendered = 0;
    let truncated = false;

    currentParsed.collections.forEach((col) => {
      const colMatch = !q || col.title.toLowerCase().includes(q);
      const matchingFolders = [];
      col.folders.forEach((fol) => {
        const folMatch = colMatch || fol.title.toLowerCase().includes(q);
        const matchingLinks = fol.links.filter((ln) => folMatch || ln.title.toLowerCase().includes(q) || ln.url.toLowerCase().includes(q));
        if (matchingLinks.length > 0 || (folMatch && !q)) {
          matchingFolders.push({ title: fol.title, links: matchingLinks });
        }
      });
      if (matchingFolders.length === 0) return;

      const det = document.createElement("details");
      det.className = "tree-node";
      det.open = true;
      const sum = document.createElement("summary");
      const totalLinks = matchingFolders.reduce((a, f) => a + f.links.length, 0);
      sum.textContent = `${col.title} (${matchingFolders.length} folders, ${totalLinks} links)`;
      det.appendChild(sum);

      const children = document.createElement("div");
      children.className = "tree-children";
      matchingFolders.forEach((fol) => {
        const fdet = document.createElement("details");
        fdet.className = "tree-node";
        fdet.open = true;
        const fsum = document.createElement("summary");
        fsum.textContent = `${fol.title} (${fol.links.length})`;
        fdet.appendChild(fsum);
        const fc = document.createElement("div");
        fc.className = "tree-children";
        fol.links.forEach((ln) => {
          if (rendered >= MAX_RENDER) {
            truncated = true;
            return;
          }
          rendered += 1;
          const row = document.createElement("div");
          row.className = "tree-leaf";
          const t = document.createElement("span");
          t.className = "tree-leaf-title";
          t.textContent = ln.title;
          const u = document.createElement("span");
          u.className = "tree-leaf-url";
          u.textContent = ln.url;
          row.appendChild(t);
          row.appendChild(u);
          fc.appendChild(row);
        });
        fdet.appendChild(fc);
        children.appendChild(fdet);
      });
      det.appendChild(children);
      treePanel.appendChild(det);
    });

    if (rendered === 0) {
      const p = document.createElement("p");
      p.className = "muted-note";
      p.textContent = "No matching links found.";
      treePanel.appendChild(p);
    } else if (truncated) {
      const p = document.createElement("p");
      p.className = "muted-note";
      p.textContent = `Preview capped at ${MAX_RENDER} links. All counts above reflect the entire file.`;
      treePanel.appendChild(p);
    }
  }

  function renderParsed(parsed, label) {
    currentParsed = parsed;
    errEl.hidden = true;
    summarySection.hidden = false;
    statusEl.textContent = `Loaded: ${label}`;
    document.getElementById("stat-collections").textContent = String(parsed.collections.length);
    document.getElementById("stat-folders").textContent = String(parsed.folderCount);
    document.getElementById("stat-links").textContent = String(parsed.linkCount);
    document.getElementById("stat-dupes").textContent = String(parsed.dupes);
    document.getElementById("stat-domains").textContent = String(parsed.domainCount);

    warningsBox.textContent = "";
    if (parsed.warnings.length > 0) {
      parsed.warnings.forEach((w) => {
        const div = document.createElement("div");
        div.textContent = w;
        warningsBox.appendChild(div);
      });
      warningsBox.hidden = false;
    } else {
      warningsBox.hidden = true;
    }

    domainsList.textContent = "";
    parsed.topDomains.forEach(([dom, cnt]) => {
      const item = document.createElement("div");
      item.className = "domain-item";
      const dEl = document.createElement("span");
      dEl.textContent = dom;
      const cEl = document.createElement("strong");
      cEl.textContent = String(cnt);
      item.appendChild(dEl);
      item.appendChild(cEl);
      domainsList.appendChild(item);
    });

    renderTree(searchInput.value);
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseSessionBuddyJson(String(reader.result || ""));
        renderParsed(parsed, file.name);
      } catch (e) {
        showError(e && e.message ? e.message : "Could not parse this file.");
      }
    };
    reader.onerror = () => showError("Could not read the selected file.");
    reader.readAsText(file);
  }

  fileInput.addEventListener("change", () => handleFile(fileInput.files && fileInput.files[0]));
  loadSampleBtn.addEventListener("click", () => renderParsed(parseSessionBuddyJson(JSON.stringify(SAMPLE)), "synthetic-session-buddy-sample.json"));
  clearBtn.addEventListener("click", () => {
    currentParsed = null;
    fileInput.value = "";
    searchInput.value = "";
    errEl.hidden = true;
    summarySection.hidden = true;
    treePanel.textContent = "";
    domainsList.textContent = "";
    statusEl.textContent = "No file loaded.";
  });
  searchInput.addEventListener("input", () => renderTree(searchInput.value));

  ["dragenter", "dragover"].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.add("is-dragover");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.remove("is-dragover");
    });
  });
  dropZone.addEventListener("drop", (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });
})();
