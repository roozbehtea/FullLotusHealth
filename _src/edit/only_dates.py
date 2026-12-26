"""For the rebuild: exits 0 when the only changes in the working tree are today's date (the
sitemap's lastmod and the insurance form's latest birth date), so nothing needs committing."""
import re
import subprocess
import sys

files = subprocess.run(["git", "status", "--porcelain"], capture_output=True, text=True, check=True).stdout.splitlines()
if not files:
    sys.exit(0)
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
for line in files:
    path = line[3:]
    if line[:2].strip() != "M" or path not in ("sitemap.xml", "insurance.html", "insurance/index.html"):
        sys.exit(1)
    diff = subprocess.run(["git", "diff", "-U0", "--", path], capture_output=True, text=True, check=True).stdout
    minus = [DATE.sub("D", l[1:]) for l in diff.splitlines() if l.startswith("-") and not l.startswith("---")]
    plus = [DATE.sub("D", l[1:]) for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++")]
    if minus != plus:
        sys.exit(1)
sys.exit(0)
