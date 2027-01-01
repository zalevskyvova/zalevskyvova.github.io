(() => {
  "use strict";

  const CWS_ORIGIN = "https://chromewebstore.google.com";
  const CWS_PATH = "/detail/jjjcjldabmmabokkflmmhjpkkhphpbpb";
  const CWS_URL = CWS_ORIGIN + CWS_PATH;

  const SOURCES = new Set([
    "producthunt",
    "reddit",
    "youtube",
    "tiktok",
    "google",
    "bing",
    "duckduckgo",
    "alternativeto",
    "saashub",
    "uneed",
    "peerlist",
    "microlaunch",
    "toolfinder",
    "find_extensions",
    "extensions_arena",
    "spilno",
    "extcrate",
    "hackernews",
    "x",
    "indiehackers",
    "superuser",
    "quora",
    "linktr",
    "linktree",
    "zalevskytools",
    "site",
  ]);

  const MEDIUMS = new Set([
    "launch",
    "video",
    "tutorial",
    "short",
    "channel",
    "organic",
    "cpc",
    "email",
    "newsletter",
    "share",
    "directory",
    "community",
    "referral",
    "social",
    "comment",
    "post",
    "profile",
    "landing",
    "home",
    "migration",
    "migration_end",
    "guide",
    "feedback",
    "pricing_free",
    "post_faq",
    "backup_viewer",
    "interactive_demo",
    "tabs-outliner-alternative",
    "export-tabs-outliner-backup",
    "chrome-tree-tab-manager",
    "session-buddy-alternative",
    "onetab-alternative",
    "save-chrome-tab-groups-sessions",
    "toby-alternative",
    "workona-alternative",
    "tab-session-manager-alternative",
    "too-many-chrome-tabs",
    "session_buddy_viewer",
    "bookmark_visualizer",
    "duplicate_url_finder",
    "session_converter",
    "r_chrome_extensions",
    "r_browsers",
    "r_sideproject",
    "r_productivity",
    "r_chrome",
  ]);

  const CAMPAIGNS = new Set([
    "tabspine",
    "tabspine-launch",
    "tabspine_launch",
    "tabs-outliner",
    "tabs_outliner",
    "tabspine_migration",
    "onetab_migration",
    "session_buddy_migration",
    "launch-2027",
    "tabspine_pro",
    "tabspine_de",
    "tabspine_ja",
    "tabspine_promo_uk",
    "tabspine_promo_de",
    "tabspine_promo_fr",
    "tabspine_promo_es",
    "tabspine_promo_pt_br",
    "tabspine_promo_ja",
    "tabspine_promo_ko",
    "tabspine_promo_zh_cn",
    "launch_checks",
    "paper_sources",
    "short_overload",
    "short_switching",
    "short_migration",
  ]);

  const CONTENTS = new Set([
    "tabspine_channel",
    "zalevsky_tools_channel",
  ]);

  // Only links on the install path. Keep the backup viewer and policies untagged.
  const PAGE_MEDIA = new Map([
    ["./demo/", "interactive_demo"],
    ["../demo/", "interactive_demo"],
    ["./tabspine/demo/", "interactive_demo"],
    ["../tabspine/demo/", "interactive_demo"],
    ["../#features", "interactive_demo"],
    ["./tabspine/", "landing"],
    ["../tabspine/", "landing"],
    ["./tabs-outliner-alternative/", "tabs-outliner-alternative"],
    ["../tabs-outliner-alternative/", "tabs-outliner-alternative"],
    ["./export-tabs-outliner-backup/", "export-tabs-outliner-backup"],
    ["../export-tabs-outliner-backup/", "export-tabs-outliner-backup"],
    ["./chrome-tree-tab-manager/", "chrome-tree-tab-manager"],
    ["../chrome-tree-tab-manager/", "chrome-tree-tab-manager"],
    ["./save-chrome-tab-groups-sessions/", "save-chrome-tab-groups-sessions"],
    ["../save-chrome-tab-groups-sessions/", "save-chrome-tab-groups-sessions"],
    ["./session-buddy-alternative/", "session-buddy-alternative"],
    ["../session-buddy-alternative/", "session-buddy-alternative"],
    ["./onetab-alternative/", "onetab-alternative"],
    ["../onetab-alternative/", "onetab-alternative"],
    ["./toby-alternative/", "toby-alternative"],
    ["../toby-alternative/", "toby-alternative"],
    ["./workona-alternative/", "workona-alternative"],
    ["../workona-alternative/", "workona-alternative"],
    ["./tab-session-manager-alternative/", "tab-session-manager-alternative"],
    ["../tab-session-manager-alternative/", "tab-session-manager-alternative"],
    ["./too-many-chrome-tabs/", "too-many-chrome-tabs"],
    ["../too-many-chrome-tabs/", "too-many-chrome-tabs"],
  ]);

  function normalize(value) {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
  }

  function buildAttributedUrl(href, search) {
    if (typeof href !== "string" || typeof search !== "string" || !search) return null;

    let incoming;
    try {
      incoming = new URLSearchParams(search);
    } catch {
      return null;
    }

    if (incoming.has("tx") || incoming.has("_ptxn")) return null;

    const source = normalize(incoming.get("utm_source"));
    if (!SOURCES.has(source)) return null;

    let base;
    try {
      base = new URL(href);
    } catch {
      return null;
    }

    if (base.origin !== CWS_ORIGIN || base.pathname !== CWS_PATH) return null;

    const medium = normalize(incoming.get("utm_medium"));
    const campaign = normalize(incoming.get("utm_campaign"));
    const defaultMedium = normalize(base.searchParams.get("utm_medium"));
    const defaultCampaign = normalize(base.searchParams.get("utm_campaign"));

    const finalMedium = MEDIUMS.has(medium)
      ? medium
      : (MEDIUMS.has(defaultMedium) ? defaultMedium : "landing");
    const finalCampaign = CAMPAIGNS.has(campaign)
      ? campaign
      : (CAMPAIGNS.has(defaultCampaign) ? defaultCampaign : "tabspine");

    const out = new URL(CWS_URL);
    out.searchParams.set("utm_source", source);
    out.searchParams.set("utm_medium", finalMedium);
    out.searchParams.set("utm_campaign", finalCampaign);
    const content = normalize(incoming.get("utm_content"));
    if (CONTENTS.has(content)) out.searchParams.set("utm_content", content);
    return out.href;
  }

  function applyAttribution(doc, loc) {
    if (!doc || !loc || typeof loc.search !== "string" || !loc.search) return 0;

    let incoming;
    try {
      incoming = new URLSearchParams(loc.search);
    } catch {
      return 0;
    }

    if (incoming.has("tx") || incoming.has("_ptxn")) return 0;
    if (!SOURCES.has(normalize(incoming.get("utm_source")))) return 0;

    const links = doc.querySelectorAll('a[href^="' + CWS_URL + '"]');
    let updated = 0;
    for (const link of links) {
      const next = buildAttributedUrl(link.getAttribute("href"), loc.search);
      if (next) {
        link.setAttribute("href", next);
        updated++;
      }
    }
    for (const link of doc.querySelectorAll("main a[href], .nav-links a[href]")) {
      const path = link.getAttribute("href");
      const landing = /^\.\.?\/(?:(?:de|es|ja)\/)?$/.test(path)
        && /^\/tabspine\/(?:(?:de|es|ja)\/)?$/.test(link.pathname);
      const medium = landing ? "landing" : PAGE_MEDIA.get(path.replace(/^\.\.\/\.\.\//, "../"));
      if (!medium) continue;
      const next = buildAttributedUrl(CWS_URL + "?utm_medium=" + medium, loc.search);
      const [base, fragment = ""] = path.split(/(?=#)/);
      if (next) link.setAttribute("href", base + new URL(next).search + fragment);
    }
    return updated;
  }

  const api = { buildAttributedUrl, applyAttribution, SOURCES, MEDIUMS, CAMPAIGNS, CONTENTS };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (typeof window !== "undefined" && typeof document !== "undefined") {
    applyAttribution(document, window.location);
  }
})();
