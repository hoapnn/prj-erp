# Where the legacy suites find the build and write screenshots.
#   ERP_URL  the demo to test (default: this repo's dist-single/index.html, run `npm run build:single` first)
#   ERP_OUT  folder for screenshots (default: tests/legacy/out/)
import os
_here = os.path.dirname(os.path.abspath(__file__))
_repo = os.path.abspath(os.path.join(_here, '..', '..'))
ERP_URL = os.environ.get('ERP_URL', 'file://' + os.path.join(_repo, 'dist-single', 'index.html'))
OUT = os.path.join(os.environ.get('ERP_OUT', os.path.join(_here, 'out')), '')
os.makedirs(OUT, exist_ok=True)
# Browser: Playwright's own Chromium, or the one in PW_CHROMIUM (a dev container's preinstalled browser)
LAUNCH = {'executable_path': os.environ['PW_CHROMIUM']} if os.environ.get('PW_CHROMIUM') else {}
