#!/usr/bin/env python3
"""
StarUML (.mdj) Generator for CareerGap AI-V2.0
Generates:
  - 10 Use Case Diagrams (1 Overview + 9 Functional Decompositions)
  - 5 Activity Diagrams with vertical Swimlanes (1 Overview + 4 Core Flows)
  - 5 Sequence Diagrams with Lifelines & Activations (1 Overview + 4 Core Flows)
  - 2 Class Diagrams (Domain Entities & Services/AI Engine)
  - 1 ERD Diagram (14 Entities from prisma/schema.prisma)

Output: docs/diagrams/CareerGap_AI_UML.mdj
"""

from __future__ import annotations

import json
import math
import os
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple


# ---------------------------------------------------------------------------
# Deterministic ID Generator
# ---------------------------------------------------------------------------

class IdGen:
    def __init__(self, prefix: str = "CGAI") -> None:
        self._prefix = prefix
        self._counter = 0

    def next(self, tag: str = "E") -> str:
        self._counter += 1
        return f"{self._prefix}_{tag}_{self._counter:05d}"


# ---------------------------------------------------------------------------
# Geometry & Text Width Helpers
# ---------------------------------------------------------------------------

def calc_width(text: str, min_w: int = 120, char_w: float = 7.6, pad: int = 38) -> int:
    """Estimate pixel width for Vietnamese UTF-8 text so labels never clip."""
    lines = text.split("\n")
    longest = max((len(line) for line in lines), default=0)
    return max(min_w, int(math.ceil(longest * char_w + pad)))


def calc_height(text: str, min_h: int = 44, line_h: int = 18, pad: int = 18) -> int:
    lines = text.split("\n")
    return max(min_h, len(lines) * line_h + pad)


def center_point(rect: Tuple[int, int, int, int]) -> Tuple[int, int]:
    x, y, w, h = rect
    return (x + w // 2, y + h // 2)


def clip_line_to_rect(
    p_from: Tuple[int, int], rect: Tuple[int, int, int, int]
) -> Tuple[int, int]:
    """Return intersection point on rect border along segment from rect center toward p_from."""
    rx, ry, rw, rh = rect
    cx, cy = rx + rw / 2.0, ry + rh / 2.0
    dx = p_from[0] - cx
    dy = p_from[1] - cy
    if abs(dx) < 1e-6 and abs(dy) < 1e-6:
        return (int(cx), int(cy))
    hw, hh = rw / 2.0, rh / 2.0
    scale_x = abs(dx) / hw if hw > 0 else 1e9
    scale_y = abs(dy) / hh if hh > 0 else 1e9
    scale = max(scale_x, scale_y, 1e-6)
    return (int(round(cx + dx / scale)), int(round(cy + dy / scale)))


def edge_points_str(
    tail_rect: Tuple[int, int, int, int], head_rect: Tuple[int, int, int, int]
) -> Tuple[str, Tuple[int, int]]:
    """Compute straight-line border-to-border points and midpoint."""
    hc = center_point(head_rect)
    tc = center_point(tail_rect)
    p1 = clip_line_to_rect(hc, tail_rect)
    p2 = clip_line_to_rect(tc, head_rect)
    mid = ((p1[0] + p2[0]) // 2, (p1[1] + p2[1]) // 2)
    return f"{p1[0]}:{p1[1]};{p2[0]}:{p2[1]}", mid


def ortho_points_str(
    tail_rect: Tuple[int, int, int, int],
    head_rect: Tuple[int, int, int, int],
    route_hint: str = "auto",
) -> Tuple[str, Tuple[int, int]]:
    """Compute clean orthogonal polyline points between two rects."""
    tx, ty, tw, th = tail_rect
    hx, hy, hw, hh = head_rect
    tcx, tcy = tx + tw // 2, ty + th // 2
    hcx, hcy = hx + hw // 2, hy + hh // 2

    if route_hint == "loop_left":
        # Loop back upwards on the left side
        x_rail = min(tx, hx) - 36
        p1 = (tx, tcy)
        p2 = (x_rail, tcy)
        p3 = (x_rail, hcy)
        p4 = (hx, hcy)
        pts = [p1, p2, p3, p4]
        mid = (x_rail - 10, (tcy + hcy) // 2)
        return ";".join(f"{x}:{y}" for x, y in pts), mid

    if route_hint == "loop_right":
        x_rail = max(tx + tw, hx + hw) + 36
        p1 = (tx + tw, tcy)
        p2 = (x_rail, tcy)
        p3 = (x_rail, hcy)
        p4 = (hx + hw, hcy)
        pts = [p1, p2, p3, p4]
        mid = (x_rail + 10, (tcy + hcy) // 2)
        return ";".join(f"{x}:{y}" for x, y in pts), mid

    # Same column (vertical)
    if abs(tcx - hcx) <= 12:
        if tcy <= hcy:
            p1 = (tcx, ty + th)
            p2 = (hcx, hy)
        else:
            p1 = (tcx, ty)
            p2 = (hcx, hy + hh)
        mid = ((p1[0] + p2[0]) // 2, (p1[1] + p2[1]) // 2)
        return f"{p1[0]}:{p1[1]};{p2[0]}:{p2[1]}", mid

    # Same row (horizontal)
    if abs(tcy - hcy) <= 14:
        if tcx < hcx:
            p1 = (tx + tw, tcy)
            p2 = (hx, hcy)
        else:
            p1 = (tx, tcy)
            p2 = (hx + hw, hcy)
        mid = ((p1[0] + p2[0]) // 2, (p1[1] + p2[1]) // 2)
        return f"{p1[0]}:{p1[1]};{p2[0]}:{p2[1]}", mid

    # Diagonal: L-shape or Z-shape
    if tcy < hcy:
        # Going down and across
        if route_hint == "side_first":
            p1 = (tx + tw if hcx > tcx else tx, tcy)
            p2 = (hcx, tcy)
            p3 = (hcx, hy)
            pts = [p1, p2, p3]
            mid = ((p1[0] + p2[0]) // 2, p1[1] - 12)
        else:
            mid_y = (ty + th + hy) // 2
            p1 = (tcx, ty + th)
            p2 = (tcx, mid_y)
            p3 = (hcx, mid_y)
            p4 = (hcx, hy)
            pts = [p1, p2, p3, p4]
            mid = ((tcx + hcx) // 2, mid_y - 12)
        return ";".join(f"{x}:{y}" for x, y in pts), mid
    else:
        # Going up and across
        p1 = (tx + tw if hcx > tcx else tx, tcy)
        p2 = (hcx, tcy)
        p3 = (hcx, hy + hh)
        pts = [p1, p2, p3]
        mid = ((p1[0] + p2[0]) // 2, p1[1] - 12)
        return ";".join(f"{x}:{y}" for x, y in pts), mid


# ---------------------------------------------------------------------------
# StarUML View Primitives
# ---------------------------------------------------------------------------

def make_label_view(
    ids: IdGen,
    parent_id: str,
    model_id: str,
    text: str,
    left: int,
    top: int,
    width: int,
    height: int = 18,
    font: str = "Arial;13;0",
    vtype: str = "LabelView",
    word_wrap: bool = False,
) -> Dict[str, Any]:
    obj: Dict[str, Any] = {
        "_type": vtype,
        "_id": ids.next("LBL"),
        "_parent": {"$ref": parent_id},
        "model": {"$ref": model_id},
        "font": font,
        "left": left,
        "top": top,
        "width": width,
        "height": height,
        "text": text,
        "wordWrap": word_wrap,
    }
    return obj


def make_name_compartment(
    ids: IdGen,
    parent_id: str,
    model_id: str,
    text: str,
    left: int,
    top: int,
    width: int,
    height: int = 24,
    font: str = "Arial;13;0",
) -> Tuple[Dict[str, Any], str]:
    comp_id = ids.next("NC")
    lbl = make_label_view(
        ids,
        comp_id,
        model_id,
        text,
        left=left + 4,
        top=top + 2,
        width=max(20, width - 8),
        height=max(16, height - 4),
        font=font,
        word_wrap=True,
    )
    comp = {
        "_type": "UMLNameCompartmentView",
        "_id": comp_id,
        "_parent": {"$ref": parent_id},
        "model": {"$ref": model_id},
        "subViews": [lbl],
        "font": font,
        "left": left,
        "top": top,
        "width": width,
        "height": height,
        "nameLabel": {"$ref": lbl["_id"]},
    }
    return comp, comp_id


def make_hidden_compartment(
    ids: IdGen,
    parent_id: str,
    model_id: str,
    vtype: str,
    left: int,
    top: int,
    width: int,
) -> Tuple[Dict[str, Any], str]:
    comp_id = ids.next("HC")
    comp = {
        "_type": vtype,
        "_id": comp_id,
        "_parent": {"$ref": parent_id},
        "model": {"$ref": model_id},
        "visible": False,
        "font": "Arial;12;0",
        "left": left,
        "top": top,
        "width": width,
        "height": 10,
    }
    return comp, comp_id


# ---------------------------------------------------------------------------
# 1. Use Case Diagram Builder
# ---------------------------------------------------------------------------

@dataclass
class UseCaseNodeSpec:
    key: str
    name: str
    row: str = "main"  # "main" | "top" | "bottom" | "stack"


@dataclass
class UseCaseEdgeSpec:
    kind: str  # "assoc" | "include" | "extend"
    src: str   # key of actor or use case
    dst: str   # key of use case


@dataclass
class UseCaseDiagramSpec:
    name: str
    subject_name: str
    left_actors: List[Tuple[str, str]]
    right_actors: List[Tuple[str, str]]
    use_cases: List[UseCaseNodeSpec]
    edges: List[UseCaseEdgeSpec]
    is_overview: bool = False


def build_usecase_diagram(
    ids: IdGen,
    pkg_id: str,
    spec: UseCaseDiagramSpec,
    shared_actors: Dict[str, Dict[str, Any]],
    pkg_owned: List[Dict[str, Any]],
) -> Dict[str, Any]:
    diag_id = ids.next("UCD")

    # Ensure actors exist in package
    def ensure_actor(key: str, label: str) -> Dict[str, Any]:
        if key not in shared_actors:
            actor = {
                "_type": "UMLActor",
                "_id": ids.next("ACT"),
                "_parent": {"$ref": pkg_id},
                "name": label,
                "ownedElements": [],
            }
            shared_actors[key] = actor
            pkg_owned.append(actor)
        return shared_actors[key]

    actor_models: Dict[str, Dict[str, Any]] = {}
    for k, lbl in spec.left_actors + spec.right_actors:
        actor_models[k] = ensure_actor(k, lbl)

    # Subject semantic element
    subj_id = ids.next("SUBJ")
    subj_owned: List[Dict[str, Any]] = []
    subj_model = {
        "_type": "UMLUseCaseSubject",
        "_id": subj_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.subject_name,
        "ownedElements": subj_owned,
    }
    pkg_owned.append(subj_model)

    # UseCase semantic elements
    uc_models: Dict[str, Dict[str, Any]] = {}
    for uc in spec.use_cases:
        uc_id = ids.next("UC")
        uc_obj = {
            "_type": "UMLUseCase",
            "_id": uc_id,
            "_parent": {"$ref": subj_id},
            "name": uc.name,
            "ownedElements": [],
        }
        uc_models[uc.key] = uc_obj
        subj_owned.append(uc_obj)

    # Layout calculation
    uc_rects: Dict[str, Tuple[int, int, int, int]] = {}

    if spec.is_overview:
        subj_w = 840
        subj_h = 560
        subj_x = 260
        subj_y = 40

        # 2 balanced columns with 36px vertical gap (dy = 84, h = 48)
        overview_pos = {
            "uc1": (475, 96),
            "uc3": (475, 180),
            "uc5": (475, 264),
            "uc4": (475, 348),
            "uc2": (885, 96),
            "uc6": (885, 180),
            "uc7": (885, 264),
            "uc8": (885, 348),
            "uc9": (885, 468),
        }
        for idx, uc in enumerate(spec.use_cases):
            w = calc_width(uc.name, min_w=240, char_w=7.8, pad=44)
            h = 48
            cx, y = overview_pos.get(uc.key, (subj_x + subj_w // 2, subj_y + 65 + idx * 84))
            x = cx - w // 2
            uc_rects[uc.key] = (x, y, w, h)
    else:
        top_ucs = [u for u in spec.use_cases if u.row == "top"]
        bot_ucs = [u for u in spec.use_cases if u.row == "bottom"]
        main_ucs = [u for u in spec.use_cases if u.row == "main"]

        def row_width(items: List[UseCaseNodeSpec]) -> int:
            if not items:
                return 0
            ws = [calc_width(u.name, min_w=175, char_w=7.6, pad=40) for u in items]
            return sum(ws) + max(0, len(items) - 1) * 44

        needed_w = max(row_width(top_ucs), row_width(bot_ucs), 520) + 100
        subj_w = max(840, needed_w)
        subj_x = 240
        subj_y = 40
        subj_h = 580

        # Place top row (stagger slightly if >= 4 to keep edges/labels super clean)
        if top_ucs:
            ws = [calc_width(u.name, min_w=175, char_w=7.6, pad=40) for u in top_ucs]
            total_w = sum(ws) + (len(top_ucs) - 1) * 44
            cur_x = subj_x + (subj_w - total_w) // 2
            for i, (u, w) in enumerate(zip(top_ucs, ws)):
                y_off = 95 if (len(top_ucs) < 4 or i % 2 == 0) else 150
                uc_rects[u.key] = (cur_x, subj_y + y_off - 40, w, 46)
                cur_x += w + 44

        # Place main use case in center
        for u in main_ucs:
            w = calc_width(u.name, min_w=230, char_w=7.8, pad=46)
            h = 52
            x = subj_x + (subj_w - w) // 2
            y = subj_y + (subj_h - h) // 2 - 10
            uc_rects[u.key] = (x, y, w, h)

        # Place bottom row
        if bot_ucs:
            ws = [calc_width(u.name, min_w=175, char_w=7.6, pad=40) for u in bot_ucs]
            total_w = sum(ws) + (len(bot_ucs) - 1) * 44
            cur_x = subj_x + (subj_w - total_w) // 2
            for i, (u, w) in enumerate(zip(bot_ucs, ws)):
                y_off = 440 if (len(bot_ucs) < 4 or i % 2 == 0) else 495
                uc_rects[u.key] = (cur_x, subj_y + y_off - 40, w, 46)
                cur_x += w + 44

    # Actor positions
    actor_rects: Dict[str, Tuple[int, int, int, int]] = {}
    if spec.is_overview:
        overview_actor_y = {
            "guest": 105,
            "candidate": 265,
            "recruiter": 175,
            "ai": 335,
            "admin": 455,
        }
        for k, lbl in spec.left_actors:
            aw = calc_width(lbl, min_w=80, char_w=7.2, pad=20)
            ah = 92
            ax = max(20, subj_x - aw - 75)
            ay = overview_actor_y.get(k, subj_y + 120)
            actor_rects[k] = (ax, ay, aw, ah)
        for k, lbl in spec.right_actors:
            aw = calc_width(lbl, min_w=80, char_w=7.2, pad=20)
            ah = 92
            ax = subj_x + subj_w + 75
            ay = overview_actor_y.get(k, subj_y + 120)
            actor_rects[k] = (ax, ay, aw, ah)
    else:
        if spec.left_actors:
            step = subj_h // (len(spec.left_actors) + 1)
            for idx, (k, lbl) in enumerate(spec.left_actors):
                aw = calc_width(lbl, min_w=80, char_w=7.2, pad=20)
                ah = 92
                ax = max(20, subj_x - aw - 80)
                ay = subj_y + step * (idx + 1) - ah // 2
                actor_rects[k] = (ax, ay, aw, ah)

        if spec.right_actors:
            step = subj_h // (len(spec.right_actors) + 1)
            for idx, (k, lbl) in enumerate(spec.right_actors):
                aw = calc_width(lbl, min_w=80, char_w=7.2, pad=20)
                ah = 92
                ax = subj_x + subj_w + 80
                ay = subj_y + step * (idx + 1) - ah // 2
                actor_rects[k] = (ax, ay, aw, ah)

    owned_views: List[Dict[str, Any]] = []

    # Subject View
    subj_view_id = ids.next("SV")
    subj_nc, subj_nc_id = make_name_compartment(
        ids, subj_view_id, subj_id, spec.subject_name, subj_x, subj_y, subj_w, 24, "Arial;13;1"
    )
    owned_views.append(
        {
            "_type": "UMLUseCaseSubjectView",
            "_id": subj_view_id,
            "_parent": {"$ref": diag_id},
            "model": {"$ref": subj_id},
            "subViews": [subj_nc],
            "font": "Arial;13;0",
            "left": subj_x,
            "top": subj_y,
            "width": subj_w,
            "height": subj_h,
            "nameCompartment": {"$ref": subj_nc_id},
        }
    )

    # Actor Views
    node_view_ids: Dict[str, str] = {}
    all_rects: Dict[str, Tuple[int, int, int, int]] = {}
    for k, lbl in spec.left_actors + spec.right_actors:
        ax, ay, aw, ah = actor_rects[k]
        av_id = ids.next("AV")
        actor_mid = actor_models[k]["_id"]
        nc, nc_id = make_name_compartment(
            ids, av_id, actor_mid, lbl, ax, ay + ah - 22, aw, 22, "Arial;12;1"
        )
        ac, ac_id = make_hidden_compartment(ids, av_id, actor_mid, "UMLAttributeCompartmentView", ax, ay + ah, aw)
        oc, oc_id = make_hidden_compartment(ids, av_id, actor_mid, "UMLOperationCompartmentView", ax, ay + ah, aw)
        rc, rc_id = make_hidden_compartment(ids, av_id, actor_mid, "UMLReceptionCompartmentView", ax, ay + ah, aw)
        tc, tc_id = make_hidden_compartment(ids, av_id, actor_mid, "UMLTemplateParameterCompartmentView", ax, ay + ah, aw)
        owned_views.append(
            {
                "_type": "UMLActorView",
                "_id": av_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": actor_mid},
                "subViews": [nc, ac, oc, rc, tc],
                "font": "Arial;12;0",
                "left": ax,
                "top": ay,
                "width": aw,
                "height": ah,
                "suppressAttributes": True,
                "suppressOperations": True,
                "nameCompartment": {"$ref": nc_id},
                "attributeCompartment": {"$ref": ac_id},
                "operationCompartment": {"$ref": oc_id},
                "receptionCompartment": {"$ref": rc_id},
                "templateParameterCompartment": {"$ref": tc_id},
            }
        )
        node_view_ids[k] = av_id
        all_rects[k] = (ax, ay, aw, ah)

    # Use Case Views
    for uc in spec.use_cases:
        ux, uy, uw, uh = uc_rects[uc.key]
        uv_id = ids.next("UV")
        uc_mid = uc_models[uc.key]["_id"]
        nc, nc_id = make_name_compartment(
            ids, uv_id, uc_mid, uc.name, ux + 8, uy + 8, uw - 16, uh - 16, "Arial;12;0"
        )
        ac, ac_id = make_hidden_compartment(ids, uv_id, uc_mid, "UMLAttributeCompartmentView", ux, uy + uh, uw)
        oc, oc_id = make_hidden_compartment(ids, uv_id, uc_mid, "UMLOperationCompartmentView", ux, uy + uh, uw)
        rc, rc_id = make_hidden_compartment(ids, uv_id, uc_mid, "UMLReceptionCompartmentView", ux, uy + uh, uw)
        tc, tc_id = make_hidden_compartment(ids, uv_id, uc_mid, "UMLTemplateParameterCompartmentView", ux, uy + uh, uw)
        epc, epc_id = make_hidden_compartment(ids, uv_id, uc_mid, "UMLExtensionPointCompartmentView", ux, uy + uh, uw)
        owned_views.append(
            {
                "_type": "UMLUseCaseView",
                "_id": uv_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": uc_mid},
                "subViews": [nc, ac, oc, rc, tc, epc],
                "font": "Arial;12;0",
                "left": ux,
                "top": uy,
                "width": uw,
                "height": uh,
                "suppressAttributes": True,
                "suppressOperations": True,
                "nameCompartment": {"$ref": nc_id},
                "attributeCompartment": {"$ref": ac_id},
                "operationCompartment": {"$ref": oc_id},
                "receptionCompartment": {"$ref": rc_id},
                "templateParameterCompartment": {"$ref": tc_id},
                "extensionPointCompartment": {"$ref": epc_id},
            }
        )
        node_view_ids[uc.key] = uv_id
        all_rects[uc.key] = (ux, uy, uw, uh)

    # Edges (Associations, Includes, Extends)
    for edge in spec.edges:
        if edge.kind == "assoc":
            src_model = actor_models.get(edge.src) or uc_models[edge.src]
            dst_model = uc_models.get(edge.dst) or actor_models[edge.dst]
            assoc_id = ids.next("ASSOC")
            assoc_model = {
                "_type": "UMLAssociation",
                "_id": assoc_id,
                "_parent": {"$ref": src_model["_id"]},
                "end1": {
                    "_type": "UMLAssociationEnd",
                    "_id": ids.next("AE"),
                    "_parent": {"$ref": assoc_id},
                    "reference": {"$ref": src_model["_id"]},
                },
                "end2": {
                    "_type": "UMLAssociationEnd",
                    "_id": ids.next("AE"),
                    "_parent": {"$ref": assoc_id},
                    "reference": {"$ref": dst_model["_id"]},
                },
            }
            src_model["ownedElements"].append(assoc_model)
            pts, _ = edge_points_str(all_rects[edge.src], all_rects[edge.dst])
            owned_views.append(
                {
                    "_type": "UMLAssociationView",
                    "_id": ids.next("ASV"),
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": assoc_id},
                    "font": "Arial;12;0",
                    "head": {"$ref": node_view_ids[edge.dst]},
                    "tail": {"$ref": node_view_ids[edge.src]},
                    "lineStyle": 0,
                    "points": pts,
                }
            )
        elif edge.kind in ("include", "extend"):
            src_uc = uc_models[edge.src]
            dst_uc = uc_models[edge.dst]
            sem_type = "UMLInclude" if edge.kind == "include" else "UMLExtend"
            view_type = "UMLIncludeView" if edge.kind == "include" else "UMLExtendView"
            stereo_txt = "«include»" if edge.kind == "include" else "«extend»"

            rel_id = ids.next("REL")
            rel_model = {
                "_type": sem_type,
                "_id": rel_id,
                "_parent": {"$ref": src_uc["_id"]},
                "source": {"$ref": src_uc["_id"]},
                "target": {"$ref": dst_uc["_id"]},
            }
            src_uc["ownedElements"].append(rel_model)

            pts, mid = edge_points_str(all_rects[edge.src], all_rects[edge.dst])
            ev_id = ids.next("RV")
            stereo_lbl = make_label_view(
                ids,
                ev_id,
                rel_id,
                stereo_txt,
                left=mid[0] - 34,
                top=mid[1] - 10,
                width=68,
                height=16,
                font="Arial;11;0",
                vtype="EdgeLabelView",
            )
            owned_views.append(
                {
                    "_type": view_type,
                    "_id": ev_id,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": rel_id},
                    "subViews": [stereo_lbl],
                    "font": "Arial;11;0",
                    "head": {"$ref": node_view_ids[edge.dst]},
                    "tail": {"$ref": node_view_ids[edge.src]},
                    "lineStyle": 0,
                    "points": pts,
                    "stereotypeLabel": {"$ref": stereo_lbl["_id"]},
                }
            )

    return {
        "_type": "UMLUseCaseDiagram",
        "_id": diag_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.name,
        "ownedViews": owned_views,
    }


# ---------------------------------------------------------------------------
# 2. Activity Diagram Builder (with Vertical Swimlanes)
# ---------------------------------------------------------------------------

@dataclass
class ActNodeSpec:
    key: str
    kind: str  # "initial" | "action" | "decision" | "final"
    lane: int  # 0-based swimlane index
    row: int   # 0-based vertical grid row
    name: str = ""


@dataclass
class ActEdgeSpec:
    src: str
    dst: str
    guard: str = ""
    route_hint: str = "auto"


@dataclass
class ActivityDiagramSpec:
    name: str
    lanes: List[str]
    nodes: List[ActNodeSpec]
    edges: List[ActEdgeSpec]


def build_activity_diagram(
    ids: IdGen, pkg_id: str, spec: ActivityDiagramSpec
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    act_id = ids.next("ACTM")
    diag_id = ids.next("ACTD")

    groups: List[Dict[str, Any]] = []
    sem_nodes: List[Dict[str, Any]] = []
    sem_edges: List[Dict[str, Any]] = []

    lane_models: List[Dict[str, Any]] = []
    for lane_name in spec.lanes:
        p_id = ids.next("PART")
        part = {
            "_type": "UMLActivityPartition",
            "_id": p_id,
            "_parent": {"$ref": act_id},
            "name": lane_name,
        }
        groups.append(part)
        lane_models.append(part)

    node_models: Dict[str, Dict[str, Any]] = {}
    type_map = {
        "initial": "UMLInitialNode",
        "action": "UMLAction",
        "decision": "UMLDecisionNode",
        "final": "UMLActivityFinalNode",
    }
    for n in spec.nodes:
        nid = ids.next("AN")
        nobj: Dict[str, Any] = {
            "_type": type_map[n.kind],
            "_id": nid,
            "_parent": {"$ref": act_id},
            "name": n.name,
        }
        sem_nodes.append(nobj)
        node_models[n.key] = nobj

    # Layout constants
    lane_w = 270
    start_x = 40
    start_y = 40
    header_h = 34
    row_step = 94
    max_row = max((n.row for n in spec.nodes), default=1)
    lane_h = header_h + 60 + (max_row + 1) * row_step

    owned_views: List[Dict[str, Any]] = []

    # Swimlane Views
    for idx, lane_name in enumerate(spec.lanes):
        lx = start_x + idx * lane_w
        sw_id = ids.next("SW")
        lbl = make_label_view(
            ids,
            sw_id,
            lane_models[idx]["_id"],
            lane_name,
            left=lx + 8,
            top=start_y + 6,
            width=lane_w - 16,
            height=22,
            font="Arial;13;1",
        )
        owned_views.append(
            {
                "_type": "UMLSwimlaneView",
                "_id": sw_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": lane_models[idx]["_id"]},
                "subViews": [lbl],
                "font": "Arial;13;1",
                "left": lx,
                "top": start_y,
                "width": lane_w,
                "height": lane_h,
                "isVertical": True,
                "nameLabel": {"$ref": lbl["_id"]},
            }
        )

    # Node Views
    node_view_ids: Dict[str, str] = {}
    node_rects: Dict[str, Tuple[int, int, int, int]] = {}
    for n in spec.nodes:
        lane_cx = start_x + n.lane * lane_w + lane_w // 2
        row_cy = start_y + header_h + 55 + n.row * row_step
        m_id = node_models[n.key]["_id"]

        if n.kind == "initial":
            w, h = 22, 22
            x, y = lane_cx - w // 2, row_cy - h // 2
            vid = ids.next("IV")
            owned_views.append(
                {
                    "_type": "UMLInitialNodeView",
                    "_id": vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": m_id},
                    "left": x,
                    "top": y,
                    "width": w,
                    "height": h,
                }
            )
        elif n.kind == "final":
            w, h = 26, 26
            x, y = lane_cx - w // 2, row_cy - h // 2
            vid = ids.next("FV")
            owned_views.append(
                {
                    "_type": "UMLActivityFinalNodeView",
                    "_id": vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": m_id},
                    "left": x,
                    "top": y,
                    "width": w,
                    "height": h,
                }
            )
        elif n.kind == "decision":
            w, h = 44, 44
            x, y = lane_cx - w // 2, row_cy - h // 2
            vid = ids.next("DV")
            owned_views.append(
                {
                    "_type": "UMLDecisionNodeView",
                    "_id": vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": m_id},
                    "left": x,
                    "top": y,
                    "width": w,
                    "height": h,
                }
            )
        else:  # action
            w = min(lane_w - 30, calc_width(n.name, min_w=175, char_w=7.3, pad=30))
            h = calc_height(n.name, min_h=44, line_h=17, pad=18)
            x, y = lane_cx - w // 2, row_cy - h // 2
            vid = ids.next("ACV")
            nc, nc_id = make_name_compartment(
                ids, vid, m_id, n.name, x + 4, y + 4, w - 8, h - 8, "Arial;12;0"
            )
            owned_views.append(
                {
                    "_type": "UMLActionView",
                    "_id": vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": m_id},
                    "subViews": [nc],
                    "font": "Arial;12;0",
                    "left": x,
                    "top": y,
                    "width": w,
                    "height": h,
                    "nameCompartment": {"$ref": nc_id},
                }
            )

        node_view_ids[n.key] = vid
        node_rects[n.key] = (x, y, w, h)

    # Control Flow Edges
    for e in spec.edges:
        eid = ids.next("CF")
        eobj: Dict[str, Any] = {
            "_type": "UMLControlFlow",
            "_id": eid,
            "_parent": {"$ref": act_id},
            "source": {"$ref": node_models[e.src]["_id"]},
            "target": {"$ref": node_models[e.dst]["_id"]},
        }
        if e.guard:
            eobj["guard"] = e.guard
        sem_edges.append(eobj)

        pts, mid = ortho_points_str(
            node_rects[e.src], node_rects[e.dst], route_hint=e.route_hint
        )
        ev_id = ids.next("CFV")
        sub_views: List[Dict[str, Any]] = []
        view_obj: Dict[str, Any] = {
            "_type": "UMLControlFlowView",
            "_id": ev_id,
            "_parent": {"$ref": diag_id},
            "model": {"$ref": eid},
            "subViews": sub_views,
            "font": "Arial;11;0",
            "head": {"$ref": node_view_ids[e.dst]},
            "tail": {"$ref": node_view_ids[e.src]},
            "lineStyle": 0,
            "points": pts,
        }
        if e.guard:
            gw = calc_width(e.guard, min_w=60, char_w=6.8, pad=16)
            glbl = make_label_view(
                ids,
                ev_id,
                eid,
                f"[{e.guard}]",
                left=mid[0] - gw // 2,
                top=mid[1] - 8,
                width=gw,
                height=16,
                font="Arial;11;0",
                vtype="EdgeLabelView",
            )
            sub_views.append(glbl)
            view_obj["guardLabel"] = {"$ref": glbl["_id"]}

        owned_views.append(view_obj)

    diag_obj = {
        "_type": "UMLActivityDiagram",
        "_id": diag_id,
        "_parent": {"$ref": act_id},
        "name": spec.name,
        "ownedViews": owned_views,
    }
    act_obj = {
        "_type": "UMLActivity",
        "_id": act_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.name,
        "ownedElements": [diag_obj],
        "groups": groups,
        "nodes": sem_nodes,
        "edges": sem_edges,
    }
    return act_obj, diag_obj


# ---------------------------------------------------------------------------
# 3. Sequence Diagram Builder
# ---------------------------------------------------------------------------

@dataclass
class SeqMsgSpec:
    src: str
    dst: str
    name: str
    sort: str = "synchCall"  # "synchCall" | "reply"


@dataclass
class SequenceDiagramSpec:
    name: str
    lifelines: List[Tuple[str, str]]
    messages: List[SeqMsgSpec]


def build_sequence_diagram(
    ids: IdGen, pkg_id: str, spec: SequenceDiagramSpec
) -> Dict[str, Any]:
    collab_id = ids.next("COL")
    inter_id = ids.next("INT")
    diag_id = ids.next("SEQD")

    participants: List[Dict[str, Any]] = []
    sem_messages: List[Dict[str, Any]] = []
    ll_models: Dict[str, Dict[str, Any]] = {}

    for key, label in spec.lifelines:
        ll_id = ids.next("LL")
        ll_obj = {
            "_type": "UMLLifeline",
            "_id": ll_id,
            "_parent": {"$ref": inter_id},
            "name": label,
        }
        participants.append(ll_obj)
        ll_models[key] = ll_obj

    # Layout
    dx = 235
    start_x = 50
    top_y = 40
    head_h = 42
    msg_start_y = 125
    msg_step_y = 56
    total_h = max(460, msg_start_y + len(spec.messages) * msg_step_y + 70)

    owned_views: List[Dict[str, Any]] = []
    ll_view_ids: Dict[str, str] = {}
    ll_cx: Dict[str, int] = {}

    for idx, (key, label) in enumerate(spec.lifelines):
        lw = calc_width(label, min_w=135, char_w=7.5, pad=32)
        lx = start_x + idx * dx
        cx = lx + lw // 2
        ll_cx[key] = cx
        llv_id = ids.next("LLV")
        ll_view_ids[key] = llv_id
        head_id = ids.next("LLH")
        line_id = ids.next("LLL")
        nc, nc_id = make_name_compartment(
            ids, head_id, ll_models[key]["_id"], label, lx + 4, top_y + 4, lw - 8, head_h - 8, "Arial;12;1"
        )
        head_view = {
            "_type": "UMLSeqLifelineHeadView",
            "_id": head_id,
            "_parent": {"$ref": llv_id},
            "model": {"$ref": ll_models[key]["_id"]},
            "subViews": [nc],
            "font": "Arial;12;1",
            "left": lx,
            "top": top_y,
            "width": lw,
            "height": head_h,
            "nameCompartment": {"$ref": nc_id},
        }
        line_view = {
            "_type": "UMLLinePartView",
            "_id": line_id,
            "_parent": {"$ref": llv_id},
            "model": {"$ref": ll_models[key]["_id"]},
            "left": cx,
            "top": top_y + head_h,
            "width": 1,
            "height": total_h - head_h,
        }
        owned_views.append(
            {
                "_type": "UMLSeqLifelineView",
                "_id": llv_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": ll_models[key]["_id"]},
                "subViews": [head_view, line_view],
                "font": "Arial;12;0",
                "left": lx,
                "top": top_y,
                "width": lw,
                "height": total_h,
                "head": {"$ref": head_id},
                "linePart": {"$ref": line_id},
            }
        )

    # Messages & Activation bars
    for idx, msg in enumerate(spec.messages):
        y = msg_start_y + idx * msg_step_y
        mid = ids.next("MSG")
        m_obj = {
            "_type": "UMLMessage",
            "_id": mid,
            "_parent": {"$ref": inter_id},
            "name": msg.name,
            "messageSort": msg.sort,
            "source": {"$ref": ll_models[msg.src]["_id"]},
            "target": {"$ref": ll_models[msg.dst]["_id"]},
        }
        sem_messages.append(m_obj)

        x1 = ll_cx[msg.src]
        x2 = ll_cx[msg.dst]

        # Activation bar on receiver for synchCall
        if msg.sort == "synchCall":
            act_h = 34
            owned_views.append(
                {
                    "_type": "UMLActivationView",
                    "_id": ids.next("ACTV"),
                    "_parent": {"$ref": diag_id},
                    "left": x2 - 6,
                    "top": y,
                    "width": 13,
                    "height": act_h,
                }
            )

        mv_id = ids.next("MV")
        lbl_w = calc_width(msg.name, min_w=120, char_w=7.0, pad=20)
        if x1 == x2:
            # Self-call loop
            pts = f"{x1}:{y};{x1 + 45}:{y};{x1 + 45}:{y + 26};{x1}:{y + 26}"
            lbl_x = x1 + 52
            lbl_y = y + 4
        else:
            pts = f"{x1}:{y};{x2}:{y}"
            lbl_x = (x1 + x2) // 2 - lbl_w // 2
            lbl_y = y - 20

        nlbl = make_label_view(
            ids,
            mv_id,
            mid,
            msg.name,
            left=lbl_x,
            top=lbl_y,
            width=lbl_w,
            height=18,
            font="Arial;11;0",
            vtype="EdgeLabelView",
        )
        owned_views.append(
            {
                "_type": "UMLSeqMessageView",
                "_id": mv_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": mid},
                "subViews": [nlbl],
                "font": "Arial;11;0",
                "head": {"$ref": ll_view_ids[msg.dst]},
                "tail": {"$ref": ll_view_ids[msg.src]},
                "lineStyle": 0,
                "points": pts,
                "nameLabel": {"$ref": nlbl["_id"]},
            }
        )

    diag_obj = {
        "_type": "UMLSequenceDiagram",
        "_id": diag_id,
        "_parent": {"$ref": inter_id},
        "name": spec.name,
        "ownedViews": owned_views,
    }
    inter_obj = {
        "_type": "UMLInteraction",
        "_id": inter_id,
        "_parent": {"$ref": collab_id},
        "name": f"{spec.name}_Interaction",
        "ownedElements": [diag_obj],
        "participants": participants,
        "messages": sem_messages,
    }
    collab_obj = {
        "_type": "UMLCollaboration",
        "_id": collab_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.name,
        "ownedElements": [inter_obj],
    }
    return collab_obj


# ---------------------------------------------------------------------------
# 4. CareerGap AI-V2.0 Diagram Specifications (20 Diagrams)
# ---------------------------------------------------------------------------

def get_usecase_specs() -> List[UseCaseDiagramSpec]:
    return [
        # UC_00: Overview
        UseCaseDiagramSpec(
            name="UC_00_TongQuat",
            subject_name="Hệ thống CareerGap AI-V2.0",
            is_overview=True,
            left_actors=[
                ("guest", "Khách (Guest)"),
                ("candidate", "Ứng viên (Candidate)"),
            ],
            right_actors=[
                ("recruiter", "Nhà tuyển dụng (Recruiter)"),
                ("admin", "Quản trị viên (Admin)"),
                ("ai", "Hệ thống AI"),
            ],
            use_cases=[
                UseCaseNodeSpec("uc1", "Khám phá việc làm IT & nội dung"),
                UseCaseNodeSpec("uc2", "Xác thực & quản lý tài khoản"),
                UseCaseNodeSpec("uc3", "Quản lý hồ sơ & kỹ năng cá nhân"),
                UseCaseNodeSpec("uc4", "Phân tích Career Gap & lộ trình AI"),
                UseCaseNodeSpec("uc5", "Ứng tuyển & theo dõi đơn ứng tuyển"),
                UseCaseNodeSpec("uc6", "Onboarding & xác minh doanh nghiệp"),
                UseCaseNodeSpec("uc7", "Quản lý tin tuyển dụng"),
                UseCaseNodeSpec("uc8", "Sàng lọc ứng viên & phỏng vấn AI"),
                UseCaseNodeSpec("uc9", "Quản trị, kiểm duyệt & xử lý vi phạm"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "guest", "uc1"),
                UseCaseEdgeSpec("assoc", "guest", "uc2"),
                UseCaseEdgeSpec("assoc", "guest", "uc4"),
                UseCaseEdgeSpec("assoc", "candidate", "uc1"),
                UseCaseEdgeSpec("assoc", "candidate", "uc2"),
                UseCaseEdgeSpec("assoc", "candidate", "uc3"),
                UseCaseEdgeSpec("assoc", "candidate", "uc4"),
                UseCaseEdgeSpec("assoc", "candidate", "uc5"),
                UseCaseEdgeSpec("assoc", "recruiter", "uc2"),
                UseCaseEdgeSpec("assoc", "recruiter", "uc6"),
                UseCaseEdgeSpec("assoc", "recruiter", "uc7"),
                UseCaseEdgeSpec("assoc", "recruiter", "uc8"),
                UseCaseEdgeSpec("assoc", "admin", "uc2"),
                UseCaseEdgeSpec("assoc", "admin", "uc9"),
                UseCaseEdgeSpec("assoc", "ai", "uc4"),
                UseCaseEdgeSpec("assoc", "ai", "uc7"),
                UseCaseEdgeSpec("assoc", "ai", "uc8"),
            ],
        ),
        # UC_01
        UseCaseDiagramSpec(
            name="UC_01_KhamPhaViecLam",
            subject_name="Khám phá việc làm IT & nội dung",
            left_actors=[
                ("guest", "Khách (Guest)"),
                ("candidate", "Ứng viên (Candidate)"),
            ],
            right_actors=[],
            use_cases=[
                UseCaseNodeSpec("main", "Khám phá việc làm IT & nội dung", "main"),
                UseCaseNodeSpec("s1", "Tìm kiếm & lọc việc làm IT", "top"),
                UseCaseNodeSpec("s2", "Xem chi tiết việc làm", "top"),
                UseCaseNodeSpec("s3", "Xem công ty & Top Employers", "top"),
                UseCaseNodeSpec("s4", "Đọc bài viết IT Blog", "bottom"),
                UseCaseNodeSpec("s5", "Chuyển đổi ngôn ngữ EN / VI", "bottom"),
                UseCaseNodeSpec("s6", "Gửi phản hồi góp ý", "bottom"),
                UseCaseNodeSpec("s7", "Báo cáo tin tuyển dụng vi phạm", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "guest", "main"),
                UseCaseEdgeSpec("assoc", "candidate", "main"),
                UseCaseEdgeSpec("assoc", "candidate", "s7"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("include", "main", "s2"),
                UseCaseEdgeSpec("extend", "s3", "main"),
                UseCaseEdgeSpec("extend", "s4", "main"),
                UseCaseEdgeSpec("extend", "s5", "main"),
                UseCaseEdgeSpec("extend", "s6", "main"),
                UseCaseEdgeSpec("extend", "s7", "s2"),
            ],
        ),
        # UC_02
        UseCaseDiagramSpec(
            name="UC_02_XacThucTaiKhoan",
            subject_name="Xác thực & quản lý tài khoản",
            left_actors=[
                ("guest", "Khách (Guest)"),
                ("candidate", "Ứng viên (Candidate)"),
            ],
            right_actors=[
                ("recruiter", "Nhà tuyển dụng (Recruiter)"),
                ("admin", "Quản trị viên (Admin)"),
            ],
            use_cases=[
                UseCaseNodeSpec("main", "Xác thực & quản lý tài khoản", "main"),
                UseCaseNodeSpec("s1", "Đăng ký tài khoản (Candidate/Recruiter)", "top"),
                UseCaseNodeSpec("s2", "Xác minh Email bằng Token", "top"),
                UseCaseNodeSpec("s3", "Đăng nhập Email & Mật khẩu", "bottom"),
                UseCaseNodeSpec("s4", "Đăng nhập 1-Click Demo / Sandbox", "bottom"),
                UseCaseNodeSpec("s5", "Đăng xuất & quản lý phiên Cookie", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "guest", "main"),
                UseCaseEdgeSpec("assoc", "candidate", "main"),
                UseCaseEdgeSpec("assoc", "recruiter", "main"),
                UseCaseEdgeSpec("assoc", "admin", "main"),
                UseCaseEdgeSpec("extend", "s1", "main"),
                UseCaseEdgeSpec("include", "s1", "s2"),
                UseCaseEdgeSpec("include", "main", "s3"),
                UseCaseEdgeSpec("extend", "s4", "main"),
                UseCaseEdgeSpec("include", "main", "s5"),
            ],
        ),
        # UC_03
        UseCaseDiagramSpec(
            name="UC_03_HoSoUngVien",
            subject_name="Quản lý hồ sơ & kỹ năng cá nhân",
            left_actors=[("candidate", "Ứng viên (Candidate)")],
            right_actors=[],
            use_cases=[
                UseCaseNodeSpec("main", "Quản lý hồ sơ & kỹ năng cá nhân", "main"),
                UseCaseNodeSpec("s1", "Xem hồ sơ cá nhân", "top"),
                UseCaseNodeSpec("s2", "Cập nhật họ tên & kỹ năng", "top"),
                UseCaseNodeSpec("s3", "Đồng bộ kỹ năng sang Career Gap Studio", "bottom"),
                UseCaseNodeSpec("s4", "Xem lịch sử phân tích & ứng tuyển", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "candidate", "main"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("include", "main", "s2"),
                UseCaseEdgeSpec("include", "main", "s3"),
                UseCaseEdgeSpec("extend", "s4", "main"),
            ],
        ),
        # UC_04
        UseCaseDiagramSpec(
            name="UC_04_PhanTichCareerGap",
            subject_name="Phân tích Career Gap & lộ trình AI",
            left_actors=[
                ("guest", "Khách (Guest)"),
                ("candidate", "Ứng viên (Candidate)"),
            ],
            right_actors=[("ai", "Hệ thống AI")],
            use_cases=[
                UseCaseNodeSpec("main", "Phân tích Career Gap & lộ trình AI", "main"),
                UseCaseNodeSpec("s1", "Tải CV (PDF/Text) & trích xuất cấu trúc", "top"),
                UseCaseNodeSpec("s2", "Chọn Job mục tiêu hoặc Parse JD", "top"),
                UseCaseNodeSpec("s3", "Cấu hình tùy chọn lộ trình học", "top"),
                UseCaseNodeSpec("s4", "Chấm điểm Evidence-Gated & sinh lộ trình", "bottom"),
                UseCaseNodeSpec("s5", "Theo dõi checklist & so sánh Diff", "bottom"),
                UseCaseNodeSpec("s6", "Xuất lộ trình Markdown (.md)", "bottom"),
                UseCaseNodeSpec("s7", "Quản lý & xóa lịch sử phân tích", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "guest", "main"),
                UseCaseEdgeSpec("assoc", "candidate", "main"),
                UseCaseEdgeSpec("assoc", "ai", "s4"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("include", "main", "s2"),
                UseCaseEdgeSpec("extend", "s3", "main"),
                UseCaseEdgeSpec("include", "main", "s4"),
                UseCaseEdgeSpec("extend", "s5", "main"),
                UseCaseEdgeSpec("extend", "s6", "main"),
                UseCaseEdgeSpec("extend", "s7", "main"),
            ],
        ),
        # UC_05
        UseCaseDiagramSpec(
            name="UC_05_UngTuyenViecLam",
            subject_name="Ứng tuyển & theo dõi đơn ứng tuyển",
            left_actors=[("candidate", "Ứng viên (Candidate)")],
            right_actors=[],
            use_cases=[
                UseCaseNodeSpec("main", "Ứng tuyển & theo dõi đơn ứng tuyển", "main"),
                UseCaseNodeSpec("s1", "Nhập CV & thư giới thiệu", "top"),
                UseCaseNodeSpec("s2", "Kiểm tra toàn vẹn & đính kèm điểm AI", "top"),
                UseCaseNodeSpec("s3", "Nộp hoặc cập nhật đơn ứng tuyển", "bottom"),
                UseCaseNodeSpec("s4", "Theo dõi trạng thái đơn (My Applications)", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "candidate", "main"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("include", "main", "s2"),
                UseCaseEdgeSpec("include", "main", "s3"),
                UseCaseEdgeSpec("extend", "s4", "main"),
            ],
        ),
        # UC_06
        UseCaseDiagramSpec(
            name="UC_06_OnboardingDoanhNghiep",
            subject_name="Onboarding & xác minh doanh nghiệp",
            left_actors=[("recruiter", "Nhà tuyển dụng (Recruiter)")],
            right_actors=[],
            use_cases=[
                UseCaseNodeSpec("main", "Onboarding & xác minh doanh nghiệp", "main"),
                UseCaseNodeSpec("s1", "Khai báo công ty & mã số thuế", "top"),
                UseCaseNodeSpec("s2", "Gửi yêu cầu gia nhập công ty có sẵn", "top"),
                UseCaseNodeSpec("s3", "Duyệt yêu cầu gia nhập (Company Owner)", "top"),
                UseCaseNodeSpec("s4", "Tải lên giấy phép kinh doanh", "bottom"),
                UseCaseNodeSpec("s5", "Theo dõi trạng thái xác minh", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "recruiter", "main"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("extend", "s2", "s1"),
                UseCaseEdgeSpec("extend", "s3", "main"),
                UseCaseEdgeSpec("include", "main", "s4"),
                UseCaseEdgeSpec("include", "main", "s5"),
            ],
        ),
        # UC_07
        UseCaseDiagramSpec(
            name="UC_07_QuanLyTinTuyenDung",
            subject_name="Quản lý tin tuyển dụng",
            left_actors=[("recruiter", "Nhà tuyển dụng (Recruiter)")],
            right_actors=[("ai", "Hệ thống AI")],
            use_cases=[
                UseCaseNodeSpec("main", "Quản lý tin tuyển dụng", "main"),
                UseCaseNodeSpec("s1", "Tự động điền JD bằng AI (Parse JD)", "top"),
                UseCaseNodeSpec("s2", "Đăng tin tuyển dụng mới", "top"),
                UseCaseNodeSpec("s3", "Kiểm duyệt từ khóa tự động", "bottom"),
                UseCaseNodeSpec("s4", "Chỉnh sửa tin tuyển dụng", "bottom"),
                UseCaseNodeSpec("s5", "Đóng / Mở hiển thị tin", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "recruiter", "main"),
                UseCaseEdgeSpec("assoc", "ai", "s1"),
                UseCaseEdgeSpec("extend", "s1", "s2"),
                UseCaseEdgeSpec("include", "main", "s2"),
                UseCaseEdgeSpec("include", "s2", "s3"),
                UseCaseEdgeSpec("extend", "s4", "main"),
                UseCaseEdgeSpec("extend", "s5", "main"),
            ],
        ),
        # UC_08
        UseCaseDiagramSpec(
            name="UC_08_SangLocAI_PhongVan",
            subject_name="Sàng lọc ứng viên & phỏng vấn AI",
            left_actors=[("recruiter", "Nhà tuyển dụng (Recruiter)")],
            right_actors=[("ai", "Hệ thống AI")],
            use_cases=[
                UseCaseNodeSpec("main", "Sàng lọc ứng viên & phỏng vấn AI", "main"),
                UseCaseNodeSpec("s1", "Xem danh sách hồ sơ ứng tuyển", "top"),
                UseCaseNodeSpec("s2", "Nạp CV mẫu / tải lên batch CV", "top"),
                UseCaseNodeSpec("s3", "Chấm điểm & xếp hạng ứng viên bằng AI", "bottom"),
                UseCaseNodeSpec("s4", "Sinh câu hỏi phỏng vấn AI", "bottom"),
                UseCaseNodeSpec("s5", "Cập nhật trạng thái đơn ứng tuyển", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "recruiter", "main"),
                UseCaseEdgeSpec("assoc", "ai", "s3"),
                UseCaseEdgeSpec("assoc", "ai", "s4"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("extend", "s2", "main"),
                UseCaseEdgeSpec("include", "main", "s3"),
                UseCaseEdgeSpec("extend", "s4", "main"),
                UseCaseEdgeSpec("include", "main", "s5"),
            ],
        ),
        # UC_09
        UseCaseDiagramSpec(
            name="UC_09_QuanTriHeThong",
            subject_name="Quản trị, kiểm duyệt & xử lý vi phạm",
            left_actors=[("admin", "Quản trị viên (Admin)")],
            right_actors=[],
            use_cases=[
                UseCaseNodeSpec("main", "Quản trị, kiểm duyệt & xử lý vi phạm", "main"),
                UseCaseNodeSpec("s1", "Xem thống kê hệ thống", "top"),
                UseCaseNodeSpec("s2", "Duyệt / Từ chối xác minh công ty", "top"),
                UseCaseNodeSpec("s3", "Kiểm duyệt tin tuyển dụng bị gắn cờ", "top"),
                UseCaseNodeSpec("s4", "Xử lý báo cáo vi phạm", "bottom"),
                UseCaseNodeSpec("s5", "Quản lý & đình chỉ tài khoản", "bottom"),
                UseCaseNodeSpec("s6", "Ghi nhật ký kiểm toán (Audit Log)", "bottom"),
            ],
            edges=[
                UseCaseEdgeSpec("assoc", "admin", "main"),
                UseCaseEdgeSpec("include", "main", "s1"),
                UseCaseEdgeSpec("include", "main", "s2"),
                UseCaseEdgeSpec("include", "main", "s3"),
                UseCaseEdgeSpec("include", "main", "s4"),
                UseCaseEdgeSpec("extend", "s5", "main"),
                UseCaseEdgeSpec("include", "main", "s6"),
            ],
        ),
    ]


def get_activity_specs() -> List[ActivityDiagramSpec]:
    return [
        # ACT_00: System Overview
        ActivityDiagramSpec(
            name="ACT_00_TongQuatHeThong",
            lanes=[
                "Ứng viên / Khách",
                "WebApp (Next.js)",
                "Hệ thống AI",
                "Nhà tuyển dụng",
                "Quản trị viên",
            ],
            nodes=[
                ActNodeSpec("init", "initial", 0, 0),
                ActNodeSpec("a1", "action", 0, 1, "Truy cập & tìm kiếm việc làm IT"),
                ActNodeSpec("a2", "action", 1, 1, "Hiển thị danh sách Job đã duyệt"),
                ActNodeSpec("a3", "action", 0, 2, "Mở Career Gap Studio & nhập CV"),
                ActNodeSpec("a4", "action", 2, 2, "Phân tích Evidence-Gated & sinh lộ trình"),
                ActNodeSpec("a5", "action", 0, 3, "Nộp đơn ứng tuyển (Apply Job)"),
                ActNodeSpec("a6", "action", 1, 3, "Kiểm tra toàn vẹn CV & lưu JobApplication"),
                ActNodeSpec("a7", "action", 3, 4, "Đăng tin & chạy AI Screen ứng viên"),
                ActNodeSpec("a8", "action", 2, 4, "Chấm điểm CV & sinh câu hỏi phỏng vấn"),
                ActNodeSpec("a9", "action", 3, 5, "Cập nhật trạng thái (Shortlisted / Rejected)"),
                ActNodeSpec("a10", "action", 4, 6, "Xác minh công ty, duyệt Job & xử lý Report"),
                ActNodeSpec("fin", "final", 4, 7),
            ],
            edges=[
                ActEdgeSpec("init", "a1"),
                ActEdgeSpec("a1", "a2"),
                ActEdgeSpec("a2", "a3"),
                ActEdgeSpec("a3", "a4"),
                ActEdgeSpec("a4", "a5"),
                ActEdgeSpec("a5", "a6"),
                ActEdgeSpec("a6", "a7"),
                ActEdgeSpec("a7", "a8"),
                ActEdgeSpec("a8", "a9"),
                ActEdgeSpec("a9", "a10"),
                ActEdgeSpec("a10", "fin"),
            ],
        ),
        # ACT_01: Career Gap AI Analysis
        ActivityDiagramSpec(
            name="ACT_01_PhanTichCareerGapAI",
            lanes=[
                "Ứng viên / Khách",
                "WebApp & API",
                "DB (Cache & Quota)",
                "AI Engine & Rubric",
            ],
            nodes=[
                ActNodeSpec("init", "initial", 0, 0),
                ActNodeSpec("a1", "action", 0, 1, "Tải CV (PDF/Text) & chọn Job / Parse JD"),
                ActNodeSpec("a2", "action", 1, 1, "Validate đầu vào & tính inputHash"),
                ActNodeSpec("d_cache", "decision", 2, 2, "Cache 7 ngày?"),
                ActNodeSpec("a_hit", "action", 2, 3, "Trả bản phân tích Cached (không trừ quota)"),
                ActNodeSpec("d_quota", "decision", 2, 4, "Còn lượt (15/ngày)?"),
                ActNodeSpec("a_429", "action", 1, 4, "Báo lỗi vượt giới hạn 429"),
                ActNodeSpec("a_rubric", "action", 3, 5, "Tải SkillRubric & gọi LLM / Mock Fallback"),
                ActNodeSpec("a_score", "action", 3, 6, "Chấm điểm Evidence-Gated & sinh lộ trình"),
                ActNodeSpec("a_save", "action", 2, 6, "Lưu CareerGapAnalysis & trừ 1 quota"),
                ActNodeSpec("a_view", "action", 0, 7, "Xem Match %, Checklist & Export (.md)"),
                ActNodeSpec("fin", "final", 0, 8),
            ],
            edges=[
                ActEdgeSpec("init", "a1"),
                ActEdgeSpec("a1", "a2"),
                ActEdgeSpec("a2", "d_cache"),
                ActEdgeSpec("d_cache", "a_hit", guard="Cache Hit"),
                ActEdgeSpec("d_cache", "d_quota", guard="Cache Miss", route_hint="loop_right"),
                ActEdgeSpec("a_hit", "a_view", route_hint="side_first"),
                ActEdgeSpec("d_quota", "a_429", guard="Hết lượt"),
                ActEdgeSpec("a_429", "fin", route_hint="loop_left"),
                ActEdgeSpec("d_quota", "a_rubric", guard="Còn lượt"),
                ActEdgeSpec("a_rubric", "a_score"),
                ActEdgeSpec("a_score", "a_save"),
                ActEdgeSpec("a_save", "a_view"),
                ActEdgeSpec("a_view", "fin"),
            ],
        ),
        # ACT_02: Application & AI Screening
        ActivityDiagramSpec(
            name="ACT_02_UngTuyenVaSangLocAI",
            lanes=[
                "Ứng viên",
                "Hệ thống (API & DB)",
                "Nhà tuyển dụng",
                "AI Screener",
            ],
            nodes=[
                ActNodeSpec("init", "initial", 0, 0),
                ActNodeSpec("a1", "action", 0, 1, "Mở Apply Modal & chỉnh sửa CV / Cover Note"),
                ActNodeSpec("d_tamper", "decision", 1, 2, "CV khớp bản AI?"),
                ActNodeSpec("a_keep", "action", 1, 3, "Gắn analysisId & matchScore"),
                ActNodeSpec("a_clear", "action", 1, 4, "Gỡ điểm AI cũ (chống gian lận)"),
                ActNodeSpec("a_upsert", "action", 1, 5, "Upsert JobApplication (Pending)"),
                ActNodeSpec("a_rec", "action", 2, 5, "Xem danh sách & bấm AI Screen Unscored"),
                ActNodeSpec("a_ai", "action", 3, 6, "Chấm điểm theo Rubric & lưu screeningJson"),
                ActNodeSpec("a_q", "action", 3, 7, "Sinh 3-5 câu hỏi phỏng vấn AI"),
                ActNodeSpec("a_upd", "action", 2, 8, "Cập nhật trạng thái (Shortlisted/Hired)"),
                ActNodeSpec("fin", "final", 2, 9),
            ],
            edges=[
                ActEdgeSpec("init", "a1"),
                ActEdgeSpec("a1", "d_tamper"),
                ActEdgeSpec("d_tamper", "a_keep", guard="Khớp CV"),
                ActEdgeSpec("d_tamper", "a_clear", guard="CV đã sửa", route_hint="loop_right"),
                ActEdgeSpec("a_keep", "a_upsert"),
                ActEdgeSpec("a_clear", "a_upsert"),
                ActEdgeSpec("a_upsert", "a_rec"),
                ActEdgeSpec("a_rec", "a_ai"),
                ActEdgeSpec("a_ai", "a_q"),
                ActEdgeSpec("a_q", "a_upd"),
                ActEdgeSpec("a_upd", "fin"),
            ],
        ),
        # ACT_03: Recruiter Onboarding & Job Moderation
        ActivityDiagramSpec(
            name="ACT_03_OnboardingVaKiemDuyet",
            lanes=[
                "Nhà tuyển dụng",
                "Hệ thống (API & Moderation)",
                "Quản trị viên",
            ],
            nodes=[
                ActNodeSpec("init", "initial", 0, 0),
                ActNodeSpec("a1", "action", 0, 1, "Xác minh Email & khai báo Mã số thuế"),
                ActNodeSpec("d_tax", "decision", 1, 2, "MST đã tồn tại?"),
                ActNodeSpec("a_join", "action", 1, 3, "Tạo CompanyJoinRequest chờ Owner duyệt"),
                ActNodeSpec("a_doc", "action", 0, 3, "Tạo công ty & tải lên Giấy phép KD"),
                ActNodeSpec("a_rev", "action", 2, 4, "Duyệt hoặc Từ chối hồ sơ xác minh"),
                ActNodeSpec("a_post", "action", 0, 5, "Đăng tin tuyển dụng mới"),
                ActNodeSpec("d_kw", "decision", 1, 6, "Chứa từ khóa lừa đảo?"),
                ActNodeSpec("a_flag", "action", 1, 7, "Gắn cờ pending_moderation (ẩn)"),
                ActNodeSpec("a_ok", "action", 1, 8, "Đặt approved & hiển thị công khai"),
                ActNodeSpec("a_adm_j", "action", 2, 7, "Admin Approve / Reject tin bị gắn cờ"),
                ActNodeSpec("fin", "final", 2, 9),
            ],
            edges=[
                ActEdgeSpec("init", "a1"),
                ActEdgeSpec("a1", "d_tax"),
                ActEdgeSpec("d_tax", "a_join", guard="Đã có công ty"),
                ActEdgeSpec("d_tax", "a_doc", guard="Công ty mới"),
                ActEdgeSpec("a_join", "a_post", route_hint="loop_left"),
                ActEdgeSpec("a_doc", "a_rev"),
                ActEdgeSpec("a_rev", "a_post"),
                ActEdgeSpec("a_post", "d_kw"),
                ActEdgeSpec("d_kw", "a_flag", guard="Có từ khóa nhạy cảm"),
                ActEdgeSpec("d_kw", "a_ok", guard="An toàn", route_hint="loop_left"),
                ActEdgeSpec("a_flag", "a_adm_j"),
                ActEdgeSpec("a_adm_j", "fin"),
                ActEdgeSpec("a_ok", "fin"),
            ],
        ),
        # ACT_04: Violation Report Handling
        ActivityDiagramSpec(
            name="ACT_04_XuLyBaoCaoViPham",
            lanes=[
                "Ứng viên",
                "Hệ thống (API & DB)",
                "Quản trị viên",
            ],
            nodes=[
                ActNodeSpec("init", "initial", 0, 0),
                ActNodeSpec("a1", "action", 0, 1, "Bấm Report Job & chọn lý do vi phạm"),
                ActNodeSpec("a2", "action", 1, 2, "Lưu JobReport (status: pending)"),
                ActNodeSpec("a3", "action", 2, 3, "Mở tab Violation Reports & xem chi tiết"),
                ActNodeSpec("d_act", "decision", 2, 4, "Quyết định xử lý?"),
                ActNodeSpec("a_dis", "action", 1, 5, "Dismiss báo cáo"),
                ActNodeSpec("a_rem", "action", 1, 6, "Gỡ tin (moderationStatus: removed)"),
                ActNodeSpec("a_susp", "action", 1, 7, "Đình chỉ Recruiter & đóng toàn bộ Job"),
                ActNodeSpec("a_log", "action", 1, 8, "Ghi AdminAuditLog"),
                ActNodeSpec("fin", "final", 2, 9),
            ],
            edges=[
                ActEdgeSpec("init", "a1"),
                ActEdgeSpec("a1", "a2"),
                ActEdgeSpec("a2", "a3"),
                ActEdgeSpec("a3", "d_act"),
                ActEdgeSpec("d_act", "a_dis", guard="dismiss"),
                ActEdgeSpec("d_act", "a_rem", guard="remove_job / warn", route_hint="loop_right"),
                ActEdgeSpec("d_act", "a_susp", guard="suspend_recruiter", route_hint="loop_right"),
                ActEdgeSpec("a_dis", "a_log"),
                ActEdgeSpec("a_rem", "a_log"),
                ActEdgeSpec("a_susp", "a_log"),
                ActEdgeSpec("a_log", "fin"),
            ],
        ),
    ]


def get_sequence_specs() -> List[SequenceDiagramSpec]:
    return [
        # SEQ_00: System Overview
        SequenceDiagramSpec(
            name="SEQ_00_TongQuatHeThong",
            lifelines=[
                ("cand", "Ứng viên"),
                ("ui", "WebApp UI"),
                ("api", "API Backend"),
                ("db", "Prisma DB"),
                ("ai", "Hệ thống AI"),
                ("rec", "Nhà tuyển dụng"),
                ("adm", "Quản trị viên"),
            ],
            messages=[
                SeqMsgSpec("cand", "ui", "1. Tìm kiếm việc làm & kỹ năng", "synchCall"),
                SeqMsgSpec("ui", "api", "2. GET /api/jobs", "synchCall"),
                SeqMsgSpec("api", "db", "3. Truy vấn Job (approved & active)", "synchCall"),
                SeqMsgSpec("db", "ui", "4. Trả danh sách việc làm", "reply"),
                SeqMsgSpec("cand", "ui", "5. Tải CV & bấm Analyze Career Gap", "synchCall"),
                SeqMsgSpec("ui", "api", "6. POST /api/career-gap/analyze", "synchCall"),
                SeqMsgSpec("api", "ai", "7. Phân tích Evidence-Gated & sinh lộ trình", "synchCall"),
                SeqMsgSpec("ai", "api", "8. Trả Match %, SkillAssessments, Roadmap", "reply"),
                SeqMsgSpec("api", "db", "9. Lưu CareerGapAnalysis", "synchCall"),
                SeqMsgSpec("cand", "api", "10. Nộp đơn POST /api/applications", "synchCall"),
                SeqMsgSpec("rec", "api", "11. Chạy AI Screen POST /api/recruiter/jobs/[id]/screen", "synchCall"),
                SeqMsgSpec("api", "ai", "12. Chấm điểm ứng viên & sinh câu hỏi", "synchCall"),
                SeqMsgSpec("adm", "api", "13. Duyệt xác minh & kiểm duyệt Job", "synchCall"),
            ],
        ),
        # SEQ_01: Career Gap AI Analysis
        SequenceDiagramSpec(
            name="SEQ_01_PhanTichCareerGapAI",
            lifelines=[
                ("cand", "Ứng viên"),
                ("ui", "CareerGapStudio"),
                ("api", "API /career-gap"),
                ("db", "Prisma DB"),
                ("ai", "AI Engine"),
            ],
            messages=[
                SeqMsgSpec("cand", "ui", "1. Tải CV PDF & chọn Target Job", "synchCall"),
                SeqMsgSpec("ui", "api", "2. POST /api/cv/parse-pdf & parse-cv", "synchCall"),
                SeqMsgSpec("api", "ui", "3. Trả văn bản & cấu trúc CV", "reply"),
                SeqMsgSpec("cand", "ui", "4. Bấm Analyze My Career Gap", "synchCall"),
                SeqMsgSpec("ui", "api", "5. POST /api/career-gap/analyze", "synchCall"),
                SeqMsgSpec("api", "db", "6. Kiểm tra inputHash Cache 7 ngày", "synchCall"),
                SeqMsgSpec("db", "api", "7. Trả Cache Miss & kiểm tra Quota (15/ngày)", "reply"),
                SeqMsgSpec("api", "db", "8. Tải SkillRubric theo roleFamily & level", "synchCall"),
                SeqMsgSpec("api", "ai", "9. Gọi LLM / Mock Fallback chấm điểm Rubric", "synchCall"),
                SeqMsgSpec("ai", "api", "10. Trả SkillAssessments & Roadmap", "reply"),
                SeqMsgSpec("api", "db", "11. Lưu CareerGapAnalysis & cập nhật ApiRateLimit", "synchCall"),
                SeqMsgSpec("api", "ui", "12. Trả kết quả Match % & lộ trình", "reply"),
                SeqMsgSpec("cand", "api", "13. Tick checklist PATCH /api/career-gap/history/[id]", "synchCall"),
            ],
        ),
        # SEQ_02: Application & AI Integrity
        SequenceDiagramSpec(
            name="SEQ_02_UngTuyenVaToanVenDiemAI",
            lifelines=[
                ("cand", "Ứng viên"),
                ("modal", "ApplyJobModal"),
                ("api", "API /applications"),
                ("db", "Prisma DB"),
            ],
            messages=[
                SeqMsgSpec("cand", "modal", "1. Bấm Apply Now trên trang Job", "synchCall"),
                SeqMsgSpec("modal", "cand", "2. Hiển thị badge Attached AI Match Score", "reply"),
                SeqMsgSpec("cand", "modal", "3. Sửa nội dung CV trong textarea", "synchCall"),
                SeqMsgSpec("modal", "modal", "4. Phát hiện CV thay đổi -> Gỡ badge điểm AI", "synchCall"),
                SeqMsgSpec("cand", "modal", "5. Bấm Submit Application", "synchCall"),
                SeqMsgSpec("modal", "api", "6. POST /api/applications (jobId, cvText, analysisId)", "synchCall"),
                SeqMsgSpec("api", "db", "7. Kiểm tra Job active & đối chiếu analysis.cvText", "synchCall"),
                SeqMsgSpec("db", "api", "8. Trả kết quả kiểm tra (gỡ matchScore nếu lệch)", "reply"),
                SeqMsgSpec("api", "db", "9. Upsert JobApplication (status: pending)", "synchCall"),
                SeqMsgSpec("api", "modal", "10. Trả HTTP 201 & cập nhật My Applications", "reply"),
            ],
        ),
        # SEQ_03: Recruiter AI Screening & Interview Questions
        SequenceDiagramSpec(
            name="SEQ_03_SangLocUngVienVaPhongVanAI",
            lifelines=[
                ("rec", "Nhà tuyển dụng"),
                ("dash", "RecruiterDashboard"),
                ("api", "API /recruiter"),
                ("db", "Prisma DB"),
                ("ai", "AI Screener"),
            ],
            messages=[
                SeqMsgSpec("rec", "dash", "1. Chọn Job & bấm AI Screen Unscored", "synchCall"),
                SeqMsgSpec("dash", "api", "2. POST /api/recruiter/jobs/[id]/screen", "synchCall"),
                SeqMsgSpec("api", "db", "3. Lấy danh sách JobApplication chưa chấm điểm", "synchCall"),
                SeqMsgSpec("db", "api", "4. Trả tối đa 20 hồ sơ ứng viên", "reply"),
                SeqMsgSpec("api", "ai", "5. Chấm điểm từng CV theo JD & Rubric", "synchCall"),
                SeqMsgSpec("ai", "api", "6. Trả matchScore & screeningJson", "reply"),
                SeqMsgSpec("api", "db", "7. Cập nhật điểm & xếp hạng ứng viên", "synchCall"),
                SeqMsgSpec("api", "dash", "8. Hiển thị bảng xếp hạng (Strong/Potential/Weak)", "reply"),
                SeqMsgSpec("rec", "dash", "9. Bấm Generate Questions cho ứng viên", "synchCall"),
                SeqMsgSpec("dash", "api", "10. POST /api/recruiter/applications/[id]/interview-questions", "synchCall"),
                SeqMsgSpec("api", "ai", "11. Sinh 3-5 câu hỏi theo lỗ hổng kỹ năng", "synchCall"),
                SeqMsgSpec("ai", "db", "12. Lưu interviewQuestionsJson", "synchCall"),
                SeqMsgSpec("rec", "api", "13. Đổi trạng thái PATCH /api/recruiter/applications/[id]", "synchCall"),
            ],
        ),
        # SEQ_04: Onboarding & Admin Moderation
        SequenceDiagramSpec(
            name="SEQ_04_OnboardingVaKiemDuyetAdmin",
            lifelines=[
                ("rec", "Nhà tuyển dụng"),
                ("ui", "WebApp UI"),
                ("api", "API /recruiter & /admin"),
                ("db", "Prisma DB"),
                ("adm", "Quản trị viên"),
            ],
            messages=[
                SeqMsgSpec("rec", "ui", "1. Khai báo công ty & Mã số thuế", "synchCall"),
                SeqMsgSpec("ui", "api", "2. POST /api/recruiter/onboarding/company", "synchCall"),
                SeqMsgSpec("api", "db", "3. Tạo Company (pending_review) hoặc JoinRequest", "synchCall"),
                SeqMsgSpec("rec", "api", "4. Tải giấy phép POST /api/recruiter/onboarding/document", "synchCall"),
                SeqMsgSpec("adm", "api", "5. Duyệt xác minh PATCH /api/admin/verifications/[id]", "synchCall"),
                SeqMsgSpec("api", "db", "6. Cập nhật Company verified & ghi AdminAuditLog", "synchCall"),
                SeqMsgSpec("rec", "api", "7. Đăng tin tuyển dụng POST /api/recruiter/jobs", "synchCall"),
                SeqMsgSpec("api", "db", "8. Quét từ khóa lừa đảo -> Lưu Job (pending_moderation)", "synchCall"),
                SeqMsgSpec("adm", "api", "9. Kiểm duyệt Job PATCH /api/admin/jobs/[id]", "synchCall"),
                SeqMsgSpec("api", "db", "10. Cập nhật approved/removed & ghi AdminAuditLog", "synchCall"),
            ],
        ),
    ]


# ---------------------------------------------------------------------------
# 3B. Class Diagram Builder
# ---------------------------------------------------------------------------

@dataclass
class ClassAttrSpec:
    name: str
    type_name: str
    visibility: str = "private"  # "private" | "public" | "protected"


@dataclass
class ClassOpSpec:
    name: str
    return_type: str = "void"
    visibility: str = "public"


@dataclass
class ClassNodeSpec:
    key: str
    name: str
    row: int
    col: int
    stereotype: str = ""
    attributes: List[ClassAttrSpec] = field(default_factory=list)
    operations: List[ClassOpSpec] = field(default_factory=list)


@dataclass
class ClassRelSpec:
    kind: str  # "assoc" | "dep"
    src: str
    dst: str
    src_mult: str = ""
    dst_mult: str = ""
    label: str = ""
    aggregation: str = "none"  # "none" | "shared" | "composite"


@dataclass
class ClassDiagramSpec:
    name: str
    classes: List[ClassNodeSpec]
    relations: List[ClassRelSpec]


def _vis_sym(v: str) -> str:
    return {"public": "+", "private": "-", "protected": "#"}.get(v, "-")


def build_class_diagram(
    ids: IdGen,
    pkg_id: str,
    spec: ClassDiagramSpec,
    pkg_owned: List[Dict[str, Any]],
) -> Dict[str, Any]:
    diag_id = ids.next("CLSD")

    # 1. Semantic UMLClass elements
    cls_models: Dict[str, Dict[str, Any]] = {}
    attr_models: Dict[Tuple[str, int], Dict[str, Any]] = {}
    op_models: Dict[Tuple[str, int], Dict[str, Any]] = {}

    for c in spec.classes:
        cid = ids.next("CLS")
        attrs_sem: List[Dict[str, Any]] = []
        ops_sem: List[Dict[str, Any]] = []

        for idx, a in enumerate(c.attributes):
            aid = ids.next("ATTR")
            aobj = {
                "_type": "UMLAttribute",
                "_id": aid,
                "_parent": {"$ref": cid},
                "name": a.name,
                "visibility": a.visibility,
                "type": a.type_name,
            }
            attrs_sem.append(aobj)
            attr_models[(c.key, idx)] = aobj

        for idx, o in enumerate(c.operations):
            oid = ids.next("OP")
            params: List[Dict[str, Any]] = []
            if o.return_type:
                params.append(
                    {
                        "_type": "UMLParameter",
                        "_id": ids.next("PAR"),
                        "_parent": {"$ref": oid},
                        "direction": "return",
                        "type": o.return_type,
                    }
                )
            oobj = {
                "_type": "UMLOperation",
                "_id": oid,
                "_parent": {"$ref": cid},
                "name": o.name,
                "visibility": o.visibility,
                "parameters": params,
            }
            ops_sem.append(oobj)
            op_models[(c.key, idx)] = oobj

        cobj: Dict[str, Any] = {
            "_type": "UMLClass",
            "_id": cid,
            "_parent": {"$ref": pkg_id},
            "name": c.name,
            "ownedElements": [],
            "attributes": attrs_sem,
            "operations": ops_sem,
        }
        if c.stereotype:
            cobj["stereotype"] = c.stereotype
        cls_models[c.key] = cobj
        pkg_owned.append(cobj)

    # 2. Compute dimensions for each class
    line_h = 17
    dim_map: Dict[str, Tuple[int, int]] = {}
    for c in spec.classes:
        texts = [c.name]
        if c.stereotype:
            texts.append(f"«{c.stereotype}»")
        for a in c.attributes:
            texts.append(f"{_vis_sym(a.visibility)} {a.name}: {a.type_name}")
        for o in c.operations:
            ret = f": {o.return_type}" if o.return_type else ""
            texts.append(f"{_vis_sym(o.visibility)} {o.name}(){ret}")

        w = max(210, max(calc_width(t, min_w=210, char_w=7.1, pad=34) for t in texts))
        header_h = 38 if c.stereotype else 26
        attr_h = (len(c.attributes) * line_h + 10) if c.attributes else 0
        op_h = (len(c.operations) * line_h + 10) if c.operations else 0
        h = header_h + attr_h + op_h + 4
        dim_map[c.key] = (w, h)

    # 3. Grid layout by (row, col) with zero overlap
    col_widths: Dict[int, int] = {}
    row_heights: Dict[int, int] = {}
    for c in spec.classes:
        w, h = dim_map[c.key]
        col_widths[c.col] = max(col_widths.get(c.col, 0), w)
        row_heights[c.row] = max(row_heights.get(c.row, 0), h)

    col_gap = 75
    row_gap = 80
    col_x: Dict[int, int] = {}
    cur_x = 50
    for col in sorted(col_widths.keys()):
        col_x[col] = cur_x
        cur_x += col_widths[col] + col_gap

    row_y: Dict[int, int] = {}
    cur_y = 50
    for row in sorted(row_heights.keys()):
        row_y[row] = cur_y
        cur_y += row_heights[row] + row_gap

    # 4. Build Class Views
    owned_views: List[Dict[str, Any]] = []
    cls_view_ids: Dict[str, str] = {}
    cls_rects: Dict[str, Tuple[int, int, int, int]] = {}

    for c in spec.classes:
        w, h = dim_map[c.key]
        x = col_x[c.col] + (col_widths[c.col] - w) // 2
        y = row_y[c.row]
        cv_id = ids.next("CLSV")
        cm_id = cls_models[c.key]["_id"]

        header_h = 38 if c.stereotype else 26
        nc_id = ids.next("NC")
        nc_subs: List[Dict[str, Any]] = []
        nc_obj: Dict[str, Any] = {
            "_type": "UMLNameCompartmentView",
            "_id": nc_id,
            "_parent": {"$ref": cv_id},
            "model": {"$ref": cm_id},
            "subViews": nc_subs,
            "font": "Arial;13;1",
            "left": x,
            "top": y,
            "width": w,
            "height": header_h,
        }
        if c.stereotype:
            slbl = make_label_view(
                ids, nc_id, cm_id, f"«{c.stereotype}»",
                left=x + 4, top=y + 2, width=w - 8, height=15, font="Arial;11;0"
            )
            nlbl = make_label_view(
                ids, nc_id, cm_id, c.name,
                left=x + 4, top=y + 16, width=w - 8, height=19, font="Arial;13;1"
            )
            nc_subs.extend([slbl, nlbl])
            nc_obj["stereotypeLabel"] = {"$ref": slbl["_id"]}
            nc_obj["nameLabel"] = {"$ref": nlbl["_id"]}
        else:
            nlbl = make_label_view(
                ids, nc_id, cm_id, c.name,
                left=x + 4, top=y + 3, width=w - 8, height=20, font="Arial;13;1"
            )
            nc_subs.append(nlbl)
            nc_obj["nameLabel"] = {"$ref": nlbl["_id"]}

        cur_top = y + header_h

        # Attribute Compartment
        ac_id = ids.next("AC")
        ac_subs: List[Dict[str, Any]] = []
        attr_h = (len(c.attributes) * line_h + 10) if c.attributes else 10
        for idx, a in enumerate(c.attributes):
            a_mid = attr_models[(c.key, idx)]["_id"]
            txt = f"{_vis_sym(a.visibility)} {a.name}: {a.type_name}"
            ac_subs.append(
                {
                    "_type": "UMLAttributeView",
                    "_id": ids.next("AVW"),
                    "_parent": {"$ref": ac_id},
                    "model": {"$ref": a_mid},
                    "font": "Arial;12;0",
                    "left": x + 5,
                    "top": cur_top + 4 + idx * line_h,
                    "width": w - 10,
                    "height": line_h,
                    "text": txt,
                }
            )
        ac_obj = {
            "_type": "UMLAttributeCompartmentView",
            "_id": ac_id,
            "_parent": {"$ref": cv_id},
            "model": {"$ref": cm_id},
            "subViews": ac_subs,
            "visible": bool(c.attributes),
            "font": "Arial;12;0",
            "left": x,
            "top": cur_top,
            "width": w,
            "height": attr_h,
        }
        if c.attributes:
            cur_top += attr_h

        # Operation Compartment
        oc_id = ids.next("OC")
        oc_subs: List[Dict[str, Any]] = []
        op_h = (len(c.operations) * line_h + 10) if c.operations else 10
        for idx, o in enumerate(c.operations):
            o_mid = op_models[(c.key, idx)]["_id"]
            ret = f": {o.return_type}" if o.return_type else ""
            txt = f"{_vis_sym(o.visibility)} {o.name}(){ret}"
            oc_subs.append(
                {
                    "_type": "UMLOperationView",
                    "_id": ids.next("OVW"),
                    "_parent": {"$ref": oc_id},
                    "model": {"$ref": o_mid},
                    "font": "Arial;12;0",
                    "left": x + 5,
                    "top": cur_top + 4 + idx * line_h,
                    "width": w - 10,
                    "height": line_h,
                    "text": txt,
                }
            )
        oc_obj = {
            "_type": "UMLOperationCompartmentView",
            "_id": oc_id,
            "_parent": {"$ref": cv_id},
            "model": {"$ref": cm_id},
            "subViews": oc_subs,
            "visible": bool(c.operations),
            "font": "Arial;12;0",
            "left": x,
            "top": cur_top,
            "width": w,
            "height": op_h,
        }

        rc, rc_id = make_hidden_compartment(ids, cv_id, cm_id, "UMLReceptionCompartmentView", x, y + h, w)
        tc, tc_id = make_hidden_compartment(ids, cv_id, cm_id, "UMLTemplateParameterCompartmentView", x, y + h, w)

        owned_views.append(
            {
                "_type": "UMLClassView",
                "_id": cv_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": cm_id},
                "subViews": [nc_obj, ac_obj, oc_obj, rc, tc],
                "font": "Arial;12;0",
                "left": x,
                "top": y,
                "width": w,
                "height": h,
                "suppressAttributes": not bool(c.attributes),
                "suppressOperations": not bool(c.operations),
                "nameCompartment": {"$ref": nc_id},
                "attributeCompartment": {"$ref": ac_id},
                "operationCompartment": {"$ref": oc_id},
                "receptionCompartment": {"$ref": rc_id},
                "templateParameterCompartment": {"$ref": tc_id},
            }
        )
        cls_view_ids[c.key] = cv_id
        cls_rects[c.key] = (x, y, w, h)

    # 5. Build Relationships
    for rel in spec.relations:
        src_m = cls_models[rel.src]
        dst_m = cls_models[rel.dst]
        r_tail = cls_rects[rel.src]
        r_head = cls_rects[rel.dst]
        pts, mid = edge_points_str(r_tail, r_head)

        if rel.kind == "assoc":
            assoc_id = ids.next("CASS")
            end1: Dict[str, Any] = {
                "_type": "UMLAssociationEnd",
                "_id": ids.next("AE"),
                "_parent": {"$ref": assoc_id},
                "reference": {"$ref": src_m["_id"]},
            }
            if rel.src_mult:
                end1["multiplicity"] = rel.src_mult
            if rel.aggregation != "none":
                end1["aggregation"] = rel.aggregation

            end2: Dict[str, Any] = {
                "_type": "UMLAssociationEnd",
                "_id": ids.next("AE"),
                "_parent": {"$ref": assoc_id},
                "reference": {"$ref": dst_m["_id"]},
            }
            if rel.dst_mult:
                end2["multiplicity"] = rel.dst_mult

            assoc_obj: Dict[str, Any] = {
                "_type": "UMLAssociation",
                "_id": assoc_id,
                "_parent": {"$ref": src_m["_id"]},
                "end1": end1,
                "end2": end2,
            }
            if rel.label:
                assoc_obj["name"] = rel.label
            src_m["ownedElements"].append(assoc_obj)

            av_id = ids.next("CASV")
            av_subs: List[Dict[str, Any]] = []
            av_obj: Dict[str, Any] = {
                "_type": "UMLAssociationView",
                "_id": av_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": assoc_id},
                "subViews": av_subs,
                "font": "Arial;11;0",
                "head": {"$ref": cls_view_ids[rel.dst]},
                "tail": {"$ref": cls_view_ids[rel.src]},
                "lineStyle": 0,
                "points": pts,
            }
            if rel.label:
                lw = calc_width(rel.label, min_w=50, char_w=6.8, pad=12)
                nlbl = make_label_view(
                    ids, av_id, assoc_id, rel.label,
                    left=mid[0] - lw // 2, top=mid[1] - 10, width=lw, height=16,
                    font="Arial;11;0", vtype="EdgeLabelView"
                )
                av_subs.append(nlbl)
                av_obj["nameLabel"] = {"$ref": nlbl["_id"]}
            if rel.src_mult:
                p1 = clip_line_to_rect(center_point(r_head), r_tail)
                tlbl = make_label_view(
                    ids, av_id, end1["_id"], rel.src_mult,
                    left=p1[0] + 4, top=p1[1] - 14, width=32, height=14,
                    font="Arial;11;0", vtype="EdgeLabelView"
                )
                av_subs.append(tlbl)
                av_obj["tailMultiplicityLabel"] = {"$ref": tlbl["_id"]}
            if rel.dst_mult:
                p2 = clip_line_to_rect(center_point(r_tail), r_head)
                hlbl = make_label_view(
                    ids, av_id, end2["_id"], rel.dst_mult,
                    left=p2[0] - 28, top=p2[1] - 14, width=32, height=14,
                    font="Arial;11;0", vtype="EdgeLabelView"
                )
                av_subs.append(hlbl)
                av_obj["headMultiplicityLabel"] = {"$ref": hlbl["_id"]}

            owned_views.append(av_obj)
        else:
            dep_id = ids.next("DEP")
            dep_obj: Dict[str, Any] = {
                "_type": "UMLDependency",
                "_id": dep_id,
                "_parent": {"$ref": src_m["_id"]},
                "source": {"$ref": src_m["_id"]},
                "target": {"$ref": dst_m["_id"]},
                "stereotype": "use",
            }
            src_m["ownedElements"].append(dep_obj)
            dv_id = ids.next("DEPV")
            slbl = make_label_view(
                ids, dv_id, dep_id, "«use»",
                left=mid[0] - 26, top=mid[1] - 9, width=52, height=15,
                font="Arial;11;0", vtype="EdgeLabelView"
            )
            owned_views.append(
                {
                    "_type": "UMLDependencyView",
                    "_id": dv_id,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": dep_id},
                    "subViews": [slbl],
                    "font": "Arial;11;0",
                    "head": {"$ref": cls_view_ids[rel.dst]},
                    "tail": {"$ref": cls_view_ids[rel.src]},
                    "lineStyle": 0,
                    "points": pts,
                    "stereotypeLabel": {"$ref": slbl["_id"]},
                }
            )

    return {
        "_type": "UMLClassDiagram",
        "_id": diag_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.name,
        "ownedViews": owned_views,
    }


def get_class_specs() -> List[ClassDiagramSpec]:
    return [
        # CLS_01: Domain Entities (Prisma Schema)
        ClassDiagramSpec(
            name="CLS_01_Domain_Entities",
            classes=[
                # Row 0
                ClassNodeSpec(
                    "user", "User", 0, 0, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("email", "String"),
                        ClassAttrSpec("name", "String"),
                        ClassAttrSpec("role", "String"),
                        ClassAttrSpec("adminTier", "String?"),
                        ClassAttrSpec("accountStatus", "String"),
                        ClassAttrSpec("warningCount", "Int"),
                        ClassAttrSpec("skills", "String"),
                        ClassAttrSpec("companyId", "String?"),
                    ],
                    operations=[
                        ClassOpSpec("isAdmin", "Boolean"),
                        ClassOpSpec("isRecruiter", "Boolean"),
                        ClassOpSpec("isSuspended", "Boolean"),
                    ],
                ),
                ClassNodeSpec(
                    "company", "Company", 0, 1, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("slug", "String"),
                        ClassAttrSpec("name", "String"),
                        ClassAttrSpec("city", "String"),
                        ClassAttrSpec("industry", "String"),
                        ClassAttrSpec("taxCode", "String?"),
                        ClassAttrSpec("ownerId", "String?"),
                        ClassAttrSpec("verificationStatus", "String"),
                        ClassAttrSpec("rating", "Float"),
                        ClassAttrSpec("isTopEmployer", "Boolean"),
                    ],
                    operations=[
                        ClassOpSpec("isVerified", "Boolean"),
                    ],
                ),
                ClassNodeSpec(
                    "job", "Job", 0, 2, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("slug", "String"),
                        ClassAttrSpec("title", "String"),
                        ClassAttrSpec("companyId", "String"),
                        ClassAttrSpec("city", "String"),
                        ClassAttrSpec("workMode", "String"),
                        ClassAttrSpec("salaryMin", "Int"),
                        ClassAttrSpec("salaryMax", "Int"),
                        ClassAttrSpec("level", "String"),
                        ClassAttrSpec("skills", "String"),
                        ClassAttrSpec("isActive", "Boolean"),
                        ClassAttrSpec("moderationStatus", "String"),
                    ],
                    operations=[
                        ClassOpSpec("isPubliclyVisible", "Boolean"),
                    ],
                ),
                ClassNodeSpec(
                    "skill_tag", "SkillTag", 0, 3, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("name", "String"),
                        ClassAttrSpec("slug", "String"),
                        ClassAttrSpec("category", "String"),
                        ClassAttrSpec("popularity", "Int"),
                    ],
                ),
                ClassNodeSpec(
                    "article", "Article", 0, 4, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("slug", "String"),
                        ClassAttrSpec("title", "String"),
                        ClassAttrSpec("titleVi", "String"),
                        ClassAttrSpec("category", "String"),
                        ClassAttrSpec("readTimeMinutes", "Int"),
                        ClassAttrSpec("featured", "Boolean"),
                    ],
                ),
                # Row 1
                ClassNodeSpec(
                    "analysis", "CareerGapAnalysis", 1, 0, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("userId", "String?"),
                        ClassAttrSpec("sessionId", "String?"),
                        ClassAttrSpec("jobId", "String?"),
                        ClassAttrSpec("targetRole", "String"),
                        ClassAttrSpec("targetLevel", "String?"),
                        ClassAttrSpec("matchScore", "Int"),
                        ClassAttrSpec("matchedSkills", "String"),
                        ClassAttrSpec("missingSkills", "String"),
                        ClassAttrSpec("weakSkills", "String"),
                        ClassAttrSpec("skillAssessments", "String"),
                        ClassAttrSpec("roadmap", "String"),
                        ClassAttrSpec("completedActions", "String"),
                        ClassAttrSpec("inputHash", "String?"),
                        ClassAttrSpec("provider", "String"),
                    ],
                    operations=[
                        ClassOpSpec("toggleAction", "void"),
                        ClassOpSpec("exportMarkdown", "String"),
                    ],
                ),
                ClassNodeSpec(
                    "application", "JobApplication", 1, 1, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("jobId", "String"),
                        ClassAttrSpec("candidateId", "String?"),
                        ClassAttrSpec("analysisId", "String?"),
                        ClassAttrSpec("candidateName", "String"),
                        ClassAttrSpec("candidateEmail", "String"),
                        ClassAttrSpec("cvText", "String"),
                        ClassAttrSpec("status", "String"),
                        ClassAttrSpec("matchScore", "Int?"),
                        ClassAttrSpec("screeningJson", "String?"),
                        ClassAttrSpec("interviewQuestionsJson", "String?"),
                    ],
                    operations=[
                        ClassOpSpec("updateStatus", "void"),
                        ClassOpSpec("matchesAnalysisCv", "Boolean"),
                    ],
                ),
                ClassNodeSpec(
                    "rubric", "SkillRubric", 1, 2, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("roleFamily", "String"),
                        ClassAttrSpec("level", "String"),
                        ClassAttrSpec("summary", "String"),
                        ClassAttrSpec("criteriaJson", "String"),
                    ],
                ),
                ClassNodeSpec(
                    "rate_limit", "ApiRateLimit", 1, 3, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("key", "String"),
                        ClassAttrSpec("windowKey", "String"),
                        ClassAttrSpec("count", "Int"),
                        ClassAttrSpec("updatedAt", "DateTime"),
                    ],
                ),
                ClassNodeSpec(
                    "feedback", "Feedback", 1, 4, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("topic", "String"),
                        ClassAttrSpec("email", "String"),
                        ClassAttrSpec("rating", "Int"),
                        ClassAttrSpec("detail", "String"),
                        ClassAttrSpec("createdAt", "DateTime"),
                    ],
                ),
                # Row 2
                ClassNodeSpec(
                    "join_req", "CompanyJoinRequest", 2, 0, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("companyId", "String"),
                        ClassAttrSpec("requesterId", "String"),
                        ClassAttrSpec("status", "String"),
                        ClassAttrSpec("reviewedById", "String?"),
                        ClassAttrSpec("createdAt", "DateTime"),
                    ],
                ),
                ClassNodeSpec(
                    "verif_req", "CompanyVerificationRequest", 2, 1, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("companyId", "String"),
                        ClassAttrSpec("submittedById", "String"),
                        ClassAttrSpec("documentName", "String"),
                        ClassAttrSpec("documentMime", "String"),
                        ClassAttrSpec("status", "String"),
                        ClassAttrSpec("rejectionReason", "String?"),
                        ClassAttrSpec("reviewedById", "String?"),
                    ],
                ),
                ClassNodeSpec(
                    "job_report", "JobReport", 2, 2, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("jobId", "String"),
                        ClassAttrSpec("reporterId", "String"),
                        ClassAttrSpec("reason", "String"),
                        ClassAttrSpec("status", "String"),
                        ClassAttrSpec("resolutionNote", "String?"),
                        ClassAttrSpec("reviewedById", "String?"),
                    ],
                ),
                ClassNodeSpec(
                    "audit_log", "AdminAuditLog", 2, 3, stereotype="entity",
                    attributes=[
                        ClassAttrSpec("id", "String"),
                        ClassAttrSpec("adminId", "String"),
                        ClassAttrSpec("action", "String"),
                        ClassAttrSpec("targetType", "String"),
                        ClassAttrSpec("targetId", "String"),
                        ClassAttrSpec("reason", "String?"),
                        ClassAttrSpec("metadataJson", "String"),
                    ],
                ),
            ],
            relations=[
                ClassRelSpec("assoc", "company", "user", "0..1", "0..*", "members"),
                ClassRelSpec("assoc", "user", "company", "0..1", "0..*", "owns"),
                ClassRelSpec("assoc", "company", "job", "1", "0..*", "posts", aggregation="composite"),
                ClassRelSpec("assoc", "user", "analysis", "0..1", "0..*", "runs"),
                ClassRelSpec("assoc", "job", "analysis", "0..1", "0..*", "target"),
                ClassRelSpec("assoc", "job", "application", "1", "0..*", "receives", aggregation="composite"),
                ClassRelSpec("assoc", "user", "application", "0..1", "0..*", "submits"),
                ClassRelSpec("assoc", "analysis", "application", "0..1", "0..*", "attaches"),
                ClassRelSpec("assoc", "company", "join_req", "1", "0..*", "", aggregation="composite"),
                ClassRelSpec("assoc", "user", "join_req", "1", "0..*", "requests"),
                ClassRelSpec("assoc", "company", "verif_req", "1", "0..*", "", aggregation="composite"),
                ClassRelSpec("assoc", "user", "verif_req", "1", "0..*", "submits"),
                ClassRelSpec("assoc", "job", "job_report", "1", "0..*", "", aggregation="composite"),
                ClassRelSpec("assoc", "user", "job_report", "1", "0..*", "reports"),
                ClassRelSpec("assoc", "user", "audit_log", "1", "0..*", "logs"),
            ],
        ),
        # CLS_02: Services & AI Engine (src/lib/)
        ClassDiagramSpec(
            name="CLS_02_Services_AI_Engine",
            classes=[
                # Row 0: Infrastructure & Security Services
                ClassNodeSpec(
                    "auth", "AuthService", 0, 0, stereotype="service",
                    operations=[
                        ClassOpSpec("hashPassword", "String"),
                        ClassOpSpec("verifyPassword", "Boolean"),
                        ClassOpSpec("createSessionToken", "String"),
                        ClassOpSpec("verifySessionToken", "SessionPayload?"),
                        ClassOpSpec("getAuthenticatedUser", "AuthenticatedUser?"),
                        ClassOpSpec("requireRecruiter", "AuthResult"),
                        ClassOpSpec("requireAdmin", "AuthResult"),
                    ],
                ),
                ClassNodeSpec(
                    "rate_limit", "RateLimitService", 0, 1, stereotype="service",
                    operations=[
                        ClassOpSpec("computeAnalysisInputHash", "String"),
                        ClassOpSpec("getAnalyzeRateLimitStatus", "AnalyzeRateLimitStatus"),
                        ClassOpSpec("consumeAnalyzeRateLimit", "Boolean"),
                        ClassOpSpec("consumeRecruiterScreenRateLimit", "Boolean"),
                        ClassOpSpec("consumeCvRewriteRateLimit", "Boolean"),
                        ClassOpSpec("consumeAuthRateLimit", "Boolean"),
                    ],
                ),
                ClassNodeSpec(
                    "moderation", "JobModerationService", 0, 2, stereotype="service",
                    operations=[
                        ClassOpSpec("detectFlaggedKeywords", "String[]"),
                        ClassOpSpec("assessJobModerationRisk", "JobModerationAssessment"),
                    ],
                ),
                ClassNodeSpec(
                    "mailer", "MailerService", 0, 3, stereotype="service",
                    operations=[
                        ClassOpSpec("sendNotificationEmail", "SendNotificationEmailResult"),
                    ],
                ),
                # Row 1: Core AI Orchestration & Evidence-Gated Scoring
                ClassNodeSpec(
                    "llm", "LlmClient", 1, 0, stereotype="service",
                    operations=[
                        ClassOpSpec("wrapUntrustedContent", "String"),
                        ClassOpSpec("generateStructuredObject", "LlmStructuredResult?"),
                    ],
                ),
                ClassNodeSpec(
                    "gap", "GapAnalyzerService", 1, 1, stereotype="service",
                    operations=[
                        ClassOpSpec("resolveActiveAiProvider", "GapAiProvider"),
                        ClassOpSpec("validateGapInput", "void"),
                        ClassOpSpec("extractSkillsFromText", "String[]"),
                        ClassOpSpec("analyzeGapMock", "GapAnalysisResult"),
                        ClassOpSpec("analyzeCareerGap", "GapAnalysisResult"),
                    ],
                ),
                ClassNodeSpec(
                    "scoring", "ScoringEngine", 1, 2, stereotype="service",
                    operations=[
                        ClassOpSpec("computeDeterministicScore", "DeterministicScoreOutput"),
                    ],
                ),
                ClassNodeSpec(
                    "rubric_svc", "SkillRubricService", 1, 3, stereotype="service",
                    operations=[
                        ClassOpSpec("normalizeCareerLevel", "CareerLevel"),
                        ClassOpSpec("resolveRoleFamily", "RoleFamily"),
                        ClassOpSpec("loadSkillRubric", "LoadedSkillRubric?"),
                        ClassOpSpec("formatRubricForPrompt", "String"),
                    ],
                ),
                # Row 2: Parsers, Rewriter, Screener & Roadmap
                ClassNodeSpec(
                    "cv_parser", "CvParserService", 2, 0, stereotype="service",
                    operations=[
                        ClassOpSpec("parseCvMock", "ParsedCvProfile"),
                        ClassOpSpec("parseCvProfile", "ParsedCvProfile"),
                        ClassOpSpec("formatParsedCvForPrompt", "String"),
                    ],
                ),
                ClassNodeSpec(
                    "jd_parser", "JdParserService", 2, 1, stereotype="service",
                    operations=[
                        ClassOpSpec("parseJdMock", "ParsedJobDescription"),
                        ClassOpSpec("parseJobDescription", "ParsedJobDescription"),
                    ],
                ),
                ClassNodeSpec(
                    "cv_rewriter", "CvRewriterService", 2, 2, stereotype="service",
                    operations=[
                        ClassOpSpec("rewriteCvBullets", "CvRewriteResult"),
                    ],
                ),
                ClassNodeSpec(
                    "screener", "RecruiterScreenerService", 2, 3, stereotype="service",
                    operations=[
                        ClassOpSpec("deriveRecommendation", "ScreeningRecommendation"),
                        ClassOpSpec("screenCandidateForJob", "RecruiterScreeningResult"),
                        ClassOpSpec("generateInterviewQuestions", "InterviewQuestionItem[]"),
                    ],
                ),
                ClassNodeSpec(
                    "roadmap", "RoadmapAndDiffService", 2, 4, stereotype="service",
                    operations=[
                        ClassOpSpec("normalizeRoadmapContext", "RoadmapContext"),
                        ClassOpSpec("getRoadmapBudgetHours", "Int"),
                        ClassOpSpec("computeGapDiff", "GapDiffResult"),
                        ClassOpSpec("formatAnalysisMarkdown", "String"),
                    ],
                ),
            ],
            relations=[
                ClassRelSpec("dep", "gap", "llm"),
                ClassRelSpec("dep", "gap", "scoring"),
                ClassRelSpec("dep", "gap", "rubric_svc"),
                ClassRelSpec("dep", "gap", "roadmap"),
                ClassRelSpec("dep", "cv_parser", "llm"),
                ClassRelSpec("dep", "jd_parser", "llm"),
                ClassRelSpec("dep", "cv_rewriter", "llm"),
                ClassRelSpec("dep", "screener", "llm"),
                ClassRelSpec("dep", "screener", "scoring"),
                ClassRelSpec("dep", "screener", "rubric_svc"),
            ],
        ),
    ]


# ---------------------------------------------------------------------------
# 5. ERD Diagram Builder (StarUML ERDDataModel & ERDDiagram)
# ---------------------------------------------------------------------------


@dataclass
class ErdColSpec:
    name: str
    col_type: str
    pk: bool = False
    fk: bool = False
    unique: bool = False
    nullable: bool = False


@dataclass
class ErdEntitySpec:
    key: str
    name: str
    row: int
    col: int
    columns: List[ErdColSpec] = field(default_factory=list)


@dataclass
class ErdRelSpec:
    src: str
    dst: str
    src_card: str
    dst_card: str
    label: str = ""
    identifying: bool = False
    route: str = "auto"  # "auto" | "offset_left" | "offset_right" | "highway_row1_row2"


def build_erd_diagram(
    ids: IdGen,
    erd_model_id: str,
    entities: List[ErdEntitySpec],
    relations: List[ErdRelSpec],
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    diag_id = ids.next("ERDD")
    entity_models: Dict[str, Dict[str, Any]] = {}
    col_models: Dict[Tuple[str, int], Dict[str, Any]] = {}

    for ent in entities:
        eid = ids.next("ERDE")
        cols_json: List[Dict[str, Any]] = []
        for idx, c in enumerate(ent.columns):
            cid = ids.next("ERDC")
            col_obj: Dict[str, Any] = {
                "_type": "ERDColumn",
                "_id": cid,
                "_parent": {"$ref": eid},
                "name": c.name,
                "type": c.col_type,
                "primaryKey": c.pk,
                "foreignKey": c.fk,
                "unique": c.unique,
                "nullable": c.nullable,
            }
            cols_json.append(col_obj)
            col_models[(ent.key, idx)] = col_obj

        ent_obj: Dict[str, Any] = {
            "_type": "ERDEntity",
            "_id": eid,
            "_parent": {"$ref": erd_model_id},
            "name": ent.name,
            "columns": cols_json,
            "ownedElements": [],
        }
        entity_models[ent.key] = ent_obj

    # Compute grid layout with generous spacing to guarantee 0 overlaps
    line_h = 18
    header_h = 28
    col_widths: Dict[int, int] = {}
    row_heights: Dict[int, int] = {}
    dim_map: Dict[str, Tuple[int, int]] = {}

    for ent in entities:
        max_len = len(ent.name) + 4
        for c in ent.columns:
            tags: List[str] = []
            if c.pk:
                tags.append("PK")
            if c.fk:
                tags.append("FK")
            if c.unique and not c.pk:
                tags.append("UQ")
            tag_str = f"[{','.join(tags)}] " if tags else ""
            txt = f"{tag_str}{c.name}: {c.col_type}"
            max_len = max(max_len, len(txt))
        w = max(210, int(math.ceil(max_len * 7.1 + 32)))
        col_h = (len(ent.columns) * line_h + 12) if ent.columns else 16
        h = header_h + col_h
        dim_map[ent.key] = (w, h)
        col_widths[ent.col] = max(col_widths.get(ent.col, 0), w)
        row_heights[ent.row] = max(row_heights.get(ent.row, 0), h)

    col_gap = 120
    row_gap = 110
    extra_section_gap = 110
    col_x: Dict[int, int] = {}
    cur_x = 40
    for c_idx in sorted(col_widths.keys()):
        col_x[c_idx] = cur_x
        cur_x += col_widths[c_idx] + col_gap

    row_y: Dict[int, int] = {}
    cur_y = 80
    for r_idx in sorted(row_heights.keys()):
        if r_idx == 3:
            cur_y += extra_section_gap
        row_y[r_idx] = cur_y
        cur_y += row_heights[r_idx] + row_gap

    owned_views: List[Dict[str, Any]] = [
        {
            "_type": "UMLTextView",
            "_id": ids.next("TXT"),
            "_parent": {"$ref": diag_id},
            "font": "Arial;15;1",
            "left": 40,
            "top": 24,
            "width": 720,
            "height": 32,
            "text": "NHÓM 1: THỰC THỂ NGHIỆP VỤ CỐT LÕI (9 bảng liên kết khóa ngoại)",
        },
        {
            "_type": "UMLTextView",
            "_id": ids.next("TXT"),
            "_parent": {"$ref": diag_id},
            "font": "Arial;15;1",
            "left": 40,
            "top": row_y[3] - 58,
            "width": 780,
            "height": 32,
            "text": "NHÓM 2: BẢNG DANH MỤC, NỘI DUNG & HẠ TẦNG ĐỘC LẬP (5 bảng không có FK)",
        },
    ]
    ent_view_ids: Dict[str, str] = {}
    ent_rects: Dict[str, Tuple[int, int, int, int]] = {}

    for ent in entities:
        w, h = dim_map[ent.key]
        x = col_x[ent.col] + (col_widths[ent.col] - w) // 2
        y = row_y[ent.row]
        ev_id = ids.next("ERDEV")
        em_id = entity_models[ent.key]["_id"]

        nlbl = make_label_view(
            ids, ev_id, em_id, ent.name,
            left=x + 4, top=y + 4, width=w - 8, height=20, font="Arial;13;1"
        )

        cc_id = ids.next("ERDCC")
        cc_subs: List[Dict[str, Any]] = []
        col_top = y + header_h
        col_h = h - header_h
        for idx, c in enumerate(ent.columns):
            c_mid = col_models[(ent.key, idx)]["_id"]
            tags: List[str] = []
            if c.pk:
                tags.append("PK")
            if c.fk:
                tags.append("FK")
            if c.unique and not c.pk:
                tags.append("UQ")
            tag_str = f"[{','.join(tags)}] " if tags else ""
            txt = f"{tag_str}{c.name}: {c.col_type}"
            cc_subs.append(
                {
                    "_type": "ERDColumnView",
                    "_id": ids.next("ERDCV"),
                    "_parent": {"$ref": cc_id},
                    "model": {"$ref": c_mid},
                    "font": "Arial;12;0",
                    "left": x + 6,
                    "top": col_top + 4 + idx * line_h,
                    "width": w - 12,
                    "height": line_h,
                    "text": txt,
                }
            )

        cc_obj = {
            "_type": "ERDColumnCompartmentView",
            "_id": cc_id,
            "_parent": {"$ref": ev_id},
            "model": {"$ref": em_id},
            "subViews": cc_subs,
            "font": "Arial;12;0",
            "left": x,
            "top": col_top,
            "width": w,
            "height": col_h,
        }

        owned_views.append(
            {
                "_type": "ERDEntityView",
                "_id": ev_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": em_id},
                "subViews": [nlbl, cc_obj],
                "font": "Arial;12;0",
                "left": x,
                "top": y,
                "width": w,
                "height": h,
                "nameLabel": {"$ref": nlbl["_id"]},
                "columnCompartment": {"$ref": cc_id},
            }
        )
        ent_view_ids[ent.key] = ev_id
        ent_rects[ent.key] = (x, y, w, h)

    for rel in relations:
        src_m = entity_models[rel.src]
        dst_m = entity_models[rel.dst]
        r_tail = ent_rects[rel.src]
        r_head = ent_rects[rel.dst]

        if rel.route == "offset_left":
            # Vertical line offset left between two vertically stacked boxes
            x_line = min(r_tail[0] + r_tail[2] // 2, r_head[0] + r_head[2] // 2) - 45
            if r_tail[1] < r_head[1]:
                p1 = (x_line, r_tail[1] + r_tail[3])
                p2 = (x_line, r_head[1])
            else:
                p1 = (x_line, r_tail[1])
                p2 = (x_line, r_head[1] + r_head[3])
            pts = f"{p1[0]}:{p1[1]};{p2[0]}:{p2[1]}"
            mid = (x_line - 36, (p1[1] + p2[1]) // 2)
        elif rel.route == "offset_right":
            x_line = max(r_tail[0] + r_tail[2] // 2, r_head[0] + r_head[2] // 2) + 45
            if r_tail[1] < r_head[1]:
                p1 = (x_line, r_tail[1] + r_tail[3])
                p2 = (x_line, r_head[1])
            else:
                p1 = (x_line, r_tail[1])
                p2 = (x_line, r_head[1] + r_head[3])
            pts = f"{p1[0]}:{p1[1]};{p2[0]}:{p2[1]}"
            mid = (x_line + 36, (p1[1] + p2[1]) // 2)
        elif rel.route == "highway_row1_row2":
            # Route cleanly along the empty corridor between Row 1 and Row 2
            highway_y = row_y[1] + row_heights[1] + row_gap // 2
            sx = r_tail[0] + 40
            sy = r_tail[1] + r_tail[3]
            dx = r_head[0] + r_head[2] // 2
            dy = r_head[1]
            pts = f"{sx}:{sy};{sx}:{highway_y};{dx}:{highway_y};{dx}:{dy}"
            mid = ((sx + dx) // 2, highway_y - 14)
        else:
            pts, mid = edge_points_str(r_tail, r_head)

        rel_id = ids.next("ERDR")
        end1 = {
            "_type": "ERDRelationshipEnd",
            "_id": ids.next("ERDE1"),
            "_parent": {"$ref": rel_id},
            "reference": {"$ref": src_m["_id"]},
            "cardinality": rel.src_card,
        }
        end2 = {
            "_type": "ERDRelationshipEnd",
            "_id": ids.next("ERDE2"),
            "_parent": {"$ref": rel_id},
            "reference": {"$ref": dst_m["_id"]},
            "cardinality": rel.dst_card,
        }
        rel_obj: Dict[str, Any] = {
            "_type": "ERDRelationship",
            "_id": rel_id,
            "_parent": {"$ref": src_m["_id"]},
            "identifying": rel.identifying,
            "end1": end1,
            "end2": end2,
        }
        if rel.label:
            rel_obj["name"] = rel.label
        src_m["ownedElements"].append(rel_obj)

        rv_id = ids.next("ERDRV")
        rv_subs: List[Dict[str, Any]] = []
        rv_obj: Dict[str, Any] = {
            "_type": "ERDRelationshipView",
            "_id": rv_id,
            "_parent": {"$ref": diag_id},
            "model": {"$ref": rel_id},
            "subViews": rv_subs,
            "font": "Arial;11;0",
            "head": {"$ref": ent_view_ids[rel.dst]},
            "tail": {"$ref": ent_view_ids[rel.src]},
            "lineStyle": 0,
            "points": pts,
        }
        if rel.label:
            lw = calc_width(rel.label, min_w=50, char_w=6.8, pad=12)
            rlbl = make_label_view(
                ids, rv_id, rel_id, rel.label,
                left=mid[0] - lw // 2, top=mid[1] - 10, width=lw, height=16,
                font="Arial;11;0", vtype="EdgeLabelView"
            )
            rv_subs.append(rlbl)
            rv_obj["nameLabel"] = {"$ref": rlbl["_id"]}
        owned_views.append(rv_obj)

    diag_obj = {
        "_type": "ERDDiagram",
        "_id": diag_id,
        "_parent": {"$ref": erd_model_id},
        "name": "ERD_01_CareerGap_AI_Database",
        "ownedViews": owned_views,
    }
    return diag_obj, list(entity_models.values())


def get_erd_spec() -> Tuple[List[ErdEntitySpec], List[ErdRelSpec]]:
    entities = [
        # --- NHÓM 1: 9 BẢNG NGHIỆP VỤ CỐT LÕI (Lưới 3x3 với User ở trung tâm) ---
        # Hàng 0: Doanh nghiệp & Xác minh
        ErdEntitySpec(
            "join_req", "CompanyJoinRequest", 0, 0,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("companyId", "String", fk=True),
                ErdColSpec("requesterId", "String", fk=True),
                ErdColSpec("status", "String"),
                ErdColSpec("reviewedById", "String?", fk=True, nullable=True),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "company", "Company", 0, 1,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("slug", "String", unique=True),
                ErdColSpec("name", "String"),
                ErdColSpec("city", "String"),
                ErdColSpec("industry", "String"),
                ErdColSpec("taxCode", "String?", unique=True, nullable=True),
                ErdColSpec("ownerId", "String?", fk=True, nullable=True),
                ErdColSpec("verificationStatus", "String"),
                ErdColSpec("isTopEmployer", "Boolean"),
                ErdColSpec("rating", "Float"),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "verif_req", "CompanyVerificationRequest", 0, 2,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("companyId", "String", fk=True),
                ErdColSpec("submittedById", "String", fk=True),
                ErdColSpec("documentName", "String"),
                ErdColSpec("documentMime", "String"),
                ErdColSpec("documentData", "Bytes"),
                ErdColSpec("status", "String"),
                ErdColSpec("reviewedById", "String?", fk=True, nullable=True),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        # Hàng 1: Quản trị, Trung tâm User, Tin tuyển dụng
        ErdEntitySpec(
            "audit_log", "AdminAuditLog", 1, 0,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("adminId", "String", fk=True),
                ErdColSpec("action", "String"),
                ErdColSpec("targetType", "String"),
                ErdColSpec("targetId", "String"),
                ErdColSpec("reason", "String?", nullable=True),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "user", "User", 1, 1,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("email", "String", unique=True),
                ErdColSpec("name", "String"),
                ErdColSpec("passwordHash", "String?", nullable=True),
                ErdColSpec("role", "String"),
                ErdColSpec("adminTier", "String?", nullable=True),
                ErdColSpec("accountStatus", "String"),
                ErdColSpec("warningCount", "Int"),
                ErdColSpec("skills", "String"),
                ErdColSpec("companyId", "String?", fk=True, nullable=True),
                ErdColSpec("deletedAt", "DateTime?", nullable=True),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "job", "Job", 1, 2,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("slug", "String", unique=True),
                ErdColSpec("title", "String"),
                ErdColSpec("companyId", "String", fk=True),
                ErdColSpec("city", "String"),
                ErdColSpec("workMode", "String"),
                ErdColSpec("salaryMin", "Int"),
                ErdColSpec("salaryMax", "Int"),
                ErdColSpec("level", "String"),
                ErdColSpec("skills", "String"),
                ErdColSpec("isActive", "Boolean"),
                ErdColSpec("moderationStatus", "String"),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        # Hàng 2: Phân tích AI, Ứng tuyển & Báo cáo vi phạm
        ErdEntitySpec(
            "analysis", "CareerGapAnalysis", 2, 0,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("userId", "String?", fk=True, nullable=True),
                ErdColSpec("sessionId", "String?", nullable=True),
                ErdColSpec("jobId", "String?", fk=True, nullable=True),
                ErdColSpec("targetRole", "String"),
                ErdColSpec("targetLevel", "String?", nullable=True),
                ErdColSpec("matchScore", "Int"),
                ErdColSpec("inputHash", "String?", nullable=True),
                ErdColSpec("provider", "String"),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "application", "JobApplication", 2, 1,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("jobId", "String", fk=True),
                ErdColSpec("candidateId", "String?", fk=True, nullable=True),
                ErdColSpec("analysisId", "String?", fk=True, nullable=True),
                ErdColSpec("candidateName", "String"),
                ErdColSpec("candidateEmail", "String"),
                ErdColSpec("status", "String"),
                ErdColSpec("matchScore", "Int?", nullable=True),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "job_report", "JobReport", 2, 2,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("jobId", "String", fk=True),
                ErdColSpec("reporterId", "String", fk=True),
                ErdColSpec("reason", "String"),
                ErdColSpec("status", "String"),
                ErdColSpec("reviewedById", "String?", fk=True, nullable=True),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        # --- NHÓM 2: 5 BẢNG DANH MỤC, NỘI DUNG & HẠ TẦNG ĐỘC LẬP (Không có FK) ---
        ErdEntitySpec(
            "rubric", "SkillRubric", 3, 0,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("roleFamily", "String"),
                ErdColSpec("level", "String"),
                ErdColSpec("summary", "String"),
                ErdColSpec("criteriaJson", "String"),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "skill_tag", "SkillTag", 3, 1,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("name", "String", unique=True),
                ErdColSpec("slug", "String", unique=True),
                ErdColSpec("category", "String"),
                ErdColSpec("popularity", "Int"),
            ],
        ),
        ErdEntitySpec(
            "article", "Article", 3, 2,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("slug", "String", unique=True),
                ErdColSpec("title", "String"),
                ErdColSpec("titleVi", "String"),
                ErdColSpec("category", "String"),
                ErdColSpec("featured", "Boolean"),
                ErdColSpec("publishedAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "rate_limit", "ApiRateLimit", 3, 3,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("key", "String"),
                ErdColSpec("windowKey", "String"),
                ErdColSpec("count", "Int"),
                ErdColSpec("updatedAt", "DateTime"),
            ],
        ),
        ErdEntitySpec(
            "feedback", "Feedback", 3, 4,
            columns=[
                ErdColSpec("id", "String", pk=True),
                ErdColSpec("topic", "String"),
                ErdColSpec("email", "String"),
                ErdColSpec("rating", "Int"),
                ErdColSpec("detail", "String"),
                ErdColSpec("createdAt", "DateTime"),
            ],
        ),
    ]

    relations = [
        ErdRelSpec("company", "user", "0..1", "0..*", "members", route="offset_left"),
        ErdRelSpec("user", "company", "0..1", "0..*", "owns", route="offset_right"),
        ErdRelSpec("company", "job", "1", "0..*", "posts"),
        ErdRelSpec("user", "analysis", "0..1", "0..*", "runs"),
        ErdRelSpec("job", "analysis", "0..1", "0..*", "target", route="highway_row1_row2"),
        ErdRelSpec("job", "application", "1", "0..*", "receives"),
        ErdRelSpec("user", "application", "0..1", "0..*", "submits"),
        ErdRelSpec("analysis", "application", "0..1", "0..*", "attaches"),
        ErdRelSpec("company", "join_req", "1", "0..*", "has"),
        ErdRelSpec("user", "join_req", "1", "0..*", "requests"),
        ErdRelSpec("company", "verif_req", "1", "0..*", "submits"),
        ErdRelSpec("user", "verif_req", "1", "0..*", "submittedBy"),
        ErdRelSpec("job", "job_report", "1", "0..*", "reported"),
        ErdRelSpec("user", "job_report", "1", "0..*", "reports"),
        ErdRelSpec("user", "audit_log", "1", "0..*", "logs"),
    ]
    return entities, relations


# ---------------------------------------------------------------------------
# 6. Validator (Zero Duplicate IDs, Zero Dangling Refs, Zero Node Overlaps)
# ---------------------------------------------------------------------------

def validate_mdj(doc: Dict[str, Any]) -> None:
    seen_ids: Dict[str, str] = {}
    refs: List[str] = []
    diagram_counts = {
        "UMLUseCaseDiagram": 0,
        "UMLActivityDiagram": 0,
        "UMLSequenceDiagram": 0,
        "UMLClassDiagram": 0,
        "ERDDiagram": 0,
    }
    overlaps: List[str] = []

    def walk(node: Any, path: str = "root") -> None:
        if isinstance(node, dict):
            if "_id" in node:
                nid = node["_id"]
                if nid in seen_ids:
                    raise AssertionError(f"Duplicate _id {nid} at {path} and {seen_ids[nid]}")
                seen_ids[nid] = path
            if "$ref" in node:
                refs.append(node["$ref"])
            t = node.get("_type")
            if t in diagram_counts:
                diagram_counts[t] += 1
                check_diagram_overlaps(node, overlaps)
            for k, v in node.items():
                walk(v, f"{path}.{k}")
        elif isinstance(node, list):
            for i, item in enumerate(node):
                walk(item, f"{path}[{i}]")

    walk(doc)

    missing_refs = [r for r in refs if r not in seen_ids]
    if missing_refs:
        raise AssertionError(f"Dangling $ref(s) found: {missing_refs[:10]}")

    if overlaps:
        raise AssertionError("Node overlaps detected:\n  " + "\n  ".join(overlaps))

    print("=== StarUML .mdj Validation Report ===")
    print(f"Total unique IDs   : {len(seen_ids)}")
    print(f"Total $ref links   : {len(refs)} (0 dangling)")
    print(f"Use Case Diagrams  : {diagram_counts['UMLUseCaseDiagram']}")
    print(f"Activity Diagrams  : {diagram_counts['UMLActivityDiagram']}")
    print(f"Sequence Diagrams  : {diagram_counts['UMLSequenceDiagram']}")
    print(f"Class Diagrams     : {diagram_counts['UMLClassDiagram']}")
    print(f"ERD Diagrams       : {diagram_counts['ERDDiagram']}")
    print(f"Total Diagrams     : {sum(diagram_counts.values())}")
    print("Geometry Check     : 0 node overlaps")


def check_diagram_overlaps(diag: Dict[str, Any], overlaps: List[str]) -> None:
    dtype = diag.get("_type")
    if dtype == "UMLSequenceDiagram":
        return
    skip_types = {"UMLUseCaseSubjectView", "UMLSwimlaneView"}
    edge_types = {
        "UMLAssociationView",
        "UMLIncludeView",
        "UMLExtendView",
        "UMLControlFlowView",
        "UMLSeqMessageView",
        "UMLDependencyView",
        "ERDRelationshipView",
    }
    boxes: List[Tuple[str, int, int, int, int]] = []
    for v in diag.get("ownedViews", []):
        vt = v.get("_type", "")
        if vt in skip_types or vt in edge_types:
            continue
        if all(k in v for k in ("left", "top", "width", "height")):
            boxes.append((v["_id"], v["left"], v["top"], v["width"], v["height"]))

    for i in range(len(boxes)):
        id1, x1, y1, w1, h1 = boxes[i]
        for j in range(i + 1, len(boxes)):
            id2, x2, y2, w2, h2 = boxes[j]
            if x1 < x2 + w2 and x1 + w1 > x2 and y1 < y2 + h2 and y1 + h1 > y2:
                overlaps.append(
                    f"{diag.get('name')}: {id1} ({x1},{y1},{w1},{h1}) overlaps {id2} ({x2},{y2},{w2},{h2})"
                )


# ---------------------------------------------------------------------------
# 6. Main Entrypoint
# ---------------------------------------------------------------------------

def generate_project() -> Dict[str, Any]:
    ids = IdGen("CGAI")
    proj_id = ids.next("PROJ")
    model_id = ids.next("MODEL")

    pkg_uc_id = ids.next("PKG")
    pkg_act_id = ids.next("PKG")
    pkg_seq_id = ids.next("PKG")
    pkg_cls_id = ids.next("PKG")

    uc_owned: List[Dict[str, Any]] = []
    act_owned: List[Dict[str, Any]] = []
    seq_owned: List[Dict[str, Any]] = []
    cls_owned: List[Dict[str, Any]] = []

    shared_actors: Dict[str, Dict[str, Any]] = {}
    for spec in get_usecase_specs():
        diag = build_usecase_diagram(ids, pkg_uc_id, spec, shared_actors, uc_owned)
        uc_owned.append(diag)

    for spec in get_activity_specs():
        act_obj, _ = build_activity_diagram(ids, pkg_act_id, spec)
        act_owned.append(act_obj)

    for spec in get_sequence_specs():
        collab_obj = build_sequence_diagram(ids, pkg_seq_id, spec)
        seq_owned.append(collab_obj)

    for spec in get_class_specs():
        cls_diag = build_class_diagram(ids, pkg_cls_id, spec, cls_owned)
        cls_owned.append(cls_diag)

    erd_model_id = ids.next("ERDM")
    erd_entities, erd_relations = get_erd_spec()
    erd_diag, erd_entity_models = build_erd_diagram(
        ids, erd_model_id, erd_entities, erd_relations
    )

    project = {
        "_type": "Project",
        "_id": proj_id,
        "name": "CareerGap AI-V2.0",
        "ownedElements": [
            {
                "_type": "UMLModel",
                "_id": model_id,
                "_parent": {"$ref": proj_id},
                "name": "CareerGap AI UML Model",
                "ownedElements": [
                    {
                        "_type": "UMLPackage",
                        "_id": pkg_uc_id,
                        "_parent": {"$ref": model_id},
                        "name": "01_UseCase_Diagrams",
                        "ownedElements": uc_owned,
                    },
                    {
                        "_type": "UMLPackage",
                        "_id": pkg_act_id,
                        "_parent": {"$ref": model_id},
                        "name": "02_Activity_Diagrams",
                        "ownedElements": act_owned,
                    },
                    {
                        "_type": "UMLPackage",
                        "_id": pkg_seq_id,
                        "_parent": {"$ref": model_id},
                        "name": "03_Sequence_Diagrams",
                        "ownedElements": seq_owned,
                    },
                    {
                        "_type": "UMLPackage",
                        "_id": pkg_cls_id,
                        "_parent": {"$ref": model_id},
                        "name": "04_Class_Diagrams",
                        "ownedElements": cls_owned,
                    },
                ],
            },
            {
                "_type": "ERDDataModel",
                "_id": erd_model_id,
                "_parent": {"$ref": proj_id},
                "name": "05_ERD_Diagram",
                "ownedElements": [erd_diag] + erd_entity_models,
            },
        ],
    }
    return project


def main() -> None:
    out_path = os.path.join("docs", "diagrams", "CareerGap_AI_UML.mdj")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    doc = generate_project()
    validate_mdj(doc)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print(f"Successfully generated: {out_path}")


if __name__ == "__main__":
    main()
