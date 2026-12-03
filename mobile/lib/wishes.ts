/** Lời chúc buôn bán cho màn hình chào của Trợ lý Modebt AI: mỗi lần mở một câu khác. */
export type DayPart = "sang" | "trua" | "chieu" | "toi";

// Mỗi buổi một bộ riêng: sáng = mở hàng, trưa = giữa ngày, chiều = cao điểm tan tầm, tối = chốt sổ & ngày mai.
const BY_PART: Record<DayPart, string[]> = {
  sang: [
    "Chúc buổi sáng mở hàng thật hên, cả ngày đắt khách.",
    "Chúc quán mình mở hàng may mắn, khách đầu tiên mua to.",
    "Chúc sáng nay hàng về đủ, khách tới sớm, buôn bán suôn sẻ.",
    "Chúc ngày mới mở cửa là có khách, tiền vô từ sáng.",
    "Chúc buổi sáng nhiều năng lượng, buôn bán khởi đầu thuận lợi.",
    "Chúc sáng nay mở cửa là có khách, bán đâu đắt đó.",
    "Chúc một ngày buôn bán mới thuận buồm xuôi gió.",
    "Chúc hôm nay buôn may bán đắt, khách ra vào tấp nập.",
    "Chúc ngày mới làm ăn phát đạt, tiền vô như nước.",
    "Chúc hôm nay khách đông, hàng đi nhanh, sổ sách gọn gàng.",
    "Chúc hôm nay toàn khách sộp, đơn nào cũng chốt nhanh.",
    "Chúc ngày mới khách hẹn trả đều trả đúng hẹn.",
    "Chúc sáng nay đơn đầu tiên suôn sẻ, mở màn một ngày đắt hàng.",
    "Chúc ngày mới vạn sự hanh thông, buôn đâu thắng đó.",
    "Chúc hôm nay ít khoản chưa thu, nhiều khoản đã thu.",
    "Chúc sáng nay ly cà phê thơm, khách quen ghé sớm.",
    "Chúc ngày mới đông khách như hội, hàng đi như gió.",
    "Chúc hôm nay chốt đơn liên tục, không kịp nghỉ tay.",
  ],
  trua: [
    "Chúc buổi trưa vẫn đều khách, nghỉ tay một chút lấy sức nha.",
    "Chúc quán mình trưa nay đông khách, bữa trưa ngon miệng.",
    "Chúc nửa ngày đầu thắng lớn, nửa ngày sau còn đắt hơn.",
    "Chúc trưa nay hàng đi đều, chiều về còn thêm khách mới.",
    "Chúc buổi trưa thong thả, sổ sách đã gọn từ sáng.",
    "Chúc trưa nay khách ghé đều tay, tiền thu đủ khoản.",
    "Chúc bữa trưa ngon, buổi chiều buôn bán còn suôn sẻ hơn.",
    "Chúc giữa ngày vẫn tấp nập, hàng bày ra là hết.",
    "Chúc trưa nay có thêm khách mới, chiều nay thêm khách quen.",
    "Chúc nửa ngày còn lại mua may bán đắt, lời đều tay.",
    "Chúc trưa nay nghỉ ngơi đủ, chiều bán hàng thêm hăng.",
    "Chúc buổi trưa nhẹ nhàng, khoản nào hẹn hôm nay cũng thu được.",
    "Chúc trưa nay đơn nào cũng trọn vẹn, khách nào cũng vui.",
    "Chúc giữa ngày tiền vào rủng rỉnh, chiều còn vào thêm.",
    "Chúc trưa nay mát trời, khách ghé đông, hàng đi nhanh.",
  ],
  chieu: [
    "Chúc buổi chiều đắt hàng, khách tan làm ghé đông.",
    "Chúc chiều nay chốt thêm nhiều đơn, thu thêm nhiều khoản.",
    "Chúc quán mình chiều nay tấp nập, bán đâu hết đó.",
    "Chúc buổi chiều nhẹ nhàng, khách hẹn hôm nay đều trả đủ.",
    "Chúc chiều nay hàng đi nhanh, kịp nhập thêm cho ngày mai.",
    "Chúc giờ tan tầm khách ghé đông, mỏi tay mà vui.",
    "Chúc chiều nay bán hết hàng, về nhà sớm nghỉ ngơi.",
    "Chúc buổi chiều tiền vào đều túi, sổ ghi đều tay.",
    "Chúc chiều nay khách quen quay lại, khách mới ghé thăm.",
    "Chúc cuối ngày buôn bán về đích thật đẹp.",
    "Chúc chiều nay mát mẻ, khách đông, hàng đắt như tôm tươi.",
    "Chúc buổi chiều chốt đơn liên tục, lời thêm đậm.",
    "Chúc chiều nay ai còn nợ nhớ ghé trả, ai mua nhớ ghé mua.",
    "Chúc chặng cuối ngày thuận lợi, đếm tiền mỏi tay.",
    "Chúc buổi chiều suôn sẻ, nhà cung cấp giao hàng đúng hẹn.",
  ],
  toi: [
    "Chúc buổi tối chốt sổ vui vẻ, hôm nay lời đậm.",
    "Chúc quán mình tối nay vẫn có khách, đóng cửa thật vui.",
    "Chúc tối nay sổ sách khớp đều, ngủ ngon chuẩn bị ngày mai đắt hàng.",
    "Chúc một ngày buôn bán khép lại trọn vẹn, mai còn đắt hơn.",
    "Chúc tối nay tổng kết thấy lời, ngày mai mở hàng thêm hên.",
    "Chúc quán mình nghỉ ngơi thật khỏe, mai buôn may bán đắt.",
    "Chúc tối nay đếm tiền vui tay, ngày mai khách còn đông hơn.",
    "Chúc ngày mai mở hàng may mắn, khách đầu tiên mua to.",
    "Chúc tối nay khoản nào cần thu đã ghi đủ, mai thu đều tay.",
    "Chúc buổi tối an yên, mai làm ăn phát đạt.",
    "Chúc ngày mai hàng về đủ, khách tới sớm, tiền vô từ sáng.",
    "Chúc tối nay sổ nhẹ tênh, giấc ngủ thật ngon.",
    "Chúc hôm nay khép sổ có lời, tháng này lời hơn tháng trước.",
    "Chúc tối nay nghỉ tay thong thả, ngày mai vạn sự hanh thông.",
    "Chúc ngày mai khách hẹn trả đều trả đúng hẹn.",
    "Chúc quán mình mai đông khách như hội, hàng đi như gió.",
  ],
};

export function dayPart(now = new Date()): DayPart {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(now),
  );
  return hour < 11 ? "sang" : hour < 14 ? "trua" : hour < 18 ? "chieu" : "toi";
}

export function wishesFor(part: DayPart): string[] {
  return BY_PART[part];
}

const LAST = "modebt-last-wish";
let lastInMemory: string | null = null; // native/không có localStorage
/** Chọn ngẫu nhiên một lời chúc hợp buổi, không lặp lại câu của lần mở trước. */
export function pickWish(now = new Date(), random = Math.random): string {
  const list = wishesFor(dayPart(now));
  let last: string | null = lastInMemory;
  try {
    last = globalThis.localStorage?.getItem(LAST) ?? last;
  } catch {}
  const pool = list.filter((w) => w !== last);
  const wish = pool[Math.floor(random() * pool.length)] ?? list[0];
  lastInMemory = wish;
  try {
    globalThis.localStorage?.setItem(LAST, wish);
  } catch {}
  return wish;
}

/** "Chào buổi tối, Tạp hóa Phú Lộc" — không có tên quán thì chỉ chào theo buổi. */
// Tên mặc định khi chưa đặt tên quán: chào theo buổi thôi.
const DEFAULT_NAMES = new Set(["sổ mới", "tiệm của tôi", "cửa hàng của tôi"]);
export function greetShop(greeting: string, shopName?: string | null) {
  const name = shopName?.trim();
  return name && !DEFAULT_NAMES.has(name.toLowerCase()) ? `${greeting}, ${name}` : greeting;
}
