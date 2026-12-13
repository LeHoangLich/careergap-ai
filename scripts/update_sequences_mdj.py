#!/usr/bin/env python3
"""
Update all 9 Sequence Diagrams (SEQ01 -> SEQ09) in docs/diagrams/CareerGap_AI.mdj
to be 100% faithful to the codebase & SRS_CareerGap_AI_V2.md, with a spacious,
color-coded, collision-free StarUML layout.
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
    def __init__(self, prefix: str = "CGSEQ26") -> None:
        self._prefix = prefix
        self._c = 0

    def next(self, tag: str = "E") -> str:
        self._c += 1
        return f"{self._prefix}_{tag}_{self._c:05d}"


# ---------------------------------------------------------------------------
# Styling & Layout Constants
# ---------------------------------------------------------------------------

LIFELINE_TOP = 46
LIFELINE_W = 176
LIFELINE_H = 44
PITCH = 270
FIRST_LEFT = 48
FIRST_CX = FIRST_LEFT + LIFELINE_W // 2  # 136
LINEPART_TOP = LIFELINE_TOP + LIFELINE_H  # 90

MSG_STEP = 56
SELF_CALL_STEP = 74
FRAG_TOP_PAD = 48
FRAG_OP_DIV_PAD = 44
FRAG_BOT_PAD = 28
TAIL_PAD = 65
FRAME_X_PAD = 36
FRAME_BOT_PAD = 35

COLORS: Dict[str, Tuple[str, str]] = {
    "actor": ("#FEF3C7", "#B45309"),
    "ui": ("#EFF6FF", "#1D4ED8"),
    "api": ("#F0FDF4", "#15803D"),
    "ai": ("#FAF5FF", "#7E22CE"),
    "db": ("#F1F5F9", "#334155"),
}


def est_text_w(text: str, char_w: float = 6.9) -> int:
    return max(60, int(math.ceil(len(text) * char_w + 16)))


# ---------------------------------------------------------------------------
# Spec Dataclasses
# ---------------------------------------------------------------------------

@dataclass
class LifelineSpec:
    key: str
    name: str
    role_kind: str = "api"  # actor | ui | api | ai | db


@dataclass
class MsgSpec:
    src: str
    dst: str
    name: str
    is_reply: bool = False


@dataclass
class FragOperandSpec:
    guard: str
    items: List[MsgSpec]


@dataclass
class FragSpec:
    operator: str  # "opt" | "alt" | "loop"
    operands: List[FragOperandSpec]


# Step items in a sequence diagram can be MsgSpec or FragSpec
SeqStep = Any


@dataclass
class SequenceDiagramSpec:
    collab_name: str
    inter_name: str
    diag_name: str
    lifelines: List[LifelineSpec]
    steps: List[SeqStep]


# ---------------------------------------------------------------------------
# Builder
# ---------------------------------------------------------------------------

def build_sequence_collab(
    ids: IdGen, pkg_id: str, spec: SequenceDiagramSpec
) -> Dict[str, Any]:
    collab_id = ids.next("COL")
    inter_id = ids.next("INT")
    diag_id = ids.next("SQD")

    collab_attrs: List[Dict[str, Any]] = []
    participants: List[Dict[str, Any]] = []
    messages: List[Dict[str, Any]] = []
    fragments: List[Dict[str, Any]] = []
    owned_views: List[Dict[str, Any]] = []

    n_lf = len(spec.lifelines)
    last_lf_right = FIRST_LEFT + (n_lf - 1) * PITCH + LIFELINE_W
    frame_left = FIRST_LEFT - FRAME_X_PAD  # 12
    frame_top = 12
    frame_w = (last_lf_right + FRAME_X_PAD) - frame_left
    frag_left = FIRST_LEFT - 14  # 34
    frag_w = (last_lf_right + 14) - frag_left

    # 1. Pre-compute vertical Y layout for all messages & fragments
    cur_y = LINEPART_TOP + 54  # 144 for first message
    msg_num = 0

    # Store layout entries
    # Each entry: ("msg", MsgSpec, msg_num, y) or ("frag", FragSpec, frag_top, frag_bot, [(guard, op_top, op_bot, [(MsgSpec, msg_num, y)])])
    layout_items: List[Any] = []

    for step in spec.steps:
        if isinstance(step, MsgSpec):
            msg_num += 1
            layout_items.append(("msg", step, msg_num, cur_y))
            cur_y += SELF_CALL_STEP if step.src == step.dst else MSG_STEP
        elif isinstance(step, FragSpec):
            frag_top = cur_y - 12
            cur_y = frag_top + FRAG_TOP_PAD
            op_layouts = []
            for op_idx, op in enumerate(step.operands):
                op_top = frag_top + 23 if op_idx == 0 else cur_y
                if op_idx > 0:
                    cur_y += FRAG_OP_DIV_PAD
                op_msgs = []
                for m in op.items:
                    msg_num += 1
                    op_msgs.append((m, msg_num, cur_y))
                    cur_y += SELF_CALL_STEP if m.src == m.dst else MSG_STEP
                op_bot = cur_y - 12
                op_layouts.append((op.guard, op_top, op_bot, op_msgs))
            frag_bot = cur_y - MSG_STEP + FRAG_BOT_PAD + 20
            cur_y = frag_bot + 34
            layout_items.append(("frag", step, frag_top, frag_bot, op_layouts))

    last_msg_y = cur_y - MSG_STEP + 20
    linepart_h = (last_msg_y + TAIL_PAD) - LINEPART_TOP
    lifeline_h = LIFELINE_H + linepart_h
    frame_h = (LINEPART_TOP + linepart_h + FRAME_BOT_PAD) - frame_top

    # 2. Frame View (index 0)
    frame_vid = ids.next("FRV")
    frame_name_lbl_id = ids.next("LBL")
    frame_type_lbl_id = ids.next("LBL")
    frame_name_w = est_text_w(spec.inter_name)
    owned_views.append(
        {
            "_type": "UMLFrameView",
            "_id": frame_vid,
            "_parent": {"$ref": diag_id},
            "model": {"$ref": diag_id},
            "subViews": [
                {
                    "_type": "LabelView",
                    "_id": frame_name_lbl_id,
                    "_parent": {"$ref": frame_vid},
                    "lineColor": "#000000",
                    "fillColor": "#ffffff",
                    "fontColor": "#000000",
                    "font": "Arial;13;0",
                    "parentStyle": True,
                    "left": frame_left + 26,
                    "top": frame_top + 5,
                    "width": frame_name_w,
                    "height": 14,
                    "text": spec.inter_name,
                },
                {
                    "_type": "LabelView",
                    "_id": frame_type_lbl_id,
                    "_parent": {"$ref": frame_vid},
                    "lineColor": "#000000",
                    "fillColor": "#ffffff",
                    "fontColor": "#000000",
                    "font": "Arial;13;1",
                    "parentStyle": True,
                    "left": frame_left + 6,
                    "top": frame_top + 5,
                    "width": 16,
                    "height": 14,
                    "text": "sd",
                },
            ],
            "lineColor": "#334155",
            "fillColor": "#ffffff",
            "fontColor": "#000000",
            "font": "Arial;13;0",
            "parentStyle": False,
            "left": frame_left,
            "top": frame_top,
            "width": frame_w,
            "height": frame_h,
            "nameLabel": {"$ref": frame_name_lbl_id},
            "frameTypeLabel": {"$ref": frame_type_lbl_id},
        }
    )

    # 3. Lifelines (semantic + views)
    lf_cx: Dict[str, int] = {}
    lf_model_id: Dict[str, str] = {}
    lf_linepart_id: Dict[str, str] = {}

    for idx, lf in enumerate(spec.lifelines):
        attr_id = ids.next("ATTR")
        collab_attrs.append(
            {
                "_type": "UMLAttribute",
                "_id": attr_id,
                "_parent": {"$ref": collab_id},
                "name": f"Role{idx + 1}",
                "type": "",
            }
        )
        p_id = ids.next("LF")
        participants.append(
            {
                "_type": "UMLLifeline",
                "_id": p_id,
                "_parent": {"$ref": inter_id},
                "name": lf.name,
                "represent": {"$ref": attr_id},
                "isMultiInstance": False,
            }
        )

        left = FIRST_LEFT + idx * PITCH
        cx = left + LIFELINE_W // 2
        lf_cx[lf.key] = cx
        lf_model_id[lf.key] = p_id

        fill_c, line_c = COLORS.get(lf.role_kind, ("#EFF6FF", "#1D4ED8"))
        lf_vid = ids.next("LFV")
        nc_id = ids.next("NC")
        lp_id = ids.next("LP")
        lf_linepart_id[lf.key] = lp_id

        lbl_s_id = ids.next("LBL")
        lbl_n_id = ids.next("LBL")
        lbl_f_id = ids.next("LBL")
        lbl_p_id = ids.next("LBL")

        owned_views.append(
            {
                "_type": "UMLSeqLifelineView",
                "_id": lf_vid,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": p_id},
                "subViews": [
                    {
                        "_type": "UMLNameCompartmentView",
                        "_id": nc_id,
                        "_parent": {"$ref": lf_vid},
                        "model": {"$ref": p_id},
                        "subViews": [
                            {
                                "_type": "LabelView",
                                "_id": lbl_s_id,
                                "_parent": {"$ref": nc_id},
                                "visible": False,
                                "lineColor": line_c,
                                "fillColor": fill_c,
                                "fontColor": "#000000",
                                "font": "Arial;13;0",
                                "parentStyle": True,
                                "height": 13,
                            },
                            {
                                "_type": "LabelView",
                                "_id": lbl_n_id,
                                "_parent": {"$ref": nc_id},
                                "lineColor": line_c,
                                "fillColor": fill_c,
                                "fontColor": "#0F172A",
                                "font": "Arial;13;1",
                                "parentStyle": True,
                                "left": left + 6,
                                "top": LIFELINE_TOP + 12,
                                "width": LIFELINE_W - 12,
                                "height": 16,
                                "text": lf.name,
                            },
                            {
                                "_type": "LabelView",
                                "_id": lbl_f_id,
                                "_parent": {"$ref": nc_id},
                                "visible": False,
                                "lineColor": line_c,
                                "fillColor": fill_c,
                                "fontColor": "#000000",
                                "font": "Arial;13;0",
                                "parentStyle": True,
                                "width": 160,
                                "height": 13,
                                "text": f"(from {spec.inter_name})",
                            },
                            {
                                "_type": "LabelView",
                                "_id": lbl_p_id,
                                "_parent": {"$ref": nc_id},
                                "visible": False,
                                "lineColor": line_c,
                                "fillColor": fill_c,
                                "fontColor": "#000000",
                                "font": "Arial;13;0",
                                "parentStyle": True,
                                "height": 13,
                            },
                        ],
                        "lineColor": line_c,
                        "fillColor": fill_c,
                        "fontColor": "#0F172A",
                        "font": "Arial;13;0",
                        "parentStyle": True,
                        "left": left,
                        "top": LIFELINE_TOP,
                        "width": LIFELINE_W,
                        "height": LIFELINE_H,
                        "stereotypeLabel": {"$ref": lbl_s_id},
                        "nameLabel": {"$ref": lbl_n_id},
                        "namespaceLabel": {"$ref": lbl_f_id},
                        "propertyLabel": {"$ref": lbl_p_id},
                    },
                    {
                        "_type": "UMLLinePartView",
                        "_id": lp_id,
                        "_parent": {"$ref": lf_vid},
                        "model": {"$ref": p_id},
                        "lineColor": "#475569",
                        "fillColor": "#ffffff",
                        "fontColor": "#000000",
                        "font": "Arial;13;0",
                        "parentStyle": False,
                        "left": cx,
                        "top": LINEPART_TOP,
                        "width": 1,
                        "height": linepart_h,
                    },
                ],
                "lineColor": line_c,
                "fillColor": fill_c,
                "fontColor": "#0F172A",
                "font": "Arial;13;0",
                "parentStyle": False,
                "left": left,
                "top": LIFELINE_TOP,
                "width": LIFELINE_W,
                "height": lifeline_h,
                "nameCompartment": {"$ref": nc_id},
                "linePart": {"$ref": lp_id},
            }
        )

    # Helper to emit a message model + view
    def emit_message(m: MsgSpec, num: int, y: int) -> None:
        m_id = ids.next("MSG")
        m_obj: Dict[str, Any] = {
            "_type": "UMLMessage",
            "_id": m_id,
            "_parent": {"$ref": inter_id},
            "name": m.name,
            "source": {"$ref": lf_model_id[m.src]},
            "target": {"$ref": lf_model_id[m.dst]},
        }
        if m.is_reply:
            m_obj["messageSort"] = "reply"
        messages.append(m_obj)

        x1 = lf_cx[m.src]
        x2 = lf_cx[m.dst]
        mv_id = ids.next("MGV")
        lbl1_id = ids.next("LBL")
        lbl2_id = ids.next("LBL")
        lbl3_id = ids.next("LBL")

        full_text = f"{num} : {m.name}"
        text_w = est_text_w(full_text)

        if m.src == m.dst:
            pts = f"{x1}:{y};{x1 + 36}:{y};{x1 + 36}:{y + 22};{x1 + 7}:{y + 22}"
            lbl_left = x1 + 42
            lbl_top = y - 8
            act_left = x1 - 7
            act_top = y + 22
        else:
            if x1 < x2:
                pts = f"{x1 + 1}:{y};{x2 - 7}:{y}"
                mid_x = (x1 + x2) // 2
            else:
                pts = f"{x1 - 7}:{y};{x2 + 7}:{y}"
                mid_x = (x1 + x2) // 2
            lbl_left = max(frame_left + 12, mid_x - text_w // 2)
            lbl_top = y - 18
            act_left = x2 - 7
            act_top = y

        sub_views: List[Dict[str, Any]] = [
            {
                "_type": "EdgeLabelView",
                "_id": lbl1_id,
                "_parent": {"$ref": mv_id},
                "model": {"$ref": m_id},
                "lineColor": "#000000",
                "fillColor": "#ffffff",
                "fontColor": "#0F172A",
                "font": "Arial;12;0",
                "parentStyle": False,
                "left": lbl_left,
                "top": lbl_top,
                "width": text_w,
                "height": 15,
                "alpha": 1.5707963267948966,
                "distance": 10,
                "hostEdge": {"$ref": mv_id},
                "edgePosition": 1,
                "text": full_text,
            },
            {
                "_type": "EdgeLabelView",
                "_id": lbl2_id,
                "_parent": {"$ref": mv_id},
                "model": {"$ref": m_id},
                "visible": False,
                "lineColor": "#000000",
                "fillColor": "#ffffff",
                "fontColor": "#000000",
                "font": "Arial;12;0",
                "parentStyle": False,
                "left": lbl_left,
                "top": lbl_top - 14,
                "height": 13,
                "alpha": 1.5707963267948966,
                "distance": 25,
                "hostEdge": {"$ref": mv_id},
                "edgePosition": 1,
            },
            {
                "_type": "EdgeLabelView",
                "_id": lbl3_id,
                "_parent": {"$ref": mv_id},
                "model": {"$ref": m_id},
                "visible": False,
                "lineColor": "#000000",
                "fillColor": "#ffffff",
                "fontColor": "#000000",
                "font": "Arial;12;0",
                "parentStyle": False,
                "left": lbl_left,
                "top": lbl_top + 14,
                "height": 13,
                "alpha": -1.5707963267948966,
                "distance": 10,
                "hostEdge": {"$ref": mv_id},
                "edgePosition": 1,
            },
        ]

        mv_obj: Dict[str, Any] = {
            "_type": "UMLSeqMessageView",
            "_id": mv_id,
            "_parent": {"$ref": diag_id},
            "model": {"$ref": m_id},
            "subViews": sub_views,
            "lineColor": "#475569" if m.is_reply else "#0F172A",
            "fillColor": "#ffffff",
            "fontColor": "#0F172A",
            "font": "Arial;12;0",
            "parentStyle": False,
            "head": {"$ref": lf_linepart_id[m.dst]},
            "tail": {"$ref": lf_linepart_id[m.src]},
            "points": pts,
            "nameLabel": {"$ref": lbl1_id},
            "stereotypeLabel": {"$ref": lbl2_id},
            "propertyLabel": {"$ref": lbl3_id},
        }

        if not m.is_reply:
            act_id = ids.next("ACTV")
            sub_views.append(
                {
                    "_type": "UMLActivationView",
                    "_id": act_id,
                    "_parent": {"$ref": mv_id},
                    "model": {"$ref": m_id},
                    "lineColor": "#334155",
                    "fillColor": "#EFF6FF",
                    "fontColor": "#000000",
                    "font": "Arial;12;0",
                    "parentStyle": False,
                    "left": act_left,
                    "top": act_top,
                    "width": 14,
                    "height": 28,
                }
            )
            mv_obj["activation"] = {"$ref": act_id}

        owned_views.append(mv_obj)

    # 4. Emit Fragments and Messages
    for entry in layout_items:
        if entry[0] == "msg":
            _, m, num, y = entry
            emit_message(m, num, y)
        elif entry[0] == "frag":
            _, fspec, ftop, fbot, op_layouts = entry
            cf_id = ids.next("CF")
            cf_vid = ids.next("CFV")
            comp_id = ids.next("IOC")
            cf_lbl_n_id = ids.next("LBL")
            cf_lbl_t_id = ids.next("LBL")

            sem_ops: List[Dict[str, Any]] = []
            op_views: List[Dict[str, Any]] = []

            for op_idx, (guard, op_top, op_bot, op_msgs) in enumerate(op_layouts):
                op_id = ids.next("IOP")
                sem_ops.append(
                    {
                        "_type": "UMLInteractionOperand",
                        "_id": op_id,
                        "_parent": {"$ref": cf_id},
                        "name": f"Operand{op_idx + 1}",
                        "guard": guard,
                    }
                )
                op_vid = ids.next("IOV")
                g_lbl_id = ids.next("LBL")
                g_text = f"[{guard}]"
                op_h = (op_layouts[op_idx + 1][1] if op_idx + 1 < len(op_layouts) else fbot) - op_top
                op_views.append(
                    {
                        "_type": "UMLInteractionOperandView",
                        "_id": op_vid,
                        "_parent": {"$ref": comp_id},
                        "model": {"$ref": op_id},
                        "subViews": [
                            {
                                "_type": "LabelView",
                                "_id": g_lbl_id,
                                "_parent": {"$ref": op_vid},
                                "lineColor": "#475569",
                                "fillColor": "#ffffff",
                                "fontColor": "#0F172A",
                                "font": "Arial;12;1",
                                "parentStyle": True,
                                "left": frag_left + 16,
                                "top": op_top + 6,
                                "width": est_text_w(g_text),
                                "height": 14,
                                "text": g_text,
                            }
                        ],
                        "lineColor": "#475569",
                        "fillColor": "#ffffff",
                        "fontColor": "#0F172A",
                        "font": "Arial;12;0",
                        "parentStyle": True,
                        "left": frag_left,
                        "top": op_top,
                        "width": frag_w,
                        "height": max(30, op_h),
                        "guardLabel": {"$ref": g_lbl_id},
                    }
                )

            fragments.append(
                {
                    "_type": "UMLCombinedFragment",
                    "_id": cf_id,
                    "_parent": {"$ref": inter_id},
                    "interactionOperator": fspec.operator,
                    "operands": sem_ops,
                }
            )

            cf_h = fbot - ftop
            owned_views.append(
                {
                    "_type": "UMLCombinedFragmentView",
                    "_id": cf_vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": cf_id},
                    "subViews": [
                        {
                            "_type": "LabelView",
                            "_id": cf_lbl_n_id,
                            "_parent": {"$ref": cf_vid},
                            "visible": False,
                            "lineColor": "#475569",
                            "fillColor": "#ffffff",
                            "fontColor": "#000000",
                            "font": "Arial;13;0",
                            "parentStyle": True,
                            "left": frag_left + 26,
                            "top": ftop + 5,
                            "height": 13,
                        },
                        {
                            "_type": "LabelView",
                            "_id": cf_lbl_t_id,
                            "_parent": {"$ref": cf_vid},
                            "lineColor": "#475569",
                            "fillColor": "#ffffff",
                            "fontColor": "#0F172A",
                            "font": "Arial;13;1",
                            "parentStyle": True,
                            "left": frag_left + 6,
                            "top": ftop + 5,
                            "width": 28,
                            "height": 14,
                            "text": fspec.operator,
                        },
                        {
                            "_type": "UMLInteractionOperandCompartmentView",
                            "_id": comp_id,
                            "_parent": {"$ref": cf_vid},
                            "model": {"$ref": cf_id},
                            "subViews": op_views,
                            "lineColor": "#475569",
                            "fillColor": "#ffffff",
                            "fontColor": "#000000",
                            "font": "Arial;13;0",
                            "parentStyle": True,
                            "left": frag_left,
                            "top": ftop + 23,
                            "width": frag_w,
                            "height": cf_h - 23,
                        },
                    ],
                    "lineColor": "#475569",
                    "fillColor": "#ffffff",
                    "fontColor": "#000000",
                    "font": "Arial;13;0",
                    "parentStyle": False,
                    "left": frag_left,
                    "top": ftop,
                    "width": frag_w,
                    "height": cf_h,
                    "nameLabel": {"$ref": cf_lbl_n_id},
                    "frameTypeLabel": {"$ref": cf_lbl_t_id},
                    "operandCompartment": {"$ref": comp_id},
                }
            )

            # Emit messages inside this fragment after the fragment view
            for _, _, _, op_msgs in op_layouts:
                for m, num, y in op_msgs:
                    emit_message(m, num, y)

    return {
        "_type": "UMLCollaboration",
        "_id": collab_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.collab_name,
        "ownedElements": [
            {
                "_type": "UMLInteraction",
                "_id": inter_id,
                "_parent": {"$ref": collab_id},
                "name": spec.inter_name,
                "ownedElements": [
                    {
                        "_type": "UMLSequenceDiagram",
                        "_id": diag_id,
                        "_parent": {"$ref": inter_id},
                        "name": spec.diag_name,
                        "ownedViews": owned_views,
                    }
                ],
                "participants": participants,
                "messages": messages,
                "fragments": fragments,
            }
        ],
        "attributes": collab_attrs,
    }


# ---------------------------------------------------------------------------
# All 9 Sequence Diagram Specifications (Verified against Codebase & SRS)
# ---------------------------------------------------------------------------

def build_all_specs() -> List[SequenceDiagramSpec]:
    return [
        # SEQ01: Đăng ký & Xác minh Email
        SequenceDiagramSpec(
            collab_name="Collab_SEQ01_DangKyVaXacMinhEmail",
            inter_name="SD01_DangKyVaXacMinhEmail",
            diag_name="SEQ01_DangKyVaXacMinhEmail",
            lifelines=[
                LifelineSpec("u", "Người dùng", "actor"),
                LifelineSpec("ui", "AuthModalUI", "ui"),
                LifelineSpec("api", "AuthAPI", "api"),
                LifelineSpec("svc", "AuthService", "api"),
                LifelineSpec("db", "PostgreSQL", "db"),
                LifelineSpec("mail", "MailerService", "ai"),
            ],
            steps=[
                MsgSpec("u", "ui", "Nhập thông tin đăng ký (Họ tên, Email, Mật khẩu, Vai trò)"),
                MsgSpec("ui", "api", "POST /api/auth/register"),
                MsgSpec("api", "db", "consumeAuthRateLimit() & user.findUnique(email)"),
                MsgSpec("db", "api", "allowed = true, existing = null", is_reply=True),
                MsgSpec("api", "svc", "hashPasswordAsync(password)"),
                MsgSpec("svc", "api", "salt:scryptHash", is_reply=True),
                MsgSpec("api", "db", "user.create() & mergeAnonHistoryToUser(userId)"),
                MsgSpec("db", "api", "userRecord (active | registered)", is_reply=True),
                MsgSpec("api", "svc", "createSessionToken(HMAC-SHA256)"),
                MsgSpec("svc", "api", "signedCookieToken (30 ngày)", is_reply=True),
                FragSpec(
                    "opt",
                    [
                        FragOperandSpec(
                            'role == "recruiter"',
                            [
                                MsgSpec("api", "mail", "sendNotificationEmail(email, verifyUrl)"),
                                MsgSpec("mail", "api", "sentStatus = true", is_reply=True),
                                MsgSpec("api", "ui", "201 Created (Yêu cầu xác minh email)", is_reply=True),
                                MsgSpec("u", "ui", "Mở liên kết /verify-email?token=..."),
                                MsgSpec("ui", "api", "POST /api/auth/verify-email (token)"),
                                MsgSpec("api", "db", "user.update(accountStatus = email_verified)"),
                                MsgSpec("db", "api", "updatedUser", is_reply=True),
                            ],
                        )
                    ],
                ),
                MsgSpec("api", "ui", "200 OK / 201 Created (Set-Cookie phiên)", is_reply=True),
                MsgSpec("ui", "u", "Điều hướng vào hệ thống theo vai trò"),
            ],
        ),

        # SEQ02: Phân tích Career Gap AI
        SequenceDiagramSpec(
            collab_name="Collab_SEQ02_PhanTichCareerGapAI",
            inter_name="SD02_PhanTichCareerGapAI",
            diag_name="SEQ02_PhanTichCareerGapAI",
            lifelines=[
                LifelineSpec("u", "Ứng viên / Khách", "actor"),
                LifelineSpec("ui", "CareerGapStudio", "ui"),
                LifelineSpec("api", "AnalyzeAPI", "api"),
                LifelineSpec("ga", "GapAnalyzer", "ai"),
                LifelineSpec("llm", "LlmClient", "ai"),
                LifelineSpec("se", "ScoringEngine", "api"),
                LifelineSpec("db", "PostgreSQL", "db"),
            ],
            steps=[
                MsgSpec("u", "ui", "Chọn việc làm mục tiêu, nhập CV & ngân sách giờ"),
                MsgSpec("ui", "api", "POST /api/career-gap/analyze"),
                MsgSpec("api", "db", "Tính SHA-256 inputHash & tìm Cache 7 ngày"),
                MsgSpec("db", "api", "cacheMiss (Chưa có bản ghi)", is_reply=True),
                FragSpec(
                    "alt",
                    [
                        FragOperandSpec(
                            "Chưa có Cache 7 ngày & Còn lượt Quota",
                            [
                                MsgSpec("api", "db", "consumeAnalyzeRateLimit() & loadSkillRubric()"),
                                MsgSpec("db", "api", "quotaAllowed + loadedRubric", is_reply=True),
                                MsgSpec("api", "ga", "analyzeCareerGap(input, rubric)"),
                                MsgSpec("ga", "llm", "redactPii + generateStructuredObject (hoặc Mock)"),
                                MsgSpec("llm", "ga", "rawAssessments & rawRoadmap", is_reply=True),
                                MsgSpec("ga", "se", "computeDeterministicScore(verifiedAssessments)"),
                                MsgSpec("se", "ga", "matchScore, matched/weak/missingSkills", is_reply=True),
                                MsgSpec("ga", "api", "GapAnalysisResult (đã khớp ngân sách giờ)", is_reply=True),
                                MsgSpec("api", "db", "careerGapAnalysis.create(result, inputHash)"),
                                MsgSpec("db", "api", "savedAnalysis", is_reply=True),
                            ],
                        )
                    ],
                ),
                MsgSpec("api", "ui", "200 OK (matchScore %, Rubric, Lộ trình)", is_reply=True),
                MsgSpec("ui", "u", "Hiển thị biểu đồ, checklist & nút Xuất .md"),
            ],
        ),

        # SEQ03: Ứng tuyển việc làm & Toàn vẹn điểm AI
        SequenceDiagramSpec(
            collab_name="Collab_SEQ03_UngTuyenViecLam",
            inter_name="SD03_UngTuyenViecLam",
            diag_name="SEQ03_UngTuyenViecLam",
            lifelines=[
                LifelineSpec("u", "Ứng viên", "actor"),
                LifelineSpec("ui", "ApplyJobModal", "ui"),
                LifelineSpec("api", "ApplicationsAPI", "api"),
                LifelineSpec("guard", "AuthCookieGuard", "api"),
                LifelineSpec("db", "PostgreSQL", "db"),
            ],
            steps=[
                MsgSpec("u", "ui", "Kiểm tra CV, nhập Thư giới thiệu & nhấn Nộp đơn"),
                MsgSpec("ui", "api", "POST /api/applications (jobId, cvText, analysisId)"),
                MsgSpec("api", "guard", "requireAuthenticatedUser(request)"),
                MsgSpec("guard", "api", "authenticatedUser (role = candidate)", is_reply=True),
                MsgSpec("api", "db", "job.findUnique(jobId)"),
                MsgSpec("db", "api", "job (isActive = true, moderationStatus = approved)", is_reply=True),
                FragSpec(
                    "opt",
                    [
                        FragOperandSpec(
                            "analysisId != null",
                            [
                                MsgSpec("api", "db", "careerGapAnalysis.findUnique(analysisId)"),
                                MsgSpec("db", "api", "analysis (cvText gốc, matchScore)", is_reply=True),
                                MsgSpec("api", "api", "Đối chiếu normalizeWhitespace(analysis.cvText, cvText)"),
                            ],
                        )
                    ],
                ),
                MsgSpec("api", "db", "jobApplication.upsert(effectiveScore; xóa screeningJson nếu CV đổi)"),
                MsgSpec("db", "api", "savedApplication (status = pending)", is_reply=True),
                MsgSpec("api", "ui", "201 Created / 200 OK (application)", is_reply=True),
                MsgSpec("ui", "u", "Thông báo nộp đơn ứng tuyển thành công"),
            ],
        ),

        # SEQ04: Đăng tin tuyển dụng & Kiểm duyệt 2 lớp AI
        SequenceDiagramSpec(
            collab_name="Collab_SEQ04_DangTinVaKiemDuyetAI",
            inter_name="SD04_DangTinVaKiemDuyetAI",
            diag_name="SEQ04_DangTinVaKiemDuyetAI",
            lifelines=[
                LifelineSpec("r", "Nhà tuyển dụng", "actor"),
                LifelineSpec("ui", "RecruiterDashboard", "ui"),
                LifelineSpec("api", "RecruiterJobsAPI", "api"),
                LifelineSpec("mod", "JobModerationService", "api"),
                LifelineSpec("llm", "LlmClient", "ai"),
                LifelineSpec("db", "PostgreSQL", "db"),
            ],
            steps=[
                MsgSpec("r", "ui", "Điền biểu mẫu tin tuyển dụng (hoặc AI Auto-fill JD) & Đăng tin"),
                MsgSpec("ui", "api", "POST /api/recruiter/jobs"),
                MsgSpec("api", "db", "consumeRecruiterJobWriteRateLimit() & company.findUnique()"),
                MsgSpec("db", "api", "allowed = true, verificationStatus", is_reply=True),
                MsgSpec("api", "mod", "assessJobModerationRisk(fullJobText)"),
                MsgSpec("mod", "mod", "Lớp 1: detectFlaggedKeywords(deobfuscatedText)"),
                FragSpec(
                    "opt",
                    [
                        FragOperandSpec(
                            "Lớp 1 sạch — không có từ khóa cấm",
                            [
                                MsgSpec("mod", "llm", "Lớp 2: generateStructuredObject(semanticScamSchema, 4s)"),
                                MsgSpec("llm", "mod", "{ isSuspicious, reason, matchedSignals }", is_reply=True),
                            ],
                        )
                    ],
                ),
                MsgSpec("mod", "api", "JobModerationAssessment", is_reply=True),
                MsgSpec("api", "db", "job.create(moderationStatus, isActive = isVerified)"),
                MsgSpec("db", "api", "createdJob", is_reply=True),
                MsgSpec("api", "ui", "201 Created (job, isDraft)", is_reply=True),
                MsgSpec("ui", "r", "Hiển thị trạng thái xuất bản / chờ duyệt"),
            ],
        ),

        # SEQ05: Sàng lọc ứng viên hàng loạt & Sinh câu hỏi phỏng vấn
        SequenceDiagramSpec(
            collab_name="Collab_SEQ05_SangLocUngVienVaCauHoiPV",
            inter_name="SD05_SangLocUngVienVaCauHoiPV",
            diag_name="SEQ05_SangLocUngVienVaCauHoiPV",
            lifelines=[
                LifelineSpec("r", "Nhà tuyển dụng", "actor"),
                LifelineSpec("ui", "RecruiterDashboard", "ui"),
                LifelineSpec("api", "ScreeningAPI", "api"),
                LifelineSpec("scr", "RecruiterScreener", "ai"),
                LifelineSpec("llm", "LlmClient", "ai"),
                LifelineSpec("se", "ScoringEngine", "api"),
                LifelineSpec("db", "PostgreSQL", "db"),
            ],
            steps=[
                MsgSpec("r", "ui", "Nhấn Sàng lọc AI hồ sơ chưa chấm cho tin tuyển dụng"),
                MsgSpec("ui", "api", "POST /api/recruiter/jobs/[id]/screen"),
                MsgSpec("api", "db", "Kiểm tra Quota & lấy tối đa 5 JobApplication + SkillRubric"),
                MsgSpec("db", "api", "unscoredApplications[<=5] + rubric", is_reply=True),
                FragSpec(
                    "loop",
                    [
                        FragOperandSpec(
                            "mỗi ứng viên trong lô <= 5",
                            [
                                MsgSpec("api", "scr", "screenCandidateForJob(cvText, job, rubric)"),
                                MsgSpec("scr", "llm", "redactPii + generateStructuredObject(screeningSchema)"),
                                MsgSpec("llm", "scr", "skillAssessments + summary", is_reply=True),
                                MsgSpec("scr", "se", "computeDeterministicScore(assessments)"),
                                MsgSpec("se", "scr", "matchScore + recommendation", is_reply=True),
                                MsgSpec("scr", "api", "RecruiterScreeningResult", is_reply=True),
                                MsgSpec("api", "db", "jobApplication.update(matchScore, screeningJson)"),
                                MsgSpec("db", "api", "updatedApplication", is_reply=True),
                            ],
                        )
                    ],
                ),
                MsgSpec("api", "ui", "200 OK (Danh sách xếp hạng ứng viên)", is_reply=True),
                MsgSpec("r", "ui", "Chọn ứng viên & nhấn Sinh câu hỏi phỏng vấn"),
                MsgSpec("ui", "api", "POST /api/recruiter/applications/[id]/interview-questions"),
                MsgSpec("api", "scr", "generateInterviewQuestions(weak/missingSkills)"),
                MsgSpec("scr", "llm", "generateStructuredObject(3-5 câu hỏi STAR/Scenario)"),
                MsgSpec("llm", "scr", "questions[]", is_reply=True),
                MsgSpec("scr", "api", "InterviewQuestionItem[]", is_reply=True),
                MsgSpec("api", "db", "jobApplication.update(interviewQuestionsJson)"),
                MsgSpec("db", "api", "savedQuestions", is_reply=True),
                MsgSpec("api", "ui", "200 OK (questions[])", is_reply=True),
                MsgSpec("ui", "r", "Hiển thị bộ câu hỏi phỏng vấn cá nhân hóa"),
            ],
        ),

        # SEQ06: Quản trị viên duyệt xác minh công ty
        SequenceDiagramSpec(
            collab_name="Collab_SEQ06_AdminDuyetXacMinhCongTy",
            inter_name="SD06_AdminDuyetXacMinhCongTy",
            diag_name="SEQ06_AdminDuyetXacMinhCongTy",
            lifelines=[
                LifelineSpec("a", "Quản trị viên", "actor"),
                LifelineSpec("ui", "AdminPortalUI", "ui"),
                LifelineSpec("api", "AdminVerificationAPI", "api"),
                LifelineSpec("db", "PostgreSQL (Tx)", "db"),
                LifelineSpec("mail", "MailerService", "ai"),
            ],
            steps=[
                MsgSpec("a", "ui", "Xem tài liệu ĐKKD & chọn Duyệt / Từ chối"),
                MsgSpec("ui", "api", "PATCH /api/admin/verifications/[id] (decision, reason)"),
                MsgSpec("api", "db", "requireAdmin() & findUnique(status = pending_review)"),
                MsgSpec("db", "api", "verification + company + submittedBy", is_reply=True),
                MsgSpec("api", "db", "BEGIN TRANSACTION ($transaction)"),
                MsgSpec("api", "db", "companyVerificationRequest.update(status, reviewedById)"),
                MsgSpec("api", "db", "company.update(verificationStatus: verified | rejected)"),
                MsgSpec("api", "db", "user.updateMany(ownerId -> accountStatus = active nếu duyệt)"),
                MsgSpec("api", "db", "adminAuditLog.create(action, targetId, metadataJson)"),
                MsgSpec("db", "api", "COMMIT TRANSACTION (updatedVerification)", is_reply=True),
                MsgSpec("api", "mail", "sendNotificationEmail(recruiterEmail, decisionResult)"),
                MsgSpec("mail", "api", "emailDelivered", is_reply=True),
                MsgSpec("api", "ui", "200 OK (verification)", is_reply=True),
                MsgSpec("ui", "a", "Cập nhật trạng thái hồ sơ trên bảng Quản trị"),
            ],
        ),

        # SEQ07: Bóc tách CV & Tối ưu câu chữ STAR/XYZ
        SequenceDiagramSpec(
            collab_name="Collab_SEQ07_BocTachVaToiUuCV",
            inter_name="SD07_BocTachVaToiUuCV",
            diag_name="SEQ07_BocTachVaToiUuCV",
            lifelines=[
                LifelineSpec("u", "Ứng viên", "actor"),
                LifelineSpec("ui", "CareerGapStudio", "ui"),
                LifelineSpec("api", "CvAndAiAPI", "api"),
                LifelineSpec("ext", "CvFileExtractor", "api"),
                LifelineSpec("pr", "CvParser & Rewriter", "ai"),
                LifelineSpec("llm", "LlmClient", "ai"),
            ],
            steps=[
                MsgSpec("u", "ui", "Tải lên tệp CV (.pdf / .docx / ảnh <= 5MB)"),
                MsgSpec("ui", "api", "POST /api/cv/parse-file (multipart form-data)"),
                MsgSpec("api", "ext", "extractCvFromFile(bytes, mimeType)"),
                MsgSpec("ext", "api", "extractedText (unpdf / mammoth / Vision OCR)", is_reply=True),
                MsgSpec("api", "ui", "200 OK (cvText)", is_reply=True),
                MsgSpec("ui", "api", "POST /api/career-gap/parse-cv (cvText)"),
                MsgSpec("api", "pr", "parseCv(cvText) + redactPii + wrapUntrusted"),
                MsgSpec("pr", "llm", "generateStructuredObject(parsedCvSchema / Mock)"),
                MsgSpec("llm", "pr", "ParsedCvProfile (Kinh nghiệm, Dự án, Kỹ năng)", is_reply=True),
                MsgSpec("pr", "api", "parsedCv", is_reply=True),
                MsgSpec("api", "ui", "200 OK (parsedCv)", is_reply=True),
                MsgSpec("u", "ui", "Nhấn Gợi ý tối ưu câu chữ CV theo vị trí mục tiêu"),
                MsgSpec("ui", "api", "POST /api/career-gap/rewrite-cv (weak/missingSkills)"),
                MsgSpec("api", "pr", "rewriteCvBullets(cvText, targetRole, skills)"),
                MsgSpec("pr", "llm", "generateStructuredObject(cvRewriteSchema / Mock)"),
                MsgSpec("llm", "pr", "3-5 gợi ý Trước/Sau (STAR/XYZ) + lý do", is_reply=True),
                MsgSpec("pr", "api", "CvRewriteResult", is_reply=True),
                MsgSpec("api", "ui", "200 OK (suggestions[])", is_reply=True),
                MsgSpec("ui", "u", "Xem lý do cải thiện & Áp dụng cập nhật hồ sơ CV"),
            ],
        ),

        # SEQ08: Onboarding Doanh nghiệp & Gia nhập Công ty
        SequenceDiagramSpec(
            collab_name="Collab_SEQ08_OnboardingCongTyVaGiaNhap",
            inter_name="SD08_OnboardingCongTyVaGiaNhap",
            diag_name="SEQ08_OnboardingCongTyVaGiaNhap",
            lifelines=[
                LifelineSpec("r", "Nhà tuyển dụng mới", "actor"),
                LifelineSpec("ui", "OnboardingUI", "ui"),
                LifelineSpec("api", "OnboardingAPI", "api"),
                LifelineSpec("db", "PostgreSQL", "db"),
                LifelineSpec("own", "Chủ công ty", "actor"),
                LifelineSpec("adm", "AdminPortal", "ui"),
            ],
            steps=[
                MsgSpec("r", "ui", "Truy cập /recruiter/onboarding & nhập thông tin Công ty, MST"),
                MsgSpec("ui", "api", "POST /api/recruiter/onboarding/company (taxCode)"),
                MsgSpec("api", "db", "company.findUnique(taxCode)"),
                MsgSpec("db", "api", "existingCompany | null", is_reply=True),
                FragSpec(
                    "alt",
                    [
                        FragOperandSpec(
                            "MST chưa tồn tại — Tạo công ty mới",
                            [
                                MsgSpec("api", "db", "company.create(unverified, ownerId) & user.update(companyId)"),
                                MsgSpec("db", "api", "createdCompany", is_reply=True),
                                MsgSpec("api", "ui", "201 Created (company)", is_reply=True),
                                MsgSpec("r", "ui", "Tải lên Giấy phép ĐKKD (PDF / Ảnh <= 5MB)"),
                                MsgSpec("ui", "api", "POST /api/recruiter/onboarding/document"),
                                MsgSpec("api", "db", "companyVerificationRequest.create(pending_review)"),
                                MsgSpec("db", "api", "verificationRequest", is_reply=True),
                                MsgSpec("api", "adm", "Hiển thị hồ sơ chờ Admin thẩm định", is_reply=True),
                            ],
                        ),
                        FragOperandSpec(
                            "MST đã tồn tại — Xin gia nhập công ty",
                            [
                                MsgSpec("api", "db", "companyJoinRequest.upsert(status = pending)"),
                                MsgSpec("db", "api", "joinRequest", is_reply=True),
                                MsgSpec("api", "ui", "200 OK (mode = join_request_created)", is_reply=True),
                                MsgSpec("own", "api", "PATCH /api/recruiter/join-requests/[id] (approve | reject)"),
                                MsgSpec("api", "db", "$transaction(joinRequest.update + user.companyId)"),
                                MsgSpec("db", "api", "updatedJoinRequest", is_reply=True),
                            ],
                        ),
                    ],
                ),
                MsgSpec("api", "ui", "Cập nhật trạng thái Onboarding & quyền Tuyển dụng", is_reply=True),
            ],
        ),

        # SEQ09: Báo cáo tin vi phạm & Xử lý kiểm duyệt Admin
        SequenceDiagramSpec(
            collab_name="Collab_SEQ09_BaoCaoViPhamVaXuLyAdmin",
            inter_name="SD09_BaoCaoViPhamVaXuLyAdmin",
            diag_name="SEQ09_BaoCaoViPhamVaXuLyAdmin",
            lifelines=[
                LifelineSpec("u", "Ứng viên", "actor"),
                LifelineSpec("jui", "JobDetailUI", "ui"),
                LifelineSpec("api", "ReportAndAdminAPI", "api"),
                LifelineSpec("db", "PostgreSQL (Tx)", "db"),
                LifelineSpec("adm", "Quản trị viên", "actor"),
                LifelineSpec("aui", "AdminPortalUI", "ui"),
            ],
            steps=[
                MsgSpec("u", "jui", "Nhấn Báo cáo tin vi phạm, chọn lý do & chi tiết"),
                MsgSpec("jui", "api", "POST /api/jobs/[slug]/report"),
                MsgSpec("api", "db", "consumeJobReportRateLimit() & jobReport.create(pending)"),
                MsgSpec("db", "api", "createdReport", is_reply=True),
                MsgSpec("api", "jui", "201 Created (Đã tiếp nhận báo cáo)", is_reply=True),
                MsgSpec("adm", "aui", "Mở danh sách báo cáo vi phạm (/admin/verifications)"),
                MsgSpec("aui", "api", "GET /api/admin/reports"),
                MsgSpec("api", "db", "jobReport.findMany(status = pending)"),
                MsgSpec("db", "api", "reports[]", is_reply=True),
                MsgSpec("api", "aui", "200 OK (reports[])", is_reply=True),
                MsgSpec("adm", "aui", "Chọn quyết định xử lý & nhập resolutionNote"),
                MsgSpec("aui", "api", "PATCH /api/admin/reports/[id] (action, resolutionNote)"),
                MsgSpec("api", "db", "BEGIN $transaction & jobReport.update(dismissed | action_taken)"),
                FragSpec(
                    "alt",
                    [
                        FragOperandSpec(
                            "action in [remove_job, warn_recruiter, suspend_recruiter]",
                            [
                                MsgSpec("api", "db", "Cập nhật Job (removed) / User (warningCount++ | suspended)"),
                            ],
                        )
                    ],
                ),
                MsgSpec("api", "db", "adminAuditLog.create(report_action, reason) & COMMIT"),
                MsgSpec("db", "api", "updatedReport", is_reply=True),
                MsgSpec("api", "aui", "200 OK (report)", is_reply=True),
                MsgSpec("aui", "adm", "Cập nhật danh sách & nhật ký kiểm toán Admin"),
            ],
        ),
    ]


def main() -> None:
    mdj_path = os.path.join("docs", "diagrams", "CareerGap_AI.mdj")
    with open(mdj_path, encoding="utf-8") as f:
        data = json.load(f)

    seq_pkg = data["ownedElements"][4]
    assert seq_pkg.get("name") == "5. Biểu đồ Tuần tự (Sequence)", f"Unexpected pkg[4]: {seq_pkg.get('name')}"
    pkg_id = seq_pkg["_id"]

    ids = IdGen("CGSEQ26")
    specs = build_all_specs()
    seq_pkg["ownedElements"] = [build_sequence_collab(ids, pkg_id, sp) for sp in specs]

    with open(mdj_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent="\t")

    print(f"Successfully updated {len(specs)} Sequence diagrams in {mdj_path}.")


if __name__ == "__main__":
    main()
