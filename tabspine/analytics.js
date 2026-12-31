(() => {
  "use strict";

  const MEASUREMENT_ID = "G-DW24K7RSLF";
  const CWS_PREFIX = "https://chromewebstore.google.com/detail/jjjcjldabmmabokkflmmhjpkkhphpbpb";

  function shouldSkipTracking(loc, nav, win) {
    if (!MEASUREMENT_ID || MEASUREMENT_ID === "G-PENDING" || !/^G-[A-Z0-9]{6,14}$/.test(MEASUREMENT_ID)) return true;
    if (!loc || (loc.protocol !== "http:" && loc.protocol !== "https:")) return true;
    if (nav && nav.doNotTrack === "1") return true;
    if (win && win.doNotTrack === "1") return true;
    try {
      const params = new URLSearchParams(loc.search || "");
      if (params.has("tx") || params.has("_ptxn")) return true;
    } catch {
      return true;
    }
    return false;
  }

  function extractAllowlistedUtms(search) {
    const out = {};
    try {
      const params = new URLSearchParams(search || "");
      for (const key of ["utm_source", "utm_medium", "utm_campaign"]) {
        const val = params.get(key);
        if (val) out[key] = val.trim().toLowerCase().slice(0, 64);
      }
    } catch {
      return {};
    }
    return out;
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
      let locationTag = "body";
      if (storeLink.closest(".hero")) locationTag = "hero";
      else if (storeLink.closest("#pricing")) locationTag = "pricing";
      else if (storeLink.closest(".callout")) locationTag = "callout";
      return {
        name: "cws_install_click",
        params: Object.assign({ page_path: pagePath, cta_location: locationTag }, utms),
      };
    }

    const copyBtn = target.closest("button.copy-desktop-link");
    if (copyBtn) {
      return { name: "copy_desktop_link", params: { page_path: pagePath } };
    }

    const demoLink = target.closest('a[href*="/demo/"], a[href*="./demo/"]');
    if (demoLink) {
      return { name: "demo_open_click", params: { page_path: pagePath } };
    }

    const buyBtn = target.closest("#buy-pro");
    if (buyBtn) {
      return { name: "buy_pro_click", params: { page_path: pagePath } };
    }

    return null;
  }

  function init(win, doc, nav) {
    if (!win || !doc || shouldSkipTracking(win.location, nav, win)) return false;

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

    doc.addEventListener("click", (event) => {
      const evt = buildClickEvent(event.target, win.location);
      if (evt) gtag("event", evt.name, evt.params);
    });
    return true;
  }

  const api = { MEASUREMENT_ID, shouldSkipTracking, extractAllowlistedUtms, buildClickEvent, init };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (typeof window !== "undefined" && typeof document !== "undefined") {
    init(window, document, typeof navigator !== "undefined" ? navigator : null);
  }
})();
