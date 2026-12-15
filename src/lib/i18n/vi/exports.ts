import type { exports as de } from '../de/exports';

export const exports: typeof de = {
  preparing: 'Đang chuẩn bị…',
  shareNow: 'Chia sẻ ngay',
  shareFailed: 'Chia sẻ không thành công.',
  download: 'Tải xuống',
  downloaded: 'Đã tải tệp xuống.',
  failed: 'Không tạo được tệp.',
  backup: {
    heading: 'Sao lưu',
    export: 'Xuất bản sao lưu',
    import: 'Khôi phục từ bản sao lưu',
    last: 'Lần sao lưu gần nhất: {date}',
    never: 'Chưa xuất bản sao lưu nào.',
    confirmReplace: 'Dữ liệu hiện tại sẽ được thay bằng bản sao lưu ({count} mục). Tiếp tục?',
    confirmReplacePaired:
      'Dữ liệu hiện tại sẽ được thay bằng bản sao lưu ({count} mục) – sau khi đồng bộ, thiết bị kia cũng thay đổi theo. Tiếp tục?',
    done: 'Đã khôi phục từ bản sao lưu.',
    problems: {
      'not-json': 'Tệp này không phải bản sao lưu của Double Joy.',
      'wrong-format': 'Tệp này không phải bản sao lưu của Double Joy.',
      newer: 'Bản sao lưu thuộc phiên bản mới hơn. Vui lòng cập nhật ứng dụng trước.',
      'invalid-record': 'Bản sao lưu bị hỏng nên chưa được khôi phục.',
    },
  },
};
