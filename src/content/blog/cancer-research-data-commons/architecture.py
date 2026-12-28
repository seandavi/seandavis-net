"""Draw architecture.svg. Run: python3 architecture.py > architecture.svg"""
INK, MUTED, LINE = "#1f2933", "#52606d", "#52606d"
out = []


def text(x, y, s, size=16, weight=400, fill=INK, anchor="middle"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" '
               f'fill="{fill}" text-anchor="{anchor}">{s}</text>')


def box(x, y, w, h, title, lines, fill, stroke):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" '
               f'stroke="{stroke}" stroke-width="1.5"/>')
    text(x + w / 2, y + 28, title, 18, 600)
    for i, line in enumerate(lines):
        text(x + w / 2, y + 54 + 21 * i, line, 15, fill=MUTED)


def arrow(d, dash=False):
    out.append(f'<path d="{d}" fill="none" stroke="{LINE}" stroke-width="2" '
               f'marker-end="url(#h)"{" stroke-dasharray=" + chr(34) + "6 5" + chr(34) if dash else ""}/>')


def band(x, w, label, color):
    out.append(f'<rect x="{x}" y="20" width="{w}" height="330" rx="12" fill="none" '
               f'stroke="{color}" stroke-width="1.5" stroke-dasharray="2 4"/>')
    text(x + 16, 46, label, 15, 600, color, "start")


BLUE, BLUEL = "#2b6cb0", "#e6f0fa"
GREEN, GREENL = "#2f855a", "#e5f5ec"
SAND, SANDL = "#975a16", "#fdf3e0"

band(15, 460, "Run by NCI", BLUE)
band(495, 490, "This package", GREEN)
for i, (name, what) in enumerate([
    ("GDC", "genomics"), ("PDC", "proteomics"), ("IDC", "images"),
    ("GC", "everything else"), ("ICDC", "dogs"), ("CTDC", "trials"),
]):
    y = 66 + 45 * i
    out.append(f'<rect x="35" y="{y}" width="190" height="36" rx="6" fill="{BLUEL}" stroke="{BLUE}"/>')
    text(48, y + 24, name, 16, 600, anchor="start")
    text(213, y + 24, what, 15, fill=MUTED, anchor="end")
box(275, 120, 180, 150, "CDA", ["copies descriptions", "links subjects", "partly harmonizes", "serves one release"], BLUEL, BLUE)
box(515, 120, 200, 150, "Snapshot", ["tables as Parquet files", "row counts match CDA's", "one version per release", "public download"], GREENL, GREEN)
box(765, 120, 200, 150, "Your computer", ["cached copy", "DuckDB database", "dplyr or SQL", "works offline"], GREENL, GREEN)
arrow("M225 195 H271")
arrow("M455 195 H511")
arrow("M715 195 H761")
box(690, 385, 275, 80, "Download and analysis", ["GenomicDataCommons, idc-index"], SANDL, SAND)
arrow("M865 270 V381")
text(877, 372, "identifiers", 15, fill=MUTED, anchor="start")
arrow("M130 327 V425 H686", dash=True)
text(410, 415, "data files, under each repository's access rules", 15, fill=MUTED)
print('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 485" role="img" '
      'font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">'
      '<defs><marker id="h" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
      f'orient="auto"><path d="M0 0L10 5L0 10z" fill="{LINE}"/></marker></defs>'
      '<rect width="1000" height="485" fill="#ffffff"/>' + "\n".join(out) + "</svg>")
