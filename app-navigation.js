/* Smart Android/PWA back navigation for the Al-Ittihad mobile app. */
(function () {
  "use strict";

  const HOME_URL = new URL("./asd.html", window.location.href);
  const currentUrl = new URL(window.location.href);
  const isHome = currentUrl.pathname.replace(/\/$/, "").endsWith("/asd.html");
  const HOME_ENTRY_KEY = "alIttihadHomeEntry";
  const RETURNING_HOME_KEY = "alIttihadReturningHome";
  let lastHomeBackAt = 0;
  let toastNode = null;

  function showBackToast() {
    if (!toastNode) {
      toastNode = document.createElement("div");
      toastNode.setAttribute("role", "status");
      toastNode.textContent = "اضغط مرة ثانية للخروج من التطبيق";
      Object.assign(toastNode.style, {
        position: "fixed",
        left: "50%",
        bottom: "calc(62px + env(safe-area-inset-bottom, 0px))",
        transform: "translateX(-50%)",
        zIndex: "2147483647",
        maxWidth: "calc(100% - 32px)",
        padding: "11px 17px",
        borderRadius: "12px",
        background: "rgba(8, 21, 47, .96)",
        border: "1px solid rgba(244, 196, 48, .65)",
        color: "#fff",
        font: "bold 13px Arial, sans-serif",
        textAlign: "center",
        boxShadow: "0 5px 20px rgba(0,0,0,.35)",
        pointerEvents: "none",
        opacity: "0",
        transition: "opacity .18s ease"
      });
      document.body.appendChild(toastNode);
    }
    toastNode.style.opacity = "1";
    window.clearTimeout(toastNode._hideTimer);
    toastNode._hideTimer = window.setTimeout(function () {
      if (toastNode) toastNode.style.opacity = "0";
    }, 1800);
  }

  // Clear a stale navigation marker when the home page is opened normally.
  if (isHome && window.sessionStorage.getItem(RETURNING_HOME_KEY) !== "1") {
    window.sessionStorage.removeItem(HOME_ENTRY_KEY);
  }

  // Internal app links use one home entry and replace intermediate sections.
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;

    const target = new URL(link.href, window.location.href);
    if (target.origin !== window.location.origin) return;
    if (target.pathname === currentUrl.pathname && target.search === currentUrl.search) return;

    event.preventDefault();

    if (target.pathname.replace(/\/$/, "").endsWith("/asd.html") && !isHome) {
      if (window.sessionStorage.getItem(HOME_ENTRY_KEY) === "1") {
        window.sessionStorage.setItem(RETURNING_HOME_KEY, "1");
        window.history.go(-2);
      } else {
        window.location.replace(target.href);
      }
      return;
    }

    if (isHome) {
      window.history.replaceState(null, "", window.location.href);
      window.sessionStorage.setItem(HOME_ENTRY_KEY, "1");
      window.location.assign(target.href);
    } else {
      window.location.replace(target.href);
    }
  }, true);

  // Add one guard entry so Android Back can be handled on every app page.
  window.history.pushState({ alIttihadBackGuard: true }, "", window.location.href);

  window.addEventListener("popstate", function () {
    if (!isHome) {
      if (window.sessionStorage.getItem(HOME_ENTRY_KEY) === "1") {
        window.sessionStorage.setItem(RETURNING_HOME_KEY, "1");
        window.history.back();
      } else {
        window.location.replace(HOME_URL.href);
      }
      return;
    }

    if (window.sessionStorage.getItem(RETURNING_HOME_KEY) === "1") {
      window.sessionStorage.removeItem(RETURNING_HOME_KEY);
      window.history.pushState({ alIttihadBackGuard: true }, "", window.location.href);
      return;
    }

    const now = Date.now();
    if (now - lastHomeBackAt < 2000) {
      lastHomeBackAt = 0;
      window.history.back();
      return;
    }

    lastHomeBackAt = now;
    showBackToast();
    window.history.pushState({ alIttihadBackGuard: true }, "", window.location.href);
  });
})();
