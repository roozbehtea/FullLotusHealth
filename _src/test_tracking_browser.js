// Headless check of the built site: tags stay off while ids are TODO, booking_complete
// fires only after a confirmed return, and the landing click ids survive the trip.
// Usage: node _src/test_tracking_browser.js   (after python3 _src/build.py)
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
let puppeteer;
try { puppeteer = require("puppeteer-core"); }
catch (e) { puppeteer = require("/tmp/pw/node_modules/puppeteer-core"); }

const lines = [];
function log(s) { lines.push(s); console.log(s); }
function fail(s) { log("FAIL " + s); throw new Error(s); }

function startServer() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      let rel = decodeURIComponent((req.url || "/").split("?")[0]);
      if (rel.endsWith("/")) rel += "index.html";
      else if (!path.extname(rel) && fs.existsSync(path.join(root, rel + ".html"))) rel += ".html";
      const file = path.join(root, rel);
      fs.readFile(file, function (err, buf) {
        if (err) { res.writeHead(404); res.end("missing"); return; }
        const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
        res.writeHead(200, { "Content-Type": type });
        res.end(buf);
      });
    });
    srv.listen(0, "127.0.0.1", function () { resolve(srv); });
  });
}

function mock(url) {
  if (url.indexOf("appt_confirm") !== -1) {
    return { ok: true, amount: 180, id: "cs_test_track1", service: "Acupuncture: Initial Treatment", when: "Monday, January 5 at 10:00 AM", intake: false, skin: false, online: false, series: false, name: "Should Not Be Tracked" };
  }
  if (url.indexOf("action=confirm") !== -1) {
    return { ok: true, amount: 35, seats: 1, sit: "Tuesday at 8:30 AM", name: "Should Not Be Tracked" };
  }
  if (url.indexOf("script.google.com") !== -1 || url.indexOf("githubusercontent") !== -1) {
    return { days: [], sits: [] };
  }
  return null;
}

async function completeEvents(page) {
  return page.evaluate(function () {
    return (window.dataLayer || []).map(function (item) {
      try { return Array.from(item); } catch (e) { return null; }
    }).filter(function (item) { return item && item[0] === "event" && item[1] === "booking_complete"; });
  });
}

(async function () {
  const srv = await startServer();
  const port = srv.address().port;
  const origin = "http://127.0.0.1:" + port;
  const browser = await puppeteer.launch({
    executablePath: "/usr/local/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const consoleLog = [];
  page.on("console", function (msg) { consoleLog.push(msg.type() + " " + msg.text()); });
  page.on("pageerror", function (err) { log("pageerror " + err.message); });
  await page.setRequestInterception(true);
  const seen = [];
  page.on("request", function (req) {
    const url = req.url();
    if (url.indexOf(origin) !== 0) seen.push(url.split("?")[0].slice(0, 80) + (url.indexOf("action=") === -1 ? "" : url.slice(url.indexOf("action="), url.indexOf("action=") + 40)));
    const body = mock(url);
    if (body) {
      req.respond({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      return;
    }
    if (url.indexOf("googletagmanager") !== -1 || url.indexOf("google-analytics") !== -1 || url.indexOf("bat.bing.com") !== -1) {
      req.abort();
      return;
    }
    if (url.indexOf(origin) === 0) { req.continue(); return; }
    req.abort();
  });
  try {
    const homeHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
    if (homeHtml.indexOf("AW-") !== -1 || homeHtml.indexOf("bat.bing.com") !== -1 || homeHtml.indexOf("booking_complete") !== -1) {
      fail("home page emitted an ads tag, UET, or booking_complete while ids are TODO");
    }
    log("home html: GA4 only, no AW- id, no bat.bing.com, no booking_complete");

    await page.goto(origin + "/?paid=test&utm_source=test&gclid=TEST&msclkid=TEST", { waitUntil: "domcontentloaded" });
    const landed = await page.evaluate(function () { return window.flAttr(); });
    log("landing flAttr " + JSON.stringify(landed));
    if (landed.paid !== "test" || landed.utm_source !== "test" || landed.gclid !== "TEST" || landed.msclkid !== "TEST") fail("landing did not store the click ids");
    const pageLoc = await page.evaluate(function () { return window.flPageLocation; });
    if (pageLoc.indexOf("paid=") !== -1) fail("page_location still has paid: " + pageLoc);
    const flags = await page.evaluate(function () { return { ads: window.FL_ADS || null, uet: window.FL_UET || null }; });
    if (flags.ads || flags.uet) fail("Ads or UET ran while the ids are TODO");
    log("FL_ADS and FL_UET are unset");

    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.evaluate(function () {
        var links = Array.prototype.slice.call(document.querySelectorAll('a[href="/book-online"]'));
        var link = links.filter(function (a) {
          var r = a.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })[0];
        if (!link) throw new Error("no visible book link");
        link.click();
      })
    ]);
    const booked = new URL(page.url());
    log("after Book click " + booked.pathname + booked.search);
    const want = { paid: "test", utm_source: "test", gclid: "TEST", msclkid: "TEST" };
    Object.keys(want).forEach(function (k) {
      if (booked.searchParams.get(k) !== want[k]) fail("Book link dropped " + k + " (" + booked.search + ")");
    });
    if ((await completeEvents(page)).length) fail("book click or /book-online fired booking_complete");
    log("book click did not fire booking_complete");

    await page.goto(origin + "/book/acupuncture-initial-treatment", { waitUntil: "domcontentloaded" });
    if (!(await page.$("#sched"))) fail("booking page did not render");
    const carried = await page.evaluate(function () { return window.flAttr(); });
    log("book page without a query string, flAttr " + JSON.stringify(carried));
    if (carried.paid !== "test" || carried.gclid !== "TEST") fail("storage did not carry click ids onto /book/");
    if ((await completeEvents(page)).length) fail("opening the booking page fired booking_complete");
    log("opening /book/ did not fire booking_complete");

    await page.goto(origin + "/book/acupuncture-initial-treatment?paid=cs_test_track1", { waitUntil: "domcontentloaded" });
    try {
      await page.waitForFunction(function () {
        var n = document.querySelector(".sch-status");
        return n && /You are booked/.test(n.textContent);
      }, { timeout: 8000 });
    } catch (err) {
      const diag = await page.evaluate(function () {
        var n = document.querySelector(".sch-status");
        return { url: location.href, session: window.flStripeSession || "", status: n ? n.textContent : "(no status)" };
      });
      log("confirm diag " + JSON.stringify(diag));
      log("requests " + seen.join(" || "));
      log("console " + consoleLog.slice(-20).join(" | "));
      throw err;
    }
    const ev = await completeEvents(page);
    log("confirmation dataLayer " + JSON.stringify(ev));
    if (ev.length !== 1) fail("expected one booking_complete, got " + ev.length);
    const params = ev[0][2];
    if (params.service_category !== "acupuncture" || params.value !== 180 || params.currency !== "USD" || params.paid_source !== "test") {
      fail("unexpected params " + JSON.stringify(params));
    }
    if (JSON.stringify(params).indexOf("Should Not Be Tracked") !== -1 || JSON.stringify(params).indexOf("@") !== -1) fail("confirmation event included personal details");
    const conversions = await page.evaluate(function () {
      return (window.dataLayer || []).map(function (item) { try { return Array.from(item); } catch (e) { return null; } })
        .filter(function (item) { return item && item[1] === "conversion"; });
    });
    if (conversions.length) fail("a Google Ads conversion fired while the ads id is TODO");
    const bar = page.url();
    if (bar.indexOf("cs_test_track1") !== -1) fail("Stripe session id stayed in the address bar: " + bar);
    log("address after confirm " + bar);
    fs.mkdirSync("/opt/cursor/artifacts", { recursive: true });
    await page.screenshot({ path: "/opt/cursor/artifacts/booking-complete-confirm.png" });
    log("screenshot /opt/cursor/artifacts/booking-complete-confirm.png");

    await page.goto(origin + "/book/acupuncture-initial-treatment?paid=cs_test_track1", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(function () {
      var n = document.querySelector(".sch-status");
      return n && /You are booked/.test(n.textContent);
    }, { timeout: 8000 });
    const again = await completeEvents(page);
    log("second visit dataLayer " + JSON.stringify(again));
    if (again.length !== 0) fail("booking_complete fired again on the same booking");

    await page.goto(origin + "/?email=person@example.com&phone=8185551212&gclid=KEEPGCLID", { waitUntil: "domcontentloaded" });
    const cleaned = page.url();
    const loc = await page.evaluate(function () { return window.flPageLocation; });
    log("pii url " + cleaned);
    log("pii page_location " + loc);
    if (cleaned.indexOf("person@example.com") !== -1 || cleaned.indexOf("8185551212") !== -1) fail("email or phone stayed in the address bar");
    if (loc.indexOf("person@example.com") !== -1 || loc.indexOf("8185551212") !== -1) fail("email or phone was sent as page_location");
    if (loc.indexOf("KEEPGCLID") === -1) fail("gclid was stripped from page_location");

    await page.goto(origin + "/tea-sits", { waitUntil: "domcontentloaded" });
    if ((await completeEvents(page)).length) fail("opening /tea-sits fired booking_complete");
    log("opening /tea-sits did not fire booking_complete");
    await page.goto(origin + "/tea-sits?paid=cs_test_tea1&psrc=test&utm_source=test&gclid=TEST&msclkid=TEST", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(function () {
      var n = document.querySelector(".ts-status");
      return n && /You're in/.test(n.textContent);
    }, { timeout: 8000 });
    const tea = await completeEvents(page);
    log("tea confirmation dataLayer " + JSON.stringify(tea));
    if (tea.length !== 1) fail("expected one tea booking_complete, got " + tea.length);
    if (tea[0][2].service_category !== "tea" || tea[0][2].value !== 35 || tea[0][2].paid_source !== "test" || tea[0][2].currency !== "USD") {
      fail("unexpected tea params " + JSON.stringify(tea[0][2]));
    }
    await page.goto(origin + "/tea-sits?paid=cs_test_tea1", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(function () {
      var n = document.querySelector(".ts-status");
      return n && /You're in/.test(n.textContent);
    }, { timeout: 8000 });
    if ((await completeEvents(page)).length) fail("tea booking_complete fired again on refresh");
    log("tea refresh did not fire again");

    const info = consoleLog.filter(function (line) { return line.indexOf("booking_complete") !== -1; });
    log("console lines containing booking_complete: " + info.length);
    fs.writeFileSync("/opt/cursor/artifacts/booking-tracking-log.txt", lines.concat(["", "console:", ""].concat(info)).join("\n") + "\n");
    log("wrote /opt/cursor/artifacts/booking-tracking-log.txt");
  } finally {
    await browser.close();
    srv.close();
  }
})().catch(function (err) {
  console.error(err);
  try { fs.mkdirSync("/opt/cursor/artifacts", { recursive: true }); fs.writeFileSync("/opt/cursor/artifacts/booking-tracking-log.txt", lines.join("\n") + "\n" + err.stack); } catch (e) {}
  process.exit(1);
});
