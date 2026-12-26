# Full Lotus Health website

Static HTML/CSS site for https://www.fulllotushealth.com, hosted on GitHub Pages.

- The insurance benefits form, newsletter signup, booking, tea sits, and chat are described on `/privacy`.
- Booking buttons go to the Google Calendar booking page. The New patients page links to the Google Form intake.
- Page addresses match the old Wix site (`/treatments`, `/acupuncture`, `/consult-heal`, `/tea-ceremonies`, `/book-online`, `/blog`, `/service-page/<slug>`).

## Edit and publish

1. Put the two Google links in `_src/config.json` (`booking_url`, `intake_url`).
2. If you added or replaced a photo, run `python3 _src/make_images.py` first (makes the small WebP copies phones download).
3. `python3 _src/build.py --launch` (refuses to build while either link is empty).
4. Commit and push to `main`. GitHub Pages publishes within a minute.

Copy lives in `_src/build.py`; styling in `assets/style.css` (colours, type and spacing follow the Full Lotus Health design system).

A chat bubble on every page answers from the same prices and clinic facts as the build (`assets/chat-facts.json`). It needs no API key. Typed questions it does not recognize can optionally go through `_src/chat` (see that folder's README). The clinic map is on the homepage Visit section, the new-patients page, and the footer of other pages. Parking and hours live next to the address constants at the top of `_src/build.py`.
Logos in `assets/`: `logo-horizontal.svg` (header), `logo-badge.svg` (home hero), `logo-ring.svg` (spare), `logo-seal.svg` / `logo-seal.png` (footer, social image, structured data), `favicon-64.png`, `apple-touch-icon.png`. `favicon.ico` at the site root answers the browser's request for `/favicon.ico`.
The SVGs are auto-traced from the design-system files. Have a designer redraw them before any trademark filing.

## Page editor (edit.fulllotushealth.com, private)

The owner's editor for changing words and photos on the live pages by hand. It loads each page from GitHub, so he edits the real page, and Publish commits straight to `main` here (live about a minute later). `/edit` on this site forwards to it.

- The editor page is `_src/edit/edit.html`. It is served from the separate repo `roozbehtea/fulllotushealth-edit` (GitHub Pages, custom domain edit.fulllotushealth.com), so the sign-in key never sits on the public site's origin. After changing `edit.html`, copy it to that repo as `index.html`.
- Sign-in is a GitHub fine-grained key for this repository only (Contents: read and write), pasted once and kept in that browser. Without it the editor shows only the sign-in box and can't save. The editor site is `noindex` and disallowed in its own `robots.txt`; `/edit` here is disallowed too.
- It reads the list of pages from `assets/edit-pages.json` (written by the build) and the edit rules from `assets/site-edits.js` on the live site.
- Each publish appends the changes to `_src/site-edits.json`, patches the built HTML, and adds any new photos to `assets/photos/` as `hand-*.jpg` plus WebP sizes.
- `build.py` reapplies `_src/site-edits.json` over the pages just before writing them (`_src/site_edits.py`), so later rebuilds keep his edits. **Always rebuild from an up-to-date `main`**: a branch built from an older `main` and pushed over it would drop edits he published in between. If the source text an edit points at changes, the build prints a warning and skips that edit.
- To make a hand edit part of the source, change `build.py` (or the post's `.md`), then remove that entry from `_src/site-edits.json`.
- The edit rules are `assets/site-edits.js` (used when publishing) and `_src/site_edits.py` (used by the build). Keep them in step and run `node _src/edit/test_parity.js` after a build.
- What it can do: change words, bold, italic and links (including where a link goes); add paragraphs, headings, lists, buttons, photos and videos (YouTube, Vimeo or a small file in `assets/video/`); move, copy and remove sections (Option-click picks a whole section); give a section a background colour, photo or GIF (`flh-bg` classes in `style.css`); crop and turn photos; find and replace across the site; a page check for Google; write, schedule and draft blog posts (`_src/posts/*.md`); schedule any publish; and undo past publishes from History.
- Edit kinds in `_src/site-edits.json`: `text`, `remove`, `insert` (after, or before with `"where": "before"`), `image`, `attrs` (attributes on any element, found like text), `meta`. An edit with `publishAt` waits until that time, and a post with `publish_at` stays hidden until then.
- `.github/workflows/rebuild.yml` rebuilds the site when the editor changes `_src/site-edits.json` or a post, so undoing a publish and new posts reach the pages. Every half hour it also checks for scheduled edits or posts that came due (`_src/edit/due.py`) and rebuilds then. It commits only when a page really changed, not when only today's date moved (`_src/edit/only_dates.py`).

## Clinic tools (unlisted)

`/clinic-tools/` holds Formula Maker and Point Finder, private working tools for the clinic. They are not linked from any page, not in the sitemap, and every page carries `noindex, nofollow`. Anyone with the address can still open them, and the source is public in this repo. Saved formulas and plans stay in the visitor's browser only.

Sources are in `_src/clinic-tools/`. Rebuild with `python3 _src/clinic-tools/build.py` (separate from the main site build).

`_src/clinic-tools/cli/rx.js` runs the same data and checks from the command line (`node _src/clinic-tools/cli/rx.js` for help). Claude uses it to work a case from notes and produce rows for the clinic EHR Sheet. It holds no patient data.
