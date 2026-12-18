import { dict } from '../../ui/dict';
import zh from './zh';

export default dict('logistics', {
  name: ['Logistics', 'Kho & vận tải'],
  'nav.dashboard': ['Overview', 'Tổng quan'], 'nav.stock': ['Stock & lots', 'Tồn kho & lô'], 'nav.picking': ['Picking', 'Lấy hàng'], 'nav.counts': ['Cycle counts', 'Kiểm kê định kỳ'], 'nav.transport': ['Transport', 'Vận tải'],
  'col.number': ['Number', 'Số'], 'col.customer': ['Customer', 'Khách hàng'], 'col.lot': ['Lot', 'Lô'], 'col.bin': ['Bin', 'Vị trí'], 'col.qty': ['Qty', 'SL'], 'col.expiry': ['Expiry', 'Hạn dùng'], 'col.status': ['Status', 'Trạng thái'], 'col.promised': ['Promised', 'Hẹn giao'], 'col.date': ['Date', 'Ngày'],
  'stock.ok': ['Available', 'Dùng được'], 'stock.quarantine': ['Quarantine', 'Cách ly'], 'stock.blocked': ['Blocked', 'Khóa'],
  'sh.planned': ['Planned', 'Chờ xếp xe'], 'sh.loaded': ['Loaded', 'Đã xếp xe'], 'sh.on_route': ['On the road', 'Đang giao'], 'sh.delivered': ['Delivered', 'Đã giao'], 'sh.failed': ['Failed', 'Giao thất bại'],
  'order.open': ['To pick', 'Chờ lấy'], 'order.backorder': ['Backorder', 'Thiếu hàng'], 'order.picked': ['Picked', 'Đã lấy'],
  'trip.planned': ['Planned', 'Đã lập'], 'trip.on_route': ['On the road', 'Đang chạy'], 'trip.done': ['Done', 'Xong'],
  'dash.title': ['Logistics overview', 'Tổng quan kho & vận tải'], 'dash.subtitle': ['Stock value, lots near expiry, backorders, shipments on the road and cycle counts due.', 'Giá trị tồn, lô sắp hết hạn, đơn thiếu hàng, chuyến đang giao và kiểm kê đến hạn.'],
  'dash.value': ['Stock value', 'Giá trị tồn'], 'dash.near': ['Lots expiring (60 d)', 'Lô sắp hết hạn (60 ngày)'], 'dash.back': ['Backorders', 'Đơn thiếu hàng'], 'dash.live': ['Shipments out', 'Đơn đang giao'], 'dash.counts': ['Counts due', 'Cần kiểm kê'],
  'dash.expiring': ['Lots to sell first', 'Lô cần bán trước'], 'dash.road': ['On the road', 'Đang trên đường'], 'dash.none': ['Nothing here.', 'Không có gì.'],
  'stock.title': ['Stock & lots', 'Tồn kho & lô'], 'stock.subtitle': ['By lot and bin, with expiry and quarantine. Click a lot to trace it both ways.', 'Theo lô và vị trí, có hạn dùng và cách ly. Bấm một lô để truy xuất hai chiều.'],
  'stock.receive': ['Receive goods', 'Nhập hàng'], 'stock.suggest': ['Putaway suggestion: bin {bin} ({free} free).', 'Gợi ý cất hàng: vị trí {bin} (còn trống {free}).'], 'stock.binHint': ['Leave empty to use the suggestion', 'Để trống để dùng gợi ý'],
  'trace.title': ['Trace', 'Truy xuất'], 'trace.sum': ['In {i}, out {o}', 'Nhập {i}, xuất {o}'], 'trace.backward': ['Where it came from', 'Nguồn gốc'], 'trace.forward': ['Where it went', 'Đã đi đâu'],
  'pick.title': ['Picking', 'Lấy hàng'], 'pick.subtitle': ['Lots are chosen by earliest expiry (FEFO) or earliest receipt (FIFO). Quarantined and expired lots are skipped.', 'Chọn lô hết hạn sớm nhất (FEFO) hoặc nhập sớm nhất (FIFO). Bỏ qua lô cách ly và quá hạn.'],
  'pick.rule': ['Rule', 'Quy tắc'], 'pick.orders': ['Orders', 'Đơn hàng'], 'pick.wave': ['Wave list', 'Gom đợt'], 'pick.alloc': ['Allocation', 'Phân bổ lô'], 'pick.pick': ['Pick order', 'Lấy hàng'], 'pick.short': ['short {n}', 'thiếu {n}'], 'pick.waveEmpty': ['Tick orders to build one pick list.', 'Chọn đơn để gom một phiếu lấy hàng.'],
  'cnt.title': ['Cycle counts', 'Kiểm kê định kỳ'], 'cnt.subtitle': ['A every 30 days, B 90, C 180. A gap worth more than {limit} waits for a manager.', 'Nhóm A mỗi 30 ngày, B 90, C 180. Chênh lệch trên {limit} cần quản lý duyệt.'],
  'cnt.due': ['Due now', 'Đến hạn kiểm'], 'cnt.history': ['Counts', 'Kết quả kiểm'], 'cnt.none': ['Nothing yet.', 'Chưa có.'], 'cnt.system': ['System', 'Sổ sách'], 'cnt.counted': ['Counted', 'Đếm thực tế'], 'cnt.post': ['Post count', 'Ghi nhận'],
  'cnt.diff': ['Difference', 'Chênh lệch'], 'cnt.value': ['Value', 'Giá trị'], 'cnt.approve': ['Approve', 'Duyệt'], 'cnt.review': ['Waiting for approval', 'Chờ duyệt'], 'cnt.posted': ['Posted', 'Đã ghi'],
  'tms.title': ['Transport', 'Vận tải'], 'tms.subtitle': ['Load planning by weight and volume, stop order from the depot, dispatch and electronic proof of delivery.', 'Xếp xe theo tải trọng và thể tích, thứ tự điểm giao từ kho, xuất bến và xác nhận giao hàng điện tử.'],
  'tms.plan': ['Plan trips', 'Lập chuyến'], 'tms.planned': ['{trips} trip(s) planned, {left} shipment(s) did not fit.', 'Đã lập {trips} chuyến, {left} đơn không xếp vừa.'], 'tms.trips': ['Trips', 'Chuyến xe'], 'tms.noTrips': ['No trip yet.', 'Chưa có chuyến.'],
  'tms.vehicle': ['Vehicle', 'Xe'], 'tms.driver': ['Driver', 'Tài xế'], 'tms.stops': ['Stops', 'Điểm giao'], 'tms.dispatch': ['Dispatch', 'Xuất bến'], 'tms.shipments': ['Shipments', 'Đơn giao'],
  'tms.pod': ['Proof of delivery', 'Xác nhận giao'], 'tms.receiver': ['Received by', 'Người nhận'], 'tms.complete': ['Complete and undamaged', 'Đủ hàng, nguyên vẹn'], 'tms.confirm': ['Confirm delivery', 'Xác nhận đã giao'], 'tms.fail': ['Delivery failed', 'Giao thất bại'],
}, zh);
