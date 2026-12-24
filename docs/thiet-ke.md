# Du Ying: thiết kế (duyệt 24/12/2026)

**Mục đích:** trợ lý cá nhân trên điện thoại, chỉ lo nhắc lịch, nhắc việc, ghi chú, thời tiết, mức dùng Claude,
email gấp/chưa đọc (Gmail), lịch âm, đọc các lịch Google, nhập hàng loạt từ Excel.

**Không làm:** giao việc cho người khác, biên bản họp, kho tài liệu, gửi hay xóa email, Outlook công ty.

**Cách đã chọn:** web app tĩnh (GitHub Pages) + Google Apps Script chạy trong tài khoản của người dùng.
Đã cân nhắc: chỉ web app (phải đăng nhập lại, app đóng thì không canh email); app trên kho ứng dụng (tốn phí, chờ duyệt).

**Quyết định kỹ thuật**
- Dữ liệu gốc nằm trên máy (localStorage). Mục có ngày được đẩy sang lịch Google tên "Du Ying"; Google Calendar lo nhắc khi app đóng.
- Lịch âm không có trong RRULE, nên mục lặp theo âm được trải thành từng ngày dương (3 năm với mục hằng năm).
- Câu đơn giản hiểu ngay trên máy (`js/parse.js`); câu khó mới gửi Gemini, và việc Gemini đề xuất phải bấm Lưu.
- Gmail chỉ xin quyền `gmail.readonly`. Khóa Gemini và mã kết nối chỉ nằm trên máy.
- Mức Claude: statusline của Claude Code trên máy tính gửi số lên, dùng mã riêng chỉ ghi được số này.
