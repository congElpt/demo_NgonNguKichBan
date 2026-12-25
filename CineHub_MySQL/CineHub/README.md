# CineHub

Đồ án website xem phim trực tuyến, bản độc lập theo thiết kế CineHub. Dùng Node.js, Express, MySQL 8, React cho danh mục, Tailwind CSS và CSS của giao diện. Server dựng HTML cho các đường dẫn công khai để giữ nội dung, canonical và metadata khi mở trực tiếp. Video lưu dưới dạng tệp, MySQL lưu thông tin phim, tập, đường dẫn và tương tác.

## Chạy trên Windows

1. Cài Node.js 22 trở lên và MySQL Server 8.0/8.4. Khởi động dịch vụ MySQL.
2. Mở MySQL Workbench, kết nối tới MySQL và chạy:

   ```sql
   CREATE DATABASE IF NOT EXISTS cinehub
     CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   ```

3. Sao chép `.env.example` thành `.env`. Sửa `MYSQL_URL` theo tài khoản MySQL của bạn. Ví dụ cấu trúc: `mysql://root:MẬT_KHẨU@127.0.0.1:3306/cinehub`. Nếu mật khẩu chứa ký tự đặc biệt, phải mã hóa URL (ví dụ `@` là `%40`, `#` là `%23`).
4. Chạy `npm ci` rồi `npm start` trong thư mục chứa `package.json`, hoặc nhấp đúp `Chay_CineHub.cmd` (hay `Run.cmd`) sau khi sửa `.env`. Mở http://localhost:3000. Khi chạy lần đầu, ứng dụng tạo các bảng theo `database/schema.sql` và nạp phim ngắn minh họa.

> **Lưu ý về khởi tạo nhanh:** Để thuận tiện cho việc cài đặt và chạy thử dự án, nhóm có nhờ công cụ hỗ trợ tạo sẵn file `.cmd` (`Chay_CineHub.cmd` / `Run.cmd`) giúp tự động sao chép `.env` từ `.env.example`, cài đặt thư viện (`npm ci`) nếu chưa có `node_modules` và khởi chạy server nhanh chóng chỉ bằng một cú nhấp chuột.
5. Các tập mẫu có sẵn HLS. Để **tải MP4 mới**, cài FFmpeg và thêm vào PATH, hoặc đặt `FFMPEG_PATH` tới tệp `ffmpeg.exe`.

Tài khoản sẵn cho localhost, chỉ dùng để demo:

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Quản trị viên | `admin@cinehub.local` | `CineHub!2026` |
| Thành viên | `demo@cinehub.local` | `XemPhim!2026` |

Trang quản trị: http://localhost:3000/admin, sau khi đăng nhập tài khoản quản trị. Tài khoản cấu hình qua biến môi trường chỉ có tác dụng khi tạo quản trị viên lần đầu.

## Thử các chức năng

- Khách mở **Phim**, lọc theo thể loại, quốc gia, năm; có thể tìm bằng tên, diễn viên, đạo diễn. Chọn “Đường chân trời” để thử trình phát HLS có 2 tập, phụ đề WebVTT, đổi tốc độ, tự chuyển tập và xem tiếp.
- Thành viên có thể bình luận và sửa/xóa bình luận của mình, đánh giá 1–5 sao, lưu yêu thích, xóa lịch sử, sửa hồ sơ và đổi mật khẩu.
- Quản trị viên vào **Phim → Thêm phim mới → Lưu và thêm tập**. Chọn MP4 trong màn hình tập phim. Server đọc thời lượng rồi tạo HLS. Sau khi có tập, vào **Sửa phim** và tích **Hiển thị trong danh mục**. Tệp không được tự công khai lên một dịch vụ bên ngoài; chúng nằm trong `uploads/` của dự án.
- **Thể loại, Quốc gia, Tài khoản, Bình luận** có các trang riêng. **Thống kê** lọc theo giai đoạn, phim và thể loại, so với kỳ trước và xuất tệp `.xlsx`. Một lượt phát được tính tối đa một lần mỗi ngày cho cùng một tập và cùng thành viên hoặc phiên khách.
- **Kích hoạt / quên mật khẩu:** cấu hình `SMTP_URL` và `MAIL_FROM` để gửi email thật. Nếu không cấu hình SMTP khi chạy localhost, mở tệp `.eml` mới nhất trong thư mục `mail-dev/` và sao chép đường dẫn vào trình duyệt; ứng dụng không gửi email ra Internet trong chế độ này.

## Mã nguồn

- `frontend/`: danh mục tương tác React lấy dữ liệu từ `GET /api/phim`; build bằng `npm run build`. Các trang khác do Express dựng HTML và xử lý form; trình phát HLS dùng hls.js.
- `src/server.js` nhận yêu cầu và kiểm tra quyền. `src/cinehub.js` chứa chuyển mã, email, thống kê. `src/mysql-store.js` xử lý truy vấn MySQL có tham số.
- `database/schema.sql`: các bảng, liên kết phim–thể loại, mỗi phim có các tập, mỗi người chỉ có một đánh giá cho từng phim.
- Xác thực dùng BCrypt và JWT trong cookie HttpOnly, kèm phiên để thu hồi khi khóa tài khoản hoặc đổi mật khẩu. Bản demo chạy một tiến trình; khởi động lại cần đăng nhập lại.
- Có thể chạy kiểm thử bằng `MYSQL_TEST_URL=mysql://…/cinehub_test npm test` (trên PowerShell đặt `$env:MYSQL_TEST_URL` trước). Dùng database riêng kết thúc bằng `_test`, tuyệt đối không dùng database đang có dữ liệu thật.

Đây là bản chạy thử tại localhost, chưa triển khai dịch vụ công khai. Chỉ tải lên nội dung bạn được phép sử dụng.
