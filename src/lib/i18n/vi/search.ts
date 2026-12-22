import type { search as de } from '../de/search';

export const search: typeof de = {
  title: 'Tìm kiếm',
  placeholder: 'Tìm trong mọi mục',
  hint: 'Tìm theo tên, công việc, ghi chú, số điện thoại, giấy tờ, phong tục và mẫu câu. Không cần gõ dấu.',
  noResults: 'Không tìm thấy “{query}”',
  noResultsHint: 'Chỉ cần gõ một phần của từ, không cần gõ dấu.',
  recent: 'Vừa thay đổi',
  count: { one: '{n} kết quả', other: '{n} kết quả' },
  limited: '{shown} kết quả đầu trong số {total}',
  seats: { one: '{n} chỗ', other: '{n} chỗ' },
  groups: {
    task: 'Công việc',
    guest: 'Khách mời',
    gift: 'Quà mừng',
    vendor: 'Nhà cung cấp',
    offer: 'Báo giá',
    budgetItem: 'Khoản ngân sách',
    event: 'Chương trình và lịch hẹn',
    list: 'Danh sách',
    listItem: 'Mục trong danh sách',
    table: 'Bàn tiệc',
    paper: 'Giấy tờ kết hôn',
    custom: 'Phong tục',
    phrase: 'Mẫu câu',
  },
};
