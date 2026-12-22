import type { lunar as de } from '../de/lunar';

export const lunar: typeof de = {
  can: {
    giap: 'Giáp',
    at: 'Ất',
    binh: 'Bính',
    dinh: 'Đinh',
    mau: 'Mậu',
    ky: 'Kỷ',
    canh: 'Canh',
    tan: 'Tân',
    nham: 'Nhâm',
    quy: 'Quý',
  },
  chi: {
    rat: 'Tý',
    ox: 'Sửu',
    tiger: 'Dần',
    cat: 'Mão',
    dragon: 'Thìn',
    snake: 'Tỵ',
    horse: 'Ngọ',
    goat: 'Mùi',
    monkey: 'Thân',
    rooster: 'Dậu',
    dog: 'Tuất',
    pig: 'Hợi',
  },
  zodiac: {
    rat: 'Chuột',
    ox: 'Trâu',
    tiger: 'Hổ',
    cat: 'Mèo',
    dragon: 'Rồng',
    snake: 'Rắn',
    horse: 'Ngựa',
    goat: 'Dê',
    monkey: 'Khỉ',
    rooster: 'Gà',
    dog: 'Chó',
    pig: 'Lợn',
  },
  star: {
    thanhLong: 'Thanh Long',
    minhDuong: 'Minh Đường',
    thienHinh: 'Thiên Hình',
    chuTuoc: 'Chu Tước',
    kimQuy: 'Kim Quỹ',
    baoQuang: 'Bảo Quang (Kim Đường)',
    bachHo: 'Bạch Hổ',
    ngocDuong: 'Ngọc Đường',
    thienLao: 'Thiên Lao',
    huyenVu: 'Huyền Vũ',
    tuMenh: 'Tư Mệnh',
    cauTran: 'Câu Trần',
  },
  phase: {
    new: 'Trăng mới',
    waxingCrescent: 'Trăng lưỡi liềm đầu tháng',
    firstQuarter: 'Bán nguyệt đầu tháng',
    waxingGibbous: 'Trăng khuyết đầu tháng',
    full: 'Trăng tròn',
    waningGibbous: 'Trăng khuyết cuối tháng',
    lastQuarter: 'Bán nguyệt cuối tháng',
    waningCrescent: 'Trăng lưỡi liềm cuối tháng',
  },
  format: {
    dayEarly: 'mùng {n}',
    dayMid: 'rằm',
    dayLate: 'ngày {n}',
    month: 'tháng {n}',
    monthLeap: 'tháng {n} nhuận',
    long: '{day} {month} năm {year}',
    short: '{day}/{month} ÂL',
    shortLeap: '{day}/{month} nhuận ÂL',
  },
  rating: {
    good: 'Ngày đẹp',
    mixed: 'Cần cân nhắc',
    avoid: 'Nên tránh',
  },
  ratingHint: {
    good: 'Ngày hoàng đạo, bản thân ngày này không phạm điều kiêng kỵ.',
    mixed: 'Ngày này có một điều kiêng kỵ theo tục lệ.',
    avoid: 'Theo tục lệ, nên chọn ngày khác cho đám cưới.',
  },
  label: {
    rating: 'Cách ứng dụng đánh giá',
    lunarDate: 'Âm lịch',
    star: 'Sao chủ ngày',
    hours: 'Giờ hoàng đạo',
    tamNuong: 'Ngày Tam Nương',
    nguyetKy: 'Ngày Nguyệt Kỵ',
    clash: 'Xung tuổi',
    tet: 'Tết',
    month7: 'Tháng bảy âm lịch',
    kimLau: 'Kim Lâu',
  },
  kimLau: {
    affected:
      'Năm âm lịch {year}, cô dâu {n} tuổi mụ, phạm Kim Lâu. Điều này tính cho cả năm. Nhiều gia đình vẫn xem trọng và có cách hóa giải, hai bạn hãy hỏi cha mẹ.',
    free: 'Không phạm Kim Lâu ({n} tuổi mụ)',
  },
  explain: {
    calendar:
      'Âm lịch Việt Nam bắt đầu mỗi tháng vào ngày trăng mới. Khoảng ba năm lại có một tháng nhuận. Nhiều gia đình vẫn chọn ngày cưới hỏi theo âm lịch.',
    canChi:
      'Năm, tháng và ngày được gọi tên theo vòng 60 cặp, ghép từ mười can và mười hai chi. Ở Việt Nam, chi Mão là con mèo, còn ở Trung Quốc là con thỏ.',
    star:
      'Mười hai vị sao thay nhau cai quản các ngày. Sáu sao được xem là tốt (hoàng đạo), sáu sao được xem là xấu (hắc đạo).',
    hours:
      'Trong một ngày, sáu trên mười hai khung giờ được xem là tốt (giờ hoàng đạo). Nhiều gia đình chọn những giờ này để đón dâu và làm lễ gia tiên.',
    tamNuong:
      'Mùng 3, mùng 7, 13, 18, 22 và 27 âm lịch là ngày Tam Nương, gắn với tích xưa về ba người phụ nữ. Nhiều người kiêng cưới hỏi và khởi sự việc lớn vào những ngày này.',
    nguyetKy:
      'Mùng 5, 14 và 23 âm lịch là ngày Nguyệt Kỵ, các chữ số cộng lại đều bằng năm. Dân gian khuyên tránh đi xa và buôn bán vào những ngày này.',
    clash:
      'Trong mười hai con giáp, mỗi tuổi có một tuổi đối xung, ví dụ Tý và Ngọ. Ngày mang chi đối xung với năm sinh của cô dâu hoặc chú rể gọi là ngày xung tuổi. Tuổi tính theo năm âm lịch, nên người sinh tháng 1 hoặc tháng 2 dương lịch trước Tết thuộc tuổi năm trước.',
    tet: 'Đang dịp Tết, nhiều nơi nghỉ.',
    month7: 'Nhiều nhà kiêng cưới hỏi.',
    kimLau:
      'Kim Lâu xét theo tuổi của cô dâu. Tính tuổi mụ: năm âm lịch cưới trừ năm sinh âm lịch, cộng một. Nếu chia cho 9 dư 1, 3, 6 hoặc 8 thì cả năm đó được xem là không thuận. Điều này không tính vào đánh giá từng ngày.',
    rating:
      'Ngày đẹp: ngày hoàng đạo và không phạm điều kiêng kỵ. Cần cân nhắc: phạm một trong các điều hắc đạo, Tam Nương, Nguyệt Kỵ, dịp Tết (từ 28 tháng Chạp đến mùng 5 tháng Giêng) hoặc tháng bảy âm lịch. Nên tránh: phạm hai điều cùng lúc hoặc xung tuổi một trong hai bạn.',
  },
  tradition:
    'Đây là phong tục, không phải quy định bắt buộc. Mỗi gia đình và mỗi cuốn lịch có cách xem khác nhau. Hai bạn hãy hỏi ý kiến cha mẹ để cùng chọn điều phù hợp.',
};
