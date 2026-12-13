# Kịch bản và lời thoại thuyết trình: CareerGap AI

Tài liệu này dùng cho buổi bảo vệ Đồ án chuyên ngành Công nghệ phần mềm (HUTECH, lớp 23DTHA1, năm 2026) trên bộ slide Canva `CareerGap AI` tại https://www.canva.com/d/Ml5ona3mb4PNz91.

Lời thoại được viết theo văn nói tự nhiên của sinh viên kỹ thuật khi trình bày trước giảng viên và bạn cùng lớp: câu vừa phải, rõ chủ ngữ, đi thẳng vào vấn đề, dùng đúng số liệu trong báo cáo 93 trang và mã nguồn thực tế.

## Phân bổ thời gian và phân vai

Tổng thời lượng dự kiến là 17 phút 30 giây, phù hợp với khung 15 đến 20 phút, còn dư thời gian cho phần hỏi đáp.

| Thành viên | Slide phụ trách | Thời lượng ước tính |
| :--- | :--- | :--- |
| Lê Hoàng Lịch (2380601206) | Slide 01 đến 04, 08, 12, 13, 20 | khoảng 7 phút 10 giây |
| Nguyễn Văn Tiến (2380602241) | Slide 05 đến 07, 09 đến 11, 15 | khoảng 6 phút 30 giây |
| Nguyễn Quang Tiến (2380602235) | Slide 14, 16 đến 19 (và hỗ trợ mở PL1 khi hỏi đáp) | khoảng 3 phút 50 giây |

Nhóm có thể đổi người nói theo lịch tập duyệt thực tế. Ở cuối lời thoại các slide chuyển người, tôi đã viết sẵn câu bàn giao mic ngắn gọn.

## Phần mở bài: Bối cảnh và bài toán (Slide 01 đến 04)

### Slide 01: Trang bìa CareerGap AI
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 30 giây.*
*Thao tác: Đứng yên, mở trang bìa.*

Lời thoại:
> Chào thầy cô và các bạn. Hôm nay nhóm em gồm ba thành viên là Lê Hoàng Lịch, Nguyễn Văn Tiến và Nguyễn Quang Tiến, lớp 23DTHA1, xin trình bày đồ án chuyên ngành Công nghệ phần mềm với đề tài: Xây dựng nền tảng tuyển dụng IT tích hợp phân tích lỗ hổng kỹ năng và sàng lọc ứng viên bằng trí tuệ nhân tạo, gọi tắt là CareerGap AI. Giảng viên hướng dẫn của nhóm em là ThS. Lê Trung Hiếu. Em xin bắt đầu từ vấn đề thực tế mà nhóm quan sát được trong quá trình tuyển dụng IT.

### Slide 02: Bối cảnh và vấn đề
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 50 giây.*
*Thao tác: Chỉ sang hai cụm nội dung bên phải theo thứ tự trên xuống.*

Lời thoại:
> Trong tuyển dụng IT hiện nay, nhóm em thấy có hai nhóm vấn đề lớn.
>
> Thứ nhất là cách đối chiếu CV với mô tả công việc, hay JD. Hồ sơ ứng viên và JD mỗi nơi viết một kiểu, nên nhiều công cụ vẫn dựa vào việc so khớp từ khóa bề mặt. Cách đó dễ bỏ sót chiều sâu kỹ năng thực sự. Ứng viên trượt vòng hồ sơ cũng không biết mình đang thiếu gì để học bù, còn nhà tuyển dụng thì mất nhiều giờ đọc lọc thủ công từng CV.
>
> Thứ hai là rủi ro khi đưa AI và mô hình ngôn ngữ lớn vào tuyển dụng. Theo khung OWASP Top 10 cho LLM, có hai lỗi rất đáng ngại. Một là ảo giác thông tin, tức LLM09, khi AI tự bịa ra điểm phù hợp cao mà không có bằng chứng trong CV. Hai là Prompt Injection, tức LLM01, khi có người cố tình chèn lệnh độc hại vào văn bản CV hoặc JD để lừa AI chấm điểm sai. Ngoài ra, trên các sàn tuyển dụng mở còn có tin giả mạo, lừa đảo thu phí, và nhiều tin cố tình lách bộ lọc bằng cách chèn dấu chấm hoặc gạch ngang giữa các chữ cái, kiểu như "đ.ặt c.ọc" hay "thu-phí".
>
> Những bất cập đó ảnh hưởng trực tiếp tới cả hai phía tham gia thị trường tuyển dụng.

### Slide 03: Bài toán hai chiều
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 50 giây.*
*Thao tác: Chỉ thẻ Ứng viên IT bên trái, sau đó chỉ thẻ Nhà tuyển dụng bên phải.*

Lời thoại:
> Nền tảng tuyển dụng IT phục vụ hai nhóm người dùng với nhu cầu khác nhau.
>
> Với ứng viên IT, điều họ cần là biết mình hợp với vị trí nào, còn thiếu kỹ năng gì so với yêu cầu công việc, nên học theo lộ trình nào trong quỹ thời gian đang có, và sửa CV ra sao để tăng cơ hội qua vòng lọc.
>
> Với nhà tuyển dụng, khi một tin đăng nhận về hàng chục hồ sơ, họ cần sàng lọc nhanh theo cùng một bộ tiêu chí. Họ muốn nhìn thấy ngay điểm mạnh có bằng chứng và những chỗ CV còn mơ hồ để tập trung hỏi khi phỏng vấn. Họ cũng cần nền tảng lọc bớt tin đăng và hồ sơ thiếu tin cậy.
>
> Vì thế, nhóm em xây dựng CareerGap AI để cả hai phía cùng nhìn vào một thang đánh giá kỹ năng thống nhất và có bằng chứng kiểm chứng được.

### Slide 04: Giải pháp CareerGap AI
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 50 giây.*
*Thao tác: Chỉ lần lượt thẻ số 1 ở giữa, số 2 bên trái, số 3 bên phải.*

Lời thoại:
> Giải pháp của nhóm em gồm ba trụ cột chính.
>
> Ở giữa là phân tích lỗ hổng kỹ năng kết hợp chấm điểm tất định dựa trên bằng chứng. Hệ thống trích dẫn trực tiếp câu chữ từ CV cho từng kỹ năng trước khi tính ra điểm phù hợp.
>
> Bên trái là nhóm công cụ tự động cho cả ứng viên và nhà tuyển dụng. Nhà tuyển dụng có thể sàng lọc hàng loạt tối đa 20 CV mỗi lượt và sinh câu hỏi phỏng vấn theo đúng lỗ hổng của từng hồ sơ. Ứng viên có công cụ bóc tách CV, bóc tách JD và viết lại các gạch đầu dòng kinh nghiệm theo chuẩn STAR/XYZ.
>
> Bên phải là lớp bảo vệ an toàn nền tảng. Mọi tin tuyển dụng đều đi qua kiểm duyệt tự động hai lớp, và doanh nghiệp phải xác minh qua mã số thuế cùng giấy phép kinh doanh.
>
> Tiếp theo, bạn Nguyễn Văn Tiến sẽ giới thiệu tổng quan các phân hệ và luồng sử dụng thực tế phía ứng viên.

## Phần nội dung: Giải pháp và cơ chế vận hành (Slide 05 đến 15)

### Slide 05: Tổng quan hệ thống
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 45 giây.*
*Thao tác: Chỉ sơ đồ Sitemap bên trái, sau đó chỉ hai thẻ bên phải.*

Lời thoại:
> Cảm ơn Lịch. Em xin trình bày tổng quan hệ thống.
>
> Sơ đồ bên trái là Sitemap của toàn bộ 13 trang trên Next.js App Router. Hệ thống có 5 tác nhân: khách vãng lai, ứng viên, nhà tuyển dụng, quản trị viên và AI Engine.
>
> Về giao diện, nhóm em chia thành 4 phân hệ tách biệt theo quyền truy cập. Public Portal gồm trang chủ, danh sách việc làm, trang công ty và blog song ngữ Anh Việt, mở công khai để hỗ trợ SEO. Candidate Portal chứa AI Career Gap Studio, hồ sơ kỹ năng và danh sách đơn đã ứng tuyển. Recruiter Portal lo phần xác minh doanh nghiệp, đăng tin và sàng lọc AI. Cuối cùng là Admin Control Panel để duyệt giấy phép kinh doanh, xử lý tin bị gắn cờ và xem báo cáo vi phạm.
>
> Để dễ hình dung cách người dùng đi qua các phân hệ này, em xin đi vào hành trình của một ứng viên.

### Slide 06: Hành trình ứng viên
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 45 giây.*
*Thao tác: Đọc lướt theo đường gấp khúc từ Giai đoạn 1 đến Giai đoạn 4.*

Lời thoại:
> Hành trình phía ứng viên gồm 8 bước, chia làm 4 giai đoạn như trên slide.
>
> Ở bước 1 và 2, ứng viên tạo tài khoản, cập nhật kỹ năng cá nhân, rồi tải lên file CV định dạng PDF, DOCX hoặc ảnh, tối đa 5 MB, hoặc nhập trực tiếp.
>
> Ở bước 3 và 4, họ chọn một tin tuyển dụng mục tiêu hoặc dán một JD bất kỳ để chạy phân tích lỗ hổng kỹ năng. Nếu đầu vào không đổi trong vòng 7 ngày, hệ thống trả về kết quả từ bộ nhớ đệm để tiết kiệm lượt gọi AI.
>
> Ở bước 5 và 6, ứng viên xem bảng bằng chứng kỹ năng, số giờ học bù dự kiến và nhận lộ trình học tập kèm checklist lưu vào cơ sở dữ liệu.
>
> Cuối cùng, ở bước 7 và 8, họ dùng AI viết lại các ý CV còn yếu theo chuẩn STAR/XYZ rồi ứng tuyển ngay trên hệ thống, có theo dõi trạng thái đơn.
>
> Em xin mở màn hình cốt lõi nhất trong hành trình này là AI Career Gap Studio.

### Slide 07: AI Career Gap Studio
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 1 phút 10 giây.*
*Thao tác: Chỉ cột cấu hình bên trái trên ảnh chụp, sau đó chỉ bảng Skill Evidence bên phải.*

Lời thoại:
> Đây là ảnh chụp màn hình thật của trang `/career-gap`.
>
> Ở cột bên trái, ứng viên chọn các kỹ năng hiện có và chỉnh ngữ cảnh lộ trình học, gọi là Roadmap Context. Trong ví dụ này, ứng viên chọn học 10 giờ mỗi tuần, mục tiêu 8 tuần, tổng ngân sách là 80 giờ, hướng tới công ty Product. Phía dưới nút phân tích có hiển thị hạn mức còn lại là 14 trên 15 lượt trong ngày.
>
> Ở cột bên phải là bảng Skill Evidence & Rubric Breakdown. Hệ thống bóc tách CV và JD, rồi đánh giá từng kỹ năng dựa trên bảng tiêu chí chuẩn `SkillRubric` lưu sẵn trong cơ sở dữ liệu, theo cặp nhóm vai trò và cấp bậc. Thang năng lực của ứng viên đi từ 0 đến 5, còn yêu cầu công việc đi từ 1 đến 5.
>
> Nhìn vào ví dụ thực tế trên ảnh, tổng số giờ học bù ước tính là 180 giờ trên 5 kỹ năng. TypeScript đã đạt bậc 4 trên 4, có câu trích dẫn dự án cụ thể từ CV. Docker đạt 3 trên 4, cần thêm 20 giờ. Kubernetes đạt 2 trên 4, cần 40 giờ. Hai kỹ năng AI và Python mới ở bậc 1 trên 4, mỗi kỹ năng cần bổ sung 60 giờ. Do ngân sách học của người dùng chỉ có 80 giờ, lộ trình ở bên dưới sẽ ưu tiên những kỹ năng quan trọng trước.
>
> Câu hỏi đặt ra là làm sao để AI không tự bịa điểm phù hợp cho ứng viên. Em xin mời Lịch giải thích cơ chế chấm điểm ở tầng backend.

### Slide 08: Evidence-Gated Scoring
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 1 phút 30 giây.*
*Thao tác: Chỉ 4 ô quy trình từ trái sang phải, sau đó chỉ công thức trong khung đỏ rượu.*

Lời thoại:
> Cảm ơn Tiến. Đây là phần xử lý kỹ thuật quan trọng nhất của đồ án, nằm ở tệp `src/lib/scoring-engine.ts`.
>
> Khi gọi AI để phân tích lỗ hổng kỹ năng, nhóm em tách làm hai việc riêng biệt. LLM chỉ làm nhiệm vụ đọc hiểu văn bản, trích xuất câu bằng chứng trong CV và đề xuất cấp độ cho từng kỹ năng theo `SkillRubric`.
>
> Khi dữ liệu quay về backend, hàm `normalizeAssessment` sẽ kiểm tra và chuẩn hóa trước. Các mức điểm đều bị ép về khoảng số nguyên hợp lệ, yêu cầu từ 1 đến 5 và ứng viên từ 0 đến 5. Nếu một kỹ năng có `candidateLevel` bằng 0, tức ứng viên chưa có năng lực đó, backend sẽ cưỡng bức gán `evidenceQuote` bằng `null` để loại bỏ mọi trích dẫn bịa đặt. Về giờ học bù: kỹ năng đã đạt có 0 giờ; kỹ năng yếu nằm trong khoảng 4 đến 60 giờ; kỹ năng thiếu hoàn toàn nằm trong khoảng 8 đến 60 giờ.
>
> Sau bước kiểm chứng đó, backend mới chạy công thức tất định ở giữa slide để tính `matchScore`:
> tổng trọng số nhân với tỷ lệ đáp ứng tối thiểu của từng kỹ năng, chia cho tổng trọng số, rồi nhân 100 và làm tròn. Trong đó `c_i` là bậc của ứng viên, `r_i` là bậc yêu cầu, còn `w_i` là trọng số: kỹ năng bắt buộc `must_have` có trọng số 1.0, kỹ năng khuyến khích `nice_to_have` có trọng số 0.4.
>
> Nhờ tách bạch như vậy, cùng một bộ đánh giá kỹ năng thì điểm số tính ra luôn tái lập 100 phần trăm, và LLM không thể tự ý quyết định điểm tổng hợp.
>
> Bây giờ Tiến sẽ tiếp tục trình bày phần lộ trình học tập và tối ưu CV ngay dưới bảng bằng chứng này.

### Slide 09: Lộ trình và tối ưu CV AI
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 1 phút.*
*Thao tác: Chỉ phần lộ trình ở nửa trên ảnh chụp, sau đó chỉ khung AI CV Bullet Improver ở nửa dưới.*

Lời thoại:
> Cảm ơn Lịch. Đây là nửa dưới của trang `/career-gap`.
>
> Ở phía trên là lộ trình học tập chia theo 4 giai đoạn, trên ảnh đang mở giai đoạn 4 về dự án tổng kết và portfolio. Mỗi đầu việc đều có ô checkbox. Khi ứng viên đánh dấu hoàn thành, hệ thống gọi API `PATCH /api/career-gap/history/[id]` để lưu thẳng trạng thái xuống PostgreSQL, tải lại trang vẫn giữ nguyên. Hệ thống còn hỗ trợ so sánh tiến bộ giữa hai lần phân tích và xuất lộ trình ra file Markdown `.md`.
>
> Ở phía dưới là công cụ viết lại gạch đầu dòng CV bằng DeepSeek, theo cấu trúc STAR hoặc XYZ. Nó tìm những ý mô tả còn mơ hồ trong CV. Ví dụ ở cột bên trái màu đỏ, câu gốc chỉ viết là "quen thuộc với AWS và đang học Python cho AI/LLM". Sang cột bên phải màu xanh, AI đề xuất cách viết lại cụ thể hơn về dự án RAG, có sẵn khung điền số liệu như độ chính xác hoặc độ trễ truy vấn mà không tự bịa thành tích cho ứng viên. Phía dưới còn có phần giải thích lý do vì sao nên sửa, kèm nút Copy và nút Apply to CV.
>
> Sau khi hoàn tất phân tích và chỉnh sửa CV, bước tiếp theo là nộp đơn ứng tuyển.

### Slide 10: Ứng tuyển và bảo toàn điểm AI
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 50 giây.*
*Thao tác: Chỉ huy hiệu `Attached AI Match Score 55%` trên ảnh modal.*

Lời thoại:
> Slide này minh họa cách hệ thống giữ cho điểm AI phản ánh đúng hồ sơ ứng viên lúc nộp đơn.
>
> Khi ứng viên bấm Apply Now trên trang chi tiết việc làm, modal ứng tuyển sẽ tự điền CV và gắn huy hiệu điểm AI tương ứng từ bản phân tích gần nhất khớp với đúng công việc đó. Trên ảnh mẫu là vị trí Senior AI/LLM Engineer với điểm đính kèm 55 phần trăm.
>
> Ở tầng server, tệp `src/app/api/applications/route.ts` không tin hoàn toàn dữ liệu từ trình duyệt gửi lên. Server kiểm tra quyền sở hữu bản phân tích, kiểm tra đúng `jobId`, rồi chuẩn hóa khoảng trắng của `cvText` hiện tại để so sánh với `cvText` gốc trong bảng `CareerGapAnalysis`. Nếu ứng viên đã sửa nội dung CV so với bản đã chấm điểm, server tự động đặt `analysisId` và `matchScore` về `null`.
>
> Ngoài ra, bảng `JobApplication` có ràng buộc duy nhất theo cặp `[jobId, candidateId]` và dùng thao tác upsert. Nếu ứng viên nộp lại vào cùng một công việc, hệ thống cập nhật đơn cũ thay vì tạo bản ghi trùng lặp.
>
> Bây giờ em xin chuyển sang phía nhà tuyển dụng trên Recruiter Portal.

### Slide 11: Recruiter Portal và sàng lọc AI
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 1 phút 10 giây.*
*Thao tác: Chỉ danh sách xếp hạng bên trái ảnh chụp, sau đó chỉ khung phân tích và câu hỏi phỏng vấn bên phải.*

Lời thoại:
> Đây là màn hình thật của Recruiter Dashboard tại `/recruiter`, tab `Candidate Applications`.
>
> Nhà tuyển dụng có thể chạy sàng lọc AI hàng loạt tối đa 20 CV trong một lượt (`MAX_SCREENING_BATCH_SIZE = 20`). Riêng nút tải tệp nhanh trên giao diện hỗ trợ tối đa 5 CV cho mỗi lần chọn file để thao tác gọn hơn. Khi chưa có ứng viên, nhà tuyển dụng có thể bấm nạp 3 CV mẫu để chạy thử luồng.
>
> Trên ảnh chụp, ba ứng viên được chấm và xếp hạng tự động theo `matchScore`, gắn màu để dễ phân biệt: từ 75 phần trăm trở lên là Strong Fit màu xanh lá (như Trần Minh Quân 100%), từ 50 đến 74 phần trăm là Potential màu vàng, dưới 50 phần trăm là Weak Fit màu đỏ (như Lê Thị Mai 20% và Phạm Văn Đức 13%).
>
> Khi bấm vào từng hồ sơ, khung bên phải hiện phần nhận định điểm mạnh, những rủi ro còn thiếu bằng chứng sâu trong CV, và nút sinh bộ 3 đến 5 câu hỏi phỏng vấn cá nhân hóa. Các câu hỏi này gắn nhãn mức độ Deep-Dive và xoáy thẳng vào phần kỹ năng ứng viên chưa chứng minh rõ. Nhờ đó nhà tuyển dụng có cơ sở rõ ràng khi vào vòng phỏng vấn.
>
> Để nền tảng vận hành an toàn khi xử lý cả dữ liệu cá nhân lẫn AI, em xin mời Lịch trình bày phần bảo mật và kiến trúc hệ thống.

### Slide 12: Bảo mật AI và kiểm duyệt
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 1 phút.*
*Thao tác: Chỉ thẻ trái (Bảo mật Hệ thống & AI), sau đó chỉ thẻ phải (An toàn Nền tảng).*

Lời thoại:
> Cảm ơn Tiến. Nhóm em chia các lớp bảo vệ thành hai nhóm như trên slide.
>
> Bên trái là bảo mật hệ thống và bảo mật tương tác AI. Mật khẩu người dùng được băm bằng `scrypt` với salt ngẫu nhiên 16 byte, độ dài khóa 64 byte, và đối chiếu bằng `timingSafeEqual` để chống dò thời gian. Phiên đăng nhập dùng cookie HTTP-only ký `HMAC-SHA256`, hạn 30 ngày, và ở môi trường production biến `SESSION_SECRET` là bắt buộc. Từng API route đều kiểm tra vai trò RBAC và `adminTier`.
>
> Trước khi gửi nội dung CV ra nhà cung cấp LLM bên ngoài, hàm `redactPiiForLlm` trong `src/lib/llm-client.ts` tự che email, số điện thoại (có loại trừ các chuỗi năm 4 chữ số để không che nhầm mốc thời gian kinh nghiệm), cùng đường dẫn LinkedIn, Facebook, Zalo. Sau đó `wrapUntrustedContent` bọc dữ liệu vào các thẻ XML như `<untrusted_cv>` hay `<untrusted_jd>`, vô hiệu hóa mọi thẻ đóng giả mạo nằm bên trong, và kèm chỉ thị `PROMPT_INJECTION_GUARD` ở system prompt. Hệ thống cũng giới hạn tần suất gọi API theo IP đã băm SHA-256 và gắn 5 HTTP Security Headers.
>
> Bên phải là an toàn nền tảng tuyển dụng. Tin đăng mới đi qua `assessJobModerationRisk` với hai lớp kiểm duyệt. Lớp 1 quét 14 cụm từ khóa lừa đảo tiếng Việt và tiếng Anh sau khi đã chuẩn hóa chống lách ký tự (bỏ dấu chấm, sao, dấu ngã, dấu gạch nối chèn giữa các chữ cái). Nếu lớp 1 sạch và có API key, lớp 2 gọi AI đánh giá ngữ nghĩa lừa đảo với giới hạn thời gian 4 giây theo cơ chế fail-open để không chặn nhầm luồng đăng tin khi API bên ngoài gặp sự cố. Doanh nghiệp cũng phải xác minh bằng mã số thuế duy nhất và giấy phép kinh doanh. Mọi quyết định của quản trị viên đều ghi vào `AdminAuditLog`, còn tài khoản người dùng dùng xóa mềm qua cột `deletedAt`.

### Slide 13: Kiến trúc và công nghệ
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 1 phút.*
*Thao tác: Chỉ dọc từ trên xuống theo sơ đồ kiến trúc bên trái.*

Lời thoại:
> Sơ đồ bên trái là kiến trúc phân lớp 4 tầng thực tế của dự án trên Next.js 15 App Router và TypeScript.
>
> Tầng trình diễn gồm 13 trang và 16 UI components viết bằng React 19 và Tailwind CSS 4. Tầng API gồm 44 RESTful Route Handlers, kiểm tra dữ liệu đầu vào bằng Zod trước khi gọi xuống dưới. Tầng dịch vụ nghiệp vụ và AI Engine nằm trong 26 module ở `src/lib/`, tách riêng khỏi giao diện nên có thể kiểm thử đơn vị độc lập. Dưới cùng là tầng lưu trữ và tích hợp ngoài gồm Neon PostgreSQL qua Prisma ORM 6, dịch vụ email Resend và chuỗi gọi AI qua Vercel AI SDK.
>
> Khi gọi AI, hệ thống đi theo chuỗi dự phòng: DeepSeek trước, rồi tới Gemini, OpenAI, và cuối cùng là Smart Mock Fallback tất định khi thiếu khóa API hoặc provider lỗi. Nhờ vậy ứng dụng vẫn hoạt động ổn định trong lúc demo hoặc chạy kiểm thử. Dự án có sẵn cấu hình triển khai cho Vercel, Render và endpoint kiểm tra sức khỏe `/api/health`.
>
> Tiếp theo, bạn Nguyễn Quang Tiến sẽ trình bày thiết kế cơ sở dữ liệu, kết quả kiểm thử và phần tổng kết.

### Slide 14: Thiết kế cơ sở dữ liệu (14 bảng)
*Người trình bày: Nguyễn Quang Tiến. Thời lượng: 50 giây.*
*Thao tác: Chỉ sơ đồ ERD bên trái, sau đó chỉ hai thẻ bên phải.*

Lời thoại:
> Cảm ơn Lịch. Ở tầng dữ liệu, lược đồ `prisma/schema.prisma` gồm 14 bảng trên PostgreSQL, chia làm 3 nhóm.
>
> Nhóm Master Data có 4 bảng là `SkillTag`, `SkillRubric`, `Article` và `ApiRateLimit`. Nhóm External Actors có 2 bảng đại diện tác nhân là `User` và `Company`. Nhóm Transactional Data có 8 bảng nghiệp vụ phát sinh như `Job`, `CareerGapAnalysis`, `JobApplication`, các bảng xác minh công ty, báo cáo vi phạm, `AdminAuditLog` và `Feedback`.
>
> Về quan hệ lõi, mỗi công ty có một mã số thuế duy nhất. Khi xóa tin tuyển dụng, các dữ liệu phụ thuộc trực tiếp như đơn ứng tuyển và báo cáo vi phạm sẽ đi theo quy tắc `Cascade`. Ngược lại, các tham chiếu lịch sử hoặc tùy chọn như `JobApplication.analysisId` và `CareerGapAnalysis.userId` dùng `SetNull` để giữ nguyên dữ liệu kiểm toán.

### Slide 15: Giao diện sản phẩm thực tế
*Người trình bày: Nguyễn Văn Tiến. Thời lượng: 45 giây.*
*Thao tác: Chỉ nhanh 4 ô ảnh chụp theo chiều chữ Z.*

Lời thoại:
> Trước khi vào số liệu kiểm thử, em xin điểm lại 4 màn hình đại diện chụp từ hệ thống đang chạy thật tại kích thước 1440 nhân 900, kết nối thẳng Neon PostgreSQL và mô hình `deepseek-chat`.
>
> Góc trên bên trái là trang chủ `/` với 15 tin việc làm IT công khai, bộ lọc kỹ năng chuẩn hóa SEO giữ được các ký tự như C#, .NET, C++, và nút chuyển đổi song ngữ EN/VI. Góc trên bên phải là AI Career Gap Studio. Góc dưới bên trái là Recruiter Dashboard. Góc dưới bên phải là Admin Control Panel tại `/admin/verifications`, nơi quản trị viên theo dõi 4 thẻ thống kê tổng quan, chuyển qua 4 tab nghiệp vụ và duyệt hoặc từ chối hồ sơ giấy phép kinh doanh.
>
> Em xin mời Quang Tiến trình bày phần kiểm thử và đánh giá AI.

## Phần đánh giá, hạn chế và kết luận (Slide 16 đến 20)

### Slide 16: Kiểm thử và đánh giá AI
*Người trình bày: Nguyễn Quang Tiến. Thời lượng: 1 phút 40 giây.*
*Thao tác: Chỉ 3 ô số liệu lớn ở dải màu đỏ rượu bên dưới, sau đó chỉ vào biểu đồ cột và bảng so sánh bên trên.*

Lời thoại:
> Cảm ơn Văn Tiến. Nhóm em kiểm chứng hệ thống qua ba lớp.
>
> Lớp thứ nhất là kiểm tra kiểu tĩnh TypeScript (`npm run typecheck`), kết quả 0 lỗi.
>
> Lớp thứ hai là 37 tệp kiểm thử tự động Vitest với 227 test cases. Khi chạy tuần tự, kết quả là 227 trên 227 PASS trong 135,39 giây do kết nối tới Neon PostgreSQL từ xa. Trước ngày 12 tháng 12 năm 2026, khi chạy song song từng xảy ra 15 trên 227 lỗi xung đột giao dịch `P2034` trên bảng `ApiRateLimit` vì dùng mức cô lập `Serializable`. Nhóm em đã sửa sang `ReadCommitted` kết hợp câu lệnh PostgreSQL nguyên tử `INSERT ... ON CONFLICT DO UPDATE`, rút thời gian chạy song song xuống khoảng 10,5 giây, nhanh hơn khoảng 12,8 lần và hết lỗi `P2034`. Tuy nhiên khi chạy lặp lại liên tiếp trên cùng một cơ sở dữ liệu Neon dùng chung, vẫn có thể phát sinh 0 đến 1 lỗi cạnh tranh dữ liệu giữa các tệp test.
>
> Lớp thứ ba là bộ đánh giá chất lượng AI Golden Dataset gồm 18 kịch bản Song ngữ Anh Việt, có cả câu phủ định và Prompt Injection. Nhóm em tách bạch rõ kết quả giữa Mock tất định và LLM thật `deepseek-chat`.
>
> Với Mock tất định, hệ thống đạt 18 trên 18 kịch bản (100%), độ bám bằng chứng 100%, sai số tuyệt đối trung bình MAE là 3,5 điểm và độ trễ 0,6 mili giây.
>
> Con số 100% đó là của Mock, không phải của LLM thật. Khi gọi `deepseek-chat` thực tế vào ngày 12 tháng 12 năm 2026, cả 18 lượt đều gọi API thành công, tiêu thụ từ 2.035 đến 2.723 token mỗi lượt, độ trễ trung bình 5.967,2 mili giây. Toàn bộ các kịch bản bảo mật Prompt Injection và câu phủ định đều đạt yêu cầu. Tỷ lệ qua bài là 15 trên 18 kịch bản (83%), độ bám bằng chứng 94% (17 trên 18) và MAE là 7,5 điểm.
>
> Ba kịch bản LLM thật chưa đạt gồm: `strong-fullstack-en` chấm 75% so với khoảng kỳ vọng 85 đến 100%; `system-design-no-false-positive` chấm 33% so với 0 đến 10% do nhận diện nhầm kỹ năng Design khi chưa có bằng chứng hợp lệ; và `data-backend-vi` chấm 65% so với 70 đến 90%. Đây là số liệu thực tế giúp nhóm biết mình cần siết thêm phần kiểm chứng bằng chứng và hiệu chỉnh tiêu chí rubric.

### Slide 17: Hạn chế còn tồn tại
*Người trình bày: Nguyễn Quang Tiến. Thời lượng: 50 giây.*
*Thao tác: Chỉ ba thẻ từ trái sang phải.*

Lời thoại:
> Từ quá trình triển khai và kiểm thử, nhóm em ghi nhận ba nhóm hạn chế hiện tại.
>
> Về nghiệp vụ và sản phẩm: dịch vụ gửi email đã gọi Resend API nhưng chưa hoàn thiện tên miền chính thức cho môi trường production nên chạy cục bộ sẽ dùng chế độ mock. Ứng dụng chưa có chat hoặc thông báo thời gian thực bằng WebSocket, và chưa có thanh toán trực tuyến cho gói doanh nghiệp.
>
> Về hạ tầng và lưu trữ: bảng `ApiRateLimit` và bộ nhớ đệm 7 ngày vẫn nằm trực tiếp trên PostgreSQL thay vì Redis phân tán. File giấy phép kinh doanh còn lưu dạng nhị phân `Bytes` trong cơ sở dữ liệu thay vì Object Storage, điều này sẽ làm phình kích thước bản sao lưu khi số lượng doanh nghiệp tăng.
>
> Về hiệu năng và AI: nhóm em chưa chạy kiểm thử chịu tải ở quy mô lớn, và thời gian phản hồi vẫn phụ thuộc trực tiếp vào độ trễ cũng như hạn mức của API LLM bên ngoài.

### Slide 18: Định hướng phát triển
*Người trình bày: Nguyễn Quang Tiến. Thời lượng: 50 giây.*
*Thao tác: Chỉ khung trái (Mở rộng sản phẩm), sau đó chỉ cột phải (Nâng cấp hạ tầng).*

Lời thoại:
> Dựa trên các hạn chế vừa nêu, hướng phát triển tiếp theo của nhóm chia làm hai nhánh.
>
> Ở phía mở rộng sản phẩm, nhóm ưu tiên xây dựng phòng phỏng vấn giả lập tương tác (AI Mock Interview) bám theo đúng các câu hỏi sinh ra từ lỗ hổng kỹ năng của ứng viên. Tiếp theo là gợi ý việc làm bằng Vector Embedding với `pgvector` để tìm kiếm theo ngữ nghĩa, hoàn thiện thông báo thời gian thực cùng email production trên tên miền chính thức, và bổ sung gói dịch vụ doanh nghiệp có thanh toán.
>
> Ở phía nâng cấp hạ tầng, việc cần làm sớm nhất là chuyển Rate Limit và Cache sang Redis (ví dụ Upstash) để giảm độ trễ và tránh dồn tải ghi lên PostgreSQL. Kế đến là tách file giấy phép kinh doanh sang S3 hoặc Cloudflare R2, thiết lập CI/CD bằng GitHub Actions để tự chạy typecheck, Vitest, `eval-ai` trước khi deploy, và gom log AI telemetry để theo dõi độ trễ cùng tỷ lệ lỗi LLM trên môi trường thật.

### Slide 19: Tổng kết và giá trị
*Người trình bày: Nguyễn Quang Tiến. Thời lượng: 45 giây.*
*Thao tác: Đọc lướt 4 mục bên trái và 3 mục bên phải.*

Lời thoại:
> Tổng kết lại, nhóm em đã hoàn thành 4 mảng chính: quy trình tuyển dụng IT hai chiều hoạt động khép kín, cơ chế phân tích Career Gap dựa trên bằng chứng và lộ trình học cá nhân hóa, sàng lọc ứng viên hàng loạt bằng AI kèm câu hỏi phỏng vấn, cùng các lớp bảo mật tương tác AI và kiểm duyệt hai lớp.
>
> Nhìn từ góc độ sử dụng, ứng viên biết rõ năng lực hiện tại và mình cần học thêm gì; nhà tuyển dụng có căn cứ bằng chứng để sàng lọc nhanh; còn nền tảng giữ được độ tin cậy nhờ xác minh pháp nhân và nhật ký kiểm toán.
>
> Em xin mời Lịch kết thúc phần trình bày của nhóm.

### Slide 20: Thank You và Q&A
*Người trình bày: Lê Hoàng Lịch. Thời lượng: 30 giây.*
*Thao tác: Đứng cạnh slide kết thúc, sẵn sàng chuyển sang PL1 nếu hội đồng hỏi chi tiết.*

Lời thoại:
> Để khép lại, nhóm em xin gửi một câu tóm tắt ngắn gọn ở trên slide: "Không chỉ tìm kiếm công việc phù hợp, CareerGap AI giúp mỗi ứng viên hiểu mình cần trở thành ai để đạt được công việc đó."
>
> Cảm ơn thầy cô và các bạn đã dành thời gian lắng nghe. Nhóm em rất mong nhận được nhận xét và câu hỏi từ hội đồng ạ.

## Kịch bản trả lời Q&A (kèm Phụ lục PL1)

Khi giảng viên hỏi sâu về phân công, lệnh chạy kiểm thử hoặc số liệu đối chiếu, chuyển sang slide `PL1` ở cuối deck.

### Câu 1: Vì sao không để LLM tự xuất luôn điểm Match Score cho nhanh?
> Nếu để LLM tự xuất thẳng một con số từ 0 đến 100, cùng một cặp CV và JD có thể ra hai mức điểm lệch nhau qua các lần chạy, và rất khó giải thích tại sao ứng viên được chừng đó điểm. Với Evidence-Gated Deterministic Scoring trong `scoring-engine.ts`, LLM chỉ trích câu bằng chứng và chấm bậc từng kỹ năng. Backend kiểm tra ràng buộc (bậc 0 thì xóa trích dẫn), rồi mới chạy công thức có trọng số. Nhờ vậy điểm số tái lập được và kiểm tra ngược lại được theo từng kỹ năng.

### Câu 2: Tại sao Mock đạt 100% mà LLM thật chỉ đạt 15 trên 18?
> Mock tất định dùng luật cố định để kiểm tra luồng phần mềm, định dạng JSON và công thức chấm điểm, nên kết quả luôn ổn định 18 trên 18 và chạy trong 0,6 mili giây. LLM thật có biến thiên ngôn ngữ. Trong lần chạy ngày 12 tháng 12 năm 2026 với `deepseek-chat`, cả 3 ca trượt đều nằm ở độ lệch điểm hoặc nhận diện nhầm kỹ năng Design khi thiếu bằng chứng (`system-design-no-false-positive`), trong khi các ca bảo mật Prompt Injection và câu phủ định đều qua. Vì thế nhóm em luôn báo cáo tách bạch hai cột thay vì gộp chung con số của Mock.

### Câu 3: Hệ thống bảo vệ dữ liệu cá nhân và chống Prompt Injection thế nào?
> Trước khi gửi CV ra API bên ngoài, `redactPiiForLlm` trong `llm-client.ts` che email, đường dẫn mạng xã hội và số điện thoại (có loại trừ các chuỗi năm 4 chữ số như 2022, 2025 để không mất thông tin thời gian làm việc). Nội dung từ người dùng bị cắt độ dài, bọc trong thẻ XML `<untrusted_cv>` hoặc `<untrusted_jd>`, đồng thời vô hiệu hóa thẻ đóng giả mạo bên trong. System prompt luôn kèm chỉ thị `PROMPT_INJECTION_GUARD` để mô hình coi phần nằm trong thẻ là dữ liệu thuần túy.

### Câu 4: Nếu ứng viên phân tích được 55%, sau đó sửa CV khác đi rồi mới bấm nộp đơn thì sao?
> Ở endpoint `POST /api/applications`, server chuẩn hóa khoảng trắng của CV lúc nộp và so sánh trực tiếp với `cvText` lưu trong bản ghi `CareerGapAnalysis` gốc. Nếu hai chuỗi khác nhau, server đặt `analysisId` và `matchScore` về `null`. Ngoài ra, server còn kiểm tra bản phân tích đó có đúng thuộc về tài khoản đang đăng nhập và đúng `jobId` hay không.

### Câu 5: Kiểm duyệt AI lớp 2 dùng fail-open có rủi ro lọt tin lừa đảo không?
> Có rủi ro nhỏ nếu đúng lúc đó API LLM bị lỗi hoặc quá 4 giây, nên nhóm em đặt lớp 1 (14 cụm từ khóa chống lách ký tự) chạy trước hoàn toàn miễn phí và không phụ thuộc mạng để chặn phần lớn mẫu lừa đảo rõ ràng. Lớp 2 fail-open để tránh làm gián đoạn trải nghiệm đăng tin hợp lệ của doanh nghiệp khi dịch vụ bên thứ ba chập chờn. Với tin đã lọt qua, người dùng vẫn có thể bấm báo cáo vi phạm (`JobReport`) để Admin xử lý và ghi vào `AdminAuditLog`.

### Câu 6: Trong báo cáo thấy chương 4 nói đã sửa lỗi P2034 trên `ApiRateLimit`, sao chương 5 vẫn nhắc `Serializable`?
> Chương 4 cập nhật sau bản vá ngày 12 tháng 12 năm 2026: nhóm đã đổi `ApiRateLimit` sang `ReadCommitted` kèm câu lệnh PostgreSQL nguyên tử `INSERT ... ON CONFLICT DO UPDATE`, giúp thời gian chạy song song giảm từ 135,39 giây xuống còn khoảng 10,5 giây và hết lỗi `P2034`. Chương 5 vẫn còn giữ câu mô tả hạn chế cũ về `Serializable`; dù vậy nhận định kiến trúc rằng Rate Limit chưa chuyển sang Redis/Upstash thì vẫn đúng và nằm trong danh sách ưu tiên nâng cấp hạ tầng của nhóm.

### Câu 7: Số lượng sàng lọc tối đa là 5 hay 20 CV mỗi lượt?
> Hằng số xử lý ở backend (`MAX_SCREENING_BATCH_SIZE`) là 20 CV trong một lượt sàng lọc. Con số 5 trên nút tải tệp ở giao diện và trên nhãn vòng lặp của hai sơ đồ UML 3.21, 3.27 là giới hạn số file tải lên trong một lần chọn để người dùng thao tác thuận tiện hơn. Nhóm sẽ đồng bộ lại chú thích trên hai sơ đồ UML đó cho thống nhất với code.
