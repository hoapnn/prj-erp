// Dictionaries of the Documents report and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  docs: {
    nav: { reports: 'Báo cáo' },
    export: { library: 'Danh sách tài liệu' },
    reports: {
      eyebrow: 'Tài liệu', title: 'Báo cáo tài liệu', subtitle: 'Kho tài liệu theo trạng thái và nhóm, tài liệu sắp hết hạn, đề nghị duyệt đang chờ, dung lượng và tài liệu lâu không cập nhật. Chỉ gồm tài liệu bạn được xem.',
      kLive: 'Tài liệu đang dùng', kExpiring: 'Sắp hết hạn', kReviews: 'Đang chờ duyệt', kRate: 'Tỷ lệ được duyệt', kStorage: 'Dung lượng', kStale: 'Lâu chưa cập nhật',
      archivedN: '{n} đã lưu trữ', expiredN: '{n} đã quá hạn', within: 'trong 45 ngày', oldest: 'lâu nhất {n} ngày', decisions: '{a} duyệt, {r} yêu cầu sửa', versionsPer: '{n} phiên bản mỗi tài liệu', staleHint: 'Hơn 180 ngày',
      byStatus: 'Theo trạng thái', byCategory: 'Theo loại tài liệu', byFolder: 'Theo thư mục gốc', byOwner: 'Người sở hữu nhiều nhất',
      expiring: 'Tài liệu sắp hết hạn', expiringHint: 'Hợp đồng, chính sách hết hạn trong 45 ngày tới hoặc đã quá hạn', noExpiring: 'Không có tài liệu nào sắp hết hạn.', expiredBy: 'Quá hạn {n} ngày', inDays: 'Còn {n} ngày', expires: 'Hết hạn', owner: 'Chủ sở hữu', document: 'Tài liệu', number: 'Số',
      waiting: 'Đề nghị duyệt đang chờ', waitingHint: 'Sắp xếp theo thời gian chờ', noWaiting: 'Không có đề nghị nào đang chờ.', waitDays: 'Chờ {n} ngày', requester: 'Người đề nghị',
      storage: 'Dung lượng theo loại', storageHint: 'Cộng mọi phiên bản của tài liệu đang dùng', uploads: 'Phiên bản tải lên theo tháng',
      stale: 'Lâu chưa cập nhật', noStale: 'Mọi tài liệu đều được cập nhật trong 180 ngày qua.', updated: 'Cập nhật', daysAgo: '{n} ngày trước', unshared: '{n} tài liệu chưa chia sẻ cho ai',
      status: 'Trạng thái', category: 'Loại', folder: 'Thư mục', version: 'Phiên bản', size: 'Dung lượng',
    },
  },
};
const en = {
  docs: {
    nav: { reports: 'Reports' },
    export: { library: 'Documents' },
    reports: {
      eyebrow: 'Documents', title: 'Document reports', subtitle: 'The library by status and kind, documents about to expire, reviews waiting, storage and stale documents. Only the documents you may see.',
      kLive: 'Live documents', kExpiring: 'Expiring soon', kReviews: 'Waiting for review', kRate: 'Approval rate', kStorage: 'Storage', kStale: 'Not updated for long',
      archivedN: '{n} archived', expiredN: '{n} already expired', within: 'within 45 days', oldest: 'oldest {n} days', decisions: '{a} approved, {r} sent back', versionsPer: '{n} versions per document', staleHint: 'Over 180 days',
      byStatus: 'By status', byCategory: 'By kind', byFolder: 'By top-level folder', byOwner: 'Top owners',
      expiring: 'Documents about to expire', expiringHint: 'Contracts and policies ending in the next 45 days, or already past', noExpiring: 'Nothing is about to expire.', expiredBy: '{n} days past', inDays: 'In {n} days', expires: 'Expires', owner: 'Owner', document: 'Document', number: 'Number',
      waiting: 'Reviews waiting', waitingHint: 'Longest wait first', noWaiting: 'No review is waiting.', waitDays: 'Waiting {n} days', requester: 'Requested by',
      storage: 'Storage by kind', storageHint: 'Every version of the live documents', uploads: 'Versions uploaded by month',
      stale: 'Not updated for long', noStale: 'Every document was updated in the last 180 days.', updated: 'Updated', daysAgo: '{n} days ago', unshared: '{n} documents are not shared with anyone',
      status: 'Status', category: 'Kind', folder: 'Folder', version: 'Version', size: 'Size',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
