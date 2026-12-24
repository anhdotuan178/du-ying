# Góp ý và tự sửa lỗi

1. App ghi góp ý (Cài đặt > Góp ý, nút "Báo sai" dưới câu trả lời, hoặc nhắn "góp ý …") và lỗi kỹ thuật (`report` trong `js/app.js`). Lỗi được che bằng `mask`, tối đa 10 lỗi mỗi ngày, tắt được trong Cài đặt.
2. Khi đồng bộ, chúng được cất thành sự kiện ngày 1/1/2000 trong lịch "Du Ying" riêng của người dùng, tên bắt đầu bằng `[Du Ying]`.
3. Tác vụ định kỳ `du-ying-tu-sua` của Claude trên máy tính đọc, tái hiện, viết kiểm thử, sửa, tăng `js/version.js` rồi đưa lên GitHub. Mục đã xử lý ghi trong `da-xu-ly.local.json` (không đưa lên GitHub).
4. App thấy bản mới thì mời cập nhật.

Repo này công khai: không chép nội dung góp ý, tên người hay lịch của người dùng vào mã, kiểm thử hay lời ghi commit.
