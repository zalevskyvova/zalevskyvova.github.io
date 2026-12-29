(() => {
  "use strict";

  const CWS_ORIGIN = "https://chromewebstore.google.com";
  const CWS_PATH = "/detail/jjjcjldabmmabokkflmmhjpkkhphpbpb";
  const DEFAULT_URL = CWS_ORIGIN + CWS_PATH + "?utm_source=site&utm_medium=landing&utm_campaign=tabspine";
  const ALLOWED_PARAMS = new Set(["utm_source", "utm_medium", "utm_campaign"]);

  function resolveDesktopUrl(rawHref) {
    if (typeof rawHref !== "string" || !rawHref) return DEFAULT_URL;
    let parsed;
    try {
      parsed = new URL(rawHref);
    } catch {
      return DEFAULT_URL;
    }
    if (parsed.origin !== CWS_ORIGIN || parsed.pathname !== CWS_PATH) return DEFAULT_URL;

    const clean = new URL(CWS_ORIGIN + CWS_PATH);
    for (const [key, value] of parsed.searchParams.entries()) {
      if (ALLOWED_PARAMS.has(key) && value) {
        clean.searchParams.set(key, value);
      }
    }
    return clean.search ? clean.href : DEFAULT_URL;
  }

  async function copyDesktopLink(button, statusEl, deps) {
    const doc = deps && deps.doc ? deps.doc : (typeof document !== "undefined" ? document : null);
    const nav = deps && deps.nav ? deps.nav : (typeof navigator !== "undefined" ? navigator : null);
    const target = button?.dataset?.copyTarget;
    const install = target ? doc?.getElementById(target) : doc?.querySelector(".chrome-install");
    const rawHref = install?.getAttribute("href") || button?.getAttribute("data-copy-url") || "";
    const url = resolveDesktopUrl(rawHref);

    try {
      if (!nav || !nav.clipboard || typeof nav.clipboard.writeText !== "function") {
        throw new Error("clipboard_unavailable");
      }
      await nav.clipboard.writeText(url);
      if (statusEl) statusEl.textContent = statusEl.dataset?.success || "Copied link for desktop Chrome.";
      return { copied: true, url };
    } catch {
      if (statusEl) statusEl.textContent = (statusEl.dataset?.error || "Copy unavailable. Open on desktop:") + " " + url;
      return { copied: false, url };
    }
  }

  function initCopyLinks(doc, nav) {
    if (!doc || typeof doc.querySelectorAll !== "function") return 0;
    const buttons = doc.querySelectorAll(".copy-desktop-link");
    let bound = 0;
    for (const button of buttons) {
      const statusId = button.getAttribute("aria-describedby");
      const statusEl = statusId && typeof doc.getElementById === "function" ? doc.getElementById(statusId) : null;
      button.addEventListener("click", () => {
        copyDesktopLink(button, statusEl, { doc, nav });
      });
      bound++;
    }
    const share = doc.getElementById?.("share-desktop-link");
    if (share && typeof nav?.share === "function") {
      const url = resolveDesktopUrl(doc.querySelector(".chrome-install")?.getAttribute("href"));
      const data = { title: "TabSpine by Zalevsky Tools", url };
      if (!nav.canShare || nav.canShare(data)) {
        share.hidden = false;
        share.addEventListener("click", async () => {
          const status = doc.getElementById("copy-status");
          status.textContent = "";
          try {
            await nav.share(data);
          } catch (error) {
            if (error?.name !== "AbortError") status.textContent = "Sharing unavailable. Use Copy desktop link.";
          }
        });
        bound++;
      }
    }
    return bound;
  }

  const api = { resolveDesktopUrl, copyDesktopLink, initCopyLinks, DEFAULT_URL };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (typeof document !== "undefined") {
    initCopyLinks(document, typeof navigator !== "undefined" ? navigator : null);
  }
})();
