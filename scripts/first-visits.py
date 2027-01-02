"""Compare fresh HTTPS and Chrome visits from a second network, without retries."""
import shutil
import subprocess
import tempfile
from urllib.request import Request, urlopen

origin = "https://tools.foviq.com"
paths = ["/", "/diff", "/blog/left-join-duplicate-rows", "/csv-join-checker",
         "/etsy-payout-reconciliation", "/csv-template-validator", "/csv-picklist-mapper",
         "/csv-foreign-key-checker", "/csv-id-remapper",
         "/csv-examples", "/csv-lookup", "/blog"]
chrome = shutil.which("google-chrome") or shutil.which("chromium")
if not chrome:
    raise SystemExit("Chrome or Chromium must be on PATH")

failures = []
for path in paths:
    url = origin + path
    try:
        request = Request(url, headers={
            "User-Agent": "FOVIQ-Production-Check/1.0 (+https://github.com/tamurtariq/spreadsheet-health-checker)"
        })
        with urlopen(request, timeout=15) as response:
            if response.status != 200 or url not in response.read().decode():
                raise ValueError("Unexpected page")
            print(path, "HTTPS", response.status, response.headers.get("CF-Ray", "").split("-")[-1])
    except (OSError, ValueError) as error:
        print(path, str(error))
        failures.append(("HTTPS", path))

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        try:
            visit = subprocess.run(
                [chrome, "--headless", "--no-first-run", "--user-data-dir=" + profile,
                 "--dump-dom", url], capture_output=True, timeout=25, text=True, check=True)
            if '<link rel="canonical" href="' + url + '"' not in visit.stdout:
                raise ValueError("Missing canonical URL or browser error page")
            print(path, "Chrome OK")
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            print(path, str(error))
            failures.append(("Chrome", path))

if failures:
    raise SystemExit(f"Failed first visits: {failures}")
