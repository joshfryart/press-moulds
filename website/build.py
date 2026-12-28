"""Website version of Mould Maker: the app's own page, built from mould-app/mould-src, plus web.js.
Usage: python3 website/build.py OUTDIR
Each swap below must be found in the page, or the build stops: then the app's source changed and the swap needs a look."""
import hashlib, pathlib, re, shutil, subprocess, sys, tempfile, urllib.request
here = pathlib.Path(__file__).resolve().parent; src = here.parent / 'mould-app' / 'mould-src'; out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as t:
    page = pathlib.Path(t) / 'index.html'
    subprocess.run([sys.executable, str(src / 'build.py'), str(src / 'fonts'), str(page)], check=True)
    html = page.read_text()

def swap(old, new):
    global html
    if old not in html: sys.exit('Swap not found in the page: ' + old)
    html = html.replace(old, new)

# files go through the browser (web.js), not the Android bridge
swap("if (!A) { if (share === 'backup') return '';", "if (!A && window.MouldWeb) return window.MouldWeb.send(files, share); if (!A) { if (share === 'backup') return '';")
swap("window.MouldApp ? lastAuto() : 'Automatic backups run in the app.'", 'window.MouldWeb.lastBackup()')
# every new visitor gets the starter moulds, so a backup from elsewhere would show them twice: untouched twins make way
swap("      let added = 0;\n", "      let added = 0; window.MouldWeb.twins(DB, inc);\n")
# words that are only true in the app
swap("Moulds, drawings, cover photos, stock and sales live in this app. The other photos of a piece are not in the backup; each is copied to Downloads › Mould Maker › Photos. Each day a copy is also kept in Downloads, which stays if the app is removed. To get it back, use Restore and pick the newest file in Downloads › Mould Maker › Backups.",
     "Moulds, drawings, photos, stock and sales are kept only in this browser, on this device. A backup holds the cover photo of each piece, not the others. Clearing browsing data removes them, and some browsers clear a site you have not opened for a while. Save a backup file often. Restore also takes a backup from the Android app.")
swap("A copy goes to Downloads each day", "Save a copy, or bring one in")
swap("'Back up to phone'", "'Save a backup file'")
swap("Your phone will ring when it's done.", "Keep this page open: it can only beep while it is on screen.")
swap("The photo stays on this phone", "The photo stays on this device")
swap("Token saved on this phone", "Token saved in this browser")
swap("The token stays on this phone and is never in backups.", "The token stays in this browser and is never in backups.")
swap("Token removed from this phone", "Token removed from this browser")
swap("Auto follows the phone: dark at night, light in the day.", "Auto follows your device: dark at night, light in the day.")
swap("Auto, follows the phone", "Auto, follows your device")
swap("too fine for the phone", "too fine for this device")
swap("Phone storage for the app is full", "Browser storage for this site is full")
swap("this phone cannot keep photos", "this browser cannot keep photos")
swap("could not be saved on the phone", "could not be saved in this browser")
swap("Close and reopen the app.", "Reload the page.")

# no maker's name, town, logo or repo on the public site
swap("i.src = window.CARD_LOGO; });", "res(null); });")
html, n = re.subn(r'<script>window\.CARD_LOGO = "[^"]*";</script>\n', '', html); assert n == 1
html, n = re.subn(r'(?ms)^const LOGO = \[\[.*?(?=^const LOGO_W)', 'const LOGO = [];\n', html); assert n == 1
html, n = re.subn(r"(?ms)^  toggle\(host, 'inc_stamp'.*?^  \}\n", '', html); assert n == 1
swap("- Logo: while the pendant is still in the mould, press the logo stamp into the middle of the back.\n", "")
swap("if (S.inc_stamp) { step(", "if (false) { step(")
swap("drawSpaced(ctx, 'JoshFry.art', cx, ft.brand, 0.02);", "")
swap("drawSpaced(ctx, 'HANDMADE IN', cx, ft.l1, 0.14); drawSpaced(ctx, 'GRAND BAY-WESTFIELD, NB', cx, ft.l2, 0.14);", "drawSpaced(ctx, 'HANDMADE', cx, ft.l1, 0.14);")
swap("// footer: logo, JoshFry.art, HANDMADE IN / GRAND BAY-WESTFIELD, NB.", "// footer: HANDMADE.")
swap("the JoshFry.art mark at the bottom", "HANDMADE at the bottom")
swap("JoshFry.art on the bottom", "HANDMADE on the bottom")
swap("repo: 'joshfryart/press-moulds'", "repo: ''")
swap("RETURN = 'https://joshfryart.github.io/press-moulds/etsy.html'", "RETURN = ''")      # only the app signs in to Etsy
# the portrait tool's files are served by the site itself, checked against the page's own checksums
base = re.search(r"const BASE = '(https://raw\.githubusercontent\.com/[\w/-]+/([0-9a-f]{40})/)';", html); tool = f'portrait-tool-{base[2][:8]}'
swap(base[0], f"const BASE = new URL('{tool}/', location.href).href;")
(out / tool).mkdir(exist_ok=True)
for name, sha in re.findall(r"\{ name: '([\w.-]+)', sha: '([0-9a-f]{64})'", html):
    f = out / tool / name
    if not f.exists(): f.write_bytes(urllib.request.urlopen(base[1] + name, timeout=120).read())
    if hashlib.sha256(f.read_bytes()).hexdigest() != sha: f.unlink(); sys.exit('Checksum wrong: ' + name)

desc = 'Turn a formula, drawing or photo into a clay pendant press mould to 3D print.'
head = f'''<meta name="description" content="{desc}">
<meta name="theme-color" content="#F3EEE5" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0F1813" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<style>{(here / 'web.css').read_text()}</style>
<script>{(here / 'web.js').read_text()}</script>
</head>'''
assert html.count('</head>') == 1
html = html.replace('</head>', head)
(out / 'index.html').write_text(html)
for f in ('sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'etsy.html'): shutil.copy(here / f, out / f)
lic = [('Inter font', src / 'fonts/OFL-Inter.txt'), ('STIX Two Text font', src / 'fonts/OFL-STIXTwoText.txt'), ('Manifold 3D', src / 'vendor/LICENSE'), ('ONNX Runtime', src / 'vendor/LICENSE-onnxruntime')]
(out / 'licences.txt').write_text('\n\n'.join(f'===== {n} =====\n{p.read_text()}' for n, p in lic))
for f in out.rglob('*'):
    if f.is_file():
        found = re.search(rb'(?i)josh ?fry|joshua|grand bay|westfield', f.read_bytes())
        if found: sys.exit(f'{f.name} still has {found[0].decode()}')
print('site:', out, len(html))
