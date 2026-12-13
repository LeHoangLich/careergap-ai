# CHƯƠNG 3: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

## 3.1. Mô tả nghiệp vụ và Yêu cầu hệ thống

### 3.1.1. Mô tả chi tiết các nhóm nghiệp vụ
Hệ thống CareerGap AI vận hành theo 8 nhóm nghiệp vụ cốt lõi, tương ứng với 13 trang App Router (`src/app/**/page.tsx`), 44 API Route Handlers (`src/app/api/**/route.ts`) và bộ sơ đồ UML phân rã (`UC01`–`UC08`):

1. **Xác thực và Quản lý hồ sơ (`UC01`):** Người dùng đăng ký với vai trò `candidate` hoặc `recruiter`, nhận token xác minh email (lưu dạng hash trong `User.emailVerifyTokenHash`), đăng nhập bằng email/mật khẩu hoặc 1-Click Demo/Sandbox, duy trì phiên bằng HTTP-only cookie ký HMAC-SHA256 và cập nhật hồ sơ/kỹ năng cá nhân tại `/profile` để đồng bộ sang Career Gap Studio.
2. **Tìm kiếm việc làm và Ứng tuyển (`UC02`):** Khách và ứng viên tra cứu các tin tuyển dụng công khai (`isActive = true` và `moderationStatus = "approved"`) theo từ khóa, kỹ năng chuẩn hóa SEO (`skillSlugs`), thành phố, hình thức làm việc và cấp bậc. Ứng viên nộp hoặc cập nhật đơn (`upsert` theo `[jobId, candidateId]`) kèm cơ chế bảo toàn điểm AI (gỡ `analysisId` và `matchScore` nếu sửa nội dung CV) và có thể báo cáo tin vi phạm (`JobReport`).
3. **Phân tích Career Gap AI (`UC03`):** Người dùng cung cấp CV (file hoặc văn bản) cùng vị trí mục tiêu hoặc JD. Hệ thống kiểm tra cache 7 ngày theo `SHA-256 inputHash`, kiểm soát quota qua `ApiRateLimit`, nạp `SkillRubric` theo cặp `(roleFamily, level)`, gọi chuỗi LLM (hoặc Smart Mock Fallback), tính điểm tất định dựa trên bằng chứng (Evidence-Gated Deterministic Scoring), sinh lộ trình học tập theo `RoadmapContext`, lưu checklist `completedActions`, so sánh trước/sau (`gap-diff.ts`) và xuất Markdown (`.md`).
4. **Bóc tách và Tối ưu CV (`UC04`):** Tiếp nhận tệp CV (PDF/DOCX/ảnh, tối đa 5 MB) qua `cv-file-extractor.ts` (`unpdf`, `mammoth`, Vision Gemini/OpenAI kèm dự phòng phía client), bóc tách cấu trúc CV (`parse-cv`) và JD (`parse-jd`), đồng thời viết lại các gạch đầu dòng kinh nghiệm yếu theo cấu trúc STAR/XYZ (`cv-rewriter.ts`).
5. **Onboarding và Xác minh doanh nghiệp (`UC05`):** Nhà tuyển dụng khai báo thông tin doanh nghiệp và Mã số thuế (`taxCode`, duy nhất). Nếu MST đã tồn tại, hệ thống tạo yêu cầu gia nhập (`CompanyJoinRequest`) chờ chủ công ty duyệt; nếu là MST mới, hệ thống tạo `Company` ở trạng thái `unverified` và cho phép tải lên giấy phép kinh doanh lưu dạng `Bytes` vào `CompanyVerificationRequest` (`pending_review`).
6. **Quản lý tin tuyển dụng (`UC06`):** Nhà tuyển dụng tạo, chỉnh sửa, đóng/mở tin tuyển dụng, sử dụng AI Auto-fill JD từ văn bản thô và trải qua cơ chế kiểm duyệt tự động 2 lớp (`JobModerationService`: lọc từ khóa lừa đảo có chống lách ký tự và kiểm tra ngữ nghĩa bằng AI timeout 4 giây).
7. **Sàng lọc ứng viên AI và Phỏng vấn (`UC07`):** Nhà tuyển dụng xem danh sách đơn ứng tuyển, nạp tối đa 3 CV mẫu để thử nghiệm, chạy sàng lọc AI hàng loạt tối đa **`MAX_SCREENING_BATCH_SIZE = 20` CV/lượt** (`screeningJson`), xếp hạng theo `matchScore` và sinh bộ câu hỏi phỏng vấn cá nhân hóa theo lỗ hổng kỹ năng (`interviewQuestionsJson`).
8. **Quản trị và Kiểm duyệt hệ thống (`UC08`):** Quản trị viên (`super_admin` / `moderator`) theo dõi thống kê tổng quan, duyệt/từ chối hồ sơ xác minh doanh nghiệp, duyệt/từ chối/gỡ tin bị gắn cờ `pending_moderation`, xử lý báo cáo vi phạm (`dismiss`, `remove_job`, `warn_recruiter`, `suspend_recruiter`), quản lý trạng thái người dùng và lưu vết toàn bộ thao tác vào `AdminAuditLog`.

![Hình 3.1: Sơ đồ Sitemap hệ thống CareerGap AI (13 trang App Router)](../diagrams/exports/06_Sitemap_UserFlow/Sitemap_CareerGap_AI.png)

*Hình 3.1: Sơ đồ Sitemap hệ thống CareerGap AI (13 trang App Router)*

Sitemap liệt kê 13 trang App Router chia theo 4 vùng quyền (*Public/Guest*, *Candidate*, *Recruiter*, *Admin*). Cấu trúc này tách riêng các tuyến công khai phục vụ SEO (`/`, `/it-jobs`, `/companies`, `/blog`) với các phân hệ cần xác thực và kiểm soát vai trò chặt chẽ (`/career-gap`, `/recruiter`, `/admin/verifications`).

![Hình 3.2: Sơ đồ User Flow cho 3 hành trình người dùng chính](../diagrams/exports/06_Sitemap_UserFlow/UserFlow_CareerGap_AI.png)

*Hình 3.2: Sơ đồ User Flow cho 3 hành trình người dùng chính*

User Flow mô tả luồng chuyển tiếp giữa 3 vai trò: hồ sơ GPKD và tin bị gắn cờ từ Recruiter tự động chuyển sang hàng đợi kiểm duyệt của Admin, trong khi ứng viên có thể báo cáo tin vi phạm trực tiếp từ trang chi tiết việc làm. Nhánh Cache 7 ngày giúp giảm số lượt gọi LLM, còn nhánh Kiểm duyệt 2 lớp chặn tin nghi ngờ lừa đảo trước khi xuất bản.

### 3.1.2. Yêu cầu chức năng và Yêu cầu phi chức năng

**Bảng 3.1: Tổng hợp các nhóm Yêu cầu chức năng (`FR-01` → `FR-09`)**

| Mã | Nhóm yêu cầu chức năng | Mô tả tóm tắt theo mã nguồn thực tế |
| :--- | :--- | :--- |
| `FR-01` | Khám phá việc làm & nội dung | Tìm kiếm/lọc job công khai (`isActive`, `moderationStatus = "approved"`), chuẩn hóa SEO (`seo-query.ts`), gợi ý kỹ năng phổ biến, công ty, blog EN/VI, góp ý, báo cáo tin vi phạm. |
| `FR-02` | Xác thực & quản lý tài khoản | Đăng ký, băm mật khẩu `scrypt`, xác minh email bằng token hash, đăng nhập, 1-Click Demo/Sandbox, phiên Cookie HMAC-SHA256, kiểm soát đình chỉ/xóa mềm. |
| `FR-03` | Quản lý hồ sơ & kỹ năng | Xem/cập nhật họ tên, SĐT, `User.skills` (`/api/profile`), đồng bộ kỹ năng sang Career Gap Studio, xem lịch sử phân tích. |
| `FR-04` | Phân tích Career Gap & lộ trình AI | Trích xuất PDF/DOCX/ảnh, parse CV/JD, nạp `SkillRubric`, chấm điểm Evidence-Gated, cache 7 ngày, lộ trình theo `RoadmapContext`, checklist, diff, rewrite CV, xuất `.md`. |
| `FR-05` | Ứng tuyển & theo dõi đơn | Nộp/cập nhật đơn (`upsert [jobId, candidateId]`), kiểm tra toàn vẹn điểm AI (`AI Score Integrity`), xem danh sách và trạng thái đơn (`/my-applications`). |
| `FR-06` | Onboarding & xác minh DN | Khai báo MST (`taxCode`), phân nhánh `CompanyJoinRequest` vs tạo công ty mới, tải GPKD dạng `Bytes` vào `CompanyVerificationRequest`. |
| `FR-07` | Quản lý tin tuyển dụng | CRUD tin tuyển dụng, chuẩn hóa `citySlug`/`skillSlugs`, AI Auto-fill JD, kiểm duyệt tự động 2 lớp (`JobModerationService`). |
| `FR-08` | Sàng lọc AI & phỏng vấn | Xem ứng viên theo job, nạp 3 CV mẫu, Batch AI Screening ≤20 CV/lượt, sinh câu hỏi phỏng vấn cá nhân hóa, đổi trạng thái đơn. |
| `FR-09` | Quản trị & kiểm duyệt | Thống kê (`/api/admin/stats`), duyệt GPKD, kiểm duyệt tin gắn cờ, xử lý `JobReport`, cảnh cáo/đình chỉ tài khoản, lưu `AdminAuditLog`. |

**Yêu cầu phi chức năng (`NFR-01` → `NFR-05`):**
- **`NFR-01` (Bảo mật & Toàn vẹn dữ liệu):** Mật khẩu băm `scrypt` (salt 16 byte, `timingSafeEqual`); cookie phiên HTTP-only ký `HMAC-SHA256`; bắt buộc `SESSION_SECRET` ở production; bọc dữ liệu người dùng bằng `wrapUntrustedContent` chống Prompt Injection; ẩn PII bằng `redactPiiForLlm`; phân quyền chặt chẽ trên từng API route; rate limit theo User ID và IP đã băm SHA-256.
- **`NFR-02` (Hiệu năng & Tối ưu chi phí AI):** Cache 7 ngày trên bảng `CareerGapAnalysis` theo `inputHash`; thiết lập chỉ mục (`@@index`) trên `User`, `Company`, `Job`, `CareerGapAnalysis`, `JobApplication`, `CompanyJoinRequest`, `CompanyVerificationRequest`, `JobReport`, `AdminAuditLog`, `ApiRateLimit`.
- **`NFR-03` (Độ tin cậy & Khả dụng):** Chuỗi fallback đa nhà cung cấp (`DeepSeek → Gemini → OpenAI → Smart Mock Fallback`) đảm bảo hệ thống không gián đoạn khi thiếu API key hoặc provider lỗi; endpoint `/api/health` phục vụ giám sát trực tiếp trên Vercel/Render.
- **`NFR-04` (UX, Đa ngôn ngữ & Accessibility):** Chuyển đổi EN/VI nhất quán qua cookie `vi_locale`; modal hỗ trợ đóng bằng phím `Escape` và quản lý focus (`use-modal-a11y.ts`).
- **`NFR-05` (Khả năng kiểm thử & Bảo trì):** Bao phủ bằng 37 tệp kiểm thử Vitest (`tests/*.test.ts`), kiểm tra kiểu `tsc --noEmit` và bộ đánh giá AI `scripts/eval-ai.ts` với `tests/evals/golden-dataset.json`.

## 3.2. Phân tích các loại thực thể dữ liệu

Từ lược đồ thực tế trong `prisma/schema.prisma`, toàn bộ 14 thực thể của hệ thống được chia thành 3 nhóm:

**Bảng 3.2: Phân loại 14 thực thể dữ liệu theo vai trò nghiệp vụ**

| Nhóm thực thể | Danh sách thực thể (Model Prisma) | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Cơ bản (Master Data)** | `SkillTag`, `SkillRubric`, `Article`, `ApiRateLimit` | Lưu danh mục thẻ kỹ năng SEO, bộ tiêu chí đánh giá chuẩn `(roleFamily, level)`, bài viết blog song ngữ EN/VI và bộ đếm giới hạn tần suất gọi API. |
| **Đối tượng ngoài (External Actors)** | `User`, `Company` | Đại diện các tác nhân tham gia hệ thống (Ứng viên, Nhà tuyển dụng, Quản trị viên) và thông tin pháp nhân doanh nghiệp tuyển dụng. |
| **Nghiệp vụ / Giao dịch (Transactional Data)** | `Job`, `CareerGapAnalysis`, `JobApplication`, `CompanyJoinRequest`, `CompanyVerificationRequest`, `JobReport`, `AdminAuditLog`, `Feedback` | Lưu phát sinh nghiệp vụ: tin tuyển dụng, kết quả phân tích AI, đơn ứng tuyển, yêu cầu gia nhập công ty, hồ sơ xác minh GPKD, báo cáo vi phạm, nhật ký kiểm toán quản trị và góp ý người dùng. |

## 3.3. Thiết kế Cơ sở dữ liệu

### 3.3.1. Mô hình thực thể – mối kết hợp (ERD)

![Hình 3.3: Sơ đồ thực thể – mối kết hợp (ERD) hệ thống CareerGap AI](../diagrams/exports/01_ERD/ERD_CareerGap_AI.png)

*Hình 3.3: Sơ đồ thực thể – mối kết hợp (ERD) hệ thống CareerGap AI*

Sơ đồ ERD thể hiện đầy đủ 14 bảng và các mối quan hệ khóa ngoại (chủ yếu `1–N`), trong đó `Company` liên kết trực tiếp với `Job`, `User`, `CompanyJoinRequest` và `CompanyVerificationRequest`. Các quy tắc toàn vẹn tham chiếu được khai báo trong Prisma (`onDelete: Cascade` cho dữ liệu phụ thuộc trực tiếp như `Job` → `JobApplication`/`JobReport`, và `onDelete: SetNull` cho các tham chiếu kiểm toán hoặc tùy chọn như `CareerGapAnalysis.userId`, `CareerGapAnalysis.jobId`, `JobApplication.analysisId`).

### 3.3.2. Lược đồ quan hệ cơ sở dữ liệu

*(Ký hiệu: **in đậm** là khóa chính `PK`, `#` là khóa ngoại `FK`, đồng nhất 100% với `prisma/schema.prisma`.)*

1. **User**(**id**, email, name, passwordHash, role, adminTier, phone, accountStatus, emailVerifyTokenHash, emailVerifyExpiresAt, suspendedReason, deletedAt, warningCount, skills, #companyId, createdAt)
2. **Company**(**id**, slug, name, logoText, logoColor, city, country, industry, companySize, workingDays, overtimePolicy, description, skills, isTopEmployer, rating, taxCode, address, website, representativeName, #ownerId, verificationStatus, rejectionReason, createdAt)
3. **Job**(**id**, slug, title, #companyId, city, citySlug, workMode, salaryMin, salaryMax, currency, level, skills, skillSlugs, summary, description, requirements, benefits, isHot, isActive, moderationStatus, moderationReason, flaggedKeywords, createdAt)
4. **SkillTag**(**id**, name, slug, category, popularity)
5. **Article**(**id**, slug, title, titleVi, excerpt, excerptVi, content, contentVi, category, readTimeMinutes, featured, publishedAt)
6. **CareerGapAnalysis**(**id**, #userId, sessionId, #jobId, targetRole, targetLevel, cvText, jdText, roadmapContext, currentSkills, matchScore, matchedSkills, missingSkills, weakSkills, summary, roadmap, skillAssessments, completedActions, inputHash, provider, createdAt)
7. **JobApplication**(**id**, #jobId, #candidateId, #analysisId, candidateName, candidateEmail, cvText, coverNote, source, status, matchScore, screeningJson, interviewQuestionsJson, createdAt, updatedAt)
8. **Feedback**(**id**, topic, email, rating, detail, createdAt)
9. **ApiRateLimit**(**id**, key, windowKey, count, updatedAt)
10. **SkillRubric**(**id**, roleFamily, level, summary, criteriaJson, createdAt)
11. **CompanyJoinRequest**(**id**, #companyId, #requesterId, status, #reviewedById, createdAt, updatedAt)
12. **CompanyVerificationRequest**(**id**, #companyId, #submittedById, documentName, documentMime, documentData, status, rejectionReason, #reviewedById, reviewedAt, createdAt)
13. **AdminAuditLog**(**id**, #adminId, action, targetType, targetId, reason, metadataJson, createdAt)
14. **JobReport**(**id**, #jobId, #reporterId, reason, detail, status, resolutionNote, #reviewedById, createdAt, updatedAt)

### 3.3.3. Đặc tả chi tiết các bảng dữ liệu

**Bảng 3.3: Đặc tả bảng `User`: Người dùng hệ thống**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã định danh người dùng | `String` | `cuid()` | PK, Not Null |
| `email` | Email đăng nhập | `String` | — | Not Null, Unique |
| `name` | Họ tên hiển thị | `String` | — | Not Null |
| `passwordHash` | Mật khẩu băm `scrypt` (`salt:hash`) | `String?` | `null` | Nullable |
| `role` | Vai trò (`candidate`, `recruiter`, `admin`) | `String` | `"candidate"` | Not Null, Index(`role, accountStatus`) |
| `adminTier` | Cấp quản trị (`super_admin`, `moderator`) | `String?` | `null` | Nullable |
| `phone` | Số điện thoại liên hệ | `String?` | `null` | Nullable |
| `accountStatus` | Trạng thái (`registered`, `email_verified`, `active`, `suspended`) | `String` | `"active"` | Not Null, Index(`role, accountStatus`) |
| `emailVerifyTokenHash` | Mã băm token xác minh email | `String?` | `null` | Nullable, Index |
| `emailVerifyExpiresAt` | Hạn token xác minh email | `DateTime?` | `null` | Nullable |
| `suspendedReason` | Lý do đình chỉ tài khoản | `String?` | `null` | Nullable |
| `deletedAt` | Thời điểm xóa mềm | `DateTime?` | `null` | Nullable, Index |
| `warningCount` | Số lần bị cảnh cáo vi phạm | `Int` | `0` | Not Null |
| `skills` | Mảng JSON kỹ năng cá nhân | `String` | `"[]"` | Not Null |
| `companyId` | Doanh nghiệp trực thuộc (Recruiter) | `String?` | `null` | FK → `Company.id` (`SetNull`), Index |
| `createdAt` | Thời điểm tạo tài khoản | `DateTime` | `now()` | Not Null |

**Bảng 3.4: Đặc tả bảng `Company`: Doanh nghiệp tuyển dụng**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã định danh công ty | `String` | `cuid()` | PK, Not Null |
| `slug` | Định danh URL công ty | `String` | — | Not Null, Unique |
| `name` | Tên doanh nghiệp | `String` | — | Not Null |
| `logoText` | Ký tự đại diện logo | `String` | — | Not Null |
| `logoColor` | Mã màu nền logo | `String` | `"#4F46E5"` | Not Null |
| `city` | Thành phố trụ sở | `String` | — | Not Null |
| `country` | Quốc gia | `String` | `"Vietnam"` | Not Null |
| `industry` | Lĩnh vực hoạt động | `String` | — | Not Null |
| `companySize` | Quy mô nhân sự | `String` | — | Not Null |
| `workingDays` | Ngày làm việc | `String` | `"Monday - Friday"` | Not Null |
| `overtimePolicy` | Chính sách làm thêm giờ | `String` | `"No OT"` | Not Null |
| `description` | Mô tả doanh nghiệp | `String` | — | Not Null |
| `skills` | Mảng JSON tech stack | `String` | `"[]"` | Not Null |
| `isTopEmployer` | Cờ Top Employer | `Boolean` | `false` | Not Null, Index |
| `rating` | Điểm đánh giá trung bình | `Float` | `4.5` | Not Null |
| `taxCode` | Mã số thuế doanh nghiệp | `String?` | `null` | Nullable, Unique |
| `address` / `website` / `representativeName` | Địa chỉ, website, người đại diện | `String?` | `null` | Nullable |
| `ownerId` | Chủ sở hữu doanh nghiệp | `String?` | `null` | FK → `User.id` (`SetNull`), Index |
| `verificationStatus` | Trạng thái (`unverified`, `pending_review`, `verified`, `rejected`) | `String` | `"verified"` | Not Null, Index |
| `rejectionReason` | Lý do từ chối xác minh | `String?` | `null` | Nullable |
| `createdAt` | Thời điểm tạo | `DateTime` | `now()` | Not Null |

**Bảng 3.5: Đặc tả bảng `Job`: Tin tuyển dụng**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã định danh tin tuyển dụng | `String` | `cuid()` | PK, Not Null |
| `slug` | Đường dẫn URL của tin | `String` | — | Not Null, Unique |
| `title` | Tiêu đề vị trí | `String` | — | Not Null |
| `companyId` | Công ty đăng tin | `String` | — | FK → `Company.id` (`Cascade`), Index |
| `city` / `citySlug` | Thành phố & slug SEO | `String` | — | Not Null, Index(`citySlug`) |
| `workMode` | Hình thức (`At Office`, `Hybrid`, `Remote`) | `String` | `"Hybrid"` | Not Null |
| `salaryMin` / `salaryMax` | Khoảng lương tối thiểu / tối đa | `Int` | — | Not Null |
| `currency` | Đơn vị tiền tệ | `String` | `"USD"` | Not Null |
| `level` | Cấp bậc (`Junior`, `Mid-Senior`, `Senior`, `Lead`) | `String` | — | Not Null |
| `skills` / `skillSlugs` | Mảng JSON kỹ năng & slug SEO | `String` | `"[]"` | Not Null |
| `summary` / `description` | Tóm tắt & mô tả chi tiết | `String` | — | Not Null |
| `requirements` / `benefits` | Mảng JSON yêu cầu & quyền lợi | `String` | `"[]"` | Not Null |
| `isHot` / `isActive` | Tin nổi bật / đang mở tuyển | `Boolean` | `false` / `true` | Not Null, Index(`isActive, moderationStatus, createdAt`) |
| `moderationStatus` | Trạng thái (`pending_moderation`, `approved`, `rejected`, `removed`) | `String` | `"approved"` | Not Null, Index |
| `moderationReason` | Lý do kiểm duyệt | `String?` | `null` | Nullable |
| `flaggedKeywords` | Mảng JSON từ khóa bị gắn cờ | `String` | `"[]"` | Not Null |
| `createdAt` | Thời điểm tạo tin | `DateTime` | `now()` | Not Null |

**Bảng 3.6: Đặc tả bảng `CareerGapAnalysis`: Kết quả phân tích Career Gap AI**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã định danh bản phân tích | `String` | `cuid()` | PK, Not Null |
| `userId` | Người dùng sở hữu | `String?` | `null` | FK → `User.id` (`SetNull`), Index |
| `sessionId` | Mã phiên ẩn danh của Guest | `String?` | `null` | Nullable, Index |
| `jobId` | Tin tuyển dụng mục tiêu | `String?` | `null` | FK → `Job.id` (`SetNull`) |
| `targetRole` / `targetLevel` | Vai trò & cấp bậc mục tiêu | `String` / `String?` | — / `null` | Not Null / Nullable |
| `cvText` / `jdText` | Văn bản CV & JD đầu vào | `String` | `""` | Not Null |
| `roadmapContext` | JSON `RoadmapContext` (giờ/tuần, tuần, loại công ty) | `String` | `""` | Not Null |
| `currentSkills` | Mảng JSON kỹ năng hiện có | `String` | `"[]"` | Not Null |
| `matchScore` | Điểm phù hợp tất định (0–100) | `Int` | — | Not Null |
| `matchedSkills` / `missingSkills` / `weakSkills` | Mảng JSON phân nhóm kỹ năng | `String` | `"[]"` | Not Null |
| `summary` | Nhận xét tổng hợp từ AI | `String` | — | Not Null |
| `roadmap` / `skillAssessments` | JSON `RoadmapMilestone[]` & `SkillAssessment[]` | `String` | `"[]"` | Not Null |
| `completedActions` | Mảng JSON checklist (`"<mIdx>-<aIdx>"`) | `String` | `"[]"` | Not Null |
| `inputHash` | Mã băm SHA-256 phục vụ cache 7 ngày | `String?` | `null` | Nullable, Index |
| `provider` | Nhà cung cấp (`gemini`, `openai`, `deepseek`, `mock`) | `String` | `"mock"` | Not Null |
| `createdAt` | Thời điểm phân tích | `DateTime` | `now()` | Not Null |

**Bảng 3.7: Đặc tả bảng `JobApplication`: Đơn ứng tuyển**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã định danh đơn ứng tuyển | `String` | `cuid()` | PK, Not Null |
| `jobId` | Tin tuyển dụng ứng tuyển | `String` | — | FK → `Job.id` (`Cascade`), Index, Unique(`jobId, candidateId`) |
| `candidateId` | Ứng viên nộp đơn | `String?` | `null` | FK → `User.id` (`Cascade`), Index, Unique(`jobId, candidateId`) |
| `analysisId` | Bản phân tích AI đính kèm (nếu khớp CV) | `String?` | `null` | FK → `CareerGapAnalysis.id` (`SetNull`), Index |
| `candidateName` / `candidateEmail` | Tên & email ứng viên | `String` | `""` | Not Null, Index(`jobId, candidateEmail`) |
| `cvText` / `coverNote` | Nội dung CV & thư giới thiệu | `String` | — / `""` | Not Null |
| `source` | Nguồn hồ sơ (`candidate_apply`, `recruiter_upload`) | `String` | `"candidate_apply"` | Not Null |
| `status` | Trạng thái xử lý đơn | `String` | `"pending"` | Not Null |
| `matchScore` | Điểm phù hợp AI (null nếu CV bị chỉnh sửa) | `Int?` | `null` | Nullable |
| `screeningJson` | Kết quả sàng lọc AI của nhà tuyển dụng | `String?` | `null` | Nullable |
| `interviewQuestionsJson` | Bộ câu hỏi phỏng vấn sinh bởi AI | `String?` | `null` | Nullable |
| `createdAt` / `updatedAt` | Thời điểm tạo & cập nhật | `DateTime` | `now()` / `@updatedAt` | Not Null |

**Bảng 3.8: Đặc tả bảng `SkillRubric`: Bộ tiêu chí đánh giá kỹ năng**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã định danh rubric | `String` | `cuid()` | PK, Not Null |
| `roleFamily` | Nhóm vai trò (backend, frontend, ai...) | `String` | — | Not Null, Index, Unique(`roleFamily, level`) |
| `level` | Cấp bậc năng lực | `String` | — | Not Null, Unique(`roleFamily, level`) |
| `summary` | Mô tả chuẩn năng lực chung | `String` | — | Not Null |
| `criteriaJson` | JSON các tiêu chí đánh giá chi tiết | `String` | `"[]"` | Not Null |
| `createdAt` | Thời điểm tạo | `DateTime` | `now()` | Not Null |

**Bảng 3.9: Đặc tả bảng `CompanyJoinRequest`: Yêu cầu gia nhập công ty**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã yêu cầu | `String` | `cuid()` | PK, Not Null |
| `companyId` | Công ty xin gia nhập | `String` | — | FK → `Company.id` (`Cascade`), Index, Unique(`companyId, requesterId`) |
| `requesterId` | Recruiter gửi yêu cầu | `String` | — | FK → `User.id` (`Cascade`), Unique(`companyId, requesterId`) |
| `status` | Trạng thái (`pending`, `approved`, `rejected`) | `String` | `"pending"` | Not Null |
| `reviewedById` | Người xét duyệt yêu cầu | `String?` | `null` | FK → `User.id` (`SetNull`) |
| `createdAt` / `updatedAt` | Thời điểm tạo & cập nhật | `DateTime` | `now()` / `@updatedAt` | Not Null |

**Bảng 3.10: Đặc tả bảng `CompanyVerificationRequest`: Hồ sơ xác minh doanh nghiệp**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã hồ sơ xác minh | `String` | `cuid()` | PK, Not Null |
| `companyId` | Doanh nghiệp yêu cầu xác minh | `String` | — | FK → `Company.id` (`Cascade`), Index |
| `submittedById` | Recruiter nộp hồ sơ | `String` | — | FK → `User.id` (`Cascade`) |
| `documentName` / `documentMime` | Tên tệp & loại MIME | `String` | — | Not Null |
| `documentData` | Dữ liệu nhị phân giấy phép KD | `Bytes` | — | Not Null |
| `status` | Trạng thái (`pending_review`, `approved`, `rejected`) | `String` | `"pending_review"` | Not Null, Index |
| `rejectionReason` | Lý do từ chối | `String?` | `null` | Nullable |
| `reviewedById` | Admin xét duyệt | `String?` | `null` | FK → `User.id` (`SetNull`) |
| `reviewedAt` / `createdAt` | Thời điểm duyệt & nộp | `DateTime?` / `DateTime` | `null` / `now()` | Nullable / Not Null, Index(`createdAt`) |

**Bảng 3.11: Đặc tả bảng `JobReport`: Báo cáo tin tuyển dụng vi phạm**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã báo cáo | `String` | `cuid()` | PK, Not Null |
| `jobId` | Tin tuyển dụng bị báo cáo | `String` | — | FK → `Job.id` (`Cascade`), Index(`jobId`), Index(`jobId, reporterId`) |
| `reporterId` | Người gửi báo cáo | `String` | — | FK → `User.id` (`Cascade`), Index |
| `reason` / `detail` | Lý do & chi tiết báo cáo | `String` | — / `""` | Not Null |
| `status` | Trạng thái (`pending`, `dismissed`, `action_taken`) | `String` | `"pending"` | Not Null, Index |
| `resolutionNote` | Ghi chú xử lý của Admin | `String?` | `null` | Nullable |
| `reviewedById` | Admin xử lý | `String?` | `null` | FK → `User.id` (`SetNull`) |
| `createdAt` / `updatedAt` | Thời điểm tạo & cập nhật | `DateTime` | `now()` / `@updatedAt` | Not Null |

**Bảng 3.12: Đặc tả bảng `AdminAuditLog`: Nhật ký kiểm toán quản trị**

| Tên thuộc tính | Ý nghĩa | Kiểu dữ liệu | Mặc định | Ràng buộc |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Mã bản ghi log | `String` | `cuid()` | PK, Not Null |
| `adminId` | Quản trị viên thực hiện | `String` | — | FK → `User.id` (`Cascade`), Index |
| `action` | Tên hành động quản trị | `String` | — | Not Null |
| `targetType` / `targetId` | Loại & ID đối tượng tác động | `String` | — | Not Null, Index(`targetType, targetId`) |
| `reason` | Lý do thực hiện | `String?` | `null` | Nullable |
| `metadataJson` | Dữ liệu bổ sung định dạng JSON | `String` | `"{}"` | Not Null |
| `createdAt` | Thời điểm ghi log | `DateTime` | `now()` | Not Null, Index |

**Bảng 3.13: Đặc tả các bảng danh mục & hạ tầng (`SkillTag`, `Article`, `ApiRateLimit`, `Feedback`)**

| Bảng | Thuộc tính chính & Ràng buộc |
| :--- | :--- |
| **`SkillTag`** | `id` (PK), `name` (Not Null, Unique), `slug` (Not Null, Unique), `category` (`"Skill and Title"` \| `"Expertise"`, default `"Skill and Title"`), `popularity` (`Int`, default `100`). |
| **`Article`** | `id` (PK), `slug` (Not Null, Unique), `title`, `titleVi`, `excerpt`, `excerptVi`, `content` (`""`), `contentVi` (`""`), `category`, `readTimeMinutes` (`Int`, default `5`), `featured` (`Boolean`, default `false`), `publishedAt` (`DateTime`, default `now()`). |
| **`ApiRateLimit`** | `id` (PK), `key` (Not Null), `windowKey` (Not Null, Index), `count` (`Int`, default `0`), `updatedAt` (`@updatedAt`), Unique(`key, windowKey`). |
| **`Feedback`** | `id` (PK), `topic`, `email`, `rating` (`Int`, default `5`), `detail`, `createdAt` (`DateTime`, default `now()`). |

## 3.4. Thiết kế kiến trúc và Sơ đồ lớp (Class Diagram)

![Hình 3.4: Sơ đồ lớp (Class Diagram) tổng thể hệ thống CareerGap AI](../diagrams/exports/02_Class/Class_CareerGap_AI.png)

*Hình 3.4: Sơ đồ lớp (Class Diagram) tổng thể hệ thống CareerGap AI*

Sơ đồ lớp kết nối hai tầng cốt lõi của hệ thống: tầng thực thể miền (14 models tương ứng với `prisma/schema.prisma`) và tầng dịch vụ nghiệp vụ/AI Engine (`src/lib/*.ts`). Thiết kế này tách dữ liệu lưu trữ khỏi các tác vụ như chấm điểm tất định, kiểm duyệt 2 lớp và điều phối chuỗi LLM, giúp kiểm thử đơn vị (unit test) từng module độc lập mà không cần phụ thuộc trực tiếp vào giao diện UI.

**Bảng 3.14: Tổng hợp 13 nhóm lớp dịch vụ lõi trong `src/lib/`**

| Lớp dịch vụ / Module | Tệp nguồn | Trách nhiệm chính |
| :--- | :--- | :--- |
| `AuthService` | `auth.ts`, `auth-cookie.ts` | Băm/kiểm tra mật khẩu `scrypt`, ký/xác thực cookie HMAC-SHA256, middleware phân quyền. |
| `RateLimitService` | `rate-limit.ts` | Băm IP (`hashIp`), tính `inputHash` SHA-256 (cache 7 ngày), giới hạn tần suất lưu `ApiRateLimit`. |
| `JobModerationService` | `job-moderation.ts` | Kiểm duyệt 2 lớp: 14 từ khóa lừa đảo chống lách ký tự + AI semantic check (4s timeout). |
| `MailerService` | `mailer.ts` | Gửi email qua Resend API hoặc mock fallback trong môi trường local/test. |
| `LlmClient` | `llm-client.ts` | Gọi `generateObject` theo chuỗi `DeepSeek → Gemini → OpenAI`, `redactPiiForLlm`, `wrapUntrustedContent`, telemetry. |
| `GapAnalyzerService` | `gap-analyzer.ts` | Điều phối phân tích Career Gap, chọn provider và Smart Mock Fallback. |
| `ScoringEngine` | `scoring-engine.ts` | Chuẩn hóa `SkillAssessment`, xóa `evidenceQuote` khi `candidateLevel = 0`, tính `matchScore` tất định. |
| `SkillRubricService` | `rubric.ts` | Chuẩn hóa cấp bậc, ánh xạ `roleFamily` và nạp `SkillRubric`. |
| `CvParserService` | `cv-parser.ts`, `cv-file-extractor.ts`, `pdf-client-fallback.ts` | Trích xuất PDF/DOCX/ảnh (giới hạn 5 MB, 20.000 ký tự) và cấu trúc hóa CV. |
| `JdParserService` | `jd-parser.ts` | Bóc tách vai trò, cấp bậc, kỹ năng bắt buộc/khuyến khích và số năm kinh nghiệm từ JD. |
| `CvRewriterService` | `cv-rewriter.ts` | Viết lại bullet CV theo cấu trúc STAR/XYZ dựa trên kỹ năng yếu/thiếu. |
| `RecruiterScreenerService` | `recruiter-screener.ts` | Sàng lọc hàng loạt tối đa 20 CV/lượt và sinh câu hỏi phỏng vấn theo lỗ hổng kỹ năng. |
| `RoadmapAndDiffService` | `roadmap-context.ts`, `gap-diff.ts`, `roadmap-export.ts` | Chuẩn hóa `RoadmapContext`, so sánh tiến bộ giữa 2 lần phân tích và xuất Markdown `.md`. |

## 3.5. Phân tích hành vi hệ thống (UML)

### 3.5.1. Sơ đồ Use Case tổng quát và phân rã

![Hình 3.5: Sơ đồ Use Case tổng quát hệ thống CareerGap AI](../diagrams/exports/03_UseCase/UC00_TongQuat.png)

*Hình 3.5: Sơ đồ Use Case tổng quát hệ thống CareerGap AI*

Sơ đồ tổng quát xác lập ranh giới hệ thống với 5 tác nhân (*Guest*, *Candidate*, *Recruiter*, *Admin*, *Hệ thống AI*) và 8 phân hệ chức năng liên kết nhau. Việc phân tách rõ quyền theo vai trò giúp kiểm soát an toàn ngay từ tầng API Route Handlers và phân rã thành 8 sơ đồ Use Case chi tiết.

![Hình 3.6: Sơ đồ Use Case phân rã — Xác thực và Hồ sơ người dùng](../diagrams/exports/03_UseCase/UC01_XacThucVaHoSo.png)

*Hình 3.6: Sơ đồ Use Case phân rã: Xác thực và Hồ sơ người dùng*

Bao quát các chức năng đăng ký, xác minh email qua token hash, đăng nhập thông thường, 1-Click Demo/Sandbox và cập nhật hồ sơ/kỹ năng cá nhân tại `/profile`. Dữ liệu kỹ năng lưu trong `User.skills` được tái sử dụng trực tiếp khi ứng viên mở Career Gap Studio.

![Hình 3.7: Sơ đồ Use Case phân rã — Tìm kiếm việc làm và Ứng tuyển](../diagrams/exports/03_UseCase/UC02_TimKiemVaUngTuyen.png)

*Hình 3.7: Sơ đồ Use Case phân rã: Tìm kiếm việc làm và Ứng tuyển*

Mô tả hành trình từ khám phá việc làm công khai (`isActive = true`, `moderationStatus = "approved"`), lọc kỹ năng đặc thù SEO (`C#`, `.NET`, `C++`, `AI`), xem chi tiết đến nộp/cập nhật đơn ứng tuyển và gửi báo cáo tin vi phạm. Quy tắc bảo toàn điểm AI được kích hoạt trong nhánh ứng tuyển khi phát hiện nội dung CV thay đổi.

![Hình 3.8: Sơ đồ Use Case phân rã — Phân tích Career Gap AI](../diagrams/exports/03_UseCase/UC03_PhanTichCareerGap.png)

*Hình 3.8: Sơ đồ Use Case phân rã: Phân tích Career Gap AI*

Thể hiện tương tác giữa *Guest/Candidate* với *Hệ thống AI* trong việc chấm điểm kỹ năng theo `SkillRubric`, áp dụng cache 7 ngày theo `SHA-256 inputHash`, sinh lộ trình theo `RoadmapContext`, cập nhật checklist, so sánh Before/After Diff và xuất báo cáo Markdown (`.md`).

![Hình 3.9: Sơ đồ Use Case phân rã — Bóc tách và Tối ưu CV](../diagrams/exports/03_UseCase/UC04_BocTachVaToiUuCV.png)

*Hình 3.9: Sơ đồ Use Case phân rã: Bóc tách và Tối ưu CV*

Tập trung vào pipeline xử lý tài liệu đầu vào: trích xuất văn bản từ PDF/DOCX/ảnh (`cv-file-extractor.ts`), bóc tách cấu trúc CV và JD thành JSON (`parse-cv`, `parse-jd`) và viết lại các gạch đầu dòng kinh nghiệm theo cấu trúc STAR/XYZ (`cv-rewriter.ts`).

![Hình 3.10: Sơ đồ Use Case phân rã — Onboarding và Xác minh doanh nghiệp](../diagrams/exports/03_UseCase/UC05_OnboardingCongTy.png)

*Hình 3.10: Sơ đồ Use Case phân rã: Onboarding và Xác minh doanh nghiệp*

Mô hình hóa quy trình xác thực pháp nhân doanh nghiệp dựa trên Mã số thuế (`taxCode`) duy nhất. Hệ thống tự phân nhánh tạo `CompanyJoinRequest` (khi MST đã tồn tại) hoặc tạo `Company` mới kèm nộp giấy phép kinh doanh (`CompanyVerificationRequest`).

![Hình 3.11: Sơ đồ Use Case phân rã — Quản lý tin tuyển dụng](../diagrams/exports/03_UseCase/UC06_QuanLyTinTuyenDung.png)

*Hình 3.11: Sơ đồ Use Case phân rã: Quản lý tin tuyển dụng*

Thể hiện vòng đời tin tuyển dụng phía Recruiter: tạo/sửa/đóng-mở tin, hỗ trợ AI Auto-fill JD từ văn bản thô và tích hợp kiểm duyệt tự động 2 lớp trước khi quyết định hiển thị công khai hay chuyển vào hàng đợi `pending_moderation`.

![Hình 3.12: Sơ đồ Use Case phân rã — Sàng lọc ứng viên AI và Phỏng vấn](../diagrams/exports/03_UseCase/UC07_SangLocUngVienAI.png)

*Hình 3.12: Sơ đồ Use Case phân rã: Sàng lọc ứng viên AI và Phỏng vấn*

Mô tả nghiệp vụ cốt lõi của nhà tuyển dụng: xem hồ sơ, nạp CV mẫu, chạy Batch AI Screening (tối đa 20 CV/lượt) để xếp hạng theo `matchScore`, đổi trạng thái đơn và gọi AI sinh bộ câu hỏi phỏng vấn cá nhân hóa theo lỗ hổng kỹ năng của từng hồ sơ.

![Hình 3.13: Sơ đồ Use Case phân rã — Quản trị và Kiểm duyệt hệ thống](../diagrams/exports/03_UseCase/UC08_QuanTriVaKiemDuyet.png)

*Hình 3.13: Sơ đồ Use Case phân rã: Quản trị và Kiểm duyệt hệ thống*

Bao quát quyền hạn của *Admin* (`super_admin` và `moderator`) tại `/admin/verifications`: xem thống kê vận hành, thẩm định GPKD, duyệt/gỡ tin gắn cờ, xử lý báo cáo vi phạm (`JobReport`), cảnh cáo/đình chỉ tài khoản và ghi vết `AdminAuditLog`.

### 3.5.2. Đặc tả Use Case (Bảng mẫu chuẩn 12 trường)

**Bảng 3.15: Đặc tả Use Case `UC-01`: Đăng ký và Xác minh tài khoản**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Đăng ký tài khoản và xác minh email |
| **Mã Use Case** | `UC-01` (thuộc `UC01_XacThucVaHoSo`) |
| **Mô tả Use Case** | Cho phép khách đăng ký tài khoản `candidate` hoặc `recruiter` và kích hoạt qua liên kết xác minh email. |
| **Tác nhân (Actors)** | Chính: Guest \| Phụ: MailerService (Resend / Mock) |
| **Mức độ ưu tiên** | Cao: là cổng đầu vào bắt buộc cho mọi chức năng có xác thực. |
| **Điều kiện kích hoạt** | Người dùng mở tab `Create Account` trong `AuthModal` và gửi biểu mẫu đăng ký. |
| **Điều kiện tiên quyết** | Email hợp lệ, chưa tồn tại trong bảng `User`; mật khẩu đáp ứng độ dài tối thiểu (`>= 8` ký tự). |
| **Điều kiện sau** | Tạo bản ghi `User` với `passwordHash` (`scrypt`); sau khi xác minh thành công cập nhật `accountStatus`. |
| **Luồng sự kiện chính** | 1/ Người dùng nhập họ tên, email, mật khẩu, chọn vai trò (`candidate` hoặc `recruiter`).<br/>2/ API `POST /api/auth/register` kiểm tra rate limit và validate dữ liệu bằng Zod.<br/>3/ Băm mật khẩu bằng `hashPasswordAsync` (`scrypt`, salt 16 byte), sinh token xác minh và lưu `emailVerifyTokenHash` + `emailVerifyExpiresAt`.<br/>4/ Gửi liên kết xác minh qua `MailerService`.<br/>5/ Người dùng mở `/verify-email?token=...`, API `/api/auth/verify-email` đối chiếu hash & hạn dùng, kích hoạt tài khoản. |
| **Luồng thay thế** | 5a/ Token hết hạn: người dùng gọi `POST /api/auth/resend-verification` để cấp token mới. |
| **Luồng ngoại lệ** | 2a/ Email đã tồn tại → trả HTTP `409 Conflict`.<br/>5b/ Token sai hoặc hết hạn → trả HTTP `400`, hiển thị thông báo lỗi trên `/verify-email`. |
| **Quy tắc & Phi chức năng** | Không lưu token gốc trong DB; so sánh hash mật khẩu bằng `timingSafeEqual`; phiên đăng nhập dùng HTTP-only cookie ký HMAC-SHA256 thời hạn 30 ngày. |

**Bảng 3.16: Đặc tả Use Case `UC-02`: Ứng tuyển việc làm và Bảo toàn điểm AI**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Ứng tuyển việc làm và kiểm tra toàn vẹn điểm AI |
| **Mã Use Case** | `UC-02` (thuộc `UC02_TimKiemVaUngTuyen`) |
| **Mô tả Use Case** | Ứng viên nộp hoặc cập nhật đơn ứng tuyển vào tin đang mở, đảm bảo điểm AI đính kèm luôn khớp với nội dung CV thực tế. |
| **Tác nhân (Actors)** | Chính: Candidate |
| **Mức độ ưu tiên** | Cao: kết nối trực tiếp hai phía ứng viên và nhà tuyển dụng. |
| **Điều kiện kích hoạt** | Ứng viên nhấn nút `Apply Now` trên `/it-jobs/[slug]` để mở `ApplyJobModal`. |
| **Điều kiện tiên quyết** | Đã đăng nhập với `role = "candidate"`; tin tuyển dụng có `isActive = true` và `moderationStatus = "approved"`. |
| **Điều kiện sau** | Bản ghi `JobApplication` được tạo mới hoặc cập nhật (`upsert` theo `[jobId, candidateId]`). |
| **Luồng sự kiện chính** | 1/ Modal điền sẵn `cvText` và `analysisId` (nếu ứng viên vừa phân tích đúng job này).<br/>2/ Ứng viên nhập/sửa `coverNote` hoặc `cvText` rồi nhấn `Submit Application`.<br/>3/ Server `POST /api/applications` chuẩn hóa khoảng trắng `cvText` và đối chiếu với `CareerGapAnalysis.cvText` nếu có `analysisId`.<br/>4/ Nếu nội dung khớp và đúng chủ sở hữu/job, gắn `analysisId` và `matchScore`.<br/>5/ Thực thi `upsert` vào bảng `JobApplication` và trả HTTP `200/201`. |
| **Luồng thay thế** | 2a/ Ứng viên đã từng nộp đơn vào job này: hệ thống cập nhật lại CV/Cover Note trên bản ghi hiện có thay vì tạo bản ghi trùng. |
| **Luồng ngoại lệ** | 3a/ Ứng viên sửa `cvText` khác với bản phân tích gốc → tự động gỡ `analysisId = null` và `matchScore = null` trên cả UI lẫn server.<br/>3b/ Job không tồn tại hoặc đã đóng → trả HTTP `404`/`400`. |
| **Quy tắc & Phi chức năng** | Ràng buộc duy nhất `@@unique([jobId, candidateId])`; giới hạn `cvText` 30–20.000 ký tự, `coverNote` tối đa 2.000 ký tự. |

**Bảng 3.17: Đặc tả Use Case `UC-03`: Phân tích Career Gap AI**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Phân tích lỗ hổng kỹ năng và sinh lộ trình học AI |
| **Mã Use Case** | `UC-03` (thuộc `UC03_PhanTichCareerGap`) |
| **Mô tả Use Case** | Đánh giá mức độ phù hợp giữa CV/kỹ năng và vị trí mục tiêu theo `SkillRubric`, sinh lộ trình học tập và lưu lịch sử. |
| **Tác nhân (Actors)** | Chính: Guest, Candidate \| Phụ: Hệ thống AI (`LlmClient` / Smart Mock) |
| **Mức độ ưu tiên** | Cao: chức năng lõi của phân hệ ứng viên. |
| **Điều kiện kích hoạt** | Người dùng nhấn `Analyze My Career Gap` tại `/career-gap`. |
| **Điều kiện tiên quyết** | Có CV hoặc danh sách `currentSkills` cùng vị trí mục tiêu (`jobId`/`jobSlug`, `jdText` hoặc `targetRole`). |
| **Điều kiện sau** | Lưu `CareerGapAnalysis` kèm `matchScore`, `skillAssessments`, `roadmap`, `inputHash` và `provider`. |
| **Luồng sự kiện chính** | 1/ API `POST /api/career-gap/analyze` validate đầu vào và tính `SHA-256 inputHash`.<br/>2/ Kiểm tra cache trong 7 ngày trên bảng `CareerGapAnalysis`; nếu trúng cache, trả ngay kết quả và không trừ quota.<br/>3/ Nếu không trúng cache, tiêu thụ 1 lượt quota `ApiRateLimit`.<br/>4/ Nạp `SkillRubric` theo `(roleFamily, level)`.<br/>5/ `GapAnalyzerService` gọi `LlmClient` (ẩn PII, bọc thẻ chống Prompt Injection) hoặc `analyzeGapMock`.<br/>6/ `ScoringEngine.computeDeterministicScore` kiểm chứng bằng chứng, tính `matchScore` (0–100%) và `estimatedGapHours`.<br/>7/ Lưu kết quả và hiển thị trên `CareerGapStudio`. |
| **Luồng thay thế** | 7a/ Ứng viên tick checklist hành động (`PATCH /api/career-gap/history/[id]`) hoặc xuất Markdown `.md` (`roadmap-export.ts`). |
| **Luồng ngoại lệ** | 3a/ Vượt quota trong ngày → trả HTTP `429 Too Many Requests` kèm `retryAfterSeconds`.<br/>5a/ LLM lỗi hoặc timeout → tự fallback sang `analyzeGapMock`. |
| **Quy tắc & Phi chức năng** | `candidateLevel == 0` bắt buộc `evidenceQuote = null`; timeout 15s/provider, tổng deadline 22s. |

**Bảng 3.18: Đặc tả Use Case `UC-04`: Bóc tách và Tối ưu CV**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Trích xuất tệp CV, cấu trúc hóa CV/JD và viết lại bullet CV |
| **Mã Use Case** | `UC-04` (thuộc `UC04_BocTachVaToiUuCV`) |
| **Mô tả Use Case** | Đọc nội dung văn bản từ PDF/DOCX/ảnh, bóc tách thành JSON có cấu trúc và tối ưu mô tả kinh nghiệm theo chuẩn STAR/XYZ. |
| **Tác nhân (Actors)** | Chính: Guest, Candidate \| Phụ: Hệ thống AI |
| **Mức độ ưu tiên** | Cao: hỗ trợ trực tiếp chất lượng đầu vào cho bước phân tích. |
| **Điều kiện kích hoạt** | Người dùng tải tệp CV, nhấn `Structure & Preview CV`, `Parse JD with AI` hoặc `Regenerate` tại mục AI CV Bullet Improver. |
| **Điều kiện tiên quyết** | Tệp đúng định dạng PDF/DOCX/ảnh, dung lượng `<= 5 MB`, không khóa mật khẩu. |
| **Điều kiện sau** | Văn bản CV được trích xuất (tối đa 20.000 ký tự); danh sách bullet gợi ý *Before/After* sẵn sàng áp dụng vào CV. |
| **Luồng sự kiện chính** | 1/ Gửi tệp tới `POST /api/cv/parse-file`; `cv-file-extractor.ts` kiểm tra magic bytes.<br/>2/ Trích xuất văn bản bằng `unpdf` (PDF), `mammoth` (DOCX) hoặc Vision Gemini/OpenAI (ảnh/PDF scan).<br/>3/ Gọi `POST /api/career-gap/parse-cv` hoặc `parse-jd` để cấu trúc hóa kỹ năng, năm kinh nghiệm và yêu cầu.<br/>4/ Khi cần cải thiện CV, gọi `POST /api/career-gap/rewrite-cv` để sinh các cặp *Before/After* STAR/XYZ. |
| **Luồng thay thế** | 2a/ Trình duyệt dùng fallback phía client (`pdf-client-fallback.ts`) nếu trích xuất PDF phía server cần hỗ trợ. |
| **Luồng ngoại lệ** | 1a/ Tệp rỗng, sai chữ ký định dạng hoặc > 5 MB → ném `CvExtractionError` (HTTP `400`/`413`).<br/>2b/ PDF có mật khẩu → trả mã lỗi `PDF_PASSWORD_PROTECTED`. |
| **Quy tắc & Phi chức năng** | Luôn chạy `redactPiiForLlm` và `wrapUntrustedContent` trước khi gửi CV sang LLM bên ngoài. |

**Bảng 3.19: Đặc tả Use Case `UC-05`: Onboarding và Xác minh doanh nghiệp**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Khai báo MST và nộp hồ sơ xác minh doanh nghiệp |
| **Mã Use Case** | `UC-05` (thuộc `UC05_OnboardingCongTy`) |
| **Mô tả Use Case** | Cho phép nhà tuyển dụng mới liên kết với doanh nghiệp hợp lệ thông qua MST và tài liệu giấy phép kinh doanh. |
| **Tác nhân (Actors)** | Chính: Recruiter |
| **Mức độ ưu tiên** | Cao: điều kiện tin cậy trước khi mở rộng quyền tuyển dụng. |
| **Điều kiện kích hoạt** | Recruiter truy cập `/recruiter/onboarding` và gửi biểu mẫu thông tin công ty. |
| **Điều kiện tiên quyết** | Đã đăng nhập `role = "recruiter"` và chưa gắn với doanh nghiệp (`companyId == null`). |
| **Điều kiện sau** | Tạo `CompanyJoinRequest` (`pending`) hoặc tạo `Company` (`unverified`) + `CompanyVerificationRequest` (`pending_review`). |
| **Luồng sự kiện chính** | 1/ Recruiter nhập thông tin công ty và MST (`taxCode`).<br/>2/ API `POST /api/recruiter/onboarding/company` kiểm tra trùng lặp `taxCode`.<br/>3/ Nếu MST chưa tồn tại, tạo `Company` (`verificationStatus = "unverified"`, `ownerId = user.id`) và gắn `user.companyId`.<br/>4/ Recruiter tải lên file GPKD qua `POST /api/recruiter/onboarding/document`.<br/>5/ Lưu nhị phân vào `CompanyVerificationRequest.documentData`, đổi `Company.verificationStatus = "pending_review"`. |
| **Luồng thay thế** | 2a/ MST đã tồn tại → tạo `CompanyJoinRequest` (`pending`) để chủ sở hữu công ty duyệt qua `PATCH /api/recruiter/join-requests/[id]`. |
| **Luồng ngoại lệ** | 4a/ File tải lên không hợp lệ → trả HTTP `400` và không thay đổi trạng thái công ty. |
| **Quy tắc & Phi chức năng** | `Company.taxCode` là duy nhất (`@unique`); chỉ thành viên hợp lệ mới được duyệt `CompanyJoinRequest`. |

**Bảng 3.20: Đặc tả Use Case `UC-06`: Đăng tin tuyển dụng và Kiểm duyệt 2 lớp**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Đăng tin tuyển dụng có kiểm duyệt lừa đảo tự động 2 lớp |
| **Mã Use Case** | `UC-06` (thuộc `UC06_QuanLyTinTuyenDung`) |
| **Mô tả Use Case** | Nhà tuyển dụng đăng tin mới (có hỗ trợ AI Auto-fill JD); hệ thống tự đánh giá rủi ro lừa đảo trước khi xuất bản. |
| **Tác nhân (Actors)** | Chính: Recruiter \| Phụ: Hệ thống AI (`JobModerationService`) |
| **Mức độ ưu tiên** | Cao: bảo vệ ứng viên khỏi tin tuyển dụng lừa đảo. |
| **Điều kiện kích hoạt** | Recruiter nhấn lưu tin mới tại `/recruiter` (`POST /api/recruiter/jobs`). |
| **Điều kiện tiên quyết** | Đã đăng nhập `role = "recruiter"` và có `companyId` hợp lệ. |
| **Điều kiện sau** | Tạo bản ghi `Job` ở trạng thái `approved` (công khai) hoặc `pending_moderation` (chờ Admin). |
| **Luồng sự kiện chính** | 1/ Recruiter điền thông tin tin tuyển dụng (hoặc nhấn AI Auto-fill JD).<br/>2/ API kiểm tra `salaryMin <= salaryMax`, chuẩn hóa `citySlug` và `skillSlugs`.<br/>3/ `assessJobModerationRisk` chạy Lớp 1 quét 14 cụm từ khóa lừa đảo có chống lách ký tự (`normalizeForModeration`).<br/>4/ Nếu Lớp 1 sạch, chạy Lớp 2 kiểm tra ngữ nghĩa bằng AI (timeout 4 giây).<br/>5/ Nếu an toàn, lưu `moderationStatus = "approved"`; nếu bị gắn cờ, lưu `"pending_moderation"` kèm `flaggedKeywords`. |
| **Luồng thay thế** | 4a/ Không có API key hoặc đang chạy Vitest → bỏ qua Lớp 2, giữ kết quả Lớp 1 (fail-open). |
| **Luồng ngoại lệ** | 2a/ `salaryMin > salaryMax` hoặc thiếu trường bắt buộc → trả HTTP `400`. |
| **Quy tắc & Phi chức năng** | Tin `pending_moderation` tuyệt đối không xuất hiện trên `/`, `/it-jobs`, `/companies` và `/career-gap`. |

**Bảng 3.21: Đặc tả Use Case `UC-07`: Sàng lọc ứng viên hàng loạt và Sinh câu hỏi phỏng vấn**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Sàng lọc AI hàng loạt (Batch Screening) và sinh câu hỏi phỏng vấn |
| **Mã Use Case** | `UC-07` (thuộc `UC07_SangLocUngVienAI`) |
| **Mô tả Use Case** | Chấm điểm xếp hạng tự động tối đa 20 CV/lượt cho một tin tuyển dụng và sinh bộ câu hỏi phỏng vấn bám sát lỗ hổng kỹ năng. |
| **Tác nhân (Actors)** | Chính: Recruiter \| Phụ: Hệ thống AI (`RecruiterScreenerService`) |
| **Mức độ ưu tiên** | Cao: tự động hóa nghiệp vụ chính phía nhà tuyển dụng. |
| **Điều kiện kích hoạt** | Recruiter nhấn `AI Screen Unscored` hoặc `Generate Questions` trong tab `Candidate Applications` tại `/recruiter`. |
| **Điều kiện tiên quyết** | Tin tuyển dụng thuộc công ty của Recruiter (`job.companyId === user.companyId`). |
| **Điều kiện sau** | Cập nhật `matchScore`, `screeningJson` và `interviewQuestionsJson` trên `JobApplication`. |
| **Luồng sự kiện chính** | 1/ Gọi `POST /api/recruiter/jobs/[id]/screen` với danh sách `applicationIds` hoặc `uploads` (`<= 20` CV).<br/>2/ Hệ thống kiểm tra giới hạn `MAX_SCREENING_BATCH_SIZE = 20` và quota.<br/>3/ `RecruiterScreenerService` nạp `SkillRubric` của tin, gọi `LlmClient` + `ScoringEngine` chấm điểm và xếp hạng từng hồ sơ.<br/>4/ Lưu `matchScore` và `screeningJson` (gồm nhận định điểm mạnh, rủi ro, trọng tâm phỏng vấn).<br/>5/ Khi nhấn `Generate Questions`, gọi `POST /api/recruiter/applications/[id]/interview-questions` để sinh 3–5 câu hỏi và lưu `interviewQuestionsJson`. |
| **Luồng thay thế** | 1a/ Recruiter nạp 3 CV mẫu để demo nhanh quy trình sàng lọc khi tin chưa có ứng viên. |
| **Luồng ngoại lệ** | 2a/ Số lượng CV vượt quá 20 → trả HTTP `400 Bad Request`. |
| **Quy tắc & Phi chức năng** | Badge điểm phân màu trực quan: `>= 75%` (xanh lá — *Strong Fit*), `50–74%` (vàng — *Potential*), `< 50%` (đỏ — *Weak Fit*). |

**Bảng 3.22: Đặc tả Use Case `UC-08`: Xử lý báo cáo vi phạm và Kiểm duyệt Admin**

| Thành phần | Nội dung chi tiết |
| :--- | :--- |
| **Tên Use Case** | Thẩm định xác minh công ty, kiểm duyệt tin và xử lý báo cáo vi phạm |
| **Mã Use Case** | `UC-08` (thuộc `UC08_QuanTriVaKiemDuyet`) |
| **Mô tả Use Case** | Quản trị viên xem xét hồ sơ GPKD, tin gắn cờ và báo cáo vi phạm từ người dùng, thực thi chế tài và lưu Audit Log. |
| **Tác nhân (Actors)** | Chính: Admin (`super_admin` / `moderator`) |
| **Mức độ ưu tiên** | Cao: duy trì an toàn và chất lượng toàn nền tảng. |
| **Điều kiện kích hoạt** | Admin thực hiện thao tác duyệt/từ chối/xử lý tại `/admin/verifications`. |
| **Điều kiện tiên quyết** | Đã đăng nhập tài khoản có `role = "admin"` hợp lệ. |
| **Điều kiện sau** | Cập nhật trạng thái đối tượng liên quan và ghi mới 1 bản ghi `AdminAuditLog`. |
| **Luồng sự kiện chính** | 1/ Admin xem thống kê tổng quan (`GET /api/admin/stats`) và chuyển giữa 4 tab (*Company Verifications*, *Job Moderation*, *Violation Reports*, *Users*).<br/>2/ Xem tài liệu GPKD (`/api/admin/verifications/[id]/document`) và duyệt/từ chối (`PATCH /api/admin/verifications/[id]`).<br/>3/ Kiểm duyệt tin gắn cờ (`PATCH /api/admin/jobs/[id]`: `approved`/`rejected`/`removed`).<br/>4/ Xử lý `JobReport` (`PATCH /api/admin/reports/[id]`): `dismiss`, `remove_job`, `warn_recruiter` hoặc `suspend_recruiter`.<br/>5/ Hệ thống ghi `AdminAuditLog` gồm `adminId`, `action`, `targetType`, `targetId`, `reason` và `metadataJson`. |
| **Luồng thay thế** | 4a/ Đình chỉ Recruiter trực tiếp qua `POST /api/admin/recruiters/[id]/suspend`. |
| **Luồng ngoại lệ** | 2a/ Từ chối xác minh nhưng thiếu lý do → chặn validate (HTTP `400`).<br/>1a/ Người dùng không phải Admin truy cập → trả HTTP `403`. |
| **Quy tắc & Phi chức năng** | Khi đình chỉ Recruiter, các tin đang mở của công ty liên quan bị đóng (`isActive = false`) và tài khoản bị chặn đăng nhập (`403`). |

### 3.5.3. Biểu đồ hoạt động (Activity Diagram)

![Hình 3.14: Biểu đồ hoạt động tổng quát hệ thống](../diagrams/exports/04_Activity/ACT00_TongQuat.png)

*Hình 3.14: Biểu đồ hoạt động tổng quát hệ thống*

Tổng hợp luồng hoạt động xuyên suốt từ lúc người dùng truy cập nền tảng, phân luồng theo 3 vai trò (*Candidate*, *Recruiter*, *Admin*) đến các điểm giao nhau chính như ứng tuyển, sàng lọc AI và kiểm duyệt.

![Hình 3.15: Biểu đồ hoạt động — Xác thực và Quản lý hồ sơ](../diagrams/exports/04_Activity/ACT01_XacThucVaHoSo.png)

*Hình 3.15: Biểu đồ hoạt động: Xác thực và Quản lý hồ sơ*

Thể hiện nhánh đăng ký mới (kèm gửi và đối chiếu hash token email), nhánh đăng nhập/1-Click Demo và thao tác cập nhật kỹ năng hồ sơ đồng bộ về `User.skills`.

![Hình 3.16: Biểu đồ hoạt động — Tìm kiếm việc làm và Ứng tuyển](../diagrams/exports/04_Activity/ACT02_TimKiemVaUngTuyen.png)

*Hình 3.16: Biểu đồ hoạt động: Tìm kiếm việc làm và Ứng tuyển*

Minh họa bước lọc tin công khai theo truy vấn chuẩn hóa SEO và quyết định kiểm tra tính toàn vẹn `cvText` trước khi gắn hoặc gỡ điểm AI trên bản ghi `JobApplication`.

![Hình 3.17: Biểu đồ hoạt động — Phân tích Career Gap AI](../diagrams/exports/04_Activity/ACT03_PhanTichCareerGap.png)

*Hình 3.17: Biểu đồ hoạt động: Phân tích Career Gap AI*

Biểu đồ làm rõ hai bước kiểm soát: nhánh *Cache Hit 7 ngày* theo `inputHash` (tránh trừ quota) và bước chuẩn hóa *Evidence-Gated Deterministic Scoring* sau khi nhận đầu ra từ AI Engine.

![Hình 3.18: Biểu đồ hoạt động — Bóc tách và Tối ưu CV](../diagrams/exports/04_Activity/ACT04_BocTachVaToiUuCV.png)

*Hình 3.18: Biểu đồ hoạt động: Bóc tách và Tối ưu CV*

Mô tả quy trình kiểm tra định dạng tệp (magic bytes, dung lượng ≤5 MB), rẽ nhánh engine trích xuất (`unpdf` / `mammoth` / Vision AI) và bước viết lại bullet CV theo ngữ cảnh lỗ hổng kỹ năng.

![Hình 3.19: Biểu đồ hoạt động — Onboarding và Xác minh công ty](../diagrams/exports/04_Activity/ACT05_OnboardingCongTy.png)

*Hình 3.19: Biểu đồ hoạt động: Onboarding và Xác minh công ty*

Thể hiện rẽ nhánh nghiệp vụ theo tính duy nhất của `taxCode`: xin gia nhập công ty đã có (`CompanyJoinRequest`) hoặc tạo doanh nghiệp mới và nộp chứng từ GPKD chờ Admin thẩm định.

![Hình 3.20: Biểu đồ hoạt động — Quản lý tin tuyển dụng](../diagrams/exports/04_Activity/ACT06_QuanLyTinTuyenDung.png)

*Hình 3.20: Biểu đồ hoạt động: Quản lý tin tuyển dụng*

Trình bày luồng nhập/auto-fill JD, kiểm tra ràng buộc lương và quy trình kiểm duyệt 2 lớp (từ khóa chống lách ký tự → kiểm tra ngữ nghĩa AI) trước khi xuất bản hoặc tạm giữ tin.

![Hình 3.21: Biểu đồ hoạt động — Sàng lọc ứng viên AI](../diagrams/exports/04_Activity/ACT07_SangLocUngVienAI.png)

*Hình 3.21: Biểu đồ hoạt động: Sàng lọc ứng viên AI*

Mô tả vòng lặp xử lý lô tối đa 20 CV, lưu trữ `screeningJson`/`matchScore`, sắp xếp lại bảng xếp hạng ứng viên và nhánh tùy chọn gọi AI sinh câu hỏi phỏng vấn.

![Hình 3.22: Biểu đồ hoạt động — Quản trị và Kiểm duyệt](../diagrams/exports/04_Activity/ACT08_QuanTriVaKiemDuyet.png)

*Hình 3.22: Biểu đồ hoạt động: Quản trị và Kiểm duyệt*

Bao quát các nhánh quyết định của Admin khi duyệt GPKD, duyệt/gỡ tin bị gắn cờ và áp dụng chế tài cho báo cáo vi phạm; mọi nhánh kết thúc đều bắt buộc ghi nhận `AdminAuditLog`.

### 3.5.4. Biểu đồ tuần tự (Sequence Diagram)

![Hình 3.23: Biểu đồ tuần tự — Đăng ký tài khoản và Xác minh email](../diagrams/exports/05_Sequence/SEQ01_DangKyVaXacMinhEmail.png)

*Hình 3.23: Biểu đồ tuần tự: Đăng ký tài khoản và Xác minh email*

Trình bày thứ tự trao đổi thông điệp từ `AuthModal` → `/api/auth/register` → `AuthService` (`scrypt`) → `Prisma DB` → `MailerService` và bước xác nhận lại qua `/api/auth/verify-email` trước khi kích hoạt tài khoản.

![Hình 3.24: Biểu đồ tuần tự — Phân tích Career Gap AI](../diagrams/exports/05_Sequence/SEQ02_PhanTichCareerGapAI.png)

*Hình 3.24: Biểu đồ tuần tự: Phân tích Career Gap AI*

Minh họa chi tiết luồng tương tác giữa `CareerGapStudio`, `/api/career-gap/analyze`, `RateLimitService` (cache 7 ngày & quota), `SkillRubric`, `LlmClient` (ẩn PII, bọc XML chống injection) và `ScoringEngine` trước khi ghi `CareerGapAnalysis`.

![Hình 3.25: Biểu đồ tuần tự — Ứng tuyển việc làm và Bảo toàn điểm AI](../diagrams/exports/05_Sequence/SEQ03_UngTuyenViecLam.png)

*Hình 3.25: Biểu đồ tuần tự: Ứng tuyển việc làm và Bảo toàn điểm AI*

Thể hiện cơ chế kiểm chứng hai lớp (trên giao diện `ApplyJobModal` và tại API `POST /api/applications`) nhằm đối chiếu `cvText` hiện tại với bản ghi `CareerGapAnalysis` gốc, bảo đảm không gắn điểm AI cũ cho CV đã chỉnh sửa.

![Hình 3.26: Biểu đồ tuần tự — Đăng tin tuyển dụng và Kiểm duyệt tự động 2 lớp](../diagrams/exports/05_Sequence/SEQ04_DangTinVaKiemDuyetAI.png)

*Hình 3.26: Biểu đồ tuần tự: Đăng tin tuyển dụng và Kiểm duyệt tự động 2 lớp*

Cho thấy trình tự gọi `POST /api/recruiter/jobs` qua `JobModerationService` (quét từ khóa chống lách ký tự trước, chỉ gọi AI semantic khi Lớp 1 sạch và có timeout 4 giây) rồi lưu trạng thái `approved` hoặc `pending_moderation`.

![Hình 3.27: Biểu đồ tuần tự — Sàng lọc ứng viên hàng loạt và Sinh câu hỏi phỏng vấn](../diagrams/exports/05_Sequence/SEQ05_SangLocUngVienVaCauHoiPV.png)

*Hình 3.27: Biểu đồ tuần tự: Sàng lọc ứng viên hàng loạt và Sinh câu hỏi phỏng vấn*

Thể hiện hai tương tác tách biệt trên `RecruiterDashboard`: chấm điểm hàng loạt (`POST /api/recruiter/jobs/[id]/screen`, tối đa 20 CV) và sinh bộ câu hỏi phỏng vấn cá nhân hóa (`POST /api/recruiter/applications/[id]/interview-questions`).

![Hình 3.28: Biểu đồ tuần tự — Admin duyệt hồ sơ xác minh doanh nghiệp](../diagrams/exports/05_Sequence/SEQ06_AdminDuyetXacMinhCongTy.png)

*Hình 3.28: Biểu đồ tuần tự: Admin duyệt hồ sơ xác minh doanh nghiệp*

Mô tả quy trình Admin tải xem tài liệu nhị phân GPKD từ `CompanyVerificationRequest.documentData`, gửi quyết định duyệt/từ chối kèm lý do (khi từ chối), cập nhật `Company.verificationStatus` và ghi `AdminAuditLog`.

![Hình 3.29: Biểu đồ tuần tự — Bóc tách file CV và Tối ưu nội dung bằng AI](../diagrams/exports/05_Sequence/SEQ07_BocTachVaToiUuCV.png)

*Hình 3.29: Biểu đồ tuần tự: Bóc tách file CV và Tối ưu nội dung bằng AI*

Trình bày chuỗi gọi từ upload file (`/api/cv/parse-file`), cấu trúc hóa CV (`/api/career-gap/parse-cv`) đến tối ưu bullet theo chuẩn STAR/XYZ (`/api/career-gap/rewrite-cv`) qua `LlmClient` có bảo vệ PII.

![Hình 3.30: Biểu đồ tuần tự — Onboarding doanh nghiệp mới và Yêu cầu gia nhập](../diagrams/exports/05_Sequence/SEQ08_OnboardingCongTyVaGiaNhap.png)

*Hình 3.30: Biểu đồ tuần tự: Onboarding doanh nghiệp mới và Yêu cầu gia nhập*

Làm rõ hai luồng API theo kết quả kiểm tra `taxCode`: gửi/duyệt `CompanyJoinRequest` đối với doanh nghiệp đã tồn tại hoặc tạo `Company` mới và nộp chứng từ qua `/api/recruiter/onboarding/document`.

![Hình 3.31: Biểu đồ tuần tự — Báo cáo tin vi phạm và Xử lý của Admin](../diagrams/exports/05_Sequence/SEQ09_BaoCaoViPhamVaXuLyAdmin.png)

*Hình 3.31: Biểu đồ tuần tự: Báo cáo tin vi phạm và Xử lý của Admin*

Liên kết trực tiếp hành động gửi báo cáo của ứng viên (`POST /api/jobs/[slug]/report`) với thao tác xử lý của Admin (`PATCH /api/admin/reports/[id]`) và bước đồng bộ hậu quả nghiệp vụ (gỡ tin, tăng `warningCount`, đình chỉ tài khoản, ghi `AdminAuditLog`).
