import type { settings as de } from '../de/settings';

export const settings: typeof de = {
  title: 'Cài đặt',
  open: 'Mở cài đặt',
  language: 'Ngôn ngữ',
  languageNames: {
    de: 'Deutsch',
    vi: 'Tiếng Việt',
  },
  app: 'Ứng dụng',
  storage: {
    persistent: 'Bộ nhớ: được giữ lâu dài',
    bestEffort: 'Bộ nhớ: chưa được bảo đảm giữ lâu dài – hãy sao lưu thường xuyên',
  },
  profiles: {
    heading: 'Hồ sơ',
    nameA: 'Tên hồ sơ A',
    nameB: 'Tên hồ sơ B',
    thisDevice: 'Máy này là',
    hint: 'Các tên này hiện ở mục “Người phụ trách” và “Người trả”.',
  },
  wedding: {
    heading: 'Đám cưới',
    date: 'Ngày cưới',
    hint: 'Hạn chót của các công việc trong bản mẫu được tính theo ngày này.',
  },
  rate: {
    heading: 'Tỷ giá',
    missing: 'Chưa có tỷ giá – hãy nhập bên dưới hoặc tải tỷ giá',
    manual: 'Tỷ giá nhập tay (VND cho 1 EUR)',
    manualHint: 'Dùng khi không có tỷ giá ngày nào trong 7 ngày qua, ví dụ 27.000.',
    invalid: 'Vui lòng nhập tỷ giá hợp lệ từ {min} đến {max}',
    fetch: 'Lấy tỷ giá ngay',
    fetched: 'Đã cập nhật tỷ giá',
    failed: 'Không lấy được tỷ giá',
  },
  template: {
    heading: 'Bản mẫu',
    load: 'Dùng bản mẫu',
    hint: 'Tạo các công việc và danh mục ngân sách của mẫu. Những gì đã có được giữ nguyên, những gì đã xóa sẽ không quay lại.',
    created: { one: 'Đã tạo {n} mục.', other: 'Đã tạo {n} mục.' },
    nothing: 'Không có mục mới: các mục đã có hoặc đã xóa của bản mẫu được giữ nguyên.',
  },
  categories: {
    heading: 'Danh mục',
    manage: 'Chỉnh sửa danh mục',
    add: 'Thêm danh mục',
    newTitle: 'Danh mục mới',
    editTitle: 'Sửa danh mục',
    empty: 'Chưa có danh mục nào.',
    deleteHint: 'Các mục thuộc danh mục đã xóa sẽ hiện trong “Chưa phân loại”.',
  },
};
