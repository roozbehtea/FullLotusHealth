"""The home page as a tea room (Dec 2026, Roozbeh's design): art hung with space around it, the reviews as
notes on the tea table. Applied after look_room.py and before the page editor's hand edits.

It rebuilds the top of the home page down to "Meet Roozbeh" and the closing band. The newsletter form and
the clinic visit section with its map are kept exactly as build.py made them.
"""
import re

ADD_HEAD = ('<link href="https://fonts.googleapis.com/css2?family=Alegreya:ital,wght@0,400;0,700;1,400&'
            'family=La+Belle+Aurore&display=swap" rel="stylesheet">\n'
            '<link rel="stylesheet" href="/assets/home-room.css">\n')
P = "/assets/photos/look/"
CUT = 230   # longest note, in characters, before it stops after a whole sentence


def _section(main, marker):
    m = re.search(r'<section [^>]*%s[^>]*>.*?</section>' % re.escape(marker), main, re.S)
    if not m:
        raise SystemExit(f"home_room: the home page section {marker} is missing")
    return m[0]


def _note(card):
    quote = re.sub(r"<[^>]+>", "", re.search(r"<blockquote[^>]*>(.*?)</blockquote>", card, re.S)[1]).strip()
    cap = re.search(r"<figcaption[^>]*>(.*?)</figcaption>", card, re.S)[1]
    name = re.sub(r'<span class="rv-mark[^>]*>.*?</span>', "", cap, flags=re.S)
    name = re.sub(r"<[^>]+>", "", name).strip()
    short = ""
    for s in re.split(r"(?<=[.!?])\s+", quote):
        if short and len(short) + len(s) > CUT:
            break
        short = f"{short} {s}".strip()
    if short != quote:
        short += " &hellip;"
    return f"<li><blockquote><p>{short}</p><cite>{name}</cite></blockquote></li>"


def apply(OUT):
    h = OUT["index.html"]
    a = h.index(">", h.index("<main")) + 1
    b = h.index("</main>")
    main = h[a:b]

    signup = _section(main, 'class="signup-band"')
    visit = _section(main, 'class="visit"')
    meet = _section(main, 'aria-labelledby="meet-h"')
    proof = _section(main, 'class="proof-bar"')
    rating = re.search(r'<p class="pb-rating">.*?</p>', proof, re.S)[0]
    cards = re.findall(r'<figure class="rv-card.*?</figure>', main, re.S)
    if not cards:
        raise SystemExit("home_room: no reviews found on the home page")
    place = re.search(r'href="(https://www\.google\.com/maps/place/[^"]+)"', proof)[1]
    notes = "".join(_note(c) for c in cards)
    bio = "".join(re.findall(r"<p(?: class=\"creds\")?>.*?</p>", meet, re.S))
    bio = bio.replace('<p class="eyebrow">Your practitioner</p>', "")

    new = f"""
<div class="hr">
<div class="hr-w hr-hero">
  <div>
    <h1 id="home-h1">The calmest hour of your week</h1>
    <p>For pain, stress, sleep, and digestion, with one licensed acupuncturist. Skin care and herbal medicine too, and many visits end with tea.</p>
    <p class="hr-where">The clinic is in northwest Burbank on Glenoaks, convenient to Toluca Lake, the Media District, and the Riverside Dr corridor, plus Glendale, North Hollywood, and Studio City.</p>
    <p class="hr-act"><a class="btn" href="/book-online">Book a visit</a><a href="sms:+18182539307">Text (818) 253-9307</a></p>
    {rating}
    <p class="hr-since">Trusted by hundreds of patients since 2016</p>
  </div>
  <figure><img src="{P}shoot-07.jpg" srcset="{P}shoot-07-640.webp 640w, {P}shoot-07-1200.webp 1200w" sizes="(min-width: 54rem) 55vw, 100vw" width="1600" height="1067" alt="The tea room: tatami, cushions, a low tea table, lanterns and hanging thangkas" fetchpriority="high"><figcaption>The tea room on Glenoaks, in Burbank.</figcaption></figure>
</div>
<div class="mantra-band band-mb band-l" aria-hidden="true"><span class="sr-only">Mantra band</span></div>

<div class="hr-w hr-piece">
  <figure class="hr-hung"><img src="{P}way-acu-scroll.webp" alt="Painted chart of the Medicine Buddha surrounded by healing plants" loading="lazy"><figcaption>The Medicine Buddha among healing plants and substances.</figcaption></figure>
  <div><h2>Acupuncture and Herbal Medicine</h2><p>For pain, stress, sleep and digestion, with herbal formulas when they help. Herbal consultations also run online.</p><p><a class="hr-go" href="/acupuncture">About acupuncture and herbs</a></p></div>
</div>

<div class="hr-tea"><div class="hr-w hr-piece hr-flip">
  <figure><img src="{P}altar-900.webp" width="900" height="1350" alt="A thangka on a dark green wall above a carved altar table, between two lanterns" loading="lazy"><figcaption>The altar in the healing room.</figcaption></figure>
  <div><h2>Tea: Medicine for the Mind</h2><p>In Chinese medicine, tea is the premier herb for calming and energizing the mind.</p><p>Join a weekly tea sit, or book a private ceremony for your group.</p><p class="hr-act"><a class="btn" href="/tea-sits">Save a seat at a tea sit</a><a href="/tea-sits#private">Private ceremonies</a></p></div>
</div></div>

<div class="hr-w hr-piece">
  <figure class="hr-hung"><img src="{P}way-hair-lady.webp" alt="Chinese painting of a woman with flowers in her dressed hair" loading="lazy"><figcaption>Lady, circle of Chen Hongshou. Cleveland Museum of Art.</figcaption></figure>
  <div><h2>Facial and Hair Rejuvenation</h2><p>Microneedling, nanoneedling and cosmetic acupuncture, with custom serums and red light therapy. Scalp microneedling for thinning hair.</p><p><a class="hr-go" href="/treatments">About facial and hair treatments</a></p></div>
</div>

<div class="hr-notes" role="region" aria-labelledby="reviews-h">
  <div class="hr-w"><h2 id="reviews-h">What patients say</h2></div>
  <div class="hr-board"><div class="hr-w"><ul class="hr-track" tabindex="0">{notes}</ul></div></div>
  <div class="hr-w hr-nav"><button type="button" class="hr-prev" aria-label="Previous note">&#8592;</button><button type="button" class="hr-next" aria-label="Next note">&#8594;</button><a href="{place}" rel="noopener">From our Google reviews: read them all</a></div>
</div>
<script src="/assets/home-notes.js" defer></script>

<div class="hr-meet"><div class="hr-w hr-piece hr-flip">
  <figure><img src="{P}meet-tea.jpg" srcset="{P}meet-tea-640.webp 640w, {P}meet-tea-1100.webp 1100w" sizes="(min-width: 54rem) 55vw, 100vw" width="1409" height="1761" alt="Roozbeh Ghobadpour, L.Ac., in the clinic" loading="lazy"></figure>
  <div><h2 id="meet-h">Meet Roozbeh</h2>{bio}</div>
</div></div>
</div>

{signup}

<div class="hr"><div class="hr-w hr-piece hr-door">
  <figure><img src="{P}shoot-15.jpg" srcset="{P}shoot-15-640.webp 640w, {P}shoot-15-1200.webp 1200w" sizes="(min-width: 54rem) 35vw, 100vw" width="1600" height="2399" alt="A white bungalow with a red front door and black iron stair rail" loading="lazy"></figure>
  <div><h2>Look for the red door</h2><p>Book online, or text us a question. New patients, please fill out the intake form before your first visit.</p><p class="hr-act"><a class="btn" href="/book-online">Book a visit</a><a href="sms:+18182539307">Text (818) 253-9307</a></p></div>
</div></div>

{visit}
"""
    h = h[:a] + new + h[b:]
    h = h.replace('<link rel="stylesheet" href="/assets/look-room.css">',
                  '<link rel="stylesheet" href="/assets/look-room.css">\n' + ADD_HEAD.rstrip("\n"), 1)
    OUT["index.html"] = h


# ------------------------------------------------------------------ the two hub pages in the same room
# Their words are lifted from what build.py made, so prices and copy stay in one place.
STARS = re.compile(r'<section class="rating-strip".*?</section>', re.S)


def _find(pattern, text, what):
    m = re.search(pattern, text, re.S)
    if not m:
        raise SystemExit(f"home_room: {what} is missing")
    return m


def _inner(section):
    """What is inside a section's .wrap, without the small labels above headings."""
    body = re.sub(r"^<section[^>]*>\s*<div class=\"wrap[^\"]*\">|</div>\s*(<script[^>]*></script>)?</section>$", "", section.strip())
    return re.sub(r'<p class="eyebrow[^"]*">.*?</p>', "", body, flags=re.S)


def _sections(main):
    return re.findall(r"<section\b.*?</section>", main, re.S)


def _pick(sections, needle):
    for s in sections:
        if needle in s:
            return s
    raise SystemExit(f"home_room: no section containing {needle!r}")


def _hero(main, photo, alt, size):
    band = main[: main.index("<section")]
    h1 = _find(r"<h1[^>]*>.*?</h1>", band, "the page heading")[0]
    paras = re.findall(r'<p class="(?:lede|where)">.*?</p>', band, re.S)
    text = "".join(p.replace('class="lede"', "").replace('class="where"', 'class="hr-where"') for p in paras)
    links = _find(r'<(?:p|div) class="(?:g-)?actions">(.*?)</(?:p|div)>', band, "the hero buttons")[1]
    links = links.replace('class="btn ghost"', "")
    stars = re.search(r'<p class="pb-rating">.*?</p>', main, re.S)
    return (f'<div class="hr-w hr-hero"><div>{h1}{text}<p class="hr-act">{links}</p>{stars[0] if stars else ""}</div>'
            f'<figure><img src="{P}{photo}" {size} alt="{alt}" fetchpriority="high"></figure></div>\n'
            '<div class="mantra-band band-mb band-l" aria-hidden="true"><span class="sr-only">Mantra band</span></div>\n')


def _notes(section):
    heading = _find(r"<h2[^>]*>.*?</h2>", section, "the reviews heading")[0].replace("<h2", '<h2 id="reviews-h"', 1)
    heading = re.sub(r'(<h2 id="reviews-h")\s+id="[^"]*"', r"\1", heading)
    notes = ""
    for q in re.findall(r"<blockquote[^>]*>(.*?)</blockquote>", section, re.S):
        name = _find(r"<cite>(.*?)</cite>", q, "a reviewer's name")[1]
        words = re.sub(r"<cite>.*?</cite>", "", q, flags=re.S)
        notes += _note(f"<blockquote>{words}</blockquote><figcaption>{name}</figcaption>")
    return ('<div class="hr-notes" role="region" aria-labelledby="reviews-h">'
            f'<div class="hr-w">{heading}</div>'
            f'<div class="hr-board"><div class="hr-w"><ul class="hr-track" tabindex="0">{notes}</ul></div></div>'
            '<div class="hr-w hr-nav"><button type="button" class="hr-prev" aria-label="Previous note">&#8592;</button>'
            '<button type="button" class="hr-next" aria-label="Next note">&#8594;</button></div></div>\n'
            '<script src="/assets/home-notes.js" defer></script>\n')


def _closing(section):
    body = _inner(section).replace('class="btn ghost"', "").replace(' style="display:flex;gap:.9rem;flex-wrap:wrap;margin-top:1.4rem"', ' class="hr-act"')
    return f'<div class="hr-close"><div class="hr-w">{body}</div></div>\n'


def _hung(src, alt, caption=""):
    cap = f"<figcaption>{caption}</figcaption>" if caption else ""
    return f'<figure class="hr-hung"><img src="{P}{src}" alt="{alt}" loading="lazy">{cap}</figure>'


def _swap(h, new):
    a = h.index(">", h.index("<main")) + 1
    b = h.index("</main>")
    h = h[:a] + "\n" + new + h[b:]
    return h.replace('<link rel="stylesheet" href="/assets/look-room.css">',
                     '<link rel="stylesheet" href="/assets/look-room.css">\n' + ADD_HEAD.rstrip("\n"), 1)


def _main(h):
    return h[h.index(">", h.index("<main")) + 1 : h.index("</main>")]


def treatments(OUT):
    h = OUT["treatments.html"]
    main = _main(h)
    s = _sections(STARS.sub("", main))
    rates, reviews = _pick(s, 'class="rates"'), _pick(s, 'class="quotes"')
    heart, ask, close = _pick(s, "Whatever resides"), _pick(s, "Questions before you book"), _pick(s, 'class="cta')
    heart_body = _inner(heart).replace('class="wrap split"', "")
    new = ('<div class="hr">\n'
           + _hero(main, "shoot-45-1200.webp", "The treatment room: a treatment bed under a red light panel", 'width="1200" height="800"')
           + '<div class="hr-w hr-piece hr-flip hr-top">'
           + _hung("way-hair-lady.webp", "Chinese painting of a woman with flowers in her dressed hair", "Lady, circle of Chen Hongshou. Cleveland Museum of Art.")
           + f'<div class="hr-menu">{_inner(rates)}</div></div>\n'
           + _notes(reviews)
           + f'<div class="hr-tea"><div class="hr-w hr-two">{heart_body}</div></div>\n'
           + f'<div class="hr-w hr-ask">{_inner(ask)}</div>\n'
           + _closing(close) + "</div>\n")
    OUT["treatments.html"] = _swap(h, new)


def acupuncture(OUT):
    h = OUT["acupuncture.html"]
    main = _main(h)
    s = _sections(main)
    treat, visits = _pick(s, 'id="what-we-treat"'), _pick(s, 'id="visits"')
    first, herbs = _pick(s, 'aria-labelledby="first-h"'), _pick(s, 'id="herbal-medicine"')
    reviews, signup, close = _pick(s, 'class="quotes"'), _pick(s, 'class="signup-band"'), _pick(s, 'class="cta')
    herbs_body = _inner(herbs).replace('class="wrap split"', "")
    visits_body = _inner(visits).replace('class="paths four visits"', 'class="hr-two hr-ways"')
    new = ('<div class="hr">\n'
           + _hero(main, "shoot-43-1200.webp", "The healing room: a treatment bed by the window, with a floor lamp", 'width="1200" height="800"')
           + '<div class="hr-w hr-piece hr-top" id="what-we-treat">'
           + f'<div>{_inner(treat)}</div>'
           + _hung("way-acu-scroll.webp", "Painted chart of the Medicine Buddha surrounded by healing plants", "The Medicine Buddha among healing plants and substances.")
           + "</div>\n"
           + f'<div class="hr-meet" id="visits"><div class="hr-w hr-band">{visits_body}</div></div>\n'
           + '<div class="hr-w hr-piece hr-flip hr-top">'
           + f'<figure><img src="{P}shoot-03-1200.webp" width="1200" height="1799" alt="A wooden tea cabinet holding bowls and a clay pot" loading="lazy"></figure>'
           + f"<div>{_inner(first)}</div></div>\n"
           + f'<div class="hr-tea" id="herbal-medicine"><div class="hr-w hr-two">{herbs_body}</div></div>\n'
           + _notes(reviews) + "</div>\n" + signup + '\n<div class="hr">' + _closing(close) + "</div>\n")
    OUT["acupuncture.html"] = _swap(h, new)


def apply_all(OUT):
    apply(OUT)
    treatments(OUT)
    acupuncture(OUT)
