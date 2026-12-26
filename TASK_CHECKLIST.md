# TASK_CHECKLIST — CareerGap AI-V2.0 (Nâng cấp theo góp ý Giảng viên)

> **Quy tắc thực thi:** Thực hiện tuần tự từ trên xuống dưới theo mô hình nhánh `main ← develop ← nhánh con từng Task`. Không nhảy giai đoạn, không làm Task sau khi Task trước chưa đạt `[x]` và chưa Merge PR vào `develop`.

---

## Giai đoạn 1: Minh bạch & Chuẩn hóa Thuật toán tính năm kinh nghiệm (Ý #4)

- [x] **Task 1.1: Nâng cấp thuật toán gộp khoảng thời gian chồng lấn (Interval Merging) trong `cv-parser.ts`**
  - **Mục tiêu:** Giải quyết triệt để trường hợp ứng viên làm song song 2+ công ty cùng lúc (không cộng đúp năm kinh nghiệm), áp dụng đồng nhất cho **cả luồng AI thật (DeepSeek/Gemini/OpenAI) lẫn fallback**, mở rộng regex ngày tháng đa định dạng (`MM/YYYY`, `MM.YYYY`, `Jan 2022`, `Tháng 3/2023`, `Present/Nay`), tự bỏ qua mục Học vấn (`Education`), và trả thêm `experienceBreakdown` (`mergedYears`, `rawSumYears`, `overlappedMonths`, `calculationMethod`, `intervals[]`).
  - **File/Module tác động:**
    - `src/lib/cv-parser.ts` (`computeExperienceTimeline`, `DATE_RANGE_RE`, `buildCvLlmPrompts`, `normalizeLlmParsedCv`, `ParsedCvProfile`)
    - `tests/experience-timeline.test.ts` (mới)
  - **Phụ thuộc:** Không (Lõi nền tảng cho Giai đoạn 2 và 4).
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - `npx vitest run tests/experience-timeline.test.ts` PASS toàn bộ case (làm song song 2 công ty, 3 công ty lồng nhau, bỏ qua Education, định dạng `Jan 2022` / `Tháng 3/2023`, và hậu kiểm ghi đè khi LLM trả sai số cộng dồn).
    - Các test cũ liên quan `cv-parser` vẫn PASS 100%.

- [x] **Task 1.2: Hiển thị minh bạch số năm kinh nghiệm & thời gian trùng lặp trên UI**
  - **Mục tiêu:** Hiển thị rõ kết quả gộp khoảng thời gian trên giao diện xem trước CV ở `/career-gap` (ví dụ: *"2.5 năm kinh nghiệm thực tế · đã loại trừ 18 tháng làm song song ở 2 công ty"*), hỗ trợ song ngữ EN/VI.
  - **File/Module tác động:**
    - `src/components/CareerGapStudio.tsx`
    - `src/app/api/career-gap/parse-cv/route.ts` (đảm bảo trả đầy đủ `experienceBreakdown`)
  - **Phụ thuộc:** Task 1.1.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - Chạy thử `POST /api/career-gap/parse-cv` với CV có 2 khoảng thời gian chồng lấn → JSON trả đúng `experienceBreakdown.overlappedMonths > 0` và UI hiển thị badge giải thích rõ ràng ở cả EN và VI.

---

## Giai đoạn 2: Đề xuất công việc từ CV xếp hạng theo % (Ý #1)

- [x] **Task 2.1: Xây dựng Engine xếp hạng việc làm xác định & API `POST /api/jobs/recommend`**
  - **Mục tiêu:** Nhận file CV (`.pdf`/`.docx`) hoặc `cvText`, gọi `parseCvProfile()` **1 lần duy nhất** (kèm rate limit), sau đó chấm điểm xác định (`0–100%`) cho toàn bộ việc làm công khai (`isActive: true`, `moderationStatus: "approved"`) dựa trên độ khớp kỹ năng (80%, xử lý chính xác ranh giới từ cho `C#`, `.NET`, `C++`, `AI`) + độ khớp cấp bậc/năm kinh nghiệm đã gộp trùng lặp (20%), sắp xếp giảm dần theo `%`.
  - **File/Module tác động:**
    - `src/lib/job-recommender.ts` (mới)
    - `src/app/api/jobs/recommend/route.ts` (mới)
    - `tests/job-recommender.test.ts` (mới)
  - **Phụ thuộc:** Task 1.1.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - `npx vitest run tests/job-recommender.test.ts` PASS toàn bộ case (xếp hạng giảm dần đúng thứ tự, lọc chính xác kỹ năng đặc biệt, kiểm tra file lỗi/vượt 5 MB và rate limit 429).

- [x] **Task 2.2: Xây dựng giao diện `CvJobMatcher` trên `/it-jobs` và liên kết sang `/career-gap`**
  - **Mục tiêu:** Tích hợp khung tải CV (kéo thả `.pdf`/`.docx`, dán text, hoặc chọn nhanh CV mẫu) ngay đầu trang `/it-jobs`; sau khi phân tích, xếp hạng lại trực tiếp danh sách việc làm từ cao đến thấp với thanh `%` trực quan, tag kỹ năng khớp/thiếu, thông tin năm kinh nghiệm đã gộp trùng lặp, và nút **"Phân tích sâu bằng AI"** chuyển sang `/career-gap?job=<slug>` (mang theo CV qua `sessionStorage` để không cần upload lại).
  - **File/Module tác động:**
    - `src/components/CvJobMatcher.tsx` (mới)
    - `src/app/it-jobs/page.tsx`
    - `src/components/CareerGapStudio.tsx` (nhận CV chuyển sang từ `/it-jobs` & thêm link ngược xem tất cả việc phù hợp)
  - **Phụ thuộc:** Task 2.1.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - Truy cập `http://localhost:3000/it-jobs` trả `200 OK`, upload CV thật → danh sách job sắp xếp giảm dần theo `%`, bấm **"Phân tích sâu bằng AI"** mở `/career-gap?job=<slug>` có điền sẵn CV & Job mục tiêu.

---

## Giai đoạn 3: Format JD `.docx` chuẩn & Upload JD PDF/DOCX chống bịa thông tin (Ý #2)

- [x] **Task 3.1: Cài đặt `docx`, xây dựng Generator file mẫu JD chuẩn & API tải mẫu**
  - **Mục tiêu:** Cài package `docx`, xây dựng trình sinh file `CareerGap_JD_Template.docx` có mã nhận diện `[CAREERGAP_JD_TEMPLATE_V1]` và bảng 11 trường khớp 1-1 với form đăng tin tuyển dụng (có hướng dẫn ngắn cho HR).
  - **File/Module tác động:**
    - `package.json`, `package-lock.json`
    - `src/lib/jd-template-docx.ts` (mới)
    - `src/app/api/recruiter/jd-template/route.ts` (mới)
  - **Phụ thuộc:** Không (độc lập với Giai đoạn 2, làm tuần tự sau Task 2.2).
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - Gọi `GET /api/recruiter/jd-template` trả `200 OK`, `Content-Type` chuẩn `.docx`, mở được bằng `mammoth` không lỗi và chứa đủ 11 nhãn trường.

- [x] **Task 3.2: Nâng cấp `jd-parser.ts` (2 chế độ: Template xác định & AI tự do chống bịa) + API `POST /api/recruiter/parse-jd-file`**
  - **Mục tiêu:**
    - Đọc file `.pdf`/`.docx` (tái sử dụng `extractCvFromFile()` kiểm tra magic bytes & 5 MB), yêu cầu `requireRecruiter()` + rate limit.
    - **Chế độ 1 (File mẫu chuẩn):** `parseStructuredTemplateJd()` đọc trực tiếp từng trường theo nhãn — trường để trống trả `null`/`""`/`[]`.
    - **Chế độ 2 (File JD format khác bất kỳ):** `parseFreeformJdStrict()` dùng AI đọc theo ngữ cảnh với Zod schema `nullable()` cho mọi trường và luật **STRICT NO-HALLUCINATION** (tuyệt đối không tự bịa mức lương, thành phố, cấp bậc, phúc lợi khi file không đề cập), trả kèm `mode`, `extractedFields[]`, `missingFields[]`.
    - Mở rộng `createJobSchema` & `LEVEL_OPTIONS` hỗ trợ thêm `Intern` và `Fresher` (tương thích ngược 100% với dữ liệu & test cũ).
  - **File/Module tác động:**
    - `src/lib/jd-parser.ts`
    - `src/app/api/recruiter/parse-jd-file/route.ts` (mới)
    - `src/app/api/recruiter/jobs/route.ts`
    - `src/lib/job-filters.ts`
    - `tests/jd-template-and-strict-parser.test.ts` (mới)
  - **Phụ thuộc:** Task 3.1.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - `npx vitest run tests/jd-template-and-strict-parser.test.ts` PASS toàn bộ (round-trip file mẫu `.docx` có trường trống giữ `null`, file tự do thiếu lương/thành phố không bịa số, từ chối file giả mạo/quá 5 MB).

- [x] **Task 3.3: Tích hợp tải mẫu `.docx`, upload JD (PDF/DOCX), badge trạng thái trường & đủ 6 cấp bậc (`Intern`–`Lead`) trên `RecruiterDashboard.tsx`**
  - **Mục tiêu:** Thêm 2 nút **"Tải mẫu JD chuẩn (.docx)"** và **"Tải lên file JD (.pdf / .docx)"** vào form `Post New Job`; khi nạp từ file, xóa sạch giá trị mặc định cũ (`1500`–`2800`, `Mid-Senior`, `Ho Chi Minh`...), gắn badge xanh (*Đã trích xuất từ file*) và badge vàng (*Không có trong file — vui lòng tự nhập*), cho phép HR chỉnh sửa trực tiếp từng trường trước khi lưu.
  - **File/Module tác động:**
    - `src/components/RecruiterDashboard.tsx`
  - **Phụ thuộc:** Task 3.2.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - Test tay trên `/recruiter`: tải mẫu `.docx` → xóa trống 2 trường → upload lại → xác nhận 2 trường đó trống hoàn toàn + có badge vàng; thử file JD tự do → chỉnh sửa trực tiếp và bấm **Lưu tin tuyển dụng** thành công.

- [x] **Task 3.4: Chuẩn hóa 63 tỉnh/thành phố Việt Nam, `CityCombobox` có tìm kiếm & tách bạch bộ lọc `Remote`**
  - **Mục tiêu:** Gom danh sách 63 tỉnh/thành phố Việt Nam về 1 nguồn chân lý duy nhất (`src/lib/vietnam-cities.ts`, ghim TP.HCM/Hà Nội/Đà Nẵng lên đầu, hiển thị tiếng Việt có dấu khi chọn `VI`), tạo `CityCombobox.tsx` có ô tìm kiếm cho `RecruiterDashboard` và `HeroSearch`, tách bạch `City` và `Work Mode`, và nâng cấp `filterSerializedJobs()` để lọc `city=remote` khớp cả `workMode === "Remote"` lẫn `citySlug === "remote"`.
  - **File/Module tác động:**
    - `src/lib/vietnam-cities.ts` (mới)
    - `src/components/CityCombobox.tsx` (mới)
    - `src/lib/ui-helpers.ts`, `src/lib/job-filters.ts`, `src/lib/jd-parser.ts`, `src/lib/jd-template-docx.ts`
    - `src/app/api/recruiter/jobs/route.ts`, `src/app/api/recruiter/jobs/[id]/route.ts`
    - `src/components/HeroSearch.tsx`, `src/components/RecruiterDashboard.tsx`
    - `tests/vietnam-cities.test.ts` (mới)
  - **Phụ thuộc:** Task 3.3.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - `npx vitest run tests/vietnam-cities.test.ts tests/jd-template-and-strict-parser.test.ts tests/recruiter-jobs.test.ts` PASS 100%.

---

## Giai đoạn 4: Nâng cấp dữ liệu mẫu thực tế từ TopCV & 5 CV IT tự nhiên bằng `/humanizer` (Ý #3)

- [x] **Task 4.1: Khảo sát TopCV bằng `/chrome-devtools` & Biên soạn 5 CV IT tự nhiên bằng `/humanizer` + Xuất 5 file `.docx`**
  - **Mục tiêu:**
    - Dùng `/chrome-devtools` khảo sát cấu trúc, văn phong, dải lương thực tế trên `https://www.topcv.vn/viec-lam` (không sao chép nguyên văn bản quyền).
    - Dùng `/humanizer` viết 5 CV IT Việt Nam theo 5 ngữ cảnh thực tế: (1) Sinh viên năm cuối/Fresher Full-Stack, (2) Junior Frontend 1.5 năm, (3) Mid Backend làm song song 2 công ty (để demo Ý #4), (4) Senior Full-Stack/Tech Lead, (5) Người chuyển ngành từ QA/BA sang AI & Data.
    - Nạp 5 CV vào `src/lib/sample-cvs.ts`, kết nối bộ chọn 5 CV mẫu lên `/it-jobs` (`CvJobMatcher`) và `/career-gap` (`CareerGapStudio`), đồng thời tạo script xuất **5 file `.docx` thật** vào `demo-output/sample-cvs/`.
  - **File/Module tác động:**
    - `src/lib/sample-cvs.ts` (mới)
    - `scripts/generate-sample-cvs.ts` (mới)
    - `demo-output/sample-cvs/*.docx` (5 file mới)
    - `src/components/CareerGapStudio.tsx`, `src/components/CvJobMatcher.tsx`
  - **Phụ thuộc:** Task 2.2, Task 3.1.
  - **Cách kiểm chứng (DoD):**
    - 5 file `.docx` trong `demo-output/sample-cvs/` mở đọc tốt bằng `extractCvFromFile()`.
    - Upload CV #3 (*Nguyễn Đức Anh*) cho ra đúng số năm kinh nghiệm đã gộp trùng lặp (`overlappedMonths > 0`).
    - Nội dung 5 CV đã qua rà soát `/humanizer` (không có khuôn mẫu AI rập khuôn).

- [x] **Task 4.2: Làm mới dữ liệu việc làm (bổ sung tin mẫu `Intern` & `Fresher`) & ứng viên mẫu tự nhiên trong `prisma/seed.ts`**
  - **Mục tiêu:** Nâng cấp văn phong mô tả, yêu cầu, quyền lợi các tin tuyển dụng IT và hồ sơ ứng viên mẫu trong `prisma/seed.ts` cho tự nhiên như thị trường tuyển dụng IT Việt Nam thực tế, giữ nguyên toàn bộ slug/ID và email tài khoản demo (`demo@careergapai.vn`, `recruiter@careergapai.vn`, `admin@careergapai.vn`, `quan.tran@sample.vn`...) để không phá vỡ bất kỳ test cũ nào.
  - **File/Module tác động:**
    - `prisma/seed.ts`
    - `src/components/RecruiterDashboard.tsx` (cập nhật text `SAMPLE_BATCH_CVS` tự nhiên hơn, giữ nguyên 3 email mẫu)
  - **Phụ thuộc:** Task 4.1.
  - **Cách kiểm chứng (DoD):**
    - `npm run db:seed` chạy thành công không lỗi.
    - Toàn bộ bộ test cũ (`tests/api-routes.test.ts`, `tests/career-gap-e2e.test.ts`, ...) PASS 100%.

---

## Giai đoạn 5: Kiểm thử toàn hệ thống, Cập nhật Hướng dẫn Demo & Đóng gói Bàn giao

- [ ] **Task 5.1: Chạy kiểm thử toàn diện (Typecheck, Vitest, Production Build) & Cập nhật `TESTING_AND_DEMO_GUIDE.md`**
  - **Mục tiêu:** Xác minh toàn bộ hệ thống không lỗi biên dịch, 100% test tự động PASS (cả cũ lẫn mới), build production thành công, và cập nhật kịch bản kiểm thử/demo cho 4 tính năng mới trong `TESTING_AND_DEMO_GUIDE.md`.
  - **File/Module tác động:**
    - `TESTING_AND_DEMO_GUIDE.md`
  - **Phụ thuộc:** Task 4.2.
  - **Cách kiểm chứng (DoD):**
    - `npm run typecheck` thoát mã `0`.
    - `npx vitest run --fileParallelism=false` PASS 100%.
    - `npm run build` thoát mã `0`.

- [ ] **Task 5.2: Đóng gói Bộ tài liệu bàn giao (`.docx` cho người dùng 0% IT theo skill `client-handover-docx` + tài liệu kỹ thuật nội bộ)**
  - **Mục tiêu:** Bàn giao tách bạch (1) Tài liệu hướng dẫn sử dụng `.docx` cho người dùng cuối kèm ảnh chụp màn hình thật có khoanh số (`docs/handover/`) tuân thủ skill `client-handover-docx`, và (2) Tài liệu kỹ thuật/vận hành nội bộ (cấu hình `.env`, cảnh báo chi phí AI/Billing Alert, hướng dẫn build/deploy).
  - **File/Module tác động:**
    - `docs/handover/*` (mới)
  - **Phụ thuộc:** Task 5.1.
  - **Cách kiểm chứng (DoD):**
    - File `.docx` mở chuẩn, ảnh chụp màn hình thật đúng phiên bản mới nhất, có đủ hướng dẫn vận hành & cảnh báo chi phí trước khi mở PR từ `develop` vào `main`.
