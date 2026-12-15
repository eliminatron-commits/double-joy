import type { overview as de } from '../de/overview';

export const overview: typeof de = {
  countdown: {
    until: { one: 'Còn {n} ngày', other: 'Còn {n} ngày' },
    today: 'Hôm nay!',
    since: { one: '{n} ngày trước', other: '{n} ngày trước' },
  },
  setDate: 'Chọn ngày cưới',
  tasks: {
    open: '{n} chưa xong',
    overdue: '{n} quá hạn',
    none: 'Không có việc nào sắp đến hạn',
  },
  guests: {
    entries: { one: '{n} mục trong danh sách khách', other: '{n} mục trong danh sách khách' },
  },
};
