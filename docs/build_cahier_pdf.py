"""Generate executive print-ready PDF for StagePilot Cahier des Charges (v2.0).

Converts docs/01_cahier_des_charges_stagepilot.md into archival-paper styled HTML
with embedded draw.io UML PNGs and exports docs/Cahier_des_charges_StagePilot.pdf
via Playwright Chromium.
"""

from __future__ import annotations

import base64
import html
import pathlib
import re
from playwright.sync_api import sync_playwright

DOCS_DIR = pathlib.Path(__file__).resolve().parent
MD_PATH = DOCS_DIR / "01_cahier_des_charges_stagepilot.md"
DIAGRAMS_DIR = DOCS_DIR / "diagrams"
PDF_PATH = DOCS_DIR / "Cahier_des_charges_StagePilot.pdf"


def img_data_uri(filename: str) -> str:
    p = DIAGRAMS_DIR / filename
    b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def inline_md(text: str) -> str:
    escaped = html.escape(text)
    escaped = re.sub(r"`([^`]+)`", r"<code>\1</code>", escaped)
    escaped = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", escaped)
    return escaped


def md_to_html_sections(md_text: str) -> tuple[list[tuple[str, str]], str]:
    """Parse markdown sections (## ...) into clean HTML blocks + TOC items."""
    lines = md_text.splitlines()
    # Skip top title block up to first '---'
    start = 0
    for i, ln in enumerate(lines):
        if ln.strip() == "---":
            start = i + 1
            break

    toc: list[tuple[str, str]] = []
    out: list[str] = []
    i = start
    n = len(lines)

    def flush_paragraph(buf: list[str]):
        if buf:
            out.append(f"<p>{inline_md(' '.join(buf))}</p>")
            buf.clear()

    para: list[str] = []
    while i < n:
        line = lines[i].rstrip()
        stripped = line.strip()

        if not stripped:
            flush_paragraph(para)
            i += 1
            continue

        if stripped == "---":
            flush_paragraph(para)
            i += 1
            continue

        if stripped.startswith("## "):
            flush_paragraph(para)
            heading = stripped[3:].strip()
            sec_id = f"sec-{len(toc) + 1}"
            toc.append((sec_id, heading))
            out.append(f'<h2 id="{sec_id}">{inline_md(heading)}</h2>')
            i += 1
            continue

        if stripped.startswith("### "):
            flush_paragraph(para)
            out.append(f"<h3>{inline_md(stripped[4:].strip())}</h3>")
            i += 1
            continue

        # Markdown table
        if stripped.startswith("|") and i + 1 < n and lines[i + 1].strip().startswith("|---"):
            flush_paragraph(para)
            headers = [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", stripped.strip("|"))]
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                cols = [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", lines[i].strip().strip("|"))]
                rows.append(cols)
                i += 1
            out.append("<table><thead><tr>" + "".join(f"<th>{inline_md(h)}</th>" for h in headers) + "</tr></thead><tbody>")
            for r in rows:
                out.append("<tr>" + "".join(f"<td>{inline_md(c)}</td>" for c in r) + "</tr>")
            out.append("</tbody></table>")
            continue

        # Unordered list
        if stripped.startswith("- "):
            flush_paragraph(para)
            out.append("<ul>")
            while i < n and lines[i].strip().startswith("- "):
                out.append(f"<li>{inline_md(lines[i].strip()[2:].strip())}</li>")
                i += 1
            out.append("</ul>")
            continue

        # Ordered list
        if re.match(r"^\d+\.\s+", stripped):
            flush_paragraph(para)
            out.append("<ol>")
            while i < n and re.match(r"^\d+\.\s+", lines[i].strip()):
                item = re.sub(r"^\d+\.\s+", "", lines[i].strip())
                out.append(f"<li>{inline_md(item)}</li>")
                i += 1
            out.append("</ol>")
            continue

        para.append(stripped)
        i += 1

    flush_paragraph(para)

    # Inject UML figure cards right inside Section 13 (before Section 14)
    uml_figures = f"""
    <div class="uml-grid">
      <div class="figure-card">
        <div class="figure-title">Figure 13.1 — Diagramme de Cas d'Utilisation UML 2.5</div>
        <img src="{img_data_uri('diagramme_cas_utilisation.png')}" alt="Diagramme de Cas d'Utilisation UML 2.5"/>
      </div>
      <div class="figure-card">
        <div class="figure-title">Figure 13.2 — Diagramme de Classes UML 2.5 (Héritage, MVP, Stage, Convention &amp; Extensions P2)</div>
        <img src="{img_data_uri('diagramme_classes.png')}" alt="Diagramme de Classes UML 2.5"/>
      </div>
      <div class="figure-card">
        <div class="figure-title">Figure 13.3 — Diagramme de Séquence UML 2.5 (Workflow complet)</div>
        <img src="{img_data_uri('diagramme_sequence.png')}" alt="Diagramme de Séquence UML 2.5"/>
      </div>
      <div class="figure-card">
        <div class="figure-title">Figure 13.4 — Diagramme d'États-Transitions UML 2.5 (DemandeStage &amp; SujetStage)</div>
        <img src="{img_data_uri('diagramme_etats.png')}" alt="Diagramme d'États-Transitions UML 2.5"/>
      </div>
    </div>
    """

    body_html = "\n".join(out)
    marker = '<h2 id="sec-14">'
    if marker in body_html:
        body_html = body_html.replace(marker, uml_figures + "\n" + marker, 1)
    else:
        body_html += uml_figures

    return toc, body_html


def build_full_html(toc: list[tuple[str, str]], body_html: str) -> str:
    toc_items = "\n".join(
        f'<li><a href="#{sid}">{inline_md(title)}</a></li>'
        for sid, title in toc
    )
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Cahier des Charges - StagePilot</title>
<style>
  @page {{
    size: A4;
    margin: 20mm 16mm 18mm 16mm;
  }}
  @page :first {{
    margin: 16mm 16mm 16mm 16mm;
  }}
  * {{
    box-sizing: border-box;
  }}
  body {{
    font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
    color: #141820;
    background: #FFFFFF;
    font-size: 9.8pt;
    line-height: 1.52;
    margin: 0;
  }}
  .cover-page {{
    page-break-after: always;
    min-height: 256mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border: 1px solid #E2DDD5;
    background: #FAF8F5;
    padding: 20mm 16mm 16mm 16mm;
    position: relative;
  }}
  .cover-accent {{
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 4mm;
    background: #1D4ED8;
  }}
  .cover-kicker {{
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #1D4ED8;
    margin-bottom: 6mm;
  }}
  .cover-title {{
    font-family: Georgia, "Times New Roman", serif;
    font-size: 28pt;
    font-weight: 700;
    color: #141820;
    margin: 0 0 4mm 0;
    line-height: 1.15;
  }}
  .cover-sub {{
    font-size: 13pt;
    color: #475569;
    margin: 0 0 10mm 0;
    max-width: 145mm;
  }}
  .cover-rule {{
    height: 1px;
    background: #CBD5E1;
    margin: 6mm 0 10mm 0;
  }}
  .cover-summary {{
    background: #FFFFFF;
    border: 1px solid #E2DDD5;
    border-left: 3.5px solid #1D4ED8;
    border-radius: 4px;
    padding: 5mm 6mm;
    font-size: 9.5pt;
    color: #334155;
  }}
  .meta-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4mm;
    margin-top: 10mm;
  }}
  .meta-box {{
    background: #FFFFFF;
    border: 1px solid #E2DDD5;
    border-radius: 4px;
    padding: 3.5mm 4.5mm;
    break-inside: avoid;
  }}
  .meta-label {{
    font-size: 7.8pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #64748B;
    font-weight: 700;
    display: block;
    margin-bottom: 1mm;
  }}
  .meta-val {{
    font-size: 9.8pt;
    color: #141820;
    font-weight: 600;
  }}
  .cover-foot {{
    border-top: 1px solid #E2DDD5;
    padding-top: 4mm;
    font-size: 8.5pt;
    color: #64748B;
    display: flex;
    justify-content: space-between;
  }}
  .toc-page {{
    page-break-after: always;
    padding-top: 4mm;
  }}
  .toc-title {{
    font-family: Georgia, "Times New Roman", serif;
    font-size: 17pt;
    color: #141820;
    border-bottom: 2px solid #1D4ED8;
    padding-bottom: 2.5mm;
    margin: 0 0 6mm 0;
  }}
  .toc-list {{
    list-style: none;
    padding: 0;
    margin: 0;
    columns: 1;
  }}
  .toc-list li {{
    border-bottom: 1px dotted #CBD5E1;
    padding: 2.3mm 0;
    font-size: 10pt;
  }}
  .toc-list a {{
    color: #141820;
    text-decoration: none;
    font-weight: 600;
  }}
  h2 {{
    font-family: Georgia, "Times New Roman", serif;
    font-size: 14.5pt;
    color: #1E3A8A;
    border-bottom: 1.5px solid #DBEAFE;
    padding-bottom: 1.8mm;
    margin: 8mm 0 3.5mm 0;
    break-after: avoid;
    page-break-after: avoid;
  }}
  h3 {{
    font-size: 10.8pt;
    color: #141820;
    margin: 4.5mm 0 2mm 0;
    break-after: avoid;
    page-break-after: avoid;
  }}
  p {{
    margin: 0 0 2.8mm 0;
    text-align: justify;
  }}
  ul, ol {{
    margin: 0 0 3.5mm 0;
    padding-left: 5.5mm;
  }}
  li {{
    margin-bottom: 1.4mm;
  }}
  code {{
    font-family: Consolas, "Courier New", monospace;
    font-size: 8.6pt;
    background: #F2EFE9;
    color: #1E3A8A;
    padding: 0.4mm 1.2mm;
    border-radius: 3px;
  }}
  table {{
    width: 100%;
    border-collapse: collapse;
    margin: 3mm 0 5mm 0;
    font-size: 8.7pt;
  }}
  thead {{
    display: table-header-group;
  }}
  tr {{
    break-inside: avoid;
    page-break-inside: avoid;
  }}
  th {{
    background: #EFF6FF;
    color: #1E3A8A;
    font-weight: 700;
    text-align: left;
    padding: 2.2mm 2.6mm;
    border: 1px solid #CBD5E1;
  }}
  td {{
    padding: 2mm 2.6mm;
    border: 1px solid #E2DDD5;
    vertical-align: top;
  }}
  tbody tr:nth-child(even) td {{
    background: #FAF8F5;
  }}
  .uml-grid {{
    margin-top: 4mm;
  }}
  .figure-card {{
    border: 1px solid #CBD5E1;
    border-radius: 5px;
    background: #FFFFFF;
    padding: 3mm;
    margin-bottom: 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }}
  .figure-title {{
    font-size: 9.2pt;
    font-weight: 700;
    color: #1E3A8A;
    margin-bottom: 2.5mm;
    border-bottom: 1px solid #E2DDD5;
    padding-bottom: 1.5mm;
  }}
  .figure-card img {{
    display: block;
    width: 100%;
    max-height: 175mm;
    object-fit: contain;
  }}
</style>
</head>
<body>

  <section class="cover-page">
    <div class="cover-accent"></div>
    <div>
      <div class="cover-kicker">Atelier Projet d'Intégration &middot; Dossier de Spécification</div>
      <h1 class="cover-title">Cahier des Charges<br>StagePilot</h1>
      <p class="cover-sub">Système Universitaire de Gestion des Sujets et Demandes de Stage (MVP)</p>
      <div class="cover-rule"></div>
      <div class="cover-summary">
        <strong>Objet du document :</strong> Spécification fonctionnelle, non fonctionnelle, règles de gestion (<code>RG-01</code> à <code>RG-11</code>), architecture du MVP Démo (Node.js + Express + SQLite natif <code>node:sqlite</code> + Web ES6 &amp; GSAP) et cible de production (Angular / React, Java Spring Boot, PostgreSQL), stratégie de tests automatisés (16/16 assertions) et conception UML 2.5 sous draw.io.
      </div>
      <div class="meta-grid">
        <div class="meta-box">
          <span class="meta-label">Réalisé par</span>
          <span class="meta-val">Firas Ben Yacoub</span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Encadrante académique</span>
          <span class="meta-val">Madame Nihel Sahli</span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Version &amp; Date</span>
          <span class="meta-val">Version 2.0 &middot; Décembre 2026</span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Vérification &amp; Recette</span>
          <span class="meta-val">16 / 16 Tests E2E PASS &middot; 0 Audit Findings</span>
        </div>
      </div>
    </div>
    <div class="cover-foot">
      <span>StagePilot &middot; Conception &amp; Réalisation MVP</span>
      <span>Réf. Document : SP-CDC-2026-V2</span>
    </div>
  </section>

  <section class="toc-page">
    <h1 class="toc-title">Table des Matières</h1>
    <ol class="toc-list">
      {toc_items}
    </ol>
  </section>

  <main>
    {body_html}
  </main>

</body>
</html>
"""


def generate_pdf():
    md_text = MD_PATH.read_text(encoding="utf-8")
    toc, body_html = md_to_html_sections(md_text)
    full_html = build_full_html(toc, body_html)

    header_tpl = (
        '<div style="width:100%;font-size:8px;color:#64748B;font-family:Segoe UI,Arial,sans-serif;'
        'padding:0 16mm;display:flex;justify-content:space-between;border-bottom:0.5px solid #E2DDD5;padding-bottom:3px;">'
        '<span>StagePilot &middot; Cahier des Charges (v2.0)</span>'
        '<span>Atelier Projet d\'Intégration</span></div>'
    )
    footer_tpl = (
        '<div style="width:100%;font-size:8px;color:#64748B;font-family:Segoe UI,Arial,sans-serif;'
        'padding:0 16mm;display:flex;justify-content:space-between;border-top:0.5px solid #E2DDD5;padding-top:3px;">'
        '<span>Firas Ben Yacoub &middot; Encadrante : Madame Nihel Sahli</span>'
        '<span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'
    )

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.set_content(full_html, wait_until="load")
        page.pdf(
            path=str(PDF_PATH),
            format="A4",
            print_background=True,
            display_header_footer=True,
            header_template=header_tpl,
            footer_template=footer_tpl,
            margin={"top": "20mm", "bottom": "18mm", "left": "16mm", "right": "16mm"},
        )
        browser.close()

    print(f"Generated PDF: {PDF_PATH} ({PDF_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    generate_pdf()
