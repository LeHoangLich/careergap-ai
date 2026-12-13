# Sơ đồ UML & ERD hệ thống CareerGap AI-V2.0

Tài liệu này tổng hợp bộ **23 sơ đồ (22 sơ đồ UML + 1 sơ đồ ERD)** (Use Case, Activity, Sequence, Class, ERD) được sinh tự động từ codebase **CareerGap AI-V2.0** bằng script Python [`scripts/generate_mdj.py`](../../scripts/generate_mdj.py) và lưu dưới định dạng StarUML [`CareerGap_AI_UML.mdj`](./CareerGap_AI_UML.mdj).

Xem thêm tài liệu đặc tả đầy đủ tại: [`docs/SRS_CareerGap_AI_V2.md`](../SRS_CareerGap_AI_V2.md).

## Cách mở & tái tạo file `.mdj`

1. **Mở bằng StarUML**: Mở phần mềm **StarUML** → `File` → `Open...` → chọn `docs/diagrams/CareerGap_AI_UML.mdj`.
2. **Tái tạo từ script Python**:
   ```bash
   python scripts/generate_mdj.py
   ```
   Script tự động kiểm tra tính toàn vẹn (`_id` duy nhất, `$ref` hợp lệ, 0 trùng đè tọa độ) trước khi ghi file.

---

## 1. Sơ đồ Use Case (`01_UseCase_Diagrams` — 10 sơ đồ)

Từ sơ đồ tổng quát phân rã chi tiết từng nhóm chức năng với quan hệ `«include»` và `«extend»`:

| Mã sơ đồ | Tên sơ đồ | Tác nhân (Actors) | Mô tả chức năng chính |
| :--- | :--- | :--- | :--- |
| `UC_00_TongQuat` | Sơ đồ Use Case tổng quát | Guest, Candidate, Recruiter, Admin, Hệ thống AI | Bao quát toàn bộ 9 phân hệ chức năng của CareerGap AI-V2.0 |
| `UC_01_KhamPhaViecLam` | Khám phá việc làm IT & nội dung | Guest, Candidate | Tìm kiếm/lọc job, xem chi tiết, Top Employers, Blog, EN/VI, Feedback, Report Job |
| `UC_02_XacThucTaiKhoan` | Xác thực & quản lý tài khoản | Guest, Candidate, Recruiter, Admin | Đăng ký, xác minh Email Token, đăng nhập, 1-Click Demo/Sandbox, quản lý phiên Cookie |
| `UC_03_HoSoUngVien` | Quản lý hồ sơ & kỹ năng cá nhân | Candidate | Xem/cập nhật hồ sơ, đồng bộ kỹ năng sang Career Gap Studio, xem lịch sử |
| `UC_04_PhanTichCareerGap` | Phân tích Career Gap & lộ trình AI | Guest, Candidate, Hệ thống AI | Tải CV (PDF/Text), chọn Job/Parse JD, chấm điểm Evidence-Gated, lộ trình, checklist, Diff, Export `.md` |
| `UC_05_UngTuyenViecLam` | Ứng tuyển & theo dõi đơn ứng tuyển | Candidate | Nhập CV/Cover Note, kiểm tra toàn vẹn điểm AI, nộp/cập nhật đơn, theo dõi trạng thái |
| `UC_06_OnboardingDoanhNghiep` | Onboarding & xác minh doanh nghiệp | Recruiter | Khai báo MST, yêu cầu gia nhập công ty có sẵn, duyệt join request, tải giấy phép KD |
| `UC_07_QuanLyTinTuyenDung` | Quản lý tin tuyển dụng | Recruiter, Hệ thống AI | Auto-fill JD bằng AI, đăng tin, kiểm duyệt từ khóa lừa đảo tự động, sửa/đóng mở tin |
| `UC_08_SangLocAI_PhongVan` | Sàng lọc ứng viên & phỏng vấn AI | Recruiter, Hệ thống AI | Xem hồ sơ, nạp CV mẫu/batch CV, AI chấm điểm xếp hạng, sinh câu hỏi phỏng vấn, cập nhật trạng thái |
| `UC_09_QuanTriHeThong` | Quản trị, kiểm duyệt & xử lý vi phạm | Admin | Thống kê, duyệt xác minh công ty, duyệt Job gắn cờ, xử lý Report, đình chỉ tài khoản, Audit Log |

---

## 2. Sơ đồ Activity (`02_Activity_Diagrams` — 5 sơ đồ Swimlane)

| Mã sơ đồ | Tên sơ đồ | Swimlanes | Luồng nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `ACT_00_TongQuatHeThong` | Activity Diagram tổng quát | Ứng viên/Khách, WebApp, Hệ thống AI, Nhà tuyển dụng, Quản trị viên | Luồng end-to-end từ tìm việc → phân tích AI → ứng tuyển → sàng lọc → quản trị |
| `ACT_01_PhanTichCareerGapAI` | Phân tích Career Gap AI | Ứng viên/Khách, WebApp & API, DB (Cache & Quota), AI Engine & Rubric | Kiểm tra `inputHash` Cache 7 ngày, giới hạn 15 lượt/ngày, tải SkillRubric, Evidence-Gated & Export `.md` |
| `ACT_02_UngTuyenVaSangLocAI` | Ứng tuyển & Sàng lọc AI | Ứng viên, Hệ thống (API & DB), Nhà tuyển dụng, AI Screener | Kiểm tra toàn vẹn CV chống gian lận điểm AI, upsert `JobApplication`, AI Screen batch & sinh câu hỏi |
| `ACT_03_OnboardingVaKiemDuyet` | Onboarding & Kiểm duyệt Job | Nhà tuyển dụng, Hệ thống (API & Moderation), Quản trị viên | Kiểm tra MST (JoinRequest vs công ty mới), duyệt giấy phép, tự động quét từ khóa `pending_moderation` |
| `ACT_04_XuLyBaoCaoViPham` | Xử lý báo cáo vi phạm | Ứng viên, Hệ thống (API & DB), Quản trị viên | Nộp `JobReport`, Admin xử lý (`dismiss`, `remove_job`, `warn_recruiter`, `suspend_recruiter`), `AdminAuditLog` |

---

## 3. Sơ đồ Sequence (`03_Sequence_Diagrams` — 5 sơ đồ)

| Mã sơ đồ | Tên sơ đồ | Lifelines | Luồng tương tác |
| :--- | :--- | :--- | :--- |
| `SEQ_00_TongQuatHeThong` | Sequence Diagram tổng quát | Ứng viên, WebApp UI, API Backend, Prisma DB, Hệ thống AI, Nhà tuyển dụng, Quản trị viên | Tương tác tổng thể qua các API chính của hệ thống |
| `SEQ_01_PhanTichCareerGapAI` | Phân tích Career Gap AI | Ứng viên, CareerGapStudio, API `/career-gap`, Prisma DB, AI Engine | Parse CV/JD → Cache/Quota → SkillRubric → LLM/Mock → Lưu & cập nhật checklist |
| `SEQ_02_UngTuyenVaToanVenDiemAI` | Ứng tuyển & Toàn vẹn điểm AI | Ứng viên, ApplyJobModal, API `/applications`, Prisma DB | Cơ chế tự động gỡ điểm AI cũ trên UI & Server khi nội dung CV bị chỉnh sửa |
| `SEQ_03_SangLocUngVienVaPhongVanAI` | Sàng lọc AI & Phỏng vấn | Nhà tuyển dụng, RecruiterDashboard, API `/recruiter`, Prisma DB, AI Screener | Chấm điểm batch tối đa 20 CV, sinh câu hỏi phỏng vấn theo lỗ hổng kỹ năng |
| `SEQ_04_OnboardingVaKiemDuyetAdmin` | Onboarding & Kiểm duyệt Admin | Nhà tuyển dụng, WebApp UI, API `/recruiter` & `/admin`, Prisma DB, Quản trị viên | Đăng ký công ty, nộp giấy phép, Admin xác minh & kiểm duyệt tin tuyển dụng |

---

## 4. Sơ đồ Class (`04_Class_Diagrams` — 2 sơ đồ)

| Mã sơ đồ | Tên sơ đồ | Phạm vi | Nội dung chính |
| :--- | :--- | :--- | :--- |
| `CLS_01_Domain_Entities` | Sơ đồ lớp Thực thể (Domain Entities) | `prisma/schema.prisma` | Toàn bộ 14 model (`User`, `Company`, `Job`, `SkillTag`, `Article`, `CareerGapAnalysis`, `JobApplication`, `SkillRubric`, `ApiRateLimit`, `Feedback`, `CompanyJoinRequest`, `CompanyVerificationRequest`, `JobReport`, `AdminAuditLog`) kèm thuộc tính, phương thức nghiệp vụ, bội số (`1`, `0..1`, `0..*`) và quan hệ hợp thành (`composite`) |
| `CLS_02_Services_AI_Engine` | Sơ đồ lớp Dịch vụ & AI Engine | `src/lib/*.ts` | 13 lớp dịch vụ (`AuthService`, `RateLimitService`, `JobModerationService`, `MailerService`, `LlmClient`, `GapAnalyzerService`, `ScoringEngine`, `SkillRubricService`, `CvParserService`, `JdParserService`, `CvRewriterService`, `RecruiterScreenerService`, `RoadmapAndDiffService`) kèm quan hệ phụ thuộc `«use»` |

---

## 5. Sơ đồ ERD (`05_ERD_Diagram` — 1 sơ đồ)

| Mã sơ đồ | Tên sơ đồ | Phạm vi | Nội dung chính |
| :--- | :--- | :--- | :--- |
| `ERD_01_CareerGap_AI_Database` | Sơ đồ thực thể kết hợp (Database ERD) | `prisma/schema.prisma` | Toàn bộ 14 bảng dữ liệu (`User`, `Company`, `Job`, `CareerGapAnalysis`, `JobApplication`, `CompanyJoinRequest`, `CompanyVerificationRequest`, `JobReport`, `AdminAuditLog`, `SkillRubric`, `SkillTag`, `Article`, `ApiRateLimit`, `Feedback`) kèm cột PK/FK/Unique/Nullable và các quan hệ khóa ngoại (`1`, `0..1`, `0..*`) |
