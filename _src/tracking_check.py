"""Build checks for booking conversion tracking. Imported by build.py."""
import re

PLACEHOLDER = re.compile(r"^TODO(?:[\w-]*)?$", re.I)
FAKE_LABEL = re.compile(r"todo|placeholder|example|xxxxx+|changeme|fake", re.I)
PII_CALL = re.compile(
    r"(@|\b(?:email|e-mail|phone|tel|firstname|first_name|lastname|last_name)\b|user_data|enhanced_conversion|allow_enhanced)",
    re.I,
)
PHONE_LITERAL = re.compile(r"(?:\+?\d[\d\s().-]{6,}\d)")
ALLOWED_CATS = {"acupuncture", "skin", "tea", "other"}
CALL_KEYS = {"id", "service_category", "value"}


def obvious_fake_digits(digits):
    if not digits or not digits.isdigit():
        return True
    if len(set(digits)) == 1:
        return True
    known = {
        "1234567", "12345678", "123456789", "1234567890", "0123456789",
        "987654321", "9876543210", "11111111", "00000000", "999999999",
    }
    if digits in known:
        return True
    asc = all(int(digits[i + 1]) - int(digits[i]) == 1 for i in range(len(digits) - 1))
    desc = all(int(digits[i]) - int(digits[i + 1]) == 1 for i in range(len(digits) - 1))
    return asc or desc


def classify_id(kind, value):
    """Return 'skip' (placeholder or empty), 'use' (safe to emit), or 'fake'."""
    raw = (value or "").strip()
    if raw == "" or PLACEHOLDER.match(raw):
        return "skip"
    if kind == "ads_id":
        m = re.fullmatch(r"AW-(\d{9,11})", raw)
        if not m or obvious_fake_digits(m.group(1)):
            return "fake"
        return "use"
    if kind == "ads_label":
        if not re.fullmatch(r"[A-Za-z0-9_-]{8,40}", raw) or FAKE_LABEL.search(raw):
            return "fake"
        if raw.lower() in {"test", "testing", "label", "conversion", "insert", "yourlabel"}:
            return "fake"
        if obvious_fake_digits(raw) if raw.isdigit() else False:
            return "fake"
        return "use"
    if kind == "uet":
        if not re.fullmatch(r"\d{7,10}", raw) or obvious_fake_digits(raw):
            return "fake"
        return "use"
    return "fake"


def _body(src, signature):
    m = re.search(signature, src)
    if not m:
        return None
    i = src.find("{", m.end() - 1)
    if i < 0:
        return None
    depth = 0
    for j in range(i, len(src)):
        if src[j] == "{":
            depth += 1
        elif src[j] == "}":
            depth -= 1
            if depth == 0:
                return src[i + 1:j]
    return None


def _calls(src, name):
    """Argument text of each name(...) call, skipping a function definition."""
    out = []
    start = 0
    needle = name + "("
    while True:
        i = src.find(needle, start)
        if i < 0:
            break
        before = src[max(0, i - 20):i]
        if re.search(r"function\s+$", before):
            start = i + len(needle)
            continue
        j = i + len(needle)
        depth = 1
        while j < len(src) and depth:
            if src[j] == "(":
                depth += 1
            elif src[j] == ")":
                depth -= 1
            j += 1
        out.append(src[i:j])
        start = j
    return out


def _invoke_at(src, name):
    """Index of the first name( call that is not the function definition."""
    needle = name + "("
    start = 0
    while True:
        i = src.find(needle, start)
        if i < 0:
            return -1
        before = src[max(0, i - 30):i]
        if not re.search(r"function\s+$", before):
            return i
        start = i + len(needle)


def check_confirmation_sources(booking_js, teasits_js, track_js):
    """booking_complete may only be spelled out in the two confirmation functions."""
    problems = []
    if "booking_complete" in track_js:
        problems.append("_src/track.js must not contain booking_complete; confirmation code passes that name")
    done = _body(booking_js, r"function done\s*\(")
    if done is None:
        problems.append("assets/booking.js is missing function done")
    elif done.count("booking_complete") != 1:
        problems.append("assets/booking.js must send booking_complete once, inside function done")
    rest = booking_js.replace(done or "", "", 1)
    if "booking_complete" in rest:
        problems.append("assets/booking.js sends booking_complete outside function done")
    tea = _body(teasits_js, r"function trackTeaConfirmed\s*\(")
    if tea is None:
        problems.append("assets/teasits.js is missing function trackTeaConfirmed")
    elif tea.count("booking_complete") != 1:
        problems.append("assets/teasits.js must send booking_complete once, inside trackTeaConfirmed")
    tea_rest = teasits_js.replace(tea or "", "", 1)
    if "booking_complete" in tea_rest:
        problems.append("assets/teasits.js sends booking_complete outside trackTeaConfirmed")
    calls = _calls(teasits_js, "trackTeaConfirmed")
    if len(calls) != 1:
        problems.append("trackTeaConfirmed must be called once")
    if "r.free" in (tea or ""):
        problems.append("trackTeaConfirmed must not run for a free tea sit")
    confirm_at = teasits_js.find("action=confirm")
    call_at = _invoke_at(teasits_js, "trackTeaConfirmed")
    ok_at = teasits_js.find("if (r.ok)", confirm_at if confirm_at >= 0 else 0)
    free_at = teasits_js.find("r.free")
    if confirm_at < 0 or call_at < confirm_at or ok_at < 0 or not (ok_at < call_at < ok_at + 900):
        problems.append("trackTeaConfirmed must be called only after the Stripe confirm succeeds")
    if free_at >= 0 and abs(call_at - free_at) < 180:
        problems.append("trackTeaConfirmed is too close to the free-reservation path")
    for label, src in (("assets/booking.js", booking_js), ("assets/teasits.js", teasits_js)):
        for call in _calls(src, "flTrackBooking"):
            if PII_CALL.search(call) or PHONE_LITERAL.search(call):
                problems.append(f"{label} passes personal details into flTrackBooking")
            keys = set(re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*:", call))
            extra = keys - CALL_KEYS
            if extra:
                problems.append(f"{label} flTrackBooking keys {sorted(extra)} are not allowed")
    track_fn = _body(track_js, r"window\.flTrackBooking\s*=\s*function")
    if track_fn is None:
        problems.append("_src/track.js is missing flTrackBooking")
    else:
        if PII_CALL.search(track_fn) or PHONE_LITERAL.search(track_fn):
            problems.append("_src/track.js tracking call includes an email, phone, or enhanced conversions")
        if "user_data" in track_fn or "allow_enhanced_conversions" in track_fn:
            problems.append("_src/track.js turns on enhanced conversions")
        allowed_params = {"service_category", "currency", "paid_source", "value", "send_to", "transaction_id", "revenue_value"}
        keys = set(re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*:", track_fn))
        # object keys only; ignore control words that the regex might grab from ternaries
        keys = {k for k in keys if k in allowed_params or k in {"email", "phone", "name", "user_data"}}
        extra = keys - allowed_params
        if extra:
            problems.append(f"_src/track.js sends extra tracking fields {sorted(extra)}")
    return problems


def check_event_calls(src, label):
    """Fail when a gtag or UET event call literally includes an email or a phone number."""
    problems = []
    calls = _calls(src, "gtag") + _calls(src, "uetq.push")
    for call in calls:
        if '"event"' not in call and "'event'" not in call:
            continue
        if PII_CALL.search(call) or PHONE_LITERAL.search(call):
            problems.append(f"{label} passes an email or phone into a tracking call")
            break
    return problems


def check_built_pages(pages, ads_on, uet_on):
    """pages is rel -> html text for generated files."""
    problems = []
    for rel, content in pages.items():
        if not isinstance(content, str):
            continue
        if rel != "privacy.html" and "booking_complete" in content:
            problems.append(f"{rel} contains booking_complete; that event belongs in the confirmation scripts only")
        if "allow_enhanced_conversions" in content or "user_data" in content or "enhanced_conversions" in content:
            problems.append(f"{rel} turns on enhanced conversions")
        if not ads_on and "AW-" in content:
            problems.append(f"{rel} emits a Google Ads id while the config id is still a placeholder")
        if not uet_on and "bat.bing.com" in content:
            problems.append(f"{rel} emits Microsoft UET while the config id is still a placeholder")
        if ads_on and rel == "index.html":
            if "allow_ad_personalization_signals:false" not in content and "allow_ad_personalization_signals: false" not in content:
                problems.append("home page Ads config must set allow_ad_personalization_signals false")
        if rel.startswith("book/") and rel.endswith(".html") and "/index.html" not in rel and 'id="sched"' in content:
            m = re.search(r'data-category="([^"]+)"', content)
            if not m or m.group(1) not in ALLOWED_CATS:
                problems.append(f"{rel} data-category must be acupuncture, skin, tea, or other")
    if uet_on and "bat.bing.com" not in pages.get("index.html", ""):
        problems.append("home page is missing the Microsoft UET tag")
    return problems
