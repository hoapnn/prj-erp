/* User guide, modules part 1: CRM, Sales, Marketing, Service, Finance, Controlling, Assets, Inventory, Procurement. */
(function () {
  var P = function (path, nvi, nen, dvi, den, srv) { return { path: path, n: { vi: nvi, en: nen }, d: { vi: dvi, en: den }, srv: !!srv }; };
  var M = window.GUIDE.modules;

  M.push({
    id: 'crm', color: '#4c6ef5', shot: 'crm',
    name: { vi: 'CRM', en: 'CRM' }, tag: { vi: 'Khách hàng tiềm năng, deal, báo giá, hộp thư hợp nhất', en: 'Leads, deals, quotes, unified inbox' },
    about: {
      vi: 'CRM quản lý toàn bộ quan hệ khách hàng: liên hệ, công ty, deal theo bảng kanban 5 cột, báo giá có VAT và đa tiền tệ (có thể in), công việc, lịch dùng chung, hộp thư hợp nhất (Zalo OA, SMS, Messenger, WhatsApp, Telegram) và hoa hồng theo tiền thực thu. Giao diện CRM là chuẩn chung cho các phân hệ khác.',
      en: 'CRM runs your customer relationships: contacts, companies, a five-column kanban of deals, quotes with VAT and multi-currency (printable), tasks, a shared calendar, a unified inbox (Zalo OA, SMS, Messenger, WhatsApp, Telegram) and commission on cash actually received. Its look is the standard for the other modules.'
    },
    who: { vi: 'Nhân viên kinh doanh, trưởng nhóm bán hàng, chăm sóc khách hàng, quản lý bán hàng.', en: 'Sales reps, sales team leads, customer success, sales managers.' },
    pages: [
      P('', 'Trang chủ', 'Home', 'Lời chào, doanh thu, số deal, công việc hôm nay và việc cần xử lý. Nút <b>Customize</b> cho chọn các thẻ hiển thị; <b>Review</b> và <b>Forecast</b> mở nhanh báo cáo.', 'Greeting, revenue, deals, today\'s tasks and what needs action. <b>Customize</b> picks the cards you see; <b>Review</b> and <b>Forecast</b> open reports quickly.'),
      P('inbox', 'Hộp thư', 'Inbox', 'Tin nhắn từ mọi kênh trong một danh sách; lọc theo kênh (Zalo, SMS, Messenger, WhatsApp), xem chưa đọc, trả lời ngay tại chỗ.', 'Messages from every channel in one list; filter by channel (Zalo, SMS, Messenger, WhatsApp), see unread, reply in place.'),
      P('quarter', 'Quý này', 'This quarter', 'Toàn cảnh quý hiện tại: deal đã thắng, lead mới, deal dự kiến chốt, báo giá đã gửi và được chấp nhận.', 'The current quarter at a glance: won deals, new leads, deals expected to close, quotes sent and accepted.'),
      P('leads', 'Lead', 'Leads', 'Danh sách người quan tâm chưa thành khách: đang mở, đã chuyển đổi, loại bỏ. Mở một lead để xem chi tiết và chuyển thành liên hệ/deal.', 'People interested but not yet customers: open, converted, discarded. Open a lead for details and to convert it into a contact/deal.'),
      P('contacts', 'Liên hệ', 'Contacts', 'Danh bạ người. Lọc Tất cả / Lead / Prospect / Khách hàng; mở một người để xem lịch sử trao đổi, deal và công việc liên quan.', 'The people directory. Filter All / Leads / Prospects / Customers; open a person to see their history, deals and tasks.'),
      P('companies', 'Công ty', 'Companies', 'Danh sách công ty: khách hàng, nhà cung cấp hoặc chỉ là lead. Một công ty gom các liên hệ và deal của nó.', 'Companies: customers, suppliers or leads only. A company groups its contacts and deals.'),
      P('deals', 'Deal', 'Deals', 'Bảng kanban 5 cột theo giai đoạn; kéo thả thẻ để chuyển giai đoạn. Lọc theo người bán (Mọi người, Ava, Marcus…).', 'A five-column kanban by stage; drag cards to move them. Filter by owner (Everyone, Ava, Marcus…).'),
      P('tasks', 'Công việc', 'Tasks', 'Cuộc gọi, email, cuộc họp và việc cần làm; lọc Quá hạn, Hôm nay. Công việc dùng chung với lịch.', 'Calls, emails, meetings and to-dos; filter Overdue, Today. Tasks share data with the calendar.'),
      P('calendar', 'Lịch', 'Calendar', 'Lịch tuần của bạn và đội: cuộc họp và công việc có hạn.', 'Your and your team\'s week: meetings and tasks with due dates.'),
      P('reports', 'Báo cáo', 'Reports', 'Báo cáo bán hàng theo 6 hoặc 12 tháng; có <b>Export</b>.', 'Sales reports over 6 or 12 months; with <b>Export</b>.'),
      P('commission', 'Hoa hồng', 'Commission', 'Hoa hồng theo tháng, quý, năm. Tính trên <b>tiền thực thu</b> (phần chưa VAT), lấy từ phiếu thu của Tài chính.', 'Commission by month, quarter, year. Computed on <b>cash received</b> (excluding VAT), taken from Finance receipts.'),
      P('channels', 'Kênh nhắn tin', 'Messaging channels', 'Cấu hình kết nối Zalo OA, SMS, Messenger, WhatsApp, Telegram. Chỉ quản trị viên CRM vào được.', 'Configure Zalo OA, SMS, Messenger, WhatsApp and Telegram connections. CRM admins only.')
    ],
    tasks: [
      { t: { vi: 'Tạo deal và gửi báo giá', en: 'Create a deal and send a quote' }, s: { vi: ['Vào <b>Deal</b>, bấm nút tạo ở đầu trang và chọn công ty, liên hệ, giá trị dự kiến, ngày chốt.', 'Mở thẻ deal, thêm <b>báo giá</b>: chọn sản phẩm, số lượng, thuế VAT, tiền tệ.', 'Nếu chiết khấu vượt ngưỡng của tổ chức, báo giá cần người có quyền duyệt (xem hộp phê duyệt).', 'In hoặc gửi báo giá cho khách. Khi khách chấp nhận, đánh dấu <b>được chấp nhận</b>; kéo deal sang cột thắng.'], en: ['Go to <b>Deals</b>, press the create button at the top and pick company, contact, expected value and close date.', 'Open the deal card and add a <b>quote</b>: products, quantities, VAT, currency.', 'If the discount exceeds the organization limit, the quote needs an approver (see the approvals inbox).', 'Print or send the quote. When the customer agrees, mark it <b>accepted</b> and drag the deal to the won column.'] }, note: { vi: 'Deal thắng và báo giá được chấp nhận sẽ hiện ở Bán hàng để lập đơn.', en: 'A won deal and an accepted quote show up in Sales so you can create the order.' } },
      { t: { vi: 'Xử lý tin nhắn khách trong Hộp thư', en: 'Handle customer messages in the Inbox' }, s: { vi: ['Mở <b>Hộp thư</b>; chip “Tất cả/Zalo/SMS…” lọc theo kênh.', 'Bấm một cuộc trò chuyện để xem lịch sử và trả lời.', 'Gắn cuộc trò chuyện với liên hệ hoặc deal để lịch sử nằm cùng một chỗ.'], en: ['Open the <b>Inbox</b>; the All/Zalo/SMS chips filter by channel.', 'Press a conversation to read the history and reply.', 'Link the conversation to a contact or deal so the history sits in one place.'] } },
      { t: { vi: 'Chuyển lead thành khách hàng', en: 'Convert a lead into a customer' }, s: { vi: ['Vào <b>Lead</b>, mở lead đang ở trạng thái “Đang mở”.', 'Chọn chuyển đổi để tạo liên hệ (và deal nếu cần). Lead chuyển sang “Đã chuyển đổi”.', 'Lead không phù hợp thì chọn <b>Loại bỏ</b> kèm lý do.'], en: ['Go to <b>Leads</b> and open a lead that is “Open”.', 'Choose convert to create a contact (and a deal if needed). The lead becomes “Converted”.', 'If it is not a fit, choose <b>Discard</b> with a reason.'] } }
    ],
    tips: { vi: ['Một số nhãn CRM vẫn hiện tiếng Anh khi bạn chọn tiếng Việt (bản dịch CRM đang được hoàn thiện).', 'Hoa hồng chỉ xuất hiện sau khi Tài chính ghi phiếu thu; chưa thu tiền thì chưa có hoa hồng.'], en: ['Some CRM labels still show English when Vietnamese is selected (the CRM translation is being completed).', 'Commission only appears after Finance records a receipt; no cash received means no commission.'] },
    extra: [{ f: 'crm-deals', c: { vi: 'Bảng deal kanban', en: 'Deals kanban board' } }]
  });

  M.push({
    id: 'sales', color: '#2c5a8f', shot: 'sales',
    name: { vi: 'Bán hàng', en: 'Sales' }, tag: { vi: 'Đơn bán, giao hàng, bảng giá, khách hàng', en: 'Orders, deliveries, price list, customers' },
    about: {
      vi: 'Bán hàng biến deal thắng hoặc báo giá được chấp nhận thành <b>đơn bán</b>, theo dõi <b>giao hàng</b> từng lần, quản lý <b>bảng giá</b> và khách hàng. Trạng thái đơn: nháp → đã xác nhận → đang giao → đã giao.',
      en: 'Sales turns a won deal or an accepted quote into a <b>sales order</b>, tracks each <b>delivery</b>, and manages the <b>price list</b> and customers. Order status: draft → confirmed → delivering → delivered.'
    },
    who: { vi: 'Nhân viên bán hàng, điều phối giao hàng, quản lý bán hàng.', en: 'Sales staff, delivery coordinators, sales managers.' },
    pages: [
      P('', 'Tổng quan bán hàng', 'Sales overview', 'Những việc cần làm ngay: đơn cần xác nhận, đơn cần giao kèm hạn giao và giá trị; số liệu doanh số.', 'What needs doing now: orders to confirm, orders to ship with due date and value; sales figures.'),
      P('orders', 'Đơn bán', 'Orders', 'Mọi đơn (DH-năm-số) lọc theo Nháp / Đã xác nhận / Đã giao và theo người bán. Mở đơn để sửa dòng hàng, xác nhận, tạo phiếu giao.', 'Every order (DH-year-no.) filtered by Draft / Confirmed / Delivered and by seller. Open an order to edit lines, confirm, create deliveries.'),
      P('deliveries', 'Giao hàng', 'Deliveries', 'Các phiếu giao (GH-): Đã xuất, Đã giao. Giao đủ số lượng thì đơn mới được coi là đã giao và Kho xuất hàng.', 'Delivery notes (GH-): Shipped, Delivered. Only a full delivery marks the order delivered and makes Inventory issue stock.'),
      P('price-list', 'Bảng giá', 'Price list', 'Sản phẩm, đơn giá và thuế VAT dùng khi lập báo giá và đơn. Có <b>Xuất CSV</b>.', 'Products, unit prices and VAT used in quotes and orders. With <b>Export CSV</b>.'),
      P('customers', 'Khách hàng', 'Customers', 'Khách hàng có đơn hay chưa, tổng giá trị đặt và đơn gần nhất.', 'Customers with or without orders, total ordered value and latest order.'),
      P('reports', 'Báo cáo bán hàng', 'Sales reports', 'Doanh số theo tháng, quý, năm, 12 tháng hoặc tất cả; theo người bán và sản phẩm.', 'Sales by month, quarter, year, 12 months or all time; by seller and product.'),
      P('partners', 'Hồ sơ đối tác', 'Partners', 'Danh bạ khách hàng và nhà cung cấp dùng chung (mã, mã số thuế, ngân hàng, địa chỉ). Dùng lại ở mọi phân hệ.', 'The shared directory of customers and suppliers (code, tax ID, bank, address), reused by every module.', true),
      P('catalog', 'Hàng hoá và giá', 'Products & prices', 'Danh mục hàng, nhóm hàng, quy đổi đơn vị và bảng giá theo bậc số lượng.', 'Product catalog, groups, unit conversions and quantity-tier price lists.', true),
      P('returns', 'Trả hàng', 'Returns', 'Ghi nhận hàng khách trả lại và xử lý đi kèm.', 'Record goods returned by customers and the follow-up.', true),
      P('contracts', 'Hợp đồng', 'Contracts', 'Hợp đồng với khách hàng và hạn hiệu lực.', 'Customer contracts and their validity.', true),
      P('tickets', 'Phiếu hỗ trợ', 'Support tickets', 'Yêu cầu hỗ trợ của khách gắn với đơn hoặc hợp đồng.', 'Customer support requests tied to an order or contract.', true)
    ],
    tasks: [
      { t: { vi: 'Lập đơn bán và giao hàng', en: 'Create an order and deliver it' }, s: { vi: ['Mở <b>Đơn bán</b>, tạo đơn từ deal thắng/báo giá được chấp nhận (hoặc tạo mới).', 'Kiểm tra dòng hàng, giá, VAT rồi <b>xác nhận</b> đơn.', 'Vào <b>Giao hàng</b>, tạo phiếu giao cho số lượng thực tế xuất. Có thể giao nhiều lần.', 'Khi tổng số giao bằng số đặt, đơn chuyển “Đã giao” và Kho tự xuất hàng đúng một lần.'], en: ['Open <b>Orders</b> and create one from a won deal/accepted quote (or from scratch).', 'Check lines, prices and VAT, then <b>confirm</b> the order.', 'In <b>Deliveries</b> create a delivery note for the quantity actually shipped. You may deliver in several shipments.', 'When delivered equals ordered, the order becomes “Delivered” and Inventory issues the stock exactly once.'] } },
      { t: { vi: 'Phát hành hoá đơn từ đơn đã giao', en: 'Invoice a delivered order' }, s: { vi: ['Sang phân hệ <b>Tài chính → Hoá đơn</b>.', 'Chọn đơn đã giao để tạo hoá đơn nháp, kiểm tra rồi phát hành (lúc này mới có số HD-).'], en: ['Switch to <b>Finance → Invoices</b>.', 'Pick the delivered order to create a draft invoice, review it, then issue it (only now it gets an HD- number).'] } }
    ],
    tips: { vi: ['Không giao vượt số lượng đặt; không xuất vượt tồn kho.'], en: ['You cannot deliver more than ordered, nor issue more than the stock on hand.'] },
    extra: [{ f: 'sales-orders', c: { vi: 'Danh sách đơn bán', en: 'Sales order list' } }]
  });

  M.push({
    id: 'marketing', color: '#d6336c', shot: 'marketing',
    name: { vi: 'Marketing', en: 'Marketing' }, tag: { vi: 'Lead và chấm điểm, phân khúc, chiến dịch, ROI', en: 'Leads and scoring, segments, campaigns, ROI' },
    about: {
      vi: 'Marketing thu lead, chấm điểm, chia phân khúc, chạy chiến dịch và đo ROI theo kênh. Lead đạt từ 60 điểm thành MQL và được báo sang CRM. Người chưa đồng ý nhận tin thì không bao giờ bị gửi.',
      en: 'Marketing captures leads, scores them, builds segments, runs campaigns and measures ROI by channel. A lead scoring 60 or more becomes an MQL and is handed to CRM. People who have not consented are never contacted.'
    },
    who: { vi: 'Nhân viên marketing, trưởng nhóm marketing.', en: 'Marketers and marketing leads.' },
    pages: [
      P('', 'Tổng quan marketing', 'Overview', 'Chiến dịch theo kênh: trạng thái, số lead, giá mỗi lead, ROI.', 'Campaigns by channel: status, leads, cost per lead, ROI.'),
      P('leads', 'Lead & chấm điểm', 'Leads & scoring', 'Danh sách lead kèm điểm, trạng thái, nguồn, chức vụ và <b>đồng ý nhận tin</b>. Thêm lead, <b>Chấm lại</b> khi đổi quy tắc, mở tab <b>Quy tắc chấm điểm</b> để chỉnh.', 'Leads with score, status, source, title and <b>consent</b>. Add leads, <b>Rescore</b> after changing rules, open the <b>Scoring rules</b> tab to edit them.'),
      P('segments', 'Phân khúc', 'Segments', 'Tập khách theo quy tắc (ví dụ chức vụ, quy mô, nguồn). Cột “Tiếp cận được” chỉ đếm người đã đồng ý và chưa hủy nhận.', 'Audiences defined by rules (role, size, source…). “Reachable” only counts people who consented and did not unsubscribe.'),
      P('campaigns', 'Chiến dịch', 'Campaigns', 'Kênh, trạng thái, số đã gửi, lượt mở, lượt nhấp. Có <b>Xuất CSV</b>.', 'Channel, status, sent, opens, clicks. With <b>Export CSV</b>.'),
      P('reports', 'ROI & ghi nhận doanh thu', 'ROI & attribution', 'Chi phí, lead và doanh thu ghi nhận cho từng kênh và chiến dịch, từ đó tính ROI.', 'Cost, leads and attributed revenue per channel and campaign, giving ROI.')
    ],
    tasks: [
      { t: { vi: 'Chạy một chiến dịch đúng quy định', en: 'Run a compliant campaign' }, s: { vi: ['Tạo <b>phân khúc</b> bằng quy tắc (ví dụ chức vụ là giám đốc/quản lý).', 'Tạo <b>chiến dịch</b>, chọn kênh và phân khúc. Chỉ người đã đồng ý nhận tin được gửi.', 'Theo dõi lượt mở, nhấp và số lead mới ở Tổng quan.', 'Xem <b>ROI</b> ở báo cáo để quyết định tiếp tục hay dừng.'], en: ['Create a <b>segment</b> with rules (for example title is director/manager).', 'Create a <b>campaign</b>, choose channel and segment. Only people who consented are sent to.', 'Watch opens, clicks and new leads on the Overview.', 'Check <b>ROI</b> in the report to decide whether to continue or stop.'] } }
    ],
    tips: { vi: ['Người bấm “Hủy nhận tin” không còn được tính là “tiếp cận được” trong mọi phân khúc.'], en: ['Anyone who unsubscribes no longer counts as “reachable” in any segment.'] }
  });

  M.push({
    id: 'service', color: '#e8590c', shot: 'service',
    name: { vi: 'Dịch vụ hiện trường', en: 'Field Service' }, tag: { vi: 'Phiếu dịch vụ, thiết bị đã bán, kỹ thuật viên', en: 'Tickets, installed base, technicians' },
    about: {
      vi: 'Dịch vụ hiện trường theo dõi sự cố của khách từ lúc báo đến lúc khách ký xác nhận. Diện bảo hành và hạn SLA lấy từ <b>số serial</b> của thiết bị đã bán; điều xe theo kỹ năng và khoảng cách.',
      en: 'Field Service follows a customer\'s issue from the report to the customer\'s signature. Warranty cover and the SLA deadline come from the <b>serial number</b> of the installed device; dispatch is by skill and distance.'
    },
    who: { vi: 'Điều phối dịch vụ, kỹ thuật viên, quản lý dịch vụ.', en: 'Service dispatchers, technicians, service managers.' },
    pages: [
      P('', 'Tổng quan dịch vụ', 'Overview', 'Phiếu đang mở theo ưu tiên và hạn SLA; phiếu sắp trễ hạn nổi lên đầu.', 'Open tickets by priority and SLA deadline; tickets about to breach rise to the top.'),
      P('tickets', 'Phiếu dịch vụ', 'Tickets', 'Số phiếu (FS-), serial, sự cố, ưu tiên (khẩn…), diện bảo hành (bảo hành / hợp đồng bảo trì / tính phí), hạn SLA, trạng thái.', 'Ticket no. (FS-), serial, issue, priority (urgent…), cover (warranty / maintenance contract / billable), SLA deadline, status.'),
      P('base', 'Thiết bị đã bán', 'Installed base', 'Mỗi số serial: model, khách, địa điểm, ngày bán, hết bảo hành, diện bảo hành. Có tab <b>Hợp đồng bảo trì</b>.', 'Each serial: model, customer, site, sale date, warranty end, cover. Has a <b>Maintenance contracts</b> tab.'),
      P('field', 'Kỹ thuật viên & xe', 'Technicians & vans', 'Kỹ năng, trạng thái và việc đang mở của từng kỹ thuật viên; tồn phụ tùng trên xe (ví dụ PSU-12V, ANT-LTE).', 'Each technician\'s skills, status and open jobs; spare parts stock on the van (for example PSU-12V, ANT-LTE).'),
      P('reports', 'Báo cáo dịch vụ', 'Reports', 'Sửa xong lần đầu, đạt SLA, giờ công, diện bảo hành, số lượt theo kỹ thuật viên.', 'First-time fix, SLA met, labour hours, cover and visits per technician.')
    ],
    tasks: [
      { t: { vi: 'Mở và xử lý một phiếu dịch vụ', en: 'Open and resolve a service ticket' }, s: { vi: ['Vào <b>Phiếu dịch vụ</b>, tạo phiếu và nhập <b>số serial</b>; hệ thống điền diện bảo hành và hạn SLA.', 'Điều kỹ thuật viên phù hợp (theo kỹ năng, khoảng cách) và xe có phụ tùng.', 'Kỹ thuật viên xử lý, ghi giờ công và phụ tùng đã dùng.', 'Khách ký xác nhận rồi đóng phiếu.'], en: ['In <b>Tickets</b> create a ticket and enter the <b>serial number</b>; the system fills the cover and SLA deadline.', 'Assign a suitable technician (by skill and distance) and a van with the parts.', 'The technician works the job and records hours and parts used.', 'The customer signs and the ticket is closed.'] } }
    ]
  });

  M.push({
    id: 'finance', color: '#0b7285', shot: 'finance',
    name: { vi: 'Tài chính', en: 'Finance' }, tag: { vi: 'Hoá đơn, thu chi, công nợ, sổ cái, thuế', en: 'Invoices, payments, receivables/payables, ledger, tax' },
    about: {
      vi: 'Tài chính gồm hai lớp. <b>Lớp vận hành</b> (mọi tổ chức): hoá đơn, thu tiền, công nợ phải thu/phải trả, báo cáo quản trị. <b>Lớp kế toán</b> (tổ chức kết nối máy chủ): sổ cái kép theo Thông tư 99/200/133, bút toán, cân đối phát sinh, báo cáo tài chính, kỳ kế toán, đối chiếu ngân hàng, tỷ giá, hoá đơn điện tử, thuế suất và dữ liệu tờ khai VAT.',
      en: 'Finance has two layers. The <b>operating layer</b> (every organization): invoices, receipts, receivables/payables, management reports. The <b>accounting layer</b> (organizations connected to the server): a double-entry ledger under Circulars 99/200/133, journal, trial balance, financial statements, periods, bank reconciliation, exchange rates, e-invoices, tax rates and VAT filing data.'
    },
    who: { vi: 'Kế toán, kế toán trưởng, thủ quỹ, giám đốc tài chính. Ghi sổ và đảo bút toán cần quyền quản lý Tài chính.', en: 'Accountants, chief accountant, cashier, finance director. Posting and reversing need the Finance manager right.' },
    pages: [
      P('', 'Tổng quan tài chính', 'Finance overview', 'Hoá đơn trễ hạn, phải thu, thu tiền gần đây và số liệu chính.', 'Overdue invoices, receivables, recent receipts and key figures.'),
      P('invoices', 'Hoá đơn', 'Invoices', 'Hoá đơn bán (HD-): Tất cả / Thu một phần / Quá hạn / Đã thu. Hoá đơn nháp chưa có số; có chức năng huỷ hoá đơn.', 'Sales invoices (HD-): All / Part paid / Overdue / Paid. Drafts have no number; invoices can be cancelled.'),
      P('payments', 'Thu tiền', 'Payments', 'Phiếu thu (PT-): ngày, khách, hoá đơn, hình thức, số tiền, người ghi.', 'Receipts (PT-): date, customer, invoice, method, amount, recorded by.'),
      P('receivables', 'Công nợ phải thu', 'Receivables', 'Công nợ theo khách và theo tuổi nợ; điều khoản thanh toán.', 'Receivables by customer and by age; payment terms.'),
      P('payables', 'Công nợ phải trả', 'Payables', 'Hoá đơn mua từ Mua hàng: Cần trả / Quá hạn / Đã trả. Chi tiền bằng phiếu chi (PC-), trả một phần hoặc toàn bộ.', 'Vendor bills from Procurement: To pay / Overdue / Paid. Pay with payment vouchers (PC-), partly or fully.'),
      P('reports', 'Báo cáo tài chính quản trị', 'Management finance report', 'Doanh thu, thu tiền, công nợ theo tháng, quý, năm, 12 tháng.', 'Revenue, collections and receivables by month, quarter, year, 12 months.'),
      P('accounts', 'Hệ thống tài khoản', 'Chart of accounts', 'Tài khoản không xoá, chỉ ngừng dùng; tài khoản đã có phát sinh không đổi số hiệu. Có bảng tài khoản mặc định khi tự hạch toán.', 'Accounts are never deleted, only retired; an account with activity keeps its number. Includes the default accounts for automatic posting.', true),
      P('journal', 'Bút toán', 'Journal', 'Bút toán đã ghi sổ không sửa, không xoá: sai thì lập bút toán đảo. Bút toán nháp sửa được đến khi ghi sổ.', 'Posted entries cannot be edited or deleted: reverse to correct. Drafts can be edited until posted.', true),
      P('ledger', 'Sổ cái', 'Ledger', 'Chọn tài khoản (gồm tài khoản con) và khoảng ngày; mở bút toán để xem chứng từ gốc.', 'Pick an account (with sub-accounts) and a date range; open an entry to see its source.', true),
      P('trial-balance', 'Cân đối phát sinh', 'Trial balance', 'Số dư đầu, phát sinh và số dư cuối của từng tài khoản trong kỳ, theo cấp 1 đến chi tiết.', 'Opening, movement and closing balance of each account in the period, from level 1 to detail.', true),
      P('statements', 'Báo cáo tài chính', 'Financial statements', 'Cân đối kế toán, Kết quả kinh doanh, Lưu chuyển tiền tệ, lập từ sổ cái theo mẫu rút gọn của Thông tư 99. Soát lại trước khi nộp.', 'Balance sheet, income statement, cash flow, built from the ledger in the short form of Circular 99. Review before filing.', true),
      P('periods', 'Kỳ kế toán', 'Periods', 'Năm tài chính và kỳ; khoá kỳ theo thứ tự. Chứng từ trong kỳ đã khoá không phát hành, huỷ hay ghi sổ được. Mở lại cần lý do và ghi nhật ký.', 'Fiscal years and periods; close in order. Documents dated in a closed period cannot be issued, cancelled or posted. Reopening needs a reason and is logged.', true),
      P('approvals', 'Phê duyệt', 'Approvals', 'Chứng từ chạm quy tắc duyệt chờ ở đây; đúng người duyệt đúng bước mới quyết định được, người gửi không tự duyệt.', 'Documents that hit an approval rule wait here; only the right approver at the right step can decide, never the sender.', true),
      P('bank', 'Đối chiếu ngân hàng', 'Bank reconciliation', 'Nhập sao kê CSV, ghép từng dòng tiền với phiếu thu hoặc hoá đơn; gỡ đối soát bằng dòng đảo.', 'Import a CSV statement and match each line to a receipt or invoice; undo a match with a reversing line.', true),
      P('fx-rates', 'Tỷ giá', 'Exchange rates', 'Tỷ giá ngân hàng lấy tự động mỗi ngày; kế toán trưởng nhập tay khi cần (có lý do, không sửa dòng cũ). Cùng ngày, tỷ giá nhập tay thắng.', 'Bank rates load daily; the chief accountant may enter one by hand (with a reason, old rows are not edited). On the same day a manual rate wins.', true),
      P('organization', 'Pháp nhân và chi nhánh', 'Entities and branches', 'Mỗi chứng từ thuộc một pháp nhân và (nếu có) một chi nhánh. Chi nhánh phụ thuộc có mã số thuế dạng MST pháp nhân-NNN.', 'Each document belongs to one legal entity and (if any) a branch. A dependent branch has a tax ID like entity-tax-ID-NNN.', true),
      P('einvoice', 'Hoá đơn điện tử', 'E-invoices', 'Mọi lần gửi hoá đơn tới cơ quan thuế qua nhà cung cấp. Lỗi gửi không mất hoá đơn: thử lại tạo lần gửi mới. Hoá đơn đã cấp mã không sửa: lập hoá đơn thay thế hoặc điều chỉnh.', 'Every submission of an invoice to the tax authority through a provider. A failed send never loses the invoice: retrying creates a new submission. An invoice with a code is not edited: issue a replacement or adjustment.', true),
      P('tax-rates', 'Thuế suất', 'Tax rates', 'Thuế suất có hiệu lực theo ngày. Không sửa tỷ lệ: đóng hiệu lực rồi thêm dòng mới.', 'Tax rates valid by date. Never edit a rate: close it and add a new row.', true),
      P('vat-data', 'Dữ liệu kê khai VAT', 'VAT declaration data', 'Hoá đơn bán ra và mua vào của tháng để nhập vào phần mềm kê khai thuế. Đây là dữ liệu CSV, không phải tờ khai XML gửi cơ quan thuế.', 'The month\'s sales and purchase invoices, ready to key into the tax software. This is CSV data, not the XML return sent to the tax authority.', true),
      P('imports', 'Trung tâm nhập liệu', 'Import Center', 'Nhập đối tác, hàng hoá và số dư đầu kỳ từ CSV: kiểm tra trước, chạy thử rồi mới ghi. Nhập lại cùng dữ liệu không tạo trùng.', 'Import partners, products and opening balances from CSV: validate first, dry-run, then commit. Re-importing the same data creates no duplicates.', true)
    ],
    tasks: [
      { t: { vi: 'Phát hành hoá đơn và ghi nhận thu tiền', en: 'Issue an invoice and record payment' }, s: { vi: ['Vào <b>Hoá đơn</b>, tạo hoá đơn từ đơn bán đã giao (nháp).', 'Kiểm tra dòng hàng, VAT, điều khoản thanh toán rồi <b>phát hành</b>; hoá đơn nhận số HD-.', 'Khi khách trả, vào <b>Thu tiền</b> ghi phiếu thu cho hoá đơn đó (trả một phần cũng được).', 'Hoá đơn tự chuyển “Thu một phần” hoặc “Đã thu”; CRM tính hoa hồng từ khoản này.'], en: ['In <b>Invoices</b> create a draft from a delivered sales order.', 'Check lines, VAT and payment terms, then <b>issue</b>; the invoice gets an HD- number.', 'When the customer pays, go to <b>Payments</b> and record a receipt for it (a partial payment is fine).', 'The invoice moves to “Part paid” or “Paid”; CRM computes commission from this payment.'] } },
      { t: { vi: 'Chi tiền cho nhà cung cấp', en: 'Pay a vendor' }, s: { vi: ['Hoá đơn mua do Mua hàng ghi nhận hiện ở <b>Công nợ phải trả</b>.', 'Mở hoá đơn cần trả, ghi <b>phiếu chi</b> (PC-) với số tiền thực chi.', 'Số đã trả báo ngược về Mua hàng; hoá đơn quá hạn tô nổi.'], en: ['Vendor bills recorded in Procurement appear in <b>Payables</b>.', 'Open the bill to pay and record a <b>payment voucher</b> (PC-) for the amount paid.', 'The paid amount flows back to Procurement; overdue bills are highlighted.'] } },
      { t: { vi: 'Ghi sổ lệnh sản xuất vào sổ cái', en: 'Post a production order to the ledger' }, s: { vi: ['Lệnh sản xuất phải ở trạng thái <b>Hoàn thành</b> và có sản lượng đạt.', 'Người có quyền quản lý Tài chính ghi sổ lệnh đó; hệ thống tạo bút toán cân bằng (154, 152, 3388, 155, 632).', 'Mỗi lệnh ghi sổ một lần. Sai thì <b>đảo bút toán</b>; lệnh đã đảo không ghi lại.'], en: ['The production order must be <b>Done</b> with good output.', 'A user with the Finance manager right posts it; the system creates a balanced entry (154, 152, 3388, 155, 632).', 'An order posts once. To correct, <b>reverse the entry</b>; a reversed order cannot be posted again.'] } },
      { t: { vi: 'Khoá kỳ kế toán', en: 'Close an accounting period' }, s: { vi: ['Vào <b>Kỳ kế toán</b> và kiểm tra không còn bút toán nháp hoặc chứng từ chờ duyệt trong kỳ.', 'Khoá kỳ theo thứ tự từ kỳ cũ nhất.', 'Cần sửa kỳ đã khoá thì mở lại, nhập lý do; thao tác được ghi nhật ký.'], en: ['Open <b>Periods</b> and check no draft entries or pending approvals remain in the period.', 'Close periods in order, oldest first.', 'To change a closed period reopen it with a reason; the action is logged.'] } }
    ],
    tips: { vi: ['Nhóm trang có nhãn “Cần kết nối máy chủ” chỉ xuất hiện với tổ chức đã nối máy chủ ERP.', 'Hoá đơn nháp chưa có số và chưa tính vào công nợ.'], en: ['Pages tagged “Needs the ERP server” only appear for organizations connected to the ERP server.', 'A draft invoice has no number and is not counted in receivables.'] },
    extra: [{ f: 'finance-invoices', c: { vi: 'Danh sách hoá đơn', en: 'Invoice list' } }]
  });

  M.push({
    id: 'controlling', color: '#862e9c', shot: 'controlling',
    name: { vi: 'Kiểm soát chi phí', en: 'Controlling' }, tag: { vi: 'Ngân sách, phân bổ, lợi nhuận CO-PA, giá thành', en: 'Budgets, allocation, CO-PA profitability, product costing' },
    about: {
      vi: 'Kiểm soát chi phí cho biết tiền đang đi đâu: ngân sách năm theo <b>trung tâm chi phí</b> và khoản mục, ghi nhận chi phí, phân bổ chi phí chung theo tiêu thức, phân tích lợi nhuận theo vùng/kênh/sản phẩm và tính giá thành sản phẩm.',
      en: 'Controlling shows where the money goes: annual budgets by <b>cost centre</b> and account, cost postings, allocation of shared costs by driver, profitability by region/channel/product, and product costing.'
    },
    who: { vi: 'Kế toán quản trị, giám đốc tài chính, trưởng bộ phận.', en: 'Management accountants, finance director, department heads.' },
    pages: [
      P('', 'Tổng quan kiểm soát chi phí', 'Overview', 'Thực tế so với ngân sách, chênh lệch lớn nhất theo trung tâm chi phí.', 'Actual versus budget, biggest variances by cost centre.'),
      P('budget', 'Ngân sách', 'Budgets', 'Ngân sách năm theo trung tâm chi phí (CC-100 Sản xuất, CC-200 Bán hàng & Marketing…) và khoản mục, kèm thực tế, đã cam kết, còn lại, chênh lệch. Ô <b>Có chi được không?</b> kiểm tra trước khi chi.', 'Annual budget by cost centre (CC-100 Production, CC-200 Sales & Marketing…) and account, with actual, committed, remaining and variance. The <b>Can I spend?</b> check works before you commit.'),
      P('postings', 'Ghi nhận chi phí', 'Cost postings', 'Bút toán chi phí: ngày, trung tâm, khoản mục, loại, số tiền, diễn giải.', 'Cost entries: date, centre, account, type, amount, description.'),
      P('allocation', 'Phân bổ chi phí', 'Allocation', 'Chi phí chung (ví dụ thuê nhà xưởng, điện nước) chia cho các trung tâm theo diện tích hoặc số người. Mỗi nhóm chạy một lần mỗi năm.', 'Shared costs (for example factory rent and utilities) split across centres by floor area or headcount. Each group runs once a year.'),
      P('copa', 'Phân tích lợi nhuận (CO-PA)', 'Profitability (CO-PA)', 'Doanh thu, giá vốn, lãi gộp, chi phí chung theo vùng, kênh, sản phẩm. Có <b>Xuất CSV</b>.', 'Revenue, cost of goods, gross margin and overheads by region, channel, product. With <b>Export CSV</b>.'),
      P('costing', 'Giá thành sản phẩm', 'Product costing', 'Giá thành chuẩn mỗi SKU: vật tư, nhân công, máy, chi phí chung.', 'Standard cost per SKU: material, labour, machine, overhead.')
    ],
    tasks: [
      { t: { vi: 'Kiểm tra ngân sách trước khi chi', en: 'Check the budget before spending' }, s: { vi: ['Vào <b>Ngân sách</b>, mục <b>Có chi được không?</b>.', 'Chọn trung tâm chi phí và khoản mục, nhập số tiền dự kiến.', 'Kết quả cho biết còn trong ngân sách hay vượt; xem cột còn lại và chênh lệch để biết mức.'], en: ['Open <b>Budgets</b> and the <b>Can I spend?</b> panel.', 'Pick the cost centre and account and enter the planned amount.', 'The result says whether it stays in budget or overruns; see remaining and variance for the margin.'] } }
    ]
  });

  M.push({
    id: 'assets', color: '#5c940d', shot: 'assets',
    name: { vi: 'Tài sản', en: 'Assets' }, tag: { vi: 'Sổ tài sản, bàn giao, thuê bao, khấu hao', en: 'Asset register, handover, subscriptions, depreciation' },
    about: {
      vi: 'Quản lý ba loại: <b>tài sản cố định</b> (từ ngưỡng vốn hoá), <b>công cụ dụng cụ</b> (dưới ngưỡng, phân bổ qua 242) và <b>thuê bao</b> phần mềm. Theo dõi bàn giao cho nhân sự, đề nghị cấp, bảo trì, kiểm kê, thanh lý và khoá sổ khấu hao hằng tháng gửi bút toán sang Tài chính.',
      en: 'Manages three kinds: <b>fixed assets</b> (above the capitalisation threshold), <b>tools & equipment</b> (below it, amortised through 242) and software <b>subscriptions</b>. Tracks handover to staff, requests, maintenance, counts, disposal and the monthly depreciation close that sends entries to Finance.'
    },
    who: { vi: 'Quản lý tài sản, kế toán tài sản, trưởng phòng (duyệt đề nghị), nhân viên.', en: 'Asset managers, asset accountants, department leads (approve requests), employees.' },
    pages: [
      P('', 'Tổng quan tài sản', 'Overview', 'Đề nghị cấp thiết bị chờ xử lý, thuê bao sắp gia hạn và suất đang dùng.', 'Pending equipment requests, subscriptions about to renew and seats in use.'),
      P('register', 'Sổ tài sản', 'Asset register', 'Mã TS-00001, serial không trùng, nhà cung cấp, PO, hoá đơn, nguyên giá, bảo hành, nơi đặt, phòng ban chịu chi phí. Lọc Tài sản cố định / Công cụ dụng cụ.', 'Code TS-00001, unique serial, vendor, PO, bill, cost, warranty, location, cost department. Filter Fixed assets / Tools.'),
      P('subscriptions', 'Thuê bao', 'Subscriptions', 'Phần mềm theo tháng hoặc năm, giá cố định hoặc theo suất. Cấp và thu suất; hết suất thì không cấp thêm; gia hạn hoặc huỷ khi đến hạn.', 'Software by month or year, fixed or per-seat price. Assign and reclaim seats; no assigning when seats run out; renew or cancel at term.'),
      P('people', 'Nhân sự và thiết bị', 'People & equipment', 'Ai đang giữ thiết bị gì; người sắp nghỉ việc được báo để thu hồi cả loạt.', 'Who holds what; people about to leave are flagged so you can recover everything at once.'),
      P('requests', 'Đề nghị', 'Requests', 'Đề nghị cấp tài sản hoặc suất (YCTS-): trưởng phòng gần nhất duyệt, người quản lý tài sản cấp từ kho hoặc cấp suất.', 'Requests for an asset or seat (YCTS-): the nearest department lead approves, the asset manager issues from stock or assigns a seat.'),
      P('maintenance', 'Bảo trì và bảo hành', 'Maintenance & warranty', 'Lệnh bảo trì (BTTS-): định kỳ, sửa chữa, bảo hành, kiểm tra. Bắt đầu thì tài sản “đang sửa”; hoàn tất ghi chi phí và lịch lần sau.', 'Maintenance orders (BTTS-): scheduled, repair, warranty, inspection. Starting marks the asset “in repair”; finishing records cost and the next date.'),
      P('counts', 'Kiểm kê', 'Counts', 'Phiếu kiểm kê (KKTS-) theo nơi đặt; đóng phiếu có thể đánh dấu tài sản thiếu là mất. Cần quyền quản lý tài sản.', 'Count sheets (KKTS-) by location; closing can mark missing assets as lost. Needs the asset manager right.'),
      P('depreciation', 'Khoá sổ kỳ', 'Period close', 'Khoá sổ tháng (KHTS-): khấu hao đường thẳng, phân bổ CCDC, chi phí thuê bao; gửi bút toán sang Tài chính. Cần quyền kế toán tài sản.', 'Monthly close (KHTS-): straight-line depreciation, tool amortisation, subscription cost; sends entries to Finance. Needs the asset accountant right.'),
      P('reports', 'Báo cáo', 'Reports', 'Sổ tài sản theo nhóm, theo phòng ban, chi phí thuê bao, thanh lý, dự báo 12 tháng tới (xuất CSV).', 'Register by group and by department, subscription cost, disposals, 12-month forecast (CSV).'),
      P('settings', 'Cài đặt tài sản', 'Settings', 'Danh mục tài sản gắn tài khoản theo Thông tư 200 (2111–2114, 2135, 242), ngưỡng vốn hoá, số tháng khấu hao mặc định. Chỉ quản trị tài sản.', 'Asset categories linked to Circular 200 accounts (2111–2114, 2135, 242), capitalisation threshold, default depreciation months. Asset admins only.'),
      P('server', 'Tài sản trên máy chủ', 'Server assets', 'Sổ tài sản dùng chung trên máy chủ ERP.', 'The shared asset register on the ERP server.', true)
    ],
    tasks: [
      { t: { vi: 'Bàn giao thiết bị cho nhân viên', en: 'Hand equipment over to an employee' }, s: { vi: ['Trong <b>Sổ tài sản</b> chọn tài sản còn trong kho.', 'Tạo biên bản bàn giao (BBBG-); người nhận xác nhận.', 'Khi thu hồi, lập biên bản thu hồi (BBTH-) ghi tình trạng và nơi cất. Có thể in biên bản song ngữ.'], en: ['In the <b>Asset register</b> pick an asset in stock.', 'Create a handover record (BBBG-); the recipient confirms.', 'On return create a return record (BBTH-) with condition and storage place. Bilingual printouts are available.'] } },
      { t: { vi: 'Thanh lý tài sản', en: 'Dispose of an asset' }, s: { vi: ['Lập đề nghị thanh lý (TLTS-): bán, huỷ, tặng hoặc xoá sổ, kèm lý do.', 'Tài sản đang giao phải thu hồi trước.', 'Người có quyền duyệt thanh lý (không phải người đề nghị) duyệt; hệ thống ghi giá trị còn lại, lãi/lỗ (711/811) và bút toán.'], en: ['Create a disposal request (TLTS-): sale, scrap, donation or write-off, with a reason.', 'An assigned asset must be recovered first.', 'A user with the disposal-approval right (not the requester) approves; the system records the remaining value, gain/loss (711/811) and the entry.'] } }
    ]
  });

  M.push({
    id: 'inventory', color: '#e67700', shot: 'inventory',
    name: { vi: 'Kho', en: 'Inventory' }, tag: { vi: 'Hàng hoá, tồn kho, phiếu kho, kiểm kê', en: 'Items, stock, stock moves, counts' },
    about: {
      vi: 'Kho quản lý hàng hoá và tồn theo từng kho. Tồn kho <b>luôn tính từ chứng từ đã ghi sổ</b>, không nhập tay. Giá vốn bình quân gia quyền di động, tính lại mỗi lần nhập. Không cho xuất vượt tồn.',
      en: 'Inventory manages items and stock per warehouse. Stock is <b>always computed from posted documents</b>, never typed in. Cost is a moving weighted average, recalculated on each receipt. Issuing more than the stock on hand is blocked.'
    },
    who: { vi: 'Thủ kho, quản lý kho, mua hàng, bán hàng (xem tồn).', en: 'Storekeepers, warehouse managers, buyers, sales (view stock).' },
    pages: [
      P('', 'Tổng quan kho', 'Overview', 'Mặt hàng xuống mức đặt lại, giá trị tồn, chứng từ gần đây.', 'Items at reorder level, stock value, recent documents.'),
      P('items', 'Hàng hoá', 'Items', 'Mã IT-, đơn vị, danh mục, mức đặt lại, giá vốn bình quân; có thể liên kết với sản phẩm bán ra.', 'Code IT-, unit, category, reorder level, average cost; can link to a sold product.'),
      P('stock', 'Tồn kho', 'Stock', 'Tồn theo từng kho (ví dụ kho Head office, Demo room) hoặc tất cả kho.', 'Stock per warehouse (for example Head office, Demo room) or all.'),
      P('moves', 'Chứng từ', 'Stock moves', 'Phiếu nhập GR-, phiếu xuất GI-, phiếu chuyển kho GT-, điều chỉnh kiểm kê. Lọc theo loại.', 'Goods receipts GR-, issues GI-, transfers GT-, count adjustments. Filter by type.'),
      P('counts', 'Kiểm kê', 'Counts', 'Phiếu kiểm kê (KC-) theo kho: nhập số đếm thực tế rồi <b>Ghi sổ kiểm kê</b>. Chênh lệch từ 5 đơn vị trở lên cần quản lý kho duyệt, chênh lệch nhỏ ghi sổ ngay.', 'Count sheets (KC-) per warehouse: enter counted quantities then <b>Post the count</b>. A difference of 5 units or more needs the warehouse manager; smaller ones post at once.'),
      P('reports', 'Báo cáo kho', 'Reports', 'Giá trị tồn, vòng quay, hàng sắp hết (xuất CSV).', 'Stock value, turnover, items running low (CSV).'),
      P('warehouses', 'Kho và tồn kho', 'Warehouses & stock', 'Tồn theo kho, phiếu kho, danh sách kho và chốt kỳ trên máy chủ. Phiếu không sửa: sai thì lập phiếu đảo.', 'Balances by warehouse, stock documents, warehouse list and period locks on the server. Documents are not edited: reverse to correct.', true)
    ],
    tasks: [
      { t: { vi: 'Kiểm kê một kho', en: 'Count a warehouse' }, s: { vi: ['Vào <b>Kiểm kê</b>, chọn kho cần đếm.', 'Nhập số lượng thực tế từng mặt hàng.', 'Bấm ghi sổ. Chênh lệch nhỏ cập nhật tồn ngay; chênh lệch từ 5 đơn vị trở lên chờ quản lý kho duyệt.'], en: ['Open <b>Counts</b> and pick the warehouse.', 'Enter the counted quantity of each item.', 'Post it. Small differences update stock at once; differences of 5 units or more wait for the warehouse manager.'] } },
      { t: { vi: 'Chuyển hàng giữa hai kho', en: 'Move goods between two warehouses' }, s: { vi: ['Trong <b>Chứng từ</b> tạo phiếu chuyển kho (GT-).', 'Chọn kho đi, kho đến và các mặt hàng.', 'Ghi sổ: tồn kho đi giảm, kho đến tăng.'], en: ['In <b>Stock moves</b> create a transfer (GT-).', 'Choose source and destination warehouses and the items.', 'Post it: the source stock drops, the destination rises.'] } }
    ],
    tips: { vi: ['Mặt hàng xuống mức đặt lại sẽ được báo; Mua hàng có nút tạo yêu cầu bổ sung.'], en: ['An item that falls to its reorder level is flagged; Procurement has a button to raise a replenishment request.'] }
  });

  M.push({
    id: 'procurement', color: '#1971c2', shot: 'procurement',
    name: { vi: 'Mua hàng', en: 'Procurement' }, tag: { vi: 'Yêu cầu mua, đơn mua, nhà cung cấp, hoá đơn mua', en: 'Requests, purchase orders, vendors, vendor bills' },
    about: {
      vi: 'Mua hàng đi từ <b>yêu cầu mua</b> (PR-) đến <b>đơn mua</b> (PO-), nhận hàng vào kho, đối chiếu 3 chiều và <b>hoá đơn mua</b> (HDM-) sang Tài chính để chi tiền.',
      en: 'Procurement runs from the <b>purchase request</b> (PR-) to the <b>purchase order</b> (PO-), goods receipt into stock, three-way matching and the <b>vendor bill</b> (HDM-) that goes to Finance for payment.'
    },
    who: { vi: 'Nhân viên mua hàng, người yêu cầu (chỉ thấy yêu cầu của mình), người duyệt, quản lý mua hàng.', en: 'Buyers, requesters (see only their own requests), approvers, purchasing managers.' },
    pages: [
      P('', 'Tổng quan mua hàng', 'Overview', 'Chờ quyết định (duyệt ngay tại chỗ), hàng sắp về (trễ tô đỏ), mặt hàng xuống mức đặt lại, chi tiêu theo nhà cung cấp.', 'Waiting for a decision (approve in place), incoming goods (late in red), items at reorder level, spend by vendor.'),
      P('requests', 'Yêu cầu mua', 'Purchase requests', 'PR-năm-số: ai có quyền cũng tạo được; luôn cần người có quyền duyệt. Yêu cầu đã duyệt chuyển thành đơn mua.', 'PR-year-no.: anyone with the right can create one; it always needs an approver. An approved request becomes a purchase order.'),
      P('orders', 'Đơn mua', 'Purchase orders', 'Nháp → chờ duyệt → đã gửi NCC → nhận một phần/đủ → đã có hoá đơn. Tổng (gồm VAT, quy về tiền tệ tổ chức) ≥ ngưỡng duyệt thì chờ duyệt, dưới ngưỡng tự duyệt. Người tạo không tự duyệt.', 'Draft → waiting approval → sent to vendor → partly/fully received → billed. A total (with VAT, in the organization currency) ≥ the limit waits for approval; below it auto-approves. The creator cannot approve.'),
      P('vendors', 'Nhà cung cấp', 'Vendors', 'Nhà cung cấp (NCC-) với điều khoản thanh toán, thời gian giao, người liên hệ, nhóm hàng; đơn đang mở, đã mua năm nay, cần trả.', 'Vendors (NCC-) with payment terms, lead time, contact, category; open orders, bought this year, amount due.'),
      P('bills', 'Hoá đơn mua', 'Vendor bills', 'HDM-năm-số: chỉ lập cho số đã nhận mà chưa lập hoá đơn. Đơn giá khác PO được cảnh báo. Chi trả ở Tài chính → Công nợ phải trả.', 'HDM-year-no.: only for received and not yet billed quantities. A price different from the PO is warned. Payment happens in Finance → Payables.'),
      P('reports', 'Báo cáo mua hàng', 'Reports', 'Chi tiêu theo nhà cung cấp, thời gian giao, tuân thủ ngưỡng duyệt.', 'Spend by vendor, delivery times, approval-limit compliance.'),
      P('server', 'Mua hàng trên máy chủ', 'Server purchasing', 'Đơn mua và nhà cung cấp lưu trên máy chủ ERP.', 'Purchase orders and vendors stored on the ERP server.', true)
    ],
    tasks: [
      { t: { vi: 'Mua hàng từ A đến Z', en: 'Buy something end to end' }, s: { vi: ['Tạo <b>yêu cầu mua</b>, gửi duyệt; người duyệt chấp thuận.', 'Chuyển thành <b>đơn mua</b>, chọn nhà cung cấp; gửi nếu đơn trong ngưỡng, hoặc chờ duyệt nếu vượt ngưỡng.', 'Khi hàng về, <b>nhận hàng</b> trên đơn (không nhận vượt số còn lại). Dòng hàng kho sinh phiếu nhập GR-.', 'Lập <b>hoá đơn mua</b> cho số đã nhận; sang Tài chính để chi tiền.'], en: ['Create a <b>purchase request</b> and submit; the approver agrees.', 'Turn it into a <b>purchase order</b> with a vendor; send it if within the limit, or wait for approval if over.', 'When goods arrive, <b>receive</b> on the order (never above what is left). Stock lines create a GR- receipt.', 'Create the <b>vendor bill</b> for what was received; Finance pays it.'] } },
      { t: { vi: 'Đặt lại hàng sắp hết', en: 'Reorder low items' }, s: { vi: ['Ở <b>Tổng quan</b>, xem mục mặt hàng xuống mức đặt lại.', 'Bấm nút tạo yêu cầu bổ sung để sinh yêu cầu mua điền sẵn.'], en: ['On the <b>Overview</b>, see items at reorder level.', 'Press the replenishment button to generate a prefilled purchase request.'] } }
    ],
    tips: { vi: ['Ngưỡng duyệt mặc định phụ thuộc tổ chức; quản trị chỉnh ở nút “Approval limit”.'], en: ['The default approval limit depends on the organization; admins change it with the “Approval limit” button.'] },
    extra: [{ f: 'procurement-orders', c: { vi: 'Danh sách đơn mua', en: 'Purchase order list' } }]
  });
})();
