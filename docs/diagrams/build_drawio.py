"""Generate editable draw.io (.drawio) UML 2.5 diagrams and crisp 2x PNG exports.

Each diagram is serialized as valid draw.io <mxfile> XML and rendered to PNG from
the exact mxCell geometry and waypoints via SVG + Playwright Chromium.
"""

from __future__ import annotations

import html
import pathlib
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from playwright.sync_api import sync_playwright

OUT_DIR = pathlib.Path(__file__).resolve().parent


@dataclass
class Box:
    id: str
    kind: str  # class, enum, actor, boundary, usecase, lifeline, state, init, final, frame, note
    x: float
    y: float
    w: float
    h: float
    title: str
    attrs: list[str] = field(default_factory=list)
    methods: list[str] = field(default_factory=list)
    fill: str = "#FFFFFF"
    stroke: str = "#1D4ED8"
    header_fill: str = "#EFF6FF"
    header_color: str = "#1E3A8A"
    stroke_width: float = 1.5
    dashed: bool = False
    sublabel: str = ""
    activations: list[tuple[float, float]] = field(default_factory=list)


@dataclass
class EdgeLabel:
    text: str
    x: float
    y: float
    align: str = "center"


@dataclass
class Edge:
    id: str
    source: str | None
    target: str | None
    points: list[tuple[float, float]]
    stroke: str = "#1D4ED8"
    dashed: bool = False
    arrow_end: str = "open"  # none, open, hollow_triangle, filled_triangle
    arrow_start: str = "none"
    labels: list[EdgeLabel] = field(default_factory=list)
    stroke_width: float = 1.5


@dataclass
class DiagramSpec:
    name: str
    filename: str
    title: str
    width: int
    height: int
    boxes: list[Box]
    edges: list[Edge]
    dividers: list[tuple[float, str]] = field(default_factory=list)


def _mx_style_for_box(b: Box) -> str:
    if b.kind in ("class", "enum"):
        return (
            f"swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;"
            f"horizontal=1;startSize=34;horizontalStack=0;resizeParent=1;resizeParentMax=0;"
            f"resizeLast=0;collapsible=0;marginBottom=0;rounded=1;arcSize=6;"
            f"fillColor={b.fill};strokeColor={b.stroke};strokeWidth={b.stroke_width};"
            f"swimlaneFillColor={b.fill};fontColor={b.header_color};fontFamily=Helvetica;fontSize=13;"
        )
    if b.kind == "actor":
        return (
            f"shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;"
            f"outlineConnect=0;fillColor={b.fill};strokeColor={b.stroke};strokeWidth=1.8;"
            f"fontColor=#141820;fontFamily=Helvetica;fontSize=12;fontStyle=1;"
        )
    if b.kind == "boundary":
        return (
            f"rounded=1;arcSize=4;whiteSpace=wrap;html=1;verticalAlign=top;align=center;"
            f"fontStyle=1;fontSize=14;fontFamily=Helvetica;fillColor={b.fill};"
            f"strokeColor={b.stroke};strokeWidth=1.8;fontColor={b.header_color};spacingTop=8;"
        )
    if b.kind == "usecase":
        return (
            f"ellipse;whiteSpace=wrap;html=1;fillColor={b.fill};strokeColor={b.stroke};"
            f"strokeWidth={b.stroke_width};fontColor=#141820;fontFamily=Helvetica;fontSize=12;"
        )
    if b.kind == "lifeline":
        return (
            f"shape=umlLifeline;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;"
            f"container=1;collapsible=0;recursiveResize=0;outlineConnect=0;rounded=1;"
            f"fillColor={b.fill};strokeColor={b.stroke};strokeWidth={b.stroke_width};"
            f"fontColor={b.header_color};fontFamily=Helvetica;fontSize=12;fontStyle=1;size=44;"
        )
    if b.kind == "frame":
        return (
            f"shape=umlFrame;whiteSpace=wrap;html=1;width=120;height=26;boundedLbl=1;"
            f"verticalAlign=top;align=left;spacingLeft=6;fillColor={b.fill};"
            f"strokeColor={b.stroke};strokeWidth=1.4;fontColor={b.header_color};"
            f"fontFamily=Helvetica;fontSize=11;fontStyle=1;"
        )
    if b.kind == "state":
        return (
            f"rounded=1;arcSize=18;whiteSpace=wrap;html=1;verticalAlign=top;align=center;"
            f"fillColor={b.fill};strokeColor={b.stroke};strokeWidth={b.stroke_width};"
            f"fontColor={b.header_color};fontFamily=Helvetica;fontSize=12;"
        )
    if b.kind == "init":
        return "ellipse;html=1;shape=startState;fillColor=#141820;strokeColor=#141820;"
    if b.kind == "final":
        return "ellipse;html=1;shape=endState;fillColor=#141820;strokeColor=#141820;"
    return f"rounded=1;whiteSpace=wrap;html=1;fillColor={b.fill};strokeColor={b.stroke};"


def _mx_style_for_edge(e: Edge) -> str:
    dash = "dashed=1;dashPattern=6 4;" if e.dashed else ""
    end_map = {
        "none": "endArrow=none;endFill=0;",
        "open": "endArrow=open;endFill=0;endSize=10;",
        "filled_triangle": "endArrow=block;endFill=1;endSize=9;",
        "hollow_triangle": "endArrow=block;endFill=0;endSize=10;",
    }
    return (
        f"edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;"
        f"html=1;{dash}{end_map.get(e.arrow_end, 'endArrow=open;')}"
        f"strokeColor={e.stroke};strokeWidth={e.stroke_width};fontFamily=Helvetica;fontSize=11;"
    )


def write_drawio_xml(spec: DiagramSpec) -> pathlib.Path:
    mxfile = ET.Element("mxfile", host="app.diagrams.net", agent="StagePilot-UML/2.5", version="24.7.0")
    diagram = ET.SubElement(mxfile, "diagram", id=spec.name, name=spec.name)
    model = ET.SubElement(
        diagram,
        "mxGraphModel",
        dx="1200",
        dy="900",
        grid="1",
        gridSize="10",
        guides="1",
        tooltips="1",
        connect="1",
        arrows="1",
        fold="1",
        page="1",
        pageScale="1",
        pageWidth=str(spec.width),
        pageHeight=str(spec.height),
        math="0",
        shadow="0",
    )
    root = ET.SubElement(model, "root")
    ET.SubElement(root, "mxCell", id="0")
    ET.SubElement(root, "mxCell", id="1", parent="0")

    # Diagram title cell
    tcell = ET.SubElement(
        root,
        "mxCell",
        id="diagram_title",
        value=spec.title,
        style="text;html=1;align=center;verticalAlign=middle;resizable=0;points=[];autosize=1;strokeColor=none;fillColor=none;fontSize=18;fontStyle=1;fontFamily=Helvetica;fontColor=#141820;",
        vertex="1",
        parent="1",
    )
    ET.SubElement(tcell, "mxGeometry", x=str(spec.width // 2 - 320), y="12", width="640", height="32", **{"as": "geometry"})

    for b in spec.boxes:
        val = b.title
        if b.kind == "enum":
            val = f"<<enumeration>>\n{b.title}"
        elif b.kind == "state" and b.sublabel:
            val = f"<b>{html.escape(b.title)}</b><hr/>{html.escape(b.sublabel)}"

        cell = ET.SubElement(
            root,
            "mxCell",
            id=b.id,
            value=val,
            style=_mx_style_for_box(b),
            vertex="1",
            parent="1",
        )
        ET.SubElement(
            cell,
            "mxGeometry",
            x=str(int(b.x)),
            y=str(int(b.y)),
            width=str(int(b.w)),
            height=str(int(b.h)),
            **{"as": "geometry"},
        )

        if b.kind in ("class", "enum"):
            y_cursor = 34
            attr_h = max(24, len(b.attrs) * 20 + 10)
            attr_text = "\n".join(b.attrs)
            acell = ET.SubElement(
                root,
                "mxCell",
                id=f"{b.id}_attrs",
                value=attr_text,
                style="text;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=8;spacingRight=8;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;fontFamily=Helvetica;fontSize=11;fontColor=#141820;",
                vertex="1",
                parent=b.id,
            )
            ET.SubElement(acell, "mxGeometry", y=str(y_cursor), width=str(int(b.w)), height=str(attr_h), **{"as": "geometry"})
            y_cursor += attr_h
            if b.methods:
                line = ET.SubElement(
                    root,
                    "mxCell",
                    id=f"{b.id}_sep",
                    value="",
                    style=f"line;strokeWidth=1;fillColor=none;align=left;verticalAlign=middle;spacingTop=-1;spacingLeft=3;spacingRight=3;rotatable=0;labelPosition=right;points=[];portConstraint=eastwest;strokeColor={b.stroke};",
                    vertex="1",
                    parent=b.id,
                )
                ET.SubElement(line, "mxGeometry", y=str(y_cursor), width=str(int(b.w)), height="8", **{"as": "geometry"})
                y_cursor += 8
                meth_h = max(26, len(b.methods) * 20 + 10)
                mcell = ET.SubElement(
                    root,
                    "mxCell",
                    id=f"{b.id}_methods",
                    value="\n".join(b.methods),
                    style="text;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=8;spacingRight=8;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;fontFamily=Helvetica;fontSize=11;fontColor=#1E3A8A;",
                    vertex="1",
                    parent=b.id,
                )
                ET.SubElement(mcell, "mxGeometry", y=str(y_cursor), width=str(int(b.w)), height=str(meth_h), **{"as": "geometry"})

    for e in spec.edges:
        main_label = e.labels[0].text if e.labels else ""
        attrs = {
            "id": e.id,
            "value": main_label,
            "style": _mx_style_for_edge(e),
            "edge": "1",
            "parent": "1",
        }
        if e.source:
            attrs["source"] = e.source
        if e.target:
            attrs["target"] = e.target
        ecell = ET.SubElement(root, "mxCell", **attrs)
        geom = ET.SubElement(ecell, "mxGeometry", relative="1", **{"as": "geometry"})
        if len(e.points) >= 2:
            ET.SubElement(geom, "mxPoint", x=str(int(e.points[0][0])), y=str(int(e.points[0][1])), **{"as": "sourcePoint"})
            ET.SubElement(geom, "mxPoint", x=str(int(e.points[-1][0])), y=str(int(e.points[-1][1])), **{"as": "targetPoint"})
            if len(e.points) > 2:
                arr = ET.SubElement(geom, "Array", **{"as": "points"})
                for px, py in e.points[1:-1]:
                    ET.SubElement(arr, "mxPoint", x=str(int(px)), y=str(int(py)))

        for idx, lbl in enumerate(e.labels[1:], start=1):
            lcell = ET.SubElement(
                root,
                "mxCell",
                id=f"{e.id}_lbl_{idx}",
                value=lbl.text,
                style="edgeLabel;html=1;align=center;verticalAlign=middle;resizable=0;points=[];fontSize=11;fontFamily=Helvetica;fontColor=#141820;labelBackgroundColor=#FFFFFF;",
                vertex="1",
                connectable="0",
                parent=e.id,
            )
            ET.SubElement(lcell, "mxGeometry", x=str(int(lbl.x)), y=str(int(lbl.y)), relative="0", **{"as": "geometry"})

    ET.indent(mxfile, space="  ")
    out_path = OUT_DIR / f"{spec.filename}.drawio"
    ET.ElementTree(mxfile).write(out_path, encoding="utf-8", xml_declaration=True)
    return out_path


def _svg_text_lines(lines: list[str], x: float, y: float, size: float, color: str, weight: str = "normal", anchor: str = "start", line_h: float = 17, underline: bool = False) -> str:
    out = []
    for i, line in enumerate(lines):
        esc = html.escape(line)
        dec = ' text-decoration="underline"' if underline or line.startswith("+ {static}") else ""
        out.append(
            f'<text x="{x}" y="{y + i * line_h}" font-family="Inter, Segoe UI, Arial, sans-serif" '
            f'font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="{anchor}"{dec}>{esc}</text>'
        )
    return "\n".join(out)


def _draw_rounded_ortho_path(pts: list[tuple[float, float]], r: float = 8.0) -> str:
    if len(pts) < 2:
        return ""
    if len(pts) == 2:
        return f"M {pts[0][0]} {pts[0][1]} L {pts[1][0]} {pts[1][1]}"
    d = [f"M {pts[0][0]} {pts[0][1]}"]
    for i in range(1, len(pts) - 1):
        p_prev, p_cur, p_next = pts[i - 1], pts[i], pts[i + 1]
        v1x, v1y = p_cur[0] - p_prev[0], p_cur[1] - p_prev[1]
        v2x, v2y = p_next[0] - p_cur[0], p_next[1] - p_cur[1]
        l1 = (v1x**2 + v1y**2) ** 0.5
        l2 = (v2x**2 + v2y**2) ** 0.5
        if l1 < 1 or l2 < 1:
            d.append(f"L {p_cur[0]} {p_cur[1]}")
            continue
        rad = min(r, l1 / 2, l2 / 2)
        p1x = p_cur[0] - (v1x / l1) * rad
        p1y = p_cur[1] - (v1y / l1) * rad
        p2x = p_cur[0] + (v2x / l2) * rad
        p2y = p_cur[1] + (v2y / l2) * rad
        d.append(f"L {p1x:.1f} {p1y:.1f} Q {p_cur[0]:.1f} {p_cur[1]:.1f} {p2x:.1f} {p2y:.1f}")
    d.append(f"L {pts[-1][0]} {pts[-1][1]}")
    return " ".join(d)


def _draw_actor(cx: float, y: float, label: str, stroke: str = "#1D4ED8", fill: str = "#DAE8FC") -> str:
    head = f'<circle cx="{cx}" cy="{y + 13}" r="11" fill="{fill}" stroke="{stroke}" stroke-width="2"/>'
    body = (
        f'<line x1="{cx}" y1="{y + 24}" x2="{cx}" y2="{y + 52}" stroke="{stroke}" stroke-width="2"/>'
        f'<line x1="{cx - 18}" y1="{y + 34}" x2="{cx + 18}" y2="{y + 34}" stroke="{stroke}" stroke-width="2"/>'
        f'<line x1="{cx}" y1="{y + 52}" x2="{cx - 14}" y2="{y + 72}" stroke="{stroke}" stroke-width="2"/>'
        f'<line x1="{cx}" y1="{y + 52}" x2="{cx + 14}" y2="{y + 72}" stroke="{stroke}" stroke-width="2"/>'
    )
    txt = _svg_text_lines(label.split("\n"), cx, y + 90, 12.5, "#141820", "bold", "middle", 16)
    return head + body + txt


def build_svg(spec: DiagramSpec) -> str:
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{spec.width}" height="{spec.height}" viewBox="0 0 {spec.width} {spec.height}">',
        '<defs>',
        '<filter id="cardShadow" x="-4%" y="-4%" width="108%" height="110%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#141820" flood-opacity="0.06"/></filter>',
        '<marker id="arrowOpenBlue" markerWidth="11" markerHeight="11" refX="9.5" refY="5.5" orient="auto"><path d="M 1 1.5 L 9.5 5.5 L 1 9.5" fill="none" stroke="#1D4ED8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>',
        '<marker id="arrowOpenSlate" markerWidth="11" markerHeight="11" refX="9.5" refY="5.5" orient="auto"><path d="M 1 1.5 L 9.5 5.5 L 1 9.5" fill="none" stroke="#475569" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>',
        '<marker id="arrowFilledBlue" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path d="M 0 1 L 9 5 L 0 9 z" fill="#1D4ED8"/></marker>',
        '<marker id="arrowFilledEmerald" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path d="M 0 1 L 9 5 L 0 9 z" fill="#065F46"/></marker>',
        '<marker id="arrowFilledCrimson" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path d="M 0 1 L 9 5 L 0 9 z" fill="#9F1239"/></marker>',
        '<marker id="arrowHollowTriangle" markerWidth="13" markerHeight="13" refX="11" refY="6.5" orient="auto"><path d="M 1 1.5 L 11 6.5 L 1 11.5 z" fill="#FFFFFF" stroke="#1E3A8A" stroke-width="1.6" stroke-linejoin="round"/></marker>',
        '</defs>',
        f'<rect width="{spec.width}" height="{spec.height}" fill="#FFFFFF"/>',
        f'<text x="{spec.width / 2}" y="34" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="18" font-weight="700" fill="#141820" text-anchor="middle">{html.escape(spec.title)}</text>',
    ]

    # Phase dividers (for sequence diagram)
    for dy, dlabel in spec.dividers:
        parts.append(f'<line x1="36" y1="{dy}" x2="{spec.width - 36}" y2="{dy}" stroke="#CBD5E1" stroke-width="1.2"/>')
        pw = len(dlabel) * 7.6 + 28
        parts.append(f'<rect x="{(spec.width - pw) / 2}" y="{dy - 12}" width="{pw}" height="24" rx="12" fill="#EFF6FF" stroke="#93C5FD" stroke-width="1"/>')
        parts.append(f'<text x="{spec.width / 2}" y="{dy + 4}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700" fill="#1E3A8A" text-anchor="middle">{html.escape(dlabel)}</text>')

    # Frames & boundaries first (background layers)
    for b in spec.boxes:
        if b.kind == "boundary":
            parts.append(
                f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" rx="8" fill="{b.fill}" stroke="{b.stroke}" stroke-width="1.8"/>'
                f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="34" rx="8" fill="#EFF6FF"/>'
                f'<line x1="{b.x}" y1="{b.y + 34}" x2="{b.x + b.w}" y2="{b.y + 34}" stroke="{b.stroke}" stroke-width="1.2"/>'
                f'<text x="{b.x + b.w / 2}" y="{b.y + 22}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="700" fill="{b.header_color}" text-anchor="middle">{html.escape(b.title)}</text>'
            )
        elif b.kind == "frame":
            parts.append(f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" rx="5" fill="{b.fill}" stroke="{b.stroke}" stroke-width="1.3"/>')

    # Lifelines (sequence diagram vertical dashed lines + activation bars)
    for b in spec.boxes:
        if b.kind == "lifeline":
            cx = b.x + b.w / 2
            parts.append(f'<line x1="{cx}" y1="{b.y + 48}" x2="{cx}" y2="{b.y + b.h}" stroke="#94A3B8" stroke-width="1.4" stroke-dasharray="6 4"/>')
            if b.sublabel == "actor":
                parts.append(_draw_actor(cx, b.y - 24, b.title, stroke=b.stroke, fill=b.fill))
            elif b.sublabel == "database":
                parts.append(
                    f'<path d="M {b.x} {b.y + 10} C {b.x} {b.y} {b.x + b.w} {b.y} {b.x + b.w} {b.y + 10} '
                    f'L {b.x + b.w} {b.y + 42} C {b.x + b.w} {b.y + 52} {b.x} {b.y + 52} {b.x} {b.y + 42} Z" '
                    f'fill="{b.fill}" stroke="{b.stroke}" stroke-width="1.6" filter="url(#cardShadow)"/>'
                    f'<path d="M {b.x} {b.y + 10} C {b.x} {b.y + 19} {b.x + b.w} {b.y + 19} {b.x + b.w} {b.y + 10}" fill="none" stroke="{b.stroke}" stroke-width="1.4"/>'
                )
                parts.append(_svg_text_lines(b.title.split("\n"), cx, b.y + 28, 11.5, b.header_color, "700", "middle", 14))
            else:
                parts.append(f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="48" rx="6" fill="{b.fill}" stroke="{b.stroke}" stroke-width="1.6" filter="url(#cardShadow)"/>')
                lines = b.title.split("\n")
                start_y = b.y + (20 if len(lines) > 1 else 28)
                parts.append(_svg_text_lines(lines, cx, start_y, 12, b.header_color, "700", "middle", 15))
            for ay1, ay2 in b.activations:
                parts.append(f'<rect x="{cx - 6}" y="{ay1}" width="12" height="{ay2 - ay1}" rx="2" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.2"/>')

    # Foreground node shapes & frame header badges (above lifelines)
    for b in spec.boxes:
        if b.kind == "frame":
            tag_w = max(64, len(b.title) * 8.2 + 24)
            parts.append(f'<path d="M {b.x} {b.y} L {b.x + tag_w} {b.y} L {b.x + tag_w} {b.y + 18} L {b.x + tag_w - 10} {b.y + 25} L {b.x} {b.y + 25} Z" fill="#EFF6FF" stroke="{b.stroke}" stroke-width="1.2"/>')
            parts.append(f'<text x="{b.x + 10}" y="{b.y + 17}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" fill="{b.header_color}">{html.escape(b.title)}</text>')
            if b.sublabel:
                sw = len(b.sublabel) * 6.3 + 14
                parts.append(f'<rect x="{b.x + tag_w + 6}" y="{b.y + 4}" width="{sw:.1f}" height="18" rx="3" fill="#FFFFFF" fill-opacity="0.96"/>')
                parts.append(f'<text x="{b.x + tag_w + 12}" y="{b.y + 17}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11" font-weight="600" fill="#334155">{html.escape(b.sublabel)}</text>')
        elif b.kind in ("class", "enum"):
            hdr_h = 44 if b.kind == "enum" else 34
            parts.append(f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" rx="7" fill="{b.fill}" stroke="{b.stroke}" stroke-width="{b.stroke_width}" filter="url(#cardShadow)"/>')
            parts.append(f'<path d="M {b.x} {b.y + 7} Q {b.x} {b.y} {b.x + 7} {b.y} L {b.x + b.w - 7} {b.y} Q {b.x + b.w} {b.y} {b.x + b.w} {b.y + 7} L {b.x + b.w} {b.y + hdr_h} L {b.x} {b.y + hdr_h} Z" fill="{b.header_fill}"/>')
            parts.append(f'<line x1="{b.x}" y1="{b.y + hdr_h}" x2="{b.x + b.w}" y2="{b.y + hdr_h}" stroke="{b.stroke}" stroke-width="1.2"/>')
            if b.kind == "enum":
                parts.append(f'<text x="{b.x + b.w / 2}" y="{b.y + 16}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10.5" fill="#475569" text-anchor="middle">&lt;&lt;enumeration&gt;&gt;</text>')
                parts.append(f'<text x="{b.x + b.w / 2}" y="{b.y + 34}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="{b.header_color}" text-anchor="middle">{html.escape(b.title)}</text>')
            else:
                parts.append(f'<text x="{b.x + b.w / 2}" y="{b.y + 22}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="700" fill="{b.header_color}" text-anchor="middle">{html.escape(b.title)}</text>')
            cy = b.y + hdr_h + 18
            if b.attrs:
                parts.append(_svg_text_lines(b.attrs, b.x + 12, cy, 11.5, "#141820", "400", "start", 18))
                cy += len(b.attrs) * 18 + 6
            if b.methods:
                parts.append(f'<line x1="{b.x}" y1="{cy - 8}" x2="{b.x + b.w}" y2="{cy - 8}" stroke="{b.stroke}" stroke-width="1"/>')
                cy += 10
                parts.append(_svg_text_lines(b.methods, b.x + 12, cy, 11.5, "#1E3A8A", "500", "start", 18))
        elif b.kind == "actor":
            parts.append(_draw_actor(b.x + b.w / 2, b.y, b.title, stroke=b.stroke, fill=b.fill))
        elif b.kind == "usecase":
            cx, cy = b.x + b.w / 2, b.y + b.h / 2
            parts.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{b.w / 2}" ry="{b.h / 2}" fill="{b.fill}" stroke="{b.stroke}" stroke-width="{b.stroke_width}" filter="url(#cardShadow)"/>')
            lines = b.title.split("\n")
            y0 = cy - (len(lines) - 1) * 8 + 4
            parts.append(_svg_text_lines(lines, cx, y0, 12, "#141820", "600", "middle", 16))
        elif b.kind == "state":
            parts.append(f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" rx="12" fill="{b.fill}" stroke="{b.stroke}" stroke-width="{b.stroke_width}" filter="url(#cardShadow)"/>')
            parts.append(f'<text x="{b.x + b.w / 2}" y="{b.y + 23}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="{b.header_color}" text-anchor="middle">{html.escape(b.title)}</text>')
            if b.sublabel:
                parts.append(f'<line x1="{b.x}" y1="{b.y + 33}" x2="{b.x + b.w}" y2="{b.y + 33}" stroke="{b.stroke}" stroke-width="1"/>')
                parts.append(_svg_text_lines(b.sublabel.split("\n"), b.x + b.w / 2, b.y + 51, 11, "#334155", "400", "middle", 15))
        elif b.kind == "init":
            cx, cy = b.x + b.w / 2, b.y + b.h / 2
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="{b.w / 2}" fill="#141820"/>')
        elif b.kind == "final":
            cx, cy = b.x + b.w / 2, b.y + b.h / 2
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="{b.w / 2}" fill="#FFFFFF" stroke="#141820" stroke-width="2"/>')
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="{b.w / 2 - 5}" fill="#141820"/>')

    # Edges & white-pill labels
    for e in spec.edges:
        d = _draw_rounded_ortho_path(e.points, r=8.0)
        dash = ' stroke-dasharray="6 4"' if e.dashed else ""
        marker = ""
        if e.arrow_end == "open":
            marker = ' marker-end="url(#arrowOpenSlate)"' if e.stroke == "#475569" else ' marker-end="url(#arrowOpenBlue)"'
        elif e.arrow_end == "hollow_triangle":
            marker = ' marker-end="url(#arrowHollowTriangle)"'
        elif e.arrow_end == "filled_triangle":
            if e.stroke == "#065F46":
                marker = ' marker-end="url(#arrowFilledEmerald)"'
            elif e.stroke == "#9F1239":
                marker = ' marker-end="url(#arrowFilledCrimson)"'
            else:
                marker = ' marker-end="url(#arrowFilledBlue)"'
        parts.append(f'<path d="{d}" fill="none" stroke="{e.stroke}" stroke-width="{e.stroke_width}"{dash}{marker}/>')

        for lbl in e.labels:
            lines = lbl.text.split("\n")
            max_len = max(len(l) for l in lines)
            pw = max_len * 6.4 + 12
            ph = len(lines) * 14 + 6
            px = lbl.x - (pw / 2 if lbl.align == "center" else (0 if lbl.align == "start" else pw))
            py = lbl.y - ph / 2
            parts.append(f'<rect x="{px:.1f}" y="{py:.1f}" width="{pw:.1f}" height="{ph:.1f}" rx="4" fill="#FFFFFF" fill-opacity="0.94"/>')
            parts.append(_svg_text_lines(lines, lbl.x, py + 13, 11, "#141820", "500", "middle" if lbl.align == "center" else lbl.align, 14))

    parts.append("</svg>")
    return "\n".join(parts)


# =============================================================================
# 1. DIAGRAMME DE CLASSES UML 2.5
# =============================================================================
def spec_classes() -> DiagramSpec:
    boxes = [
        # Enumerations
        Box("E_ROLE", "enum", 40, 56, 225, 108, "RoleUtilisateur", ["ETUDIANT", "RESPONSABLE"], fill="#F8FAFC", stroke="#64748B", header_fill="#E2E8F0", header_color="#1E293B"),
        Box("E_TYPE", "enum", 295, 56, 245, 126, "TypeStage", ["PFE", "PERFECTIONNEMENT", "INITIATION"], fill="#F8FAFC", stroke="#64748B", header_fill="#E2E8F0", header_color="#1E293B"),
        Box("E_STAT_SUJ", "enum", 570, 56, 220, 108, "StatutSujet", ["OUVERT", "CLOTURE"], fill="#F8FAFC", stroke="#64748B", header_fill="#E2E8F0", header_color="#1E293B"),
        Box("E_STAT_DEM", "enum", 820, 56, 255, 162, "StatutDemande", ["SOUMISE", "EN_EXAMEN", "ACCEPTEE", "REFUSEE", "RETIREE"], fill="#F8FAFC", stroke="#64748B", header_fill="#E2E8F0", header_color="#1E293B"),
        Box("E_STAT_CONV", "enum", 1105, 56, 250, 126, "StatutConvention", ["A_EDITER", "SIGNEE_PARTIES", "VALIDEE"], fill="#F8FAFC", stroke="#64748B", header_fill="#E2E8F0", header_color="#1E293B"),
        Box("E_NOTIF", "enum", 1385, 56, 315, 126, "TypeNotification", ["INFO", "SUCCES", "ALERTE"], fill="#F8FAFC", stroke="#64748B", header_fill="#E2E8F0", header_color="#1E293B"),

        # Row 1 : Organisations, Classe mere Utilisateur, Audit & Notifications
        Box(
            "Entreprise", "class", 40, 265, 340, 180, "Entreprise",
            ["- id : int", "- raisonSociale : String", "- secteur : String", "- ville : String", "- contactEmail : String"],
            ["+ getResume() : String"],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),
        Box(
            "Utilisateur", "class", 550, 265, 390, 210, "Utilisateur",
            [
                "- id : int", "- nomComplet : String", "- email : String",
                "- motDePasseHash : String", "- role : RoleUtilisateur", "- dateCreation : DateTime"
            ],
            [
                "+ verifierMotDePasse(mdp : String) : boolean",
                "+ estResponsable() : boolean"
            ],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),
        Box(
            "JournalAudit", "class", 1040, 265, 345, 210, "JournalAudit",
            [
                "- id : int", "- acteurNom : String", "- action : String", "- entite : String",
                "- entiteId : String", "- details : String", "- horodatage : DateTime"
            ],
            ["+ {static} tracer(acteur, action, details) : void"],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),
        Box(
            "Notification", "class", 1425, 265, 275, 210, "Notification",
            [
                "- id : int", "- titre : String", "- message : String",
                "- type : TypeNotification", "- lue : boolean", "- dateCreation : DateTime"
            ],
            ["+ marquerLue() : void"],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),

        # Row 2 : Sous-classes specialisant Utilisateur (Generalisation UML)
        Box(
            "ResponsableStage", "class", 480, 530, 310, 168, "ResponsableStage",
            ["- departement : String", "- organisme : String"],
            [
                "+ statuerDemande(id, decision, motif) : void",
                "+ basculerStatutSujet(id, statut) : void",
                "+ exporterDemandesCsv() : String"
            ],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),
        Box(
            "Etudiant", "class", 825, 530, 305, 168, "Etudiant",
            ["- matricule : String", "- filiere : String", "- competences : List<String>"],
            [
                "+ soumettreDemande(sujetId, motif) : DemandeStage",
                "+ retirerDemande(id) : void",
                "+ majCompetences(tags : List<String>) : void"
            ],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),

        # Row 3 : Offres, Candidatures, Affectation Stage (RG-11) & Convention
        Box(
            "SujetStage", "class", 40, 645, 355, 376, "SujetStage",
            [
                "- id : int", "- code : String", "- titre : String", "- description : String",
                "- typeStage : TypeStage", "- filiereCible : String", "- dureeSemaines : int",
                "- lieu : String", "- competencesRequises : List<String>",
                "- placesTotal : int", "- placesRestantes : int", "- dateCloture : Date", "- statut : StatutSujet"
            ],
            [
                "+ estDisponible() : boolean",
                "+ decrementerPlaces() : void",
                "+ basculerStatutSujet(statut : StatutSujet) : void",
                "+ calculerCompatibilite(comp : List<String>) : int"
            ],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),
        Box(
            "DemandeStage", "class", 465, 745, 385, 360, "DemandeStage",
            [
                "- id : int", "- reference : String", "- statut : StatutDemande",
                "- lettreMotivation : String", "- lienCv : String [0..1]",
                "- scoreMatch : int", "- totalCriteres : int",
                "- commentaireDecision : String [0..1]",
                "- dateSoumission : DateTime", "- dateDecision : DateTime [0..1]"
            ],
            [
                "+ soumettre() : void",
                "+ marquerEnExamen() : void",
                "+ accepter(motif : String) : Stage",
                "+ refuser(motif : String) : void",
                "+ retirer() : void",
                "+ autoRetirerRG11() : void"
            ],
            fill="#EFF6FF", stroke="#1D4ED8", header_fill="#DAE8FC", header_color="#1E40AF", stroke_width=2.2
        ),
        Box(
            "Stage", "class", 925, 745, 345, 232, "Stage",
            [
                "- id : int", "- referenceStage : String", "- sujetRetenu : String",
                "- typeStage : TypeStage", "- dateAffectation : DateTime",
                "- dateDebut : Date [P2]", "- dateFin : Date [P2]"
            ],
            [
                "+ verifierUniciteRG11() : boolean",
                "+ genererPreConvention() : Convention"
            ],
            fill="#EFF6FF", stroke="#1D4ED8", header_fill="#DAE8FC", header_color="#1E40AF", stroke_width=2.0
        ),
        Box(
            "Convention", "class", 1350, 745, 350, 210, "Convention",
            [
                "- id : int", "- referenceAccord : String",
                "- statut : StatutConvention", "- dateEdition : DateTime",
                "- dateSignature : DateTime [0..1]", "- urlDocumentPdf : String [0..1]"
            ],
            [
                "+ editerAttestationPDF() : Document",
                "+ validerSignatures() : void [P2]"
            ],
            fill="#FFFFFF", stroke="#1D4ED8", header_fill="#EFF6FF", header_color="#1E3A8A"
        ),

        # Row 4 : Extensions P2 (Suivi & Soutenance)
        Box(
            "SuiviStage", "class", 925, 1030, 345, 160, "SuiviStage [P2]",
            [
                "- id : int", "- dateSuivi : DateTime",
                "- observation : String", "- etatAvancement : String"
            ],
            ["+ enregistrerVisite() : void"],
            fill="#F8FAFC", stroke="#475569", header_fill="#E2E8F0", header_color="#1E293B"
        ),
        Box(
            "RapportEvaluation", "class", 1350, 1030, 350, 190, "RapportEvaluation [P2]",
            [
                "- id : int", "- titreRapport : String",
                "- fichierPdf : String", "- dateDepot : DateTime",
                "- noteJury : float [0..1]"
            ],
            [
                "+ deposerRapport() : void",
                "+ evaluerSoutenance(note : float) : void"
            ],
            fill="#F8FAFC", stroke="#475569", header_fill="#E2E8F0", header_color="#1E293B"
        ),
    ]

    edges = [
        # Heritage / Generalisation (hollow_triangle vers Utilisateur)
        Edge(
            "inh_resp", "ResponsableStage", "Utilisateur",
            [(635, 530), (635, 502), (710, 502), (710, 475)],
            arrow_end="hollow_triangle", stroke="#1E3A8A"
        ),
        Edge(
            "inh_etu", "Etudiant", "Utilisateur",
            [(975, 530), (975, 502), (790, 502), (790, 475)],
            arrow_end="hollow_triangle", stroke="#1E3A8A"
        ),

        # Entreprise -> SujetStage
        Edge(
            "rel_ent_suj", "Entreprise", "SujetStage",
            [(210, 445), (210, 645)], arrow_end="none",
            labels=[
                EdgeLabel("propose", 210, 545),
                EdgeLabel("1  -entreprise", 262, 464),
                EdgeLabel("0..*  -sujets", 258, 626),
            ]
        ),

        # ResponsableStage -> SujetStage (couloir libre 395..480)
        Edge(
            "rel_resp_suj", "ResponsableStage", "SujetStage",
            [(480, 668), (395, 668)], arrow_end="none",
            labels=[
                EdgeLabel("supervise\n1 -> 0..*", 437, 638),
            ]
        ),

        # ResponsableStage -> DemandeStage
        Edge(
            "rel_resp_dem", "ResponsableStage", "DemandeStage",
            [(635, 698), (635, 745)], arrow_end="none",
            labels=[
                EdgeLabel("evalue", 602, 722),
                EdgeLabel("1", 650, 708),
                EdgeLabel("0..*", 652, 734),
            ]
        ),

        # SujetStage -> DemandeStage
        Edge(
            "rel_suj_dem", "SujetStage", "DemandeStage",
            [(395, 895), (465, 895)], arrow_end="none",
            labels=[
                EdgeLabel("recoit", 430, 875),
                EdgeLabel("1", 408, 912),
                EdgeLabel("0..*", 450, 912),
            ]
        ),

        # Etudiant -> DemandeStage
        Edge(
            "rel_etu_dem", "Etudiant", "DemandeStage",
            [(835, 698), (835, 745)], arrow_end="none",
            labels=[
                EdgeLabel("soumet", 800, 722),
                EdgeLabel("1", 850, 708),
                EdgeLabel("0..*", 854, 734),
            ]
        ),

        # Etudiant -> Stage (Unicite RG-11 : 0..1 stage valide)
        Edge(
            "rel_etu_stage", "Etudiant", "Stage",
            [(1035, 698), (1035, 745)], arrow_end="none",
            labels=[
                EdgeLabel("obtient [RG-11]", 1102, 722),
                EdgeLabel("1", 1020, 708),
                EdgeLabel("0..1", 1018, 734),
            ]
        ),

        # DemandeStage -> Stage (acceptation)
        Edge(
            "rel_dem_stage", "DemandeStage", "Stage",
            [(850, 855), (925, 855)], arrow_end="none",
            labels=[
                EdgeLabel("cree", 888, 835),
                EdgeLabel("0..1", 866, 872),
                EdgeLabel("0..1", 908, 872),
            ]
        ),

        # Stage -> Convention
        Edge(
            "rel_stage_conv", "Stage", "Convention",
            [(1270, 845), (1350, 845)], arrow_end="none",
            labels=[
                EdgeLabel("edite", 1310, 825),
                EdgeLabel("1", 1282, 862),
                EdgeLabel("0..1", 1334, 862),
            ]
        ),

        # Stage -> SuiviStage & RapportEvaluation [P2]
        Edge(
            "rel_stage_suivi", "Stage", "SuiviStage",
            [(1095, 977), (1095, 1030)], arrow_end="none", dashed=True, stroke="#475569",
            labels=[
                EdgeLabel("suit [P2]", 1058, 1004),
                EdgeLabel("1", 1110, 988),
                EdgeLabel("0..*", 1114, 1018),
            ]
        ),
        Edge(
            "rel_stage_rapp", "Stage", "RapportEvaluation",
            [(1270, 935), (1310, 935), (1310, 1115), (1350, 1115)], arrow_end="none", dashed=True, stroke="#475569",
            labels=[
                EdgeLabel("evalue [P2]", 1310, 1020),
                EdgeLabel("1", 1282, 920),
                EdgeLabel("0..1", 1334, 1132),
            ]
        ),

        # Utilisateur -> JournalAudit & Notification
        Edge(
            "rel_user_audit", "Utilisateur", "JournalAudit",
            [(940, 368), (1040, 368)], arrow_end="none",
            labels=[
                EdgeLabel("genere", 990, 348),
                EdgeLabel("0..1", 956, 384),
                EdgeLabel("0..*", 1024, 384),
            ]
        ),
        Edge(
            "rel_user_notif", "Utilisateur", "Notification",
            [(940, 290), (985, 290), (985, 240), (1560, 240), (1560, 265)], arrow_end="none",
            labels=[
                EdgeLabel("recoit (1 -> 0..*)", 1265, 240),
            ]
        ),
        Edge(
            "rel_dem_notif", "DemandeStage", "Notification",
            [(850, 775), (890, 775), (890, 702), (1735, 702), (1735, 370), (1700, 370)], arrow_end="none",
            labels=[
                EdgeLabel("declenche (0..1 -> 0..*)", 1515, 702),
            ]
        ),
    ]
    return DiagramSpec("diagramme_classes", "diagramme_classes", "Diagramme de Classes UML 2.5 - StagePilot (Modele Metier & Extensions P2)", 1780, 1255, boxes, edges)


# =============================================================================
# 2. DIAGRAMME DE CAS D'UTILISATION UML 2.5
# =============================================================================
def spec_usecases() -> DiagramSpec:
    boxes = [
        Box("ACT_ETU", "actor", 60, 260, 60, 90, "Etudiant", fill="#DAE8FC", stroke="#1D4ED8"),
        Box("ACT_RESP", "actor", 60, 710, 60, 90, "Responsable\ndes Stages", fill="#DAE8FC", stroke="#1D4ED8"),
        Box("SYS_BOX", "boundary", 220, 62, 970, 880, "Systeme StagePilot (Gestion des Stages)", fill="#FFFFFF", stroke="#1E3A8A", header_color="#1E3A8A"),

        # Col 1 : Base Use Cases
        Box("UC_SKILLS", "usecase", 290, 112, 270, 54, "Gerer ses competences", fill="#F8FAFC", stroke="#1D4ED8"),
        Box("UC_LIST", "usecase", 290, 184, 270, 56, "Consulter les sujets de stage", fill="#DAE8FC", stroke="#1D4ED8"),
        Box("UC_APPLY", "usecase", 290, 262, 270, 64, "Soumettre une demande\n(motivation & lien CV)", fill="#DAE8FC", stroke="#1D4ED8"),
        Box("UC_TRACK", "usecase", 290, 352, 270, 62, "Suivre le circuit du dossier\n(4 etapes)", fill="#F8FAFC", stroke="#1D4ED8"),
        Box("UC_WITHDRAW", "usecase", 290, 434, 270, 54, "Retirer une demande en attente", fill="#F8FAFC", stroke="#1D4ED8"),
        Box("UC_AUTH", "usecase", 290, 514, 270, 54, "S'authentifier (JWT / Role)", fill="#EFF6FF", stroke="#1E3A8A"),

        Box("UC_INBOX", "usecase", 290, 588, 270, 50, "Consulter les demandes recues\n(Boite de triage)", fill="#F8FAFC", stroke="#1D4ED8"),
        Box("UC_DECIDE", "usecase", 290, 648, 270, 58, "Statuer sur une demande\n(Examiner / Accepter / Refuser)", fill="#DAE8FC", stroke="#1D4ED8"),
        Box("UC_PUBLISH", "usecase", 290, 716, 270, 48, "Publier un nouveau sujet", fill="#F8FAFC", stroke="#1D4ED8"),
        Box("UC_TOGGLE", "usecase", 290, 774, 270, 48, "Cloturer / Reouvrir un sujet", fill="#EFF6FF", stroke="#1D4ED8"),
        Box("UC_EXPORT", "usecase", 290, 832, 270, 48, "Exporter les demandes (CSV)", fill="#EFF6FF", stroke="#1D4ED8"),
        Box("UC_AUDIT", "usecase", 290, 890, 270, 48, "Consulter le journal d'audit", fill="#F8FAFC", stroke="#1D4ED8"),

        # Col 2 : <<include>> & <<extend>> Use Cases
        Box("UC_FILT", "usecase", 780, 182, 290, 58, "Filtrer par type, filiere\nou places disponibles", fill="#FFFFFF", stroke="#475569"),
        Box("UC_RULES", "usecase", 780, 250, 290, 54, "Verifier regles RG-02 et RG-03", fill="#FFFFFF", stroke="#475569"),
        Box("UC_MATCH", "usecase", 780, 316, 290, 56, "Calculer score de compatibilite", fill="#FFFFFF", stroke="#475569"),
        Box("UC_PRINT", "usecase", 780, 386, 290, 56, "Imprimer l'accord de stage (PDF)", fill="#FFFFFF", stroke="#475569"),
        Box("UC_NOTIFY", "usecase", 780, 648, 290, 58, "Decrementer places\net notifier l'etudiant", fill="#FFFFFF", stroke="#475569"),
    ]

    edges = [
        Edge("a_etu_1", "ACT_ETU", "UC_SKILLS", [(125, 285), (290, 139)], arrow_end="none", stroke="#1D4ED8"),
        Edge("a_etu_2", "ACT_ETU", "UC_LIST", [(125, 292), (290, 212)], arrow_end="none", stroke="#1D4ED8"),
        Edge("a_etu_3", "ACT_ETU", "UC_APPLY", [(125, 300), (290, 294)], arrow_end="none", stroke="#1D4ED8"),
        Edge("a_etu_4", "ACT_ETU", "UC_TRACK", [(125, 308), (290, 383)], arrow_end="none", stroke="#1D4ED8"),
        Edge("a_etu_5", "ACT_ETU", "UC_WITHDRAW", [(125, 315), (290, 461)], arrow_end="none", stroke="#1D4ED8"),
        Edge("a_etu_6", "ACT_ETU", "UC_AUTH", [(125, 325), (290, 541)], arrow_end="none", stroke="#1D4ED8"),

        Edge("a_resp_1", "ACT_RESP", "UC_AUTH", [(125, 725), (290, 541)], arrow_end="none", stroke="#1E3A8A"),
        Edge("a_resp_2", "ACT_RESP", "UC_INBOX", [(125, 733), (290, 613)], arrow_end="none", stroke="#1E3A8A"),
        Edge("a_resp_3", "ACT_RESP", "UC_DECIDE", [(125, 741), (290, 677)], arrow_end="none", stroke="#1E3A8A"),
        Edge("a_resp_4", "ACT_RESP", "UC_PUBLISH", [(125, 749), (290, 740)], arrow_end="none", stroke="#1E3A8A"),
        Edge("a_resp_5", "ACT_RESP", "UC_TOGGLE", [(125, 757), (290, 798)], arrow_end="none", stroke="#1E3A8A"),
        Edge("a_resp_6", "ACT_RESP", "UC_EXPORT", [(125, 765), (290, 856)], arrow_end="none", stroke="#1E3A8A"),
        Edge("a_resp_7", "ACT_RESP", "UC_AUDIT", [(125, 773), (290, 914)], arrow_end="none", stroke="#1E3A8A"),

        # <<extend>> and <<include>>
        Edge("ext_filt", "UC_FILT", "UC_LIST", [(780, 211), (560, 211)], dashed=True, arrow_end="open", stroke="#475569", labels=[EdgeLabel("<<extend>>", 670, 200)]),
        Edge("inc_rules", "UC_APPLY", "UC_RULES", [(560, 280), (780, 277)], dashed=True, arrow_end="open", stroke="#1D4ED8", labels=[EdgeLabel("<<include>>", 670, 266)]),
        Edge("inc_match", "UC_APPLY", "UC_MATCH", [(560, 304), (660, 304), (660, 344), (780, 344)], dashed=True, arrow_end="open", stroke="#1D4ED8", labels=[EdgeLabel("<<include>>", 715, 333)]),
        Edge("ext_print", "UC_PRINT", "UC_TRACK", [(780, 414), (660, 414), (660, 383), (560, 383)], dashed=True, arrow_end="open", stroke="#475569", labels=[EdgeLabel("<<extend>>\n[statut == ACCEPTEE]", 675, 428)]),
        Edge("inc_notify", "UC_DECIDE", "UC_NOTIFY", [(560, 677), (780, 677)], dashed=True, arrow_end="open", stroke="#1D4ED8", labels=[EdgeLabel("<<include>>", 670, 664)]),
    ]
    return DiagramSpec("diagramme_cas_utilisation", "diagramme_cas_utilisation", "Diagramme de Cas d'Utilisation UML 2.5 - StagePilot", 1240, 975, boxes, edges)


# =============================================================================
# 3. DIAGRAMME DE SEQUENCE UML 2.5
# =============================================================================
def spec_sequence() -> DiagramSpec:
    L_H = 975
    boxes = [
        Box("LL_ETU", "lifeline", 45, 76, 80, L_H, "Etudiant", fill="#DAE8FC", stroke="#1D4ED8", sublabel="actor"),
        Box("LL_RESP", "lifeline", 175, 76, 100, L_H, "Responsable\ndes Stages", fill="#DAE8FC", stroke="#1D4ED8", sublabel="actor"),
        Box("LL_UI", "lifeline", 355, 58, 160, L_H + 18, "Interface Web\n(ES6 + GSAP)", fill="#DAE8FC", stroke="#1D4ED8", header_color="#1E40AF", activations=[(174, 305), (355, 565), (622, 905), (960, 1030)]),
        Box("LL_API", "lifeline", 595, 58, 160, L_H + 18, "API REST\n(Express + JWT)", fill="#FFFFFF", stroke="#1D4ED8", header_color="#1E3A8A", activations=[(190, 285), (374, 545), (642, 795), (838, 888), (975, 1015)]),
        Box("LL_SVC", "lifeline", 845, 58, 170, L_H + 18, "StageService\n(Regles Metier)", fill="#DAE8FC", stroke="#1D4ED8", header_color="#1E40AF", activations=[(206, 270), (390, 530), (675, 780), (850, 880)]),
        Box("LL_DB", "lifeline", 1125, 58, 150, L_H + 18, "SQLite\n(stagepilot.db)", fill="#F8FAFC", stroke="#1E3A8A", header_color="#1E3A8A", sublabel="database", activations=[(220, 244)]),

        Box("FRAG_ALT_SUB", "frame", 385, 425, 860, 145, "alt", sublabel="[Sujet ouvert & aucun doublon] | else [409 / 400]", fill="#FFFFFF", stroke="#1E3A8A", header_color="#1E40AF"),
        Box("FRAG_ALT_DEC", "frame", 870, 706, 375, 72, "alt", sublabel="[ACCEPTEE] / [REFUSEE]", fill="#FFFFFF", stroke="#1E3A8A", header_color="#1E40AF"),
        Box("FRAG_OPT_ADM", "frame", 160, 804, 1085, 108, "opt", sublabel="[Admin : Statut sujet ou Export CSV]", fill="#FFFFFF", stroke="#475569", header_color="#334155"),
    ]
    dividers = [
        (158, "1. Consultation des sujets et calcul de compatibilite"),
        (334, "2. Soumission d'une demande de stage (avec lienCv optionnel)"),
        (598, "3. Triage, decision et administration Responsable"),
        (940, "4. Reception du verdict et Accord imprimable"),
    ]

    cx = {"ETU": 85, "RESP": 225, "UI": 435, "API": 675, "SVC": 930, "DB": 1200}

    def msg(eid, src, dst, y, text, dashed=False, arrow="filled_triangle", stroke="#1D4ED8"):
        x1, x2 = cx[src], cx[dst]
        return Edge(eid, None, None, [(x1, y), (x2, y)], dashed=dashed, arrow_end=arrow, stroke=stroke, labels=[EdgeLabel(text, (x1 + x2) / 2, y - 12)])

    edges = [
        # Phase 1
        msg("m1", "ETU", "UI", 184, "Ouvre catalogue sujets"),
        msg("m2", "UI", "API", 200, "GET /api/sujets (JWT)"),
        msg("m3", "API", "SVC", 216, "listerSujets(filtres, user)"),
        msg("m4", "SVC", "DB", 232, "SELECT sujets JOIN entreprises"),
        msg("m5", "DB", "SVC", 250, "Sujets + competences", dashed=True, arrow="open", stroke="#475569"),
        msg("m6", "SVC", "API", 268, "calculerCompatibilite() -> JSON", dashed=True, arrow="open", stroke="#475569"),
        msg("m7", "API", "UI", 284, "200 OK (scoreMatch / total)", dashed=True, arrow="open", stroke="#475569"),
        msg("m8", "UI", "ETU", 302, "Affiche catalogue + badges", dashed=True, arrow="open", stroke="#475569"),

        # Phase 2
        msg("m9", "ETU", "UI", 358, "Motivation + lienCv"),
        msg("m10", "UI", "API", 376, "POST /api/demandes {sujetId, motivation, lienCv}"),
        msg("m11", "API", "SVC", 394, "soumettreDemande(..., lienCv)"),
        msg("m12", "SVC", "DB", 412, "Verifie RG-02 (ouvert) & RG-03 (anti-doublon)"),
        msg("m13", "SVC", "DB", 468, "INSERT demandes_stage (lienCv) + notif + audit"),
        msg("m14", "SVC", "API", 488, "201 Created (DOS-2026-xxx)", dashed=True, arrow="open", stroke="#065F46"),
        msg("m15", "API", "UI", 506, "201 Created / 409-400 Erreur", dashed=True, arrow="open", stroke="#475569"),
        msg("m16", "UI", "ETU", 538, "Anime Circuit du Dossier (Etape 1)", dashed=True, arrow="open", stroke="#065F46"),

        # Phase 3
        msg("m17", "RESP", "UI", 626, "Ouvre Boite de triage"),
        msg("m18", "UI", "API", 644, "GET /api/demandes & /api/notifications"),
        msg("m19", "RESP", "UI", 662, "Statue (Accepter / Refuser)"),
        msg("m20", "UI", "API", 678, "PATCH /api/demandes/:id/decision"),
        msg("m21", "API", "SVC", 695, "traiterDemande(id, resp, decision)"),
        msg("m22", "SVC", "DB", 750, "UPDATE places / auto-retrait RG-11 + notif + audit"),
        msg("m23", "SVC", "API", 770, "Demande mise a jour", dashed=True, arrow="open", stroke="#065F46"),
        msg("m24", "API", "UI", 788, "200 OK -> Tampon & KPIs", dashed=True, arrow="open", stroke="#475569"),

        # Opt Admin
        msg("m25", "RESP", "UI", 850, "Cloturer/Reouvrir | Export CSV"),
        msg("m26", "UI", "API", 866, "PATCH /api/sujets/:id/statut | GET /api/export/demandes.csv"),
        msg("m27", "API", "SVC", 882, "basculerStatutSujet() / exporterDemandesCsv()"),
        msg("m28", "SVC", "DB", 898, "UPDATE sujets / SELECT demandes + audit"),

        # Phase 4
        msg("m29", "ETU", "UI", 968, "Consulte dossier / notifications"),
        msg("m30", "UI", "API", 986, "GET /api/demandes & /api/notifications"),
        msg("m31", "API", "UI", 1004, "Statut final + motif", dashed=True, arrow="open", stroke="#475569"),
        msg("m32", "UI", "ETU", 1022, "Tampon + Accord imprimable PDF", dashed=True, arrow="open", stroke="#065F46"),
    ]
    return DiagramSpec("diagramme_sequence", "diagramme_sequence", "Diagramme de Sequence UML 2.5 - Workflow Complet StagePilot", 1340, 1075, boxes, edges, dividers=dividers)


# =============================================================================
# 4. DIAGRAMME D'ETATS-TRANSITIONS UML 2.5
# =============================================================================
def spec_states() -> DiagramSpec:
    boxes = [
        Box("FRM_DEM", "boundary", 36, 58, 860, 640, "Cycle de Vie : DemandeStage", fill="#FFFFFF", stroke="#1E3A8A", header_color="#1E3A8A"),
        Box("DEM_INIT", "init", 454, 108, 24, 24, ""),
        Box("SOUMISE", "state", 316, 178, 300, 72, "SOUMISE", sublabel="entry / notifierResponsable(), tracerAudit('SOUMISSION')", fill="#DAE8FC", stroke="#1D4ED8", header_color="#1E40AF", stroke_width=2.0),
        Box("EN_EXAMEN", "state", 346, 330, 240, 68, "EN_EXAMEN", sublabel="entry / notifierEtudiant('INFO')", fill="#FFFBEB", stroke="#B45309", header_color="#92400E"),
        Box("ACCEPTEE", "state", 66, 512, 236, 76, "ACCEPTEE", sublabel="entry / autoRetirerRG11(),\ndebloquerAccord()", fill="#ECFDF5", stroke="#065F46", header_color="#065F46"),
        Box("RETIREE", "state", 346, 512, 246, 76, "RETIREE", sublabel="entry / tracerAudit(\n'RETRAIT' | 'RETRAIT_AUTO')", fill="#F8FAFC", stroke="#475569", header_color="#334155"),
        Box("REFUSEE", "state", 636, 512, 230, 76, "REFUSEE", sublabel="entry / afficherMotifRefus()", fill="#FFF1F2", stroke="#9F1239", header_color="#9F1239"),
        Box("DEM_FINAL", "final", 455, 646, 28, 28, ""),

        Box("FRM_SUJ", "boundary", 930, 130, 440, 460, "Cycle de Vie : SujetStage", fill="#FFFFFF", stroke="#1E3A8A", header_color="#1E3A8A"),
        Box("SUJ_INIT", "init", 1138, 188, 24, 24, ""),
        Box("OUVERT", "state", 1040, 266, 220, 64, "OUVERT", sublabel="Candidatures actives", fill="#DAE8FC", stroke="#1D4ED8", header_color="#1E40AF", stroke_width=2.0),
        Box("CLOTURE", "state", 1040, 456, 220, 64, "CLOTURE", sublabel="RG-02 : candidatures bloquees", fill="#F1F5F9", stroke="#475569", header_color="#334155"),
    ]

    edges = [
        Edge("d_init", "DEM_INIT", "SOUMISE", [(466, 132), (466, 178)], arrow_end="open", stroke="#1D4ED8", labels=[EdgeLabel("soumettreDemande() [OUVERT, pas doublon, pas accepte RG-11]", 650, 152)]),
        Edge("d_s_acc", "SOUMISE", "ACCEPTEE", [(316, 214), (150, 214), (150, 512)], arrow_end="open", stroke="#065F46", labels=[EdgeLabel("accepter() [places > 0]", 165, 290)]),
        Edge("d_s_ex", "SOUMISE", "EN_EXAMEN", [(466, 250), (466, 330)], arrow_end="open", stroke="#B45309", labels=[EdgeLabel("marquerEnExamen()", 535, 290)]),
        Edge("d_s_ref", "SOUMISE", "REFUSEE", [(616, 214), (775, 214), (775, 512)], arrow_end="open", stroke="#9F1239", labels=[EdgeLabel("refuser(motif) [len >= 5]", 760, 290)]),
        Edge("d_s_ret", "SOUMISE", "RETIREE", [(335, 250), (335, 285), (295, 285), (295, 466), (390, 466), (390, 512)], arrow_end="open", stroke="#475569", labels=[EdgeLabel("retirer() /\nautoRetrait [RG-11]", 312, 444)]),

        Edge("d_ex_acc", "EN_EXAMEN", "ACCEPTEE", [(346, 364), (218, 364), (218, 512)], arrow_end="open", stroke="#065F46", labels=[EdgeLabel("accepter()\n/ decrementerPlaces()", 218, 412)]),
        Edge("d_ex_ret", "EN_EXAMEN", "RETIREE", [(466, 398), (466, 512)], arrow_end="open", stroke="#475569", labels=[EdgeLabel("retirer() /\nautoRetrait [RG-11]", 466, 444)]),
        Edge("d_ex_ref", "EN_EXAMEN", "REFUSEE", [(586, 364), (710, 364), (710, 512)], arrow_end="open", stroke="#9F1239", labels=[EdgeLabel("refuser(motif)\n/ notifierEtudiant()", 700, 412)]),

        Edge("d_f_acc", "ACCEPTEE", "DEM_FINAL", [(181, 580), (181, 660), (452, 660)], arrow_end="open", stroke="#141820"),
        Edge("d_f_ret", "RETIREE", "DEM_FINAL", [(466, 580), (466, 646)], arrow_end="open", stroke="#141820"),
        Edge("d_f_ref", "REFUSEE", "DEM_FINAL", [(751, 580), (751, 660), (480, 660)], arrow_end="open", stroke="#141820"),

        # SujetStage
        Edge("s_init", "SUJ_INIT", "OUVERT", [(1150, 212), (1150, 266)], arrow_end="open", stroke="#1D4ED8", labels=[EdgeLabel("creerSujet() [places > 0]", 1235, 236)]),
        Edge("s_close", "OUVERT", "CLOTURE", [(1040, 298), (974, 298), (974, 488), (1040, 488)], arrow_end="open", stroke="#475569", labels=[EdgeLabel("basculerStatutSujet('CLOTURE')\nou [placesRestantes == 0]", 1055, 392)]),
        Edge("s_open", "CLOTURE", "OUVERT", [(1260, 488), (1326, 488), (1326, 298), (1260, 298)], arrow_end="open", stroke="#1D4ED8", labels=[EdgeLabel("basculerStatutSujet('OUVERT')\n/ tracerAudit('REOUVERTURE')", 1248, 392)]),
    ]
    return DiagramSpec("diagramme_etats", "diagramme_etats", "Diagramme d'Etats-Transitions UML 2.5 - StagePilot", 1410, 730, boxes, edges)


def render_all():
    specs = [spec_classes(), spec_usecases(), spec_sequence(), spec_states()]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(device_scale_factor=2)
        for spec in specs:
            drawio_path = write_drawio_xml(spec)
            ET.parse(drawio_path)  # Verify valid XML
            svg_markup = build_svg(spec)
            html_doc = (
                "<!doctype html><html><body style='margin:0;padding:0;background:#fff;'>"
                f"{svg_markup}</body></html>"
            )
            page.set_viewport_size({"width": spec.width, "height": spec.height})
            page.set_content(html_doc, wait_until="load")
            png_path = OUT_DIR / f"{spec.filename}.png"
            page.screenshot(path=str(png_path), full_page=False)
            print(f"Generated {drawio_path.name} ({drawio_path.stat().st_size} B) & {png_path.name} ({png_path.stat().st_size} B)")
        browser.close()


if __name__ == "__main__":
    render_all()
