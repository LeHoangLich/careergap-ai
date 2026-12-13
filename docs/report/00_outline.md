# DÀN Ý BÁO CÁO ĐỒ ÁN CHUYÊN NGÀNH — CAREERGAP AI

> **Trạng thái:** Bản nháp dàn ý (`00_outline.md`) — chờ duyệt trước khi viết nội dung báo cáo.  
> **Dự án:** CareerGap AI (Nền tảng tuyển dụng IT tích hợp phân tích lỗ hổng kỹ năng & sàng lọc ứng viên bằng AI)

---

## Thông tin chung & Quy chuẩn tham chiếu

### 1. Tài liệu tham chiếu
| Vai trò | Đường dẫn | Quy tắc áp dụng |
| :--- | :--- | :--- |
| **Khung cấu trúc bắt buộc** | `docs/Mau_Dan_Y_Bao_Cao_Du_An_Cong_Nghe.docx` | Giữ nguyên 100% thứ tự Phần mở đầu, 5 Chương chính, Tài liệu tham khảo, Phụ lục và các tiểu mục chuẩn. |
| **Tham khảo văn phong & độ chi tiết kỹ thuật** | `C:\Users\lichl\Downloads\DO AN CO SO.docx` | Áp dụng văn phong học thuật tiếng Việt, công thức 3 bước cho mỗi công nghệ ở Chương 2 (*Khái niệm → Đặc điểm/Ưu điểm nổi bật → Ứng dụng thực tế trong dự án*), phân nhóm 3 loại thực thể dữ liệu, ký hiệu lược đồ quan hệ `TEN_BANG(PK, ..., #FK)`, bảng đặc tả CSDL chi tiết (kiểu, độ dài/mặc định, ràng buộc, index), và bảng đặc tả Use Case chuẩn 12 trường. |
| **Đặc tả kỹ thuật nội bộ** | `docs/SRS_CareerGap_AI_V2.md`, `prisma/schema.prisma`, `docs/DEPLOY.md`, `TESTING_AND_DEMO_GUIDE.md` | Nguồn đối chiếu tên thực thể, API, luồng nghiệp vụ và thông số triển khai. |

### 2. Thống kê nhanh thực trạng codebase (đã kiểm đếm trực tiếp)
| Hạng mục | Số lượng | Vị trí chính trong dự án |
| :--- | :---: | :--- |
| **Models CSDL (Prisma / PostgreSQL)** | **14** | `prisma/schema.prisma` |
| **API Route Handlers (Next.js App Router)** | **44** | `src/app/api/**/route.ts` |
| **Trang giao diện (App Router pages)** | **13** | `src/app/**/page.tsx` |
| **UI Components tái sử dụng** | **16** | `src/components/*.tsx` |
| **Module lõi / Services / Helpers** | **26** | `src/lib/*.ts` |
| **Tệp kiểm thử tự động (Vitest)** | **37** | `tests/*.test.ts` (+ `tests/evals/golden-dataset.json`) |
| **Ảnh sơ đồ UML & ERD đã xuất (PNG)** | **29** | `docs/diagrams/exports/` |

---

## 1. Dàn ý chi tiết theo khung chuẩn & Ánh xạ codebase

### PHẦN MỞ ĐẦU
- **Trang bìa:** Thông tin trường/khoa, tên đề tài *CareerGap AI — Nền tảng Tuyển dụng IT tích hợp Phân tích Lỗ hổng Kỹ năng và Sàng lọc Ứng viên bằng Trí tuệ Nhân tạo*, GVHD, nhóm thực hiện, link Git, địa điểm/năm.
- **Lời mở đầu** (4 đoạn theo hướng dẫn mẫu: bối cảnh chuyển đổi số tuyển dụng IT → bất cập quy trình sàng lọc CV & thiếu phản hồi khoảng cách kỹ năng → lý do chọn đề tài & mục tiêu tổng quát → giới hạn và lời ngỏ khiêm tốn).
- **Lời cảm ơn**
- **Lời cam đoan**
- **Mục lục** (tạo tự động trong Word từ Heading 1–3)
- **Danh mục hình ảnh** (quy tắc `Hình <Chương>.<Số thứ tự> <Tên hình>`)
- **Danh mục bảng biểu** (quy tắc `Bảng <Chương>.<Số thứ tự> <Tên bảng>`)
- **Danh mục từ viết tắt:** `API`, `CSDL / DB`, `ERD`, `ORM`, `UI / UX`, `AI`, `LLM`, `JD`, `CV`, `RBAC`, `HMAC`, `PII`, `SEO`, `SSR / RSC`, `MST`.

---

### CHƯƠNG 1: TỔNG QUAN DỰ ÁN
| Mục | Nội dung dự kiến | Nguồn ánh xạ codebase / tài liệu |
| :--- | :--- | :--- |
| **1.1. Khảo sát thực trạng và Đặt vấn đề** | Bối cảnh thị trường tuyển dụng IT và xu hướng ứng dụng LLM; thực trạng bất cập (CV/JD thiếu chuẩn hóa, ứng viên nộp đơn mù mờ không biết thiếu kỹ năng nào, nhà tuyển dụng sàng lọc thủ công và rủi ro tin tuyển dụng lừa đảo); đề xuất giải pháp hai chiều **CareerGap AI**. | `docs/SRS_CareerGap_AI_V2.md` (mục 1.1), `docs/superpowers/specs/2026-11-28-careergap-ai-design.md` |
| **1.2. Tính khả thi của bài toán** | Khả thi nghiệp vụ/vận hành (chuẩn hóa chấm điểm theo Rubric, giảm thời gian sàng lọc); khả thi kỹ thuật (Next.js 15, Prisma, PostgreSQL, Vercel AI SDK đa nhà cung cấp); khả thi kinh tế & thời gian (Smart Mock Fallback khi không có API key, miễn phí tầng starter Neon/Vercel/Render). | `package.json`, `docs/DEPLOY.md`, `src/lib/llm-client.ts` |
| **1.3. Đối tượng nghiên cứu và Người dùng mục tiêu** | 4 phân hệ giao diện (Public/Candidate Portal, Career Gap Studio, Recruiter Portal, Admin Control Panel) và 5 tác nhân: **Guest**, **Candidate**, **Recruiter**, **Admin** (`super_admin` / `moderator`), **Hệ thống AI (AI Engine)**. | `docs/SRS_CareerGap_AI_V2.md` (mục 1.2), `prisma/schema.prisma` (`User.role`, `User.adminTier`), `src/lib/auth.ts` |
| **1.4. Mục tiêu nghiên cứu** | Mục tiêu Backend/AI (44 REST API, Evidence-Gated Deterministic Scoring, Batch Screening); Frontend (13 trang App Router song ngữ EN/VI, responsive, A11y); CSDL (14 thực thể PostgreSQL có index & ràng buộc toàn vẹn); Quy trình & Tích hợp (multi-provider LLM, CI/deploy Neon + Vercel/Render, 37 test files). | `src/app/api/**`, `src/lib/**`, `src/components/**`, `prisma/schema.prisma`, `tests/**` |
| **1.5. Phạm vi và giới hạn đề tài** | Phạm vi đã hoàn thiện (khám phá việc làm SEO, Auth + xác minh email, AI Career Gap Studio + Rewrite CV + Diff + Export `.md`, ứng tuyển bảo toàn điểm AI, Onboarding MST + duyệt giấy phép KD, kiểm duyệt tin 2 lớp, Batch Screening + câu hỏi phỏng vấn, Admin dashboard & Audit Log); giới hạn hiện tại (email chưa gắn SMTP thương mại đầy đủ/fallback dev, chưa có real-time chat/notification, chưa có thanh toán gói doanh nghiệp). | `docs/SRS_CareerGap_AI_V2.md`, `TESTING_AND_DEMO_GUIDE.md`, `src/lib/mailer.ts`, `src/lib/rate-limit.ts` |
| **1.6. Ý nghĩa khoa học và thực tiễn** | Ý nghĩa khoa học (áp dụng Evidence-Gated Deterministic Scoring chống ảo giác LLM, Prompt Injection Guard, PII Redaction, Golden Dataset AI Evaluation); ý nghĩa thực tiễn (hỗ trợ ứng viên định hướng học tập dựa trên bằng chứng và giúp doanh nghiệp sàng lọc khách quan, an toàn). | `src/lib/scoring-engine.ts`, `src/lib/job-moderation.ts`, `src/lib/ai-eval.ts`, `src/lib/llm-client.ts` |
| **1.7. Cấu trúc báo cáo** | Tóm tắt mạch trình bày từ Chương 1 đến Chương 5. | Toàn bộ cấu trúc tài liệu |

---

### CHƯƠNG 2: CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ SỬ DỤNG
*(Mỗi công nghệ trình bày theo công thức 3 bước: **1. Khái niệm → 2. Đặc điểm/Ưu điểm nổi bật → 3. Ứng dụng thực tế trong dự án**)*

| Mục | Nội dung dự kiến | Nguồn ánh xạ codebase / tài liệu |
| :--- | :--- | :--- |
| **2.1. Ngôn ngữ lập trình và Framework** | | |
| 2.1.1. Ngôn ngữ lập trình chính | **TypeScript `^5.9.3`**: kiểm tra kiểu tĩnh, an toàn dữ liệu end-to-end từ Prisma → API → UI. | `package.json`, `tsconfig.json` |
| 2.1.2. Framework phát triển Backend / API | **Next.js `^15.5.29` (App Router)**: Route Handlers, Server Components (RSC), cấu hình Security Headers, `serverExternalPackages` cho `unpdf`/`mammoth`. | `next.config.ts`, `src/app/api/**` |
| 2.1.3. Công nghệ phát triển Frontend | **React `^19.3.1`**, **Tailwind CSS `^4.3.5`**, **`lucide-react`**, đa ngôn ngữ song ngữ **EN/VI** qua cookie, modal chuẩn **Accessibility (A11y)**. | `src/app/layout.tsx`, `src/app/globals.css`, `src/components/LanguageProvider.tsx`, `src/lib/i18n.ts`, `src/lib/use-modal-a11y.ts` |
| **2.2. Hệ quản trị Cơ sở dữ liệu và ORM** | | |
| 2.2.1. Hệ quản trị CSDL | **PostgreSQL (Neon Serverless)**: kết nối kép `DATABASE_URL` (pooled runtime) và `DIRECT_URL` (direct migration), tính toàn vẹn ACID, chỉ mục phức hợp. | `prisma/schema.prisma`, `docs/DEPLOY.md` |
| 2.2.2. Thư viện ánh xạ dữ liệu (ORM) | **Prisma ORM `^6.19.3`**: schema-first, migration SQL (`prisma/migrations/`), type-safe query builder, seed dữ liệu mẫu (`prisma/seed.ts`). | `prisma/schema.prisma`, `prisma/migrations/20261206000000_init/migration.sql`, `prisma/seed.ts`, `src/lib/db.ts` |
| **2.3. Kiến trúc phần mềm và Mẫu thiết kế** | | |
| 2.3.1. Mô hình kiến trúc hệ thống | **Modular Full-Stack Layered Architecture** trên Next.js App Router: Presentation/RSC (`src/app/**/page.tsx`, `src/components/`) → API Route Handlers (`src/app/api/`) → Domain Services & AI Engine (`src/lib/`) → Data Access (`prisma/`). *(Gợi ý bổ sung sơ đồ kiến trúc tại mục này).* | `src/app/**`, `src/components/**`, `src/lib/**`, `prisma/` |
| 2.3.2. Các mẫu thiết kế áp dụng | Singleton Prisma Client (`db.ts`); Strategy/Chain-of-Responsibility cho đa nhà cung cấp LLM (`DeepSeek → Gemini → OpenAI → Smart Mock Fallback`); Cache-Aside 7 ngày theo SHA-256 `inputHash`; Evidence-Gated Deterministic Scoring; Upsert & Integrity Guard (chống gian lận điểm AI khi sửa CV); Soft Delete & Audit Logging. | `src/lib/db.ts`, `src/lib/llm-client.ts`, `src/lib/gap-analyzer.ts`, `src/lib/scoring-engine.ts`, `src/lib/rate-limit.ts`, `src/app/api/applications/route.ts` |
| **2.4. Giao thức, Kỹ thuật giao tiếp và Bảo mật** | | |
| 2.4.1. Chuẩn giao tiếp API (RESTful API) | Thiết kế 44 endpoints stateless RESTful, validate payload bằng Zod, chuẩn mã trạng thái HTTP (`200/201/400/401/403/404/409/429/500`), phân trang và chuẩn hóa bộ lọc SEO. | `src/app/api/**`, `src/lib/job-filters.ts`, `src/lib/seo-query.ts` |
| 2.4.2. Cơ chế xác thực, phân quyền và bảo mật | Băm mật khẩu `scrypt` (16-byte salt + `timingSafeEqual`); Cookie phiên HTTP-only ký `HMAC-SHA256` (30 ngày); RBAC + phân tầng `adminTier`; Hash token xác minh email; **Prompt Injection Guard** (`wrapUntrustedContent`); **PII Redaction** (`redactPiiForLlm`); Rate Limiting lưu DB (`ApiRateLimit`); HTTP Security Headers (`X-Frame-Options`, `HSTS`, `nosniff`). | `src/lib/auth.ts`, `src/lib/auth-cookie.ts`, `src/lib/llm-client.ts`, `src/lib/rate-limit.ts`, `next.config.ts` |
| 2.4.3. Giao tiếp bất đồng bộ & Tối ưu trạng thái | *(Lưu ý: dự án không sử dụng WebSocket/SignalR; trình bày cơ chế tối ưu tương tác thay thế)*: đồng bộ checklist tránh race condition, cache 7 ngày giảm độ trễ LLM, `AbortSignal` timeout theo từng provider & tổng deadline, cookie-based i18n không flicker. | `src/components/CareerGapStudio.tsx`, `src/lib/llm-client.ts`, `src/app/api/career-gap/history/[id]/route.ts` |
| **2.5. Dịch vụ tích hợp và Thư viện hỗ trợ** | **AI SDK**: `ai ^4.3.19`, `@ai-sdk/google`, `@ai-sdk/openai`, DeepSeek API; **Xử lý tài liệu & tiện ích**: `unpdf` + `pdf-client-fallback.ts`, `mammoth` (DOCX), `roadmap-export.ts` (Markdown), `seo-query.ts`, `mailer.ts`; **Chuẩn hóa & đánh giá**: `zod`, `vitest ^3.2.7`, AI Evaluation Harness (`ai-eval.ts`, `scripts/eval-ai.ts`). | `src/lib/llm-client.ts`, `src/lib/cv-file-extractor.ts`, `src/lib/pdf-client-fallback.ts`, `src/lib/roadmap-export.ts`, `src/lib/mailer.ts`, `src/lib/ai-eval.ts`, `scripts/eval-ai.ts`, `vitest.config.ts` |
| **2.6. Công cụ phát triển và Quản lý dự án** | VS Code, Git/GitHub, StarUML kết hợp script Python tự động sinh `.mdj` và export PNG (`scripts/generate_mdj.py`, `scripts/export_diagrams.py`), Neon Console, Vercel & Render Blueprint. | `scripts/`, `vercel.json`, `render.yaml`, `docs/diagrams/CareerGap_AI.mdj` |

---

### CHƯƠNG 3: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG
*(Đảm bảo nhất quán 100% tên bảng, thuộc tính, Use Case và sơ đồ với mã nguồn thực tế)*

| Mục | Nội dung dự kiến | Nguồn ánh xạ codebase / tài liệu |
| :--- | :--- | :--- |
| **3.1. Mô tả nghiệp vụ và Yêu cầu hệ thống** | | |
| 3.1.1. Mô tả chi tiết các nhóm nghiệp vụ | Diễn giải luồng nghiệp vụ đầu vào → đầu ra cho 8 phân hệ khớp trực tiếp với bộ sơ đồ `UC01`–`UC08` (Xác thực & Hồ sơ, Tìm kiếm & Ứng tuyển, Phân tích Career Gap, Bóc tách & Tối ưu CV, Onboarding Công ty, Quản lý Tin tuyển dụng, Sàng lọc Ứng viên AI, Quản trị & Kiểm duyệt). *(Chèn bổ sung **Sitemap** và **User Flow** tại đây sau khi vẽ).* | `docs/SRS_CareerGap_AI_V2.md`, `src/app/api/**`, `src/lib/**` |
| 3.1.2. Yêu cầu chức năng và Yêu cầu phi chức năng | Tổng hợp 9 nhóm yêu cầu chức năng (`FR-01` → `FR-09`) theo từng vai trò và 5 nhóm yêu cầu phi chức năng (`NFR-01` → `NFR-05`: Bảo mật, Hiệu năng/Cache, Độ tin cậy/Fallback, UX/i18n/A11y, Khả năng kiểm thử). | `docs/SRS_CareerGap_AI_V2.md` (mục 2 & 4) |
| **3.2. Phân tích các loại thực thể dữ liệu** | Phân loại 14 thực thể thành 3 nhóm chuẩn theo mẫu: <br>• **Cơ bản (Master Data):** `SkillTag`, `SkillRubric`, `Article`, `ApiRateLimit` <br>• **Đối tượng ngoài (External Actors):** `User`, `Company` <br>• **Nghiệp vụ / Giao dịch (Transactional Data):** `Job`, `CareerGapAnalysis`, `JobApplication`, `CompanyJoinRequest`, `CompanyVerificationRequest`, `JobReport`, `AdminAuditLog`, `Feedback`. | `prisma/schema.prisma` |
| **3.3. Thiết kế Cơ sở dữ liệu** | | |
| 3.3.1. Mô hình thực thể – mối kết hợp (ERD) | Chèn sơ đồ ERD tổng thể thể hiện đầy đủ khóa chính, khóa ngoại và bản số (`1-1`, `1-N`). | `docs/diagrams/exports/01_ERD/ERD_CareerGap_AI.png`, `prisma/schema.prisma` |
| 3.3.2. Lược đồ quan hệ cơ sở dữ liệu | Liệt kê 14 lược đồ theo cú pháp `TEN_BANG(KhoaChinh, ThuocTinh1, ..., #KhoaNgoai)`. | `prisma/schema.prisma` |
| 3.3.3. Đặc tả chi tiết các bảng dữ liệu | 14 bảng Data Dictionary đầy đủ các cột: *Tên thuộc tính, Ý nghĩa, Kiểu dữ liệu, Độ dài/Mặc định, Ràng buộc (PK/FK/Unique/Index/Not Null)*. | `prisma/schema.prisma`, `docs/SRS_CareerGap_AI_V2.md` (mục 5.2) |
| **3.4. Thiết kế kiến trúc và Sơ đồ lớp (Class Diagram)** | Chèn Class Diagram và mô tả vai trò các lớp thực thể (14 models) cùng các lớp dịch vụ lõi/AI Engine (`AuthService`, `RateLimitService`, `JobModerationService`, `LlmClient`, `GapAnalyzerService`, `ScoringEngine`, `RecruiterScreenerService`, v.v.). | `docs/diagrams/exports/02_Class/Class_CareerGap_AI.png`, `prisma/schema.prisma`, `src/lib/*.ts` |
| **3.5. Phân tích hành vi hệ thống (UML)** | | |
| 3.5.1. Sơ đồ Use Case tổng quát và phân rã | Chèn 9 sơ đồ `UC00`–`UC08` (xem bảng mapping ở Phần 2). | `docs/diagrams/exports/03_UseCase/*.png` |
| 3.5.2. Đặc tả Use Case (Bảng mẫu chuẩn 12 trường) | Lập bảng đặc tả 12 trường chuẩn cho các Use Case trọng tâm khớp với `UC01`–`UC08` (Tên UC, Mã UC, Mô tả, Tác nhân, Mức ưu tiên, Kích hoạt, Tiên quyết, Hậu điều kiện, Luồng chính, Luồng thay thế, Luồng ngoại lệ, Quy tắc & Phi chức năng). | `docs/SRS_CareerGap_AI_V2.md` (mục 3), `src/app/api/**` |
| 3.5.3. Biểu đồ hoạt động (Activity Diagram) | Chèn 9 sơ đồ `ACT00`–`ACT08` (xem bảng mapping ở Phần 2). | `docs/diagrams/exports/04_Activity/*.png` |
| 3.5.4. Biểu đồ tuần tự (Sequence Diagram) | Chèn 9 sơ đồ `SEQ01`–`SEQ09` (xem bảng mapping ở Phần 2). | `docs/diagrams/exports/05_Sequence/*.png` |

---

### CHƯƠNG 4: TRIỂN KHAI VÀ KẾT QUẢ THỰC HIỆN
| Mục | Nội dung dự kiến | Nguồn ánh xạ codebase / tài liệu |
| :--- | :--- | :--- |
| **4.1. Mô hình cấu trúc hệ thống và Môi trường triển khai** | Cây thư mục dự án (`src/app`, `src/components`, `src/lib`, `prisma`, `scripts`, `tests`); thông số môi trường phát triển & triển khai cloud (Node.js, Next.js 15, Neon PostgreSQL, Vercel `vercel.json`, Render `render.yaml`, kiểm tra sức khỏe `/api/health`). | `package.json`, `vercel.json`, `render.yaml`, `docs/DEPLOY.md`, `src/app/api/health/route.ts` |
| **4.2. Kết quả giao diện và Chức năng hệ thống** | Trình bày **7 ảnh chụp màn hình đại diện** (danh sách chi tiết tại Phần 3) phân theo 4 nhóm đúng khung mẫu: <br>• **Nhóm 1 – Trang chủ, Đăng nhập & Phân quyền** <br>• **Nhóm 2 – Nghiệp vụ lõi (Ứng tuyển & Onboarding doanh nghiệp)** <br>• **Nhóm 3 – Trí tuệ nhân tạo & Tích hợp ngoài (Career Gap Studio, Sàng lọc AI)** <br>• **Nhóm 4 – Quản trị dữ liệu, Kiểm duyệt & Thống kê** | `src/app/**/page.tsx`, `src/components/*.tsx` |
| **4.3. Kiểm thử và Đánh giá hệ thống** | Phương pháp kiểm thử tự động (37 file test Vitest: unit, integration, API, E2E, security, perf, A11y), kiểm tra kiểu `tsc --noEmit`, kiểm thử chất lượng AI bằng Golden Dataset (`scripts/eval-ai.ts` & `tests/evals/golden-dataset.json`), kiểm thử thủ công theo kịch bản `TESTING_AND_DEMO_GUIDE.md`, và **Bảng 4.1: Tổng hợp Test Case tiêu biểu** (gồm Pass/Fail, dữ liệu đầu vào, bước thực hiện, kết quả mong đợi). *(Ghi chú: chạy lại `npm test` và `npm run typecheck` trước khi chốt số liệu báo cáo chính thức).* | `tests/*.test.ts`, `tests/evals/golden-dataset.json`, `src/lib/ai-eval.ts`, `scripts/eval-ai.ts`, `TESTING_AND_DEMO_GUIDE.md` |

---

### CHƯƠNG 5: KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN
| Mục | Nội dung dự kiến | Nguồn ánh xạ codebase / tài liệu |
| :--- | :--- | :--- |
| **5.1. Kết quả đạt được** | Về kiến trúc & kỹ thuật (full-stack modular, bảo mật đa lớp, deterministic scoring); về chức năng & sản phẩm (hoàn thiện luồng khép kín Candidate–Recruiter–Admin); về kỹ năng nhóm. | Toàn bộ codebase |
| **5.2. Hạn chế còn tồn tại** | Về tính năng/nghiệp vụ (email chưa tích hợp SMTP thương mại đầy đủ, chưa có thông báo/chat thời gian thực, chưa có thanh toán gói doanh nghiệp); về hiệu năng/triển khai (`ApiRateLimit` lưu PostgreSQL thay vì Redis, file giấy phép KD lưu dạng `Bytes` trong DB thay vì Object Storage, chưa kiểm thử chịu tải lớn, phụ thuộc quota LLM bên thứ ba). | `src/lib/mailer.ts`, `src/lib/rate-limit.ts`, `prisma/schema.prisma` (`CompanyVerificationRequest.documentData`) |
| **5.3. Hướng phát triển trong tương lai** | Mở rộng tính năng (phỏng vấn giả lập tương tác AI, gợi ý việc làm bằng vector embedding, thông báo real-time WebSocket/email); nâng cấp hạ tầng (Redis cho cache & rate limit, Object Storage S3/R2 cho tài liệu xác minh, CI/CD GitHub Actions tự động, giám sát observability). | `docs/DEPLOY.md`, `src/lib/llm-client.ts` |

---

### TÀI LIỆU THAM KHẢO & PHỤ LỤC
- **Tài liệu tham khảo** (chuẩn IEEE/APA): Next.js, React, TypeScript, Prisma ORM, PostgreSQL / Neon, Vercel AI SDK, Tailwind CSS, Zod, Vitest, OWASP Top 10 for LLM Applications.
- **Phụ lục A: Hướng dẫn cài đặt và chạy dự án** — ánh xạ từ `.env.example`, `package.json`, `docs/DEPLOY.md`, `TESTING_AND_DEMO_GUIDE.md` (yêu cầu môi trường, biến `.env`, lệnh `prisma db push`, `db:seed`, `dev`, `build`, `test`).
- **Phụ lục B: Bảng phân công công việc nhóm** — bảng mẫu sẵn (`STT | Họ và tên – MSSV | Vai trò | Nhiệm vụ phụ trách chính | Mức độ hoàn thành`) để điền thông tin nhóm.

---

## 2. Bảng mapping toàn bộ file ảnh trong `docs/diagrams/exports/`

> **Lưu ý đồng bộ tài liệu:** Thư mục `docs/diagrams/exports/` hiện chứa **29 file ảnh PNG** (1 ERD, 1 Class, 9 Use Case, 9 Activity, 9 Sequence), nhiều hơn và đặt tên khác so với mô tả cũ trong `docs/diagrams/README.md` (ghi 23 sơ đồ). Khi viết báo cáo chính thức cần dùng **tên file và phạm vi của 29 ảnh thực tế dưới đây**.

### 2.1. Danh sách 29 ảnh hiện có & Vị trí chèn dự kiến

| STT | Đường dẫn file (`docs/diagrams/exports/...`) | Mục chèn trong báo cáo | Số hiệu hình dự kiến | Mô tả / Tiêu đề hình |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `01_ERD/ERD_CareerGap_AI.png` | `3.3.1` | Hình 3.1 | Sơ đồ thực thể – mối kết hợp (ERD) hệ thống CareerGap AI |
| 2 | `02_Class/Class_CareerGap_AI.png` | `3.4` | Hình 3.2 | Sơ đồ lớp (Class Diagram) tổng thể hệ thống CareerGap AI |
| 3 | `03_UseCase/UC00_TongQuat.png` | `3.5.1` | Hình 3.3 | Sơ đồ Use Case tổng quát hệ thống CareerGap AI |
| 4 | `03_UseCase/UC01_XacThucVaHoSo.png` | `3.5.1` | Hình 3.4 | Sơ đồ Use Case phân rã — Xác thực và Hồ sơ người dùng |
| 5 | `03_UseCase/UC02_TimKiemVaUngTuyen.png` | `3.5.1` | Hình 3.5 | Sơ đồ Use Case phân rã — Tìm kiếm việc làm và Ứng tuyển |
| 6 | `03_UseCase/UC03_PhanTichCareerGap.png` | `3.5.1` | Hình 3.6 | Sơ đồ Use Case phân rã — Phân tích Career Gap AI |
| 7 | `03_UseCase/UC04_BocTachVaToiUuCV.png` | `3.5.1` | Hình 3.7 | Sơ đồ Use Case phân rã — Bóc tách và Tối ưu CV |
| 8 | `03_UseCase/UC05_OnboardingCongTy.png` | `3.5.1` | Hình 3.8 | Sơ đồ Use Case phân rã — Onboarding và Xác minh doanh nghiệp |
| 9 | `03_UseCase/UC06_QuanLyTinTuyenDung.png` | `3.5.1` | Hình 3.9 | Sơ đồ Use Case phân rã — Quản lý tin tuyển dụng |
| 10 | `03_UseCase/UC07_SangLocUngVienAI.png` | `3.5.1` | Hình 3.10 | Sơ đồ Use Case phân rã — Sàng lọc ứng viên AI và Phỏng vấn |
| 11 | `03_UseCase/UC08_QuanTriVaKiemDuyet.png` | `3.5.1` | Hình 3.11 | Sơ đồ Use Case phân rã — Quản trị và Kiểm duyệt hệ thống |
| 12 | `04_Activity/ACT00_TongQuat.png` | `3.5.3` | Hình 3.12 | Biểu đồ hoạt động tổng quát hệ thống |
| 13 | `04_Activity/ACT01_XacThucVaHoSo.png` | `3.5.3` | Hình 3.13 | Biểu đồ hoạt động — Xác thực và Quản lý hồ sơ |
| 14 | `04_Activity/ACT02_TimKiemVaUngTuyen.png` | `3.5.3` | Hình 3.14 | Biểu đồ hoạt động — Tìm kiếm việc làm và Ứng tuyển |
| 15 | `04_Activity/ACT03_PhanTichCareerGap.png` | `3.5.3` | Hình 3.15 | Biểu đồ hoạt động — Phân tích Career Gap AI |
| 16 | `04_Activity/ACT04_BocTachVaToiUuCV.png` | `3.5.3` | Hình 3.16 | Biểu đồ hoạt động — Bóc tách và Tối ưu CV |
| 17 | `04_Activity/ACT05_OnboardingCongTy.png` | `3.5.3` | Hình 3.17 | Biểu đồ hoạt động — Onboarding và Xác minh công ty |
| 18 | `04_Activity/ACT06_QuanLyTinTuyenDung.png` | `3.5.3` | Hình 3.18 | Biểu đồ hoạt động — Quản lý tin tuyển dụng |
| 19 | `04_Activity/ACT07_SangLocUngVienAI.png` | `3.5.3` | Hình 3.19 | Biểu đồ hoạt động — Sàng lọc ứng viên AI |
| 20 | `04_Activity/ACT08_QuanTriVaKiemDuyet.png` | `3.5.3` | Hình 3.20 | Biểu đồ hoạt động — Quản trị và Kiểm duyệt |
| 21 | `05_Sequence/SEQ01_DangKyVaXacMinhEmail.png` | `3.5.4` | Hình 3.21 | Biểu đồ tuần tự — Đăng ký tài khoản và Xác minh email |
| 22 | `05_Sequence/SEQ02_PhanTichCareerGapAI.png` | `3.5.4` | Hình 3.22 | Biểu đồ tuần tự — Phân tích Career Gap AI (Cache, Rubric, Scoring) |
| 23 | `05_Sequence/SEQ03_UngTuyenViecLam.png` | `3.5.4` | Hình 3.23 | Biểu đồ tuần tự — Ứng tuyển việc làm và Bảo toàn điểm AI |
| 24 | `05_Sequence/SEQ04_DangTinVaKiemDuyetAI.png` | `3.5.4` | Hình 3.24 | Biểu đồ tuần tự — Đăng tin tuyển dụng và Kiểm duyệt tự động 2 lớp |
| 25 | `05_Sequence/SEQ05_SangLocUngVienVaCauHoiPV.png` | `3.5.4` | Hình 3.25 | Biểu đồ tuần tự — Sàng lọc ứng viên hàng loạt và Sinh câu hỏi phỏng vấn |
| 26 | `05_Sequence/SEQ06_AdminDuyetXacMinhCongTy.png` | `3.5.4` | Hình 3.26 | Biểu đồ tuần tự — Admin duyệt hồ sơ xác minh doanh nghiệp |
| 27 | `05_Sequence/SEQ07_BocTachVaToiUuCV.png` | `3.5.4` | Hình 3.27 | Biểu đồ tuần tự — Bóc tách file CV và Tối ưu nội dung bằng AI |
| 28 | `05_Sequence/SEQ08_OnboardingCongTyVaGiaNhap.png` | `3.5.4` | Hình 3.28 | Biểu đồ tuần tự — Onboarding doanh nghiệp mới và Yêu cầu gia nhập |
| 29 | `05_Sequence/SEQ09_BaoCaoViPhamVaXuLyAdmin.png` | `3.5.4` | Hình 3.29 | Biểu đồ tuần tự — Báo cáo tin vi phạm và Xử lý của Admin |

### 2.2. Sơ đồ bổ sung đã vẽ và render thành PNG (Mermaid → PNG)
| STT | Loại sơ đồ | File nguồn Mermaid (`docs/diagrams/mermaid/...`) | File ảnh PNG đã xuất (`docs/diagrams/exports/06_Sitemap_UserFlow/...`) | Vị trí dự kiến chèn | Số hiệu hình dự kiến |
| :---: | :--- | :--- | :--- | :---: | :---: |
| 1 | **Sơ đồ Sitemap** | `Sitemap_CareerGap_AI.mmd` | `Sitemap_CareerGap_AI.png` | `3.1.1` hoặc `4.1` | Hình 3.0a |
| 2 | **Sơ đồ User Flow** | `UserFlow_CareerGap_AI.mmd` | `UserFlow_CareerGap_AI.png` | `3.1.1` | Hình 3.0b |
| 3 | **Sơ đồ Kiến trúc hệ thống & Triển khai** | `Architecture_CareerGap_AI.mmd` | `Architecture_CareerGap_AI.png` | `2.3.1` hoặc `4.1` | Hình 2.1 |

---

## 3. Danh sách 7 màn hình đại diện đã chụp ảnh (mục `4.2`, kích thước `1440×900`)

*(Chọn đúng 7 màn hình đại diện cho luồng nghiệp vụ chính và độ phức tạp kỹ thuật cao nhất; không chụp các màn hình phụ/CRUD trùng lặp. Toàn bộ ảnh lưu tại `docs/report/screenshots/`.)*

| STT | File ảnh (`docs/report/screenshots/...`) | Tên màn hình | Route & Component nguồn | Nhóm trong `4.2` | Luồng nghiệp vụ / Điểm kỹ thuật thể hiện trong ảnh |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `01_home_discovery_auth.png` | **Trang chủ & Khám phá việc làm IT** | `/` (`HeroSearch`, `Navbar`, `AuthModal`) | Nhóm 1 – Trang chủ, Đăng nhập & Phân quyền | Thanh tìm kiếm SEO/autocomplete kỹ năng đặc thù (`C#`, `.NET`, `C++`, `AI`), chuyển đổi song ngữ EN/VI, nút `Sign In` (hỗ trợ 1-Click Demo Candidate/Recruiter). |
| 2 | `02_job_detail_apply_integrity.png` | **Chi tiết việc làm & Modal Ứng tuyển bảo toàn điểm AI** | `/it-jobs/senior-ai-llm-engineer-naver` (`ApplyJobModal`) | Nhóm 2 – Nghiệp vụ lõi | Hiển thị chi tiết JD kèm modal nộp đơn minh họa cơ chế **AI Score Integrity** (`Attached AI Match Score: 55%` gắn với CV đã phân tích). |
| 3 | `03_career_gap_evidence_scoring.png` | **AI Career Gap Studio — Đánh giá Evidence-Gated & Rubric** | `/career-gap` (`CareerGapStudio` — vùng Input & Result) | Nhóm 3 – AI & Tích hợp ngoài | Ngữ cảnh lộ trình (`80h over 8 weeks`), quota (`14/15`), bảng **Skill Evidence & Rubric Breakdown** (`+180h gap`, trích dẫn bằng chứng từng kỹ năng từ CV). |
| 4 | `04_career_gap_roadmap_diff_rewrite.png` | **AI Career Gap Studio — Lộ trình, Checklist & AI CV Bullet Improver** | `/career-gap` (`CareerGapStudio` — vùng Roadmap & Rewrite) | Nhóm 3 – AI & Tích hợp ngoài | Lộ trình cá nhân hóa có checkbox lưu DB (`Phase 4: Capstone Project & Portfolio`) và **AI CV Bullet Improver (STAR / XYZ)** với khung so sánh *Before / After (DeepSeek AI)* + nút `+ Apply to CV` / `Copy`. |
| 5 | `05_recruiter_onboarding.png` | **Onboarding & Xác minh doanh nghiệp** | `/recruiter/onboarding` (`RecruiterOnboardingClient`) | Nhóm 2 – Nghiệp vụ lõi | Trạng thái xác minh doanh nghiệp **`Verified Employer`** (`CareerGap Sandbox Studio`) và nút chuyển tới Recruiter Portal. |
| 6 | `06_recruiter_ai_screening_interview.png` | **Recruiter Dashboard — Sàng lọc ứng viên AI & Câu hỏi phỏng vấn** | `/recruiter` (`RecruiterDashboard` — tab `Candidate Applications`) | Nhóm 3 – AI & Tích hợp ngoài | Bảng xếp hạng ứng viên bằng **Batch AI Screening** (`100% Strong Fit`, `20%`, `13%`), phân tích chi tiết `AI Match Breakdown` (DeepSeek AI) và **AI Interview Questions**. |
| 7 | `07_admin_control_panel.png` | **Admin Control Panel — Kiểm duyệt đa tầng & Thống kê** | `/admin/verifications` (`AdminVerificationsClient`) | Nhóm 4 – Quản trị & Thống kê | Thống kê tổng quan (`Users 7`, `Companies 10`, `Jobs Moderation 0`, `Pending Reports 0`), 4 tab quản trị (*Company Verifications*, *Job Moderation*, *Violation Reports*, *Users*) và hồ sơ xác minh doanh nghiệp kèm nút *Approve / Reject*. |

### Các màn hình phụ / CRUD trùng lặp đã chủ động loại bỏ
- `/it-jobs` (trùng lặp chức năng tìm kiếm/lọc với trang chủ `/` và chi tiết `/it-jobs/[slug]`).
- `/companies`, `/blog`, `/blog/[slug]` (màn hình hiển thị danh sách/nội dung tĩnh).
- `/profile`, `/my-applications`, `/verify-email` (form CRUD cá nhân, bảng danh sách đơn đơn giản và màn hình xác nhận token).
- Tab `Job Postings` của `/recruiter` (form CRUD tạo/sửa tin cơ bản — chỉ cần đề cập ngắn bằng lời hoặc dẫn chiếu `SEQ04_DangTinVaKiemDuyetAI.png`).
- Trang lỗi `404` (`not-found.tsx`) và `loading.tsx`.
