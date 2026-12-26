/* Full Lotus Health: hand edits made on /edit, applied to a built page.
 *
 * The same rules live in _src/site_edits.py, which the site build runs, so an edit
 * published from /edit survives every later rebuild. Keep the two files in step;
 * _src/edit/test_parity.js checks that they give the same pages.
 *
 * An edit finds its spot by tag, the element's visible text and which match it is
 * (n, counting from 0). Header and footer edits ("within") count inside the site
 * header or footer only and apply to every page.
 *
 * Kinds: text (new inner HTML), remove, insert (after the element, or before it with
 * where: "before"), image (new img attributes, found by src), attrs (new attributes on any
 * element, found like text: a section's background, a link's address), meta (Google title or
 * description). An edit with publishAt waits until that time; until then it is skipped.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SiteEdits = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1, track: 1, wbr: 1 };
  var TOKEN = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<![^>]*>|<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  var TAGS = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<![^>]*>|<\/?[a-zA-Z][\w-]*(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  var WS = /[ \t\n\r\f\v\u00a0]+/g;
  var BASIC = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", middot: "\u00b7", hellip: "\u2026", mdash: "\u2014", ndash: "\u2013", copy: "\u00a9", reg: "\u00ae", trade: "\u2122", times: "\u00d7", deg: "\u00b0" };

  var unescapeImpl = null;
  function unescapeHtml(s) {
    if (s.indexOf("&") < 0) return s;
    if (unescapeImpl) return unescapeImpl(s);
    if (typeof document !== "undefined") {
      var t = document.createElement("textarea");
      unescapeImpl = function (x) { t.innerHTML = x; return t.value; };
      return unescapeImpl(s);
    }
    return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, function (m, g) {
      if (g[0] === "#") return String.fromCodePoint(g[1] === "x" || g[1] === "X" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10));
      return Object.prototype.hasOwnProperty.call(BASIC, g) ? BASIC[g] : m;
    });
  }
  function setUnescape(fn) { unescapeImpl = fn; }

  function norm(s) { return String(s || "").replace(WS, " ").trim(); }
  function textOf(htmlSlice) { return norm(unescapeHtml(htmlSlice.replace(TAGS, ""))); }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  }

  /* Every element with where its tags start and end. Script and style are skipped. */
  function scan(html) {
    var els = [], stack = [], m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(html))) {
      if (m[3] === undefined) continue;
      var tag = m[3].toLowerCase();
      if (m[2] === "/") {
        for (var i = stack.length - 1; i >= 0; i--) {
          if (stack[i].tag === tag) {
            var el = stack[i];
            el.e0 = m.index; el.e1 = m.index + m[0].length;
            stack.length = i;
            break;
          }
        }
        continue;
      }
      var rec = { tag: tag, s0: m.index, s1: m.index + m[0].length, attrs: m[4] || "", e0: -1, e1: -1 };
      els.push(rec);
      if (VOID[tag] || /\/\s*$/.test(rec.attrs)) { rec.e0 = rec.e1 = rec.s1; }
      else stack.push(rec);
    }
    return els.filter(function (el) { return el.e1 >= 0; });
  }

  function attr(attrs, name) {
    var re = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
    var m = re.exec(attrs);
    if (!m) return null;
    return unescapeHtml(m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4]);
  }
  function hasClass(el, cls) { return (" " + (attr(el.attrs, "class") || "") + " ").indexOf(" " + cls + " ") >= 0; }

  function region(html, els, within) {
    if (!within) return [0, html.length];
    for (var i = 0; i < els.length; i++) if (hasClass(els[i], within)) return [els[i].s1, els[i].e0];
    return null;
  }

  function find(html, edit) {
    var els = scan(html), reg = region(html, els, edit.within);
    if (!reg) return null;
    var seen = 0;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.tag !== edit.tag || el.s0 < reg[0] || el.e1 > reg[1]) continue;
      var key = edit.tag === "img" ? (attr(el.attrs, "src") || "") : textOf(html.slice(el.s1, el.e0));
      if (key !== (edit.tag === "img" ? edit.src : edit.text)) continue;
      if (seen === (edit.n || 0)) return el;
      seen++;
    }
    return null;
  }

  function setAttrs(tagText, attrs) {
    var out = tagText;
    Object.keys(attrs).forEach(function (name) {
      var val = attrs[name];
      var re = new RegExp("\\s" + name + "\\s*=\\s*(\"[^\"]*\"|'[^']*'|[^\\s>]+)", "i");
      if (re.test(out)) out = out.replace(re, val === null ? "" : " " + name + '="' + esc(val) + '"');
      else if (val !== null) out = out.replace(/\s*\/?>$/, function (end) { return " " + name + '="' + esc(val) + '"' + end; });
    });
    return out;
  }

  /* Replaces one plain string in the page's JSON-LD (an FAQ answer, say) so it matches the visible text. */
  function syncLd(html, oldText, newText) {
    if (!oldText || oldText === newText) return html;
    return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, function (all, a, body, c) {
      var data, changed = false;
      try { data = JSON.parse(body); } catch (err) { return all; }
      (function walk(o) {
        if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) { if (typeof o[i] === "string") { if (norm(o[i]) === oldText) { o[i] = newText; changed = true; } } else if (o[i] && typeof o[i] === "object") walk(o[i]); } return; }
        Object.keys(o).forEach(function (k) {
          if (typeof o[k] === "string") { if (norm(o[k]) === oldText) { o[k] = newText; changed = true; } }
          else if (o[k] && typeof o[k] === "object") walk(o[k]);
        });
      })(data);
      if (!changed) return all;
      var json = JSON.stringify(data).replace(/[\u0080-\uffff]/g, function (ch) { return "\\u" + ("0000" + ch.charCodeAt(0).toString(16)).slice(-4); });
      return a + json + c;
    });
  }

  function photoBase(src) {
    var m = /^\/assets\/photos\/(.+?)(?:-\d+)?\.(?:jpe?g|png|webp)$/i.exec(src || "");
    return m ? m[1] : null;
  }

  function applyMeta(html, edit) {
    var before = edit.before, after = edit.after, hit = false;
    if (edit.field === "title") {
      html = html.replace(/<title>([\s\S]*?)<\/title>/, function (all, v) {
        if (norm(unescapeHtml(v)) !== norm(before)) return all;
        hit = true; return "<title>" + esc(after) + "</title>";
      });
    }
    var names = edit.field === "title" ? ['property="og:title"', 'name="twitter:title"'] : ['name="description"', 'property="og:description"', 'name="twitter:description"'];
    names.forEach(function (n) {
      var re = new RegExp("(<meta " + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ' content=")([^"]*)(">)');
      html = html.replace(re, function (all, a, v, c) {
        if (norm(unescapeHtml(v)) !== norm(before)) return all;
        hit = true; return a + esc(after) + c;
      });
    });
    return { html: html, ok: hit };
  }

  /* One edit on one page. Returns { html, ok }. */
  function applyOne(html, edit) {
    if (edit.kind === "meta") return applyMeta(html, edit);
    var el = find(html, edit);
    if (!el) return { html: html, ok: false };
    if (edit.kind === "text") {
      var out = html.slice(0, el.s1) + edit.html + html.slice(el.e0);
      return { html: syncLd(out, edit.text, textOf(edit.html)), ok: true };
    }
    if (edit.kind === "remove") return { html: html.slice(0, el.s0) + html.slice(el.e1), ok: true };
    if (edit.kind === "insert") {
      if (edit.where === "before") return { html: html.slice(0, el.s0) + edit.html + html.slice(el.s0), ok: true };
      return { html: html.slice(0, el.e1) + edit.html + html.slice(el.e1), ok: true };
    }
    if (edit.kind === "attrs") return { html: html.slice(0, el.s0) + setAttrs(html.slice(el.s0, el.s1), edit.attrs || {}) + html.slice(el.s1), ok: true };
    if (edit.kind === "image") {
      var tagText = setAttrs(html.slice(el.s0, el.s1), edit.attrs || {});
      if (edit.attrs && edit.attrs.srcset && !/\ssizes\s*=/i.test(tagText)) tagText = setAttrs(tagText, { sizes: "(min-width: 52rem) 45vw, 100vw" });
      var out2 = html.slice(0, el.s0) + tagText + html.slice(el.s1);
      var oldBase = photoBase(edit.src), newBase = edit.attrs && edit.attrs.src ? photoBase(edit.attrs.src) : null;
      if (oldBase && newBase && oldBase !== newBase) {
        out2 = out2.replace(/<link rel="preload" as="image" href="([^"]*)"[^>]*>\n?/g, function (all, href) { return photoBase(href) === oldBase ? "" : all; });
      }
      return { html: out2, ok: true };
    }
    return { html: html, ok: false };
  }

  /* True when the edit is scheduled for later than now (milliseconds). */
  function waiting(edit, now) {
    if (!edit.publishAt) return false;
    var t = Date.parse(edit.publishAt);
    return t === t && t > (now === undefined ? Date.now() : now);
  }

  /* pages: { rel: html }. relOf: path -> rel. chrome: rels that carry the site header and footer.
   * now (optional, milliseconds): edits scheduled after it are skipped.
   * Returns the list of edits that could not be placed. Skipped edits are not in it. */
  function applyAll(pages, edits, relOf, chrome, now) {
    var failed = [];
    edits.forEach(function (edit) {
      if (waiting(edit, now)) return;
      var rels = edit.page === "*" ? chrome.filter(function (r) { return r in pages; }) : [relOf(edit.page)];
      var any = false;
      rels.forEach(function (rel) {
        if (!(rel in pages)) return;
        var r = applyOne(pages[rel], edit);
        if (r.ok) { pages[rel] = r.html; any = true; }
      });
      if (!any) failed.push(edit);
    });
    return failed;
  }

  function relOf(path) {
    if (path === "/" || path === "") return "index.html";
    return path.replace(/^\//, "").replace(/\/$/, "") + ".html";
  }

  return { scan: scan, find: find, textOf: textOf, norm: norm, esc: esc, attr: attr, applyOne: applyOne, applyAll: applyAll, waiting: waiting, setAttrs: setAttrs, relOf: relOf, photoBase: photoBase, setUnescape: setUnescape };
});
