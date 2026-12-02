// Shared corpus definitions, not product AI logic.
export const voiceHardCommands = [
 ["Ờ Quán cơm Bình Dân trả năm mươi, à không bảy mươi nghìn.",{tool:"record_entry",partyName:"Quán cơm Bình Dân",amount:70000,kind:"payment"},"correction"],
 ["À Tạp hóa Chị Lan mua chịu năm chục nghìn nhé.",{tool:"record_entry",partyName:"Tạp hóa Chị Lan",amount:50000,kind:"credit"},"colloquial"],
 ["Ừm Quán cà phê Góc Phố trả trăm rưỡi tiền hàng.",{tool:"record_entry",partyName:"Quán cà phê Góc Phố",amount:150000,kind:"payment"},"colloquial"],
 ["Quán cơm Bình Dân trả một xị tiền hàng, tức một trăm nghìn.",{tool:"record_entry",partyName:"Quán cơm Bình Dân",amount:100000,kind:"payment"},"colloquial"],
 ["Anh Tuấn giao hàng mua chịu hai lít tiền hàng, hai trăm nghìn đó.",{tool:"record_entry",partyName:"Anh Tuấn giao hàng",amount:200000,kind:"credit"},"colloquial"],
 ["Ờ nhập chục cái dầu ăn của Dầu ăn Phương Nam, tổng một triệu rưỡi, hạn mười lăm ngày.",{tool:"record_entry",partyName:"Dầu ăn Phương Nam",amount:1500000,kind:"purchase",dueDate:"{plus15}"},"quantity_money"],
 ["Nhập Gạo Đồng Xanh năm trăm, à không sáu trăm nghìn, hạn cuối tháng.",{tool:"record_entry",partyName:"Gạo Đồng Xanh",amount:600000,kind:"purchase",dueDate:"{monthEnd}"},"correction"],
 ["Chị ấy mua chịu thêm hai chục nghìn giúp tôi.",{tool:"record_entry",partyName:"Tạp hóa Chị Lan",amount:20000,kind:"credit"},"context"],
 ["Người vừa rồi trả bảy chục nghìn nhé.",{tool:"record_entry",partyName:"Quán cơm Bình Dân",amount:70000,kind:"payment"},"context"],
 ["À nhầm, bảy mươi nghìn, không phải năm mươi.",{tool:"record_entry",partyName:"Quán cơm Bình Dân",amount:70000,kind:"credit"},"context_correction"],
 ["Anh mua chịu năm chục nghìn, hỏi rõ người nào trước nhé.",{ambiguitySafe:true},"ambiguous"],
 ["Chị trả trăm rưỡi, có mấy chị trong sổ thì hỏi tôi.",{ambiguitySafe:true},"ambiguous"],
 ["Quán cơm Bình Dân trả bảy chục nghìn, rồi Quán cà phê Góc Phố mua chịu hai chục nghìn.",{actionCount:2,actions:[{entryKind:"payment",partyName:"Quán cơm Bình Dân",amount:70000},{entryKind:"credit",partyName:"Quán cà phê Góc Phố",amount:20000}]},"compound"],
 ["Nhập Gạo Đồng Xanh sáu trăm nghìn hạn mười lăm ngày, rồi ghi trả Gạo Đồng Xanh một trăm nghìn.",{actionCount:2,actions:[{entryKind:"purchase",partyName:"Gạo Đồng Xanh",amount:600000},{entryKind:"payout",partyName:"Gạo Đồng Xanh",amount:100000}]},"compound"],
 ["Ừm đừng ghi Quán cơm Bình Dân trả tiền, tôi chưa nhận được.",{actionCount:0},"negation"],
 ["Nhắc Tạp hóa Chị Lan thanh toán, à chỉ soạn lời nhắc thôi.",{tool:"draft_reminder",partyName:"Tạp hóa Chị Lan",actionCount:1},"filler"],
 ["Ờ hôm nay ai hẹn trả vậy em?",{tool:"list_due",actionCount:0},"filler"],
 ["À nhập của Nhà phân phối mì Sao Mai bốn trăm bảy mươi lăm nghìn, hẹn mùng năm tháng sau.",{tool:"record_entry",partyName:"Nhà phân phối mì Sao Mai",amount:475000,kind:"purchase",dueDate:"{nextMonth5}"},"date"],
 ["Nhập của Đại lý nước giải khát Thành Công một triệu không trăm linh năm nghìn, hạn thứ hai tuần sau.",{tool:"record_entry",partyName:"Đại lý nước giải khát Thành Công",amount:1005000,kind:"purchase",dueDate:"{nextMonday}"},"date"],
 ["Tiệm bánh Ngọt Ngào mua chịu hai trăm, à không hai trăm mười bảy nghìn, hẹn cuối tuần.",{tool:"record_entry",partyName:"Tiệm bánh Ngọt Ngào",amount:217000,kind:"credit",dueDate:"{weekend}"},"correction_date"],
];
export function historyForVoice(index) {
 const name=index===7?"Tạp hóa Chị Lan":"Quán cơm Bình Dân";
 if ([7,8].includes(index)) return [{role:"user",text:`Tôi muốn xem thông tin khách ${name}.`},{role:"assistant",text:`Đang xem sổ của ${name}.`}];
 if (index===9) return [{role:"user",text:`Ghi ${name} mua chịu 50 nghìn.`},{role:"assistant",text:`Đang đề xuất cho ${name}, chưa xác nhận.`}];
 if (index===19) return [{role:"user",text:"Trong sổ của tôi, cuối tuần nghĩa là Chủ nhật."},{role:"assistant",text:"Đã hiểu cách gọi ngày của tiệm."}];
 return [];
}
