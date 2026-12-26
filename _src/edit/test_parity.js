#!/usr/bin/env node
/* Checks that assets/site-edits.js (used by /edit when publishing) and _src/site_edits.py
 * (used by the build) turn the same edits into the same pages.
 * Run from the repo root after a build:  node _src/edit/test_parity.js
 */
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..");
const SE = require(path.join(ROOT, "assets", "site-edits.js"));
const he = s => s;   // node has no DOM; the built pages only use the entities site-edits.js knows

const index = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "edit-pages.json"), "utf8"));
let seed = 7;
const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const TEXT = ["h1", "h2", "h3", "p", "li", "summary", "dd", "a", "figcaption", "td"];

const cases = [];
for (const pg of index.pages) {
  const html = fs.readFileSync(path.join(ROOT, pg.rel), "utf8");
  const els = SE.scan(html);
  const counts = {};
  const keyed = els.map(el => {
    const key = el.tag === "img" ? (SE.attr(el.attrs, "src") || "") : SE.textOf(html.slice(el.s1, el.e0));
    const k = el.tag + "\u0000" + key; const n = counts[k] || 0; counts[k] = n + 1;
    return { el, key, n };
  });
  const pool = keyed.filter(x => (TEXT.includes(x.el.tag) && x.key) || x.el.tag === "img");
  for (let i = 0; i < 6 && pool.length; i++) {
    const x = pool[rnd(pool.length)], loc = { page: pg.path, tag: x.el.tag, n: x.n };
    if (x.el.tag === "img") {
      loc.src = x.key;
      cases.push(Object.assign({ kind: "image", attrs: { src: "/assets/photos/hand-20261222t0530abc.jpg", srcset: "/assets/photos/hand-20261222t0530abc-640.webp 640w", width: "640", height: "480", alt: "Test \u201cphoto\u201d & more" } }, loc));
    } else {
      loc.text = x.key;
      const k = rnd(3);
      if (k === 0) cases.push(Object.assign({ kind: "text", html: "Changed <b>words</b> \u2019 & more" }, loc));
      else if (k === 1) cases.push(Object.assign({ kind: "remove" }, loc));
      else cases.push(Object.assign({ kind: "insert", html: '<figure class="photo"><img src="/assets/photos/hand-x.jpg" alt="x" width="1" height="1" loading="lazy"></figure>' }, loc));
    }
  }
  cases.push({ kind: "meta", page: pg.path, field: "title", before: pg.title, after: "New title \u2019 & <ok>" });
}
// newer kinds: attributes on a section, insert before, scheduled edits (one due, one later)
{
  const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const secs = SE.scan(home).filter(el => el.tag === "section");
  const pick = secs[Math.min(2, secs.length - 1)], key = SE.textOf(home.slice(pick.s1, pick.e0));
  cases.push({ kind: "attrs", page: "/", tag: "section", text: key, n: 0, attrs: { class: "flh-bg flh-bg-dark", style: "background-image:linear-gradient(rgba(0,0,0,.4),rgba(0,0,0,.4)),url(/assets/photos/hand-x.gif)" } });
  cases.push({ kind: "insert", where: "before", page: "/", tag: "section", text: key, n: 0, html: '<p class="g-actions"><a class="btn" href="/book">Book \u2019 now</a></p>' });
  cases.push({ kind: "text", page: "/", tag: "section", text: key, n: 0, html: "<p>x</p>", publishAt: "2999-01-01T00:00:00.000Z" });
  cases.push({ kind: "remove", page: "/", tag: "section", text: key, n: 0, publishAt: "2001-01-01T00:00:00.000Z" });
  const a = SE.scan(home).find(el => el.tag === "a" && SE.textOf(home.slice(el.s1, el.e0)));
  cases.push({ kind: "attrs", page: "/", tag: "a", text: SE.textOf(home.slice(a.s1, a.e0)), n: 0, attrs: { href: "/tea-sits?x=1&y=2" } });
}
// header and footer edits that apply to every page
cases.push({ kind: "text", page: "*", within: "site-footer", tag: "h2", text: "Contact", n: 0, html: "Get in touch" });
cases.push({ kind: "text", page: "*", within: "site-header", tag: "a", text: "Home", n: 0, html: "Start" });
// FAQ answer edit also updates the page's FAQ structured data
{
  const ins = fs.readFileSync(path.join(ROOT, "insurance.html"), "utf8");
  const blocks = [...ins.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const ld = JSON.parse(blocks.find(b => b.includes('"FAQPage"')));
  const ans = ld.mainEntity[0].acceptedAnswer.text;
  const els = SE.scan(ins).filter(el => SE.textOf(ins.slice(el.s1, el.e0)) === SE.norm(ans));
  if (els.length) cases.push({ kind: "text", page: "/insurance", tag: els[els.length - 1].tag, text: SE.norm(ans), n: 0, html: "A new answer \u2014 with a dash." });
}

function runJs(edit) {
  const rels = edit.page === "*" ? index.chrome : [SE.relOf(edit.page)];
  const pages = {};
  rels.forEach(r => { pages[r] = fs.readFileSync(path.join(ROOT, r), "utf8"); });
  const failed = SE.applyAll(pages, [edit], SE.relOf, index.chrome);
  return { failed: failed.length, pages };
}

const py = cp.spawnSync("python3", ["-I", "-B", "-c", `
import json, sys, pathlib
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "_src"))})
import site_edits
root = pathlib.Path(${JSON.stringify(ROOT)})
cases = json.load(sys.stdin)
index = json.loads(${JSON.stringify(JSON.stringify(index))})
out = []
for edit in cases:
    rels = index["chrome"] if edit["page"] == "*" else [site_edits.rel_of(edit["page"])]
    pages = {r: (root / r).read_text(encoding="utf-8") for r in rels}
    failed = site_edits.apply_all(pages, [edit])
    out.append({"failed": len(failed), "pages": pages})
json.dump(out, sys.stdout)
`], { input: JSON.stringify(cases), maxBuffer: 1 << 30, encoding: "utf8" });
if (py.status !== 0) { console.error(py.stderr); process.exit(1); }
const pyOut = JSON.parse(py.stdout);

let bad = 0, placed = 0, ldSynced = 0;
cases.forEach((edit, i) => {
  const js = runJs(edit), p = pyOut[i];
  if (js.failed !== p.failed) { bad++; console.log("placement differs", edit.kind, edit.page, edit.tag, (edit.text || edit.src || "").slice(0, 60)); return; }
  if (!js.failed) placed++;
  for (const r of Object.keys(js.pages)) {
    if (js.pages[r] !== p.pages[r]) {
      bad++;
      const a = js.pages[r], b = p.pages[r]; let k = 0; while (a[k] === b[k]) k++;
      console.log("output differs", edit.kind, r, "\n js:", JSON.stringify(a.slice(k - 40, k + 80)), "\n py:", JSON.stringify(b.slice(k - 40, k + 80)));
      break;
    }
  }
  if (edit.page === "/insurance" && edit.html && edit.html.includes("new answer") && js.pages["insurance.html"].includes("A new answer \\u2014 with a dash.")) ldSynced++;
});
console.log(`${cases.length} edits, ${placed} placed, ${bad} differences, FAQ data kept in step: ${ldSynced ? "yes" : "no"}`);
process.exit(bad ? 1 : 0);
