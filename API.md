# Chạy XUNG API local

API dùng Node.js, Express và SQL Server. Website được phục vụ cùng origin với API để session cookie hoạt động; không mở HTML bằng `file://`.

## Chạy lần đầu

1. Mở PowerShell trong thư mục dự án.
2. Chạy `npm install` nếu chưa cài các package.
3. Chạy `npm start`.
4. Mở `http://localhost:3000`.
5. Kiểm tra API tại `http://localhost:3000/api/health`.

Tab `Đơn hàng` mở trang riêng cho khách hàng và chỉ hiển thị đơn của tài khoản đang đăng nhập. Quản trị viên xem và xử lý tất cả đơn trong tab `Đơn hàng` của bảng điều khiển quản trị.

## SEO sản phẩm

Đặt `PUBLIC_SITE_URL` thành origin công khai chuẩn của website (không có dấu `/` cuối), ví dụ `https://snap-outfield-embassy.ngrok-free.dev`. Trang cửa hàng dùng các URL `/san-pham`, `/laptop`, `/dien-thoai`, `/phu-kien` và `/khuyen-mai`; giỏ hàng, đơn hàng, tài khoản và quản trị dùng `/gio-hang`, `/don-hang`, `/tai-khoan` và `/quan-tri`. Các đường dẫn `.html` cũ được chuyển hướng sang URL gọn. Trang sản phẩm dùng `/san-pham/:slug`; đường dẫn cũ `chi-tiet.html?id=:slug` được chuyển hướng sang URL mới. Các trang danh mục và chi tiết được server render metadata/canonical; trang chi tiết còn có Open Graph và schema.org Product từ dữ liệu SQL, cùng liên kết chia sẻ Facebook dùng URL canonical. `GET /sitemap.xml` liệt kê trang chủ, danh mục và sản phẩm đang hoạt động; `GET /robots.txt` khai báo sitemap và loại trừ các trang tài khoản/quản trị.

Mô tả sản phẩm và thông số được quản lý trong `dbo.Products`. Khi thay đổi hostname công khai, cập nhật `PUBLIC_SITE_URL` trong `.env` để canonical, Open Graph và sitemap trỏ đúng domain; khởi động lại API sau khi sửa.

Form đăng ký nhận tin trên trang chủ gửi email tới audience Mailchimp được cấu hình trong `index.html`. Dùng địa chỉ email thử nghiệm có sự đồng ý để kiểm tra form và xác nhận đăng ký trong Mailchimp.

Mặc định server kết nối instance SQL Server `MSI`, database `XUNGStore`, bằng Windows Authentication của tài khoản Windows đang chạy `npm start`. Có thể chỉnh các biến `SQL_SERVER`, `SQL_DATABASE`, `SQL_DRIVER`, `PORT` và `SESSION_SECRET` trong `.env`. Không đặt mật khẩu SQL trong JavaScript phía trình duyệt.

Thanh toán trực tuyến hiện dùng **VNPay Sandbox** cố định, không kết nối cổng production. Đăng ký tài khoản test tại [trang đăng ký dành cho developer của VNPay](https://pay.vnpaytest.vn/dev-registration), sau đó điền `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` do VNPay cấp vào `.env` cục bộ. `VNPAY_RETURN_URL` mặc định là `http://localhost:3000/api/payment/vnpay/return`; nếu mở luồng trên thiết bị khác, URL này phải trỏ tới địa chỉ máy chủ mà thiết bị đó truy cập được. Sandbox dùng giao dịch thử, không trừ tiền thật.

Khi đặt đơn với VNPay, server tạo đơn ở trạng thái chờ thanh toán rồi chuyển trình duyệt tới sandbox để người dùng chọn phương thức thanh toán được merchant hỗ trợ. Không gửi `vnp_BankCode` để VNPay hiển thị các phương thức khả dụng. Chỉ phản hồi đã ký hợp lệ từ VNPay mới cập nhật đơn thành đã thanh toán. `GET /api/payment/vnpay/ipn` nhận thông báo server-to-server; để VNPay gọi được IPN, cần khai báo URL HTTPS công khai này trong cấu hình merchant. Không đánh dấu đơn đã thanh toán chỉ vì người dùng mở hoặc quét QR.

Thanh toán quốc tế dùng **PayPal Sandbox**. Tạo REST app trong PayPal Developer Dashboard và đặt `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` cùng `PAYPAL_VND_TO_USD_RATE` trong `.env` cục bộ. Mặc định tỷ giá demo là `1 USD = 25.000 VND`; đây là tỷ giá cố định để kiểm thử, không phải tỷ giá thị trường. Không đổi tỷ giá khi còn đơn PayPal đang chờ thanh toán. Máy chủ tạo đơn PayPal bằng USD, chỉ cập nhật đơn thành đã thanh toán sau khi PayPal xác nhận capture `COMPLETED` và mã đơn/số tiền khớp. Không dùng credential Sandbox ở production.

Với database XUNGStore đã tồn tại, chạy `database/paypal-payment-migration.sql` một lần trong SSMS để cho phép `PaymentMethod = 'paypal'`. Database mới tạo từ `database/xung.sql` đã có thay đổi này. Các URL quay lại PayPal được tạo từ `PUBLIC_SITE_URL`; khi kiểm thử trên thiết bị khác, URL công khai phải truy cập được và dùng HTTPS.

`msnodesqlv8` cần ODBC Driver for SQL Server có trên máy. Nếu API báo lỗi driver/ODBC, cài Microsoft ODBC Driver 17 hoặc 18 for SQL Server rồi khởi động lại API.

Nếu npm cảnh báo đã chặn install script của `msnodesqlv8`, duyệt script của package đó rồi chạy `npm rebuild msnodesqlv8`.

## Endpoints

### Công khai

- `GET /api/health`
- `GET /api/categories`
- `GET /api/products?category=laptop&q=blade&sort=price-asc`
- `GET /api/products/:slug`
- `POST /api/auth/register` với JSON gồm `name`, `phone` (10 chữ số), `email`, `address`, `gender` (`male`, `female`, `other` hoặc `unspecified`), `password`; `identityNumber` (CCCD 12 chữ số) là tùy chọn.
- `POST /api/auth/login` với JSON `{ "email": "a@example.com", "password": "mat-khau" }`
- `GET /api/auth/me`
- `PUT /api/auth/profile` (cần đăng nhập) với JSON `{ "name": "Nguyen Van A", "phone": "0912345678", "address": "...", "gender": "unspecified", "identityNumber": "012345678901" }`; số điện thoại phải có 10 chữ số và không trùng tài khoản khác; CCCD 12 chữ số là tùy chọn, để trống sẽ giữ nguyên CCCD đã lưu. CCCD được mã hóa AES-256-GCM trong `IdentityNumberEncrypted`; `IdentityNumberHash` là HMAC riêng để kiểm tra trùng lặp.
- `POST /api/auth/logout`

### Cần đăng nhập

- `GET /api/cart`
- `POST /api/cart/items` với JSON `{ "productSlug": "blade-16", "quantity": 1 }`
- `PUT /api/cart/items/:slug` với JSON `{ "quantity": 2 }`; đặt `0` để xóa dòng hàng
- `DELETE /api/cart/items/:slug`
- `DELETE /api/cart`
- `POST /api/orders` với JSON có `name`, `email`, `phone`, `address`, `city`; có thể gửi thêm `ward`, `district`, `paymentMethod` (`cod`, `online` hoặc `paypal`) và `note`. Với `online` hoặc `paypal`, server tạo đơn chờ thanh toán và trả `paymentUrl` để client chuyển tới VNPay hoặc PayPal Sandbox.
- `GET /api/orders` trả về danh sách đơn của tài khoản đang đăng nhập, gồm trạng thái, địa chỉ nhận, thanh toán và các sản phẩm trong đơn.
- `POST /api/wishlist/:slug`
- `DELETE /api/wishlist/:slug`

### VNPay callbacks

- `GET /api/payment/vnpay/return` kiểm tra chữ ký kết quả VNPay và chuyển khách về trang đơn hàng.
- `GET /api/payment/vnpay/ipn` xác minh và cập nhật trạng thái thanh toán từ server VNPay; endpoint này không yêu cầu đăng nhập vì VNPay gọi trực tiếp.

### PayPal callbacks

- `GET /api/payment/paypal/return` xác minh đơn và số tiền từ PayPal, capture giao dịch qua server rồi mới đánh dấu đơn đã thanh toán.
- `GET /api/payment/paypal/cancel` hủy đơn PayPal đang chờ của tài khoản hiện tại và hoàn lại tồn kho đã giữ.

### Quản trị (cần đăng nhập bằng tài khoản có `Role = 'admin'`)

- `GET /api/admin/summary` — tổng quan đơn hàng, doanh thu đã hoàn tất, khách hàng và tồn kho.
- `GET /api/admin/products`
- `POST /api/admin/products` và `PUT /api/admin/products/:id` — thêm/cập nhật sản phẩm.
- `DELETE /api/admin/products/:id` — ẩn sản phẩm, không xóa dữ liệu lịch sử đơn hàng.
- `GET /api/admin/orders` và `PUT /api/admin/orders/:id` với `{ "status": "confirmed", "paymentStatus": "paid" }`.
- `GET /api/admin/users`
- `PUT /api/admin/users/:id/active` với `{ "active": false }` — chỉ áp dụng cho khách hàng; không thể tự khóa hoặc khóa tài khoản quản trị.

Việc phân quyền được kiểm tra ở API bằng dữ liệu trong SQL Server. Ẩn liên kết trên giao diện không thay thế bước kiểm tra quyền của máy chủ.

## Cấp quyền quản trị trong SSMS

1. Mở `database/admin-role-migration.sql` trong SSMS và chạy để thêm cột `Role`. Người dùng hiện có và tài khoản đăng ký mới mặc định là `customer`.
2. Sau khi xác định đúng email tài khoản cần cấp quyền, chạy thủ công:

```sql
USE [XUNGStore];
UPDATE dbo.Users
SET Role = N'admin'
WHERE Email = N'email-cua-ban@example.com';
```

3. Khởi động lại server Node.js, đăng xuất rồi đăng nhập lại tài khoản đó. Không có chức năng tự đăng ký hoặc tự nâng quyền quản trị trên website.

Không cần xóa hoặc tạo lại database. `database/xung.sql` cũng chứa migration idempotent cho cột này nếu đang được dùng để cập nhật schema; file `database/admin-role-migration.sql` là lựa chọn gọn hơn khi chỉ cần cấp vai trò.

API không tự tạo database. `XUNGStore` và các bảng cần có sẵn; tài khoản Windows chạy API phải được SQL Server cấp quyền đọc/ghi các bảng đó. Khi nâng cấp cơ sở dữ liệu hiện có, chạy lại `database/xung.sql` trong SSMS để thêm các cột và chỉ mục duy nhất cho thông tin đăng ký. CCCD được mã hóa AES-256-GCM ở cột `IdentityNumberEncrypted`; `IdentityNumberHash` chỉ dùng để kiểm tra trùng. Cần giữ ổn định và bảo mật `SESSION_SECRET`, vì khóa mã hóa và HMAC được dẫn xuất từ giá trị này.

## Lưu ý bảo mật

- Mật khẩu tài khoản được hash bằng bcrypt trước khi lưu.
- Session cookie là `httpOnly`, được bảo vệ bằng rate limit ở endpoint đăng nhập/đăng ký.
- Live chat tawk.to được nhúng trên các trang qua `js/support-chat.js`. Widget tải JavaScript từ dịch vụ bên thứ ba.
- Session store mặc định trong RAM chỉ phù hợp chạy local/demo; khi triển khai thật cần store bền vững, HTTPS, `SESSION_SECRET` riêng và tài khoản database quyền tối thiểu.
- Không đưa file `.env` hoặc mật khẩu vào Git.
