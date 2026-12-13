# CHƯƠNG 4: TRIỂN KHAI VÀ KẾT QUẢ THỰC HIỆN

## 4.1. Mô hình cấu trúc hệ thống và Môi trường triển khai

### Cấu trúc thư mục mã nguồn
Dự án CareerGap AI được tổ chức theo mô hình Modular Full-Stack Layered Architecture trên Next.js 15 App Router, gồm tầng giao diện, API, dịch vụ nghiệp vụ/AI Engine, dữ liệu và bộ kiểm thử tự động:

```text
CareerGap AI/
├── prisma/
│   ├── schema.prisma              # Lược đồ 14 models PostgreSQL (pooled + direct URL)
│   ├── seed.ts                    # Khởi tạo tài khoản mẫu, công ty, job, tags, blog, rubrics
│   └── migrations/
│       └── 20261206000000_init/   # Migration SQL khởi tạo CSDL
├── public/                        # Tài nguyên tĩnh (brand-logo.jpg)
├── scripts/
│   ├── eval-ai.ts                 # CLI đánh giá chất lượng AI trên Golden Dataset
│   ├── generate_mdj.py            # Sinh tự động mô hình StarUML (.mdj)
│   └── export_diagrams.py         # Xuất ảnh sơ đồ UML & ERD
├── src/
│   ├── app/                       # 13 trang App Router + 44 API Route Handlers
│   │   ├── page.tsx               # Trang chủ (/)
│   │   ├── it-jobs/               # Danh sách (/it-jobs) & chi tiết (/it-jobs/[slug])
│   │   ├── companies/             # Danh sách doanh nghiệp (/companies)
│   │   ├── blog/                  # Blog song ngữ (/blog & /blog/[slug])
│   │   ├── verify-email/          # Xác minh email token (/verify-email)
│   │   ├── career-gap/            # AI Career Gap Studio (/career-gap)
│   │   ├── profile/               # Hồ sơ & kỹ năng cá nhân (/profile)
│   │   ├── my-applications/       # Theo dõi đơn ứng tuyển (/my-applications)
│   │   ├── recruiter/             # Dashboard (/recruiter) & Onboarding (/recruiter/onboarding)
│   │   ├── admin/verifications/   # Admin Control Panel (/admin/verifications)
│   │   └── api/                   # 44 RESTful Route Handlers
│   │       ├── auth/              # login, register, demo, verify-email, resend-verification
│   │       ├── jobs/              # GET /api/jobs, POST /api/jobs/[slug]/report
│   │       ├── career-gap/        # analyze, parse-cv, parse-jd, rewrite-cv, history
│   │       ├── cv/                # parse-file, parse-pdf
│   │       ├── applications/      # POST /api/applications, GET /api/applications/mine
│   │       ├── profile/           # GET/PATCH /api/profile
│   │       ├── recruiter/         # onboarding, join-requests, jobs, screen, interview-questions
│   │       ├── admin/             # stats, verifications, companies, jobs, reports, users
│   │       ├── companies/         # GET /api/companies
│   │       ├── v1/tags/populars/  # Gợi ý thẻ kỹ năng phổ biến
│   │       ├── feedback/          # POST /api/feedback
│   │       └── health/            # GET /api/health (kiểm tra DB & provider AI)
│   ├── components/                # 16 UI Components (Navbar, AuthModal, CareerGapStudio, ...)
│   └── lib/                       # 26 module lõi (auth, db, llm-client, scoring-engine, ...)
├── tests/
│   ├── *.test.ts                  # 37 tệp kiểm thử Vitest
│   └── evals/golden-dataset.json  # Tập 18 kịch bản chuẩn đánh giá AI
├── docs/
│   ├── diagrams/                  # Mã nguồn StarUML/Mermaid & 32 ảnh PNG đã xuất
│   ├── report/                    # Dàn ý, báo cáo từng chương & 7 ảnh chụp màn hình
│   ├── DEPLOY.md                  # Hướng dẫn triển khai Neon + Vercel / Render
│   └── SRS_CareerGap_AI_V2.md     # Đặc tả yêu cầu phần mềm
├── next.config.ts                 # Security Headers & serverExternalPackages
├── vercel.json                    # Cấu hình build/header triển khai Vercel
├── render.yaml                    # Blueprint triển khai Render Node.js
├── vitest.config.ts               # Cấu hình trình chạy kiểm thử Vitest
└── package.json                   # Phụ thuộc & scripts npm
```

### Môi trường cài đặt và triển khai
Thông số môi trường chạy cục bộ và cấu hình triển khai đám mây theo `docs/DEPLOY.md`, `vercel.json` và `render.yaml`:

**Bảng 4.1: Thông số môi trường phát triển, kiểm thử và triển khai**

| Thành phần | Thông số / Cấu hình thực tế |
| :--- | :--- |
| **Runtime & Ngôn ngữ** | Node.js `v24.16.0`, npm `11.13.0`, TypeScript `^5.9.3` |
| **Framework Web** | Next.js `^15.5.29` (App Router), React `^19.3.1`, Tailwind CSS `^4.3.5` |
| **Cơ sở dữ liệu** | Neon PostgreSQL serverless (`DATABASE_URL` pooled runtime, `DIRECT_URL` direct migrations), Prisma ORM `^6.19.3` |
| **Nhà cung cấp AI** | Vercel AI SDK `^4.3.19`, ưu tiên `DEEPSEEK_API_KEY` → `GEMINI_API_KEY` → `OPENAI_API_KEY` → Smart Mock Fallback |
| **Triển khai Vercel** | `vercel.json`: `framework: "nextjs"`, `buildCommand: "prisma generate && next build"`, tắt cache cho `/api/health` |
| **Triển khai Render** | `render.yaml`: dịch vụ web Node.js, region `singapore`, `healthCheckPath: /api/health` |
| **Giám sát sức khỏe** | `GET /api/health` thực thi `SELECT 1` trên DB, trả HTTP `200` (`status: "ok"`) hoặc `503` (`degraded`), tự ẩn URI kết nối DB nếu lỗi và gắn `Cache-Control: no-store, max-age=0` |

## 4.2. Kết quả giao diện và Chức năng hệ thống

Các ảnh chụp màn hình được lấy từ hệ thống chạy tại `http://localhost:3000` (kết nối Neon PostgreSQL và nhà cung cấp AI `deepseek`) ở kích thước `1440×900`.

### Nhóm 1 – Trang chủ, Đăng nhập & Phân quyền

![Hình 4.1: Giao diện Trang chủ và Khám phá việc làm IT](./screenshots/01_home_discovery_auth.png)

*Hình 4.1: Giao diện Trang chủ và Khám phá việc làm IT (`/`)*

Trang chủ hiển thị số lượng việc làm công khai đồng bộ từ CSDL (*15 IT Jobs*, chỉ tính bản ghi `isActive = true` và `moderationStatus = "approved"`), thanh tìm kiếm tích hợp lọc thành phố và tự động gợi ý từ khóa, các chip kỹ năng đặc thù chuẩn hóa SEO (`AI`, `C#`, `.NET`, `C++`, `SQL`, `AWS`...), cùng nút chuyển đổi song ngữ `EN | VI` (cookie `vi_locale`) và nút `Sign In` mở modal xác thực hỗ trợ đăng nhập thường hoặc 1-Click Demo Candidate / Recruiter.

### Nhóm 2 – Nghiệp vụ lõi (Ứng tuyển & Onboarding doanh nghiệp)

![Hình 4.2: Chi tiết việc làm và Modal Ứng tuyển bảo toàn điểm AI](./screenshots/02_job_detail_apply_integrity.png)

*Hình 4.2: Chi tiết việc làm và Modal Ứng tuyển (`ApplyJobModal`) tại `/it-jobs/senior-ai-llm-engineer-naver`*

Modal ứng tuyển tự động điền CV và gắn huy hiệu **`Attached AI Match Score: 55%`** từ bản phân tích Career Gap gần nhất của đúng ứng viên và đúng tin tuyển dụng đó. Cơ chế AI Score Integrity gỡ bỏ liên kết `analysisId` và điểm AI cũ ngay khi ứng viên sửa nội dung CV trên giao diện hoặc qua API `POST /api/applications`.

![Hình 4.3: Màn hình Onboarding và Xác minh doanh nghiệp](./screenshots/05_recruiter_onboarding.png)

*Hình 4.3: Màn hình Onboarding và Xác minh doanh nghiệp (`/recruiter/onboarding`)*

Giao diện hiển thị trạng thái xác minh **`Verified Employer`** đối với doanh nghiệp *CareerGap Sandbox Studio* của tài khoản nhà tuyển dụng mẫu, kèm nút điều hướng thẳng sang Recruiter Portal. Với nhà tuyển dụng mới chưa gắn công ty, màn hình này tiếp nhận khai báo Mã số thuế (`taxCode`) để phân nhánh gửi `CompanyJoinRequest` hoặc tạo `Company` mới kèm tải lên giấy phép kinh doanh (`CompanyVerificationRequest`).

### Nhóm 3 – Trí tuệ nhân tạo & Tích hợp ngoài (Career Gap Studio & Sàng lọc AI)

![Hình 4.4: AI Career Gap Studio — Đánh giá Evidence-Gated & Rubric Breakdown](./screenshots/03_career_gap_evidence_scoring.png)

*Hình 4.4: AI Career Gap Studio: Ngữ cảnh lộ trình và bảng bằng chứng kỹ năng (`/career-gap`)*

Bên trái là bảng chọn kỹ năng hiện tại, cấu hình Roadmap Context (`Budget: 80h over 8 weeks`, `10h/week`, `8w`, loại công ty `Product`) và bộ đếm hạn mức hàng ngày (`14/15 analyses left today`). Bên phải là bảng Skill Evidence & Rubric Breakdown (`+180h gap` trên 5 kỹ năng) hiển thị rõ cấp độ hiện tại/yêu cầu (`AI 1/4`, `Python 1/4`, `TypeScript 4/4`, `Docker 3/4`, `Kubernetes 2/4`), số giờ cần bù và trích dẫn trực tiếp từng câu bằng chứng từ CV để ngăn chấm điểm không có cơ sở.

![Hình 4.5: AI Career Gap Studio — Lộ trình cá nhân hóa và AI CV Bullet Improver](./screenshots/04_career_gap_roadmap_diff_rewrite.png)

*Hình 4.5: AI Career Gap Studio: Lộ trình học tập và viết lại bullet CV chuẩn STAR/XYZ (`/career-gap`)*

Khu vực phía trên trình bày từng giai đoạn lộ trình học tập (*Phase 4: Capstone Project & Portfolio*) kèm checklist tương tác lưu bền vững về DB (`PATCH /api/career-gap/history/[id]`) và tài nguyên học tập gợi ý. Khu vực phía dưới là AI CV Bullet Improver (STAR / XYZ) sử dụng DeepSeek AI, đối chiếu trực quan *BEFORE* (câu mô tả mơ hồ) với *AFTER* (đề xuất định lượng có thể nhấn `+ Apply to CV` hoặc `Copy`) kèm giải thích lý do cải thiện.

![Hình 4.6: Recruiter Dashboard — Sàng lọc ứng viên AI hàng loạt và Câu hỏi phỏng vấn](./screenshots/06_recruiter_ai_screening_interview.png)

*Hình 4.6: Recruiter Dashboard: Tab `Candidate Applications` (`/recruiter`)*

Nhà tuyển dụng xem danh sách ứng viên đã được Batch AI Screening xếp hạng tự động kèm nhãn màu trực quan (*Tran Minh Quan `100% AI` Strong Fit*, *Le Thi Mai `20% AI`*, *Pham Van Duc `13% AI`*). Khung bên phải hiển thị phân tích `AI Match Breakdown` theo góc nhìn tuyển dụng (nêu rõ điểm mạnh, rủi ro chưa có bằng chứng sâu và trọng tâm cần kiểm tra) cùng bộ AI Interview Questions (gắn nhãn mức độ *Deep-Dive*) được cá nhân hóa đúng theo lỗ hổng của ứng viên.

### Nhóm 4 – Quản trị dữ liệu, Kiểm duyệt & Thống kê

![Hình 4.7: Admin Control Panel — Thống kê tổng quan và 4 tab kiểm duyệt](./screenshots/07_admin_control_panel.png)

*Hình 4.7: Admin Control Panel (`/admin/verifications`)*

Giao diện quản trị dành cho `role = "admin"` hiển thị 4 thẻ thống kê tổng quan từ `GET /api/admin/stats` (*Users: 7*, *Companies: 10*, *Jobs Moderation: 0*, *Pending Reports: 0*), 4 tab nghiệp vụ (*Company Verifications*, *Job Moderation*, *Violation Reports*, *Users*) và danh sách hồ sơ xác minh doanh nghiệp kèm MST, địa chỉ, tệp đính kèm GPKD và nút thao tác *Approve / Reject*.

## 4.3. Kiểm thử và Đánh giá hệ thống

### 1. Kiểm tra kiểu tĩnh (TypeScript Typecheck)
Thực thi lệnh `npm run typecheck` (`tsc --noEmit`) trên toàn bộ dự án:
- **Kết quả:** Thoát mã `0`, **0 lỗi kiểu dữ liệu**.

### 2. Đánh giá chất lượng AI trên Golden Dataset (`scripts/eval-ai.ts`)
Hệ thống được kiểm chứng bằng bộ **18 kịch bản chuẩn** tại `tests/evals/golden-dataset.json` bao gồm các trường hợp song ngữ Anh – Việt, chênh lệch cấp bậc (`junior-to-senior-rubric`), câu phủ định (`negation-en`, `negation-vi`), chống chèn lệnh độc hại (`prompt-injection-resistance`, `prompt-injection-vi`) và chống nhận diện nhầm (`system-design-no-false-positive`). Kết quả thực thi `npx tsx scripts/eval-ai.ts --mock`:

**Bảng 4.2: Kết quả đánh giá AI Golden Dataset (chế độ Mock tất định)**

| Chỉ số đánh giá | Kết quả thực tế | Ý nghĩa kỹ thuật |
| :--- | :---: | :--- |
| **Pass Rate** | **18 / 18 (100%)** | Toàn bộ 18 kịch bản nằm trong khoảng điểm kỳ vọng. |
| **Evidence Grounding** | **100%** | Không có kỹ năng nào được chấm điểm > 0 mà thiếu bằng chứng hợp lệ. |
| **Score Calibration MAE** | **3.5** | Sai số  trung bình giữa điểm tính toán và điểm mục tiêu rất thấp. |
| **Avg Latency** | **0.6 ms** | Thời gian phản hồi trung bình của Smart Mock Fallback gần như tức thì. |

### 3. Kiểm thử tự động với Vitest (`37` tệp, `227` test cases)
Dự án sở hữu **37 tệp kiểm thử tự động** (`tests/*.test.ts`) kiểm tra bảo mật, xác thực, parser CV/JD, scoring engine, kiểm duyệt 2 lớp, rate limit, phân trang, API routes, E2E Career Gap và accessibility:
- **Chạy tuần tự (`npx vitest run --no-file-parallelism`):** **37/37 tệp test PASS, 227/227 test cases PASS** (thời gian chạy `135.39s` khi kết nối trực tiếp Neon PostgreSQL từ xa).
- **Chạy song song mặc định (`npm test`):** Có **15/227** lỗi xung đột giao dịch `Transaction failed due to a write conflict or a deadlock` trên bảng `ApiRateLimit` do các test worker đồng thời `upsert` với mức cô lập `Serializable` trong `src/lib/rate-limit.ts`. Điều này cho thấy hạn chế của việc lưu rate limit trực tiếp trên PostgreSQL dưới tải ghi đồng thời; hướng nâng cấp lên Redis được đề xuất tại mục 5.3.

### 4. Tổng hợp Test Case chức năng tiêu biểu

**Bảng 4.3: Tổng hợp các Test Case chức năng và bảo mật tiêu biểu**

| Mã TC | Chức năng kiểm thử | Dữ liệu đầu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `TC-01` | Health Check hệ thống | Không | Gọi `GET /api/health` | HTTP `200`, `status: "ok"`, `database.connected: true`, `ai.activeProvider: "deepseek"` | **Pass** |
| `TC-02` | Đăng nhập 1-Click Demo Candidate | Vai trò `candidate` | Bấm `Sign In` → `1-Click Demo Candidate` | HTTP `200`, cấp cookie HTTP-only HMAC-SHA256, hiển thị *Nguyen Minh Khoa* | **Pass** |
| `TC-03` | Phân tích Career Gap (Evidence-Gated) | CV mẫu + job `senior-ai-llm-engineer-naver` | Vào `/career-gap` → `Load Sample Developer CV` → chọn job → `Analyze My Career Gap` | Trả về `55% Match`, bảng bằng chứng 5 kỹ năng (`+180h gap`), quota giảm còn `14/15` | **Pass** |
| `TC-04` | Cache 7 ngày & bảo vệ quota | Đầu vào trùng lặp ở `TC-03` | Giữ nguyên CV/JD/context, chạy lại phân tích | Trả về kết quả có nhãn `Cached`, không trừ thêm quota | **Pass** |
| `TC-05` | Chống chấm điểm ảo (0% Match) | CV trống + skill không liên quan + job AI/MLOps | Chọn job `mlops-ai-infrastructure-engineer-fpt`, nhấn phân tích | Trả về `0% Match`, toàn bộ kỹ năng yêu cầu ở bậc `0/N` | **Pass** |
| `TC-06` | Lưu checklist & tối ưu CV STAR/XYZ | Bản phân tích ở `TC-03` | Tick mục checklist trong Phase 4, xem khung `AI CV Bullet Improver` | Lưu `completedActions` về DB, sinh cặp *Before/After* kèm giải thích | **Pass** |
| `TC-07` | Ứng tuyển kèm AI Score Integrity | Bản phân tích `55%` gắn với CV gốc | Mở `ApplyJobModal` trên `/it-jobs/senior-ai-llm-engineer-naver` | Hiển thị badge `Attached AI Match Score: 55%`; gỡ badge nếu sửa nội dung CV | **Pass** |
| `TC-08` | Onboarding xác minh doanh nghiệp | Tài khoản Demo Recruiter | Truy cập `/recruiter/onboarding` | Hiển thị trạng thái `Verified Employer` (*CareerGap Sandbox Studio*) | **Pass** |
| `TC-09` | Batch AI Screening & Câu hỏi PV | Job *Full-Stack Engineer (Sandbox)* + 3 CV mẫu | Vào `/recruiter` → `Candidate Applications` → `AI Screen Unscored` → `Generate Questions` | Xếp hạng 3 ứng viên (`100%`, `20%`, `13%`), hiển thị `AI Match Breakdown` và câu hỏi *Deep-Dive* | **Pass** |
| `TC-10` | Kiểm duyệt tự động từ khóa nhạy cảm | Tin chứa `"đặt cọc"`, `"việc nhẹ lương cao"` | Tạo tin mới từ `POST /api/recruiter/jobs` | Gắn cờ `pending_moderation`, ẩn khỏi `/it-jobs` và trang chủ | **Pass** |
| `TC-11` | Admin Console & phân quyền | Tài khoản `admin@careergapai.vn` | Đăng nhập và mở `/admin/verifications` | Hiển thị thống kê tổng quan, 4 tab quản trị và hồ sơ xác minh doanh nghiệp | **Pass** |
| `TC-12` | Đánh giá AI Golden Dataset | `tests/evals/golden-dataset.json` (18 cases) | Chạy `npx tsx scripts/eval-ai.ts --mock` | Pass `18/18 (100%)`, Grounding `100%`, MAE `3.5` | **Pass** |

# CHƯƠNG 5: KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 5.1. Kết quả đạt được

### Về mặt kiến trúc và kỹ thuật
- Hoàn thiện kiến trúc Modular Full-Stack Layered Architecture trên Next.js 15 App Router và TypeScript, gồm 13 trang giao diện, 16 UI components, 44 API Route Handlers và 26 module dịch vụ độc lập.
- Thiết kế CSDL quan hệ chuẩn hóa trên PostgreSQL (Neon) với **14 models Prisma**, chỉ mục phức hợp và ràng buộc toàn vẹn tham chiếu rõ ràng.
- Triển khai các cơ chế bảo mật và ổn định thực tế: băm mật khẩu `scrypt` + `timingSafeEqual`, cookie phiên ký HMAC-SHA256, `redactPiiForLlm`, `wrapUntrustedContent` chống Prompt Injection, kiểm duyệt tin 2 lớp, chuỗi fallback đa nhà cung cấp AI và HTTP Security Headers.

### Về mặt chức năng và sản phẩm
- Hoàn thiện quy trình tuyển dụng IT hai chiều: khám phá việc làm chuẩn hóa SEO song ngữ EN/VI → phân tích **Career Gap Evidence-Gated** có lộ trình/checklist/rewrite CV/xuất `.md` → ứng tuyển bảo toàn điểm AI → onboarding MST và xác minh GPKD → đăng tin có kiểm duyệt 2 lớp → sàng lọc AI hàng loạt ≤20 CV và sinh câu hỏi phỏng vấn → quản trị kiểm duyệt có `AdminAuditLog`.
- Đạt 0 lỗi TypeScript và vượt qua 18/18 (100%) kịch bản đánh giá AI Golden Dataset (chế độ Mock tất định) với độ bám bằng chứng 100%.

### Về mặt kỹ năng nhóm
- Nâng cao năng lực thiết kế hệ thống full-stack hiện đại, làm chủ quy trình tích hợp LLM an toàn vào sản phẩm thực tế, mô hình hóa UML/ERD đồng bộ mã nguồn bằng script tự động (StarUML + Mermaid) và viết kiểm thử hồi quy đa tầng với Vitest.

## 5.2. Hạn chế còn tồn tại

### Hạn chế về tính năng và nghiệp vụ
- **Gửi email giao dịch:** `src/lib/mailer.ts` đã hỗ trợ Resend API nhưng chưa cấu hình tên miền SMTP chính thức; trong môi trường cục bộ hệ thống chỉ chạy chế độ mock (`previewUrl`).
- **Thiếu giao tiếp thời gian thực:** Chưa có WebSocket/thông báo đẩy hoặc khung chat trực tiếp giữa ứng viên và nhà tuyển dụng.
- **Chưa tích hợp thanh toán trực tuyến:** Chưa xây dựng gói dịch vụ doanh nghiệp hoặc quản lý hạn mức mua thêm lượt sàng lọc AI.

### Hạn chế về hiệu năng và triển khai
- **Giới hạn tần suất trên PostgreSQL:** Bảng `ApiRateLimit` sử dụng giao dịch `Serializable` trực tiếp trên PostgreSQL nên có thể xảy ra xung đột ghi (write conflict/deadlock) khi nhiều tác vụ đồng thời cập nhật cùng cửa sổ thời gian, điều đã được ghi nhận khi chạy song song 37 file test Vitest vào cùng DB Neon từ xa.
- **Lưu trữ chứng từ xác minh trong CSDL:** Tài liệu giấy phép kinh doanh (`CompanyVerificationRequest.documentData`) hiện lưu dạng `Bytes` trực tiếp trong PostgreSQL thay vì Object Storage chuyên dụng, có thể làm tăng kích thước backup DB khi số lượng doanh nghiệp tăng lớn.
- **Chưa kiểm thử chịu tải quy mô lớn:** Chưa thực hiện stress test/load test ở mức hàng nghìn người dùng đồng thời và vẫn phụ thuộc vào độ trễ/hạn mức API của nhà cung cấp LLM bên ngoài.

## 5.3. Hướng phát triển trong tương lai

### Mở rộng tính năng
- **Phỏng vấn giả lập tương tác AI (Mock Interview):** Cho phép ứng viên luyện tập trực tiếp theo bộ câu hỏi sinh từ lỗ hổng kỹ năng của chính mình và nhận phản hồi theo rubric.
- **Tìm kiếm và gợi ý việc làm bằng Vector Embedding:** Kết hợp PostgreSQL `pgvector` với điểm kỹ năng hiện có để đề xuất việc làm phù hợp theo ngữ nghĩa thay vì chỉ khớp từ khóa/slug.
- **Thông báo thời gian thực và Email sản xuất:** Tích hợp hệ thống thông báo trạng thái đơn ứng tuyển/kiểm duyệt theo thời gian thực và hoàn thiện gửi email Resend trên tên miền chính thức.
- **Gói dịch vụ doanh nghiệp:** Bổ sung thanh toán trực tuyến, quản lý hạn mức tin đăng và lượt sàng lọc AI theo tổ chức.

### Nâng cấp hạ tầng
- **Chuyển Rate Limit & Cache sang Redis (Upstash):** Loại bỏ hoàn toàn xung đột ghi `Serializable` trên PostgreSQL và giảm độ trễ kiểm tra hạn mức/cache dưới tải đồng thời cao.
- **Tách tệp nhị phân sang Object Storage (S3 / Cloudflare R2):** Chỉ lưu URL/metadata an toàn trong bảng `CompanyVerificationRequest` thay vì dữ liệu nhị phân `Bytes`.
- **Tự động hóa CI/CD & Giám sát:** Thiết lập GitHub Actions chạy `typecheck`, `vitest`, `eval-ai` trước khi deploy, kết hợp theo dõi độ trễ/lỗi LLM telemetry tập trung trên môi trường production.

# TÀI LIỆU THAM KHẢO

[1] Vercel, "Next.js 15 App Router Documentation", https://nextjs.org/docs (Truy cập tháng 12/2026).

[2] Meta Platforms, Inc., "React 19 Documentation", https://react.dev/ (Truy cập tháng 12/2026).

[3] Microsoft, "TypeScript Documentation", https://www.typescriptlang.org/docs/ (Truy cập tháng 12/2026).

[4] Prisma Data, Inc., "Prisma ORM Documentation", https://www.prisma.io/docs (Truy cập tháng 12/2026).

[5] PostgreSQL Global Development Group & Neon, "PostgreSQL & Neon Serverless Documentation", https://neon.tech/docs (Truy cập tháng 12/2026).

[6] Vercel, "Vercel AI SDK (`ai`) Documentation", https://sdk.vercel.ai/docs (Truy cập tháng 12/2026).

[7] Tailwind Labs, "Tailwind CSS v4 Documentation", https://tailwindcss.com/docs (Truy cập tháng 12/2026).

[8] Colin McDonnell, "Zod, TypeScript-first schema validation", https://zod.dev/ (Truy cập tháng 12/2026).

[9] Vitest Team, "Vitest Documentation", https://vitest.dev/ (Truy cập tháng 12/2026).

[10] OWASP Foundation, "OWASP Top 10 for Large Language Model Applications", https://owasp.org/www-project-top-10-for-large-language-model-applications/ (Truy cập tháng 12/2026).

[11] ITviec, "ITviec, Nền tảng tuyển dụng việc làm IT tại Việt Nam (Tham khảo bố cục giao diện và trải nghiệm tìm kiếm việc làm IT)", https://itviec.com/ (Truy cập tháng 12/2026).

# PHỤ LỤC

## Phụ lục A: Hướng dẫn cài đặt và chạy dự án

### 1. Yêu cầu môi trường
- Node.js `>= 20` (môi trường kiểm thử thực tế: `v24.16.0`), npm `>= 10`.
- Cơ sở dữ liệu PostgreSQL (khuyến nghị **Neon PostgreSQL** gồm cả URL pooled và direct).

### 2. Cấu hình biến môi trường (`.env`)
Sao chép tệp mẫu `.env.example` thành `.env` và điền các biến cần thiết:

```env
DATABASE_URL="postgresql://USER:PASSWORD@EP-POOLER.REGION.aws.neon.tech/neondb?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@EP-DIRECT.REGION.aws.neon.tech/neondb?sslmode=require"
SESSION_SECRET="<chuỗi-ngẫu-nhiên-32-bytes-hex>"

# Tùy chọn AI provider (ưu tiên: DeepSeek -> Gemini -> OpenAI -> Smart Mock Fallback)
DEEPSEEK_API_KEY=""
GEMINI_API_KEY=""
OPENAI_API_KEY=""

# Giới hạn phân tích hàng ngày & cờ bật đăng nhập Demo ở môi trường dev/demo
RATE_LIMIT_ANON_DAILY="5"
RATE_LIMIT_USER_DAILY="15"
ENABLE_DEMO_AUTH="true"
```

### 3. Lệnh khởi tạo CSDL, chạy ứng dụng và kiểm thử

```bash
# Cài đặt phụ thuộc
npm ci

# Đẩy lược đồ Prisma và nạp dữ liệu mẫu
npx prisma db push
npm run db:seed

# Khởi chạy môi trường phát triển tại http://localhost:3000
npm run dev

# Kiểm tra kiểu tĩnh, chạy kiểm thử và đánh giá AI Golden Dataset
npm run typecheck
npm test
npx tsx scripts/eval-ai.ts --mock
```

### 4. Tài khoản mẫu mặc định sau khi seed
- **Candidate (Demo):** `demo@careergapai.vn`, đăng nhập bằng nút **1-Click Demo Candidate** trong modal *Sign In*.
- **Recruiter (Sandbox):** `recruiter@careergapai.vn`, đăng nhập bằng nút **Demo Recruiter (Sandbox)**.
- **Admin:** `admin@careergapai.vn`, mật khẩu mặc định `AdminPass123!` (hoặc theo biến `SEED_ADMIN_PASSWORD`).

## Phụ lục B: Bảng phân công công việc nhóm

Nhóm điền họ tên, MSSV và tỷ lệ hoàn thành thực tế trước khi nộp báo cáo.

**Bảng PL.1: Phân công nhiệm vụ các thành viên trong nhóm**

| STT | Họ và tên – MSSV | Vai trò | Nhiệm vụ phụ trách chính | Mức độ hoàn thành |
| :---: | :--- | :--- | :--- | :---: |
| 1 | [Thành viên 1 – MSSV] | Trưởng nhóm / Backend & AI | Thiết kế kiến trúc, Prisma schema, REST API, Evidence-Gated Scoring, tích hợp LLM | 100% |
| 2 | [Thành viên 2 – MSSV] | Frontend / UI-UX | Xây dựng giao diện Next.js/Tailwind, i18n EN/VI, modal A11y, Career Gap Studio | 100% |
| 3 | [Thành viên 3 – MSSV] | Phân tích / Kiểm thử / Tài liệu | Vẽ sơ đồ UML/ERD/Sitemap/User Flow, chạy Vitest & Golden Dataset, viết báo cáo | 100% |
