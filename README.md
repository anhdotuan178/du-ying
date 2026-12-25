# Du Ying

Trợ lý cá nhân trên điện thoại: nhắc lịch, nhắc việc, ghi chú, lịch âm, thời tiết, email gấp, mức dùng Claude, nhập lịch từ Excel.

**Mở app:** https://anhdotuan178.github.io/du-ying/

## Cài đặt

### 1. Kết nối Google (một lần, trên máy tính, khoảng 5 phút)
Mở app bằng Chrome, vào **Cài đặt → Cài lần đầu** và làm theo từng bước. Bước này giúp điện thoại đổ chuông khi app đóng, đọc các lịch Google và email.

### 2. Đưa app lên điện thoại
1. iPhone: mở link bằng **Safari**, bấm Chia sẻ → **Thêm vào MH chính**. Android: mở bằng **Chrome**, bấm ⋮ → **Thêm vào màn hình chính**.
2. Trên máy tính: **Cài đặt → Chép mã kết nối**, gửi cho chính mình.
3. Trên điện thoại, mở app **từ biểu tượng**: **Cài đặt → dán mã → Kết nối**. Xóa tin nhắn chứa mã sau khi xong.
4. Cài app **Google Calendar**, cho phép thông báo và bật hiện lịch tên **Du Ying**. Chuông nhắc đi qua app này.

### 3. Khóa Gemini (nên có)
Lấy tại https://aistudio.google.com/apikey, dán vào **Cài đặt → Gemini**. Không có khóa thì các câu ở dưới vẫn chạy.

### 4. Mức dùng Claude (tùy chọn)
Chạm ô **Claude** ở tab Hôm nay → **Chép mã máy tính**. Trên máy tính, trong thư mục này:

```
node tools/claude-usage.mjs --install
```

Số chỉ cập nhật khi bạn dùng Claude Code trong terminal. Gỡ: thay `--install` bằng `--remove`.

## Nói gì với Du Ying

| Bạn nói | Kết quả |
|---|---|
| Mai 9h họp với Lan | Ghi lịch, báo nếu trùng giờ |
| Đi Hải Phòng từ 28 đến 30 | Lịch nhiều ngày |
| 20 phút nữa nhắc tôi tắt bếp | Việc có giờ |
| Ngày 25 hằng tháng trả tiền điện | Việc lặp lại |
| Nhắc tôi rằm hằng tháng thắp hương | Lặp theo ngày âm |
| Giỗ ông nội 10 tháng 3 | Giỗ, ngày âm, lặp hằng năm |
| Sinh nhật mẹ 12/3/1960 âm lịch | Sinh nhật âm |
| Tuần sau có lịch gì / Mai tôi rảnh lúc nào | Đọc lịch, giờ trống |
| Dời họp với Lan sang 10 giờ / Hủy lịch họp / Hoàn tác | Sửa lịch |
| Có email gấp không / Thời tiết Đà Nẵng ngày mai / Rằm tháng 7 là ngày nào | Hỏi nhanh |

## Khi nào điện thoại nhắc

| Mục | Mặc định |
|---|---|
| Lịch có giờ | Trước 30 phút (đổi được) |
| Việc có giờ | Đúng giờ (đổi được) |
| Việc chỉ có ngày | 8:00 sáng |
| Lịch cả ngày, sinh nhật, giỗ | 20:00 tối hôm trước |
| Thư gấp | Trong khoảng 10–15 phút sau khi thư đến, trừ 22:00–6:00 (đổi được) |

## Dữ liệu và quyền riêng tư
- Lịch, việc, ghi chú nằm trên máy bạn; mục có ngày được chép sang lịch "Du Ying" trong Google của bạn. Repo này không chứa dữ liệu hay khóa nào.
- Mỗi máy giữ dữ liệu riêng. Máy khác thấy các mục có ngày qua Google; ghi chú và việc không có hạn thì không. Hãy **Sao lưu** thường xuyên.
- Email: chỉ quyền đọc. Nội dung thư chỉ gửi cho Gemini khi bạn bấm nút ở thư đó.
- Câu cần Gemini: gửi kèm vài tin nhắn gần nhất của bạn, của Gemini và lời xác nhận của app (ví dụ "Đã lưu…"). Câu trả lời đọc từ email hay lịch không gửi.
- Mã kết nối mở được lịch và email của bạn. Lỡ lộ thì chạy hàm `doiMa` trong script.google.com rồi kết nối lại.

## Dành cho người sửa mã
`npm test` chạy kiểm thử. Thiết kế: [docs/thiet-ke.md](docs/thiet-ke.md). Đổi `gas/Code.gs` thì phải dán lại và triển khai phiên bản mới trong Apps Script. Dữ liệu thời tiết: Open-Meteo.
