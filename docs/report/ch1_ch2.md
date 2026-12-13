# CHƯƠNG 1: TỔNG QUAN DỰ ÁN

## 1.1. Khảo sát thực trạng và Đặt vấn đề

### Bối cảnh ngành và lĩnh vực
Thị trường tuyển dụng Công nghệ Thông tin (CNTT) tại Việt Nam phân hóa rõ theo từng vị trí như Full-Stack, Cloud/DevOps, AI/MLOps và Security, kéo theo yêu cầu đối chiếu kỹ năng ngày càng chi tiết. Sự phổ biến của các mô hình ngôn ngữ lớn (Large Language Models, LLM) cho phép tự động hóa khâu đọc hiểu văn bản phi cấu trúc gồm hồ sơ ứng viên (CV) và mô tả công việc (JD).

### Thực trạng và bất cập hiện tại
Quy trình tuyển dụng CNTT hiện tại còn bốn hạn chế chính:

1. Thiếu chuẩn hóa khi so khớp CV và JD: Ứng viên và nhà tuyển dụng thường đối chiếu kỹ năng bằng từ khóa bề mặt hoặc nhận định cảm tính, nên ứng viên khó xác định rõ kỹ năng còn yếu và lượng thời gian cần bổ sung cho vị trí mục tiêu.
2. Ảo giác điểm số (AI Hallucination) và gian lận điểm AI: Nhiều công cụ lấy điểm phù hợp (Match Score) trực tiếp từ LLM mà không kèm trích dẫn bằng chứng trong CV, dẫn đến chấm điểm cao cho kỹ năng chưa được chứng minh. Nếu hệ thống vẫn giữ nguyên điểm AI cũ sau khi ứng viên sửa nội dung CV, kết quả ứng tuyển sẽ thiếu trung thực.
3. Gánh nặng sàng lọc thủ công: Khi một tin tuyển dụng nhận nhiều hồ sơ, nhà tuyển dụng mất thời gian đọc từng CV, đối chiếu theo khung năng lực cấp bậc (Junior, Mid-Senior, Senior, Lead) và soạn câu hỏi phỏng vấn riêng.
4. Tin tuyển dụng lừa đảo và giả mạo doanh nghiệp: Nền tảng mở cần xác minh doanh nghiệp qua mã số thuế (MST), giấy phép kinh doanh (GPKD) và phát hiện các cụm từ lừa đảo bị cố ý lách ký tự như `"đ.ặt c.ọc"`, `"thu-phí"`, `"việc nhẹ lương cao"`.

### Đề xuất giải pháp
Đề tài xây dựng **CareerGap AI**, nền tảng tuyển dụng IT hai chiều tích hợp phân tích lỗ hổng kỹ năng (Career Gap Analysis) và sàng lọc ứng viên bằng AI. Hệ thống kết hợp khả năng đọc hiểu văn bản của LLM với thuật toán chấm điểm tất định dựa trên bằng chứng (Evidence-Gated Deterministic Scoring), bảo mật tương tác AI (Prompt Injection Guard, PII Redaction), cơ chế bảo toàn điểm AI khi ứng tuyển, kiểm duyệt tin hai lớp và nhật ký kiểm toán quản trị (`AdminAuditLog`).

## 1.2. Tính khả thi của bài toán

### Khả thi về mặt nghiệp vụ và vận hành
Hệ thống lưu sẵn bảng tiêu chí `SkillRubric` theo cặp `(roleFamily, level)` để ứng viên và nhà tuyển dụng dùng chung một thang năng lực (bậc 0–5 cho ứng viên, bậc 1–5 cho yêu cầu công việc). Ở phía doanh nghiệp, nhà tuyển dụng sàng lọc hàng loạt tối đa `MAX_SCREENING_BATCH_SIZE = 20` CV mỗi lượt, xếp hạng theo `matchScore` và sinh câu hỏi phỏng vấn bám vào lỗ hổng kỹ năng của từng hồ sơ. Cơ chế đối chiếu nội dung CV đã chuẩn hóa trước khi gắn `analysisId` ngăn việc tái sử dụng điểm AI cũ; xác minh MST và kiểm duyệt tin hai lớp làm tăng độ tin cậy dữ liệu trên sàn tuyển dụng.

### Khả thi về mặt kỹ thuật
Dự án sử dụng bộ công nghệ phổ biến, tài liệu đầy đủ: TypeScript `^5.9.3`, Next.js `^15.5.29` (App Router), React `^19.3.1`, Tailwind CSS `^4.3.5`, Prisma ORM `^6.19.3`, PostgreSQL (Neon Serverless) và Vercel AI SDK `^4.3.19`. Mã nguồn tổ chức phân lớp trong một kho lưu trữ thống nhất gồm 13 trang App Router, 16 UI components, 44 API Route Handlers và 26 module lõi trong `src/lib/`.

### Khả thi về mặt kinh tế và thời gian
Cơ chế cache 7 ngày theo mã băm SHA-256 (`inputHash`) kết hợp giới hạn tần suất (`ApiRateLimit`) giúp tránh gọi lặp API LLM khi đầu vào không đổi. Trong `src/lib/llm-client.ts`, hệ thống hỗ trợ chuỗi nhà cung cấp dự phòng (`DeepSeek → Gemini → OpenAI`) và tự chuyển sang Smart Mock Fallback khi thiếu API key hoặc ở môi trường kiểm thử. Dự án có sẵn cấu hình `vercel.json` và `render.yaml` tương thích tầng miễn phí của Neon PostgreSQL, Vercel và Render (chi tiết trong `docs/DEPLOY.md`).

## 1.3. Đối tượng nghiên cứu và Người dùng mục tiêu

### Các phân hệ chức năng của hệ thống
Mã nguồn `src/app/` chia thành 4 phân hệ giao diện theo quyền truy cập:

1. Phân hệ công khai và khám phá việc làm (Public Portal): trang chủ (`/`), danh sách việc làm IT (`/it-jobs`), chi tiết việc làm (`/it-jobs/[slug]`), danh sách doanh nghiệp (`/companies`), blog song ngữ EN/VI (`/blog`, `/blog/[slug]`) và xác minh email (`/verify-email`).
2. Phân hệ ứng viên (Candidate Portal): AI Career Gap Studio (`/career-gap`), hồ sơ và kỹ năng cá nhân (`/profile`) và theo dõi đơn ứng tuyển (`/my-applications`).
3. Phân hệ nhà tuyển dụng (Recruiter Portal): onboarding và xác minh doanh nghiệp (`/recruiter/onboarding`) và bảng điều khiển quản lý tin, sàng lọc AI, sinh câu hỏi phỏng vấn (`/recruiter`).
4. Phân hệ quản trị và kiểm duyệt (Admin Control Panel): trang `/admin/verifications` với 4 tab (*Company Verifications*, *Job Moderation*, *Violation Reports*, *Users*).

### Nhóm người dùng mục tiêu (Tác nhân hệ thống)
Bảng 1.1 tổng hợp 5 tác nhân đồng nhất giữa mã nguồn (`User.role`, `User.adminTier`) và đặc tả `docs/SRS_CareerGap_AI_V2.md`.

**Bảng 1.1: Danh sách các tác nhân (Actors) và quyền hạn trong hệ thống CareerGap AI**

| Mã Actor | Tác nhân | Định danh trong hệ thống | Vai trò và quyền hạn chính |
| :--- | :--- | :--- | :--- |
| `ACT-01` | Guest (Khách vãng lai) | Chưa đăng nhập (`sessionId` ẩn danh) | Tìm kiếm/lọc việc làm công khai, xem doanh nghiệp và blog EN/VI, gửi góp ý (`/api/feedback`), dùng thử phân tích Career Gap (giới hạn quota theo IP). |
| `ACT-02` | Candidate (Ứng viên) | `role = "candidate"` | Quản lý hồ sơ và kỹ năng cá nhân, đồng bộ kỹ năng sang Career Gap Studio, lưu lịch sử phân tích, cập nhật checklist lộ trình, viết lại CV, xuất `.md`, ứng tuyển (kèm kiểm tra toàn vẹn điểm AI), theo dõi đơn và báo cáo tin vi phạm. |
| `ACT-03` | Recruiter (Nhà tuyển dụng) | `role = "recruiter"` | Khai báo MST để tạo công ty mới hoặc gửi `CompanyJoinRequest`, tải lên giấy phép kinh doanh, đăng/sửa/đóng-mở tin tuyển dụng (có AI Auto-fill JD và kiểm duyệt tự động 2 lớp), sàng lọc hàng loạt tối đa 20 CV/lượt, sinh câu hỏi phỏng vấn và cập nhật trạng thái đơn. |
| `ACT-04` | Admin (Quản trị viên) | `role = "admin"`, `adminTier` (`"super_admin"` \| `"moderator"`) | Xem thống kê tổng quan, thẩm định hồ sơ xác minh doanh nghiệp, duyệt/từ chối/gỡ tin gắn cờ `pending_moderation`, xử lý báo cáo vi phạm (`dismiss`, `remove_job`, `warn_recruiter`, `suspend_recruiter`), quản lý người dùng và ghi nhật ký `AdminAuditLog`. |
| `ACT-05` | Hệ thống AI (AI Engine) | Vercel AI SDK + Smart Mock Fallback | Thực thi structured output cho parse CV/JD, đánh giá kỹ năng theo rubric, sinh lộ trình học tập, viết lại bullet CV (STAR/XYZ), sàng lọc ứng viên, sinh câu hỏi phỏng vấn và kiểm duyệt ngữ nghĩa tin tuyển dụng. |

## 1.4. Mục tiêu nghiên cứu

1. Backend và xử lý lõi AI: xây dựng 44 API Route Handlers theo chuẩn RESTful trên Next.js 15 App Router, kiểm tra dữ liệu đầu vào bằng Zod và phân quyền theo `role`, `adminTier`. Cài đặt quy trình phân tích Career Gap kết hợp LLM với thuật toán Evidence-Gated Deterministic Scoring (`src/lib/scoring-engine.ts`), đi kèm các lớp bảo mật `scrypt` + `timingSafeEqual`, cookie phiên HTTP-only ký `HMAC-SHA256`, `wrapUntrustedContent`, `redactPiiForLlm`, kiểm duyệt tin 2 lớp và rate limiting lưu DB.
2. Frontend và giao diện: hoàn thiện 13 trang giao diện và 16 components tái sử dụng bằng React 19 và Tailwind CSS v4, hỗ trợ song ngữ EN/VI qua cookie `vi_locale` và khả năng tiếp cận bàn phím/focus cho modal qua `src/lib/use-modal-a11y.ts`.
3. Cơ sở dữ liệu: thiết kế 14 thực thể quan hệ trên PostgreSQL quản lý bằng Prisma ORM (`prisma/schema.prisma`), có khóa chính, khóa ngoại, ràng buộc duy nhất (`@@unique`) và chỉ mục (`@@index`) cho truy vấn lọc, phân trang và kiểm soát rate limit.
4. Tích hợp và kiểm thử: đọc tệp CV đa định dạng (`unpdf`, `mammoth`, Vision Gemini/OpenAI cho ảnh/PDF scan), gửi email qua Resend API (kèm mock fallback), xuất lộ trình ra Markdown (`.md`), xây dựng 37 tệp kiểm thử Vitest (`tests/*.test.ts`) và bộ đánh giá AI trên Golden Dataset (`src/lib/ai-eval.ts`, `tests/evals/golden-dataset.json`).

## 1.5. Phạm vi và giới hạn đề tài

### Phạm vi đã hoàn thiện
- Khám phá việc làm IT công khai (`isActive = true`, `moderationStatus = "approved"`), tìm kiếm chuẩn hóa SEO (`seo-query.ts` giữ nguyên `C#`, `.NET`, `C++`, `AI`), gợi ý kỹ năng phổ biến (`/api/v1/tags/populars`), danh sách công ty và blog song ngữ.
- Xác thực tài khoản: đăng ký theo vai trò (`candidate`/`recruiter`), băm mật khẩu `scrypt`, xác minh email bằng token hash (`/verify-email`), đăng nhập, đăng nhập nhanh 1-Click Demo/Sandbox (`/api/auth/demo`), kiểm soát đình chỉ và xóa mềm.
- AI Career Gap Studio (`/career-gap`): trích xuất CV (PDF/DOCX/ảnh/text), parse CV và JD bằng AI, nạp `SkillRubric`, chấm điểm Evidence-Gated, cache 7 ngày theo `inputHash`, lộ trình theo `RoadmapContext` (giờ/tuần, số tuần, loại công ty), checklist lưu DB, so sánh Before/After (`gap-diff.ts`), viết lại bullet CV chuẩn STAR/XYZ (`cv-rewriter.ts`) và xuất Markdown (`.md`).
- Ứng tuyển việc làm (`POST /api/applications`): hỗ trợ `upsert` theo `[jobId, candidateId]` và cơ chế AI Score Integrity gỡ `analysisId`/`matchScore` khi ứng viên sửa CV.
- Onboarding doanh nghiệp (`/recruiter/onboarding`) phân nhánh theo MST (`CompanyJoinRequest` hoặc tạo công ty mới kèm tải GPKD), quản lý tin tuyển dụng có kiểm duyệt 2 lớp, sàng lọc hàng loạt tối đa 20 CV/lượt và sinh câu hỏi phỏng vấn (`/recruiter`).
- Quản trị (`/admin/verifications`): duyệt GPKD, kiểm duyệt tin gắn cờ, xử lý `JobReport`, quản lý tài khoản và ghi vết `AdminAuditLog`.

### Giới hạn hiện tại
- Dịch vụ gửi email: `src/lib/mailer.ts` đã gọi Resend API (`https://api.resend.com/emails`), nhưng khi thiếu `RESEND_API_KEY` ở môi trường cục bộ hệ thống chỉ chạy chế độ mock và trả về `previewUrl`.
- Chưa có giao tiếp thời gian thực (WebSocket): ứng dụng chưa có chat trực tiếp hay thông báo đẩy; dữ liệu cập nhật qua thao tác gọi REST API.
- Chưa có thanh toán trực tuyến: chưa hỗ trợ gói dịch vụ doanh nghiệp trả phí hoặc mua thêm hạn mức sàng lọc AI.
- Hạ tầng lưu trữ thử nghiệm: bảng `ApiRateLimit` lưu trực tiếp trên PostgreSQL thay vì Redis phân tán; tài liệu GPKD (`CompanyVerificationRequest.documentData`) lưu dạng nhị phân `Bytes` trong CSDL thay vì Object Storage (như S3/R2).
- Phụ thuộc dịch vụ LLM ngoài: ở chế độ gọi provider thật (DeepSeek, Gemini, OpenAI), chất lượng và độ trễ phụ thuộc vào hạn mức bên thứ ba; dự án chưa chạy kiểm thử chịu tải quy mô lớn.

## 1.6. Ý nghĩa khoa học và thực tiễn

### Ý nghĩa khoa học
Đề tài cài đặt mô hình chấm điểm lai (Hybrid AI + Deterministic Scoring): LLM đảm nhận trích xuất bằng chứng và đánh giá năng lực theo `SkillRubric`, còn tầng logic tất định (`computeDeterministicScore`) kiểm chứng bằng chứng, áp trọng số và tính `matchScore` cùng số giờ học bù. Cách tách bạch này hạn chế ảo giác điểm số thường gặp khi để LLM tự xuất điểm tổng hợp. Hệ thống cũng áp dụng các biện pháp bảo mật LLM (bọc dữ liệu không tin cậy chống Prompt Injection, ẩn PII trước khi gửi ra ngoài) và khung đánh giá tự động bằng Golden Dataset.

### Ý nghĩa thực tiễn
Ứng viên nhận được danh sách kỹ năng đã đạt, cần đào sâu và còn thiếu kèm trích dẫn trực tiếp từ CV, từ đó chỉnh sửa bullet CV theo chuẩn STAR/XYZ và theo dõi lộ trình phù hợp với quỹ thời gian cá nhân. Nhà tuyển dụng rút ngắn thời gian sàng lọc sơ bộ, có sẵn bộ câu hỏi phỏng vấn theo đúng lỗ hổng của từng ứng viên, còn quản trị viên kiểm soát rủi ro tin lừa đảo qua xác minh pháp nhân doanh nghiệp và kiểm duyệt tự động hai lớp.

## 1.7. Cấu trúc báo cáo

- Chương 1 trình bày đặt vấn đề, tính khả thi, đối tượng người dùng, mục tiêu, phạm vi và ý nghĩa đề tài CareerGap AI.
- Chương 2 giới thiệu ngôn ngữ, framework, CSDL/ORM, kiến trúc phân lớp, mẫu thiết kế, cơ chế bảo mật và công cụ phát triển.
- Chương 3 mô tả nghiệp vụ, yêu cầu chức năng/phi chức năng, phân tích 14 thực thể dữ liệu, ERD, lược đồ quan hệ, đặc tả bảng CSDL, Class Diagram, Sitemap, User Flow và các sơ đồ UML kèm đặc tả Use Case chuẩn.
- Chương 4 trình bày cấu trúc mã nguồn, môi trường triển khai, 7 màn hình đại diện và kết quả kiểm thử (typecheck, Vitest, Golden Dataset).
- Chương 5 tổng kết kết quả, nêu rõ các hạn chế còn tồn tại và đề xuất hướng nâng cấp.

# CHƯƠNG 2: CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ SỬ DỤNG

## 2.1. Ngôn ngữ lập trình và Framework

### 2.1.1. Ngôn ngữ lập trình chính: TypeScript (`^5.9.3`)
- Khái niệm: TypeScript là ngôn ngữ mã nguồn mở do Microsoft phát triển, bổ sung hệ thống kiểu tĩnh tùy chọn lên JavaScript và biên dịch về JavaScript chuẩn để chạy trên trình duyệt lẫn Node.js.
- Đặc điểm và ưu điểm: Phát hiện lỗi kiểu dữ liệu ngay khi biên dịch (`tsc --noEmit`), định nghĩa interface chặt chẽ cho dữ liệu API và JSON có cấu trúc, giúp tái cấu trúc mã nguồn an toàn hơn.
- Ứng dụng trong dự án: Toàn bộ codebase (`src/app/`, `src/components/`, `src/lib/`, `prisma/seed.ts`, `tests/`) dùng TypeScript cấu hình tại `tsconfig.json`. Kiểu dữ liệu được chia sẻ xuyên suốt từ Prisma schema, Zod validation đến đầu ra LLM và giao diện React.

### 2.1.2. Framework Backend và API: Next.js (`^15.5.29`, App Router)
- Khái niệm: Next.js là framework full-stack dựa trên React do Vercel phát triển, hỗ trợ SSR, React Server Components (RSC), định tuyến theo thư mục (App Router) và API Route Handlers (`route.ts`).
- Đặc điểm và ưu điểm: Hợp nhất Frontend và Backend trong một dự án, hỗ trợ SEO tốt nhờ RSC, cho phép gắn HTTP security headers ngay tại tầng framework và dễ triển khai trên Vercel hoặc Render.
- Ứng dụng trong dự án: Next.js 15 vận hành 13 trang giao diện và 44 API Route Handlers trong `src/app/api/**`. Tệp `next.config.ts` khai báo `serverExternalPackages: ["unpdf", "mammoth"]` để các thư viện xử lý tệp nhị phân hoạt động đúng trên Node.js và gắn 5 HTTP Security Headers cho mọi route (`/(.*)`).

### 2.1.3. Công nghệ Frontend: React (`^19.3.1`) và Tailwind CSS (`^4.3.5`)
- Khái niệm: React là thư viện xây dựng giao diện theo component (Meta duy trì); Tailwind CSS là framework CSS utility-first định kiểu trực tiếp bằng các lớp tiện ích.
- Đặc điểm và ưu điểm: React 19 tối ưu cập nhật DOM và phối hợp chặt với Server Components; Tailwind CSS v4 (qua `@tailwindcss/postcss`) giúp dựng giao diện responsive nhanh và tránh phát sinh CSS dư thừa.
- Ứng dụng trong dự án: Các màn hình tương tác như `CareerGapStudio.tsx`, `ApplyJobModal.tsx`, `RecruiterDashboard.tsx`, `AdminVerificationsClient.tsx` và `AuthModal.tsx` dùng Client Components, icon `lucide-react` và tiện ích ghép lớp `clsx`/`tailwind-merge`. Đa ngôn ngữ EN/VI được quản lý qua `src/components/LanguageProvider.tsx` và `src/lib/i18n.ts` (cookie `vi_locale`); modal hỗ trợ bàn phím và quản lý focus qua `src/lib/use-modal-a11y.ts`.

## 2.2. Hệ quản trị Cơ sở dữ liệu và ORM

### 2.2.1. Hệ quản trị CSDL: PostgreSQL (Neon Serverless)
- Khái niệm: PostgreSQL là hệ quản trị CSDL quan hệ mã nguồn mở tuân thủ ACID; Neon là nền tảng PostgreSQL serverless tách tầng tính toán và lưu trữ, hỗ trợ connection pooling.
- Đặc điểm và ưu điểm: Hỗ trợ khóa ngoại, ràng buộc duy nhất phức hợp (`UNIQUE`), chỉ mục B-Tree, kiểu nhị phân (`BYTEA`/`Bytes`) và thích nghi tốt với môi trường serverless không duy trì kết nối dài hạn.
- Ứng dụng trong dự án: `prisma/schema.prisma` cấu hình đồng thời hai chuỗi kết nối theo `docs/DEPLOY.md`: `DATABASE_URL` (pooled qua `-pooler` cho runtime) và `DIRECT_URL` (kết nối trực tiếp cho Prisma CLI khi push/migrate).

### 2.2.2. Thư viện ánh xạ dữ liệu (ORM): Prisma ORM (`^6.19.3`)
- Khái niệm: Prisma gồm Prisma Schema (định nghĩa mô hình dữ liệu), Prisma Migrate (quản lý thay đổi SQL) và Prisma Client (trình sinh truy vấn an toàn kiểu cho Node.js/TypeScript).
- Đặc điểm và ưu điểm: Sinh TypeScript types khớp trực tiếp với lược đồ CSDL, giảm lỗi SQL injection bằng truy vấn tham số hóa, lưu lịch sử migration rõ ràng và hỗ trợ `upsert`.
- Ứng dụng trong dự án: `prisma/schema.prisma` khai báo 14 models, migration gốc nằm tại `prisma/migrations/20261206000000_init/migration.sql` và dữ liệu mẫu được nạp qua `prisma/seed.ts`. Thực thể `PrismaClient` dùng chung theo mẫu Singleton trong `src/lib/db.ts`.

## 2.3. Kiến trúc phần mềm và Mẫu thiết kế

### 2.3.1. Mô hình kiến trúc hệ thống
CareerGap AI dùng kiến trúc phân lớp mô-đun (Modular Full-Stack Layered Architecture) trên Next.js 15 App Router với 4 tầng:
- Tầng Trình diễn (Presentation Layer): 13 trang App Router (`src/app/**/page.tsx`) và 16 components (`src/components/*.tsx`) đảm nhận kết xuất RSC/CSR, i18n EN/VI và tương tác người dùng.
- Tầng Giao tiếp API (API Layer): 44 RESTful Route Handlers (`src/app/api/**/route.ts`) xử lý HTTP request/response, validate Zod, kiểm tra quyền và gọi tầng dịch vụ.
- Tầng Dịch vụ Nghiệp vụ và AI Engine (Domain Services Layer): 26 module TypeScript trong `src/lib/*.ts` chứa logic xác thực, rate limit, kiểm duyệt 2 lớp, trích xuất CV, chấm điểm tất định, điều phối LLM và xuất báo cáo.
- Tầng Lưu trữ và Dịch vụ ngoài (Data & External Integration Layer): Neon PostgreSQL qua Prisma ORM, chuỗi LLM qua Vercel AI SDK và email qua Resend API.

![Hình 2.1: Sơ đồ Kiến trúc hệ thống và Triển khai nền tảng CareerGap AI](../diagrams/exports/06_Sitemap_UserFlow/Architecture_CareerGap_AI.png)

*Hình 2.1: Sơ đồ Kiến trúc hệ thống và Triển khai nền tảng CareerGap AI*

Mọi request HTTPS từ trình duyệt đi qua lớp HTTP Security Headers trước khi chạm tới tầng Presentation hoặc 44 API Route Handlers. Toàn bộ logic AI (ẩn PII, chống Prompt Injection, chấm điểm tất định) và kiểm soát truy cập DB được gom trong `src/lib/*`, nên việc thay đổi nhà cung cấp LLM không ảnh hưởng tới giao diện hay cấu trúc API.

### 2.3.2. Các mẫu thiết kế áp dụng (Design Patterns)
1. Singleton Pattern (`src/lib/db.ts`): duy trì một thực thể `PrismaClient` duy nhất trong môi trường phát triển (Hot Reload) để tránh tạo thừa kết nối tới PostgreSQL.
2. Chain-of-Responsibility / Fallback Strategy (`src/lib/llm-client.ts`, `src/lib/gap-analyzer.ts`): gọi tuần tự nhà cung cấp LLM theo thứ tự ưu tiên `DeepSeek → Gemini → OpenAI`. Khi thiếu khóa API, quá thời gian chờ hoặc lỗi mạng, hệ thống tự chuyển sang Smart Mock Fallback tất định.
3. Cache-Aside Pattern 7 ngày (`src/lib/rate-limit.ts`): `computeAnalysisInputHash` băm `SHA-256` toàn bộ đầu vào chuẩn hóa (CV, vai trò, cấp bậc, JD, kỹ năng, `RoadmapContext`, `locale`, nhà cung cấp). Nếu đã có `CareerGapAnalysis` khớp `inputHash` trong vòng 7 ngày, API trả ngay kết quả cũ và không trừ quota.
4. Evidence-Gated Deterministic Scoring (`src/lib/scoring-engine.ts`): LLM trả về đánh giá từng kỹ năng, sau đó hàm tất định chuẩn hóa bậc `requiredLevel` (`1..5`), `candidateLevel` (`0..5`) với trọng số `must_have = 1.0` và `nice_to_have = 0.4`. Điểm phù hợp được tính theo công thức:
   $$\text{matchScore} = \text{round}\left(\frac{\sum w_i \cdot \min(c_i, r_i) / r_i}{\sum w_i} \times 100\right)$$
   Khi `candidateLevel == 0`, hàm cưỡng bức đặt `evidenceQuote = null` để chặn ảo giác bằng chứng. Số giờ học bù `estimatedGapHours` nhận giá trị `0` (khi đạt), trong khoảng `4–60` giờ (khi yếu) hoặc `8–60` giờ (khi thiếu).
5. Upsert & AI Score Integrity Guard (`src/app/api/applications/route.ts`): thao tác `upsert` trên khóa duy nhất `[jobId, candidateId]` cho phép cập nhật đơn đã nộp. Trước khi gắn điểm, server so sánh `cvText` đã chuẩn hóa khoảng trắng với bản ghi `CareerGapAnalysis` gốc; nếu khác nhau, `analysisId` và `matchScore` bị đặt về `null`.
6. Two-Layer Content Moderation (`src/lib/job-moderation.ts`): lớp 1 quét 14 cụm từ khóa lừa đảo tiếng Việt và tiếng Anh đã chuẩn hóa chống lách ký tự (bỏ `.`, `*`, `~`, `\`, đổi `-`, `_`, `/`, `|` giữa các chữ cái); lớp 2 (chỉ chạy khi lớp 1 sạch và có API key) gọi AI đánh giá ngữ nghĩa rủi ro lừa đảo với timeout `4000 ms` theo cơ chế fail-open.
7. Soft Delete & Audit Logging (`prisma/schema.prisma`): tài khoản người dùng xóa mềm qua cột `deletedAt`; mọi quyết định quản trị đều được ghi lại trong `AdminAuditLog`.

## 2.4. Giao thức, Kỹ thuật giao tiếp và Bảo mật

### 2.4.1. Chuẩn giao tiếp API (RESTful API)
Toàn bộ 44 Route Handlers trong `src/app/api/**` hoạt động phi trạng thái (stateless), trao đổi JSON (trừ các endpoint tải tệp dùng `multipart/form-data`). Các phương thức HTTP dùng đúng ngữ nghĩa: `GET` (truy vấn), `POST` (tạo mới hoặc chạy tác vụ AI), `PATCH` (cập nhật một phần), `DELETE` (xóa bản ghi lịch sử hoặc đăng xuất). Dữ liệu đầu vào được kiểm tra bằng Zod (`^3.25.76`) trước khi đi xuống tầng dịch vụ; API trả về các mã trạng thái chuẩn (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `429`, `500`). Tìm kiếm và phân trang dùng bộ hàm chuẩn hóa SEO tại `src/lib/seo-query.ts` (giữ nguyên `C#`, `.NET`, `C++`) và `src/lib/job-filters.ts`.

### 2.4.2. Cơ chế xác thực, phân quyền và bảo mật
- Băm mật khẩu (`src/lib/auth.ts`): dùng `scrypt` của Node.js `crypto` với salt ngẫu nhiên 16 byte và độ dài khóa 64 byte (lưu dạng `salt:hash`); đối chiếu bằng `timingSafeEqual` để chống timing attack.
- Phiên đăng nhập bằng cookie có chữ ký: cookie HTTP-only ký HMAC-SHA256 thời hạn 30 ngày (`SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30`). Ở môi trường sản xuất (`NODE_ENV === "production"`), biến `SESSION_SECRET` là bắt buộc.
- Xác minh email: token ngẫu nhiên chỉ lưu bản băm trong `User.emailVerifyTokenHash` kèm thời hạn `emailVerifyExpiresAt`.
- Phân quyền RBAC: kiểm tra `role` (`candidate`, `recruiter`, `admin`), `accountStatus`, `deletedAt` và `adminTier` (`super_admin` | `moderator`) ở từng API route.
- Bảo mật tương tác LLM (`src/lib/llm-client.ts`): hàm `redactPiiForLlm` che email (`[REDACTED_EMAIL]`), số điện thoại (`[REDACTED_PHONE]`) và đường dẫn cá nhân (`linkedin.com/in`, `facebook.com`, `zalo.me` thành `[REDACTED_URL]`) trước khi gửi CV ra ngoài. Hàm `wrapUntrustedContent` kèm `PROMPT_INJECTION_GUARD` cắt ngắn dữ liệu, bọc trong thẻ XML `<untrusted_cv>`, `<untrusted_jd>`, `<untrusted_job_posting>`, `<untrusted_summary>` và vô hiệu hóa thẻ đóng giả mạo bên trong.
- Giới hạn tần suất (`src/lib/rate-limit.ts`): trích xuất IP theo header hạ tầng (`x-vercel-forwarded-for`, `cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`), băm `SHA-256` (`hashIp`) và lưu bộ đếm theo khung thời gian trong bảng `ApiRateLimit`.
- HTTP Security Headers (`next.config.ts`): gắn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` và `Strict-Transport-Security: max-age=31536000; includeSubDomains`.

### 2.4.3. Kỹ thuật xử lý bất đồng bộ và tối ưu trạng thái
Dự án hiện không sử dụng WebSocket hay SignalR. Độ ổn định và tốc độ phản hồi được đảm bảo qua ba cơ chế: kiểm soát timeout cho LLM bằng `AbortSignal` (`15.000 ms` mỗi provider, tổng deadline `22.000 ms`, `maxRetries: 0`) kèm log có cấu trúc `[ai-telemetry]`; phục vụ tức thì các đầu vào trùng lặp từ cache 7 ngày trong `CareerGapAnalysis`; và lưu bền vững trạng thái checklist lộ trình (`completedActions` dạng `"<milestoneIdx>-<actionIdx>"`) qua `PATCH /api/career-gap/history/[id]`. Ngôn ngữ hiển thị được đọc từ cookie `vi_locale` ngay ở Server Component.

## 2.5. Dịch vụ tích hợp và Thư viện hỗ trợ

- Vercel AI SDK (`ai ^4.3.19`): gọi `generateObject` với `@ai-sdk/google` (Gemini) và `@ai-sdk/openai` (OpenAI và API tương thích DeepSeek `deepseek-chat`), ép đầu ra JSON khớp schema Zod.
- Trích xuất tài liệu CV (`src/lib/cv-file-extractor.ts`): nhận tệp tối đa 5 MB (`MAX_CV_FILE_BYTES`), cắt gọn tối đa 20.000 ký tự (`MAX_CV_TEXT_CHARS`) và kiểm tra chữ ký định dạng (magic bytes). Tệp PDF đọc bằng `unpdf ^2.2.3` (phát hiện PDF có mật khẩu và PDF scan dưới 30 ký tự) kèm fallback phía client (`src/lib/pdf-client-fallback.ts`); DOCX đọc bằng `mammoth ^1.13.1`; ảnh hoặc PDF scan có thể dùng OCR qua Vision Gemini hoặc Vision OpenAI khi có API key.
- Email giao dịch (`src/lib/mailer.ts`): gửi qua Resend API (`https://api.resend.com/emails`) khi có `RESEND_API_KEY`, tự chuyển sang chế độ mock kèm `previewUrl` ở môi trường phát triển hoặc kiểm thử.
- Tiện ích lộ trình và so sánh: xuất báo cáo Markdown (`.md`) kèm trạng thái checklist `[x]`/`[ ]` tại `src/lib/roadmap-export.ts`; tính khác biệt giữa hai lần phân tích cùng vị trí tại `src/lib/gap-diff.ts`.
- Kiểm tra dữ liệu và đánh giá AI: dùng `zod ^3.25.76` cho schema runtime, `vitest ^3.2.7` cho 37 tệp test (`tests/*.test.ts`), và bộ đánh giá AI (`src/lib/ai-eval.ts`, `scripts/eval-ai.ts`) đối chiếu với `tests/evals/golden-dataset.json` theo các chỉ số `passRate`, `evidenceGroundingRate`, `scoreCalibrationMae` và `avgLatencyMs`.

## 2.6. Công cụ phát triển và Quản lý dự án

**Bảng 2.1: Tổng hợp các công cụ phát triển, mô hình hóa và triển khai dự án**

| Nhóm công cụ | Tên công cụ | Vai trò cụ thể trong dự án |
| :--- | :--- | :--- |
| Môi trường lập trình (IDE) | Visual Studio Code | Soạn thảo mã nguồn TypeScript/Next.js, chạy lệnh Prisma, Vitest và kiểm tra kiểu `tsc --noEmit`. |
| Quản lý mã nguồn | Git & GitHub | Lưu trữ, quản lý phiên bản và kết nối triển khai tự động tới Vercel/Render. |
| Mô hình hóa & Tài liệu | StarUML, Python (`scripts/generate_mdj.py`, `scripts/export_diagrams.py`), Mermaid 11 | Xây dựng và xuất tự động 29 sơ đồ UML & ERD (`.mdj` sang `.png`), cùng 3 sơ đồ Mermaid (Sitemap, User Flow, Kiến trúc hệ thống). |
| Hạ tầng Cloud & CSDL | Neon Console, Vercel (`vercel.json`), Render (`render.yaml`) | Cung cấp PostgreSQL serverless, triển khai ứng dụng Next.js kèm endpoint kiểm tra sức khỏe `/api/health` (`Cache-Control: no-store`). |
| Kiểm thử & Đánh giá | Vitest, Chrome DevTools | Thực thi 37 bộ kiểm thử unit/integration/E2E/security, kiểm tra console/network, responsive và accessibility. |
