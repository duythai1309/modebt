# Brief vòng 5: gợi ý sản phẩm tài chính MoMo (2026-11-30)

Vấn đề người dùng thấy: hỏi "Nếu tôi vẫn muốn nhập hàng thì sao" trong Hỏi AI không thấy gợi ý MoMo nào. Hiện gợi ý trả sau chỉ là `<details>` "Thông tin trả sau nhập hàng" ẩn trong AskBuyCard, chỉ khi câu hỏi có số tiền; câu hỏi tiếp không có số tiền thì mất ngữ cảnh nhập hàng; AI không được phép nhắc sản phẩm.

Mục tiêu (theo tài liệu dự thi, Pillar 2 "Cross sale"): khi AI thấy tiệm kẹt tiền nhập hàng mùa cao điểm nhưng có khả năng trả → gợi ý **Ví Trả Sau** của MoMo thay vì vay nóng; khi tiền nhàn rỗi sau khi đã giữ đủ tiền trả nhà cung cấp → gợi ý **Túi Thần Tài**. Hợp đồng: `lib/contracts.ts` phần "round 5" (`FinanceOffer`, `ChatResponse.offers`, `GET /api/offers`) — luật chọn gợi ý ghi ngay trong comment, làm đúng luật đó. Không sửa contract.

Quy tắc chung: không bịa lãi suất, phí, hạn mức, thời hạn — luôn hiện `note`. Không dùng logo MoMo; được ghi tên sản phẩm "Ví Trả Sau", "Túi Thần Tài" và chữ "MoMo". Không dùng chữ "nợ", "khoản vay", "cấp vốn", "duyệt". Chữ ≥ 16px, chạm ≥ 44px, 390px và 1440px. Mỗi task commit riêng; test/tsc/lint sạch. Không deploy.

## Track A — backend + web (~/so-no-a, branch track-a, reset về main trước) — pane w17:p2
1. `lib/core/offers.ts`: `financeOffers(ctx)` thuần theo luật trong contract, test đủ nhánh (số mẫu: tiền 4.200.000, giữ 1.450.000 trong 7 ngày, lời tháng 6.300.000; hỏi nhập 8 triệu → paylater amount 5.000.000 = 8.000.000 − 3.000.000 gợi ý; tiền nhàn rỗi mẫu ≥ 1.000.000 thì có savings). Headline/reasons tiếng Việt có số thật.
2. Chat: (a) nhớ ngữ cảnh nhập hàng — nếu câu hiện tại nói về nhập/lấy/đặt hàng mà không có số tiền, dùng số tiền nhập hàng gần nhất trong các tin người dùng trước đó để chạy askBuy; (b) `offers` = gợi ý phù hợp với câu hỏi (nhập hàng → paylater nếu đủ điều kiện; hỏi tiền đang có/tiền dư/ngăn kéo → savings nếu đủ điều kiện); (c) đưa offers vào ngữ cảnh model và sửa instructions: khi có offer thì được nhắc ngắn gọn tên sản phẩm MoMo như một lựa chọn để cân nhắc, không hứa được duyệt, không nêu điều kiện/lãi suất; (d) fallback không AI cũng trả offers. Sửa luôn câu fallback/AI cho câu "Nếu tôi vẫn muốn nhập hàng thì sao" (test). Bỏ `<details>` trả sau cũ trong AskBuyCard, thay bằng thẻ offer mới.
3. `GET /api/offers` (cookie hoặc Bearer) trả gợi ý dựa trên số liệu hiện tại (không có câu hỏi: savings nếu đủ điều kiện; paylater chỉ khi tiền hiện có < số cần trả trong 7 ngày + có lời).
4. Web: component `FinanceOfferCard` (nền hồng nhạt, nhãn nhỏ "Gợi ý từ MoMo", tên sản phẩm đậm, headline, reasons, số tiền, note, nút "Tìm hiểu thêm" mở hộp thoại thông tin ngắn (không link ngoài) và "Để sau" ẩn thẻ trong phiên). Hiện trong bong bóng AI ở /ask và một mục "Gợi ý tài chính" ở /cashflow. Mock client + e2e: hỏi nhập 8 triệu → thấy thẻ Ví Trả Sau; hỏi tiếp "Nếu tôi vẫn muốn nhập hàng thì sao" → vẫn thấy. Chụp docs/screens/r5-*.png.
5. Không sửa `mobile/`. Báo cáo ngắn trong `docs/track-a-report.md` mục "Vòng 5".

## Track B — iPhone (~/so-no-b, branch track-b, reset về main trước) — pane w17:p3
1. Đồng bộ kiểu từ contract (cách đang dùng cho `mobile/shared/contracts.ts`). Component `FinanceOfferCard` giống web; hiện trong câu trả lời Hỏi AI (`offers`) và trên màn Ngăn kéo ảo + Lời lỗ (gọi `GET /api/offers`). Thay phần gợi ý trả sau cũ trong thẻ nhập hàng bằng thẻ mới; màn `paylater` hiện nội dung theo offer (không còn ô [CHỖ TRỐNG]; dùng note).
2. Mock trả offers theo cùng luật (số mẫu như Track A). Test đơn vị. Chụp docs/screens/iphone-r5-*.png.
3. Chỉ sửa `mobile/` (+ docs).

## Lead
Review, merge, chạy thử backend thật, hỏi người dùng trước khi deploy; build lại app iPhone và cài lên máy.
