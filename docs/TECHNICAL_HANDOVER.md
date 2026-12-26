# Tài liệu Kỹ thuật & Vận hành Nội bộ — CareerGap AI V2.0

> **Lưu ý:** Tài liệu này dành riêng cho đội ngũ kỹ thuật / vận hành nội bộ (tách bạch hoàn toàn với file bàn giao khách hàng `docs/handover/CareerGap_AI_Tai_Lieu_Ban_Giao.docx`).

---

## 1. Kiến trúc & Stack Công nghệ
- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS 4.
- **Database & ORM:** PostgreSQL (Neon) + Prisma ORM (`prisma/schema.prisma`, 13 models).
- **AI Pipeline:** Vercel AI SDK (`ai`, `@ai-sdk/openai`, `@ai-sdk/google`) + Zod structured output. Thứ tự fallback provider tự động trong `src/lib/llm-client.ts`: `DeepSeek -> Gemini -> OpenAI -> Mock`.
- **Document & File Processing:** `unpdf` (PDF), `mammoth` (DOCX), `docx` (tạo mẫu JD `.docx` và 5 CV `.docx` mẫu).
- **Testing:** Vitest (`41` test suites, `247` tests).

---

## 2. Cấu hình Biến môi trường (`.env`)

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `DATABASE_URL` | Có | Connection string PostgreSQL (pooled, Neon) |
| `DIRECT_URL` | Có | Direct connection string PostgreSQL cho Prisma migration |
| `SESSION_SECRET` | Có | Chuỗi bí mật ký HttpOnly cookie phiên đăng nhập |
| `DEEPSEEK_API_KEY` | Khuyến nghị | Khóa API DeepSeek (`deepseek-chat`) — ưu tiên #1 |
| `GEMINI_API_KEY` | Tùy chọn | Khóa API Google Gemini — fallback #2 & Vision OCR cho PDF scan |
| `OPENAI_API_KEY` | Tùy chọn | Khóa API OpenAI — fallback #3 & Vision OCR cho PDF scan |
| `RESEND_API_KEY` | Tùy chọn | Khóa API gửi email xác minh thật qua Resend (nếu bỏ trống sẽ chạy `mock` log URL ra console) |
| `RATE_LIMIT_ANON_DAILY` | Tùy chọn | Giới hạn lượt gọi AI/ngày cho khách chưa đăng nhập |
| `RATE_LIMIT_USER_DAILY` | Tùy chọn | Giới hạn lượt gọi AI/ngày cho tài khoản đã đăng nhập |
| `ENABLE_DEMO_AUTH` | Tùy chọn | Đặt `true` để bật nút 1-Click Demo Candidate/Recruiter (nên tắt trên môi trường thương mại thật) |

---

## 3. Lệnh Build, Seed, Kiểm thử & Triển khai

```powershell
# 1. Cài đặt dependencies & generate Prisma client
npm ci

# 2. Đồng bộ schema & nạp dữ liệu mẫu chuẩn (19 jobs gồm Intern/Fresher/Can Tho, 36 skill rubrics)
npm run db:push
npm run db:seed

# 3. Kiểm tra kiểu TypeScript & toàn bộ 247 unit/integration tests
npm run typecheck
npx vitest run --fileParallelism=false

# 4. Build & chạy Production
npm run build
npm run start

# 5. Xuất lại 5 file CV mẫu (.docx bố cục TopCV) phục vụ test nội bộ
npx tsx scripts/generate-sample-cvs.ts
```

- **Triển khai Vercel:** Đã cấu hình sẵn trong `vercel.json` (`installCommand: "npm ci"`, `buildCommand: "prisma generate && next build"`). Nhánh `main` là Production Branch; các PR vào `develop` tự sinh Preview URL.
- **Health Check:** `GET /api/health` trả `200 OK` kèm độ trễ PostgreSQL và AI provider đang kích hoạt (`no-store`).

---

## 4. Cảnh báo Chi phí & Kiểm soát Ngân sách AI (Billing Alert)

1. **Thiết lập trần chi tiêu (Hard Spending Cap) trên cổng nhà cung cấp AI:**
   - Với **DeepSeek / OpenAI / Google AI Studio**, bắt buộc đặt **Monthly Budget Limit** (ví dụ \$5–\$10/tháng cho giai đoạn demo/đồ án) và bật cảnh báo email ở mức 50% và 80%.
2. **Các lớp tiết kiệm chi phí đã tích hợp sẵn trong mã nguồn:**
   - **Cache 7 ngày theo `inputHash`:** Phân tích lại cùng cặp CV + JD trả về kết quả cached, 0 token gọi LLM và không trừ quota.
   - **Atomic PostgreSQL Rate Limiting (`ApiRateLimit`):** Chặn spam gọi AI và upload file theo ngày cho cả IP khách và User.
   - **Hybrid 2 tầng trên `/it-jobs`:** Chỉ gọi LLM **1 lần duy nhất** để parse CV, sau đó chấm điểm deterministic cho toàn bộ việc làm đang mở (0 token cho mỗi job).
   - **Template JD Parser:** Khi nhà tuyển dụng dùng mẫu chuẩn `CareerGap_JD_Template.docx`, hệ thống đọc xác định hoàn toàn không tốn token LLM.
   - **PII Redaction & Prompt Injection Guard:** Tự che email, SĐT, link cá nhân và bọc `<untrusted_cv>` / `<untrusted_jd>` trước khi gửi LLM.
