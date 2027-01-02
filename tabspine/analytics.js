(() => {
  "use strict";

  const MEASUREMENT_ID = "G-DW24K7RSLF";
  const CWS_PREFIX = "https://chromewebstore.google.com/detail/jjjcjldabmmabokkflmmhjpkkhphpbpb";
  const TRACKSHELF_STORES = [
    ["chrome", "https://chromewebstore.google.com/detail/ligcpmecedgeffaconkfpcpmakocfelp"],
    ["edge", "https://microsoftedge.microsoft.com/addons/detail/hcbbjcmnpdailbodblimkkjfbcdmhnmb"],
    ["firefox", "https://addons.mozilla.org/en-US/firefox/addon/trackshelf-for-suno/"],
  ];

  function shouldSkipTracking(loc, nav, win, doc) {
    if (!MEASUREMENT_ID || MEASUREMENT_ID === "G-PENDING" || !/^G-[A-Z0-9]{6,14}$/.test(MEASUREMENT_ID)) return true;
    if (!loc || (loc.protocol !== "http:" && loc.protocol !== "https:")) return true;
    if (nav && nav.doNotTrack === "1") return true;
    if (win && win.doNotTrack === "1") return true;
    if (loc.hash === "#retrieve-key") return true;
    if (doc && typeof doc.getElementById === "function") {
      const txInput = doc.getElementById("tx-input");
      if (txInput && /^txn_/i.test(String(txInput.value || "").trim())) return true;
    }
    try {
      const params = new URLSearchParams(loc.search || "");
      if (params.has("tx") || params.has("_ptxn")) return true;
    } catch {
      return true;
    }
    return false;
  }

  const MIGRATION_LINK_SELECTOR =
    'a[href*="tabs-outliner-backup-viewer"], a[href*="onetab-alternative"], a[href*="tabs-outliner-alternative"], a[href*="export-tabs-outliner-backup"], a[href*="session-buddy-alternative"]';

  const DEMO_BUTTON_ACTIONS = [
    ["#save", "save_close"],
    ["#reopen", "reopen"],
    ["#restore", "restore_branch"],
    ["#move", "move_toggle"],
    ["#note", "note_open"],
    ["#reset", "reset"],
    ["#tree button.toggle", "toggle_branch"],
  ];

  function extractAllowlistedUtms(search) {
    const out = {};
    try {
      const params = new URLSearchParams(search || "");
      for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
        const val = params.get(key);
        if (val) out[key] = val.trim().toLowerCase().slice(0, 64);
      }
    } catch {
      return {};
    }
    return out;
  }

  function detectCtaLocation(el) {
    if (!el || typeof el.closest !== "function") return "body";
    if (el.closest(".hero")) return "hero";
    if (el.closest("#pricing")) return "pricing";
    if (el.closest(".callout")) return "callout";
    return "body";
  }

  function detectMigrationTool(href) {
    if (!href) return null;
    if (href.includes("tabs-outliner-backup-viewer")) return "tabs_outliner_backup_viewer";
    if (href.includes("onetab-alternative")) return "onetab_preview";
    if (href.includes("tabs-outliner-alternative")) return "tabs_outliner_guide";
    if (href.includes("export-tabs-outliner-backup")) return "export_backup_guide";
    if (href.includes("session-buddy-alternative")) return "session_buddy_guide";
    return null;
  }

  function isDemoPage(loc) {
    return Boolean(loc && /\/tabspine\/demo\/?$/.test(String(loc.pathname || "")));
  }

  function buildClickEvent(target, loc) {
    if (!target || typeof target.closest !== "function") return null;
    const pagePath = (loc && loc.pathname) ? String(loc.pathname).slice(0, 120) : "/";

    const storeLink = target.closest('a[href^="' + CWS_PREFIX + '"]');
    if (storeLink) {
      const href = storeLink.getAttribute("href") || "";
      let linkQuery = "";
      try {
        linkQuery = new URL(href).search;
      } catch {
        linkQuery = "";
      }
      const utms = extractAllowlistedUtms(linkQuery || (loc ? loc.search : ""));
      return {
        name: "cws_install_click",
        params: Object.assign({ page_path: pagePath, cta_location: detectCtaLocation(storeLink) }, utms),
      };
    }

    for (const [storeName, storePrefix] of TRACKSHELF_STORES) {
      const tsLink = target.closest('a[href^="' + storePrefix + '"]');
      if (tsLink) {
        const href = tsLink.getAttribute("href") || "";
        let linkQuery = "";
        try {
          linkQuery = new URL(href).search;
        } catch {
          linkQuery = "";
        }
        const utms = extractAllowlistedUtms(linkQuery || (loc ? loc.search : ""));
        return {
          name: "trackshelf_store_click",
          params: Object.assign({ page_path: pagePath, store: storeName, cta_location: detectCtaLocation(tsLink) }, utms),
        };
      }
    }

    const copyBtn = target.closest("button.copy-desktop-link");
    if (copyBtn) {
      return { name: "copy_desktop_link", params: { page_path: pagePath } };
    }

    const shareBtn = target.closest("#share-desktop-link");
    if (shareBtn) {
      return { name: "share_desktop_link", params: { page_path: pagePath } };
    }

    const demoLink = target.closest('a[href*="/demo/"], a[href*="./demo/"]');
    if (demoLink) {
      return { name: "demo_open_click", params: { page_path: pagePath } };
    }

    const buyBtn = target.closest("#buy-pro");
    if (buyBtn) {
      return { name: "buy_pro_click", params: { page_path: pagePath } };
    }

    const proLink = target.closest('a[href="#pricing"], a[href*="#pricing"]');
    if (proLink) {
      return {
        name: "pro_pricing_click",
        params: { page_path: pagePath, cta_location: detectCtaLocation(proLink) },
      };
    }

    const migrationLink = target.closest(MIGRATION_LINK_SELECTOR);
    if (migrationLink) {
      const tool = detectMigrationTool(migrationLink.getAttribute("href") || "");
      if (tool) {
        return { name: "migration_tool_click", params: { page_path: pagePath, migration_tool: tool } };
      }
    }

    if (isDemoPage(loc)) {
      for (const [selector, action] of DEMO_BUTTON_ACTIONS) {
        if (target.closest(selector)) {
          return { name: "demo_interaction", params: { page_path: pagePath, demo_action: action } };
        }
      }
    }

    return null;
  }

  function buildSubmitEvent(target, loc) {
    if (!target || typeof target.closest !== "function" || !isDemoPage(loc)) return null;
    if (target.closest("dialog form")) {
      const pagePath = (loc && loc.pathname) ? String(loc.pathname).slice(0, 120) : "/";
      return { name: "demo_interaction", params: { page_path: pagePath, demo_action: "note_save" } };
    }
    return null;
  }

  function init(win, doc, nav) {
    if (!win || !doc || shouldSkipTracking(win.location, nav, win, doc)) return false;

    win.dataLayer = win.dataLayer || [];
    function gtag() {
      win.dataLayer.push(arguments);
    }
    win.gtag = win.gtag || gtag;
    gtag("js", new Date());
    gtag("config", MEASUREMENT_ID, { anonymize_ip: true });

    const script = doc.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(MEASUREMENT_ID);
    (doc.head || doc.documentElement).appendChild(script);

    if (isDemoPage(win.location)) {
      const pagePath = win.location.pathname ? String(win.location.pathname).slice(0, 120) : "/tabspine/demo/";
      gtag("event", "demo_open", Object.assign({ page_path: pagePath }, extractAllowlistedUtms(win.location.search)));
    }

    doc.addEventListener("click", (event) => {
      const evt = buildClickEvent(event.target, win.location);
      if (evt) gtag("event", evt.name, evt.params);
    }, true);
    doc.addEventListener("submit", (event) => {
      const evt = buildSubmitEvent(event.target, win.location);
      if (evt) gtag("event", evt.name, evt.params);
    });
    return true;
  }

  const api = { MEASUREMENT_ID, shouldSkipTracking, extractAllowlistedUtms, buildClickEvent, buildSubmitEvent, init };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (typeof window !== "undefined" && typeof document !== "undefined") {
    init(window, document, typeof navigator !== "undefined" ? navigator : null);
  }
})();
