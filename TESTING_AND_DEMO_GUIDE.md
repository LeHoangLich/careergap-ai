# Hướng dẫn Kiểm thử Toàn diện & Kịch bản Demo — CareerGap AI

Tài liệu này cung cấp quy trình kiểm thử thủ công chi tiết từng bước cho **toàn bộ trang web CareerGap AI** (`http://localhost:3000`), phân chia theo từng vai trò người dùng kèm **kết quả mong đợi** rõ ràng. Có thể dùng làm checklist QA trước khi nộp/deploy hoặc làm kịch bản demo trực tiếp.

---

## Bước 0 — Chuẩn bị môi trường & Kiểm thử tự động (CLI)

Chạy các lệnh sau tại thư mục gốc dự án:

- [ ] **1. Khôi phục dữ liệu mẫu chuẩn**:
  ```bash
  npm run db:seed
  ```
  - **Kết quả mong đợi**: Terminal báo seed thành công (demo user, 7 công ty, 15+ jobs, 24 skill tags, 6 bài viết, 36 skill rubrics).

- [ ] **2. Kiểm tra TypeScript & Toàn bộ Unit/Integration Tests**:
  ```bash
  npm run typecheck
  npm test
  ```
  - **Kết quả mong đợi**:
    - `tsc --noEmit` thoát mã `0` (không lỗi kiểu dữ liệu).
    - `vitest run` pass toàn bộ **26/26 file test (175/175 tests)**.

- [ ] **3. Khởi động server & Kiểm tra Health API**:
  ```bash
  npm run dev
  ```
  - Mở trình duyệt tới `http://localhost:3000/api/health`.
  - **Kết quả mong đợi**: Trả về HTTP `200`, hiển thị trạng thái kết nối database OK và AI provider đang cấu hình (`deepseek` / `gemini` / `openai` / `mock`).

- [ ] **4. Bật Chrome DevTools (`F12`)**:
  - Mở sẵn tab **Console** và tab **Network** (chọn bộ lọc `Fetch/XHR`) trong suốt quá trình test để theo dõi nếu có lỗi JS đỏ hoặc API `4xx`/`5xx` bất thường.
  - *(Lưu ý: Nếu dùng trình duyệt có cài extension như Urban VPN, nên mở bằng **cửa sổ Ẩn danh / Incognito** để tránh extension tự chèn thuộc tính `bis_skin_checked` gây cảnh báo Hydration của React).*

### Tài khoản mẫu mặc định (sau khi seed)

| Vai trò | Email | Cách đăng nhập |
| :--- | :--- | :--- |
| **Candidate (Demo)** | `demo@careergapai.vn` | Nút **1-Click Demo Candidate** trong modal Sign In |
| **Recruiter (Sandbox)** | `recruiter@careergapai.vn` | Nút **Demo Recruiter (Sandbox)** trong modal Sign In |
| **Admin** | `admin@careergapai.vn` | Đăng nhập bằng email/mật khẩu đã seed trong `prisma/seed.ts` |

---

## Phần 1 — Kiểm thử vai trò Khách chưa đăng nhập (Guest)

### 1.1. Trang chủ (`http://localhost:3000/`)
- [ ] **Đổi ngôn ngữ EN ↔ VI**: Bấm nút chuyển ngôn ngữ trên Navbar, sau đó nhấn `F5` tải lại trang.
  - **Kết quả mong đợi**: Toàn bộ menu, tiêu đề Hero, các mục nội dung chuyển sang tiếng Việt/Anh tương ứng; sau khi `F5` vẫn giữ nguyên ngôn ngữ đã chọn (lưu qua cookie `vi_locale`).
- [ ] **Tìm kiếm & Autocomplete**: Gõ `React` vào ô tìm kiếm Hero → chọn thành phố `Ho Chi Minh` → bấm tìm.
  - **Kết quả mong đợi**: Dropdown gợi ý hiển thị dữ liệu từ `/api/v1/tags/populars`; khi bấm tìm sẽ điều hướng sang `/it-jobs?q=react&city=ho-chi-minh`.
- [ ] **Lọc kỹ năng ký tự đặc biệt**: Trên trang chủ, bấm lần lượt các chip kỹ năng `C#`, `.NET`, `C++`, `AI`.
  - **Kết quả mong đợi**: Mỗi chip lọc đúng danh sách job yêu cầu kỹ năng đó (ví dụ `AI` chỉ khớp từ `AI` độc lập, không khớp nhầm chữ `email`/`detail`).
- [ ] **Card Top Employers (không tràn chữ)**: Kiểm tra card có tên công ty dài (như `Toshiba Software Development Vietnam`).
  - **Kết quả mong đợi**: Tên công ty tự rút gọn bằng dấu `...` nằm gọn trong khung card, không đẩy badge sao `★ 4.5` ra ngoài và không gây thanh cuộn ngang.
- [ ] **Expertise Accordion & Feedback Widget**:
  - Bấm `Expand all` / `Collapse all` ở mục chuyên môn → mở/đóng mượt mà.
  - Bấm nút **Feedback / Góp ý** ở cạnh phải màn hình → thử bấm gửi khi để trống (bị chặn validation) → điền đủ chủ đề, email, số sao, nội dung rồi gửi → **Kết quả mong đợi**: `POST /api/feedback` trả về `201`.

### 1.2. Đồng nhất số lượng Job công khai
- [ ] Mở lần lượt 4 trang:
  1. Trang chủ `/` (tiêu đề Hero & thẻ Browse IT Jobs)
  2. `/it-jobs` (số lượng kết quả khi chưa lọc)
  3. `/companies` (badge tổng số vị trí đang mở)
  4. `/career-gap` (số lượng lựa chọn trong dropdown `Select an Open IT Job`)
  - **Kết quả mong đợi**: Số lượng việc làm hiển thị trên **cả 4 trang phải khớp nhau 100%** (chỉ tính các job `isActive: true` và `moderationStatus: "approved"`).

### 1.3. Trang Công ty, Blog & Trang 404
- [ ] **Trang Công ty (`/companies`)**: Kiểm tra danh sách 8 công ty, badge `Top Employer` / `Nhà tuyển dụng Hàng đầu` đổi theo EN/VI, bấm `View role` và `Filter on board` hoạt động đúng.
- [ ] **Trang Blog (`/blog` & `/blog/[slug]`)**: Mở 1 bài viết bất kỳ → kiểm tra nội dung đầy đủ theo ngôn ngữ đang chọn và 3 bài viết liên quan (`Related Guides`).
- [ ] **Trang không tồn tại (404)**: Truy cập `http://localhost:3000/blog/trang-khong-ton-tai`.
  - **Kết quả mong đợi**: Hiển thị trang 404 tùy chỉnh (`src/app/not-found.tsx`) rõ ràng (kể cả khi máy bật Dark Mode), hỗ trợ song ngữ EN/VI với 2 nút **Về trang chủ** (`/`) và **Khám phá việc làm IT** (`/it-jobs`).

### 1.4. Kiểm tra chặn phân quyền Guest
- [ ] Truy cập `/my-applications`, `/recruiter`, `/recruiter/onboarding`, `/admin/verifications` khi chưa đăng nhập.
  - **Kết quả mong đợi**: Không bị lỗi `500` hay crash; hiển thị màn hình yêu cầu đăng nhập đúng vai trò (hoặc `403 — Admin Access Required` ở `/admin/verifications`), và nội dung thông báo đổi sang tiếng Việt khi chọn `VI`.

---

## Phần 2 — Kiểm thử Xác thực (Auth) & Xác minh Email

- [ ] **Đăng nhập sai thông tin**: Bấm `Sign In` → nhập email/mật khẩu sai → bấm đăng nhập.
  - **Kết quả mong đợi**: `POST /api/auth/login` trả về `401`, hiển thị thông báo lỗi inline ngay trong modal.
- [ ] **Đăng ký Candidate mới**: Mở tab `Create Account` → chọn `Candidate` → nhập Họ tên, Email mới, Mật khẩu (`>= 8` ký tự) → bấm đăng ký.
  - **Kết quả mong đợi**: Trả về `201`, tự động đăng nhập, Navbar hiện `My Applications`.
- [ ] **Đăng ký Recruiter mới**: Đăng xuất → mở `Create Account` → chọn `Recruiter`.
  - **Kết quả mong đợi**: Hiện thêm ô **Phone Number** và gợi ý mật khẩu mạnh (chữ hoa, chữ thường, số). Sau khi đăng ký (`201`), hệ thống thông báo yêu cầu xác minh email.
- [ ] **Kiểm tra trang `/verify-email`**:
  - Truy cập `/verify-email` (không có token) và `/verify-email?token=token-sai`.
  - **Kết quả mong đợi**: `POST /api/auth/verify-email` trả `400`, hiển thị trạng thái xác thực thất bại kèm nút quay về trang chủ.
- [ ] **Đăng nhập 1-Click Demo Candidate**: Bấm `1-Click Demo Candidate`.
  - **Kết quả mong đợi**: `POST /api/auth/demo` trả `200`, đăng nhập `Nguyen Minh Khoa` (`demo@careergapai.vn`).

---

## Phần 3 — Kiểm thử vai trò Ứng viên (Candidate) & AI Career Gap Studio

*(Thực hiện khi đang đăng nhập bằng tài khoản **Demo Candidate** `Nguyen Minh Khoa`)*

### 3.1. Hồ sơ & Đồng bộ kỹ năng (`/profile` → `/career-gap`)
- [ ] Mở `/profile`, thêm 1 kỹ năng mới (ví dụ `Kubernetes`) → bấm `Save Profile` → nhấn `F5`.
  - **Kết quả mong đợi**: `PATCH /api/profile` trả `200`; sau khi `F5`, kỹ năng mới vẫn được lưu.
- [ ] Chuyển sang `/career-gap`.
  - **Kết quả mong đợi**: Mục `Current Skills` tự động điền sẵn toàn bộ kỹ năng vừa lưu từ `/profile`.

### 3.2. Kiểm thử chống chấm điểm AI ảo (Evidence-Gated Scoring)
- [ ] Trên `/career-gap`:
  1. Để **trống hoàn toàn** ô `CV Summary & Experience`.
  2. Trong `Current Skills`, chỉ giữ 5 kỹ năng không liên quan (`TypeScript`, `React`, `JavaScript`, `Git`, `REST API`) — bỏ chọn các kỹ năng AI/Cloud nếu có.
  3. Chọn mục tiêu `AI Infrastructure & MLOps Engineer` (`AI, Python, AWS, Docker, Kubernetes`).
  4. Bấm `Analyze My Career Gap`.
  - **Kết quả mong đợi**: Hệ thống **không chặn** phân tích bằng skill tags, nhưng bắt buộc trả về **`0% Match`** (`0 matched`, `0 to deepen`, `5 missing`, tất cả 5 kỹ năng yêu cầu đều ở mức `0 / N` — không bị AI chấm ảo 40%).

### 3.3. Kiểm thử Cache 7 ngày & Bảo vệ Quota
- [ ] Giữ nguyên dữ liệu vừa test ở mục 3.2 và bấm `Analyze My Career Gap` thêm **1 lần nữa**.
  - **Kết quả mong đợi**: Kết quả trả về có nhãn `Cached`, và số lượt phân tích còn lại trong ngày (`remaining / 15`) **không bị trừ thêm**.

### 3.4. Kiểm thử CV Parser & JD Parser
- [ ] Bấm `Load Sample Developer CV` → bấm `Structure & Preview CV`.
  - **Kết quả mong đợi**: `POST /api/career-gap/parse-cv` trả `200`. Các mục kinh nghiệm (`Senior Full-Stack Engineer`, `Backend Developer`) **không hiển thị động từ** (`Architected`, `Built resilient`) ở cột tên công ty. Bấm `Apply skills` để đồng bộ kỹ năng vào `Current Skills`.
- [ ] Chuyển sang mục `Custom Target Role`, dán một đoạn JD (>= 30 ký tự) có cả mục *Requirements* và *Nice to have*, bấm `Parse JD with AI`.
  - **Kết quả mong đợi**: `POST /api/career-gap/parse-jd` trả `200`, tự điền Role, Level, `Must-have` và `Nice-to-have` (không trùng lặp giữa 2 nhóm).

### 3.5. Phân tích đầy đủ, Diff, Checklist & Export
- [ ] Chọn `Roadmap Preferences` (ví dụ `10h/tuần`, `8 tuần`, `Product`) rồi bấm `Analyze My Career Gap`.
  - **Kết quả mong đợi**: Trả về điểm `Match %`, bảng `Skill Evidence & Rubric Breakdown`, và lộ trình 3–4 giai đoạn có tổng số giờ nằm trong ngân sách (`<= 80h`).
- [ ] Chạy thêm 1 phân tích cho role khác (ví dụ `Senior Rust Systems Engineer`).
  - **Kết quả mong đợi**: Mục **Before / After Progress Diff** không tự ghép đôi với role cũ (`AI Infrastructure & MLOps Engineer`) để báo sai `Gaps closed`.
- [ ] **Tick nhanh Checklist**: Tick liên tiếp 2 ô trong lộ trình (`0/12 → 2/12`), đợi 1 giây rồi nhấn `F5`, chọn lại bản phân tích đó từ `Recent Analyses`.
  - **Kết quả mong đợi**: Tiến độ vẫn giữ đủ **`2/12`**, không bị mất 1 ô do race condition.
- [ ] Bấm `Export (.md)` → tải về file `careergap-<ten-role>.md` chứa đầy đủ trạng thái `[x]`/`[ ]`.
- [ ] Bấm xóa 1 bản ghi trong `Recent Analyses` → `DELETE /api/career-gap/history/[id]` trả `200` và biến mất khỏi danh sách.

### 3.6. Kiểm thử Modal Report & Apply (`/it-jobs/[slug]` → `/my-applications`)
- [ ] Mở trang chi tiết 1 job đã phân tích (ví dụ `/it-jobs/mlops-ai-infrastructure-engineer-fpt`).
- [ ] **Test Modal `Report Job`** (đang ở ngôn ngữ `EN`): Bấm `Report Job`.
  - **Kết quả mong đợi**: Modal có `role="dialog"`, danh sách lý do hiển thị bằng **tiếng Anh**, bấm phím `Escape` hoặc click ra ngoài sẽ đóng modal.
- [ ] **Test Modal `Apply Now` (Toàn vẹn điểm AI)**:
  1. Bấm `Apply Now` → quan sát thấy badge `Attached AI Match Score` đang gắn theo bản phân tích cũ.
  2. Xóa nội dung CV trong ô textarea và gõ nội dung khác (ví dụ: *"Barista with 2 years experience making espresso and latte art. No coding experience."*).
  - **Kết quả mong đợi**: Badge điểm AI cũ **lập tức bị gỡ bỏ** kèm thông báo CV đã thay đổi.
  3. Bấm `Submit Application` → mở `/my-applications`.
  - **Kết quả mong đợi**: Đơn vừa nộp hiển thị trạng thái `Pending` và **không bị gắn nhầm điểm AI cũ**; mở DevTools kiểm tra `document.querySelectorAll('main').length === 1`.

---

## Phần 4 — Kiểm thử vai trò Nhà tuyển dụng (Recruiter)

*(Đăng xuất Candidate → Đăng nhập bằng **Demo Recruiter (Sandbox)** `Tran Quoc Bao`)*

### 4.1. Onboarding & Song ngữ (`/recruiter/onboarding`)
- [ ] Mở `/recruiter/onboarding` ở cả 2 chế độ **EN** và **VI**.
  - **Kết quả mong đợi**: Hiển thị trạng thái `Verified Employer` / `Nhà tuyển dụng đã xác minh` (`CareerGap Sandbox Studio`), toàn bộ tiêu đề và nút bấm chuyển ngữ chính xác.

### 4.2. Tab `Job Postings` (`/recruiter`)
- [ ] Bấm `Post New Job` → nhập text vào `Quick AI JD Auto-Fill` → bấm `Parse JD`.
  - **Kết quả mong đợi**: `POST /api/career-gap/parse-jd` trả `200`, tự điền Title, Skills, Level, Summary, Description.
- [ ] Thử nhập `Salary Min > Salary Max` rồi bấm lưu.
  - **Kết quả mong đợi**: Bị chặn báo lỗi (`400`).
- [ ] Thử tạo 1 tin mới có chứa từ khóa nghi ngờ lừa đảo (ví dụ: `"đặt cọc"`, `"việc nhẹ lương cao"`).
  - **Kết quả mong đợi**: Tin được lưu nhưng bị tự động gắn cờ `pending_moderation` và **không xuất hiện** trên trang công khai `/it-jobs`.

### 4.3. Tab `Candidate Applications` (`/recruiter`)
- [ ] Chọn một tin tuyển dụng và kiểm tra nút `Load 3 Sample CVs`:
  - Nếu job chưa đủ 3 CV mẫu → bấm `Load 3 Sample CVs` để nạp.
  - **Kết quả mong đợi**: Khi job đã có đủ 3 CV mẫu (`quan.tran@sample.vn`, `mai.le@sample.vn`, `duc.pham@sample.vn`), nút tự động **disabled** và đổi nhãn thành `Sample CVs Loaded` / `Đã nạp đủ 3 CV mẫu` (không thể nạp trùng).
- [ ] Kiểm tra nút `AI Screen Unscored`:
  - **Kết quả mong đợi**: Khi không còn ứng viên nào chưa chấm điểm, nút này bị **disabled** (không cho bấm gây tốn quota oan).
- [ ] Kiểm tra màu badge điểm AI & nội dung tóm tắt:
  - **Kết quả mong đợi**: Điểm `>= 75%` màu xanh lá (`emerald`), `50–74%` màu vàng/cam (`amber`), `< 50%` (`Weak Fit`) màu đỏ (`rose`). Phần `AI Match Breakdown` của các lượt chấm mới viết theo góc nhìn tuyển dụng, **không chứa chữ `"roadmap"` / `"lộ trình"`**.
- [ ] Đổi trạng thái 1 ứng viên (`Pending` → `Shortlisted`) → `F5` xác nhận vẫn giữ `Shortlisted`.
- [ ] Bấm `Generate Questions` trong mục `AI Interview Questions` → kiểm tra sinh 3–5 câu hỏi kèm độ khó (`Core` / `Deep-Dive` / `Scenario`) và tiêu chí `Look for:`.

---

## Phần 5 — Kiểm thử vai trò Quản trị viên (Admin)

*(Đăng xuất Recruiter → Đăng nhập tài khoản Admin `admin@careergapai.vn`)*

- [ ] **Kiểm tra nhận diện role ngay khi login**:
  - **Kết quả mong đợi**: `POST /api/auth/login` trả về `role: "admin"` và `adminTier`; Navbar hiển thị ngay liên kết tới `/admin/verifications` mà không cần tải lại trang.
- [ ] **Kiểm tra 4 tab trên `/admin/verifications`** (và kiểm tra `document.querySelectorAll('main').length === 1` trên Console):
  1. **Verifications**: Xem hồ sơ xác minh, mở thử tài liệu giấy phép (`/api/admin/verifications/[id]/document`), thử duyệt/từ chối (từ chối bắt buộc nhập lý do).
  2. **Job Moderation**: Tìm tin chứa từ khóa nhạy cảm đã tạo ở Phần 4.2 → bấm `Approve` hoặc `Reject`/`Remove`, kiểm tra trạng thái hiển thị trên `/it-jobs` thay đổi tương ứng.
  3. **Violation Reports**: Xử lý 1 báo cáo vi phạm (`dismiss`, `remove_job`, `warn_recruiter`, `suspend_recruiter`).
  4. **Users**: Kiểm tra phân quyền `super_admin` vs `moderator`; thử đình chỉ (`Suspend`) 1 tài khoản Recruiter → **Kết quả mong đợi**: Toàn bộ tin tuyển dụng đang mở của công ty đó tự động bị đóng (`isActive: false`) và tài khoản bị đình chỉ không thể đăng nhập lại (`403`).

---

## Phần 6 — Gợi ý Kịch bản Demo nhanh (5–7 phút)

Nếu trình bày demo trực tiếp trước giảng viên/hội đồng, bạn có thể đi theo mạch câu chuyện 4 bước liên hoàn sau:

1. **Giới thiệu & Khám phá (1 phút)**: Trang chủ `/` → đổi ngôn ngữ **EN ↔ VI** → tìm kiếm kỹ năng `C#` / `AI` → nhấn mạnh lọc chính xác và đồng bộ số lượng job (`16`) trên toàn hệ thống.
2. **Trải nghiệm Ứng viên & AI Career Gap Studio (2.5 phút)**: Đăng nhập **1-Click Demo Candidate** → vào `/profile` thêm skill → qua `/career-gap` cho thấy skill tự đồng bộ → tải CV mẫu → `Structure & Preview CV` → `Analyze My Career Gap` → giới thiệu **Evidence-Gated Scoring** (trích dẫn bằng chứng từng skill theo rubric), **Checklist lộ trình** và **Export `.md`**. Sau đó qua `/it-jobs/[slug]` bấm `Apply Now` → sửa CV để chứng minh hệ thống tự gỡ điểm AI cũ chống gian lận.
3. **Trải nghiệm Nhà tuyển dụng & AI Screening (2 phút)**: Chuyển sang **Demo Recruiter (Sandbox)** → `/recruiter` → tạo/auto-fill JD bằng AI → sang tab `Candidate Applications` cho thấy bảng xếp hạng ứng viên theo AI Match Score, màu badge theo mức độ phù hợp (`Strong Fit` / `Potential` / `Weak Fit`), và sinh **AI Interview Questions** theo từng lỗ hổng kỹ năng của ứng viên.
4. **Kiểm soát hệ thống & Admin (1 phút)**: Cho thấy cơ chế kiểm duyệt tự động từ khóa nhạy cảm (`pending_moderation`), trang 404 thân thiện, và bộ test tự động (`npx vitest run --fileParallelism=false`).

---

## Phần 7 — Kiểm thử các Tính năng Nâng cấp mới (Theo góp ý Giảng viên)

### 7.1. Minh bạch năm kinh nghiệm & Gộp khoảng thời gian chồng lấn (`/career-gap` & `/it-jobs`)
- [ ] Tải lên file CV có làm song song 2 công ty (VD: `demo-output/sample-cvs-topcv/03_Nguyen_Duc_Anh_Mid_Backend_SongSong2CongTy.docx` hoặc file PDF tương ứng đã xuất từ TopCV) → bấm `Structure & Preview CV`.
  - **Kết quả mong đợi**: Hệ thống **không cộng đúp** (`02/2022–12/2024` + `08/2022–08/2024` = tổng thô `4.8` năm), mà trả về chính xác **`2.8 năm thực tế`** kèm badge vàng **"Đã loại trừ 24 tháng làm song song"** (áp dụng nhất quán ở cả DeepSeek AI thật lẫn fallback, và tự bỏ qua mục Học vấn).

### 7.2. Đề xuất công việc từ CV xếp hạng theo `%` (`/it-jobs` → `/career-gap`)
- [ ] Truy cập `/it-jobs` → bấm **`Tải CV (.pdf / .docx)`** (thử lần lượt CV Fresher #1 và CV Senior #4).
  - **Kết quả mong đợi**: `POST /api/jobs/recommend` trả `200`, danh sách toàn bộ 19 việc làm tự động sắp xếp giảm dần từ cao xuống thấp theo `%` kèm thanh tiến trình màu (`Strong Fit` / `Potential` / `Needs Upskilling`) và đánh dấu kỹ năng khớp (`✓`) / thiếu.
- [ ] Bấm **`Phân tích sâu bằng AI`** ở thẻ việc làm #1.
  - **Kết quả mong đợi**: Điều hướng sang `/career-gap?job=<slug>` và **tự điền sẵn nội dung CV & kỹ năng** qua `sessionStorage` mà không cần upload lại.

### 7.3. Mẫu JD `.docx` chuẩn, Upload JD tự do chống bịa thông tin, 6 Cấp bậc & 63 Tỉnh/Thành (`/recruiter`)
- [ ] Trong form **Đăng tin mới** trên `/recruiter`, bấm **`Tải mẫu JD chuẩn (.docx)`** → tải `CareerGap_JD_Template.docx` (`GET /api/recruiter/jd-template`).
- [ ] Bấm **`Tải lên file JD (.pdf / .docx)`** chọn `demo-output/sample-jds/JD_Mau_Chuan_ThieuLuongVaPhucLoi_Intern.docx` (cố tình để trống Lương & Phúc lợi).
  - **Kết quả mong đợi**: Chế độ đọc xác định (`template`) điền đúng các trường có dữ liệu (`✓ Từ file`), còn **Lương Min/Max và Phúc lợi để trống hoàn toàn** kèm badge vàng `! Không có trong file` (tuyệt đối không tự điền mặc định `1500–2800`).
- [ ] Thử upload file JD khác hoàn toàn format mẫu: `demo-output/sample-jds/JD_TuDo_Junior_FE_ThieuLuongVaThanhPho.docx`.
  - **Kết quả mong đợi**: Chế độ AI đọc ngữ cảnh (`ai_freeform`) trích xuất đúng kỹ năng/cấp bậc/hình thức, giữ trống các trường thiếu (Thành phố, Lương, Phúc lợi) để HR chỉnh sửa trực tiếp trước khi lưu.
- [ ] Kiểm tra chọn **6 cấp bậc** (`Intern`, `Fresher`, `Junior`, `Mid-Senior`, `Senior`, `Lead`) và **63 tỉnh/thành phố Việt Nam** (gõ `Cần Thơ` hoặc `can tho` vào ô tìm kiếm `CityCombobox`, kiểm tra lọc `Remote` trên `/it-jobs` khớp cả `workMode = "Remote"`).

### 7.4. Bộ file dữ liệu mẫu phục vụ demo nội bộ (không hiển thị nút mẫu trên web)
- **5 CV IT bố cục TopCV (`/humanizer`)**: `demo-output/sample-cvs-topcv/` (sinh lại bất cứ lúc nào bằng `npx tsx scripts/generate-sample-cvs.ts`).
- **4 JD mẫu (2 đúng template chuẩn + 2 tự do)**: `demo-output/sample-jds/`.
