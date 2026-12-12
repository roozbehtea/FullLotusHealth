// Runs the attribution script against a fake window. No network.
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "track.js"), "utf8");

function boot(href, shared) {
  shared = shared || {};
  const mem = shared.mem || {};
  const disk = shared.disk || {};
  const jar = shared.jar || { value: "" };
  let current = new URL(href);
  const location = {};
  ["href", "search", "pathname", "hash", "origin", "protocol"].forEach(function (k) {
    Object.defineProperty(location, k, { get: function () { return current[k]; } });
  });
  const history = { replaceState: function (_s, _t, next) { current = new URL(next, current.origin); } };
  const document = {
    referrer: shared.referrer || "",
    addEventListener: function () {},
    get cookie() { return jar.value; },
    set cookie(v) {
      const pair = String(v).split(";")[0];
      const eq = pair.indexOf("=");
      const key = pair.slice(0, eq);
      const parts = jar.value ? jar.value.split("; ").filter(function (p) { return p.slice(0, eq) !== key && p.indexOf(key + "=") !== 0; }) : [];
      parts.push(pair);
      jar.value = parts.join("; ");
    }
  };
  const storage = function (box) {
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(box, k) ? box[k] : null; }, setItem: function (k, v) { box[k] = String(v); } };
  };
  const events = [];
  const window = {
    location: location, history: history, document: document,
    sessionStorage: storage(mem), localStorage: storage(disk),
    URL: URL, URLSearchParams: URLSearchParams,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    JSON: JSON, console: console, dataLayer: [],
    gtag: function () { events.push(Array.prototype.slice.call(arguments)); }
  };
  const ctx = {
    window: window, location: location, document: document, history: history,
    sessionStorage: window.sessionStorage, localStorage: window.localStorage,
    URL: URL, URLSearchParams: URLSearchParams,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    JSON: JSON, console: console
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { window: window, events: events, url: function () { return current.href; }, shared: { mem: mem, disk: disk, jar: jar } };
}

const landing = boot("https://www.fulllotushealth.com/?paid=test&utm_source=test&gclid=TEST&msclkid=TEST&email=person@example.com&phone=8185551212");
const attr = landing.window.flAttr();
assert.strictEqual(attr.paid, "test");
assert.strictEqual(attr.utm_source, "test");
assert.strictEqual(attr.gclid, "TEST");
assert.strictEqual(attr.msclkid, "TEST");
assert.ok(landing.window.flPageLocation.indexOf("email=") === -1, landing.window.flPageLocation);
assert.ok(landing.window.flPageLocation.indexOf("8185551212") === -1, landing.window.flPageLocation);
assert.ok(landing.window.flPageLocation.indexOf("paid=") === -1, landing.window.flPageLocation);
assert.ok(landing.window.flPageLocation.indexOf("gclid=TEST") !== -1, landing.window.flPageLocation);
assert.ok(landing.url().indexOf("email=") === -1, landing.url());
assert.ok(landing.url().indexOf("paid=test") !== -1, landing.url());
assert.ok(landing.shared.jar.value.indexOf("fl_attr=") === 0, landing.shared.jar.value);
assert.ok(landing.shared.jar.value.indexOf("@") === -1, landing.shared.jar.value);

const next = boot("https://www.fulllotushealth.com/book/acupuncture-initial-treatment", landing.shared);
assert.strictEqual(next.window.flAttr().paid, "test");
assert.strictEqual(next.window.flAttr().gclid, "TEST");
assert.strictEqual(next.events.length, 0);

next.window.flTrackBooking("booking_complete", { id: "cs_test_track1", service_category: "acupuncture", value: 180, email: "nope@nope.com", name: "Ada" });
assert.strictEqual(next.events.length, 1);
assert.strictEqual(next.events[0][1], "booking_complete");
assert.deepStrictEqual(Object.keys(next.events[0][2]).sort(), ["currency", "paid_source", "service_category", "value"]);
assert.strictEqual(next.events[0][2].paid_source, "test");
assert.strictEqual(next.events[0][2].service_category, "acupuncture");
assert.strictEqual(next.events[0][2].value, 180);
assert.strictEqual(next.events[0][2].currency, "USD");
next.window.flTrackBooking("booking_complete", { id: "cs_test_track1", service_category: "acupuncture", value: 180 });
assert.strictEqual(next.events.length, 1, "refresh must not send the event again");

const back = boot("https://www.fulllotushealth.com/book/acupuncture-initial-treatment?paid=cs_test_abc&psrc=fromurl&gclid=FROMURL", { mem: {}, disk: {}, jar: { value: "" } });
assert.strictEqual(back.window.flStripeSession, "cs_test_abc");
assert.strictEqual(back.window.flAttr().paid, "fromurl");
assert.ok(back.url().indexOf("cs_test_abc") === -1, back.url());
assert.strictEqual(back.window.flPageLocation.indexOf("cs_test") , -1);

console.log("ok  attribution logic");
