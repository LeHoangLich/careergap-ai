#!/usr/bin/env python3
"""
Update all 9 UML Activity diagrams (ACT00_TongQuat .. ACT08_QuanTriVaKiemDuyet)
in docs/diagrams/CareerGap_AI.mdj so they match the codebase & SRS accurately
and have a clean, spacious, collision-free StarUML layout.

All other packages (ERD, Class, Use Case, Sequence) are preserved untouched.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


MDJ_PATH = os.path.join("docs", "diagrams", "CareerGap_AI.mdj")

# Layout constants (generous spacing, 51px clear side corridors in every lane)
START_X = 40
START_Y = 30
LANE_W = 350
HEADER_H = 34
TOP_PAD = 70
BOT_PAD = 70
ROW_STEP = 124

ACTION_W = 248
ACTION_H = 62
INIT_W, INIT_H = 24, 24
DEC_W, DEC_H = 36, 36
FINAL_W, FINAL_H = 28, 28
CORRIDOR_INSET = 24  # 24px from lane border, 27px from action box border


class IdGen:
    def __init__(self, prefix: str = "CGACT26") -> None:
        self._prefix = prefix
        self._counter = 0

    def next(self, tag: str = "E") -> str:
        self._counter += 1
        return f"{self._prefix}_{tag}_{self._counter:05d}"


@dataclass
class NodeSpec:
    key: str
    kind: str  # "initial" | "action" | "decision" | "final"
    lane: int
    row: int
    name: str = ""


@dataclass
class EdgeSpec:
    src: str
    dst: str
    guard: str = ""
    points: Optional[List[Tuple[int, int]]] = None
    label_pos: Optional[Tuple[int, int]] = None  # (left, top)


@dataclass
class ActivitySpec:
    act_name: str
    diag_name: str
    lanes: List[str]
    nodes: List[NodeSpec]
    edges: List[EdgeSpec]


def lane_left(lane: int) -> int:
    return START_X + lane * LANE_W


def lane_right(lane: int) -> int:
    return START_X + (lane + 1) * LANE_W


def lane_cx(lane: int) -> int:
    return START_X + lane * LANE_W + LANE_W // 2


def row_cy(row: int) -> int:
    return START_Y + HEADER_H + TOP_PAD + row * ROW_STEP


def left_rail(lane: int) -> int:
    return lane_left(lane) + CORRIDOR_INSET


def right_rail(lane: int) -> int:
    return lane_right(lane) - CORRIDOR_INSET


def mid_y(r1: int, r2: int) -> int:
    return (row_cy(r1) + row_cy(r2)) // 2


def node_rect(n: NodeSpec) -> Tuple[int, int, int, int]:
    cx, cy = lane_cx(n.lane), row_cy(n.row)
    if n.kind == "initial":
        w, h = INIT_W, INIT_H
    elif n.kind == "decision":
        w, h = DEC_W, DEC_H
    elif n.kind == "final":
        w, h = FINAL_W, FINAL_H
    else:
        w, h = ACTION_W, ACTION_H
    return (cx - w // 2, cy - h // 2, w, h)


def auto_ortho_points(
    src_rect: Tuple[int, int, int, int],
    dst_rect: Tuple[int, int, int, int],
) -> List[Tuple[int, int]]:
    sx, sy, sw, sh = src_rect
    dx, dy, dw, dh = dst_rect
    scx, scy = sx + sw // 2, sy + sh // 2
    dcx, dcy = dx + dw // 2, dy + dh // 2

    if abs(scx - dcx) <= 4:
        # Straight vertical
        if scy < dcy:
            return [(scx, sy + sh), (dcx, dy)]
        return [(scx, sy), (dcx, dy + dh)]

    if abs(scy - dcy) <= 4:
        # Straight horizontal
        if scx < dcx:
            return [(sx + sw, scy), (dx, dcy)]
        return [(sx, scy), (dx + dw, dcy)]

    # Default L/Z going down from bottom of src into top of dst
    my = ((sy + sh) + dy) // 2
    return [(scx, sy + sh), (scx, my), (dcx, my), (dcx, dy)]


def build_activity_specs() -> List[ActivitySpec]:
    specs: List[ActivitySpec] = []

    # -----------------------------------------------------------------------
    # ACT00_TongQuat
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT00_TongQuat",
            diag_name="ACT00_TongQuat",
            lanes=[
                "Ứng viên",
                "Hệ thống CareerGap AI",
                "Nhà tuyển dụng",
                "Quản trị viên",
            ],
            nodes=[
                NodeSpec("init", "initial", 2, 0, "InitialNode1"),
                NodeSpec(
                    "reg_ntd",
                    "action",
                    2,
                    1,
                    "Đăng ký NTD & Gửi hồ sơ xác minh Công ty",
                ),
                NodeSpec(
                    "verify_tax",
                    "action",
                    3,
                    1,
                    "Thẩm định Giấy phép ĐKKD & Mã số thuế",
                ),
                NodeSpec("dec1", "decision", 3, 2, "DecisionNode1"),
                NodeSpec(
                    "post_job",
                    "action",
                    2,
                    3,
                    "Đăng tin tuyển dụng IT (hỗ trợ AI bóc tách JD)",
                ),
                NodeSpec(
                    "auto_mod",
                    "action",
                    1,
                    3,
                    "Kiểm duyệt tự động 2 lớp (Từ khóa & AI)",
                ),
                NodeSpec("dec2", "decision", 1, 4, "DecisionNode2"),
                NodeSpec(
                    "manual_mod",
                    "action",
                    3,
                    4,
                    "Kiểm duyệt thủ công tin bị gắn cờ",
                ),
                NodeSpec(
                    "show_job",
                    "action",
                    1,
                    5,
                    "Hiển thị tin tuyển dụng công khai trên sàn",
                ),
                NodeSpec(
                    "upload_cv",
                    "action",
                    0,
                    5,
                    "Tải CV & Phân tích khoảng cách kỹ năng AI",
                ),
                NodeSpec(
                    "score_rubric",
                    "action",
                    1,
                    6,
                    "Chấm điểm Rubric & Sinh lộ trình học tập",
                ),
                NodeSpec(
                    "apply_job",
                    "action",
                    0,
                    7,
                    "Nộp đơn ứng tuyển đính kèm điểm AI",
                ),
                NodeSpec(
                    "screen_ai",
                    "action",
                    2,
                    7,
                    "Sàng lọc AI & Sinh bộ câu hỏi phỏng vấn",
                ),
                NodeSpec(
                    "update_res",
                    "action",
                    2,
                    8,
                    "Cập nhật kết quả tuyển dụng (Đang xem xét / Vào vòng trong / Từ chối)",
                ),
                NodeSpec("final", "final", 1, 8, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "reg_ntd"),
                EdgeSpec("reg_ntd", "verify_tax"),
                EdgeSpec("verify_tax", "dec1"),
                EdgeSpec(
                    "dec1",
                    "reg_ntd",
                    guard="Từ chối",
                    points=[
                        (lane_cx(3) - DEC_W // 2, row_cy(2)),
                        (lane_cx(2) + 60, row_cy(2)),
                        (lane_cx(2) + 60, row_cy(1) + ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(3) - 115, row_cy(2) - 22),
                ),
                EdgeSpec(
                    "dec1",
                    "post_job",
                    guard="Hợp lệ",
                    points=[
                        (lane_cx(3), row_cy(2) + DEC_H // 2),
                        (lane_cx(3), row_cy(3)),
                        (lane_cx(2) + ACTION_W // 2, row_cy(3)),
                    ],
                    label_pos=(lane_cx(3) + 10, row_cy(2) + 34),
                ),
                EdgeSpec("post_job", "auto_mod"),
                EdgeSpec("auto_mod", "dec2"),
                EdgeSpec(
                    "dec2",
                    "show_job",
                    guard="An toàn",
                    label_pos=(lane_cx(1) + 10, row_cy(4) + 34),
                ),
                EdgeSpec(
                    "dec2",
                    "manual_mod",
                    guard="Gắn cờ",
                    points=[
                        (lane_cx(1) + DEC_W // 2, row_cy(4)),
                        (lane_cx(3) - ACTION_W // 2, row_cy(4)),
                    ],
                    label_pos=(lane_cx(2) - 34, row_cy(4) - 22),
                ),
                EdgeSpec(
                    "manual_mod",
                    "show_job",
                    guard="Duyệt",
                    points=[
                        (lane_cx(3), row_cy(4) + ACTION_H // 2),
                        (lane_cx(3), row_cy(5)),
                        (lane_cx(1) + ACTION_W // 2, row_cy(5)),
                    ],
                    label_pos=(lane_cx(3) + 10, row_cy(4) + 46),
                ),
                EdgeSpec("show_job", "upload_cv"),
                EdgeSpec("upload_cv", "score_rubric"),
                EdgeSpec("score_rubric", "apply_job"),
                EdgeSpec("apply_job", "screen_ai"),
                EdgeSpec("screen_ai", "update_res"),
                EdgeSpec("update_res", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT01_XacThucVaHoSo
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT01_XacThucVaHoSo",
            diag_name="ACT01_XacThucVaHoSo",
            lanes=[
                "Người dùng",
                "Hệ thống Web & AuthService",
                "Dịch vụ Email & CSDL",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "input_reg",
                    "action",
                    0,
                    1,
                    "Nhập thông tin Đăng ký & Chọn vai trò",
                ),
                NodeSpec(
                    "validate",
                    "action",
                    1,
                    1,
                    "Kiểm tra Rate Limit, Zod Schema & Trùng lặp Email",
                ),
                NodeSpec("dec1", "decision", 1, 2, "DecisionNode1"),
                NodeSpec(
                    "hash_create",
                    "action",
                    1,
                    3,
                    "Băm mật khẩu (scrypt), Lưu User & Gộp lịch sử ẩn danh",
                ),
                NodeSpec("dec2", "decision", 1, 4, "DecisionNode2"),
                NodeSpec(
                    "send_email",
                    "action",
                    2,
                    4,
                    "Gửi Email xác thực token (SHA-256)",
                ),
                NodeSpec(
                    "verify_email",
                    "action",
                    0,
                    5,
                    "Xác nhận Email (/verify-email)",
                ),
                NodeSpec(
                    "issue_cookie",
                    "action",
                    1,
                    6,
                    "Ký cấp phát Session Cookie (HMAC-SHA256)",
                ),
                NodeSpec(
                    "update_profile",
                    "action",
                    0,
                    7,
                    "Cập nhật hồ sơ & thẻ kỹ năng (/profile)",
                ),
                NodeSpec(
                    "save_skills",
                    "action",
                    2,
                    7,
                    "Lưu trường skills (JSON) & Đồng bộ Studio",
                ),
                NodeSpec("final", "final", 2, 8, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "input_reg"),
                EdgeSpec("input_reg", "validate"),
                EdgeSpec("validate", "dec1"),
                EdgeSpec(
                    "dec1",
                    "input_reg",
                    guard="Không hợp lệ",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(2)),
                        (lane_cx(0) + 60, row_cy(2)),
                        (lane_cx(0) + 60, row_cy(1) + ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(0) + 75, row_cy(2) - 22),
                ),
                EdgeSpec(
                    "dec1",
                    "hash_create",
                    guard="Hợp lệ",
                    label_pos=(lane_cx(1) + 10, row_cy(2) + 34),
                ),
                EdgeSpec("hash_create", "dec2"),
                EdgeSpec(
                    "dec2",
                    "send_email",
                    guard="Vai trò NTD",
                    points=[
                        (lane_cx(1) + DEC_W // 2, row_cy(4)),
                        (lane_cx(2) - ACTION_W // 2, row_cy(4)),
                    ],
                    label_pos=(lane_cx(1) + 46, row_cy(4) - 22),
                ),
                EdgeSpec(
                    "send_email",
                    "verify_email",
                    points=[
                        (lane_cx(2), row_cy(4) + ACTION_H // 2),
                        (lane_cx(2), mid_y(4, 5)),
                        (lane_cx(0), mid_y(4, 5)),
                        (lane_cx(0), row_cy(5) - ACTION_H // 2),
                    ],
                ),
                EdgeSpec(
                    "verify_email",
                    "issue_cookie",
                    points=[
                        (lane_cx(0), row_cy(5) + ACTION_H // 2),
                        (lane_cx(0), mid_y(5, 6)),
                        (lane_cx(1) - 55, mid_y(5, 6)),
                        (lane_cx(1) - 55, row_cy(6) - ACTION_H // 2),
                    ],
                ),
                EdgeSpec(
                    "dec2",
                    "issue_cookie",
                    guard="Vai trò Ứng viên",
                    points=[
                        (lane_cx(1), row_cy(4) + DEC_H // 2),
                        (lane_cx(1), row_cy(6) - ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(1) + 10, row_cy(4) + 38),
                ),
                EdgeSpec("issue_cookie", "update_profile"),
                EdgeSpec("update_profile", "save_skills"),
                EdgeSpec("save_skills", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT02_TimKiemVaUngTuyen
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT02_TimKiemVaUngTuyen",
            diag_name="ACT02_TimKiemVaUngTuyen",
            lanes=[
                "Ứng viên",
                "Hệ thống Cổng việc làm",
                "Cơ sở dữ liệu PostgreSQL",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "search_jobs",
                    "action",
                    0,
                    1,
                    "Tìm kiếm & Lọc việc làm theo Kỹ năng, Thành phố",
                ),
                NodeSpec(
                    "query_jobs",
                    "action",
                    2,
                    1,
                    "Truy vấn tin tuyển dụng đang mở & đã duyệt (approved)",
                ),
                NodeSpec(
                    "view_apply",
                    "action",
                    0,
                    2,
                    "Xem chi tiết tin tuyển dụng & Nhấn Ứng tuyển",
                ),
                NodeSpec(
                    "load_cv",
                    "action",
                    1,
                    2,
                    "Nạp CV & Đính kèm bản phân tích AI gần nhất",
                ),
                NodeSpec(
                    "edit_send",
                    "action",
                    0,
                    3,
                    "Kiểm tra/Chỉnh sửa CV, Thư giới thiệu & Gửi đơn",
                ),
                NodeSpec(
                    "compare_cv",
                    "action",
                    1,
                    4,
                    "Đối chiếu văn bản CV nộp với CV đã chấm AI",
                ),
                NodeSpec("dec1", "decision", 1, 5, "DecisionNode1"),
                NodeSpec(
                    "keep_score",
                    "action",
                    1,
                    6,
                    "Giữ nguyên liên kết analysisId & matchScore",
                ),
                NodeSpec(
                    "strip_score",
                    "action",
                    1,
                    7,
                    "Gỡ bỏ analysisId, matchScore & xóa screeningJson cũ",
                ),
                NodeSpec(
                    "upsert_app",
                    "action",
                    2,
                    7,
                    "Upsert bản ghi JobApplication (status=pending)",
                ),
                NodeSpec("final", "final", 2, 8, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "search_jobs"),
                EdgeSpec("search_jobs", "query_jobs"),
                EdgeSpec("query_jobs", "view_apply"),
                EdgeSpec("view_apply", "load_cv"),
                EdgeSpec("load_cv", "edit_send"),
                EdgeSpec("edit_send", "compare_cv"),
                EdgeSpec("compare_cv", "dec1"),
                EdgeSpec(
                    "dec1",
                    "keep_score",
                    guard="CV khớp bản cũ",
                    label_pos=(lane_cx(1) + 10, row_cy(5) + 34),
                ),
                EdgeSpec(
                    "keep_score",
                    "upsert_app",
                    points=[
                        (lane_cx(1) + ACTION_W // 2, row_cy(6)),
                        (lane_cx(2), row_cy(6)),
                        (lane_cx(2), row_cy(7) - ACTION_H // 2),
                    ],
                ),
                EdgeSpec(
                    "dec1",
                    "strip_score",
                    guard="CV đã thay đổi",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(5)),
                        (left_rail(1), row_cy(5)),
                        (left_rail(1), row_cy(7)),
                        (lane_cx(1) - ACTION_W // 2, row_cy(7)),
                    ],
                    label_pos=(lane_right(0) - 125, row_cy(5) - 22),
                ),
                EdgeSpec("strip_score", "upsert_app"),
                EdgeSpec("upsert_app", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT03_PhanTichCareerGap
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT03_PhanTichCareerGap",
            diag_name="ACT03_PhanTichCareerGap",
            lanes=[
                "Ứng viên",
                "Bộ máy GapAnalyzer & ScoringEngine",
                "Nhà cung cấp LLM & PostgreSQL",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "input_gap",
                    "action",
                    0,
                    1,
                    "Nhập CV/Kỹ năng, Chọn việc làm mục tiêu & Ngân sách giờ",
                ),
                NodeSpec(
                    "hash_cache",
                    "action",
                    1,
                    1,
                    "Tính mã băm SHA-256 (inputHash) & Tìm Cache 7 ngày",
                ),
                NodeSpec("dec1", "decision", 1, 2, "DecisionNode1"),
                NodeSpec(
                    "quota_rubric",
                    "action",
                    1,
                    3,
                    "Kiểm tra Quota ngày (ApiRateLimit), Ẩn PII & Nạp SkillRubric",
                ),
                NodeSpec("dec2", "decision", 1, 4, "DecisionNode2"),
                NodeSpec(
                    "call_llm",
                    "action",
                    2,
                    4,
                    "Gọi LLM (hoặc Mock Fallback) đánh giá & Sinh lộ trình",
                ),
                NodeSpec(
                    "score_engine",
                    "action",
                    1,
                    5,
                    "Kiểm chứng bằng chứng CV & Tính điểm tất định 0-100%",
                ),
                NodeSpec(
                    "save_db",
                    "action",
                    2,
                    5,
                    "Lưu CareerGapAnalysis vào PostgreSQL",
                ),
                NodeSpec(
                    "view_result",
                    "action",
                    0,
                    6,
                    "Xem điểm phù hợp, Đánh dấu tiến độ & Xuất lộ trình .md",
                ),
                NodeSpec("final", "final", 0, 7, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "input_gap"),
                EdgeSpec("input_gap", "hash_cache"),
                EdgeSpec("hash_cache", "dec1"),
                EdgeSpec(
                    "dec1",
                    "view_result",
                    guard="Trúng Cache",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(2)),
                        (lane_cx(0), row_cy(2)),
                        (lane_cx(0), row_cy(6) - ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(0) + 14, row_cy(2) - 22),
                ),
                EdgeSpec(
                    "dec1",
                    "quota_rubric",
                    guard="Chưa có Cache",
                    label_pos=(lane_cx(1) + 10, row_cy(2) + 34),
                ),
                EdgeSpec("quota_rubric", "dec2"),
                EdgeSpec(
                    "dec2",
                    "final",
                    guard="Hết Quota (429)",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(4)),
                        (left_rail(1), row_cy(4)),
                        (left_rail(1), row_cy(7)),
                        (lane_cx(0) + FINAL_W // 2, row_cy(7)),
                    ],
                    label_pos=(lane_right(0) - 135, row_cy(4) - 22),
                ),
                EdgeSpec(
                    "dec2",
                    "call_llm",
                    guard="Còn Quota",
                    points=[
                        (lane_cx(1) + DEC_W // 2, row_cy(4)),
                        (lane_cx(2) - ACTION_W // 2, row_cy(4)),
                    ],
                    label_pos=(lane_cx(1) + 52, row_cy(4) - 22),
                ),
                EdgeSpec("call_llm", "score_engine"),
                EdgeSpec("score_engine", "save_db"),
                EdgeSpec(
                    "save_db",
                    "view_result",
                    points=[
                        (lane_cx(2), row_cy(5) + ACTION_H // 2),
                        (lane_cx(2), row_cy(6)),
                        (lane_cx(0) + ACTION_W // 2, row_cy(6)),
                    ],
                ),
                EdgeSpec("view_result", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT04_BocTachVaToiUuCV
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT04_BocTachVaToiUuCV",
            diag_name="ACT04_BocTachVaToiUuCV",
            lanes=[
                "Ứng viên",
                "Dịch vụ Trích xuất & Phân tích AI",
                "Dịch vụ LLM",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "upload",
                    "action",
                    0,
                    1,
                    "Tải lên tệp CV (.pdf / .docx / .txt, <= 5 MB)",
                ),
                NodeSpec(
                    "extract",
                    "action",
                    1,
                    1,
                    "Trích xuất văn bản thuần (unpdf / mammoth)",
                ),
                NodeSpec("dec1", "decision", 1, 2, "DecisionNode1"),
                NodeSpec(
                    "redact",
                    "action",
                    1,
                    3,
                    "Che PII, Bọc thẻ an toàn & Kiểm tra Rate Limit",
                ),
                NodeSpec(
                    "parse_struct",
                    "action",
                    2,
                    3,
                    "Bóc tách Kinh nghiệm, Dự án & Kỹ năng (LLM / Mock)",
                ),
                NodeSpec(
                    "req_rewrite",
                    "action",
                    0,
                    4,
                    "Yêu cầu Gợi ý tối ưu câu chữ CV theo vị trí mục tiêu",
                ),
                NodeSpec(
                    "gen_rewrite",
                    "action",
                    2,
                    5,
                    "Sinh 3-5 gợi ý Trước/Sau theo chuẩn STAR/XYZ",
                ),
                NodeSpec(
                    "apply_cv",
                    "action",
                    0,
                    6,
                    "Xem lý do cải thiện & Áp dụng cập nhật hồ sơ CV",
                ),
                NodeSpec("final", "final", 0, 7, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "upload"),
                EdgeSpec("upload", "extract"),
                EdgeSpec("extract", "dec1"),
                EdgeSpec(
                    "dec1",
                    "upload",
                    guard="Tệp lỗi / Rỗng",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(2)),
                        (lane_cx(0) + 60, row_cy(2)),
                        (lane_cx(0) + 60, row_cy(1) + ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(0) + 75, row_cy(2) - 22),
                ),
                EdgeSpec(
                    "dec1",
                    "redact",
                    guard="Hợp lệ",
                    label_pos=(lane_cx(1) + 10, row_cy(2) + 34),
                ),
                EdgeSpec("redact", "parse_struct"),
                EdgeSpec("parse_struct", "req_rewrite"),
                EdgeSpec("req_rewrite", "gen_rewrite"),
                EdgeSpec("gen_rewrite", "apply_cv"),
                EdgeSpec("apply_cv", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT05_OnboardingCongTy
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT05_OnboardingCongTy",
            diag_name="ACT05_OnboardingCongTy",
            lanes=[
                "Nhà tuyển dụng mới",
                "Hệ thống Thiết lập Doanh nghiệp",
                "Chủ công ty / Quản trị viên",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "open_onboard",
                    "action",
                    0,
                    1,
                    "Truy cập /recruiter/onboarding & Nhập thông tin + Mã số thuế",
                ),
                NodeSpec(
                    "check_tax",
                    "action",
                    1,
                    1,
                    "Kiểm tra Mã số thuế (taxCode) trong CSDL",
                ),
                NodeSpec("dec1", "decision", 1, 2, "DecisionNode1"),
                NodeSpec(
                    "upload_doc",
                    "action",
                    0,
                    3,
                    "Tải lên Giấy phép ĐKKD (PDF/Ảnh <= 5 MB)",
                ),
                NodeSpec(
                    "create_join",
                    "action",
                    1,
                    3,
                    "Tạo bản ghi CompanyJoinRequest (status=pending)",
                ),
                NodeSpec(
                    "create_company",
                    "action",
                    1,
                    4,
                    "Tạo Company (unverified) & Lưu CompanyVerificationRequest",
                ),
                NodeSpec(
                    "review_req",
                    "action",
                    2,
                    4,
                    "Chủ công ty duyệt gia nhập / Admin thẩm định ĐKKD",
                ),
                NodeSpec("dec2", "decision", 2, 5, "DecisionNode2"),
                NodeSpec(
                    "activate_ntd",
                    "action",
                    1,
                    5,
                    "Kích hoạt quyền tuyển dụng (active / verified)",
                ),
                NodeSpec(
                    "reject_note",
                    "action",
                    2,
                    6,
                    "Ghi nhận lý do từ chối & Gửi thông báo bổ sung",
                ),
                NodeSpec("final", "final", 1, 6, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "open_onboard"),
                EdgeSpec("open_onboard", "check_tax"),
                EdgeSpec("check_tax", "dec1"),
                EdgeSpec(
                    "dec1",
                    "upload_doc",
                    guard="MST chưa tồn tại",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(2)),
                        (lane_cx(0), row_cy(2)),
                        (lane_cx(0), row_cy(3) - ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(0) + 14, row_cy(2) - 22),
                ),
                EdgeSpec(
                    "upload_doc",
                    "create_company",
                    points=[
                        (lane_cx(0), row_cy(3) + ACTION_H // 2),
                        (lane_cx(0), row_cy(4)),
                        (lane_cx(1) - ACTION_W // 2, row_cy(4)),
                    ],
                ),
                EdgeSpec("create_company", "review_req"),
                EdgeSpec(
                    "dec1",
                    "create_join",
                    guard="MST đã tồn tại",
                    label_pos=(lane_cx(1) + 10, row_cy(2) + 34),
                ),
                EdgeSpec(
                    "create_join",
                    "review_req",
                    points=[
                        (lane_cx(1) + ACTION_W // 2, row_cy(3)),
                        (lane_cx(2), row_cy(3)),
                        (lane_cx(2), row_cy(4) - ACTION_H // 2),
                    ],
                ),
                EdgeSpec("review_req", "dec2"),
                EdgeSpec(
                    "dec2",
                    "activate_ntd",
                    guard="Chấp thuận",
                    points=[
                        (lane_cx(2) - DEC_W // 2, row_cy(5)),
                        (lane_cx(1) + ACTION_W // 2, row_cy(5)),
                    ],
                    label_pos=(lane_left(2) - 48, row_cy(5) - 22),
                ),
                EdgeSpec("activate_ntd", "final"),
                EdgeSpec(
                    "dec2",
                    "reject_note",
                    guard="Từ chối",
                    label_pos=(lane_cx(2) + 10, row_cy(5) + 34),
                ),
                EdgeSpec("reject_note", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT06_QuanLyTinTuyenDung
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT06_QuanLyTinTuyenDung",
            diag_name="ACT06_QuanLyTinTuyenDung",
            lanes=[
                "Nhà tuyển dụng",
                "Hệ thống & JobModerationService",
                "Cơ sở dữ liệu PostgreSQL",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "input_job",
                    "action",
                    0,
                    1,
                    "Nhập thông tin tin tuyển dụng (hoặc AI tự động điền từ JD)",
                ),
                NodeSpec(
                    "validate_job",
                    "action",
                    1,
                    1,
                    "Kiểm tra dải lương (Tối thiểu <= Tối đa), Kỹ năng & Quota",
                ),
                NodeSpec("dec1", "decision", 1, 2, "DecisionNode1"),
                NodeSpec(
                    "layer1",
                    "action",
                    1,
                    3,
                    "Lớp 1: Quét từ khóa cấm chống lách ký tự",
                ),
                NodeSpec(
                    "layer2",
                    "action",
                    1,
                    4,
                    "Lớp 2: Đánh giá ngữ nghĩa bằng AI (nếu Lớp 1 sạch, timeout 4s)",
                ),
                NodeSpec("dec2", "decision", 1, 5, "DecisionNode2"),
                NodeSpec(
                    "save_approved",
                    "action",
                    2,
                    5,
                    "Lưu tin trạng thái approved (active nếu Công ty đã xác minh)",
                ),
                NodeSpec(
                    "save_pending",
                    "action",
                    2,
                    6,
                    "Lưu tin trạng thái pending_moderation chờ Quản trị viên",
                ),
                NodeSpec("final", "final", 2, 7, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "input_job"),
                EdgeSpec("input_job", "validate_job"),
                EdgeSpec("validate_job", "dec1"),
                EdgeSpec(
                    "dec1",
                    "input_job",
                    guard="Sai dữ liệu",
                    points=[
                        (lane_cx(1) - DEC_W // 2, row_cy(2)),
                        (lane_cx(0) + 60, row_cy(2)),
                        (lane_cx(0) + 60, row_cy(1) + ACTION_H // 2),
                    ],
                    label_pos=(lane_cx(0) + 75, row_cy(2) - 22),
                ),
                EdgeSpec(
                    "dec1",
                    "layer1",
                    guard="Hợp lệ",
                    label_pos=(lane_cx(1) + 10, row_cy(2) + 34),
                ),
                EdgeSpec("layer1", "layer2"),
                EdgeSpec("layer2", "dec2"),
                EdgeSpec(
                    "dec2",
                    "save_approved",
                    guard="An toàn (không cờ)",
                    points=[
                        (lane_cx(1) + DEC_W // 2, row_cy(5)),
                        (lane_cx(2) - ACTION_W // 2, row_cy(5)),
                    ],
                    label_pos=(lane_cx(1) + 26, row_cy(5) - 24),
                ),
                EdgeSpec(
                    "save_approved",
                    "final",
                    points=[
                        (lane_cx(2) + ACTION_W // 2, row_cy(5)),
                        (right_rail(2), row_cy(5)),
                        (right_rail(2), row_cy(7)),
                        (lane_cx(2) + FINAL_W // 2, row_cy(7)),
                    ],
                ),
                EdgeSpec(
                    "dec2",
                    "save_pending",
                    guard="Có cờ nghi vấn",
                    points=[
                        (lane_cx(1), row_cy(5) + DEC_H // 2),
                        (lane_cx(1), row_cy(6)),
                        (lane_cx(2) - ACTION_W // 2, row_cy(6)),
                    ],
                    label_pos=(lane_cx(1) + 10, row_cy(5) + 34),
                ),
                EdgeSpec("save_pending", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT07_SangLocUngVienAI
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT07_SangLocUngVienAI",
            diag_name="ACT07_SangLocUngVienAI",
            lanes=[
                "Nhà tuyển dụng",
                "Dịch vụ RecruiterScreenerService",
                "Dịch vụ LLM & PostgreSQL",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "select_job",
                    "action",
                    0,
                    1,
                    "Chọn tin tuyển dụng & Xem danh sách đơn ứng tuyển",
                ),
                NodeSpec(
                    "click_screen",
                    "action",
                    0,
                    2,
                    "Nhấn Sàng lọc AI (hồ sơ chưa chấm hoặc tải CV lên)",
                ),
                NodeSpec(
                    "batch_rubric",
                    "action",
                    1,
                    2,
                    "Lọc lô tối đa 5 hồ sơ, Kiểm tra Quota & Nạp SkillRubric",
                ),
                NodeSpec(
                    "eval_cv",
                    "action",
                    2,
                    3,
                    "Đánh giá bằng chứng CV & Tính điểm phù hợp tất định",
                ),
                NodeSpec(
                    "save_rank",
                    "action",
                    2,
                    4,
                    "Lưu matchScore, screeningJson & Xếp hạng ứng viên",
                ),
                NodeSpec(
                    "req_iq",
                    "action",
                    0,
                    5,
                    "Chọn ứng viên & Yêu cầu sinh câu hỏi phỏng vấn",
                ),
                NodeSpec(
                    "gen_iq",
                    "action",
                    1,
                    5,
                    "Sinh 3-5 câu hỏi xoáy vào kỹ năng Yếu/Thiếu",
                ),
                NodeSpec(
                    "update_status",
                    "action",
                    0,
                    6,
                    "Cập nhật trạng thái (Đang xem xét / Vào vòng trong / Từ chối)",
                ),
                NodeSpec("final", "final", 0, 7, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "select_job"),
                EdgeSpec("select_job", "click_screen"),
                EdgeSpec("click_screen", "batch_rubric"),
                EdgeSpec("batch_rubric", "eval_cv"),
                EdgeSpec("eval_cv", "save_rank"),
                EdgeSpec("save_rank", "req_iq"),
                EdgeSpec("req_iq", "gen_iq"),
                EdgeSpec("gen_iq", "update_status"),
                EdgeSpec("update_status", "final"),
            ],
        )
    )

    # -----------------------------------------------------------------------
    # ACT08_QuanTriVaKiemDuyet
    # -----------------------------------------------------------------------
    specs.append(
        ActivitySpec(
            act_name="Act_ACT08_QuanTriVaKiemDuyet",
            diag_name="ACT08_QuanTriVaKiemDuyet",
            lanes=[
                "Quản trị viên",
                "Hệ thống Cổng Quản trị API",
                "PostgreSQL Transaction & Dịch vụ Email",
            ],
            nodes=[
                NodeSpec("init", "initial", 0, 0, "InitialNode1"),
                NodeSpec(
                    "open_admin",
                    "action",
                    0,
                    1,
                    "Mở bảng điều khiển Quản trị (/admin/verifications)",
                ),
                NodeSpec(
                    "view_detail",
                    "action",
                    0,
                    2,
                    "Xem chi tiết Hồ sơ công ty / Tin bị cờ / Báo cáo vi phạm",
                ),
                NodeSpec(
                    "choose_action",
                    "action",
                    0,
                    3,
                    "Chọn quyết định xử lý & Nhập lý do (nếu từ chối/phạt)",
                ),
                NodeSpec(
                    "check_role",
                    "action",
                    1,
                    3,
                    "Kiểm tra phân quyền Quản trị viên (moderator / super_admin)",
                ),
                NodeSpec("dec1", "decision", 1, 4, "DecisionNode1"),
                NodeSpec(
                    "update_normal",
                    "action",
                    2,
                    4,
                    "Cập nhật trạng thái Duyệt / Gỡ tin / Cảnh cáo",
                ),
                NodeSpec(
                    "suspend_ntd",
                    "action",
                    2,
                    5,
                    "Đình chỉ tài khoản & Tự động đóng toàn bộ tin tuyển dụng công ty",
                ),
                NodeSpec(
                    "audit_email",
                    "action",
                    2,
                    6,
                    "Ghi nhật ký AdminAuditLog & Gửi Email (nếu có)",
                ),
                NodeSpec("final", "final", 2, 7, "ActivityFinalNode1"),
            ],
            edges=[
                EdgeSpec("init", "open_admin"),
                EdgeSpec("open_admin", "view_detail"),
                EdgeSpec("view_detail", "choose_action"),
                EdgeSpec("choose_action", "check_role"),
                EdgeSpec("check_role", "dec1"),
                EdgeSpec(
                    "dec1",
                    "update_normal",
                    guard="Duyệt / Gỡ tin / Cảnh cáo",
                    points=[
                        (lane_cx(1) + DEC_W // 2, row_cy(4)),
                        (lane_cx(2) - ACTION_W // 2, row_cy(4)),
                    ],
                    label_pos=(lane_cx(1) + 8, row_cy(4) - 36),
                ),
                EdgeSpec(
                    "update_normal",
                    "audit_email",
                    points=[
                        (lane_cx(2) + ACTION_W // 2, row_cy(4)),
                        (right_rail(2), row_cy(4)),
                        (right_rail(2), row_cy(6)),
                        (lane_cx(2) + ACTION_W // 2, row_cy(6)),
                    ],
                ),
                EdgeSpec(
                    "dec1",
                    "suspend_ntd",
                    guard="Đình chỉ NTD",
                    points=[
                        (lane_cx(1), row_cy(4) + DEC_H // 2),
                        (lane_cx(1), row_cy(5)),
                        (lane_cx(2) - ACTION_W // 2, row_cy(5)),
                    ],
                    label_pos=(lane_cx(1) + 10, row_cy(4) + 34),
                ),
                EdgeSpec("suspend_ntd", "audit_email"),
                EdgeSpec("audit_email", "final"),
            ],
        )
    )

    return specs


def make_activity_model_and_diagram(
    ids: IdGen, pkg_id: str, spec: ActivitySpec
) -> Dict[str, Any]:
    act_id = ids.next("ACTM")
    diag_id = ids.next("ACTD")

    groups: List[Dict[str, Any]] = []
    sem_nodes: List[Dict[str, Any]] = []
    sem_edges: List[Dict[str, Any]] = []
    owned_views: List[Dict[str, Any]] = []

    max_row = max((n.row for n in spec.nodes), default=1)
    lane_h = HEADER_H + TOP_PAD + max_row * ROW_STEP + 31 + BOT_PAD

    # Swimlanes (model + view)
    for idx, lane_name in enumerate(spec.lanes):
        part_id = ids.next("PART")
        groups.append(
            {
                "_type": "UMLActivityPartition",
                "_id": part_id,
                "_parent": {"$ref": act_id},
                "name": lane_name,
            }
        )
        lx = lane_left(idx)
        sw_id = ids.next("SW")
        lbl_id = ids.next("SWL")
        owned_views.append(
            {
                "_type": "UMLSwimlaneView",
                "_id": sw_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": part_id},
                "subViews": [
                    {
                        "_type": "LabelView",
                        "_id": lbl_id,
                        "_parent": {"$ref": sw_id},
                        "lineColor": "#334155",
                        "fillColor": "#FFFFFF",
                        "fontColor": "#000000",
                        "font": "Arial;13;0",
                        "parentStyle": True,
                        "left": lx,
                        "top": START_Y + 4,
                        "width": LANE_W,
                        "height": 18,
                        "text": lane_name,
                        "verticalAlignment": 3,
                    }
                ],
                "lineColor": "#334155",
                "fillColor": "#FFFFFF",
                "fontColor": "#000000",
                "font": "Arial;13;0",
                "parentStyle": False,
                "left": lx,
                "top": START_Y,
                "width": LANE_W,
                "height": lane_h,
                "nameLabel": {"$ref": lbl_id},
            }
        )

    # Nodes (model + view)
    type_map = {
        "initial": "UMLInitialNode",
        "action": "UMLAction",
        "decision": "UMLDecisionNode",
        "final": "UMLActivityFinalNode",
    }
    node_models: Dict[str, str] = {}
    node_view_ids: Dict[str, str] = {}
    node_rects: Dict[str, Tuple[int, int, int, int]] = {}

    for n in spec.nodes:
        nid = ids.next("AN")
        sem_nodes.append(
            {
                "_type": type_map[n.kind],
                "_id": nid,
                "_parent": {"$ref": act_id},
                "name": n.name,
            }
        )
        node_models[n.key] = nid
        rect = node_rect(n)
        node_rects[n.key] = rect
        nx, ny, nw, nh = rect

        if n.kind in ("initial", "decision", "final"):
            vid = ids.next("CNV")
            owned_views.append(
                {
                    "_type": "UMLControlNodeView",
                    "_id": vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": nid},
                    "lineColor": "#B45309" if n.kind == "decision" else "#000000",
                    "fillColor": "#FEF3C7" if n.kind == "decision" else "#ffffff",
                    "fontColor": "#000000",
                    "font": "Arial;13;0",
                    "parentStyle": False,
                    "containerChangeable": True,
                    "left": nx,
                    "top": ny,
                    "width": nw,
                    "height": nh,
                }
            )
            node_view_ids[n.key] = vid
        else:
            vid = ids.next("AV")
            nc_id = ids.next("ANC")
            st_lbl_id = ids.next("ASL")
            nm_lbl_id = ids.next("ANL")
            ns_lbl_id = ids.next("ANSL")
            pr_lbl_id = ids.next("APL")
            owned_views.append(
                {
                    "_type": "UMLActionView",
                    "_id": vid,
                    "_parent": {"$ref": diag_id},
                    "model": {"$ref": nid},
                    "subViews": [
                        {
                            "_type": "UMLNameCompartmentView",
                            "_id": nc_id,
                            "_parent": {"$ref": vid},
                            "model": {"$ref": nid},
                            "subViews": [
                                {
                                    "_type": "LabelView",
                                    "_id": st_lbl_id,
                                    "_parent": {"$ref": nc_id},
                                    "visible": False,
                                    "lineColor": "#1D4ED8",
                                    "fillColor": "#EFF6FF",
                                    "fontColor": "#000000",
                                    "font": "Arial;13;0",
                                    "parentStyle": True,
                                    "height": 13,
                                },
                                {
                                    "_type": "LabelView",
                                    "_id": nm_lbl_id,
                                    "_parent": {"$ref": nc_id},
                                    "lineColor": "#1D4ED8",
                                    "fillColor": "#EFF6FF",
                                    "fontColor": "#000000",
                                    "font": "Arial;13;1",
                                    "parentStyle": True,
                                    "left": nx + 6,
                                    "top": ny + 8,
                                    "width": nw - 12,
                                    "height": nh - 16,
                                    "text": n.name,
                                    "wordWrap": True,
                                },
                                {
                                    "_type": "LabelView",
                                    "_id": ns_lbl_id,
                                    "_parent": {"$ref": nc_id},
                                    "visible": False,
                                    "lineColor": "#1D4ED8",
                                    "fillColor": "#EFF6FF",
                                    "fontColor": "#000000",
                                    "font": "Arial;13;0",
                                    "parentStyle": True,
                                    "width": 200,
                                    "height": 13,
                                    "text": f"(from {spec.act_name})",
                                },
                                {
                                    "_type": "LabelView",
                                    "_id": pr_lbl_id,
                                    "_parent": {"$ref": nc_id},
                                    "visible": False,
                                    "lineColor": "#1D4ED8",
                                    "fillColor": "#EFF6FF",
                                    "fontColor": "#000000",
                                    "font": "Arial;13;0",
                                    "parentStyle": True,
                                    "horizontalAlignment": 1,
                                    "wordWrap": True,
                                },
                            ],
                            "lineColor": "#1D4ED8",
                            "fillColor": "#EFF6FF",
                            "fontColor": "#000000",
                            "font": "Arial;13;0",
                            "parentStyle": True,
                            "left": nx,
                            "top": ny,
                            "width": nw,
                            "height": nh,
                            "stereotypeLabel": {"$ref": st_lbl_id},
                            "nameLabel": {"$ref": nm_lbl_id},
                            "namespaceLabel": {"$ref": ns_lbl_id},
                            "propertyLabel": {"$ref": pr_lbl_id},
                        }
                    ],
                    "lineColor": "#1D4ED8",
                    "fillColor": "#EFF6FF",
                    "fontColor": "#000000",
                    "font": "Arial;13;0",
                    "parentStyle": False,
                    "containerChangeable": True,
                    "left": nx,
                    "top": ny,
                    "width": nw,
                    "height": nh,
                    "nameCompartment": {"$ref": nc_id},
                    "wordWrap": True,
                }
            )
            node_view_ids[n.key] = vid

    # Edges (model + view)
    for e in spec.edges:
        eid = ids.next("CF")
        sem_edges.append(
            {
                "_type": "UMLControlFlow",
                "_id": eid,
                "_parent": {"$ref": act_id},
                "source": {"$ref": node_models[e.src]},
                "target": {"$ref": node_models[e.dst]},
                "guard": e.guard,
            }
        )
        pts = e.points if e.points is not None else auto_ortho_points(
            node_rects[e.src], node_rects[e.dst]
        )
        pts_str = ";".join(f"{x}:{y}" for x, y in pts)

        ev_id = ids.next("CFV")
        nm_id = ids.next("CFN")
        st_id = ids.next("CFS")
        pr_id = ids.next("CFP")

        guard_text = f" [{e.guard}]" if e.guard else ""
        lbl_w = max(40, int(len(guard_text) * 7.2 + 12)) if guard_text else 20
        if e.label_pos is not None:
            lx, ly = e.label_pos
        else:
            mid_pt = pts[len(pts) // 2]
            lx, ly = mid_pt[0], mid_pt[1]

        owned_views.append(
            {
                "_type": "UMLControlFlowView",
                "_id": ev_id,
                "_parent": {"$ref": diag_id},
                "model": {"$ref": eid},
                "subViews": [
                    {
                        "_type": "EdgeLabelView",
                        "_id": nm_id,
                        "_parent": {"$ref": ev_id},
                        "model": {"$ref": eid},
                        "visible": bool(guard_text),
                        "lineColor": "#000000",
                        "fillColor": "#ffffff",
                        "fontColor": "#000000",
                        "font": "Arial;13;0",
                        "parentStyle": False,
                        "left": lx,
                        "top": ly,
                        "width": lbl_w,
                        "height": 15,
                        "alpha": 1.5707963267948966,
                        "distance": 15,
                        "hostEdge": {"$ref": ev_id},
                        "edgePosition": 1,
                        "text": guard_text,
                    },
                    {
                        "_type": "EdgeLabelView",
                        "_id": st_id,
                        "_parent": {"$ref": ev_id},
                        "model": {"$ref": eid},
                        "visible": False,
                        "lineColor": "#000000",
                        "fillColor": "#ffffff",
                        "fontColor": "#000000",
                        "font": "Arial;13;0",
                        "parentStyle": False,
                        "left": lx,
                        "top": ly,
                        "height": 13,
                        "alpha": 1.5707963267948966,
                        "distance": 30,
                        "hostEdge": {"$ref": ev_id},
                        "edgePosition": 1,
                    },
                    {
                        "_type": "EdgeLabelView",
                        "_id": pr_id,
                        "_parent": {"$ref": ev_id},
                        "model": {"$ref": eid},
                        "visible": False,
                        "lineColor": "#000000",
                        "fillColor": "#ffffff",
                        "fontColor": "#000000",
                        "font": "Arial;13;0",
                        "parentStyle": False,
                        "left": lx,
                        "top": ly,
                        "height": 13,
                        "alpha": -1.5707963267948966,
                        "distance": 15,
                        "hostEdge": {"$ref": ev_id},
                        "edgePosition": 1,
                    },
                ],
                "lineColor": "#334155",
                "fillColor": "#ffffff",
                "fontColor": "#000000",
                "font": "Arial;13;0",
                "parentStyle": False,
                "head": {"$ref": node_view_ids[e.dst]},
                "tail": {"$ref": node_view_ids[e.src]},
                "lineStyle": 2,
                "points": pts_str,
                "showVisibility": True,
                "nameLabel": {"$ref": nm_id},
                "stereotypeLabel": {"$ref": st_id},
                "propertyLabel": {"$ref": pr_id},
            }
        )

    return {
        "_type": "UMLActivity",
        "_id": act_id,
        "_parent": {"$ref": pkg_id},
        "name": spec.act_name,
        "ownedElements": [
            {
                "_type": "UMLActivityDiagram",
                "_id": diag_id,
                "_parent": {"$ref": act_id},
                "name": spec.diag_name,
                "ownedViews": owned_views,
            }
        ],
        "nodes": sem_nodes,
        "edges": sem_edges,
        "groups": groups,
    }


def main() -> None:
    with open(MDJ_PATH, encoding="utf-8") as f:
        data = json.load(f)

    act_pkg = None
    for pkg in data.get("ownedElements", []):
        if "Hoạt động" in pkg.get("name", "") or "Activity" in pkg.get("name", ""):
            act_pkg = pkg
            break

    if act_pkg is None:
        raise RuntimeError("Could not find '4. Biểu đồ Hoạt động (Activity)' package in CareerGap_AI.mdj")

    ids = IdGen()
    pkg_id = act_pkg["_id"]
    specs = build_activity_specs()
    act_pkg["ownedElements"] = [
        make_activity_model_and_diagram(ids, pkg_id, spec) for spec in specs
    ]

    with open(MDJ_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"Successfully updated {len(specs)} Activity diagrams in {MDJ_PATH}.")


if __name__ == "__main__":
    main()
