"""Hand edits made on /edit, applied over the built pages.

/edit (the private page editor) saves every change to _src/site-edits.json and patches the
built HTML in the same commit. build.py calls apply_to_out() just before it writes files, so
a later rebuild keeps those changes. The rules here match assets/site-edits.js line for line;
_src/edit/test_parity.js checks that both give the same pages.

An edit finds its spot by tag, the element's visible text and which match it is (n, from 0).
If the copy in build.py changes so the text is gone, the edit is skipped and the build prints
a warning. To make an edit permanent in the source, change build.py and delete the edit here.

Kinds: text, remove, insert (after, or before with where "before"), image (img found by src),
attrs (attributes on any element found like text), meta. An edit with publishAt waits until
that time; the scheduled rebuild (.github/workflows/rebuild.yml) picks it up when it comes.
"""
import datetime as _dt
import html as _html
import json
import re

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
TOKEN = re.compile(r"""<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?</\1\s*>|<![^>]*>|<(/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>""", re.I)
TAGS = re.compile(r"""<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?</\1\s*>|<![^>]*>|</?[a-zA-Z][\w-]*(?:[^>"']|"[^"]*"|'[^']*')*>""", re.I)
WS = re.compile(r"[ \t\n\r\f\v\u00a0]+")


def norm(s):
    return WS.sub(" ", s or "").strip()


def text_of(fragment):
    return norm(_html.unescape(TAGS.sub("", fragment)))


def esc(s):
    return _html.escape(str(s), quote=True)


class El:
    __slots__ = ("tag", "s0", "s1", "attrs", "e0", "e1")

    def __init__(self, tag, s0, s1, attrs):
        self.tag, self.s0, self.s1, self.attrs, self.e0, self.e1 = tag, s0, s1, attrs, -1, -1


def scan(page):
    els, stack = [], []
    for m in TOKEN.finditer(page):
        if m.group(3) is None:
            continue
        tag = m.group(3).lower()
        if m.group(2) == "/":
            for i in range(len(stack) - 1, -1, -1):
                if stack[i].tag == tag:
                    stack[i].e0, stack[i].e1 = m.start(), m.end()
                    del stack[i:]
                    break
            continue
        rec = El(tag, m.start(), m.end(), m.group(4) or "")
        els.append(rec)
        if tag in VOID or re.search(r"/\s*$", rec.attrs):
            rec.e0 = rec.e1 = rec.s1
        else:
            stack.append(rec)
    return [el for el in els if el.e1 >= 0]


def attr(attrs, name):
    m = re.search(r"(?:^|\s)" + name + r"""\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))""", attrs, re.I)
    if not m:
        return None
    v = m.group(2) if m.group(2) is not None else m.group(3) if m.group(3) is not None else m.group(4)
    return _html.unescape(v)


def has_class(el, cls):
    return (" " + (attr(el.attrs, "class") or "") + " ").find(" " + cls + " ") >= 0


def _region(page, els, within):
    if not within:
        return 0, len(page)
    for el in els:
        if has_class(el, within):
            return el.s1, el.e0
    return None


def find(page, edit):
    els = scan(page)
    reg = _region(page, els, edit.get("within"))
    if reg is None:
        return None
    seen = 0
    is_img = edit["tag"] == "img"
    want = edit.get("src") if is_img else edit.get("text")
    for el in els:
        if el.tag != edit["tag"] or el.s0 < reg[0] or el.e1 > reg[1]:
            continue
        key = (attr(el.attrs, "src") or "") if is_img else text_of(page[el.s1:el.e0])
        if key != want:
            continue
        if seen == (edit.get("n") or 0):
            return el
        seen += 1
    return None


def set_attrs(tag_text, attrs):
    out = tag_text
    for name, val in attrs.items():
        rx = re.compile(r"\s" + name + r"""\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)""", re.I)
        if rx.search(out):
            out = rx.sub(lambda m: "" if val is None else f' {name}="{esc(val)}"', out, count=1)
        elif val is not None:
            out = re.sub(r"\s*/?>$", lambda m: f' {name}="{esc(val)}"' + m.group(0), out, count=1)
    return out


def sync_ld(page, old_text, new_text):
    """Keeps a JSON-LD string (an FAQ answer, say) the same as the visible text it repeats."""
    if not old_text or old_text == new_text:
        return page

    def fix(m):
        try:
            data = json.loads(m.group(2))
        except ValueError:
            return m.group(0)
        changed = [False]

        def walk(o):
            items = enumerate(o) if isinstance(o, list) else list(o.items())
            for k, v in items:
                if isinstance(v, str):
                    if norm(v) == old_text:
                        o[k] = new_text
                        changed[0] = True
                elif isinstance(v, (list, dict)):
                    walk(v)
        walk(data)
        if not changed[0]:
            return m.group(0)
        return m.group(1) + json.dumps(data, separators=(",", ":")) + m.group(3)
    return re.sub(r'(<script type="application/ld\+json">)([\s\S]*?)(</script>)', fix, page)


def photo_base(src):
    m = re.match(r"^/assets/photos/(.+?)(?:-\d+)?\.(?:jpe?g|png|webp)$", src or "", re.I)
    return m.group(1) if m else None


def _apply_meta(page, edit):
    before, after, hit = edit["before"], edit["after"], [False]
    if edit["field"] == "title":
        def t(m):
            if norm(_html.unescape(m.group(1))) != norm(before):
                return m.group(0)
            hit[0] = True
            return "<title>" + esc(after) + "</title>"
        page = re.sub(r"<title>([\s\S]*?)</title>", t, page, count=1)
        names = ['property="og:title"', 'name="twitter:title"']
    else:
        names = ['name="description"', 'property="og:description"', 'name="twitter:description"']
    for n in names:
        def r(m):
            if norm(_html.unescape(m.group(2))) != norm(before):
                return m.group(0)
            hit[0] = True
            return m.group(1) + esc(after) + m.group(3)
        page = re.sub("(<meta " + re.escape(n) + ' content=")([^"]*)(">)', r, page, count=1)
    return page, hit[0]


def apply_one(page, edit):
    """One edit on one page. Returns (html, placed)."""
    kind = edit.get("kind")
    if kind == "meta":
        return _apply_meta(page, edit)
    el = find(page, edit)
    if el is None:
        return page, False
    if kind == "text":
        out = page[:el.s1] + edit["html"] + page[el.e0:]
        return sync_ld(out, edit.get("text"), text_of(edit["html"])), True
    if kind == "remove":
        return page[:el.s0] + page[el.e1:], True
    if kind == "insert":
        if edit.get("where") == "before":
            return page[:el.s0] + edit["html"] + page[el.s0:], True
        return page[:el.e1] + edit["html"] + page[el.e1:], True
    if kind == "attrs":
        return page[:el.s0] + set_attrs(page[el.s0:el.s1], edit.get("attrs") or {}) + page[el.s1:], True
    if kind == "image":
        attrs = edit.get("attrs") or {}
        tag_text = set_attrs(page[el.s0:el.s1], attrs)
        if attrs.get("srcset") and not re.search(r"\ssizes\s*=", tag_text, re.I):
            tag_text = set_attrs(tag_text, {"sizes": "(min-width: 52rem) 45vw, 100vw"})
        out = page[:el.s0] + tag_text + page[el.s1:]
        old_base, new_base = photo_base(edit.get("src")), photo_base(attrs.get("src")) if attrs.get("src") else None
        if old_base and new_base and old_base != new_base:
            out = re.sub(r'<link rel="preload" as="image" href="([^"]*)"[^>]*>\n?',
                         lambda m: "" if photo_base(m.group(1)) == old_base else m.group(0), out)
        return out, True
    return page, False


def rel_of(path):
    if path in ("/", ""):
        return "index.html"
    return path.strip("/") + ".html"


def chrome_rels(pages):
    """Built pages that carry the site header and footer, in build order."""
    return [rel for rel, content in pages.items()
            if rel.endswith(".html") and 'class="site-header' in content and 'http-equiv="refresh"' not in content]


def _ms(iso):
    try:
        t = _dt.datetime.fromisoformat(str(iso).strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    if t.tzinfo is None:
        return None
    return t.timestamp() * 1000


def waiting(edit, now=None):
    """True when the edit is scheduled for later than now (milliseconds since 1970, UTC)."""
    if not edit.get("publishAt"):
        return False
    t = _ms(edit["publishAt"])
    if now is None:
        now = _dt.datetime.now(_dt.timezone.utc).timestamp() * 1000
    return t is not None and t > now


def apply_all(pages, edits, now=None):
    """pages: {rel: html}, changed in place. Returns the edits that could not be placed.
    Edits scheduled for later than now are skipped and not counted as failed."""
    chrome = chrome_rels(pages)
    failed = []
    for edit in edits:
        if waiting(edit, now):
            continue
        rels = chrome if edit.get("page") == "*" else [rel_of(edit.get("page", "/"))]
        placed = False
        for rel in rels:
            if rel not in pages:
                continue
            new, ok = apply_one(pages[rel], edit)
            if ok:
                pages[rel] = new
                placed = True
        if not placed:
            failed.append(edit)
    return failed


def load(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []
    return data.get("edits", []) if isinstance(data, dict) else data


def apply_to_out(out, path):
    edits = load(path)
    if not edits:
        return
    later = sum(1 for ed in edits if waiting(ed))
    failed = apply_all(out, edits)
    print(f"Hand edits from /edit: {len(edits) - len(failed) - later} applied" + (f", {later} scheduled for later" if later else "")
          + (f", {len(failed)} no longer match:" if failed else "."))
    for ed in failed:
        what = ed.get("text") or ed.get("src") or ed.get("before") or ""
        print(f"  - {ed.get('kind')} on {ed.get('page')} <{ed.get('tag', '')}> {what[:70]!r}")


def page_index(out):
    """The pages /edit offers, with their titles, and the pages that share the header and footer."""
    pages = []
    for rel, content in out.items():
        if not rel.endswith(".html") or rel.endswith("/index.html") and rel != "index.html":
            continue
        if 'http-equiv="refresh"' in content or 'class="site-header' not in content:
            continue
        path = "/" if rel == "index.html" else "/" + rel[:-5]
        m = re.search(r"<title>([\s\S]*?)</title>", content)
        pages.append({"path": path, "rel": rel, "title": _html.unescape(m.group(1)) if m else path})
    return {"pages": pages, "chrome": chrome_rels(out)}
