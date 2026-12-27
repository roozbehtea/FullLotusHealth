"""The room look (Dec 2026, Roozbeh's design): applied to the built pages after build.py renders them.

It links assets/look-room.css after style.css, swaps the fonts, sets the homepage top photo and the
Meet Roozbeh photo, trims the Natural beauty menu to Facial rejuvenation and Hair growth, parks the
cosmetic acupuncture page (its address now forwards to /treatments) and adds the /hair-growth page.
"""
import re, pathlib

HERE = pathlib.Path(__file__).resolve().parent
FONTS = "family=Figtree:wght@400;500;600&family=Shippori+Mincho:wght@500;600"
SITE = "https://www.fulllotushealth.com"

HERO = ('<figure class="hh-photo"><img src="/assets/photos/look/hero-08.webp" width="1400" height="2100" '
        'alt="Tea set for two on a wooden board in the tea room, with cushions and a woven lantern" '
        'style="object-position:50% 62%" fetchpriority="high"></figure>')

NB_MENU = '<li><a href="/treatments">Facial rejuvenation</a></li><li><a href="/hair-growth">Hair growth</a></li>'


def _page(h, name):
    h = h.replace('<link rel="stylesheet" href="/assets/style.css">',
                  '<link rel="stylesheet" href="/assets/style.css">\n<link rel="stylesheet" href="/assets/look-room.css">', 1)
    h = re.sub(r'href="https://fonts.googleapis.com/css2\?[^"]*"',
               f'href="https://fonts.googleapis.com/css2?{FONTS}&display=swap"', h)
    h = h.replace('<body class="', f'<body class="pg-{name} ', 1)
    h = re.sub(r'class="hero-band (tone-[a-z])"', r'class="hero-band \1 has-room"', h)
    # Cosmetic acupuncture page parked: no menu or list links to it, inline mentions keep their words
    h = re.sub(r'<li>\s*<a href="/cosmetic-acupuncture-burbank"[^>]*>[^<]*</a>\s*</li>', '', h)
    h = re.sub(r'<a class="btn ghost" href="/cosmetic-acupuncture-burbank">[^<]*</a>', '', h)
    h = re.sub(r'<a href="/cosmetic-acupuncture-burbank">([^<]*)</a>', r'\1', h)
    # Natural beauty menu: Facial rejuvenation and Hair growth
    h = re.sub(r'(<summary[^>]*>Natural beauty</summary><ul>).*?(</ul>)', r'\1' + NB_MENU + r'\2', h, count=1, flags=re.S)
    return h


def apply(OUT, instant_redirect):
    for rel in list(OUT):
        if not rel.endswith(".html"):
            continue
        h = OUT[rel]
        if '<link rel="stylesheet" href="/assets/style.css">' not in h:
            continue
        name = rel[:-5].replace("/", "-")
        if name.endswith("-index"):
            name = name[:-6]
        OUT[rel] = _page(h, name)

    home = OUT["index.html"]
    home = re.sub(r'<figure class="hh-photo">.*?</figure>', HERO, home, count=1, flags=re.S)
    home = home.replace('/assets/photos/roozbeh-portrait.jpg', '/assets/photos/look/meet-tea.jpg')
    home = re.sub(r'srcset="/assets/photos/roozbeh-portrait-640\.webp[^"]*"',
                  'srcset="/assets/photos/look/meet-tea-640.webp 640w, /assets/photos/look/meet-tea-1100.webp 1100w"', home)
    home = home.replace('width="702" height="1053" loading="lazy"></figure></div>',
                        'width="1409" height="1761" loading="lazy"></figure></div>', 1)
    # Mantra bands as their own strips (the page editor can move and resize them): Medicine Buddha under the
    # Trusted banner, Tara over Meet Roozbeh on its section colour
    band = '<div class="mantra-band {}" aria-hidden="true"{}><span class="sr-only">Mantra band</span></div>'
    home = home.replace('<section class="sand" aria-labelledby="ways-h">', band.format("band-mb band-l", "") + '<section class="sand" aria-labelledby="ways-h">', 1)
    home = home.replace('<section class="deep-l" aria-labelledby="meet-h">', band.format("band-tara band-m", ' style="background-color:var(--earth)"') + '<section class="deep-l" aria-labelledby="meet-h">', 1)
    OUT["index.html"] = home

    # Hair growth page, built on the microneedling page's frame
    src = OUT["microneedling-burbank.html"]
    a, b = src.find('<main'), src.find('</main>') + len('</main>')
    hp = src[:a] + (HERE / "look" / "hair-growth-main.html").read_text() + src[b:]
    hp = re.sub(r'<title>.*?</title>', '<title>Scalp Microneedling for Thinning Hair in Burbank | Full Lotus Health</title>', hp, count=1, flags=re.S)
    hp = re.sub(r'<script type="application/ld\+json">.*?</script>', '', hp, flags=re.S)
    hp = hp.replace('pg-microneedling-burbank', 'pg-hair-growth')
    hp = hp.replace(' aria-current="page"', '')
    hp = re.sub(r'<meta name="description"[^>]*>', '<meta name="description" content="Scalp microneedling for thinning hair in Burbank from a licensed acupuncturist, with Full Lotus Skin serums and red light therapy. $500 a session.">', hp, count=1)
    hp = hp.replace(f'{SITE}/microneedling-burbank', f'{SITE}/hair-growth')
    OUT["hair-growth.html"] = hp

    # Cosmetic acupuncture parked: its address forwards to the Natural beauty page
    OUT["cosmetic-acupuncture-burbank.html"] = instant_redirect("/treatments", "Natural beauty | Full Lotus Health", "Natural beauty treatments")

    sm = OUT.get("sitemap.xml", "")
    sm = re.sub(r'\s*<url>\s*<loc>[^<]*/cosmetic-acupuncture-burbank</loc>.*?</url>', '', sm, flags=re.S)
    if "/hair-growth<" not in sm:
        sm = sm.replace("</urlset>", f"  <url><loc>{SITE}/hair-growth</loc></url>\n</urlset>")
    OUT["sitemap.xml"] = sm
