# Đặc tả Yêu cầu Phần mềm (SRS) — CareerGap AI-V2.0

**Phiên bản:** 2.0  
**Ngày lập:** 2026-12-11  
**Dự án:** CareerGap AI-V2.0 (`d:\Đồ án chuyên ngành\CareerGap AI-V2.0`)  
**Tài liệu liên quan:**
- [Bộ 23 sơ đồ UML & ERD (StarUML)](./diagrams/CareerGap_AI_UML.mdj) — xem mô tả tại [docs/diagrams/README.md](./diagrams/README.md)
- [Lược đồ CSDL Prisma](../prisma/schema.prisma)
- [Hướng dẫn kiểm thử & demo](../TESTING_AND_DEMO_GUIDE.md)
- [Hướng dẫn triển khai](./DEPLOY.md)

---

## 1. Tổng quan dự án (Project Overview)

### 1.1. Mục tiêu và Phạm vi hệ thống
**CareerGap AI-V2.0** là nền tảng tuyển dụng IT kết hợp phân tích lỗ hổng kỹ năng (Career Gap Analysis) và sàng lọc ứng viên bằng trí tuệ nhân tạo (AI). Hệ thống phục vụ hai chiều trong quy trình tuyển dụng IT:
- **Phía Ứng viên / Khách:** Tìm kiếm việc làm IT theo từ khóa/kỹ năng/thành phố, xem hồ sơ doanh nghiệp, đọc bài viết chuyên ngành song ngữ (EN/VI), tải lên CV (PDF/DOCX/Text) hoặc chọn kỹ năng hiện tại để AI phân tích mức độ phù hợp, định lượng lỗ hổng kỹ năng theo Rubric, sinh lộ trình học tập cá nhân hóa theo quỹ thời gian, tối ưu hóa mô tả CV và ứng tuyển trực tiếp.
- **Phía Nhà tuyển dụng (Recruiter):** Đăng ký và xác minh doanh nghiệp theo mã số thuế (MST) và giấy phép kinh doanh, quản lý tin tuyển dụng (có tự động điền JD bằng AI và kiểm duyệt nội dung lừa đảo), tiếp nhận đơn ứng tuyển, sàng lọc hàng loạt CV bằng AI (Batch Screening) và sinh bộ câu hỏi phỏng vấn theo lỗ hổng kỹ năng của từng ứng viên.
- **Phía Quản trị viên (Admin):** Thống kê vận hành toàn hệ thống, thẩm định hồ sơ xác minh doanh nghiệp, kiểm duyệt tin tuyển dụng bị gắn cờ, xử lý báo cáo vi phạm từ người dùng, quản lý/cảnh cáo/đình chỉ tài khoản và ghi nhận nhật ký kiểm toán (`AdminAuditLog`).

### 1.2. Các tác nhân (Actors)
Hệ thống định nghĩa 5 tác nhân đồng nhất với bộ sơ đồ Use Case (`UC_00_TongQuat` → `UC_09_QuanTriHeThong`):

| Mã Actor | Tên Actor | Mô tả vai trò & quyền hạn |
| :--- | :--- | :--- |
| `ACT-01` | **Guest (Khách vãng lai)** | Người dùng chưa đăng nhập. Được xem tin tuyển dụng công khai, Top Employers, Blog, đổi ngôn ngữ EN/VI, gửi Feedback, chạy thử phân tích Career Gap (lưu theo `sessionId` ẩn danh, giới hạn quota theo IP). |
| `ACT-02` | **Candidate (Ứng viên)** | Người dùng có `role = "candidate"`. Có toàn bộ quyền của Guest, cộng thêm quản lý hồ sơ/kỹ năng cá nhân, lưu lịch sử phân tích, cập nhật checklist lộ trình, so sánh Diff, ứng tuyển việc làm, theo dõi đơn ứng tuyển và báo cáo tin vi phạm. |
| `ACT-03` | **Recruiter (Nhà tuyển dụng)** | Người dùng có `role = "recruiter"`. Thực hiện onboarding doanh nghiệp (tạo công ty mới hoặc gửi `CompanyJoinRequest` theo MST), nộp giấy phép kinh doanh, đăng/sửa/đóng-mở tin tuyển dụng, sàng lọc ứng viên bằng AI và sinh câu hỏi phỏng vấn. |
| `ACT-04` | **Admin (Quản trị viên)** | Người dùng có `role = "admin"` (phân tầng `adminTier`: `"super_admin"` hoặc `"moderator"`). Duyệt xác minh doanh nghiệp, duyệt/gỡ tin tuyển dụng gắn cờ, xử lý báo cáo vi phạm, cảnh cáo/đình chỉ/khôi phục/xóa mềm tài khoản và tra cứu Audit Log. |
| `ACT-05` | **Hệ thống AI (AI Engine)** | Tác nhân hệ thống bên ngoài/tích hợp thông qua Vercel AI SDK (`@ai-sdk/google` Gemini, `@ai-sdk/openai` OpenAI, DeepSeek) kèm cơ chế **Smart Mock Fallback** tự động khi thiếu API key hoặc ở chế độ kiểm thử. |

### 1.3. Kiến trúc tổng thể & Công nghệ sử dụng

| Thành phần | Công nghệ / Phiên bản (theo `package.json`) | Vai trò |
| :--- | :--- | :--- |
| **Framework & Runtime** | Next.js `^15.5.29` (App Router), React `^19.3.1`, TypeScript `^5.9.3` | Full-stack SSR/RSC + API Route Handlers |
| **UI & Styling** | Tailwind CSS `^4.3.5`, `lucide-react`, `clsx`, `tailwind-merge` | Giao diện responsive, hỗ trợ song ngữ EN/VI & accessibility |
| **Cơ sở dữ liệu & ORM** | PostgreSQL (Neon), Prisma ORM `^6.19.3` (`@prisma/client`) | Lưu trữ 14 thực thể quan hệ, migration & indexing |
| **AI & Xử lý tài liệu** | Vercel AI SDK (`ai ^4.3.19`, `@ai-sdk/google`, `@ai-sdk/openai`), `unpdf`, `mammoth`, `zod` | Structured output, trích xuất PDF/DOCX, validate schema |
| **Bảo mật & Xác thực** | Node `crypto` (`scrypt`, `HMAC-SHA256`, `timingSafeEqual`, `SHA-256`) | Băm mật khẩu, phiên cookie có chữ ký, hash IP & `inputHash` |
| **Kiểm thử** | Vitest `^3.2.7`, `tsc --noEmit` | Unit test, integration test, e2e & AI evaluation |

---

## 2. Yêu cầu chức năng (Functional Requirements)

Các yêu cầu chức năng được phân rã thành 9 nhóm (`FR-01` đến `FR-09`), ánh xạ trực tiếp với 9 sơ đồ Use Case phân rã (`UC_01` đến `UC_09`).

### FR-01: Khám phá việc làm IT & nội dung (`UC_01_KhamPhaViecLam`)
- **FR-01.1:** Tìm kiếm và lọc tin tuyển dụng công khai (`isActive = true` và `moderationStatus = "approved"`) theo từ khóa, kỹ năng (`skillSlugs`), thành phố (`Ho Chi Minh`, `Ha Noi`, `Da Nang`, `Remote`), hình thức làm việc (`At Office`, `Hybrid`, `Remote`), cấp bậc (`Junior`, `Mid-Senior`, `Senior`, `Lead`).
- **FR-01.2:** Hỗ trợ chuẩn hóa truy vấn SEO (`seo-query.ts`: giữ nguyên `.net`, `c++`, chuyển `C#` → `csharp`, ký tự đặc biệt → `-`) và gợi ý thẻ kỹ năng phổ biến (`/api/v1/tags/populars`).
- **FR-01.3:** Hiển thị danh sách công ty hàng đầu (`/companies`), trang chi tiết việc làm (`/it-jobs/[slug]`) kèm nút chuyển nhanh sang phân tích Career Gap (`/career-gap?job=<slug>`).
- **FR-01.4:** Cung cấp trang Blog kỹ thuật song ngữ EN/VI (`/blog`, `/blog/[slug]`), chuyển đổi ngôn ngữ (`EN | VI` qua cookie), gửi phản hồi hệ thống (`POST /api/feedback`) và báo cáo tin tuyển dụng vi phạm (`POST /api/jobs/[slug]/report`).

### FR-02: Xác thực & quản lý tài khoản (`UC_02_XacThucTaiKhoan`)
- **FR-02.1:** Đăng ký tài khoản mới (`POST /api/auth/register`) với vai trò `candidate` hoặc `recruiter`, kiểm tra tính duy nhất của email và băm mật khẩu bằng `scrypt` (16-byte random salt).
- **FR-02.2:** Xác minh email thông qua token ngẫu nhiên lưu dạng hash (`emailVerifyTokenHash`, có thời hạn `emailVerifyExpiresAt`) qua `/api/auth/verify-email` và gửi lại email xác minh (`/api/auth/resend-verification`).
- **FR-02.3:** Đăng nhập (`POST /api/auth/login`) và đăng nhập nhanh 1-Click Demo/Sandbox (`POST /api/auth/demo`), phát hành HTTP-only cookie phiên ký bằng HMAC-SHA256 thời hạn 30 ngày (`SESSION_MAX_AGE_SECONDS`).
- **FR-02.4:** Áp dụng kiểm soát trạng thái tài khoản (`accountStatus`: `"registered"`, `"email_verified"`, `"active"`, `"suspended"`) và xóa mềm (`deletedAt`), từ chối đăng nhập/truy cập nếu tài khoản bị đình chỉ hoặc đã xóa.

### FR-03: Quản lý hồ sơ & kỹ năng cá nhân (`UC_03_HoSoUngVien`)
- **FR-03.1:** Xem và cập nhật thông tin hồ sơ cá nhân (`GET/PATCH /api/profile`), bao gồm họ tên, số điện thoại và danh sách kỹ năng cá nhân (`User.skills` dạng JSON array).
- **FR-03.2:** Đồng bộ danh sách kỹ năng từ hồ sơ sang **Career Gap Studio** để tái sử dụng khi phân tích.
- **FR-03.3:** Xem danh sách lịch sử các lần phân tích Career Gap đã lưu của người dùng (`/api/career-gap/history`).

### FR-04: Phân tích Career Gap & lộ trình AI (`UC_04_PhanTichCareerGap`)
- **FR-04.1:** Tiếp nhận và trích xuất nội dung CV từ file PDF (`unpdf` + client fallback), DOCX (`mammoth`) hoặc văn bản thuần qua `/api/cv/parse-file` và `/api/cv/parse-pdf`.
- **FR-04.2:** Phân tích cấu trúc CV (`POST /api/career-gap/parse-cv`) và mô tả công việc JD (`POST /api/career-gap/parse-jd`) thành dữ liệu có cấu trúc (kỹ năng, số năm kinh nghiệm, dự án, kỹ năng bắt buộc/khuyến khích).
- **FR-04.3:** Nạp tiêu chuẩn chấm điểm `SkillRubric` theo cặp `(roleFamily, level)` để đưa vào prompt AI và chuẩn hóa đánh giá.
- **FR-04.4:** Chấm điểm **Evidence-Gated Deterministic** (`ScoringEngine.computeDeterministicScore`):
  - Mỗi kỹ năng được đánh giá ở thang `requiredLevel` (1–5) và `candidateLevel` (0–5), phân loại `must_have` hoặc `nice_to_have`.
  - Nếu `candidateLevel == 0`, bắt buộc xóa `evidenceQuote` (`null`).
  - Tính `estimatedGapHours` (0 khi đạt, 4–60h khi yếu, 8–60h khi thiếu) và tổng hợp `matchScore` (0–100%), phân nhóm `matchedSkills`, `weakSkills`, `missingSkills`.
- **FR-04.5:** Sinh lộ trình học tập theo ngữ cảnh (`RoadmapContext`: `hoursPerWeek`, `targetWeeks`, `companyType`), cho phép đánh dấu hoàn thành từng hành động (`completedActions` dạng `"<milestoneIdx>-<actionIdx>"` qua `PATCH /api/career-gap/history/[id]`).
- **FR-04.6:** Viết lại các gạch đầu dòng CV theo hướng dẫn của kết quả phân tích (`POST /api/career-gap/rewrite-cv`).
- **FR-04.7:** Cache kết quả phân tích trong **7 ngày** dựa trên `inputHash` (SHA-256 của CV, role, level, JD, kỹ năng, ngữ cảnh lộ trình, locale, provider) và áp dụng giới hạn tần suất (`ApiRateLimit`) cho cả Guest và User.
- **FR-04.8:** So sánh thay đổi giữa 2 lần phân tích (`gap-diff.ts`) và xuất báo cáo lộ trình ra định dạng Markdown (`.md`, `roadmap-export.ts`).

### FR-05: Ứng tuyển & theo dõi đơn ứng tuyển (`UC_05_UngTuyenViecLam`)
- **FR-05.1:** Ứng viên nộp đơn ứng tuyển (`POST /api/applications`) vào tin tuyển dụng đang hoạt động (`isActive = true`, `moderationStatus = "approved"`), hỗ trợ đính kèm `cvText` (30–20.000 ký tự), `coverNote` (tối đa 2.000 ký tự) và `analysisId` (tùy chọn).
- **FR-05.2:** Hỗ trợ cơ chế `upsert` theo cặp duy nhất `[jobId, candidateId]` để ứng viên có thể cập nhật lại CV/Cover Note cho đơn đã nộp.
- **FR-05.3:** **Bảo toàn tính toàn vẹn điểm AI (AI Score Integrity):** Hệ thống kiểm tra nội dung `cvText` hiện tại so với `cvText` trong `CareerGapAnalysis` (và so với đơn cũ nếu cập nhật). Nếu nội dung CV bị thay đổi, hệ thống tự động gỡ liên kết `analysisId` và đặt `matchScore = null` (cả trên UI `ApplyJobModal` và trên API server) nhằm chống gian lận điểm AI.
- **FR-05.4:** Ứng viên xem danh sách đơn đã nộp và theo dõi trạng thái xử lý (`GET /api/applications/mine`, trang `/my-applications`).

### FR-06: Onboarding & xác minh doanh nghiệp (`UC_06_OnboardingDoanhNghiep`)
- **FR-06.1:** Nhà tuyển dụng khai báo thông tin doanh nghiệp và Mã số thuế (`taxCode`, duy nhất) tại `/recruiter/onboarding` (`POST /api/recruiter/onboarding/company`).
- **FR-06.2:** Nếu `taxCode` đã tồn tại trong hệ thống, tự động tạo yêu cầu gia nhập doanh nghiệp (`CompanyJoinRequest` trạng thái `pending`) để chủ sở hữu/thành viên hợp lệ của công ty xét duyệt (`/api/recruiter/join-requests/[id]`).
- **FR-06.3:** Nếu là doanh nghiệp mới, tạo `Company` với `verificationStatus = "unverified"`, gắn `ownerId` và cho phép tải lên tài liệu giấy phép kinh doanh (`POST /api/recruiter/onboarding/document`) lưu nhị phân (`Bytes`) vào `CompanyVerificationRequest` với trạng thái `"pending_review"`.

### FR-07: Quản lý tin tuyển dụng (`UC_07_QuanLyTinTuyenDung`)
- **FR-07.1:** Nhà tuyển dụng thuộc doanh nghiệp có thể tạo mới, chỉnh sửa, đóng/mở (`isActive`) tin tuyển dụng (`/api/recruiter/jobs`, `/api/recruiter/jobs/[id]`).
- **FR-07.2:** Tự động chuẩn hóa `citySlug`, `skillSlugs` và hỗ trợ AI gợi ý/điền JD.
- **FR-07.3:** **Kiểm duyệt tin tuyển dụng 2 lớp (`JobModerationService`):**
  - Lớp 1: Bộ lọc từ khóa lừa đảo có khả năng phát hiện lách ký tự (như `"đ.ặt c.ọc"`, `"thu-phí"`, `"việc nhẹ lương cao"`, `"deposit required"`, `"upfront fee"`...).
  - Lớp 2: Kiểm tra ngữ nghĩa bằng AI (timeout 4 giây, fail-open nếu không có API key hoặc đang chạy test).
  - Nếu phát hiện rủi ro, tin bị gắn cờ `moderationStatus = "pending_moderation"` và lưu `flaggedKeywords` để Admin duyệt.

### FR-08: Sàng lọc ứng viên & phỏng vấn AI (`UC_08_SangLocAI_PhongVan`)
- **FR-08.1:** Xem danh sách đơn ứng tuyển của từng tin tuyển dụng thuộc công ty mình (`GET /api/recruiter/jobs/[id]/applications`).
- **FR-08.2:** Chạy sàng lọc AI hàng loạt (`POST /api/recruiter/jobs/[id]/screen`) trên tối đa **`MAX_SCREENING_BATCH_SIZE = 20` CV/lượt** (từ đơn ứng viên đã nộp hoặc tải lên trực tiếp `uploads`), chấm điểm xếp hạng và lưu `screeningJson` cùng khuyến nghị (`strong_fit`, `potential_fit`, `low_fit`, v.v.).
- **FR-08.3:** Sinh bộ câu hỏi phỏng vấn cá nhân hóa (`POST /api/recruiter/applications/[id]/interview-questions`) dựa trên lỗ hổng kỹ năng của ứng viên và lưu `interviewQuestionsJson`.
- **FR-08.4:** Cập nhật trạng thái đơn ứng tuyển (`PATCH /api/recruiter/applications/[id]`).

### FR-09: Quản trị hệ thống, kiểm duyệt & xử lý vi phạm (`UC_09_QuanTriHeThong`)
- **FR-09.1:** Xem thống kê tổng quan hệ thống (`GET /api/admin/stats`) tại `/admin/verifications`.
- **FR-09.2:** Xem danh sách và chi tiết tài liệu xác minh doanh nghiệp (`GET /api/admin/verifications`, `GET /api/admin/verifications/[id]/document`), duyệt hoặc từ chối (`PATCH /api/admin/verifications/[id]`, `PATCH /api/admin/companies/[id]`).
- **FR-09.3:** Kiểm duyệt danh sách tin tuyển dụng bị gắn cờ (`GET /api/admin/jobs`, `PATCH /api/admin/jobs/[id]`: duyệt `approved`, từ chối `rejected`, gỡ `removed`).
- **FR-09.4:** Xử lý báo cáo vi phạm từ người dùng (`GET /api/admin/reports`, `PATCH /api/admin/reports/[id]`) với các hành động: `dismiss` (bác bỏ), `remove_job` (gỡ tin), `warn_recruiter` (tăng `warningCount`), `suspend_recruiter` (đình chỉ tài khoản).
- **FR-09.5:** Quản lý người dùng (`GET /api/admin/users`, `PATCH /api/admin/users/[id]`, `POST /api/admin/recruiters/[id]/suspend`) và ghi nhận toàn bộ hành động quản trị vào bảng `AdminAuditLog`.

---

## 3. Đặc tả Use Case chi tiết (Use Case Specifications)

### UC-01: Đăng ký & Xác minh tài khoản
- **Mã Use Case:** `UC-01` (thuộc `UC_02_XacThucTaiKhoan`)
- **Tác nhân chính:** Guest
- **Tiền điều kiện:** Người dùng chưa đăng nhập và cung cấp email hợp lệ chưa tồn tại trong bảng `User`.
- **Hậu điều kiện:** Tài khoản `User` được tạo với `passwordHash` (`scrypt`), sau khi xác minh email `accountStatus` chuyển sang `"email_verified"` / `"active"`.
- **Luồng sự kiện chính:**
  1. Người dùng nhập họ tên, email, mật khẩu và chọn vai trò (`candidate` hoặc `recruiter`).
  2. Hệ thống kiểm tra rate limit, validate dữ liệu đầu vào bằng `zod`.
  3. Hệ thống băm mật khẩu bằng `hashPasswordAsync`, sinh token xác minh email và lưu hash token (`emailVerifyTokenHash`) cùng hạn dùng (`emailVerifyExpiresAt`).
  4. Hệ thống gửi liên kết xác minh qua `MailerService` (hoặc trả về thông tin hướng dẫn trong môi trường local).
  5. Người dùng truy cập `/verify-email?token=...`, API đối chiếu hash token và thời hạn, kích hoạt tài khoản.
- **Luồng phụ / Ngoại lệ:**
  - *Email đã tồn tại:* Trả về HTTP 409 Conflict.
  - *Token hết hạn hoặc sai:* Báo lỗi, cho phép yêu cầu gửi lại email xác minh (`/api/auth/resend-verification`).

### UC-02: Phân tích Career Gap & Sinh lộ trình học AI
- **Mã Use Case:** `UC-02` (thuộc `UC_04_PhanTichCareerGap`)
- **Tác nhân chính:** Guest, Candidate | **Tác nhân phụ:** Hệ thống AI
- **Tiền điều kiện:** Có nội dung CV (tải file PDF/DOCX/TXT hoặc dán text) hoặc danh sách `currentSkills`, và có công việc mục tiêu (`jobId`/`jobSlug`, `jdText`, hoặc `targetRole`).
- **Hậu điều kiện:** Bản ghi `CareerGapAnalysis` được lưu vào DB kèm `matchScore`, `skillAssessments`, `roadmap`, `inputHash` và `provider`.
- **Luồng sự kiện chính:**
  1. Người dùng tải CV lên `/api/cv/parse-file` (nếu là file) và chọn công việc mục tiêu hoặc dán JD.
  2. Hệ thống tính `inputHash` (SHA-256) và kiểm tra cache trong vòng 7 ngày (`CACHE_WINDOW_MS`). Nếu trúng cache, trả ngay kết quả đã lưu mà không trừ quota AI.
  3. Nếu không có cache, hệ thống kiểm tra và tiêu thụ quota `ApiRateLimit` theo user/IP.
  4. Hệ thống nạp `SkillRubric` phù hợp theo `(roleFamily, level)`.
  5. `GapAnalyzerService` gọi `LlmClient` (hoặc `analyzeGapMock` nếu thiếu API key), bọc nội dung CV/JD bằng `wrapUntrustedContent` chống Prompt Injection.
  6. `ScoringEngine.computeDeterministicScore` chuẩn hóa đánh giá từng kỹ năng (0–5), xóa `evidenceQuote` nếu `candidateLevel = 0`, tính `matchScore` (0–100%) và tổng giờ cần bù (`estimatedGapHours`).
  7. Lưu kết quả vào `CareerGapAnalysis` và hiển thị biểu đồ điểm, ma trận kỹ năng, lộ trình học tập theo `RoadmapContext`.
- **Luồng phụ / Ngoại lệ:**
  - *Vượt giới hạn lượt phân tích trong ngày:* Trả về HTTP 429 Too Many Requests kèm `retryAfterSeconds`.
  - *LLM lỗi hoặc timeout:* Tự động fallback sang thuật toán deterministic mock để đảm bảo không gián đoạn trải nghiệm.

### UC-03: Ứng tuyển việc làm & Bảo toàn tính toàn vẹn điểm AI
- **Mã Use Case:** `UC-03` (thuộc `UC_05_UngTuyenViecLam`)
- **Tác nhân chính:** Candidate
- **Tiền điều kiện:** Người dùng đã đăng nhập với `role = "candidate"`; tin tuyển dụng đang ở trạng thái `isActive = true` và `moderationStatus = "approved"`.
- **Hậu điều kiện:** Bản ghi `JobApplication` được tạo mới hoặc cập nhật (`upsert` theo `[jobId, candidateId]`).
- **Luồng sự kiện chính:**
  1. Ứng viên mở modal ứng tuyển (`ApplyJobModal`), hệ thống điền sẵn `cvText` và `analysisId` (nếu vừa phân tích cho công việc này).
  2. Ứng viên chỉnh sửa `coverNote` hoặc `cvText` và nhấn Nộp đơn.
  3. Trên client và server (`POST /api/applications`), hệ thống chuẩn hóa khoảng trắng `cvText` để so sánh với `CareerGapAnalysis.cvText` (nếu có `analysisId`).
  4. Nếu `cvText` khớp với bản phân tích thuộc chính ứng viên và đúng công việc, hệ thống gắn `analysisId` và `matchScore`.
  5. Hệ thống thực hiện `upsert` bản ghi `JobApplication`.
- **Luồng phụ / Ngoại lệ:**
  - *Ứng viên sửa nội dung CV sau khi phân tích:* Hệ thống tự động đặt `effectiveAnalysisId = null` và `matchScore = null` (và xóa điểm AI cũ nếu cập nhật đơn đã nộp) để tránh gắn điểm cũ cho CV mới.
  - *Job không tồn tại hoặc đã đóng/chưa duyệt:* Trả về HTTP 404 hoặc 400.

### UC-04: Onboarding doanh nghiệp & Xác minh giấy phép kinh doanh
- **Mã Use Case:** `UC-04` (thuộc `UC_06_OnboardingDoanhNghiep`)
- **Tác nhân chính:** Recruiter
- **Tiền điều kiện:** Tài khoản có `role = "recruiter"` và chưa gắn với doanh nghiệp nào (`companyId == null`).
- **Hậu điều kiện:** Tạo `CompanyJoinRequest` (nếu trùng MST) hoặc tạo `Company` mới kèm `CompanyVerificationRequest`.
- **Luồng sự kiện chính:**
  1. Nhà tuyển dụng truy cập `/recruiter/onboarding`, nhập thông tin công ty và Mã số thuế (`taxCode`).
  2. Hệ thống kiểm tra `taxCode` trong bảng `Company`:
     - *Trường hợp A (MST đã tồn tại):* Tạo `CompanyJoinRequest` (`status = "pending"`), chờ thành viên công ty phê duyệt.
     - *Trường hợp B (MST chưa tồn tại):* Tạo `Company` (`verificationStatus = "unverified"`, `ownerId = user.id`) và gắn `user.companyId`.
  3. Với trường hợp B, nhà tuyển dụng tải lên file giấy phép kinh doanh (`POST /api/recruiter/onboarding/document`).
  4. Hệ thống lưu dữ liệu file (`documentName`, `documentMime`, `documentData`) vào `CompanyVerificationRequest` và cập nhật `Company.verificationStatus = "pending_review"`.
- **Luồng phụ / Ngoại lệ:**
  - *Yêu cầu gia nhập bị từ chối:* Trạng thái `CompanyJoinRequest` chuyển `"rejected"`, người dùng không được gán `companyId`.

### UC-05: Đăng tin tuyển dụng & Kiểm duyệt 2 lớp tự động
- **Mã Use Case:** `UC-05` (thuộc `UC_07_QuanLyTinTuyenDung`)
- **Tác nhân chính:** Recruiter | **Tác nhân phụ:** Hệ thống AI
- **Tiền điều kiện:** Nhà tuyển dụng đã liên kết với doanh nghiệp hợp lệ.
- **Hậu điều kiện:** Bản ghi `Job` được tạo trong CSDL với `moderationStatus` là `"approved"` hoặc `"pending_moderation"`.
- **Luồng sự kiện chính:**
  1. Nhà tuyển dụng nhập thông tin tin tuyển dụng (hoặc dùng AI Auto-fill JD).
  2. Hệ thống gọi `JobModerationService.assessJobModerationRisk` kiểm tra tiêu đề, tóm tắt và mô tả công việc:
     - *Lớp 1:* Quét 14 cụm từ khóa lừa đảo (có chuẩn hóa chống lách bằng dấu chấm/gạch ngang).
     - *Lớp 2:* Nếu lớp 1 sạch, gọi AI đánh giá ngữ nghĩa rủi ro lừa đảo (timeout 4 giây).
  3. Nếu không có rủi ro, lưu `Job` với `moderationStatus = "approved"` để hiển thị công khai.
  4. Nếu phát hiện từ khóa/rủi ro, lưu `Job` với `moderationStatus = "pending_moderation"` và `flaggedKeywords` để Admin xem xét.
- **Luồng phụ / Ngoại lệ:**
  - *AI semantic check timeout hoặc lỗi mạng:* Cơ chế fail-open cho phép tiếp tục dựa trên kết quả lớp 1 để không chặn nhầm tin hợp lệ.

### UC-06: Sàng lọc ứng viên hàng loạt (Batch AI Screening) & Sinh câu hỏi phỏng vấn
- **Mã Use Case:** `UC-06` (thuộc `UC_08_SangLocAI_PhongVan`)
- **Tác nhân chính:** Recruiter | **Tác nhân phụ:** Hệ thống AI
- **Tiền điều kiện:** Nhà tuyển dụng sở hữu tin tuyển dụng (`job.companyId === user.companyId`).
- **Hậu điều kiện:** Các đơn ứng tuyển được cập nhật `matchScore`, `screeningJson` và `interviewQuestionsJson`.
- **Luồng sự kiện chính:**
  1. Nhà tuyển dụng chọn tối đa 20 đơn ứng tuyển (`applicationIds`) hoặc tải lên tối đa 20 CV mới (`uploads`) trên `RecruiterDashboard`.
  2. Hệ thống kiểm tra `MAX_SCREENING_BATCH_SIZE = 20` và quota `consumeRecruiterScreenRateLimit`.
  3. `RecruiterScreenerService.screenCandidateForJob` nạp `SkillRubric` của tin tuyển dụng, gọi `LlmClient` + `ScoringEngine` để chấm điểm và xếp hạng từng ứng viên.
  4. Lưu kết quả vào `JobApplication.screeningJson` và `matchScore`.
  5. Khi nhà tuyển dụng yêu cầu tạo câu hỏi phỏng vấn cho một ứng viên (`POST /api/recruiter/applications/[id]/interview-questions`), AI sinh bộ câu hỏi tập trung vào các kỹ năng yếu/thiếu và lưu `interviewQuestionsJson`.
- **Luồng phụ / Ngoại lệ:**
  - *Số lượng CV > 20:* Từ chối ngay với HTTP 400 Bad Request.

### UC-07: Báo cáo tin vi phạm & Xử lý kiểm duyệt Admin
- **Mã Use Case:** `UC-07` (thuộc `UC_01` & `UC_09_QuanTriHeThong`)
- **Tác nhân chính:** Candidate, Admin
- **Tiền điều kiện:** Ứng viên đăng nhập khi báo cáo; Admin có `role = "admin"` khi xử lý.
- **Hậu điều kiện:** `JobReport` được cập nhật trạng thái, hành động xử lý được thực thi và ghi lại trong `AdminAuditLog`.
- **Luồng sự kiện chính:**
  1. Ứng viên nhấn nút Báo cáo tin (`ReportJobButton`), chọn lý do và gửi chi tiết (`POST /api/jobs/[slug]/report`), tạo `JobReport` trạng thái `"pending"`.
  2. Admin mở trang quản trị (`/admin/verifications`), xem danh sách báo cáo chờ xử lý.
  3. Admin chọn quyết định xử lý (`PATCH /api/admin/reports/[id]`):
     - `dismiss`: Đánh dấu báo cáo `"dismissed"`.
     - `remove_job`: Chuyển `Job.moderationStatus = "removed"`, `isActive = false`.
     - `warn_recruiter`: Tăng `User.warningCount` của chủ tin/nhà tuyển dụng.
     - `suspend_recruiter`: Chuyển `User.accountStatus = "suspended"` kèm lý do.
  4. Hệ thống ghi nhận một bản ghi `AdminAuditLog` chứa `adminId`, `action`, `targetType`, `targetId`, `reason` và `metadataJson`.

---

## 4. Yêu cầu phi chức năng (Non-Functional Requirements)

- **NFR-01 (Bảo mật & Toàn vẹn dữ liệu):**
  - Mật khẩu lưu trữ bằng thuật toán `scrypt` với salt ngẫu nhiên 16 byte; so sánh bằng `timingSafeEqual` chống timing attack.
  - Phiên đăng nhập sử dụng HTTP-only cookie ký HMAC-SHA256 (`SESSION_SECRET` bắt buộc ở môi trường production).
  - Mọi dữ liệu đầu vào người dùng (CV, JD) trước khi đưa vào LLM đều được bọc qua `wrapUntrustedContent` để hạn chế Prompt Injection.
  - Phân quyền chặt chẽ theo vai trò (`requireAuthenticatedUser`, `requireRecruiter`, `requireAdmin`) trên từng API route.
  - Bảo vệ các endpoint AI và xác thực bằng cơ chế Rate Limiting lưu DB (`ApiRateLimit`) theo User ID và IP (đã băm SHA-256).
- **NFR-02 (Hiệu năng & Tối ưu chi phí AI):**
  - Áp dụng cơ chế Cache 7 ngày theo `inputHash` (SHA-256) trên bảng `CareerGapAnalysis` giúp tái sử dụng kết quả ngay lập tức khi đầu vào không đổi.
  - Thiết lập các chỉ mục (indexes) trên bảng `Job`, `User`, `CareerGapAnalysis`, `JobApplication`, `JobReport`, `AdminAuditLog` để tối ưu truy vấn lọc và phân trang.
- **NFR-03 (Độ tin cậy & Khả dụng):**
  - Cơ chế **Smart Mock Fallback** đảm bảo toàn bộ tính năng phân tích Career Gap, Parse CV/JD, Rewrite CV và Sàng lọc ứng viên vẫn hoạt động ổn định khi thiếu API key hoặc nhà cung cấp AI gặp sự cố.
  - Hỗ trợ triển khai trên hạ tầng serverless (Vercel / Render) kết nối PostgreSQL (Neon) qua `DATABASE_URL` và `DIRECT_URL`.
- **NFR-04 (Trải nghiệm người dùng & Đa ngôn ngữ):**
  - Hỗ trợ chuyển đổi song ngữ Anh – Việt (`EN | VI`) xuyên suốt giao diện, bài viết và kết quả sinh từ AI.
  - Các modal tương tác tuân thủ accessibility (`use-modal-a11y.ts`: Escape để đóng, quản lý focus).
- **NFR-05 (Khả năng kiểm thử & Bảo trì):**
  - Hệ thống có bộ kiểm thử tự động Vitest bao phủ auth, parser, scoring engine, moderation, rate limit, API routes và golden dataset evaluation (`tests/evals/golden-dataset.json`).

---

## 5. Thiết kế Cơ sở dữ liệu (ERD & Data Dictionary)

### 5.1. Sơ đồ thực thể kết hợp (ERD)

```mermaid
erDiagram
    Company ||--o{ User : "members (companyId)"
    User ||--o{ Company : "owns (ownerId)"
    Company ||--o{ Job : "posts"
    User ||--o{ CareerGapAnalysis : "runs"
    Job ||--o{ CareerGapAnalysis : "target"
    Job ||--o{ JobApplication : "receives"
    User ||--o{ JobApplication : "submits"
    CareerGapAnalysis ||--o{ JobApplication : "attaches"
    Company ||--o{ CompanyJoinRequest : "has"
    User ||--o{ CompanyJoinRequest : "requests (requesterId)"
    User ||--o{ CompanyJoinRequest : "reviews (reviewedById)"
    Company ||--o{ CompanyVerificationRequest : "submits"
    User ||--o{ CompanyVerificationRequest : "submittedBy"
    User ||--o{ CompanyVerificationRequest : "reviewedBy"
    Job ||--o{ JobReport : "reported"
    User ||--o{ JobReport : "reports (reporterId)"
    User ||--o{ JobReport : "reviews (reviewedById)"
    User ||--o{ AdminAuditLog : "logs (adminId)"

    User {
        string id PK
        string email UK
        string name
        string passwordHash
        string role
        string adminTier
        string phone
        string accountStatus
        int warningCount
        string skills
        string companyId FK
        datetime deletedAt
        datetime createdAt
    }

    Company {
        string id PK
        string slug UK
        string name
        string city
        string industry
        string taxCode UK
        string ownerId FK
        string verificationStatus
        boolean isTopEmployer
        float rating
        datetime createdAt
    }

    Job {
        string id PK
        string slug UK
        string title
        string companyId FK
        string city
        string citySlug
        string workMode
        int salaryMin
        int salaryMax
        string level
        string skills
        boolean isActive
        string moderationStatus
        string flaggedKeywords
        datetime createdAt
    }

    CareerGapAnalysis {
        string id PK
        string userId FK
        string sessionId
        string jobId FK
        string targetRole
        string targetLevel
        int matchScore
        string inputHash
        string provider
        datetime createdAt
    }

    JobApplication {
        string id PK
        string jobId FK
        string candidateId FK
        string analysisId FK
        string candidateName
        string candidateEmail
        string source
        string status
        int matchScore
        datetime createdAt
        datetime updatedAt
    }

    CompanyJoinRequest {
        string id PK
        string companyId FK
        string requesterId FK
        string status
        string reviewedById FK
        datetime createdAt
        datetime updatedAt
    }

    CompanyVerificationRequest {
        string id PK
        string companyId FK
        string submittedById FK
        string documentName
        string documentMime
        bytes documentData
        string status
        string reviewedById FK
        datetime reviewedAt
        datetime createdAt
    }

    JobReport {
        string id PK
        string jobId FK
        string reporterId FK
        string reason
        string status
        string reviewedById FK
        datetime createdAt
        datetime updatedAt
    }

    AdminAuditLog {
        string id PK
        string adminId FK
        string action
        string targetType
        string targetId
        string reason
        datetime createdAt
    }

    SkillTag {
        string id PK
        string name UK
        string slug UK
        string category
        int popularity
    }

    Article {
        string id PK
        string slug UK
        string title
        string titleVi
        string category
        boolean featured
        datetime publishedAt
    }

    SkillRubric {
        string id PK
        string roleFamily
        string level
        string summary
        string criteriaJson
        datetime createdAt
    }

    ApiRateLimit {
        string id PK
        string key
        string windowKey
        int count
        datetime updatedAt
    }

    Feedback {
        string id PK
        string topic
        string email
        int rating
        string detail
        datetime createdAt
    }
```

> **Ghi chú:** Sơ đồ ERD trực quan chi tiết trong StarUML được lưu tại [`docs/diagrams/CareerGap_AI_UML.mdj`](./diagrams/CareerGap_AI_UML.mdj) (mã sơ đồ `ERD_01_CareerGap_AI_Database` trong gói `05_ERD_Diagram`).

### 5.2. Từ điển dữ liệu (Data Dictionary — 14 Bảng)

#### 1. Bảng `User` — Người dùng hệ thống
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính người dùng |
| `email` | `String` | UNIQUE | — | Email đăng nhập |
| `name` | `String` | NOT NULL | — | Họ tên hiển thị |
| `passwordHash` | `String?` | NULLABLE | `null` | Mật khẩu băm `scrypt` (`salt:hash`) |
| `role` | `String` | NOT NULL, INDEX | `"candidate"` | Vai trò: `candidate`, `recruiter`, `admin` |
| `adminTier` | `String?` | NULLABLE | `null` | Phân cấp admin: `super_admin`, `moderator` |
| `phone` | `String?` | NULLABLE | `null` | Số điện thoại liên hệ |
| `accountStatus` | `String` | NOT NULL, INDEX | `"active"` | `registered`, `email_verified`, `active`, `suspended` |
| `emailVerifyTokenHash` | `String?` | NULLABLE, INDEX | `null` | Hash SHA-256 của token xác minh email |
| `emailVerifyExpiresAt` | `DateTime?` | NULLABLE | `null` | Thời điểm hết hạn token xác minh |
| `suspendedReason` | `String?` | NULLABLE | `null` | Lý do đình chỉ tài khoản |
| `deletedAt` | `DateTime?` | NULLABLE, INDEX | `null` | Thời điểm xóa mềm |
| `warningCount` | `Int` | NOT NULL | `0` | Số lần bị cảnh cáo |
| `skills` | `String` | NOT NULL | `"[]"` | Mảng JSON danh sách kỹ năng |
| `companyId` | `String?` | FK → `Company.id`, INDEX | `null` | Công ty trực thuộc (với Recruiter) |
| `createdAt` | `DateTime` | NOT NULL | `now()` | Thời điểm tạo tài khoản |

#### 2. Bảng `Company` — Doanh nghiệp tuyển dụng
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính công ty |
| `slug` | `String` | UNIQUE | — | Định danh URL công ty |
| `name` | `String` | NOT NULL | — | Tên doanh nghiệp |
| `logoText` | `String` | NOT NULL | — | Ký tự đại diện logo |
| `logoColor` | `String` | NOT NULL | `"#4F46E5"` | Mã màu nền logo |
| `city` | `String` | NOT NULL | — | Thành phố trụ sở |
| `country` | `String` | NOT NULL | `"Vietnam"` | Quốc gia |
| `industry` | `String` | NOT NULL | — | Lĩnh vực hoạt động |
| `companySize` | `String` | NOT NULL | — | Quy mô nhân sự |
| `workingDays` | `String` | NOT NULL | `"Monday - Friday"` | Ngày làm việc |
| `overtimePolicy` | `String` | NOT NULL | `"No OT"` | Chính sách làm thêm giờ |
| `description` | `String` | NOT NULL | — | Giới thiệu doanh nghiệp |
| `skills` | `String` | NOT NULL | `"[]"` | Mảng JSON tech stack |
| `isTopEmployer` | `Boolean` | NOT NULL, INDEX | `false` | Đánh dấu Top Employer |
| `rating` | `Float` | NOT NULL | `4.5` | Điểm đánh giá trung bình |
| `taxCode` | `String?` | UNIQUE | `null` | Mã số thuế doanh nghiệp |
| `address` | `String?` | NULLABLE | `null` | Địa chỉ chi tiết |
| `website` | `String?` | NULLABLE | `null` | Website công ty |
| `representativeName` | `String?` | NULLABLE | `null` | Người đại diện pháp luật |
| `ownerId` | `String?` | FK → `User.id`, INDEX | `null` | Chủ sở hữu tài khoản công ty |
| `verificationStatus` | `String` | NOT NULL, INDEX | `"verified"` | `unverified`, `pending_review`, `verified`, `rejected` |
| `rejectionReason` | `String?` | NULLABLE | `null` | Lý do từ chối xác minh |
| `createdAt` | `DateTime` | NOT NULL | `now()` | Thời điểm tạo |

#### 3. Bảng `Job` — Tin tuyển dụng
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính tin tuyển dụng |
| `slug` | `String` | UNIQUE | — | Slug URL của tin |
| `title` | `String` | NOT NULL | — | Tiêu đề vị trí |
| `companyId` | `String` | FK → `Company.id`, INDEX | — | Công ty đăng tin |
| `city` | `String` | NOT NULL | — | Thành phố làm việc |
| `citySlug` | `String` | NOT NULL, INDEX | — | Slug thành phố |
| `workMode` | `String` | NOT NULL | `"Hybrid"` | `At Office`, `Hybrid`, `Remote` |
| `salaryMin` / `salaryMax` | `Int` | NOT NULL | — | Khoảng lương tối thiểu / tối đa |
| `currency` | `String` | NOT NULL | `"USD"` | Đơn vị tiền tệ |
| `level` | `String` | NOT NULL | — | `Junior`, `Mid-Senior`, `Senior`, `Lead` |
| `skills` / `skillSlugs` | `String` | NOT NULL | `"[]"` | Mảng JSON kỹ năng & slug SEO |
| `summary` / `description` | `String` | NOT NULL | — | Tóm tắt & mô tả chi tiết |
| `requirements` / `benefits` | `String` | NOT NULL | `"[]"` | Mảng JSON yêu cầu & quyền lợi |
| `isHot` / `isActive` | `Boolean` | NOT NULL | `false` / `true` | Tin nổi bật / đang mở tuyển |
| `moderationStatus` | `String` | NOT NULL, INDEX | `"approved"` | `pending_moderation`, `approved`, `rejected`, `removed` |
| `moderationReason` | `String?` | NULLABLE | `null` | Lý do kiểm duyệt |
| `flaggedKeywords` | `String` | NOT NULL | `"[]"` | Mảng JSON từ khóa bị gắn cờ |
| `createdAt` | `DateTime` | NOT NULL | `now()` | Thời điểm đăng tin |

#### 4. Bảng `CareerGapAnalysis` — Kết quả phân tích Career Gap
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính bản phân tích |
| `userId` | `String?` | FK → `User.id`, INDEX | `null` | Người dùng sở hữu (nếu đăng nhập) |
| `sessionId` | `String?` | NULLABLE, INDEX | `null` | Mã phiên ẩn danh (Guest) |
| `jobId` | `String?` | FK → `Job.id` | `null` | Công việc mục tiêu (nếu có) |
| `targetRole` / `targetLevel` | `String` / `String?` | NOT NULL / NULL | — | Vai trò và cấp bậc mục tiêu |
| `cvText` / `jdText` | `String` | NOT NULL | `""` | Nội dung CV và JD đầu vào |
| `roadmapContext` | `String` | NOT NULL | `""` | JSON `RoadmapContext` |
| `currentSkills` | `String` | NOT NULL | `"[]"` | Mảng JSON kỹ năng hiện có |
| `matchScore` | `Int` | NOT NULL | — | Điểm phù hợp (0–100) |
| `matchedSkills` / `missingSkills` / `weakSkills` | `String` | NOT NULL | `"[]"` | Phân nhóm kỹ năng JSON |
| `summary` | `String` | NOT NULL | — | Tóm tắt nhận xét từ AI |
| `roadmap` | `String` | NOT NULL | `"[]"` | JSON `RoadmapMilestone[]` |
| `skillAssessments` | `String` | NOT NULL | `"[]"` | JSON `SkillAssessment[]` |
| `completedActions` | `String` | NOT NULL | `"[]"` | Danh sách bước đã hoàn thành |
| `inputHash` | `String?` | NULLABLE, INDEX | `null` | Hash SHA-256 phục vụ cache 7 ngày |
| `provider` | `String` | NOT NULL | `"mock"` | `gemini`, `openai`, `mock` |
| `createdAt` | `DateTime` | NOT NULL | `now()` | Thời điểm phân tích |

#### 5. Bảng `JobApplication` — Đơn ứng tuyển
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính đơn ứng tuyển |
| `jobId` | `String` | FK → `Job.id`, UNIQUE(`jobId, candidateId`) | — | Tin tuyển dụng |
| `candidateId` | `String?` | FK → `User.id`, INDEX | `null` | Ứng viên nộp đơn |
| `analysisId` | `String?` | FK → `CareerGapAnalysis.id`, INDEX | `null` | Bản phân tích đính kèm (nếu CV khớp) |
| `candidateName` / `candidateEmail` | `String` | NOT NULL | `""` | Tên & email ứng viên |
| `cvText` / `coverNote` | `String` | NOT NULL | — / `""` | Nội dung CV & thư giới thiệu |
| `source` | `String` | NOT NULL | `"candidate_apply"` | Nguồn đơn (`candidate_apply`, v.v.) |
| `status` | `String` | NOT NULL | `"pending"` | Trạng thái xử lý đơn |
| `matchScore` | `Int?` | NULLABLE | `null` | Điểm AI (bị reset nếu sửa CV) |
| `screeningJson` | `String?` | NULLABLE | `null` | Kết quả sàng lọc AI của Recruiter |
| `interviewQuestionsJson` | `String?` | NULLABLE | `null` | Bộ câu hỏi phỏng vấn AI |
| `createdAt` / `updatedAt` | `DateTime` | NOT NULL | `now()` / `@updatedAt` | Thời điểm tạo & cập nhật |

#### 6. Bảng `SkillRubric` — Bộ tiêu chí đánh giá kỹ năng
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính rubric |
| `roleFamily` | `String` | UNIQUE(`roleFamily, level`), INDEX | — | Nhóm vai trò (VD: backend, frontend) |
| `level` | `String` | UNIQUE(`roleFamily, level`) | — | Cấp bậc (`Junior`, `Mid-Senior`, ...) |
| `summary` | `String` | NOT NULL | — | Mô tả chuẩn năng lực |
| `criteriaJson` | `String` | NOT NULL | `"[]"` | JSON các tiêu chí đánh giá |
| `createdAt` | `DateTime` | NOT NULL | `now()` | Thời điểm tạo |

#### 7. Bảng `CompanyJoinRequest` — Yêu cầu gia nhập công ty
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính yêu cầu |
| `companyId` | `String` | FK → `Company.id`, UNIQUE(`companyId, requesterId`) | — | Công ty mục tiêu |
| `requesterId` | `String` | FK → `User.id` | — | Recruiter xin gia nhập |
| `status` | `String` | NOT NULL | `"pending"` | `pending`, `approved`, `rejected` |
| `reviewedById` | `String?` | FK → `User.id` | `null` | Người duyệt |
| `createdAt` / `updatedAt` | `DateTime` | NOT NULL | `now()` / `@updatedAt` | Thời điểm tạo & cập nhật |

#### 8. Bảng `CompanyVerificationRequest` — Hồ sơ xác minh doanh nghiệp
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính hồ sơ |
| `companyId` | `String` | FK → `Company.id`, INDEX | — | Công ty yêu cầu xác minh |
| `submittedById` | `String` | FK → `User.id` | — | Người nộp |
| `documentName` / `documentMime` | `String` | NOT NULL | — | Tên file & MIME type |
| `documentData` | `Bytes` | NOT NULL | — | Nội dung nhị phân giấy phép KD |
| `status` | `String` | NOT NULL, INDEX | `"pending_review"` | `pending_review`, `approved`, `rejected` |
| `rejectionReason` | `String?` | NULLABLE | `null` | Lý do từ chối |
| `reviewedById` | `String?` | FK → `User.id` | `null` | Admin xét duyệt |
| `reviewedAt` / `createdAt` | `DateTime?` / `DateTime` | — | `null` / `now()` | Thời điểm duyệt & nộp |

#### 9. Bảng `JobReport` — Báo cáo tin tuyển dụng vi phạm
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính báo cáo |
| `jobId` | `String` | FK → `Job.id`, INDEX | — | Tin bị báo cáo |
| `reporterId` | `String` | FK → `User.id`, INDEX | — | Người báo cáo |
| `reason` / `detail` | `String` | NOT NULL | — / `""` | Lý do & mô tả chi tiết |
| `status` | `String` | NOT NULL, INDEX | `"pending"` | `pending`, `dismissed`, `action_taken` |
| `resolutionNote` | `String?` | NULLABLE | `null` | Ghi chú xử lý của Admin |
| `reviewedById` | `String?` | FK → `User.id` | `null` | Admin xử lý |
| `createdAt` / `updatedAt` | `DateTime` | NOT NULL | `now()` / `@updatedAt` | Thời điểm tạo & cập nhật |

#### 10. Bảng `AdminAuditLog` — Nhật ký kiểm toán quản trị
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | PK | `cuid()` | Khóa chính log |
| `adminId` | `String` | FK → `User.id`, INDEX | — | Admin thực hiện |
| `action` | `String` | NOT NULL | — | Tên hành động quản trị |
| `targetType` / `targetId` | `String` | NOT NULL, INDEX | — | Loại & ID đối tượng tác động |
| `reason` | `String?` | NULLABLE | `null` | Lý do thực thi |
| `metadataJson` | `String` | NOT NULL | `"{}"` | Dữ liệu bổ sung JSON |
| `createdAt` | `DateTime` | NOT NULL, INDEX | `now()` | Thời điểm ghi log |

#### 11–14. Các bảng danh mục & hạ tầng (`SkillTag`, `Article`, `ApiRateLimit`, `Feedback`)
- **`SkillTag`:** `id` (PK), `name` (UNIQUE), `slug` (UNIQUE), `category` (`"Skill and Title"` | `"Expertise"`), `popularity` (`Int`, mặc định `100`).
- **`Article`:** `id` (PK), `slug` (UNIQUE), `title`, `titleVi`, `excerpt`, `excerptVi`, `content`, `contentVi`, `category`, `readTimeMinutes` (`Int`, mặc định `5`), `featured` (`Boolean`), `publishedAt` (`DateTime`).
- **`ApiRateLimit`:** `id` (PK), `key`, `windowKey` (INDEX, UNIQUE(`[key, windowKey]`)), `count` (`Int`, mặc định `0`), `updatedAt` (`DateTime`).
- **`Feedback`:** `id` (PK), `topic`, `email`, `rating` (`Int`, mặc định `5`), `detail`, `createdAt` (`DateTime`).

---

## 6. Tổng hợp API Endpoints & Kiến trúc Services

### 6.1. Nhóm API Endpoints (`src/app/api/**`)

| Nhóm chức năng | Endpoints chính |
| :--- | :--- |
| **Xác thực (`/api/auth`)** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo`, `GET/POST /api/auth/verify-email`, `POST /api/auth/resend-verification` |
| **Việc làm & Công ty** | `GET /api/jobs`, `POST /api/jobs/[slug]/report`, `GET /api/companies`, `GET /api/v1/tags/populars` |
| **Career Gap & CV** | `POST /api/cv/parse-file`, `POST /api/cv/parse-pdf`, `POST /api/career-gap/parse-cv`, `POST /api/career-gap/parse-jd`, `POST /api/career-gap/analyze`, `POST /api/career-gap/rewrite-cv`, `GET /api/career-gap/history`, `GET/PATCH/DELETE /api/career-gap/history/[id]` |
| **Hồ sơ & Ứng tuyển** | `GET/PATCH /api/profile`, `POST /api/applications`, `GET /api/applications/mine` |
| **Recruiter** | `POST /api/recruiter/onboarding/company`, `POST /api/recruiter/onboarding/document`, `GET /api/recruiter/join-requests`, `PATCH /api/recruiter/join-requests/[id]`, `GET/POST /api/recruiter/jobs`, `PATCH/DELETE /api/recruiter/jobs/[id]`, `GET /api/recruiter/jobs/[id]/applications`, `POST /api/recruiter/jobs/[id]/screen`, `PATCH /api/recruiter/applications/[id]`, `POST /api/recruiter/applications/[id]/interview-questions` |
| **Admin** | `GET /api/admin/stats`, `GET /api/admin/verifications`, `PATCH /api/admin/verifications/[id]`, `GET /api/admin/verifications/[id]/document`, `PATCH /api/admin/companies/[id]`, `GET /api/admin/jobs`, `PATCH /api/admin/jobs/[id]`, `GET /api/admin/reports`, `PATCH /api/admin/reports/[id]`, `GET /api/admin/users`, `PATCH /api/admin/users/[id]`, `POST /api/admin/recruiters/[id]/suspend` |
| **Hệ thống** | `GET /api/health`, `POST /api/feedback` |

### 6.2. Các lớp Dịch vụ & AI Engine (`src/lib/**`, khớp với `CLS_02_Services_AI_Engine`)
1. `AuthService` (`auth.ts`, `auth-cookie.ts`): băm/kiểm tra mật khẩu, ký/xác thực cookie phiên, middleware kiểm tra quyền.
2. `RateLimitService` (`rate-limit.ts`): tính `inputHash` SHA-256, giới hạn tần suất phân tích, sàng lọc, rewrite CV và auth.
3. `JobModerationService` (`job-moderation.ts`): phát hiện từ khóa lừa đảo có chống lách ký tự và kiểm tra ngữ nghĩa AI.
4. `MailerService` (`mailer.ts`): gửi email xác minh và thông báo hệ thống.
5. `LlmClient` (`llm-client.ts`): gọi structured output qua Vercel AI SDK, bọc dữ liệu không tin cậy chống Prompt Injection.
6. `GapAnalyzerService` (`gap-analyzer.ts`): điều phối phân tích Career Gap, chọn provider và Smart Mock Fallback.
7. `ScoringEngine` (`scoring-engine.ts`): tính điểm deterministic 0–100%, kiểm tra bằng chứng (`evidenceQuote`), tính giờ học bù.
8. `SkillRubricService` (`rubric.ts`): chuẩn hóa cấp bậc, ánh xạ `roleFamily` và nạp rubric từ DB.
9. `CvParserService` (`cv-parser.ts` + `cv-file-extractor.ts`): trích xuất và cấu trúc hóa CV.
10. `JdParserService` (`jd-parser.ts`): bóc tách kỹ năng bắt buộc/khuyến khích và số năm kinh nghiệm từ JD.
11. `CvRewriterService` (`cv-rewriter.ts`): viết lại các dòng mô tả kinh nghiệm trong CV.
12. `RecruiterScreenerService` (`recruiter-screener.ts`): sàng lọc hàng loạt ứng viên và sinh câu hỏi phỏng vấn.
13. `RoadmapAndDiffService` (`roadmap-context.ts`, `gap-diff.ts`, `roadmap-export.ts`): chuẩn hóa ngữ cảnh học tập, tính Diff giữa 2 lần phân tích và xuất Markdown.

---

## 7. Ma trận truy vết (Traceability Matrix)

| Nhóm FR | Use Case Diagram | Activity Diagram | Sequence Diagram | Class Diagram | Thực thể CSDL chính (ERD) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FR-01` | `UC_01_KhamPhaViecLam` | `ACT_00_TongQuatHeThong`, `ACT_04_XuLyBaoCaoViPham` | `SEQ_00_TongQuatHeThong` | `CLS_01_Domain_Entities` | `Job`, `Company`, `SkillTag`, `Article`, `Feedback`, `JobReport` |
| `FR-02` | `UC_02_XacThucTaiKhoan` | `ACT_00_TongQuatHeThong` | `SEQ_00_TongQuatHeThong` | `CLS_01`, `AuthService`, `MailerService` | `User`, `ApiRateLimit` |
| `FR-03` | `UC_03_HoSoUngVien` | `ACT_00_TongQuatHeThong` | `SEQ_00_TongQuatHeThong` | `CLS_01` | `User`, `CareerGapAnalysis` |
| `FR-04` | `UC_04_PhanTichCareerGap` | `ACT_01_PhanTichCareerGapAI` | `SEQ_01_PhanTichCareerGapAI` | `GapAnalyzerService`, `ScoringEngine`, `SkillRubricService`, `CvParserService`, `JdParserService`, `CvRewriterService`, `RoadmapAndDiffService` | `CareerGapAnalysis`, `SkillRubric`, `ApiRateLimit`, `Job` |
| `FR-05` | `UC_05_UngTuyenViecLam` | `ACT_02_UngTuyenVaSangLocAI` | `SEQ_02_UngTuyenVaToanVenDiemAI` | `CLS_01_Domain_Entities` | `JobApplication`, `CareerGapAnalysis`, `Job`, `User` |
| `FR-06` | `UC_06_OnboardingDoanhNghiep` | `ACT_03_OnboardingVaKiemDuyet` | `SEQ_04_OnboardingVaKiemDuyetAdmin` | `CLS_01_Domain_Entities` | `Company`, `CompanyJoinRequest`, `CompanyVerificationRequest`, `User` |
| `FR-07` | `UC_07_QuanLyTinTuyenDung` | `ACT_03_OnboardingVaKiemDuyet` | `SEQ_04_OnboardingVaKiemDuyetAdmin` | `JobModerationService`, `JdParserService` | `Job`, `Company` |
| `FR-08` | `UC_08_SangLocAI_PhongVan` | `ACT_02_UngTuyenVaSangLocAI` | `SEQ_03_SangLocUngVienVaPhongVanAI` | `RecruiterScreenerService`, `ScoringEngine`, `SkillRubricService` | `JobApplication`, `Job`, `SkillRubric`, `ApiRateLimit` |
| `FR-09` | `UC_09_QuanTriHeThong` | `ACT_03_OnboardingVaKiemDuyet`, `ACT_04_XuLyBaoCaoViPham` | `SEQ_04_OnboardingVaKiemDuyetAdmin` | `AuthService`, `CLS_01` | `CompanyVerificationRequest`, `Company`, `Job`, `JobReport`, `User`, `AdminAuditLog` |
