"""Write the FIMbox GUI mockup HTML files (docs/mockups/*.html).

Chrome (header, sidebar, footer) uses the FIM family's real banner images.
Orange labels (.co) carry design-plan section numbers.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent
IMG = "../../tethysapp/fimbox_gui/public/images"

LOGOS = [
    ("1_CIROH-Horizontal-Logo_AI-Canva-470x125px.png", "CIROH"),
    ("3_UA-University-of-Alabama_Logo.png", "University of Alabama"),
    ("4_SDML-lab_logo.png", "Surface Dynamics Modeling Lab"),
    ("5_BYU-Brigham-Young-University_Logo.png", "Brigham Young University"),
    ("6_Aquaveo-blue-black_Logo.png", "Aquaveo"),
]

RUNS = [  # (id, area, source, date, status class, status label)
    ("r43", "Upper Guadalupe · 12100201", "USGS gauges", "2025-07-04", "running", "Running"),
    ("r41", "Upper Guadalupe · 12100201", "NWM Retrospective", "2025-07-04", "done", "Done"),
    ("r40", "HUC8 03160204", "NWM Forecast", "2026-11-20", "waiting", "Waiting for area"),
    ("r38", "HUC8 07080209", "NWM Analysis", "2026-11-17", "failed", "Failed"),
]


def co(n, style=""):
    cls = "co abs" if style else "co"
    st = f' style="{style}"' if style else ""
    return f'<span class="{cls}"{st}>{n}</span>'


def co_mark(n, style):
    """A label placed on top of the page; inserted inside a positioned parent."""
    return co(n, style)


def sidebar(new_active=False, selected=None, label_runs=False, label_signin=False):
    items = []
    for rid, area, src, date, scls, slabel in RUNS:
        sel = " sel" if rid == selected else ""
        items.append(
            f'<div class="run{sel}"><strong>{area}</strong>'
            f'<div class="meta"><span>{src} · {date}</span></div>'
            f'<div class="meta"><span class="st {scls}">{slabel}</span><span>#{rid[1:]}</span></div></div>'
        )
    return f"""
  <nav class="nav">
    <div class="new-btn{' active' if new_active else ''}">＋ New Run</div>
    <div class="nav-item">My runs</div>
    <div class="nav-item">Documentation</div>
    <div class="nav-sec">Recent runs {co('4.1') if label_runs else ''}</div>
    {''.join(items)}
    <div class="nav-foot">Signed in as <strong>jdoe</strong> via HydroShare {co('8') if label_signin else ''}<br><a>Sign out</a></div>
  </nav>"""


def page(title, detail, nav):
    logos = "".join(f'<img src="{IMG}/{f}" alt="{a}">' for f, a in LOGOS)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<link rel="stylesheet" href="mock.css"></head>
<body><div class="app">
  <header class="hdr">
    <div class="brand"><div class="logo" aria-label="FIMbox logo (to be designed)"></div>
      <div><h1 class="title">FIMbox</h1><p class="tagline">Build flood inundation maps for any U.S. watershed, from your browser</p></div></div>
    <div class="hdr-actions"><span class="pill alpha">Alpha</span><span class="pill">Documentation</span></div>
  </header>
  <div class="body">{nav}
  <main class="detail" style="position:relative">{detail}</main>
  </div>
  <footer class="ftr">
    <p>FIMbox by SDML · Data © USGS, NOAA</p>
    <div class="logos">{logos}</div>
    <p class="copy">© 2026 SDML · Mockup, not final design</p>
  </footer>
</div></body></html>
"""


# ---------- maps (stylised, not real geography) ----------
POLYS = {
    "P1": "40,40 230,20 300,120 250,230 90,240 30,150",
    "P2": "230,20 430,30 470,140 300,120",
    "P3": "300,120 470,140 520,260 380,300 250,230",
    "P4": "430,30 640,20 690,130 470,140",
    "P5": "470,140 690,130 720,280 520,260",
    "P6": "90,240 250,230 380,300 330,400 120,390",
    "P7": "380,300 520,260 720,280 760,400 330,400",
    "P8": "640,20 900,40 950,200 720,280 690,130",
    "P9": "720,280 950,200 970,390 760,400",
}
RIVERS = [
    ("M 20,300 C 160,260 260,330 400,280 S 600,190 760,230 S 900,330 990,300", 3.2),
    ("M 400,280 C 380,200 330,160 260,90", 1.6),
    ("M 600,205 C 610,140 640,90 700,40", 1.6),
    ("M 760,230 C 820,170 870,120 930,90", 1.6),
    ("M 160,280 C 150,330 170,370 200,410", 1.4),
    ("M 520,250 C 540,320 560,360 600,420", 1.4),
]


def base_map(extra="", vb="0 0 1000 420"):
    topo = "".join(
        f'<path d="M -20,{y} C 200,{y-30} 400,{y+25} 600,{y-10} S 900,{y+20} 1020,{y-5}" fill="none" stroke="#d9dccb" stroke-width="1"/>'
        for y in range(30, 440, 38)
    )
    roads = ('<path d="M 0,120 L 1000,170" stroke="#e2d5b8" stroke-width="3" fill="none"/>'
             '<path d="M 300,0 L 360,420" stroke="#e2d5b8" stroke-width="2.5" fill="none"/>')
    rivers = "".join(f'<path d="{d}" fill="none" stroke="#79b4da" stroke-width="{w}" stroke-linecap="round"/>' for d, w in RIVERS)
    return f'<svg viewBox="{vb}" preserveAspectRatio="xMidYMid slice"><rect width="100%" height="100%" fill="#eef0e4"/>{topo}{roads}{rivers}{extra}</svg>'


def huc_layer(fills, labels=None):
    out = []
    for k, pts in POLYS.items():
        f = fills.get(k)
        if f == "ready":
            out.append(f'<polygon points="{pts}" fill="#25C2DF" fill-opacity=".38" stroke="#1f8ea4" stroke-width="2"/>')
        elif f == "building":
            out.append(f'<polygon points="{pts}" fill="url(#hatch)" stroke="#c99700" stroke-width="2"/>')
        elif f == "selected":
            out.append(f'<polygon points="{pts}" fill="#25C2DF" fill-opacity=".30" stroke="#0b7a90" stroke-width="5"/>')
        else:
            out.append(f'<polygon points="{pts}" fill="none" stroke="#7d8a8f" stroke-width="1.2" stroke-dasharray="5 4"/>')
    defs = ('<defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            '<rect width="10" height="10" fill="#FFC107" fill-opacity=".25"/><line x1="0" y1="0" x2="0" y2="10" stroke="#e0a800" stroke-width="4"/></pattern></defs>')
    lab = ""
    for (x, y, t) in (labels or []):
        lab += f'<text x="{x}" y="{y}" font-size="15" font-weight="700" fill="#152428" text-anchor="middle" font-family="Alan Sans, sans-serif">{t}</text>'
    return defs + "".join(out) + lab


# ---------- 4.1 Home / My runs ----------
rows = "".join(
    f"<tr><td><strong>{a}</strong></td><td>{s}</td><td>{d}</td><td><span class='st {c}'>{l}</span>"
    + (f" {co('6.2')}" if c == "waiting" else "")
    + (" <span class='muted' style='font-size:.75rem'>NWM data service unavailable · Retry</span> " + co('7') if c == "failed" else "")
    + f"</td><td class='muted'>Nov {19 if c in ('running', 'waiting') else 18 if c == 'done' else 17}</td></tr>"
    for _, a, s, d, c, l in RUNS
)
home = f"""
  <div class="row" style="justify-content:space-between">
    <div><h2 class="h2">My runs {co('4.1')}</h2><div class="muted">Your flood map runs. Open one to see its map and downloads.</div></div>
    <span class="btn primary" style="font-size:1rem;padding:.7rem 1.4rem">＋ New run</span>
  </div>
  <div class="card" style="padding:.4rem .8rem">
    <table><thead><tr><th>Area</th><th>Flow source</th><th>Event date</th><th>Status</th><th>Created</th></tr></thead><tbody>{rows}</tbody></table>
  </div>
  <div class="card" style="flex:1;display:flex;flex-direction:column;gap:.6rem;min-height:0">
    <div class="row" style="justify-content:space-between"><div><strong>Areas</strong> {co('6.1')}
      <span class="muted"> · Ready areas run in minutes. Others need a one-time terrain build first, then they're ready for everyone.</span></div></div>
    <div class="map" style="flex:1">{base_map(huc_layer({'P3': 'ready', 'P5': 'ready', 'P8': 'ready', 'P7': 'building'}, [(420, 215, 'Ready'), (600, 200, 'Upper Guadalupe'), (560, 345, 'Building')]))}
      <div class="map-ctrl"><span>+</span><span>−</span></div>
      <div class="legend" style="left:12px;bottom:12px"><strong>Area status</strong>
        <div><span class="sw" style="background:rgba(37,194,223,.45)"></span>Ready (terrain built)</div>
        <div><span class="sw" style="background:repeating-linear-gradient(45deg,#FFC107 0 4px,#fff3c4 4px 8px)"></span>Building now</div>
        <div><span class="sw" style="background:#fff;border:1.5px dashed #7d8a8f"></span>Not built yet</div></div>
    </div>
  </div>"""


# ---------- 4.2 New run: shared stepper ----------
def stepper(active, done=()):
    labels = ["Area", "Flow and time", "Options and confirm"]
    out = []
    for i, l in enumerate(labels, 1):
        if i in done:
            dot = '<span style="width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:var(--color-primary);color:#fff;font-weight:700">✓</span>'
            col = "var(--color-text)"
        elif i == active:
            dot = f'<span style="width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:2px solid var(--color-primary);background:#fff;color:var(--color-primary-active);font-weight:700;box-shadow:0 0 0 4px #d7f4fa">{i}</span>'
            col = "var(--color-text)"
        else:
            dot = f'<span style="width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:2px solid var(--color-border);background:#fff;color:var(--color-text-muted);font-weight:700">{i}</span>'
            col = "var(--color-text-muted)"
        out.append(f'<div class="row" style="font-weight:600;color:{col}">{dot}{l}</div>')
        if i < 3:
            out.append('<div style="width:2px;height:34px;background:var(--color-border);margin-left:15px"></div>')
    return f'<div style="flex:0 0 210px;padding-top:.5rem"><div class="eyebrow" style="margin-bottom:.8rem">New run {co("4.2")}</div>{"".join(out)}</div>'


area = f"""
  <div class="row" style="align-items:stretch;flex:1;min-height:0;gap:1.5rem">
  {stepper(1)}
  <div class="card" style="flex:1;display:flex;flex-direction:column;gap:.8rem;min-height:0">
    <div><div class="eyebrow">Step 1 of 3</div><h2 class="h2">Choose an area</h2>
      <div class="muted">Click a watershed (HUC8) on the map, or search by name or code.</div></div>
    <div class="row" style="align-items:stretch;flex:1;min-height:0;gap:1rem">
      <div style="flex:1;display:flex;flex-direction:column;gap:.5rem;min-height:0">
        <div style="position:relative"><div class="txt" style="width:100%">🔍&nbsp; 12100201</div>
          <div class="card" style="position:absolute;top:44px;left:0;right:40%;padding:.5rem .7rem;z-index:3;box-shadow:var(--shadow-md)">
            <strong>Upper Guadalupe</strong> <span class="muted">· HUC8 12100201 · Texas</span></div></div>
        <div class="map" style="flex:1">{base_map(huc_layer({'P5': 'selected', 'P3': 'ready', 'P8': 'ready'}, [(600, 205, '12100201')]), vb="390 20 420 456")}<div class="map-ctrl"><span>+</span><span>−</span></div></div>
      </div>
      <div style="flex:0 0 300px;display:flex;flex-direction:column;gap:.8rem">
        <div class="card" style="background:var(--color-surface-alt);box-shadow:none">
          <div class="eyebrow">Selected area</div>
          <div style="font-size:1.15rem;font-weight:700;margin:.2rem 0">Upper Guadalupe</div>
          <div class="muted">HUC8 12100201 · Texas</div>
          <div style="margin-top:.7rem"><span class="st done" style="font-size:.8rem;padding:.2rem .7rem">✓ Ready: terrain already built</span> {co('6.1')}</div>
          <p style="margin:.6rem 0 0;font-size:.84rem;line-height:1.45">Runs here take minutes. Only streamflow and the flood map are computed.</p>
        </div>
        <div class="card" style="box-shadow:none;font-size:.84rem;line-height:1.45">
          <strong>Not built yet?</strong> The first run on an area builds its terrain once. That takes longer, and counts against your monthly area-build quota. After that, it's ready for everyone.
          <div style="margin-top:.6rem"><span class="st waiting">Needs building · est. 1–3 h</span> {co('6.1')}</div>
        </div>
        <div class="muted" style="font-size:.8rem">One HUC8 per run in the first version. {co('9')}</div>
        <div class="row" style="margin-top:auto;justify-content:flex-end"><span class="btn secondary" style="opacity:.45">Back</span><span class="btn primary">Next: Flow and time →</span></div>
      </div>
    </div>
  </div></div>"""


# ---------- 4.2 New run: options and confirm ----------
hydro = """<svg viewBox="0 0 300 110" style="width:100%;height:110px"><rect width="300" height="110" fill="#f7fcfd"/>
 <g stroke="#e3f0f3">""" + "".join(f'<line x1="0" y1="{y}" x2="300" y2="{y}"/>' for y in (20, 45, 70, 95)) + """</g>
 <path d="M 0,96 L 60,95 L 90,92 L 110,80 L 125,30 L 135,14 L 150,40 L 175,70 L 210,84 L 250,90 L 300,93" fill="none" stroke="#25C2DF" stroke-width="2.5"/>
 <line x1="135" y1="0" x2="135" y2="110" stroke="#E8590C" stroke-dasharray="4 3"/><circle cx="135" cy="14" r="5" fill="#E8590C"/>
 <text x="142" y="16" font-size="10" fill="#152428" font-family="Alan Sans, sans-serif">peak · Jul 4, 09:00 UTC</text>
 <text x="2" y="108" font-size="9" fill="#28899D" font-family="Alan Sans, sans-serif">Jul 2</text><text x="270" y="108" font-size="9" fill="#28899D" font-family="Alan Sans, sans-serif">Jul 6</text></svg>"""


def check(on, label):
    box = ('<span style="width:16px;height:16px;border-radius:4px;display:inline-grid;place-items:center;background:var(--color-primary);color:#fff;font-size:11px;font-weight:700">✓</span>' if on
           else '<span style="width:16px;height:16px;border-radius:4px;display:inline-block;border:1.5px solid #9fbcc4;background:#fff"></span>')
    return f'<div class="row" style="gap:.5rem">{box}{label}</div>'


confirm = f"""
  <div class="row" style="align-items:stretch;flex:1;min-height:0;gap:1.5rem">
  {stepper(3, done=(1, 2))}
  <div class="card" style="flex:1;display:flex;flex-direction:column;gap:.9rem">
    <div><div class="eyebrow">Step 3 of 3</div><h2 class="h2">Options and confirm</h2></div>
    <div class="row" style="align-items:stretch;gap:1rem">
      <div class="card" style="flex:1;box-shadow:none;background:var(--color-surface-alt)">
        <div class="eyebrow">Your run</div>
        <table style="margin:.3rem 0 .4rem"><tbody>
          <tr><td class="muted">Area</td><td><strong>Upper Guadalupe · 12100201</strong> <span class="st done">Ready</span></td></tr>
          <tr><td class="muted">Flow source</td><td><strong>NWM Retrospective</strong> (historical)</td></tr>
          <tr><td class="muted">Event</td><td><strong>2025-07-04 09:00 UTC</strong></td></tr></tbody></table>
        <div class="muted" style="font-size:.78rem;margin-bottom:.2rem">Flow at the area outlet, from step 2 · click the chart to pick a time {co('4.2')}</div>
        {hydro}
      </div>
      <div class="card" style="flex:1;box-shadow:none;display:flex;flex-direction:column;gap:.55rem">
        <div class="eyebrow">Basic options {co('6.4')}</div>
        <div><div class="muted" style="font-size:.78rem;margin-bottom:.25rem">Outputs</div>{check(True, 'Flood extent')}{check(True, 'Flood depth')}</div>
        {check(False, 'Compare with FEMA flood zones')}
        <div><div class="muted" style="font-size:.78rem;margin-bottom:.25rem">Manning's <i>n</i> (channel roughness)</div><div class="txt" style="width:260px">Default (FIMbox) ▾</div></div>
        <div style="border-top:1px solid var(--color-border);padding-top:.55rem;display:grid;gap:.4rem">
          <div class="row"><strong>▸ Advanced settings</strong><span class="st queued">Power users</span> {co('6.4')}</div>
          <div class="row"><span style="color:var(--color-primary-active);font-weight:600">⇅ Import / export run configuration (JSON)</span> {co('6.4')}</div>
        </div>
      </div>
    </div>
    <div class="card" style="box-shadow:none;border-color:var(--color-primary);background:#f3fcfe;display:flex;align-items:center;justify-content:space-between;gap:1rem">
      <div><div style="font-weight:700;font-size:1.02rem">Estimated time: about 5 minutes {co('6.1')}</div>
        <div class="muted" style="font-size:.84rem">This area is already built, so only streamflow and the flood map run. · Runs left this month: 46 of 50 {co('8')}</div></div>
      <div class="row"><span class="btn secondary">Back</span><span class="btn primary" style="font-size:1rem;padding:.7rem 1.6rem">Start run</span></div>
    </div>
  </div></div>"""


# ---------- 4.3 Run in progress ----------
def stage(state, name, sub):
    if state == "done":
        dot = '<span style="width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--color-primary);color:#fff;font-weight:700;font-size:1.1rem">✓</span>'
    elif state == "run":
        dot = '<span style="width:40px;height:40px;border-radius:50%;display:grid;place-items:center;border:3px solid var(--color-primary);background:#fff;box-shadow:0 0 0 6px #d7f4fa"><span style="width:14px;height:14px;border-radius:50%;background:var(--color-primary)"></span></span>'
    else:
        dot = '<span style="width:40px;height:40px;border-radius:50%;display:grid;place-items:center;border:2px solid var(--color-border);background:#fff"></span>'
    return f'<div style="display:grid;justify-items:center;gap:.35rem;text-align:center;width:200px">{dot}<strong>{name}</strong><span class="muted" style="font-size:.78rem;line-height:1.35">{sub}</span></div>'


bar = '<div style="flex:1;height:3px;background:{c};margin-top:20px"></div>'
log_lines = [
    "09:41:02  INFO  StreamflowPipeline: USGS gauges for 12100201 (31 sites)",
    "09:41:05  INFO  fetched 08165500 Guadalupe Rv at Hunt, TX",
    "09:41:07  INFO  fetched 08166200 Guadalupe Rv at Kerrville, TX",
    "09:41:09  INFO  12 of 31 gauges done",
]
progress = f"""
  <div class="card row" style="justify-content:space-between">
    <div><div class="eyebrow">Run #43 {co('4.3')}</div><h2 class="h2">Upper Guadalupe · 12100201</h2>
      <div class="muted">USGS gauges · 2025-07-04 · started 09:39</div></div>
    <div class="row"><span class="st running" style="font-size:.85rem;padding:.25rem .8rem">● Running</span><span class="btn secondary">Cancel run</span></div>
  </div>
  <div class="card" style="position:relative">
    <div class="row" style="align-items:flex-start;gap:0;padding:.4rem 1rem">
      {stage('done', 'Stage inputs', 'Reused from the area build')}{bar.format(c='var(--color-primary)')}
      {stage('done', 'Terrain', 'Shared area build, made Nov 18. Skipped for this run.')}{bar.format(c='var(--color-primary)')}
      {stage('run', 'Streamflow', 'Fetching USGS gauge flows · 12 of 31')}{bar.format(c='var(--color-border)')}
      {stage('todo', 'Flood map', 'Extent and depth rasters')}
    </div>
    {co('6.1', 'left:420px;top:8px')}
    <div style="margin:1rem 1rem .2rem"><div style="height:10px;border-radius:5px;background:var(--color-surface-alt);overflow:hidden"><div style="width:58%;height:100%;background:var(--color-primary)"></div></div>
      <div class="row muted" style="justify-content:space-between;font-size:.8rem;margin-top:.35rem"><span>58%</span><span>About 4 minutes left (estimate)</span></div></div>
  </div>
  <div class="card" style="border-color:var(--color-primary);background:#f3fcfe;box-shadow:none">
    🔔 You can close this page. We'll email you and show a notice here when the run finishes. {co('4.3')}
  </div>
  <div class="card" style="border-color:#f0d27a;background:#fffaeb;box-shadow:none">
    <strong>When the area isn't built yet:</strong> if another run is already building this area, your run shows
    <span class="st waiting">Waiting for area to finish building</span> and starts by itself afterwards. It doesn't fail and doesn't build twice. {co('6.2')}
  </div>
  <div class="card" style="flex:1">
    <div class="row" style="justify-content:space-between"><strong>▾ Live log</strong><span class="muted" style="font-size:.8rem">for power users · collapsed by default {co('6.3')}</span></div>
    <pre style="margin:.6rem 0 0;background:#0f2a33;color:#cdeef6;border-radius:.6rem;padding:.8rem 1rem;font:12.5px/1.6 ui-monospace,Consolas,monospace">{chr(10).join(log_lines)}</pre>
  </div>"""


# ---------- 4.4 Results ----------
flood = ("".join(f'<path d="{d}" fill="none" stroke="#a9d8f3" stroke-opacity=".9" stroke-width="{w*9}" stroke-linecap="round" stroke-linejoin="round"/>' for d, w in RIVERS)
         + "".join(f'<path d="{d}" fill="none" stroke="#4a9be0" stroke-opacity=".9" stroke-width="{w*4.5}" stroke-linecap="round"/>' for d, w in RIVERS)
         + "".join(f'<path d="{d}" fill="none" stroke="#123f7a" stroke-width="{w*1.8}" stroke-linecap="round"/>' for d, w in RIVERS[:1]))
results_map = base_map(flood + '<polygon points="10,10 990,15 985,410 15,405" fill="none" stroke="#152428" stroke-width="2.5" stroke-dasharray="10 6"/>'
                       '<circle cx="455" cy="262" r="6" fill="#fff" stroke="#E8590C" stroke-width="3"/>', vb="200 40 680 650")


def lchk(on, label):
    return check(on, f'<span style="font-size:.82rem">{label}</span>')


results = f"""
  <div class="row" style="align-items:stretch;flex:1;min-height:0;gap:1rem">
    <div class="map" style="flex:1">{results_map}
      <div class="map-ctrl"><span>+</span><span>−</span></div>
      <div class="legend" style="left:12px;top:12px;gap:.35rem"><strong>Layers {co('4.4')} {co('13')}</strong>
        {lchk(True, 'Flood extent')}{lchk(True, 'Flood depth')}{lchk(True, 'Streams')}{lchk(True, 'Area boundary')}{lchk(False, 'FEMA flood zones')}
        <div style="font-size:.74rem;margin-top:.2rem" class="muted">Transparency</div>
        <div style="height:6px;border-radius:3px;background:linear-gradient(90deg,var(--color-primary) 35%,var(--color-border) 35%);position:relative"><span style="position:absolute;left:33%;top:-5px;width:14px;height:14px;border-radius:50%;background:#fff;border:2px solid var(--color-primary)"></span></div></div>
      <div class="legend" style="left:12px;bottom:12px"><strong>Flood depth (m)</strong>
        <div style="width:190px;height:12px;border-radius:3px;background:linear-gradient(90deg,#cfeafa,#4a9be0,#123f7a)"></div>
        <div class="row muted" style="justify-content:space-between;font-size:.7rem"><span>0</span><span>1</span><span>2</span><span>3+</span></div></div>
      <div class="legend" style="left:350px;top:180px;font-size:.82rem"><strong>Depth here: 2.4 m</strong><span class="muted">Clicked point · 29.99° N, 99.28° W</span></div>
      {co('4.4', 'left:470px;top:170px')}
    </div>
    <div style="flex:0 0 340px;display:flex;flex-direction:column;gap:.8rem">
      <div class="card"><div class="row" style="justify-content:space-between"><div class="eyebrow">Run #41</div><span class="st done">Done</span></div>
        <h2 class="h2" style="font-size:1.1rem;margin:.2rem 0">Upper Guadalupe · 12100201</h2>
        <div class="muted" style="font-size:.82rem">NWM Retrospective · 2025-07-04 09:00 UTC · FIMbox 0.1.14</div>
        <div class="row" style="margin-top:.7rem;gap:.6rem">
          <div class="card" style="flex:1;box-shadow:none;background:var(--color-surface-alt);padding:.6rem .7rem"><div class="muted" style="font-size:.72rem">Flooded area</div><div style="font-size:1.25rem;font-weight:700">38.6 km²</div></div>
          <div class="card" style="flex:1;box-shadow:none;background:var(--color-surface-alt);padding:.6rem .7rem"><div class="muted" style="font-size:.72rem">Max depth</div><div style="font-size:1.25rem;font-weight:700">9.8 m</div></div></div>
        <div class="muted" style="font-size:.75rem;margin-top:.5rem">Flows used (outlet) · table and chart</div>{hydro}
      </div>
      <div class="card" style="display:grid;gap:.45rem"><div class="row" style="justify-content:space-between"><strong>⬇ Download</strong>{co('6.6')}</div>
        <div class="muted" style="font-size:.82rem;display:grid;gap:.3rem">
          <span>Flood extent · GeoTIFF</span><span>Flood depth · GeoTIFF</span><span>Streams · GeoPackage</span>
          <span><strong style="color:var(--color-text)">Everything · .zip</strong></span><span>Run report · settings, data sources, versions</span></div></div>
      <div class="row"><span class="btn primary" style="flex:1;justify-content:center">↻ Run again {co('4.4')}</span><span class="btn secondary">Share link</span></div>
    </div>
  </div>"""


SCREENS = {
    "4-1-home": ("FIMbox · My runs", home, sidebar(label_runs=True, label_signin=True)),
    "4-2-new-run-area": ("FIMbox · New run: area", area, sidebar(new_active=True)),
    "4-2-new-run-confirm": ("FIMbox · New run: confirm", confirm, sidebar(new_active=True)),
    "4-3-run-progress": ("FIMbox · Run in progress", progress, sidebar(selected="r43")),
    "4-4-results": ("FIMbox · Results", results, sidebar(selected="r41")),
}
for name, (title, detail, nav) in SCREENS.items():
    (OUT / f"{name}.html").write_text(page(title, detail, nav))
    print("wrote", name)
