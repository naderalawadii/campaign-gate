"""Bundle the interactive demo into one self-contained HTML file: python3 scripts/build-demo.py"""
import base64
import json
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
pub = root / "public"
uri = lambda path, mime: f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"

css = re.sub(r"url\(/fonts/([\w-]+\.woff2)\)", lambda m: f"url({uri(pub / 'fonts' / m[1], 'font/woff2')})", (pub / "app.css").read_text())
js = "\n".join((pub / f"{n}.js").read_text() for n in ("labels", "ui", "setup", "install", "toollogos", "demo", "pages", "dashboard", "contacts", "leads", "knowledge", "connect", "team", "profile", "learning", "tour"))
assets = {"/portrait.png": uri(pub / "portrait.png", "image/png"), "/icon.svg": uri(pub / "icon.svg", "image/svg+xml")}
assets.update({f"/logos/{f.name}": uri(f, "image/svg+xml") for f in (pub / "logos").glob("*.svg")})
boot = f"window.DEMO_ONLY=true;state.assets={json.dumps(assets)};document.documentElement.dir='rtl';document.documentElement.lang='ar';document.documentElement.dataset.theme='dark';start();"
html = f'<!doctype html>\n<html lang="ar" dir="rtl" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>عرض تفاعلي: بوابة الحملات</title><meta name="claude:search" content="Interactive Arabic right-to-left demo of a WhatsApp campaign assistant dashboard with sample data. A guided tour walks through knowledge setup, number linking, contact import, campaign wizard, approvals, inbox, protection rules and results. Nothing is sent."><style>{css}</style></head><body><div id="app"></div><div id="toast" role="status"></div><script>{js}\n{boot}</script></body></html>'
out = root / "dist" / "demo.html"
out.parent.mkdir(exist_ok=True)
out.write_text(html)
print(out, len(html) // 1024, "KB")
