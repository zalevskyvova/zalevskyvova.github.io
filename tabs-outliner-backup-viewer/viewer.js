(() => {
  "use strict";

  const TREE_PAGE_SIZE = 200;
  const DUPE_PAGE_SIZE = 100;
  const AUTO_COLLAPSE_THRESHOLD = 500;

  const SYNTHETIC_SAMPLE_FILENAME = "synthetic-tabs-outliner-sample.json";
  const SYNTHETIC_SAMPLE_CONTENT = JSON.stringify({
    format: "tabspine-v1",
    rootIds: ["win-1", "win-2"],
    nodes: [
      {
        id: "win-1",
        type: "window",
        parentId: null,
        childIds: ["grp-1", "note-1", "tab-4"],
        title: "Research Session (Synthetic Sample)",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "grp-1",
        type: "group",
        parentId: "win-1",
        childIds: ["tab-1", "tab-2"],
        title: "Forest Ecology Reading",
        groupColor: "green",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "tab-1",
        type: "tab",
        parentId: "grp-1",
        childIds: ["tab-3"],
        title: "MDN Web Docs - IndexedDB API",
        url: "https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "tab-3",
        type: "tab",
        parentId: "tab-1",
        childIds: [],
        title: "Chrome Extensions - Manifest V3",
        url: "https://developer.chrome.com/docs/extensions/develop/",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "tab-2",
        type: "tab",
        parentId: "grp-1",
        childIds: [],
        title: "W3C Web Accessibility Guidelines",
        url: "https://www.w3.org/WAI/standards-guidelines/wcag/",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "note-1",
        type: "note",
        parentId: "win-1",
        childIds: [],
        title: "Sample note",
        noteText: "Remember to review saved citations before archiving this branch.",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "tab-4",
        type: "tab",
        parentId: "win-1",
        childIds: [],
        title: "MDN Web Docs - IndexedDB API (Duplicate Example)",
        url: "https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "win-2",
        type: "window",
        parentId: null,
        childIds: ["tab-5"],
        title: "Project Planning (Synthetic Sample)",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "tab-5",
        type: "tab",
        parentId: "win-2",
        childIds: [],
        title: "TabSpine Overview",
        url: "https://zalevskyvova.github.io/tabspine/",
        collapsed: false,
        state: "saved",
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  });

  const parser = globalThis.TabSpineBackupParser;
  let pendingReader = null;

  const state = {
    result: null,
    nodesById: new Map(),
    collapsedIds: new Set(),
    visibleRows: [],
    renderedCount: 0,
    dupeAnalysis: null,
    dupeRenderedCount: 0,
  };

  const el = {
    dropZone: document.getElementById("drop-zone"),
    fileInput: document.getElementById("backup-file"),
    sampleBtn: document.getElementById("load-sample-btn"),
    clearBtn: document.getElementById("clear-btn"),
    fileStatus: document.getElementById("file-status"),
    errorBanner: document.getElementById("error-banner"),
    summarySection: document.getElementById("summary-section"),
    statFormat: document.getElementById("stat-format"),
    statTotal: document.getElementById("stat-total"),
    statWindows: document.getElementById("stat-windows"),
    statGroups: document.getElementById("stat-groups"),
    statTabs: document.getElementById("stat-tabs"),
    statNotes: document.getElementById("stat-notes"),
    statDepth: document.getElementById("stat-depth"),
    statUnsafe: document.getElementById("stat-unsafe"),
    warningsBox: document.getElementById("warnings-box"),
    warningsList: document.getElementById("warnings-list"),
    treeSection: document.getElementById("tree-section"),
    expandAllBtn: document.getElementById("expand-all-btn"),
    collapseAllBtn: document.getElementById("collapse-all-btn"),
    dupeToggle: document.getElementById("dupe-toggle"),
    dupePanel: document.getElementById("dupe-panel"),
    dupeSummary: document.getElementById("dupe-summary"),
    dupeList: document.getElementById("dupe-list"),
    dupeMoreBtn: document.getElementById("dupe-more-btn"),
    treeStatus: document.getElementById("tree-status"),
    treeList: document.getElementById("tree-list"),
    showMoreBtn: document.getElementById("show-more-btn"),
  };

  function showError(message) {
    el.errorBanner.textContent = message;
    el.errorBanner.hidden = false;
  }

  function clearError() {
    el.errorBanner.textContent = "";
    el.errorBanner.hidden = true;
  }

  function depthClass(depth) {
    if (depth <= 0) return "depth-0";
    if (depth <= 8) return "depth-" + depth;
    return "depth-deep";
  }

  function labelForNode(node) {
    const raw = node.customTitle || node.title || (node.type === "note" ? node.noteText : "") || "";
    const trimmed = String(raw).trim();
    if (trimmed) return trimmed;
    if (node.type === "tab") return "(untitled tab)";
    if (node.type === "note") return "(empty note)";
    if (node.type === "group") return "(unnamed group)";
    return "(unnamed window)";
  }

  function isSafeLink(url) {
    return Boolean(url && parser && typeof parser.isSafeExternalUrl === "function" && parser.isSafeExternalUrl(url));
  }

  function createSafeLink(url, text, className) {
    const a = document.createElement("a");
    a.className = className;
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer nofollow";
    a.textContent = text;
    return a;
  }

  function clearAll() {
    pendingReader?.abort();
    pendingReader = null;
    state.result = null;
    state.nodesById.clear();
    state.collapsedIds.clear();
    state.visibleRows = [];
    state.renderedCount = 0;
    state.dupeAnalysis = null;
    state.dupeRenderedCount = 0;

    el.fileInput.value = "";
    el.fileStatus.textContent = "No file loaded.";
    clearError();

    el.summarySection.hidden = true;
    el.warningsBox.hidden = true;
    el.warningsList.replaceChildren();

    el.treeSection.hidden = true;
    el.treeStatus.textContent = "";
    el.treeList.replaceChildren();
    el.showMoreBtn.hidden = true;

    el.dupeToggle.checked = false;
    el.dupePanel.hidden = true;
    el.dupeSummary.textContent = "";
    el.dupeList.replaceChildren();
    el.dupeMoreBtn.hidden = true;
  }

  function buildInitialCollapsed(result, nodesById) {
    const collapsed = new Set();
    const largeTree = result.nodes.length > AUTO_COLLAPSE_THRESHOLD;
    const visited = new Set();
    const stack = [];

    for (let i = result.rootIds.length - 1; i >= 0; i--) {
      stack.push({ id: result.rootIds[i], depth: 0 });
    }

    while (stack.length > 0) {
      const { id, depth } = stack.pop();
      if (visited.has(id)) continue;
      const node = nodesById.get(id);
      if (!node) continue;
      visited.add(id);

      if (node.childIds.length > 0 && (node.collapsed || (largeTree && depth >= 1))) {
        collapsed.add(id);
      }

      for (let i = node.childIds.length - 1; i >= 0; i--) {
        stack.push({ id: node.childIds[i], depth: depth + 1 });
      }
    }

    return collapsed;
  }

  function computeVisibleRows() {
    const rows = [];
    if (!state.result) return rows;

    const visited = new Set();
    const stack = [];
    for (let i = state.result.rootIds.length - 1; i >= 0; i--) {
      stack.push({ id: state.result.rootIds[i], depth: 0 });
    }

    while (stack.length > 0) {
      const { id, depth } = stack.pop();
      if (visited.has(id)) continue;
      const node = state.nodesById.get(id);
      if (!node) continue;
      visited.add(id);

      rows.push({ id, depth });
      if (!state.collapsedIds.has(id) && node.childIds.length > 0) {
        for (let i = node.childIds.length - 1; i >= 0; i--) {
          stack.push({ id: node.childIds[i], depth: depth + 1 });
        }
      }
    }

    return rows;
  }

  function renderTreeRow(node, depth) {
    const li = document.createElement("li");
    li.className = "tree-row " + depthClass(depth);
    li.setAttribute("role", "treeitem");
    li.setAttribute("aria-level", String(depth + 1));

    const hasChildren = node.childIds.length > 0;
    const isCollapsed = state.collapsedIds.has(node.id);
    if (hasChildren) {
      li.setAttribute("aria-expanded", String(!isCollapsed));
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "tree-toggle";
      toggle.textContent = isCollapsed ? "+" : "-";
      toggle.setAttribute("aria-label", (isCollapsed ? "Expand " : "Collapse ") + labelForNode(node));
      toggle.addEventListener("click", () => {
        if (state.collapsedIds.has(node.id)) {
          state.collapsedIds.delete(node.id);
        } else {
          state.collapsedIds.add(node.id);
        }
        renderTree(true);
      });
      li.appendChild(toggle);
    } else {
      const spacer = document.createElement("span");
      spacer.className = "tree-spacer";
      spacer.setAttribute("aria-hidden", "true");
      li.appendChild(spacer);
    }

    const badge = document.createElement("span");
    badge.className = "node-badge type-" + node.type;
    badge.textContent = node.type;
    li.appendChild(badge);

    const body = document.createElement("div");
    body.className = "node-body";

    if (node.type === "note") {
      const noteEl = document.createElement("span");
      noteEl.className = "node-note";
      noteEl.textContent = String(node.noteText || node.title || "(empty note)");
      body.appendChild(noteEl);
    } else {
      const titleEl = document.createElement("span");
      titleEl.className = "node-title is-" + node.type;
      titleEl.textContent = labelForNode(node);
      body.appendChild(titleEl);
    }

    if (node.type === "tab" && isSafeLink(node.url)) {
      body.appendChild(createSafeLink(node.url, node.url, "node-url"));
    }

    li.appendChild(body);

    if (hasChildren) {
      const meta = document.createElement("span");
      meta.className = "node-meta";
      meta.textContent = node.childIds.length + (node.childIds.length === 1 ? " child" : " children");
      li.appendChild(meta);
    }

    return li;
  }

  function renderTree(reset) {
    if (!state.result) return;
    if (reset) {
      state.visibleRows = computeVisibleRows();
      state.renderedCount = 0;
      el.treeList.replaceChildren();
    }

    const end = Math.min(state.renderedCount + TREE_PAGE_SIZE, state.visibleRows.length);
    const fragment = document.createDocumentFragment();

    for (let i = state.renderedCount; i < end; i++) {
      const entry = state.visibleRows[i];
      const node = state.nodesById.get(entry.id);
      if (node) {
        fragment.appendChild(renderTreeRow(node, entry.depth));
      }
    }

    el.treeList.appendChild(fragment);
    state.renderedCount = end;

    const remaining = state.visibleRows.length - state.renderedCount;
    el.treeStatus.textContent =
      "Showing " + state.renderedCount.toLocaleString() + " of " + state.visibleRows.length.toLocaleString() +
      " visible items (" + state.result.counts.total.toLocaleString() + " total in backup).";

    if (remaining > 0) {
      el.showMoreBtn.textContent = "Show more (" + remaining.toLocaleString() + " remaining)";
      el.showMoreBtn.hidden = false;
    } else {
      el.showMoreBtn.hidden = true;
    }
  }

  function renderSummary(result) {
    el.statFormat.textContent = result.format;
    el.statTotal.textContent = result.counts.total.toLocaleString();
    el.statWindows.textContent = result.counts.windows.toLocaleString();
    el.statGroups.textContent = result.counts.groups.toLocaleString();
    el.statTabs.textContent = result.counts.tabs.toLocaleString();
    el.statNotes.textContent = result.counts.notes.toLocaleString();
    el.statDepth.textContent = String(result.maxDepth);
    el.statUnsafe.textContent = String(result.unsafeUrlCount);

    el.warningsList.replaceChildren();
    if (result.warnings.length > 0) {
      for (const warning of result.warnings) {
        const li = document.createElement("li");
        li.textContent = warning;
        el.warningsList.appendChild(li);
      }
      el.warningsBox.hidden = false;
    } else {
      el.warningsBox.hidden = true;
    }

    el.summarySection.hidden = false;
  }

  function renderDuplicates(reset) {
    if (!state.result || !el.dupeToggle.checked) {
      el.dupePanel.hidden = true;
      return;
    }

    if (!state.dupeAnalysis) {
      state.dupeAnalysis = parser.findDuplicateUrls(state.result.nodes);
      reset = true;
    }

    if (reset) {
      state.dupeRenderedCount = 0;
      el.dupeList.replaceChildren();
    }

    const analysis = state.dupeAnalysis;
    if (analysis.duplicateGroupCount === 0) {
      el.dupeSummary.textContent = "No duplicate http(s) URLs found.";
      el.dupeMoreBtn.hidden = true;
      el.dupePanel.hidden = false;
      return;
    }

    el.dupeSummary.textContent =
      "Found " + analysis.duplicateGroupCount.toLocaleString() + " duplicate URL " +
      (analysis.duplicateGroupCount === 1 ? "group" : "groups") +
      " across " + analysis.duplicateTabCount.toLocaleString() + " tabs.";

    const end = Math.min(state.dupeRenderedCount + DUPE_PAGE_SIZE, analysis.groups.length);
    const fragment = document.createDocumentFragment();
    for (let i = state.dupeRenderedCount; i < end; i++) {
      const group = analysis.groups[i];
      const li = document.createElement("li");
      li.className = "dupe-item";

      if (isSafeLink(group.sampleUrl)) {
        li.appendChild(createSafeLink(group.sampleUrl, group.sampleUrl, "dupe-url"));
      } else {
        const span = document.createElement("span");
        span.className = "dupe-url";
        span.textContent = group.sampleUrl;
        li.appendChild(span);
      }

      const count = document.createElement("span");
      count.className = "dupe-count";
      count.textContent = group.count + " tabs";
      li.appendChild(count);

      fragment.appendChild(li);
    }

    el.dupeList.appendChild(fragment);
    state.dupeRenderedCount = end;

    const remaining = analysis.groups.length - state.dupeRenderedCount;
    if (remaining > 0) {
      el.dupeMoreBtn.textContent = "Show more duplicate groups (" + remaining.toLocaleString() + " remaining)";
      el.dupeMoreBtn.hidden = false;
    } else {
      el.dupeMoreBtn.hidden = true;
    }

    el.dupePanel.hidden = false;
  }

  function loadBackupText(content, filename) {
    clearError();
    if (!parser || typeof parser.parseBackupForViewer !== "function") {
      showError("Backup parser failed to load. Please reload the page.");
      return;
    }

    const result = parser.parseBackupForViewer(content, filename);
    if (!result.ok) {
      el.summarySection.hidden = true;
      el.treeSection.hidden = true;
      el.fileStatus.textContent = "Could not parse " + (filename || "selected file") + ".";
      showError(result.error || "Unsupported or malformed backup file.");
      return;
    }

    state.result = result;
    state.nodesById.clear();
    for (const node of result.nodes) {
      state.nodesById.set(node.id, node);
    }
    state.collapsedIds = buildInitialCollapsed(result, state.nodesById);
    state.dupeAnalysis = null;
    state.dupeRenderedCount = 0;

    el.dupeToggle.checked = false;
    el.dupePanel.hidden = true;
    el.dupeList.replaceChildren();
    el.dupeSummary.textContent = "";

    el.fileStatus.textContent = "Loaded " + (filename || "backup") + " (" + result.counts.total.toLocaleString() + " items).";
    renderSummary(result);
    el.treeSection.hidden = false;
    renderTree(true);
  }

  function handleFile(file) {
    if (!file) return;
    clearAll();
    const reader = new FileReader();
    pendingReader = reader;
    reader.onload = () => {
      pendingReader = null;
      const text = typeof reader.result === "string" ? reader.result : "";
      loadBackupText(text, file.name);
    };
    reader.onerror = () => {
      pendingReader = null;
      showError("Failed to read the selected file.");
    };
    reader.readAsText(file);
  }

  el.fileInput.addEventListener("change", () => {
    const file = el.fileInput.files && el.fileInput.files[0];
    handleFile(file);
  });

  el.sampleBtn.addEventListener("click", () => {
    clearAll();
    loadBackupText(SYNTHETIC_SAMPLE_CONTENT, SYNTHETIC_SAMPLE_FILENAME);
  });

  el.clearBtn.addEventListener("click", clearAll);

  el.expandAllBtn.addEventListener("click", () => {
    state.collapsedIds.clear();
    renderTree(true);
  });

  el.collapseAllBtn.addEventListener("click", () => {
    if (!state.result) return;
    state.collapsedIds.clear();
    for (const node of state.result.nodes) {
      if (node.childIds.length > 0) {
        state.collapsedIds.add(node.id);
      }
    }
    renderTree(true);
  });

  el.showMoreBtn.addEventListener("click", () => renderTree(false));

  el.dupeToggle.addEventListener("change", () => {
    if (el.dupeToggle.checked) {
      renderDuplicates(true);
    } else {
      el.dupePanel.hidden = true;
    }
  });

  el.dupeMoreBtn.addEventListener("click", () => renderDuplicates(false));

  el.dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    el.dropZone.classList.add("is-dragover");
  });

  el.dropZone.addEventListener("dragleave", () => {
    el.dropZone.classList.remove("is-dragover");
  });

  el.dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    el.dropZone.classList.remove("is-dragover");
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    handleFile(file);
  });
})();
