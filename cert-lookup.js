/*
  Certificates are issued by the Google Form "Participant Feedback & Certificate Request".
  The form's script keeps the list and answers here as a small web app:
    ?code=CODE → the certificate in someone's emailed link (Google reserves "c")
    ?s=SERIAL  → the verify page / QR code
  Paste the web app URL into API_URL. Until then, pages show "not open yet".
*/
(function () {
  var API_URL = "https://script.google.com/macros/s/AKfycbxxFBxct-JV1UfHw7XzpObQAaM7a_TvlRCM-vJbquJSwPt__EI7-u71-P7LBayiiD5YKw/exec";
  var FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSf5QhmsN4gH6ash5yuqY0jF9fJGRAiRC8L_70ZLGF77-rxnsw/viewform";
  var EVENT = "2026 Registry Lecture, 19 November 2026";

  function viaJsonp(url) {
    return new Promise(function (resolve, reject) {
      var cb = "mcuCb" + Date.now() + Math.floor(Math.random() * 1e6);
      var s = document.createElement("script");
      var timer = setTimeout(function () { cleanup(); reject(new Error("timeout")); }, 20000);
      function cleanup() { clearTimeout(timer); delete window[cb]; s.remove(); }
      window[cb] = function (data) { cleanup(); resolve(data); };
      s.onerror = function () { cleanup(); reject(new Error("network")); };
      s.src = url + "&callback=" + cb;
      document.head.appendChild(s);
    });
  }

  function ask(param, value) {
    var url = API_URL + "?" + param + "=" + encodeURIComponent(value) + "&t=" + Date.now();
    return fetch(url, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("http"); return r.json(); })
      .catch(function () { return viaJsonp(url); });
  }

  function lookup(kind, raw) {
    if (!API_URL) return Promise.resolve({ status: "pending" });
    var value = String(raw || "").trim();
    if (kind === "serial") value = value.toUpperCase().replace(/\s+/g, "");
    if (!value) return Promise.resolve({ status: "not-found" });
    return ask(kind === "code" ? "code" : "s", value).then(function (d) {
      if (d && d.status === "found") {
        var w = d.w || "";
        return { status: "found", record: { n: d.n, s: d.s, w: w, e: w ? w.split(/\s*\|\s*/).join("; ") + ". Maiden McPherson University Registry Week, 16–20 November 2026" : EVENT } };
      }
      if (d && d.status === "error") throw new Error("server");
      return { status: "not-found" };
    });
  }

  window.MCULookup = { lookup: lookup, isLive: function () { return !!API_URL; }, formUrl: FORM_URL };
})();
