"""Website version of Mould Maker: the app's own page, built from mould-app/mould-src, plus web.js.
Usage: python3 website/build.py OUTDIR
Each swap below must be found in the page, or the build stops: then the app's source changed and the swap needs a look."""
import pathlib, shutil, subprocess, sys, tempfile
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
swap("Moulds, drawings, photos, stock and sales live in this app. Each day a copy is also kept in Downloads, which stays if the app is removed. To get it back, use Restore and pick the newest file in Downloads › Mould Maker › Backups.",
     "Moulds, drawings, photos, stock and sales are kept only in this browser, on this device. Clearing browsing data removes them, and some browsers clear a site you have not opened for a while. Save a backup file often. Restore also takes a backup from the Android app.")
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
for f in ('sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'): shutil.copy(here / f, out / f)
lic = [('Inter font', src / 'fonts/OFL-Inter.txt'), ('STIX Two Text font', src / 'fonts/OFL-STIXTwoText.txt'), ('Manifold 3D', src / 'vendor/LICENSE'), ('ONNX Runtime', src / 'vendor/LICENSE-onnxruntime')]
(out / 'licences.txt').write_text('\n\n'.join(f'===== {n} =====\n{p.read_text()}' for n, p in lic))
print('site:', out, len(html))
