import type { cards as de } from '../de/cards';

export const cards: typeof de = {
  title: 'Thiệp mời',
  hint: 'Vuốt để xem các mẫu. Mỗi tấm thiệp được tạo ngay trên iPhone và gửi cho khách dưới dạng ảnh.',
  motifs: {
    bay: 'Vịnh Hạ Long',
    lotus: 'Hoa sen',
    drum: 'Trống đồng',
  },
  occasion: {
    label: 'Loại thiệp',
    save: 'Báo ngày cưới',
    invite: 'Thiệp mời',
    thanks: 'Cảm ơn',
  },
  language: {
    label: 'Ngôn ngữ trên thiệp',
    vi: 'Tiếng Việt',
    de: 'Deutsch',
    both: 'Cả hai',
  },
  guest: {
    label: 'Gửi cho',
    everyone: 'Không ghi tên',
    choose: 'Chọn khách',
    change: 'Khách khác',
    search: 'Tìm khách',
    none: 'Không có khách nào phù hợp.',
    company: 'Cách ghi tên',
    companyOptions: {
      alone: 'Chỉ tên',
      companion: 'Và người thương',
      family: 'Cùng gia đình',
    },
    invited: 'đã mời ngày {date}',
    next: 'Khách tiếp theo chưa mời: {name}',
    remaining: { one: 'Còn {n} khách chưa có thiệp', other: 'Còn {n} khách chưa có thiệp' },
    allDone: 'Tất cả khách đều đã có thiệp',
  },
  event: {
    label: 'Mời dự',
    none: 'Không ghi giờ',
    hint: 'Giờ và địa điểm lấy từ chương trình lễ cưới.',
    empty: 'Khi có chương trình lễ cưới, thiệp sẽ ghi thêm giờ và địa điểm.',
    toProgram: 'Mở chương trình',
  },
  replyBy: 'Mong nhận phản hồi trước ngày',
  details: 'Sửa tên, ngày và địa điểm',
  missing: 'Còn thiếu tên hai bạn hoặc ngày cưới. Hãy điền để thiệp đầy đủ.',
  share: 'Gửi thiệp',
  shareFor: 'Gửi thiệp cho {name}',
  marked: 'Đã ghi nhận mời {name}',
  file: 'thiep-moi',
  preview: 'Xem trước thiệp: {text}',
  text: {
    save: {
      intro: 'Xin hãy dành ngày này',
      lead: 'Chúng tôi sắp kết hôn',
      closing: 'Thiệp mời sẽ được gửi sau',
    },
    invite: {
      intro: 'Trân trọng kính mời',
      lead: 'đến dự lễ thành hôn của chúng tôi',
      closing: 'Sự hiện diện của quý khách là niềm vinh hạnh cho gia đình chúng tôi',
    },
    thanks: {
      intro: 'Chân thành cảm ơn',
      lead: 'đã đến chung vui cùng chúng tôi',
    },
    company: {
      alone: '{name}',
      companion: '{name} và người thương',
      family: '{name} cùng gia đình',
    },
    /** Ohne Namen auf der Karte. */
    introAny: 'Trân trọng kính mời quý khách',
    lunar: '(Nhằm {date})',
    when: '{event}, lúc {time}',
    reply: 'Xin vui lòng phản hồi trước {date}',
  },
};
