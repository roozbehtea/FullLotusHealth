"""For the scheduled rebuild: exits 0 when an edit or post scheduled from the editor came due
in the last day, so the rebuild runs; exits 1 when nothing is due, so it does nothing."""
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "_src"))
import site_edits  # noqa: E402

now = dt.datetime.now(dt.timezone.utc).timestamp() * 1000
DAY = 24 * 3600 * 1000
times = []
try:
    data = json.loads((ROOT / "_src" / "site-edits.json").read_text(encoding="utf-8"))
    times += [e.get("publishAt") for e in (data.get("edits", []) if isinstance(data, dict) else data)]
except FileNotFoundError:
    pass
for f in (ROOT / "_src" / "posts").glob("*.md"):
    m = re.search(r"^publish_at:\s*(\S+)", f.read_text(encoding="utf-8"), re.M)
    if m:
        times.append(m.group(1))
due = [t for t in times if t and (site_edits._ms(t) or 0) <= now and now - (site_edits._ms(t) or 0) < DAY]
sys.exit(0 if due else 1)
