/* Attribution and booking conversion. Loaded on public pages from the build.
   Saves paid, utm_*, gclid, and msclkid from the landing address. Never saves a name,
   email, phone, or a Stripe session id (those use ?paid=cs_...). The confirmed-booking
   event is not sent from here; the booking and tea sit pages call flTrackBooking. */
(function () {
  var KEY = "fl-attr-v1";
  var COOKIE = "fl_attr";
  var MAX_AGE = 90 * 24 * 60 * 60;
  var URL_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "msclkid"];
  var PII_NAME = /^(email|e-mail|mail|phone|tel|mobile|name|firstname|first_name|lastname|last_name|fullname|full_name|customer_name|address|dob|birth|birthday|member|member_id|ssn|message|note|notes|comment|comments|intake|symptom|symptoms|condition|conditions)$/i;

  function looksEmail(v) { return /@/.test(String(v || "")); }
  function looksPhone(v) {
    var digits = String(v || "").replace(/\D/g, "");
    var stripped = String(v || "").replace(/[\s().+\-]/g, "");
    return digits.length >= 7 && digits.length <= 15 && stripped === digits;
  }
  function isSession(v) { return /^cs_[A-Za-z0-9_]+$/.test(String(v || "")); }
  function safe(v) {
    v = String(v == null ? "" : v).trim();
    if (!v || v.length > 100 || looksEmail(v) || looksPhone(v) || isSession(v)) return "";
    if (!/^[A-Za-z0-9._~+\-]+$/.test(v)) return "";
    return v;
  }
  function piiName(k) {
    return PII_NAME.test(k) || /(email|phone|first_name|last_name)/i.test(k);
  }
  function blank() { return { paid: "", utm_source: "", utm_medium: "", utm_campaign: "", utm_term: "", utm_content: "", gclid: "", msclkid: "" }; }
  function pick(obj) {
    var out = blank();
    if (!obj || typeof obj !== "object") return out;
    out.paid = safe(obj.paid);
    for (var i = 0; i < URL_KEYS.length; i++) out[URL_KEYS[i]] = safe(obj[URL_KEYS[i]]);
    return out;
  }
  function readSession() {
    try { return pick(JSON.parse(sessionStorage.getItem(KEY) || "null")); } catch (e) { return blank(); }
  }
  function readCookie() {
    try {
      var parts = ("; " + document.cookie).split("; " + COOKIE + "=");
      if (parts.length < 2) return blank();
      return pick(JSON.parse(decodeURIComponent(parts.pop().split(";").shift())));
    } catch (e) { return blank(); }
  }
  function merge(a, b) {
    var out = pick(a);
    b = pick(b);
    if (b.paid) out.paid = b.paid;
    for (var i = 0; i < URL_KEYS.length; i++) if (b[URL_KEYS[i]]) out[URL_KEYS[i]] = b[URL_KEYS[i]];
    return out;
  }
  function write(attr) {
    attr = pick(attr);
    try { sessionStorage.setItem(KEY, JSON.stringify(attr)); } catch (e) {}
    try {
      var sec = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = COOKIE + "=" + encodeURIComponent(JSON.stringify(attr)) + "; Path=/; Max-Age=" + MAX_AGE + "; SameSite=Lax" + sec;
    } catch (e) {}
    return attr;
  }
  function fromUrl() {
    var q = new URLSearchParams(location.search);
    var got = blank();
    var adPaid = safe(q.get("paid"));
    var psrc = safe(q.get("psrc"));
    if (adPaid) got.paid = adPaid;
    else if (psrc) got.paid = psrc;
    for (var i = 0; i < URL_KEYS.length; i++) got[URL_KEYS[i]] = safe(q.get(URL_KEYS[i]));
    return got;
  }
  function stripUrl(u) {
    var drop = [];
    u.searchParams.forEach(function (v, k) {
      if (piiName(k) || looksEmail(v) || looksPhone(v)) drop.push(k);
    });
    for (var i = 0; i < drop.length; i++) u.searchParams.delete(drop[i]);
    return u;
  }

  var rawPaid = "";
  try { rawPaid = new URLSearchParams(location.search).get("paid") || ""; } catch (e) {}
  window.flStripeSession = isSession(rawPaid) ? rawPaid : "";
  try { window.flStripeCancelled = !!new URLSearchParams(location.search).get("cancelled"); } catch (e) { window.flStripeCancelled = false; }
  window.flStripeReturn = !!(window.flStripeSession || window.flStripeCancelled);

  var attr = merge(merge(readCookie(), readSession()), fromUrl());
  write(attr);
  window.flAttr = function () { return pick(merge(readCookie(), readSession())); };

  try {
    var cur = stripUrl(new URL(location.href));
    if (window.flStripeSession) cur.searchParams.delete("paid");
    if (window.flStripeCancelled) cur.searchParams.delete("cancelled");
    var next = cur.pathname + cur.search + cur.hash;
    if (next !== location.pathname + location.search + location.hash) history.replaceState(null, "", next);
    var ga = new URL(cur.href);
    ga.searchParams.delete("paid");
    ga.searchParams.delete("cancelled");
    window.flPageLocation = ga.href;
  } catch (e) {
    window.flPageLocation = location.href;
  }
  window.flPageReferrer = "";
  if (document.referrer) {
    try {
      var ref = stripUrl(new URL(document.referrer));
      ref.searchParams.delete("paid");
      ref.searchParams.delete("cancelled");
      window.flPageReferrer = ref.href;
    } catch (e) {}
  }

  function bookingPath(path) {
    return path === "/book" || path === "/book/" || path === "/book-online" || path === "/book-online/" || path === "/tea-sits" || path === "/tea-sits/" || path.indexOf("/book/") === 0;
  }
  function decorate(ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var a = t.closest("a");
    if (!a || !a.href) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (u.origin !== location.origin || !bookingPath(u.pathname)) return;
    var stored = window.flAttr();
    var keys = ["paid"].concat(URL_KEYS);
    var changed = false;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (stored[k] && !u.searchParams.has(k)) { u.searchParams.set(k, stored[k]); changed = true; }
    }
    if (changed) a.href = u.pathname + u.search + u.hash;
  }
  document.addEventListener("mousedown", decorate, true);
  document.addEventListener("click", decorate, true);

  function seen(id) {
    var k = "fl-bc:" + id;
    try { if (sessionStorage.getItem(k)) return true; } catch (e) {}
    try {
      var list = JSON.parse(localStorage.getItem("fl-bc-v1") || "[]");
      if (list && list.indexOf(id) !== -1) return true;
    } catch (e) {}
    if (window.__flBc && window.__flBc[id]) return true;
    return false;
  }
  function remember(id) {
    var k = "fl-bc:" + id;
    try { sessionStorage.setItem(k, "1"); } catch (e) {}
    try {
      var list = JSON.parse(localStorage.getItem("fl-bc-v1") || "[]");
      if (!list || typeof list.push !== "function") list = [];
      if (list.indexOf(id) === -1) list.push(id);
      if (list.length > 40) list = list.slice(-40);
      localStorage.setItem("fl-bc-v1", JSON.stringify(list));
    } catch (e) {}
    window.__flBc = window.__flBc || {};
    window.__flBc[id] = 1;
  }

  window.flTrackBooking = function (eventName, fields) {
    fields = fields || {};
    var id = String(fields.id || "");
    if (!id || id.length > 80 || looksEmail(id) || looksPhone(id) || !/^[A-Za-z0-9_-]+$/.test(id)) return;
    if (seen(id)) return;
    var cat = String(fields.service_category || "");
    if (cat !== "acupuncture" && cat !== "skin" && cat !== "tea" && cat !== "other") cat = "other";
    var src = safe((window.flAttr() || {}).paid) || "none";
    var params = { service_category: cat, currency: "USD", paid_source: src };
    var value = fields.value;
    if (typeof value === "number" && isFinite(value) && value >= 0 && value < 100000) {
      params.value = Math.round(value * 100) / 100;
    }
    remember(id);
    try { if (window.console && console.info) console.info(eventName, params); } catch (e) {}
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag === "function") window.gtag("event", eventName, params);
    else window.dataLayer.push(["event", eventName, params]);
    if (window.FL_ADS && window.FL_ADS.id && window.FL_ADS.label && typeof window.gtag === "function") {
      var conv = { send_to: window.FL_ADS.id + "/" + window.FL_ADS.label, currency: "USD", transaction_id: id };
      if (typeof params.value === "number") conv.value = params.value;
      window.gtag("event", "conversion", conv);
    }
    if (window.FL_UET && window.uetq && window.uetq.push) {
      var rev = { currency: "USD" };
      if (typeof params.value === "number") rev.revenue_value = params.value;
      try { window.uetq.push("event", eventName, rev); } catch (e) {}
    }
  };
})();
