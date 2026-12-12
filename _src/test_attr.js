// Return-URL suffix: keeps click ids, drops emails, phones, and Stripe session ids.
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const ctx = { encodeURIComponent, decodeURIComponent, String, RegExp };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "teasits/Code.gs"), "utf8"), ctx);
const { attrSuffix_, withAttr_ } = ctx;

const suffix = attrSuffix_({
  attr: {
    paid: "test",
    utm_source: "test",
    utm_medium: "cpc",
    gclid: "TEST",
    msclkid: "TEST",
    email: "a@b.com",
    phone: "8185551212",
    name: "Ada"
  }
});
assert.ok(suffix.indexOf("psrc=test") !== -1, suffix);
assert.ok(suffix.indexOf("utm_source=test") !== -1, suffix);
assert.ok(suffix.indexOf("gclid=TEST") !== -1, suffix);
assert.ok(suffix.indexOf("msclkid=TEST") !== -1, suffix);
assert.ok(suffix.indexOf("@") === -1, suffix);
assert.ok(suffix.indexOf("818") === -1, suffix);
assert.ok(suffix.indexOf("Ada") === -1, suffix);
assert.ok(!/(^|&)paid=/.test(suffix), "ad paid must not reuse the paid key: " + suffix);

const session = attrSuffix_({ attr: { paid: "cs_test_abc", gclid: "TEST" } });
assert.ok(session.indexOf("cs_test") === -1, session);
assert.ok(session.indexOf("gclid=TEST") !== -1, session);

const base = "https://www.fulllotushealth.com/book/acupuncture-initial-treatment?paid={CHECKOUT_SESSION_ID}";
const url = withAttr_(base, suffix);
assert.ok(url.indexOf("{CHECKOUT_SESSION_ID}") !== -1, url);
assert.ok(url.indexOf("psrc=test") !== -1, url);
assert.strictEqual(withAttr_(base, ""), base);
assert.strictEqual(withAttr_(base, "&" + "x".repeat(2000)), base);

console.log("ok  attr suffix");
