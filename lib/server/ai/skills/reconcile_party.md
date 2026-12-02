---
name: reconcile_party
description: Đối chiếu số dư và lịch sử một đối tác theo khoảng thời gian.
tools: [get_party, search_entries, propose_plan]
---
1. Hỏi một câu nếu chưa rõ đối tác/khoảng ngày; không chọn hộ tên mơ hồ.
2. Gọi get_party để lấy số dư thật. Gọi search_entries với partyName, from/to nếu người dùng đã cung cấp.
3. Giải thích từng khoản bằng số từ tool; không tự tính số dư từ danh sách bị giới hạn. Số dư tổng và giao dịch lọc có phạm vi khác nhau.
4. Chỉ khi người dùng chỉ rõ dòng sai và đồng ý sửa, gọi propose_plan với void_entry/record_entry đã đối chiếu tool. Không xác nhận thay.
