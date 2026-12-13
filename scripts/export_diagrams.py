#!/usr/bin/env python3
"""
Export all 27 UML diagrams (9 Use Case, 9 Activity, 9 Sequence) from
docs/diagrams/CareerGap_AI.mdj into docs/diagrams/exports/<DiagramName>.svg
with crisp typography, drop shadows, arrowheads, and zero watermarks.
(ERD_CareerGap_AI and Class_CareerGap_AI are preserved untouched.)
"""

from __future__ import annotations

import html
import json
import math
import os
from typing import Any, Dict, List, Optional, Tuple


MDJ_PATH = os.path.join("docs", "diagrams", "CareerGap_AI.mdj")
OUT_DIR = os.path.join("docs", "diagrams", "exports")


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def wrap_text(text: str, max_width_px: float, char_w: float = 6.8) -> List[str]:
    if not text:
        return []
    max_chars = max(10, int(max_width_px / char_w))
    words = text.split()
    lines: List[str] = []
    cur = ""
    for w in words:
        if not cur:
            cur = w
        elif len(cur) + 1 + len(w) <= max_chars:
            cur = f"{cur} {w}"
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def parse_points(pts_str: str) -> List[Tuple[float, float]]:
    res: List[Tuple[float, float]] = []
    for part in pts_str.split(";"):
        part = part.strip()
        if ":" in part:
            xs, ys = part.split(":", 1)
            res.append((float(xs), float(ys)))
    return res


def points_attr(pts: List[Tuple[float, float]]) -> str:
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)


def arrowhead_polygon(
    p_prev: Tuple[float, float], p_end: Tuple[float, float], size: float = 9.0
) -> str:
    dx = p_end[0] - p_prev[0]
    dy = p_end[1] - p_prev[1]
    length = math.hypot(dx, dy)
    if length < 1e-6:
        return ""
    ux, uy = dx / length, dy / length
    px, py = -uy, ux
    bx = p_end[0] - ux * size
    by = p_end[1] - uy * size
    w = size * 0.48
    p1 = (bx + px * w, by + py * w)
    p2 = (bx - px * w, by - py * w)
    return f"{p_end[0]:.1f},{p_end[1]:.1f} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"


def open_arrowhead_polyline(
    p_prev: Tuple[float, float], p_end: Tuple[float, float], size: float = 9.0
) -> str:
    dx = p_end[0] - p_prev[0]
    dy = p_end[1] - p_prev[1]
    length = math.hypot(dx, dy)
    if length < 1e-6:
        return ""
    ux, uy = dx / length, dy / length
    px, py = -uy, ux
    bx = p_end[0] - ux * size
    by = p_end[1] - uy * size
    w = size * 0.52
    p1 = (bx + px * w, by + py * w)
    p2 = (bx - px * w, by - py * w)
    return f"{p1[0]:.1f},{p1[1]:.1f} {p_end[0]:.1f},{p_end[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"


def collect_id_map(obj: Any, out: Dict[str, Dict[str, Any]]) -> None:
    if isinstance(obj, dict):
        if "_id" in obj:
            out[obj["_id"]] = obj
        for v in obj.values():
            collect_id_map(v, out)
    elif isinstance(obj, list):
        for x in obj:
            collect_id_map(x, out)


def collect_diagrams(obj: Any, out: List[Dict[str, Any]]) -> None:
    if isinstance(obj, dict):
        t = obj.get("_type", "")
        if t in ("UMLUseCaseDiagram", "UMLActivityDiagram", "UMLSequenceDiagram"):
            out.append(obj)
        for v in obj.values():
            collect_diagrams(v, out)
    elif isinstance(obj, list):
        for x in obj:
            collect_diagrams(x, out)


def find_subview(view: Dict[str, Any], vtype: str) -> Optional[Dict[str, Any]]:
    for sv in view.get("subViews", []):
        if sv.get("_type") == vtype:
            return sv
    return None


def get_name_text(view: Dict[str, Any], id_map: Dict[str, Dict[str, Any]]) -> str:
    nc = find_subview(view, "UMLNameCompartmentView")
    if nc:
        nl_ref = nc.get("nameLabel", {}).get("$ref")
        if nl_ref and nl_ref in id_map and id_map[nl_ref].get("text"):
            return str(id_map[nl_ref]["text"])
    mid = view.get("model", {}).get("$ref")
    if mid and mid in id_map:
        return str(id_map[mid].get("name", ""))
    return ""


class SvgBuilder:
    def __init__(self) -> None:
        self.layers: Dict[str, List[str]] = {
            "bg": [],
            "containers": [],
            "edges": [],
            "nodes": [],
            "labels": [],
        }
        self.min_x = 1e9
        self.min_y = 1e9
        self.max_x = -1e9
        self.max_y = -1e9

    def expand(self, x: float, y: float, w: float = 0.0, h: float = 0.0) -> None:
        self.min_x = min(self.min_x, x)
        self.min_y = min(self.min_y, y)
        self.max_x = max(self.max_x, x + w)
        self.max_y = max(self.max_y, y + h)

    def add(self, layer: str, elem: str) -> None:
        self.layers[layer].append(elem)

    def render(self, pad: int = 24) -> str:
        if self.min_x > self.max_x:
            vx, vy, vw, vh = 0, 0, 800, 600
        else:
            vx = int(math.floor(self.min_x - pad))
            vy = int(math.floor(self.min_y - pad))
            vw = int(math.ceil((self.max_x + pad) - vx))
            vh = int(math.ceil((self.max_y + pad) - vy))

        body = "\n  ".join(
            self.layers["bg"]
            + self.layers["containers"]
            + self.layers["edges"]
            + self.layers["nodes"]
            + self.layers["labels"]
        )
        return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{vw}" height="{vh}" viewBox="{vx} {vy} {vw} {vh}">
  <defs>
    <filter id="boxShadow" x="-5%" y="-5%" width="112%" height="112%">
      <feDropShadow dx="1" dy="2" stdDeviation="2" flood-color="#0F172A" flood-opacity="0.08"/>
    </filter>
    <style>
      text {{ font-family: Arial, "Segoe UI", sans-serif; font-size: 12.5px; fill: #0F172A; }}
      .title-bold {{ font-size: 13px; font-weight: 700; fill: #0F172A; }}
      .node-text {{ font-size: 12.5px; font-weight: 600; fill: #0F172A; }}
      .edge-label {{ font-size: 12px; fill: #0F172A; paint-order: stroke; stroke: #FFFFFF; stroke-width: 4px; stroke-linejoin: round; }}
      .guard-label {{ font-size: 12px; font-weight: 700; fill: #1E293B; paint-order: stroke; stroke: #FFFFFF; stroke-width: 4px; stroke-linejoin: round; }}
      .op-label {{ font-size: 12.5px; font-weight: 700; fill: #0F172A; }}
    </style>
  </defs>
  <rect x="{vx}" y="{vy}" width="{vw}" height="{vh}" fill="#FFFFFF"/>
  {body}
</svg>
"""


# ---------------------------------------------------------------------------
# 1. Use Case Diagram Renderer
# ---------------------------------------------------------------------------

def render_usecase_diagram(
    diag: Dict[str, Any], id_map: Dict[str, Dict[str, Any]]
) -> str:
    svg = SvgBuilder()
    for v in diag.get("ownedViews", []):
        vt = v.get("_type")
        if vt == "UMLUseCaseSubjectView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            fill = v.get("fillColor", "#F8FAFC")
            stroke = v.get("lineColor", "#334155")
            title = get_name_text(v, id_map)
            svg.expand(x, y, w, h)
            svg.add(
                "containers",
                f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>',
            )
            svg.add(
                "containers",
                f'<text x="{x + w/2:.1f}" y="{y + 22}" text-anchor="middle" class="title-bold">{esc(title)}</text>',
            )

        elif vt == "UMLActorView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            stroke = v.get("lineColor", "#1E293B")
            fill = v.get("fillColor", "#EFF6FF")
            name = get_name_text(v, id_map)
            cx = x + w / 2.0
            # Stick figure inside upper 58px of actor box
            head_cy = y + 14
            svg.expand(x - 10, y, w + 20, h + 6)
            svg.add(
                "nodes",
                f'<g stroke="{stroke}" stroke-width="1.8" fill="{fill}">'
                f'<circle cx="{cx:.1f}" cy="{head_cy:.1f}" r="9"/>'
                f'<line x1="{cx:.1f}" y1="{head_cy + 9:.1f}" x2="{cx:.1f}" y2="{head_cy + 31:.1f}"/>'
                f'<line x1="{cx - 15:.1f}" y1="{head_cy + 17:.1f}" x2="{cx + 15:.1f}" y2="{head_cy + 17:.1f}"/>'
                f'<line x1="{cx:.1f}" y1="{head_cy + 31:.1f}" x2="{cx - 12:.1f}" y2="{head_cy + 47:.1f}"/>'
                f'<line x1="{cx:.1f}" y1="{head_cy + 31:.1f}" x2="{cx + 12:.1f}" y2="{head_cy + 47:.1f}"/>'
                f"</g>",
            )
            svg.add(
                "labels",
                f'<text x="{cx:.1f}" y="{y + h - 6:.1f}" text-anchor="middle" class="title-bold">{esc(name)}</text>',
            )

        elif vt == "UMLUseCaseView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            fill = v.get("fillColor", "#FFFFFF")
            stroke = v.get("lineColor", "#1D4ED8")
            name = get_name_text(v, id_map)
            cx, cy = x + w / 2.0, y + h / 2.0
            svg.expand(x, y, w, h)
            svg.add(
                "nodes",
                f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{w/2:.1f}" ry="{h/2:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="1.4" filter="url(#boxShadow)"/>',
            )
            lines = wrap_text(name, w * 0.78, char_w=6.7)
            lh = 15
            start_ty = cy - ((len(lines) - 1) * lh) / 2.0 + 4
            for i, line in enumerate(lines):
                svg.add(
                    "labels",
                    f'<text x="{cx:.1f}" y="{start_ty + i * lh:.1f}" text-anchor="middle" class="node-text">{esc(line)}</text>',
                )

        elif vt in ("UMLAssociationView", "UMLIncludeView", "UMLExtendView"):
            pts = parse_points(v.get("points", ""))
            if len(pts) < 2:
                continue
            for px, py in pts:
                svg.expand(px, py)
            stroke = v.get("lineColor", "#334155")
            is_rel = vt in ("UMLIncludeView", "UMLExtendView")
            dash = ' stroke-dasharray="6,4"' if is_rel else ""
            svg.add(
                "edges",
                f'<polyline points="{points_attr(pts)}" fill="none" stroke="{stroke}" stroke-width="1.3"{dash}/>',
            )
            if is_rel:
                ah = open_arrowhead_polyline(pts[-2], pts[-1], size=9.0)
                if ah:
                    svg.add(
                        "edges",
                        f'<polyline points="{ah}" fill="none" stroke="{stroke}" stroke-width="1.4"/>',
                    )
            for sv in v.get("subViews", []):
                if sv.get("_type") == "EdgeLabelView" and sv.get("visible", True) is not False and sv.get("text"):
                    lx = sv.get("left", 0)
                    ly = sv.get("top", 0)
                    lw = sv.get("width", 60)
                    txt = str(sv["text"])
                    svg.expand(lx, ly, lw, 16)
                    svg.add(
                        "labels",
                        f'<text x="{lx + lw/2:.1f}" y="{ly + 11:.1f}" text-anchor="middle" class="edge-label">{esc(txt)}</text>',
                    )

    return svg.render(pad=28)


# ---------------------------------------------------------------------------
# 2. Activity Diagram Renderer
# ---------------------------------------------------------------------------

def render_activity_diagram(
    diag: Dict[str, Any], id_map: Dict[str, Dict[str, Any]]
) -> str:
    svg = SvgBuilder()
    for v in diag.get("ownedViews", []):
        vt = v.get("_type")
        if vt == "UMLSwimlaneView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            stroke = v.get("lineColor", "#334155")
            nl_ref = v.get("nameLabel", {}).get("$ref")
            title = ""
            if nl_ref and nl_ref in id_map:
                title = str(id_map[nl_ref].get("text", ""))
            svg.expand(x, y, w, h)
            svg.add(
                "containers",
                f'<rect x="{x}" y="{y}" width="{w}" height="32" fill="#F8FAFC" stroke="{stroke}" stroke-width="1.3"/>',
            )
            svg.add(
                "containers",
                f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{stroke}" stroke-width="1.3"/>',
            )
            svg.add(
                "containers",
                f'<text x="{x + w/2:.1f}" y="{y + 21}" text-anchor="middle" class="title-bold">{esc(title)}</text>',
            )

        elif vt == "UMLActionView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            fill = v.get("fillColor", "#EFF6FF")
            stroke = v.get("lineColor", "#1D4ED8")
            name = get_name_text(v, id_map)
            cx, cy = x + w / 2.0, y + h / 2.0
            svg.expand(x, y, w, h)
            svg.add(
                "nodes",
                f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="1.4" filter="url(#boxShadow)"/>',
            )
            lines = wrap_text(name, w - 20, char_w=6.7)
            lh = 15.5
            start_ty = cy - ((len(lines) - 1) * lh) / 2.0 + 4.5
            for i, line in enumerate(lines):
                svg.add(
                    "labels",
                    f'<text x="{cx:.1f}" y="{start_ty + i * lh:.1f}" text-anchor="middle" class="node-text">{esc(line)}</text>',
                )

        elif vt == "UMLControlNodeView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            cx, cy = x + w / 2.0, y + h / 2.0
            mid = v.get("model", {}).get("$ref")
            mtype = id_map.get(mid, {}).get("_type", "")
            svg.expand(x, y, w, h)
            if mtype == "UMLInitialNode":
                svg.add(
                    "nodes",
                    f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{w/2:.1f}" fill="#0F172A"/>',
                )
            elif mtype == "UMLActivityFinalNode":
                r_out = w / 2.0
                r_in = r_out * 0.62
                svg.add(
                    "nodes",
                    f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r_out:.1f}" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>'
                    f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r_in:.1f}" fill="#0F172A"/>',
                )
            elif mtype == "UMLDecisionNode":
                fill = v.get("fillColor", "#FEF3C7")
                stroke = v.get("lineColor", "#B45309")
                pts_d = f"{cx:.1f},{y} {x+w},{cy:.1f} {cx:.1f},{y+h} {x},{cy:.1f}"
                svg.add(
                    "nodes",
                    f'<polygon points="{pts_d}" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>',
                )

        elif vt == "UMLControlFlowView":
            pts = parse_points(v.get("points", ""))
            if len(pts) < 2:
                continue
            for px, py in pts:
                svg.expand(px, py)
            stroke = v.get("lineColor", "#334155")
            svg.add(
                "edges",
                f'<polyline points="{points_attr(pts)}" fill="none" stroke="{stroke}" stroke-width="1.4"/>',
            )
            ah = arrowhead_polygon(pts[-2], pts[-1], size=8.5)
            if ah:
                svg.add("edges", f'<polygon points="{ah}" fill="{stroke}"/>')
            nl_ref = v.get("nameLabel", {}).get("$ref")
            if nl_ref and nl_ref in id_map:
                nl = id_map[nl_ref]
                if nl.get("visible", True) is not False and nl.get("text"):
                    lx, ly, lw = nl.get("left", 0), nl.get("top", 0), nl.get("width", 60)
                    txt = str(nl["text"]).strip()
                    svg.expand(lx, ly, lw, 16)
                    svg.add(
                        "labels",
                        f'<text x="{lx + lw/2:.1f}" y="{ly + 12:.1f}" text-anchor="middle" class="guard-label">{esc(txt)}</text>',
                    )

    return svg.render(pad=24)


# ---------------------------------------------------------------------------
# 3. Sequence Diagram Renderer
# ---------------------------------------------------------------------------

def render_sequence_diagram(
    diag: Dict[str, Any], id_map: Dict[str, Dict[str, Any]]
) -> str:
    svg = SvgBuilder()
    for v in diag.get("ownedViews", []):
        vt = v.get("_type")
        if vt == "UMLFrameView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            stroke = v.get("lineColor", "#334155")
            nl_ref = v.get("nameLabel", {}).get("$ref")
            title = str(id_map.get(nl_ref, {}).get("text", diag.get("name", "")))
            tag_w = max(140, len(title) * 7.2 + 44)
            svg.expand(x, y, w, h)
            svg.add(
                "containers",
                f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#FFFFFF" stroke="{stroke}" stroke-width="1.4"/>',
            )
            pent = f"{x},{y} {x + tag_w:.1f},{y} {x + tag_w:.1f},{y + 16} {x + tag_w - 8:.1f},{y + 24} {x},{y + 24}"
            svg.add(
                "containers",
                f'<polygon points="{pent}" fill="#F8FAFC" stroke="{stroke}" stroke-width="1.2"/>',
            )
            svg.add(
                "containers",
                f'<text x="{x + 10}" y="{y + 16}" class="op-label">sd <tspan font-weight="600">{esc(title)}</tspan></text>',
            )

        elif vt == "UMLSeqLifelineView":
            nc = find_subview(v, "UMLNameCompartmentView")
            lp = find_subview(v, "UMLLinePartView")
            if nc:
                x, y, w, h = nc["left"], nc["top"], nc["width"], nc["height"]
                fill = nc.get("fillColor", "#EFF6FF")
                stroke = nc.get("lineColor", "#1D4ED8")
                name = get_name_text(v, id_map)
                svg.expand(x, y, w, h)
                svg.add(
                    "nodes",
                    f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="1.4" filter="url(#boxShadow)"/>',
                )
                svg.add(
                    "labels",
                    f'<text x="{x + w/2:.1f}" y="{y + h/2 + 4.5:.1f}" text-anchor="middle" class="title-bold">{esc(name)}</text>',
                )
            if lp:
                lx, ly, lh = lp["left"], lp["top"], lp["height"]
                svg.expand(lx, ly, 2, lh)
                svg.add(
                    "containers",
                    f'<line x1="{lx}" y1="{ly}" x2="{lx}" y2="{ly + lh}" stroke="#64748B" stroke-width="1.3" stroke-dasharray="6,5"/>',
                )

        elif vt == "UMLCombinedFragmentView":
            x, y, w, h = v["left"], v["top"], v["width"], v["height"]
            stroke = v.get("lineColor", "#475569")
            tl_ref = v.get("frameTypeLabel", {}).get("$ref")
            op_txt = str(id_map.get(tl_ref, {}).get("text", "alt"))
            svg.expand(x, y, w, h)
            svg.add(
                "containers",
                f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#F8FAFC" fill-opacity="0.35" stroke="{stroke}" stroke-width="1.4"/>',
            )
            pent = f"{x},{y} {x + 48},{y} {x + 48},{y + 15} {x + 40},{y + 23} {x},{y + 23}"
            svg.add(
                "containers",
                f'<polygon points="{pent}" fill="#E2E8F0" stroke="{stroke}" stroke-width="1.2"/>',
            )
            svg.add(
                "containers",
                f'<text x="{x + 9}" y="{y + 16}" class="op-label">{esc(op_txt)}</text>',
            )
            comp = find_subview(v, "UMLInteractionOperandCompartmentView")
            if comp:
                ops = [sv for sv in comp.get("subViews", []) if sv.get("_type") == "UMLInteractionOperandView"]
                for idx, opv in enumerate(ops):
                    oy = opv["top"]
                    if idx > 0:
                        svg.add(
                            "containers",
                            f'<line x1="{x}" y1="{oy}" x2="{x + w}" y2="{oy}" stroke="{stroke}" stroke-width="1.2" stroke-dasharray="6,4"/>',
                        )
                    gl_ref = opv.get("guardLabel", {}).get("$ref")
                    if gl_ref and gl_ref in id_map:
                        gl = id_map[gl_ref]
                        gtxt = str(gl.get("text", ""))
                        if gtxt:
                            svg.add(
                                "labels",
                                f'<text x="{gl.get("left", x + 16)}" y="{gl.get("top", oy + 6) + 11}" class="guard-label">{esc(gtxt)}</text>',
                            )

        elif vt == "UMLSeqMessageView":
            pts = parse_points(v.get("points", ""))
            if len(pts) < 2:
                continue
            for px, py in pts:
                svg.expand(px, py)
            mid = v.get("model", {}).get("$ref")
            is_reply = id_map.get(mid, {}).get("messageSort") == "reply"
            stroke = v.get("lineColor", "#475569" if is_reply else "#0F172A")
            dash = ' stroke-dasharray="6,4"' if is_reply else ""
            svg.add(
                "edges",
                f'<polyline points="{points_attr(pts)}" fill="none" stroke="{stroke}" stroke-width="1.4"{dash}/>',
            )
            if is_reply:
                ah = open_arrowhead_polyline(pts[-2], pts[-1], size=8.5)
                if ah:
                    svg.add("edges", f'<polyline points="{ah}" fill="none" stroke="{stroke}" stroke-width="1.4"/>')
            else:
                ah = arrowhead_polygon(pts[-2], pts[-1], size=8.5)
                if ah:
                    svg.add("edges", f'<polygon points="{ah}" fill="{stroke}"/>')

            act = find_subview(v, "UMLActivationView")
            if act:
                ax, ay, aw, ah_h = act["left"], act["top"], act["width"], act["height"]
                svg.expand(ax, ay, aw, ah_h)
                svg.add(
                    "nodes",
                    f'<rect x="{ax}" y="{ay}" width="{aw}" height="{ah_h}" fill="{act.get("fillColor", "#EFF6FF")}" stroke="{act.get("lineColor", "#334155")}" stroke-width="1.2"/>',
                )

            nl_ref = v.get("nameLabel", {}).get("$ref")
            if nl_ref and nl_ref in id_map:
                nl = id_map[nl_ref]
                if nl.get("visible", True) is not False and nl.get("text"):
                    lx, ly, lw = nl.get("left", 0), nl.get("top", 0), nl.get("width", 80)
                    txt = str(nl["text"])
                    svg.expand(lx, ly, lw, 16)
                    if v.get("tail", {}).get("$ref") == v.get("head", {}).get("$ref"):
                        svg.add(
                            "labels",
                            f'<text x="{lx}" y="{ly + 11}" text-anchor="start" class="edge-label">{esc(txt)}</text>',
                        )
                    else:
                        svg.add(
                            "labels",
                            f'<text x="{lx + lw/2:.1f}" y="{ly + 11}" text-anchor="middle" class="edge-label">{esc(txt)}</text>',
                        )

    return svg.render(pad=24)


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(MDJ_PATH, encoding="utf-8") as f:
        data = json.load(f)

    id_map: Dict[str, Dict[str, Any]] = {}
    collect_id_map(data, id_map)

    diagrams: List[Dict[str, Any]] = []
    collect_diagrams(data, diagrams)

    exported: List[str] = []
    for d in diagrams:
        dtype = d["_type"]
        dname = d["name"]
        if dtype == "UMLUseCaseDiagram":
            svg_text = render_usecase_diagram(d, id_map)
            sub_dir = "03_UseCase"
        elif dtype == "UMLActivityDiagram":
            svg_text = render_activity_diagram(d, id_map)
            sub_dir = "04_Activity"
        elif dtype == "UMLSequenceDiagram":
            svg_text = render_sequence_diagram(d, id_map)
            sub_dir = "05_Sequence"
        else:
            continue

        target_dir = os.path.join(OUT_DIR, sub_dir)
        os.makedirs(target_dir, exist_ok=True)
        out_path = os.path.join(target_dir, f"{dname}.svg")
        with open(out_path, "w", encoding="utf-8") as out_f:
            out_f.write(svg_text)
        exported.append(dname)

    print(f"Exported {len(exported)} UML SVG diagrams to {OUT_DIR}:")
    for name in exported:
        print(f"  - {name}.svg")


if __name__ == "__main__":
    main()
