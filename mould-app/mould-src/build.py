import base64, sys, pathlib
d = pathlib.Path(__file__).parent; fontdir = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2])
html = (d / 'index.src.html').read_text()
def ff(name, file, weight):
    b = base64.b64encode((fontdir / file).read_bytes()).decode()
    return "@font-face{font-family:%s;src:url(data:font/ttf;base64,%s) format('truetype');font-weight:%s;}" % (name, b, weight)
fonts = ff('Bagel', 'bagel.ttf', 400) + ff('Bric', 'bric_regular.ttf', 400) + ff('Bric', 'bric_semibold.ttf', 600) + ff('Bric', 'bric_bold.ttf', 700)
fonts += ff('CardInter', 'card_inter400.ttf', 400) + ff('CardInter', 'card_inter700.ttf', 700) + ff('CardStix', 'card_stix_italic.ttf', 400)  # pendant cards (Inter, STIX Two Text italic; OFL, subset)
import json
mfdir = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else d / 'vendor'
disc = json.loads((d / 'hand_press_disc.json').read_text())
wasm = base64.b64encode((mfdir / 'manifold.wasm').read_bytes()).decode()
mf = (mfdir / 'manifold.js').read_text()
assert mf.rstrip().endswith('export default Module;')
mf = mf.rstrip()[:-len('export default Module;')] + 'window.__mfFactory = Module; if (window.__mfReady) window.__mfReady(Module);'
scripts = '<script>window.V5B_DISC = %s; window.MF_WASM = "%s";</script>\n' % (json.dumps({'xy': disc['xy'], 'pin': disc['pin']}), wasm)
scripts += '<script>window.CARD_LOGO = "data:image/png;base64,%s";</script>\n' % base64.b64encode((d / 'card_logo.png').read_bytes()).decode()
# portraits: ONNX Runtime Web (MIT) runs the depth tool; its loader goes in as text and is started from a Blob URL
scripts += '<script>\n%s\n</script>\n' % (d / 'vendor' / 'ort.wasm.min.js').read_text()
scripts += '<script>window.ORT_GLUE = %s;</script>\n' % json.dumps((d / 'vendor' / 'ort-glue.mjs').read_text()).replace('</', '<\\/')
scripts += ''.join('<script>\n%s\n</script>\n' % (d / f).read_text() for f in ('earshapes.js', 'core.js', 'random.js', 'gl.js', 'v5b.js', 'pen-core.js', 'map-core.js', 'portrait-core.js', 'moves.js', 'mix.js', 'roller-core.js', 'evoview.js', 'evoart.js', 'evolve.js', 'evomap.js', 'ui.js', 'flow.js', 'lib.js', 'photos.js', 'pieces.js', 'make.js', 'bake.js', 'trace.js', 'pen.js', 'roller.js', 'portrait.js', 'stock.js', 'money.js', 'plate.js', 'market.js', 'cards.js', 'year.js', 'etsy.js', 'gh.js', 'maps.js', 'explore.js', 'bench.js'))
scripts += '<script type="module">\n%s\n</script>\n' % mf
html = html.replace('/*FONTS*/', fonts).replace('<!--SCRIPTS-->', scripts)
out.parent.mkdir(parents=True, exist_ok=True); out.write_text(html)
print(out, len(html))
