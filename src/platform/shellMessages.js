// Dictionaries of the shell error screens: page not found, module switched off, server unreachable.
import { addMessages } from './i18n';

const vi = {
  shell: {
    page: { notfound: 'Không tìm thấy trang' },
    notFound: { title: 'Không tìm thấy trang này', text: 'Địa chỉ {path} không có trang nào. Liên kết có thể đã cũ hoặc gõ sai.', home: 'Về trang chủ', back: 'Quay lại' },
    moduleOff: {
      notLicensedTitle: 'Module chưa nằm trong gói', notLicensedText: '{module} chưa có trong gói của tổ chức. Liên hệ quản trị viên để thêm.',
      disabledTitle: 'Module đang tắt', disabledText: '{module} đang được quản trị viên tắt. Bật lại ở Quản trị → Module khi cần.',
      noRoleTitle: 'Bạn chưa được cấp quyền', noRoleText: 'Bạn chưa có vai trò nào trong {module}. Nhờ quản trị viên cấp quyền.', home: 'Về trang chủ',
    },
  },
  master: { apiDown: { title: 'Không kết nối được máy chủ', text: 'Dữ liệu vẫn an toàn. Kiểm tra mạng rồi thử lại, hoặc báo quản trị nếu lỗi kéo dài.', retry: 'Thử lại' } },
};
const en = {
  shell: {
    page: { notfound: 'Page not found' },
    notFound: { title: 'We can’t find that page', text: 'There is no page at {path}. The link may be old or mistyped.', home: 'Go to Home', back: 'Go back' },
    moduleOff: {
      notLicensedTitle: 'This module is not in your plan', notLicensedText: '{module} is not part of your organization’s plan. Ask an administrator to add it.',
      disabledTitle: 'This module is switched off', disabledText: '{module} was switched off by an administrator. Turn it on again in Admin → Modules when needed.',
      noRoleTitle: 'You have not been given access', noRoleText: 'You have no role in {module} yet. Ask an administrator to grant one.', home: 'Go to Home',
    },
  },
  master: { apiDown: { title: 'Can’t reach the server', text: 'Your data is safe. Check your connection and try again, or tell an administrator if it keeps happening.', retry: 'Try again' } },
};
addMessages({ vi, en });
export default { vi, en };
