/*
 * Legend Labs site analytics. Add to a project's site:
 *   <script defer src="https://legend-labs.vercel.app/track.js" data-endpoint="…your project's address…"></script>
 * Sends a page view on each page (including in-app navigation) and any uncaught JavaScript error.
 * No cookies, nothing stored in the browser.
 */
(function () {
  var script = document.currentScript;
  var endpoint = script && script.getAttribute("data-endpoint");
  if (!endpoint || !navigator.sendBeacon) return;
  var sentErrors = 0;

  function send(data) {
    data.h = location.hostname;
    data.p = location.pathname;
    try {
      navigator.sendBeacon(endpoint, JSON.stringify(data));
    } catch {
      /* never break the site */
    }
  }

  var last = null;
  function view() {
    if (location.pathname === last) return;
    last = location.pathname;
    send({ t: "view", r: document.referrer });
  }

  function error(message, source) {
    if (sentErrors >= 10 || !message) return; // at most 10 per page load
    sentErrors += 1;
    send({ t: "error", m: String(message).slice(0, 1000), s: source ? String(source).slice(0, 500) : undefined });
  }

  window.addEventListener("error", function (e) {
    error(e.message, e.filename ? e.filename + ":" + e.lineno : "");
  });
  window.addEventListener("unhandledrejection", function (e) {
    var reason = e.reason;
    error(reason && reason.message ? reason.message : reason, "unhandled promise");
  });

  // Single-page apps change the address without loading a page.
  ["pushState", "replaceState"].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      setTimeout(view, 0);
      return result;
    };
  });
  window.addEventListener("popstate", view);
  view();
})();
