# Hướng dẫn triển khai CareerGap AI (Neon + Vercel / Render)

Tài liệu này hướng dẫn triển khai CareerGap AI lên môi trường production với cơ sở dữ liệu **Neon PostgreSQL** và nền tảng **Vercel** hoặc **Render**.

---

## Bước 1: Thiết lập Neon PostgreSQL

1. Đăng nhập [Neon Console](https://console.neon.tech/) và tạo một Project mới (chọn region gần người dùng, ví dụ `Singapore` / `ap-southeast-1`).
2. Vào **Connection Details**, lấy 2 chuỗi kết nối PostgreSQL:
   - **`DATABASE_URL`** (Pooled connection — URL có `-pooler` và `?sslmode=require`): dùng cho ứng dụng khi chạy runtime.
   - **`DIRECT_URL`** (Direct connection — URL không có `-pooler`, có `?sslmode=require`): dùng cho Prisma CLI khi push/migrate schema.
3. Trên máy local (hoặc CI), cấu hình 2 biến môi trường trên vào `.env`, sau đó đẩy schema và seed dữ liệu mẫu lên Neon:

```bash
npx prisma db push
npm run db:seed
```

---

## Bước 2: Triển khai lên Vercel

Repo đã có sẵn cấu hình [`vercel.json`](../vercel.json) (`framework: nextjs`, `buildCommand: prisma generate && next build`, tắt cache cho `/api/health`).

1. Truy cập [Vercel Dashboard](https://vercel.com/new) và chọn **Add New… → Project**, sau đó **Import** repository GitHub của dự án.
2. Tại mục **Environment Variables**, thêm các biến sau:
   - `DATABASE_URL` *(bắt buộc)*: Pooled connection string từ Neon.
   - `DIRECT_URL` *(bắt buộc)*: Direct connection string từ Neon.
   - `SESSION_SECRET` *(bắt buộc)*: Chuỗi bí mật dùng để ký cookie phiên đăng nhập (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
   - `DEEPSEEK_API_KEY` *(tùy chọn)*: API key DeepSeek (`deepseek-chat`, ưu tiên cao nhất nếu được cấu hình).
   - `GEMINI_API_KEY` *(tùy chọn)*: API key Google Gemini (dùng nếu không có DeepSeek; nếu bỏ trống hết, hệ thống tự fallback sang Smart Mock).
   - `OPENAI_API_KEY` *(tùy chọn)*: API key OpenAI.
3. Nhấn **Deploy** và chờ quá trình build hoàn tất.
4. Kiểm tra trạng thái hoạt động bằng cách truy cập:
   ```text
   https://<your-vercel-domain>/api/health
   ```
   Kết quả mong đợi: HTTP `200 OK` với `"status": "ok"` và `"database": { "connected": true, ... }`.

---

## Bước 3: Triển khai lên Render (Blueprint)

Repo đã có sẵn file [`render.yaml`](../render.yaml) cấu hình dịch vụ web Node.js tại region `singapore` và `healthCheckPath: /api/health`.

1. Truy cập [Render Dashboard](https://dashboard.render.com/), chọn **New + → Blueprint**.
2. Kết nối và chọn repository GitHub có chứa `render.yaml`.
3. Render sẽ tự động đọc cấu hình từ `render.yaml` và yêu cầu điền các biến môi trường có `sync: false`:
   - `DATABASE_URL` *(bắt buộc)*: Pooled connection string từ Neon.
   - `DIRECT_URL` *(bắt buộc)*: Direct connection string từ Neon.
   - `SESSION_SECRET` *(bắt buộc)*: Chuỗi bí mật dùng để ký cookie phiên đăng nhập (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
   - `DEEPSEEK_API_KEY` *(tùy chọn)*: API key DeepSeek (`deepseek-chat`).
   - `GEMINI_API_KEY` *(tùy chọn)*: API key Google Gemini (có thể để trống nếu chưa dùng).
   - `OPENAI_API_KEY` *(tùy chọn)*: API key OpenAI (có thể để trống nếu chưa dùng).
4. Nhấn **Apply** để Render build (`npm ci --include=dev && npx prisma generate && npm run build`) và khởi chạy (`npm run start`).
5. Kiểm tra endpoint health check:
   ```text
   https://<your-render-service>.onrender.com/api/health
   ```
   Kết quả mong đợi: HTTP `200 OK` với `"status": "ok"` và `"database": { "connected": true, ... }`.
