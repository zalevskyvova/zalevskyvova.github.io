(() => {
  "use strict";

  const CWS_ORIGIN = "https://chromewebstore.google.com";
  const CWS_PATH = "/detail/jjjcjldabmmabokkflmmhjpkkhphpbpb";
  const CWS_URL = CWS_ORIGIN + CWS_PATH;

  const SOURCES = new Set([
    "producthunt",
    "reddit",
    "youtube",
    "alternativeto",
    "saashub",
    "uneed",
    "peerlist",
    "microlaunch",
    "toolfinder",
    "hackernews",
    "x",
    "indiehackers",
    "superuser",
    "quora",
    "linktr",
    "site",
  ]);

  const MEDIUMS = new Set([
    "launch",
    "video",
    "tutorial",
    "short",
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
    "guide",
    "feedback",
    "pricing_free",
    "post_faq",
    "backup_viewer",
    "interactive_demo",
    "tabs-outliner-alternative",
    "export-tabs-outliner-backup",
    "chrome-tree-tab-manager",
    "save-chrome-tab-groups-sessions",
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
    "launch-2027",
    "tabspine_pro",
    "short_overload",
    "short_switching",
    "short_migration",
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
    for (const path of ["./demo/", "../tabspine/demo/"]) {
      const demo = doc.querySelector?.(`a[href="${path}"]`);
      if (!demo) continue;
      const next = buildAttributedUrl(CWS_URL + "?utm_medium=interactive_demo", loc.search);
      if (next) demo.setAttribute("href", path + new URL(next).search);
    }
    return updated;
  }

  const api = { buildAttributedUrl, applyAttribution, SOURCES, MEDIUMS, CAMPAIGNS };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (typeof window !== "undefined" && typeof document !== "undefined") {
    applyAttribution(document, window.location);
  }
})();
