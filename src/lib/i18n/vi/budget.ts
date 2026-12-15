import type { budget as de } from '../de/budget';

export const budget: typeof de = {
  emptyTitle: 'Chưa có khoản ngân sách nào',
  emptyText: 'Hãy thêm khoản đầu tiên.',
  addItem: 'Thêm khoản',
  summary: 'Tổng hợp',
  plan: 'Dự kiến',
  actual: 'Thực tế',
  rate: {
    daily: '{rate} · tỷ giá ngày {date}',
    manual: '{rate} · tỷ giá nhập tay',
    stale: '{rate} · tỷ giá cũ hơn, ngày {date}',
    missing: 'Chưa có tỷ giá – hãy nhập trong phần Cài đặt',
  },
  itemSubtitle: 'Thực tế {actual} / dự kiến {plan}',
  item: {
    newTitle: 'Khoản mới',
    editTitle: 'Sửa khoản',
    plan: 'Số tiền dự kiến',
    vendor: 'Nhà cung cấp: {name}',
  },
  payments: 'Các khoản thanh toán',
  noPayments: 'Chưa có khoản thanh toán nào',
  addPayment: 'Thêm thanh toán',
  payment: {
    newTitle: 'Thanh toán mới',
    editTitle: 'Sửa thanh toán',
    kind: 'Loại',
    paidBy: 'Người trả',
    fixedRate: 'Tỷ giá cố định (không bắt buộc)',
    rateHint: 'VND cho 1 EUR, ví dụ 27.000',
    rateInvalid: 'Vui lòng nhập tỷ giá hợp lệ, từ 15.000 đến 60.000',
    paidByLine: 'do {name} trả',
    fixedRateLine: 'Tỷ giá cố định: {rate}',
    subtitle: '{date} · {kind} · {paidBy}',
    subtitleFixed: '{date} · {kind} · {paidBy} · {fixedRate}',
  },
  kind: {
    deposit: 'Đặt cọc',
    rest: 'Phần còn lại',
  },
};
