export interface SampleCvItem {
  id: string;
  candidateName: string;
  fileName: string;
  labelVi: string;
  labelEn: string;
  contextVi: string;
  contextEn: string;
  badgeVi: string;
  badgeEn: string;
  cvTextVi: string;
  cvTextEn: string;
}

/**
 * 5 realistic Vietnamese IT CVs across 5 distinct career contexts,
 * written in plain human style (no AI-sounding clichés or inflated phrasing).
 * Profile #3 intentionally includes concurrent employment to demonstrate
 * overlapping-interval merging in experience calculation.
 */
export const SAMPLE_IT_CVS: readonly SampleCvItem[] = [
  {
    id: "fresher-fullstack",
    candidateName: "Trần Gia Huy",
    fileName: "01_Tran_Gia_Huy_Fresher_FullStack.docx",
    labelVi: "Trần Gia Huy · Sinh viên năm cuối / Fresher",
    labelEn: "Tran Gia Huy · Final-year / Fresher Full-Stack",
    contextVi: "Thực tập 4 tháng, đồ án React & Node.js, chưa có kinh nghiệm Cloud/Docker",
    contextEn: "4-month internship, React & Node.js thesis project, no Cloud/Docker production yet",
    badgeVi: "Fresher",
    badgeEn: "Fresher",
    cvTextVi: `TRẦN GIA HUY
TP. Hồ Chí Minh | giahuy.tran.dev@gmail.com | 0912 345 678

MỤC TIÊU NGHỀ NGHIỆP
Sinh viên năm cuối ngành Kỹ thuật Phần mềm, mong muốn tìm vị trí Fresher Web Developer (React / Node.js) để tham gia làm sản phẩm thật và học thêm quy trình làm việc nhóm từ các anh chị đi trước.

HỌC VẤN
Đại học Công nghệ TP.HCM (09/2021 - 06/2025)
Chuyên ngành: Kỹ thuật Phần mềm, GPA 3.2/4.0.

KINH NGHIỆM LÀM VIỆC
Thực tập sinh Lập trình Web | Công ty TNHH Phần mềm Minh Tâm (05/2024 - 09/2024)
- Sửa các lỗi giao diện nhỏ trên trang quản trị bán hàng viết bằng React và Tailwind CSS.
- Viết thêm một số API CRUD đơn giản bằng Node.js, Express và truy vấn bảng PostgreSQL.
- Tập dùng Git tạo nhánh, gửi Pull Request và sửa code theo góp ý của mentor.

DỰ ÁN CÁ NHÂN & ĐỒ ÁN
Web quản lý nhà trọ mini (Đồ án môn học)
- Công nghệ: React, TypeScript, Node.js, PostgreSQL, Git.
- Làm chức năng quản lý phòng, tính tiền điện nước hàng tháng và xuất phiếu thu PDF.
- Tự triển khai bản thử nghiệm lên Render để giảng viên chấm bài.

KỸ NĂNG
JavaScript, TypeScript, HTML, CSS, React, Tailwind CSS, Node.js, REST API, SQL, PostgreSQL, Git.`,
    cvTextEn: `TRAN GIA HUY
Ho Chi Minh City | giahuy.tran.dev@gmail.com | 0912 345 678

OBJECTIVE
Final-year Software Engineering student looking for a Fresher Full-Stack or Frontend role using React and Node.js, where I can work on production code and learn team workflows from senior engineers.

EDUCATION
Ho Chi Minh City University of Technology (09/2021 - 06/2025)
Major: Software Engineering, GPA 3.2/4.0.

WORK EXPERIENCE
Web Developer Intern | Minh Tam Software Co., Ltd (05/2024 - 09/2024)
- Fixed responsive layout bugs on an internal retail admin panel built with React and Tailwind CSS.
- Added basic CRUD endpoints in Node.js and Express backed by PostgreSQL tables.
- Practiced Git branching, opening Pull Requests, and addressing review comments from my mentor.

PROJECTS
Room Rental Management Web App (Course Capstone)
- Tech stack: React, TypeScript, Node.js, PostgreSQL, Git.
- Built tenant tracking, monthly utility billing calculation, and PDF receipt export.
- Deployed a demo build on Render for course grading.

SKILLS
JavaScript, TypeScript, HTML, CSS, React, Tailwind CSS, Node.js, REST API, SQL, PostgreSQL, Git.`,
  },
  {
    id: "junior-frontend",
    candidateName: "Lê Thảo Vy",
    fileName: "02_Le_Thao_Vy_Junior_Frontend.docx",
    labelVi: "Lê Thảo Vy · Junior Frontend (1.5 năm)",
    labelEn: "Le Thao Vy · Junior Frontend (1.5 yrs)",
    contextVi: "Chuyên React/TypeScript/Tailwind ở Đà Nẵng, chưa sâu Next.js SSR & Backend",
    contextEn: "React/TypeScript/Tailwind in Da Nang, limited Next.js SSR & Backend exposure",
    badgeVi: "Junior FE",
    badgeEn: "Junior FE",
    cvTextVi: `LÊ THẢO VY
Đà Nẵng | thaovy.le.fe@gmail.com | 0935 221 890

GIỚI THIỆU NGẮN
Lập trình viên Frontend hơn 1 năm rưỡi kinh nghiệm làm dự án outsource cho khách hàng Nhật. Quen làm giao diện từ file Figma, xử lý form nhiều bước và ghép REST API. Đang tự học thêm Next.js để mở rộng sang làm sản phẩm.

HỌC VẤN
Đại học Bách khoa Đà Nẵng (09/2019 - 06/2023)
Chuyên ngành: Công nghệ Thông tin.

KINH NGHIỆM LÀM VIỆC
Junior Frontend Developer | Công ty CP Phần mềm Sông Hàn (06/2023 - 12/2024)
- Cắt giao diện từ Figma sang React, TypeScript và Tailwind CSS cho 2 hệ thống đặt lịch phòng khám và quản lý kho.
- Xử lý validation cho các màn hình nhập liệu dài, phân trang bảng dữ liệu và lọc nhiều điều kiện.
- Phối hợp trực tiếp với team Backend và BrSE để chốt định dạng JSON API và sửa lỗi hiển thị trên Safari/Chrome mobile.
- Viết một số test giao diện cơ bản cho luồng đăng nhập và tìm kiếm.

DỰ ÁN TIÊU BIỂU
Hệ thống đặt lịch khám trực tuyến (Nhóm 5 người)
- Công nghệ: React, TypeScript, Tailwind CSS, REST API, Git.
- Phụ trách toàn bộ màn hình chọn bác sĩ, xem lịch trống theo tuần và lịch sử đặt hẹn.

KỸ NĂNG
React, TypeScript, JavaScript, Tailwind CSS, HTML, CSS, REST API, Git, Figma.`,
    cvTextEn: `LE THAO VY
Da Nang | thaovy.le.fe@gmail.com | 0935 221 890

SUMMARY
Frontend developer with 1.5 years of experience on outsource projects for Japanese clients. Comfortable turning Figma screens into React and TypeScript code, handling multi-step forms, and integrating REST APIs. Currently learning Next.js in my spare time.

EDUCATION
Da Nang University of Science and Technology (09/2019 - 06/2023)
Major: Information Technology.

WORK EXPERIENCE
Junior Frontend Developer | Song Han Software JSC (06/2023 - 12/2024)
- Built UI screens from Figma designs using React, TypeScript, and Tailwind CSS for a clinic booking portal and a warehouse tool.
- Implemented form validation, server-side pagination tables, and multi-filter views.
- Worked with Backend devs and BrSEs to align API payloads and fix mobile Safari layout issues.
- Wrote basic component tests for login and search flows.

PROJECTS
Online Clinic Appointment Portal (Team of 5)
- Tech stack: React, TypeScript, Tailwind CSS, REST API, Git.
- Owned the doctor picker, weekly slot calendar, and booking history screens.

SKILLS
React, TypeScript, JavaScript, Tailwind CSS, HTML, CSS, REST API, Git, Figma.`,
  },
  {
    id: "mid-backend-overlap",
    candidateName: "Nguyễn Đức Anh",
    fileName: "03_Nguyen_Duc_Anh_Mid_Backend_SongSong2CongTy.docx",
    labelVi: "Nguyễn Đức Anh · Mid Backend (Làm song song 2 công ty)",
    labelEn: "Nguyen Duc Anh · Mid Backend (Concurrent 2 Jobs)",
    contextVi: "Full-time 02/2022-12/2024 + Part-time 08/2022-08/2024 → gộp trùng còn 2.8 năm (loại 24 tháng)",
    contextEn: "Full-time 02/2022-12/2024 + Part-time 08/2022-08/2024 → merged 2.8 yrs (24 overlapping mos excluded)",
    badgeVi: "Test Gộp Năm",
    badgeEn: "Overlap Test",
    cvTextVi: `NGUYỄN ĐỨC ANH
TP. Hồ Chí Minh | ducanh.nguyen.be@gmail.com | 0908 441 209

TÓM TẮT
Lập trình viên Backend chuyên Node.js, TypeScript và PostgreSQL. Từng làm đồng thời công việc toàn thời gian ở công ty thanh toán và hỗ trợ bán thời gian xây dựng API cho một xưởng phần mềm nhỏ.

HỌC VẤN
Đại học Khoa học Tự nhiên TP.HCM (09/2017 - 08/2021)
Chuyên ngành: Khoa học Máy tính.

KINH NGHIỆM LÀM VIỆC
Backend Developer (Full-time) | Công ty CP Thanh toán Số Việt (02/2022 - 12/2024)
- Xây dựng và bảo trì các API đối soát giao dịch và gửi webhook cho hơn 120 đối tác bán lẻ bằng Node.js, TypeScript và PostgreSQL.
- Xử lý lỗi chậm truy vấn báo cáo cuối ngày bằng cách thêm composite index và tách job chạy nền với Redis.
- Đóng gói dịch vụ bằng Docker và hỗ trợ triển khai tự động qua GitHub Actions.

Backend Engineer (Part-time / Freelance) | Xưởng Phần mềm KiotMini (08/2022 - 08/2024)
- Làm buổi tối và cuối tuần, phụ trách viết API quản lý đơn hàng và đồng bộ tồn kho bằng Node.js và PostgreSQL.
- Hỗ trợ chủ sản phẩm cấu hình server Linux, Nginx và sao lưu dữ liệu tự động mỗi đêm.

KỸ NĂNG
Node.js, TypeScript, JavaScript, PostgreSQL, SQL, Redis, Docker, REST API, Linux, Git, CI/CD.`,
    cvTextEn: `NGUYEN DUC ANH
Ho Chi Minh City | ducanh.nguyen.be@gmail.com | 0908 441 209

SUMMARY
Backend developer working mainly with Node.js, TypeScript, and PostgreSQL. Worked full-time at a digital payments company while taking on a part-time backend contract for a small retail software studio during the same period.

EDUCATION
VNU-HCM University of Science (09/2017 - 08/2021)
Major: Computer Science.

WORK EXPERIENCE
Backend Developer (Full-time) | Viet Digital Payments JSC (02/2022 - 12/2024)
- Built and maintained settlement APIs and merchant webhooks for 120+ retail partners using Node.js, TypeScript, and PostgreSQL.
- Fixed slow end-of-day report queries by adding composite indexes and moving heavy exports to Redis background jobs.
- Containerized services with Docker and set up GitHub Actions deployments.

Backend Engineer (Part-time / Freelance) | KiotMini Software Studio (08/2022 - 08/2024)
- Worked evenings and weekends building order management and inventory sync APIs in Node.js and PostgreSQL.
- Helped the founder configure Linux servers, Nginx reverse proxy, and nightly database backups.

SKILLS
Node.js, TypeScript, JavaScript, PostgreSQL, SQL, Redis, Docker, REST API, Linux, Git, CI/CD.`,
  },
  {
    id: "senior-fullstack-lead",
    candidateName: "Phạm Quốc Khánh",
    fileName: "04_Pham_Quoc_Khanh_Senior_FullStack_Lead.docx",
    labelVi: "Phạm Quốc Khánh · Senior Full-Stack / Tech Lead (6+ năm)",
    labelEn: "Pham Quoc Khanh · Senior Full-Stack / Tech Lead (6+ yrs)",
    contextVi: "6+ năm làm Fintech & SaaS tại Hà Nội, dẫn team 6 người, mạnh TypeScript/Next.js/AWS/Docker",
    contextEn: "6+ yrs in Fintech & SaaS in Ha Noi, leading 6 devs, strong TypeScript/Next.js/AWS/Docker",
    badgeVi: "Senior / Lead",
    badgeEn: "Senior / Lead",
    cvTextVi: `PHẠM QUỐC KHÁNH
Hà Nội | quockhanh.pham.tech@gmail.com | 0983 771 502

GIỚI THIỆU
Kỹ sư phần mềm hơn 6 năm làm web full-stack và hạ tầng cloud tại Hà Nội. Hiện phụ trách kỹ thuật cho nhóm 6 lập trình viên xây dựng nền tảng quản lý nhân sự SaaS. Ưu tiên viết code dễ đọc, đo đạc thực tế trước khi tối ưu và có test tự động cho luồng quan trọng.

HỌC VẤN
Đại học Bách khoa Hà Nội (09/2014 - 06/2018)
Chuyên ngành: Công nghệ Thông tin.

KINH NGHIỆM LÀM VIỆC
Technical Lead (Full-Stack) | Công ty Công nghệ Mây Việt (06/2022 - Hiện tại)
- Dẫn dắt nhóm 6 kỹ sư (3 Frontend, 3 Backend) phát triển hệ thống chấm công và tính lương phục vụ khoảng 45.000 nhân viên doanh nghiệp.
- Thiết kế lại kiến trúc Next.js, TypeScript, Node.js và PostgreSQL; giảm thời gian xuất bảng lương tháng từ 4 phút xuống còn dưới 20 giây.
- Triển khai hạ tầng trên AWS (ECS, RDS, S3), chuẩn hóa Docker và pipeline CI/CD có kiểm thử tự động.
- Review code hàng ngày, phỏng vấn tuyển dụng và hướng dẫn các bạn Junior trong team.

Senior Software Engineer | Công ty Fintech An Phát (01/2019 - 05/2022)
- Xây dựng cổng quản trị đối tác bằng React, TypeScript và các dịch vụ backend Node.js / Java Spring Boot.
- Xử lý các bài toán đồng thời khi trừ số dư ví bằng database transaction và khóa dòng PostgreSQL.

KỸ NĂNG
TypeScript, React, Next.js, Node.js, PostgreSQL, SQL, Redis, Docker, AWS, Kubernetes, Microservices, CI/CD, Git, Java.`,
    cvTextEn: `PHAM QUOC KHANH
Ha Noi | quockhanh.pham.tech@gmail.com | 0983 771 502

SUMMARY
Software engineer with 6+ years building full-stack web applications and cloud backends in Ha Noi. Currently leading a 6-person engineering team on an HR SaaS platform. I prefer readable code, measuring bottlenecks before optimizing, and keeping automated tests on critical flows.

EDUCATION
Hanoi University of Science and Technology (09/2014 - 06/2018)
Major: Information Technology.

WORK EXPERIENCE
Technical Lead (Full-Stack) | May Viet Tech JSC (06/2022 - Present)
- Lead a squad of 6 engineers (3 Frontend, 3 Backend) building attendance and payroll software used by roughly 45,000 employees.
- Reworked the Next.js, TypeScript, Node.js, and PostgreSQL architecture, cutting monthly payroll export time from 4 minutes to under 20 seconds.
- Manage AWS infrastructure (ECS, RDS, S3), Docker setups, and CI/CD pipelines with automated test gates.
- Handle daily code reviews, technical interviews, and mentoring for Junior developers.

Senior Software Engineer | An Phat Fintech (01/2019 - 05/2022)
- Built merchant admin portals in React and TypeScript alongside Node.js and Java Spring Boot backend services.
- Resolved race conditions in wallet balance updates using PostgreSQL transactions and row-level locking.

SKILLS
TypeScript, React, Next.js, Node.js, PostgreSQL, SQL, Redis, Docker, AWS, Kubernetes, Microservices, CI/CD, Git, Java.`,
  },
  {
    id: "career-switcher-ai-data",
    candidateName: "Võ Minh Châu",
    fileName: "05_Vo_Minh_Chau_ChuyenNganh_AI_Data.docx",
    labelVi: "Võ Minh Châu · Chuyển ngành từ QA/DA sang AI & Data",
    labelEn: "Vo Minh Chau · Career Switcher (QA/DA → AI & Data)",
    contextVi: "Từng làm QA & Data Analyst ở Cần Thơ, giỏi SQL/Python cơ bản, đang bổ sung MLOps/Cloud",
    contextEn: "Former QA & Data Analyst in Can Tho, solid SQL/Python basics, upskilling in MLOps/Cloud",
    badgeVi: "Chuyển ngành",
    badgeEn: "Switcher",
    cvTextVi: `VÕ MINH CHÂU
Cần Thơ | minhchau.vo.data@gmail.com | 0947 610 338

TÓM TẮT
Có nền tảng 2 năm rưỡi làm kiểm thử phần mềm (QA) trước khi chuyển sang phân tích dữ liệu (Data Analyst). Thành thạo SQL, viết script Python làm sạch dữ liệu và làm quen với việc gọi API mô hình AI. Hiện muốn chuyển sâu hơn sang vị trí Data / AI Engineer.

HỌC VẤN
Đại học Cần Thơ (09/2016 - 07/2020)
Chuyên ngành: Hệ thống Thông tin.

KINH NGHIỆM LÀM VIỆC
Data Analyst | Công ty Thương mại Nông sản Mekong (09/2023 - Hiện tại)
- Viết truy vấn SQL trên PostgreSQL để tổng hợp doanh số, tồn kho theo tuần cho bộ phận kinh doanh.
- Viết script Python (Pandas) tự động gom file Excel từ 14 đại lý, tiết kiệm khoảng 6 giờ nhập liệu mỗi tuần.
- Thử nghiệm dùng Python gọi API LLM để phân loại phản hồi khách hàng theo nhóm lỗi giao hàng.

QA / Tester | Công ty Phần mềm Tây Đô (03/2021 - 08/2023)
- Lập kế hoạch kiểm thử, viết test case chức năng và kiểm thử REST API bằng Postman.
- Truy vấn SQL kiểm tra tính đúng đắn dữ liệu sau khi chạy batch ban đêm và báo lỗi trên Jira.

KỸ NĂNG
SQL, PostgreSQL, Python, AI, Tester, REST API, Git, Linux.`,
    cvTextEn: `VO MINH CHAU
Can Tho | minhchau.vo.data@gmail.com | 0947 610 338

SUMMARY
Started with 2.5 years in software QA before moving into Data Analysis. Comfortable writing SQL queries, Python scripts to clean messy spreadsheets, and calling LLM APIs for text classification. Looking to transition into an entry-to-mid Data or AI Engineer role.

EDUCATION
Can Tho University (09/2016 - 07/2020)
Major: Information Systems.

WORK EXPERIENCE
Data Analyst | Mekong AgriCommerce Co. (09/2023 - Present)
- Write PostgreSQL queries for weekly sales and inventory reports used by the operations team.
- Built Python (Pandas) scripts to merge Excel sheets from 14 distributors, saving roughly 6 hours of manual work per week.
- Prototyped a small Python script calling an LLM API to tag customer delivery complaints.

QA / Tester | Tay Do Software Co. (03/2021 - 08/2023)
- Wrote functional test cases and ran REST API checks using Postman.
- Verified nightly batch database outputs with SQL queries and tracked defects in Jira.

SKILLS
SQL, PostgreSQL, Python, AI, Tester, REST API, Git, Linux.`,
  },
] as const;
