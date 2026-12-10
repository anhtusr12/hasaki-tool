# Hasaki Price Watcher

Extension Chrome theo dõi **đúng tổng tiền** trên `hasaki.vn/checkout/cart`. Khi tổng tiền khớp giá đã đặt, extension tự bấm **Tiến hành đặt hàng**. Ngay khi sang `/checkout`, extension bỏ qua giá và chỉ chờ/spam nút xanh **Đặt hàng**.

## Cài vào Chrome

1. Giải nén file ZIP.
2. Mở `chrome://extensions`.
3. Bật **Chế độ dành cho nhà phát triển** (Developer mode).
4. Chọn **Tải tiện ích đã giải nén** (Load unpacked).
5. Chọn thư mục `hasaki-price-auto-buy` vừa giải nén.

## Dùng

1. Đăng nhập Hasaki, thêm sẵn đúng sản phẩm/biến thể/số lượng vào giỏ và điền sẵn địa chỉ + phương thức thanh toán.
2. Mở `https://hasaki.vn/checkout/cart`.
3. Trong bảng ở góc phải dưới:
   - Nhập **Giá mục tiêu tại giỏ** chỉ bằng số, ví dụ `9000`.
   - Chọn chu kỳ refresh. Mức nhỏ nhất là 1 giây.
   - **Click mỗi nhịp** là số click trong một lượt. Nếu trang chưa chuyển, tool tự tìm nút và chạy lượt tiếp theo, không dừng ở con số này.
   - Nếu muốn tự gửi đơn, giữ bật **Tự bấm “Đặt hàng”** và tích ô xác nhận tạo đơn thật.
4. Bấm **Bắt đầu canh giá** và giữ tab mở.

Chu kỳ refresh chỉ bắt đầu đếm khi giá đã ổn định ít nhất 0,5 giây và nút **Tiến hành đặt hàng** đã render. Nếu web còn lag hoặc nút chưa xuất hiện, tool tiếp tục chờ trên trang hiện tại thay vì F5 sớm.

## Cơ chế an toàn

- Chỉ chạy ở hai URL giỏ hàng và checkout của Hasaki.
- Chỉ tại trang giỏ hàng, tổng tiền phải **bằng chính xác** giá mục tiêu.
- Tại checkout, tool không đọc hay so giá, phí ship hoặc thành tiền; nó chỉ chờ và spam nút xanh **Đặt hàng**.
- Khi đã đúng giá, tool chờ giao diện render nút rồi click liên tục; nút bị re-render thì tool tự tìm lại.
- Vòng click chỉ dừng khi Hasaki chuyển khỏi checkout/báo thành công hoặc khi bạn bấm **Dừng**.
- Có nút **Dừng** ngay trên trang.

## Lưu ý

- Tool chạy trong trình duyệt và không đọc mật khẩu hay thông tin thanh toán.
- Giao diện Hasaki có thể thay đổi. Nếu tool báo không đọc được giá hoặc không thấy nút, hãy dừng và kiểm tra.
- Tool cho phép refresh 1 giây. Nếu Hasaki giới hạn tải trang, hãy tăng lên 1,5–2 giây.
- Chế độ click liên tục có thể gửi lại thao tác nhiều lần nếu Hasaki không khóa nút; hãy kiểm tra đơn hàng ngay khi trang báo thành công.
- Sau khi tool gửi thao tác, hãy kiểm tra thông báo/kết quả đơn hàng của Hasaki.

## Test bằng website local

Phiên bản 1.4.0 hiện rõ số phiên bản trên bảng và hỗ trợ `http://localhost/*` cùng `http://127.0.0.1/*` để chạy với **Hasaki Super Sale Simulator**. Môi trường này giả lập DOM tải trễ, giá giỏ 9.000 đ nhưng checkout 19.000 đ do thêm 10.000 đ phí ship, nút bị re-render và server bỏ qua nhiều click trước khi thành công.

## Thay bản cũ bắt buộc

Nếu Chrome còn cài nhiều bản Hasaki Price Watcher, bản cũ có thể chạy trước và giữ logic cũ. Hãy xóa toàn bộ bản cũ trong `chrome://extensions`, giải nén ZIP mới vào một thư mục mới, chọn **Tải tiện ích đã giải nén**, rồi đóng/mở lại tab Hasaki. Trên bảng phải thấy **v1.4.0** và dòng **Checkout: tuyệt đối không so giá**.
