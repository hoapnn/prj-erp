/* User guide, modules part 2: Logistics, Production, Quality, Maintenance, HR, Projects, Docs, Insight, Admin, Portal. */
(function () {
  var P = function (path, nvi, nen, dvi, den, srv) { return { path: path, n: { vi: nvi, en: nen }, d: { vi: dvi, en: den }, srv: !!srv }; };
  var M = window.GUIDE.modules;

  M.push({
    id: 'logistics', color: '#0c8599', shot: 'logistics',
    name: { vi: 'Kho & vận tải', en: 'Logistics' }, tag: { vi: 'Tồn theo lô, lấy hàng FEFO, kiểm kê định kỳ, vận tải e-POD', en: 'Lot stock, FEFO picking, cycle counts, transport with e-POD' },
    about: {
      vi: 'Kho & vận tải quản lý hàng theo <b>lô và vị trí</b>, lấy hàng theo hạn dùng (FEFO) hoặc nhập trước xuất trước (FIFO), kiểm kê định kỳ theo nhóm ABC, xếp xe theo tải trọng và thể tích, và <b>xác nhận giao hàng điện tử (e-POD)</b>.',
      en: 'Logistics manages goods by <b>lot and location</b>, picks by earliest expiry (FEFO) or first-in-first-out (FIFO), runs cycle counts by ABC class, loads trucks by weight and volume, and confirms delivery with <b>electronic proof of delivery (e-POD)</b>.'
    },
    who: { vi: 'Thủ kho, nhân viên lấy hàng, điều phối vận tải, tài xế.', en: 'Storekeepers, pickers, transport planners, drivers.' },
    pages: [
      P('', 'Tổng quan kho & vận tải', 'Overview', 'Lô sắp hết hạn dùng (lô, vị trí, số lượng, hạn), việc lấy hàng và chuyến xe.', 'Lots about to expire (lot, location, quantity, expiry), picking work and trips.'),
      P('stock', 'Tồn kho & lô', 'Stock & lots', 'Mỗi dòng là một lô: SKU, nhóm ABC, vị trí, số lượng, hạn dùng, trạng thái (đạt, cách ly, quá hạn).', 'Each row is a lot: SKU, ABC class, location, quantity, expiry, status (good, quarantine, expired).'),
      P('picking', 'Lấy hàng', 'Picking', 'Đơn cần lấy kèm phân bổ lô và vị trí. Hệ thống chọn lô hết hạn sớm nhất (FEFO) hoặc nhập sớm nhất (FIFO) và bỏ qua lô cách ly và quá hạn. Nút <b>Gom đợt</b> gộp nhiều đơn thành một đợt lấy.', 'Orders to pick with lot and location allocation. The system picks the earliest-expiry lot (FEFO) or earliest-received (FIFO) and skips quarantined and expired lots. The <b>Batch</b> button groups orders into one wave.'),
      P('counts', 'Kiểm kê định kỳ', 'Cycle counts', 'Đếm luân phiên theo nhóm ABC: số sổ sách so với đếm thực tế theo lô và vị trí.', 'Rotating counts by ABC class: book quantity versus counted quantity per lot and location.'),
      P('transport', 'Vận tải', 'Transport', 'Xếp đơn giao lên xe theo tải trọng (kg) và thể tích (m³), thứ tự điểm giao từ kho, xuất bến, và xác nhận giao hàng điện tử (e-POD) với hẹn giao.', 'Load delivery orders on a truck by weight (kg) and volume (m³), order the stops from the depot, dispatch, and confirm delivery electronically (e-POD) against the promised time.')
    ],
    tasks: [
      { t: { vi: 'Lấy hàng cho một đơn', en: 'Pick an order' }, s: { vi: ['Vào <b>Lấy hàng</b>; đơn “Chờ lấy” hiện kèm lô và vị trí được phân bổ.', 'Lấy đúng lô và vị trí hệ thống đề xuất (FEFO bảo đảm hàng gần hết hạn đi trước).', 'Xác nhận đã lấy; đơn chuyển sang bước xếp xe.'], en: ['Open <b>Picking</b>; orders “Waiting to pick” show the allocated lot and location.', 'Pick exactly the lot and location suggested (FEFO makes near-expiry goods go first).', 'Confirm it; the order moves to truck loading.'] } },
      { t: { vi: 'Xếp xe và giao hàng', en: 'Load a truck and deliver' }, s: { vi: ['Vào <b>Vận tải</b>; đơn giao “Chờ xếp xe” hiện kèm kg, m³ và hẹn giao.', 'Tạo chuyến xe và xếp đơn vào; không vượt tải trọng và thể tích xe.', 'Xuất bến, giao từng điểm và xác nhận <b>e-POD</b> khi khách nhận.'], en: ['Open <b>Transport</b>; delivery orders “Waiting for a truck” show kg, m³ and promised time.', 'Create a trip and load orders; stay within the truck\'s weight and volume.', 'Dispatch, deliver stop by stop and confirm <b>e-POD</b> when the customer receives.'] } }
    ]
  });

  M.push({
    id: 'production', color: '#364fc7', shot: 'production',
    name: { vi: 'Sản xuất', en: 'Production' }, tag: { vi: 'BOM, routing, MRP, lệnh sản xuất, xưởng MES, OEE', en: 'BOM, routing, MRP, production orders, shop floor, OEE' },
    about: {
      vi: 'Sản xuất đi từ <b>định mức vật tư (BOM)</b> và <b>quy trình (routing)</b> đến hoạch định <b>MRP</b>, <b>lệnh sản xuất</b>, điều độ xưởng (MES) và phân tích giá thành, OEE. Lệnh hoàn thành có thể được ghi sổ vào sổ cái.',
      en: 'Production runs from the <b>bill of materials (BOM)</b> and <b>routing</b> through <b>MRP</b> planning and <b>production orders</b> to shop-floor execution (MES) and costing/OEE analysis. A finished order can be posted to the ledger.'
    },
    who: { vi: 'Kế hoạch sản xuất, quản đốc, công nhân xưởng, kỹ sư công nghệ, kế toán giá thành.', en: 'Production planners, supervisors, operators, process engineers, cost accountants.' },
    pages: [
      P('', 'Tổng quan sản xuất', 'Overview', 'Lệnh sản xuất theo hạn và trạng thái; tình hình tải của xưởng.', 'Production orders by due date and status; shop load.'),
      P('items', 'Vật tư & BOM', 'Items & BOM', 'SKU, tên, loại, tồn. Tab <b>Định mức BOM</b> (vật tư cần cho một thành phẩm) và <b>Thay đổi kỹ thuật</b>.', 'SKU, name, type, stock. Tabs <b>BOM</b> (materials needed for one finished product) and <b>Engineering changes</b>.'),
      P('routing', 'Routing & trạm máy', 'Routing & work centres', 'Các công đoạn và <b>trạm máy</b>: số phút mỗi ngày và chi phí mỗi phút.', 'Operations and <b>work centres</b>: minutes per day and cost per minute.'),
      P('planning', 'Hoạch định MRP', 'MRP planning', 'Lịch tổng thể: nhu cầu từ đơn bán và dự báo, trừ tồn kho, hàng đang về và tồn an toàn; mỗi dòng cho mặt hàng, số lượng, hạn, nguồn nhu cầu và tham chiếu.', 'Master schedule: demand from sales orders and forecast, minus stock, incoming goods and safety stock; each row shows item, quantity, due date, demand source and reference.'),
      P('orders', 'Lệnh sản xuất', 'Production orders', 'MO-0001…: mặt hàng, số lượng, bắt đầu, hạn, trạng thái <b>Dự kiến → Đã phát lệnh → Đang chạy → Hoàn thành</b>.', 'MO-0001…: item, quantity, start, due, status <b>Planned → Released → Running → Done</b>.'),
      P('shopfloor', 'Điều độ xưởng (MES)', 'Shop floor (MES)', 'Xác nhận từng công đoạn: sản lượng, thời gian thực tế so với chuẩn, và ghi <b>dừng máy</b> (phút, nguyên nhân).', 'Confirm each operation: output, actual versus standard time, and log <b>downtime</b> (minutes, cause).'),
      P('reports', 'Giá thành & OEE', 'Costing & OEE', 'OEE theo trạm máy (tính sẵn sàng × hiệu suất × chất lượng) và giá thành thực tế so với chuẩn theo lệnh.', 'OEE per work centre (availability × performance × quality) and actual cost against standard per order.')
    ],
    tasks: [
      { t: { vi: 'Từ nhu cầu đến lệnh sản xuất', en: 'From demand to a production order' }, s: { vi: ['Khai báo <b>BOM</b> và <b>routing</b> cho thành phẩm.', 'Vào <b>Hoạch định MRP</b> xem nhu cầu thực sự cần sản xuất sau khi trừ tồn và hàng đang về.', 'Tạo <b>lệnh sản xuất</b> cho các dòng cần làm, rồi <b>phát lệnh</b>.'], en: ['Define the <b>BOM</b> and <b>routing</b> of the finished product.', 'In <b>MRP planning</b> see the net demand after stock and incoming goods.', 'Create a <b>production order</b> for the lines to make, then <b>release</b> it.'] } },
      { t: { vi: 'Chạy lệnh tại xưởng', en: 'Run an order on the shop floor' }, s: { vi: ['Vào <b>Điều độ xưởng</b>; lệnh “Đang chạy” hiện các công đoạn.', 'Xác nhận từng công đoạn (ví dụ 10 Lắp ráp, 20 Test & burn-in, 30 Đóng gói) với sản lượng và thời gian.', 'Có dừng máy thì ghi số phút và nguyên nhân để OEE phản ánh đúng.', 'Xong hết công đoạn, lệnh chuyển <b>Hoàn thành</b>.'], en: ['Open <b>Shop floor</b>; “Running” orders show their operations.', 'Confirm each operation (for example 10 Assembly, 20 Test & burn-in, 30 Packing) with output and time.', 'If the machine stops, log the minutes and cause so OEE stays accurate.', 'When all operations are done the order becomes <b>Done</b>.'] } },
      { t: { vi: 'Ghi sổ giá thành vào kế toán', en: 'Post the cost to accounting' }, s: { vi: ['Chỉ lệnh <b>Hoàn thành</b> có sản lượng đạt mới ghi sổ được.', 'Người quản lý Tài chính ghi sổ lệnh (xem Tài chính → Ghi sổ lệnh sản xuất).', 'Xem bút toán và chênh lệch giá thành so với chuẩn; có thể đảo bút toán nếu sai.'], en: ['Only a <b>Done</b> order with good output can be posted.', 'A Finance manager posts it (see Finance → Post a production order).', 'Review the entry and the cost variance against standard; the entry can be reversed if wrong.'] } }
    ],
    extra: [{ f: 'production-orders', c: { vi: 'Danh sách lệnh sản xuất', en: 'Production order list' } }]
  });

  M.push({
    id: 'quality', color: '#2b8a3e', shot: 'quality',
    name: { vi: 'Chất lượng', en: 'Quality' }, tag: { vi: 'Kiểm tra AQL, lô & COA, NCR/CAPA, SPC', en: 'AQL inspection, lots & COA, NCR/CAPA, SPC' },
    about: {
      vi: 'Chất lượng kiểm tra đầu vào, trong chuyền và thành phẩm theo <b>AQL</b>, quản lý lô và chứng nhận (COA), mở <b>NCR</b> khi lô không đạt kèm <b>CAPA</b>, vẽ biểu đồ <b>SPC</b> và chấm điểm nhà cung cấp.',
      en: 'Quality inspects incoming goods, in-process and finished goods by <b>AQL</b>, manages lots and certificates (COA), opens an <b>NCR</b> with a <b>CAPA</b> when a lot fails, draws <b>SPC</b> charts and rates vendors.'
    },
    who: { vi: 'Nhân viên QC, kỹ sư chất lượng, quản lý chất lượng.', en: 'QC inspectors, quality engineers, quality managers.' },
    pages: [
      P('', 'Tổng quan chất lượng', 'Overview', 'Phiếu kiểm tra gần đây theo loại, mặt hàng, lô, mẫu/lô, ngày và trạng thái.', 'Recent inspections by type, item, lot, sample/lot, date and status.'),
      P('inspections', 'Phiếu kiểm tra', 'Inspections', 'Kiểm tra đầu vào (IQC), trong chuyền (IPQC), thành phẩm: lô, nhà cung cấp, cỡ mẫu, kết quả đạt/không đạt.', 'Incoming (IQC), in-process (IPQC) and final inspections: lot, vendor, sample size, pass/fail result.'),
      P('lots', 'Lô hàng & COA', 'Lots & COA', 'Lô theo nguồn (nhập hoặc sản xuất), nhà cung cấp, ngày và trạng thái (đạt, cách ly…).', 'Lots by source (received or produced), vendor, date and status (released, quarantined…).'),
      P('ncr', 'NCR & CAPA', 'NCR & CAPA', 'Mỗi lô không đạt mở một NCR (mô tả lỗi, mức độ, cách xử lý như trả NCC); nguyên nhân gốc và hành động theo dõi nằm trong tab <b>CAPA</b>.', 'Each failed lot opens an NCR (defect, severity, disposition such as return to vendor); the root cause and follow-up actions live in the <b>CAPA</b> tab.'),
      P('spc', 'Biểu đồ SPC', 'SPC charts', 'Biểu đồ X-bar và R từ số đo trong chuyền, kèm năng lực quá trình (Cp, Cpk) và tín hiệu mất kiểm soát.', 'X-bar and R charts from in-line measurements, with process capability (Cp, Cpk) and out-of-control signals.'),
      P('plans', 'Kế hoạch kiểm tra', 'Inspection plans', 'Kiểm tra gì, theo AQL nào, và giới hạn của từng chỉ tiêu cho mỗi loại hàng.', 'What to inspect, with which AQL, and the limits of each characteristic per item.'),
      P('reports', 'Chất lượng nhà cung cấp', 'Vendor quality', 'Lô đã kiểm, lô không đạt, PPM, số lô đạt liên tiếp và trạng thái từng nhà cung cấp.', 'Lots inspected, rejected, PPM, consecutive accepted lots and each vendor\'s status.')
    ],
    tasks: [
      { t: { vi: 'Xử lý một lô không đạt', en: 'Handle a failed lot' }, s: { vi: ['Lập phiếu kiểm tra cho lô; nếu số lỗi vượt mức chấp nhận của AQL, lô không đạt.', 'Hệ thống mở <b>NCR</b>; chọn cách xử lý (ví dụ trả nhà cung cấp, cách ly).', 'Mở <b>CAPA</b> ghi nguyên nhân gốc và hành động khắc phục, theo dõi đến khi đóng.'], en: ['Create an inspection for the lot; if defects exceed the AQL acceptance number the lot fails.', 'The system opens an <b>NCR</b>; choose the disposition (for example return to vendor, quarantine).', 'Open a <b>CAPA</b> to record the root cause and corrective actions, and follow it until closed.'] } }
    ]
  });

  M.push({
    id: 'maintenance', color: '#c92a2a', shot: 'maintenance',
    name: { vi: 'Bảo trì & IoT', en: 'Maintenance & IoT' }, tag: { vi: 'Thiết bị, lệnh bảo trì, bảo trì định kỳ, cảm biến, MTBF/MTTR', en: 'Equipment, work orders, preventive plans, sensors, MTBF/MTTR' },
    about: {
      vi: 'Bảo trì quản lý thiết bị trong nhà máy, <b>lệnh bảo trì</b> (định kỳ PM và sửa chữa CM), kế hoạch theo lịch hoặc theo giờ chạy, và cảm biến <b>IoT</b> gửi số liệu về qua MQTT, OPC-UA hoặc Modbus. Số đo vượt ngưỡng tự mở lệnh sửa chữa.',
      en: 'Maintenance manages plant equipment, <b>work orders</b> (preventive PM and corrective CM), plans by calendar or run hours, and <b>IoT</b> sensors sending readings over MQTT, OPC-UA or Modbus. A reading beyond its threshold opens a repair order automatically.'
    },
    who: { vi: 'Kỹ thuật bảo trì, trưởng bảo trì, vận hành máy.', en: 'Maintenance technicians, maintenance lead, machine operators.' },
    pages: [
      P('', 'Tổng quan bảo trì', 'Overview', 'Lệnh đang mở theo ưu tiên và trạng thái, việc tới hạn.', 'Open orders by priority and status, upcoming work.'),
      P('equipment', 'Thiết bị', 'Equipment', 'Mã, tên, dây chuyền, số giờ đã chạy, nguyên giá, người phụ trách và số lệnh đang mở.', 'Code, name, line, run hours, cost, owner and number of open orders.'),
      P('workorders', 'Lệnh bảo trì', 'Work orders', 'Số lệnh, thiết bị, nội dung, loại, nguồn (IoT, kế hoạch, báo tay), ưu tiên, thời điểm báo.', 'Order no., equipment, task, type, source (IoT, plan, manual), priority, reported at.'),
      P('pm', 'Bảo trì định kỳ', 'Preventive plans', 'Kế hoạch theo chu kỳ ngày hoặc giờ chạy (ví dụ 90 ngày, 5000 giờ); hiện lần gần nhất, ngày tới hạn, trạng thái (sắp tới hạn, trễ). Sinh lệnh và đặt trước phụ tùng.', 'Plans by day or run-hour cycles (for example 90 days, 5000 h); shows last done, next due and status (due soon, late). Creates orders and reserves spare parts.'),
      P('iot', 'Cảm biến IoT', 'IoT sensors', 'Giá trị đang đo (rung, nhiệt độ…), ngưỡng, xu hướng. Hai tab: <b>Quy tắc ngưỡng</b> và <b>Cảnh báo</b>.', 'Live readings (vibration, temperature…), thresholds, trends. Two tabs: <b>Threshold rules</b> and <b>Alerts</b>.'),
      P('reports', 'Độ tin cậy & chi phí', 'Reliability & cost', 'Số lần hỏng, MTBF, MTTR, tính sẵn sàng, chi phí bảo trì và tỷ lệ so với nguyên giá cho từng thiết bị.', 'Failures, MTBF, MTTR, availability, maintenance cost and its ratio to asset cost per equipment.')
    ],
    tasks: [
      { t: { vi: 'Xử lý cảnh báo cảm biến', en: 'Act on a sensor alert' }, s: { vi: ['Vào <b>Cảm biến IoT</b>, tab <b>Cảnh báo</b> khi một giá trị vượt ngưỡng.', 'Hệ thống đã tự mở <b>lệnh bảo trì</b> nguồn “IoT”; mở lệnh ở <b>Lệnh bảo trì</b>.', 'Giao người xử lý, ghi công việc, giờ và phụ tùng; đóng lệnh.'], en: ['Open <b>IoT sensors</b>, the <b>Alerts</b> tab when a value crosses its threshold.', 'The system already opened a <b>work order</b> with source “IoT”; open it under <b>Work orders</b>.', 'Assign someone, record the work, hours and parts; close the order.'] } },
      { t: { vi: 'Lập kế hoạch bảo trì định kỳ', en: 'Set up a preventive plan' }, s: { vi: ['Vào <b>Bảo trì định kỳ</b>, thêm kế hoạch cho thiết bị.', 'Chọn chu kỳ theo ngày hoặc theo giờ chạy.', 'Đến hạn, hệ thống sinh lệnh; kế hoạch trễ hạn tô nổi.'], en: ['In <b>Preventive plans</b> add a plan for the equipment.', 'Choose a cycle in days or run hours.', 'When due the system creates an order; late plans are highlighted.'] } }
    ]
  });

  M.push({
    id: 'hr', color: '#7048e8', shot: 'hr',
    name: { vi: 'Nhân sự', en: 'HR' }, tag: { vi: 'Hồ sơ, nghỉ phép, chấm công, bảng lương', en: 'Employees, leave, attendance, payroll' },
    about: {
      vi: 'Nhân sự quản lý hồ sơ nhân viên (lấy từ danh bạ chung, HR bổ sung lương, hợp đồng, người phụ thuộc, tài khoản ngân hàng), nghỉ phép, chấm công và bảng lương theo quy tắc Việt Nam 2026.',
      en: 'HR manages employee records (from the shared directory, with HR adding salary, contract, dependants and bank account), leave, attendance and payroll under the 2026 Vietnamese rules.'
    },
    who: { vi: 'Nhân viên HR, quản lý trực tiếp (duyệt nghỉ), giám đốc (duyệt lương), mọi nhân viên (xin nghỉ, chấm công, xem phiếu lương).', en: 'HR staff, line managers (approve leave), the director (approves payroll), every employee (request leave, check in, view payslip).' },
    pages: [
      P('', 'Tổng quan nhân sự', 'People overview', 'Quân số, nghỉ phép chờ duyệt, người mới và hợp đồng sắp hết hạn.', 'Headcount, leave waiting for approval, new joiners and contracts about to end.'),
      P('employees', 'Nhân viên', 'Employees', 'Danh sách lọc theo phòng ban hoặc địa điểm; mở hồ sơ để xem và sửa thông tin HR. Có <b>Xuất CSV</b>.', 'The list, filtered by department or location; open a record to see and edit HR data. With <b>Export CSV</b>.'),
      P('leave', 'Nghỉ phép', 'Leave', '<b>Xin nghỉ phép</b>; tab Chờ duyệt / Đã duyệt / Bị từ chối, Của tôi / Tất cả. Số ngày phép năm = 12 + 1 ngày mỗi 5 năm thâm niên; có loại nghỉ giới hạn (cưới, tang).', '<b>Request leave</b>; tabs Pending / Approved / Rejected, Mine / All. Annual days = 12 + 1 per 5 years of service; some leave types are capped (wedding, bereavement).'),
      P('attendance', 'Chấm công', 'Attendance', 'Nút <b>Check-in</b>/check-out hằng ngày; sau 09:00 là đi muộn. Bảng tháng cho mỗi người: ngày đi làm, đi muộn, nghỉ phép, vắng.', 'Daily <b>Check-in</b>/check-out; after 09:00 is late. A monthly table per person: days worked, late, leave, absent.'),
      P('payroll', 'Bảng lương / Phiếu lương', 'Payroll / My payslips', 'Người có quyền thấy <b>bảng lương tháng</b> (nháp → gửi duyệt → đã chi trả). Nhân viên thường chỉ thấy <b>phiếu lương của mình</b>, in được.', 'Authorised users see the <b>monthly payroll</b> (draft → submit → paid). Regular employees only see <b>their own payslip</b>, printable.'),
      P('reports', 'Báo cáo nhân sự', 'HR reports', 'Quân số, biến động, nghỉ phép theo phòng ban (xuất CSV).', 'Headcount, turnover, leave by department (CSV).')
    ],
    tasks: [
      { t: { vi: 'Xin nghỉ phép', en: 'Request leave' }, s: { vi: ['Vào <b>Nghỉ phép</b> và bấm <b>Xin nghỉ phép</b>.', 'Chọn loại nghỉ, ngày bắt đầu và kết thúc, ghi lý do.', 'Đơn gửi quản lý trực tiếp và HR duyệt; bạn thấy trạng thái ở tab <b>Của tôi</b>.'], en: ['Open <b>Leave</b> and press <b>Request leave</b>.', 'Choose the type, start and end date, add a reason.', 'The request goes to your line manager and HR; follow it under <b>Mine</b>.'] } },
      { t: { vi: 'Chạy bảng lương tháng', en: 'Run the monthly payroll' }, s: { vi: ['Tạo bảng lương tháng ở trạng thái <b>nháp</b>; hệ thống tính từ lương, phụ cấp, ngày công chuẩn 22 ngày, nghỉ không lương.', 'Kiểm tra bảo hiểm (NLĐ: BHXH 8%, BHYT 1,5%, BHTN 1%) và thuế TNCN luỹ tiến.', '<b>Gửi duyệt</b>; giám đốc duyệt qua hộp phê duyệt.', 'Sau khi chi trả, đánh dấu <b>đã chi trả</b>; nhân viên xem phiếu lương của mình.'], en: ['Create the monthly payroll as a <b>draft</b>; it is computed from salary, allowances, the 22-day standard month and unpaid leave.', 'Check insurance (employee: social 8%, health 1.5%, unemployment 1%) and the progressive income tax.', '<b>Submit</b> for approval; the director approves in the approvals inbox.', 'After paying out, mark it <b>paid</b>; employees see their own payslip.'] }, note: { vi: 'Hợp đồng thử việc không đóng bảo hiểm. Mức giảm trừ bản thân và người phụ thuộc, các trần đóng có thể chỉnh trong thẻ Payroll rules vì luật thay đổi.', en: 'Probation contracts pay no insurance. The personal and dependant deductions and the contribution caps can be edited in the Payroll rules card because the law changes.' } }
    ],
    extra: [{ f: 'hr-leave', c: { vi: 'Trang Nghỉ phép', en: 'Leave page' } }]
  });

  M.push({
    id: 'projects', color: '#f08c00', shot: 'projects',
    name: { vi: 'Dự án', en: 'Projects' }, tag: { vi: 'Dự án, nhiệm vụ kanban, bảng giờ, chi phí và sức khoẻ dự án', en: 'Projects, kanban tasks, timesheets, cost and project health' },
    about: {
      vi: 'Dự án (DA-năm-số) có khoá ngắn làm tiền tố nhiệm vụ (ví dụ NWS-12), khách hàng từ danh bạ chung, ngân sách, mốc và đội. Nhiệm vụ chạy trên bảng kanban; giờ làm được nộp theo tuần để duyệt; chi phí và doanh thu cho ra <b>sức khoẻ dự án</b>.',
      en: 'A project (DA-year-no.) has a short key that prefixes its tasks (for example NWS-12), a customer from the shared directory, a budget, milestones and a team. Tasks run on a kanban board; hours are submitted weekly for approval; cost and revenue give the <b>project health</b>.'
    },
    who: { vi: 'Quản lý dự án (xem ngân sách, duyệt giờ), thành viên (chỉ thấy dự án mình tham gia, không thấy tiền), người xem.', en: 'Project managers (see budget, approve hours), members (see only their projects, no money), viewers.' },
    pages: [
      P('', 'Tổng quan dự án', 'Overview', 'Nhiệm vụ của tôi, dự án theo sức khoẻ, mốc sắp tới và “Won deals without a project” (deal thắng chưa có dự án).', 'My tasks, projects by health, upcoming milestones and won deals without a project.'),
      P('list', 'Dự án', 'Projects', 'Danh sách (Tất cả / Của tôi / Đang chạy / Hoàn thành). Mở một dự án để xem nhiệm vụ, mốc, giờ, chi phí và doanh thu.', 'The list (All / Mine / Running / Done). Open a project to see tasks, milestones, hours, cost and revenue.'),
      P('tasks', 'Việc của tôi', 'My tasks', 'Nhiệm vụ của bạn hoặc mọi người, lọc Đang mở / Quá hạn / Xong; bảng kanban và dạng danh sách.', 'Your or everyone\'s tasks, filtered Open / Overdue / Done; kanban board and list view.'),
      P('time', 'Bảng giờ', 'Timesheet', 'Ghi giờ theo ngày, dự án, nhiệm vụ (tối đa 24 giờ/ngày/người); nộp theo tuần để quản lý dự án duyệt.', 'Log hours by day, project and task (max 24 h/day/person); submit weekly for the project manager to approve.'),
      P('reports', 'Báo cáo dự án', 'Reports', 'Chi phí, doanh thu, giờ, tiến độ theo dự án.', 'Cost, revenue, hours and progress per project.')
    ],
    tasks: [
      { t: { vi: 'Bắt đầu dự án từ một deal thắng', en: 'Start a project from a won deal' }, s: { vi: ['Ở <b>Tổng quan</b>, tìm deal trong “Won deals without a project”.', 'Bấm bắt đầu dự án: tên, khách hàng và các đơn bán của deal được điền sẵn.', 'Đặt khoá ngắn, quản lý, thành viên, ngày và ngân sách.', 'Đơn bán tạo sau cho deal đó tự gắn vào dự án.'], en: ['On the <b>Overview</b> find the deal under “Won deals without a project”.', 'Start the project: name, customer and the deal\'s sales orders are prefilled.', 'Set the short key, manager, members, dates and budget.', 'Sales orders created later for that deal attach automatically.'] } },
      { t: { vi: 'Ghi và nộp giờ làm', en: 'Log and submit hours' }, s: { vi: ['Vào <b>Bảng giờ</b>, chọn tuần.', 'Ghi giờ cho dự án hoặc một nhiệm vụ cụ thể.', 'Cuối tuần bấm nộp; quản lý dự án duyệt (giờ của chính quản lý duyệt luôn khi nộp). Bị từ chối thì về nháp; tuần đã nộp bị khoá.'], en: ['Open <b>Timesheet</b> and pick the week.', 'Log hours against a project or a specific task.', 'At week end submit; the project manager approves (a manager\'s own hours approve on submit). If rejected it returns to draft; a submitted week is locked.'] } }
    ],
    tips: { vi: ['Sức khoẻ dự án: trễ hạn hoặc vượt ngân sách là <b>Off track</b>; có việc quá hạn hoặc chi tiêu vượt tiến độ 25 điểm là <b>At risk</b>.'], en: ['Project health: past due or over budget is <b>Off track</b>; overdue tasks or spend ahead of progress by 25 points is <b>At risk</b>.'] },
    extra: [{ f: 'projects-list', c: { vi: 'Danh sách dự án', en: 'Project list' } }]
  });

  M.push({
    id: 'docs', color: '#495057', shot: 'docs',
    name: { vi: 'Tài liệu', en: 'Documents' }, tag: { vi: 'Thư viện, phiên bản, chia sẻ, duyệt tài liệu', en: 'Library, versions, sharing, document review' },
    about: {
      vi: 'Tài liệu lưu thư mục và tài liệu có số TL-năm-số, phiên bản, thẻ, ngày hết hạn, chia sẻ theo quyền và quy trình duyệt. Bản demo chỉ lưu thông tin tệp (tên, dung lượng, loại), không lưu nội dung.',
      en: 'Documents stores folders and documents numbered TL-year-no., with versions, tags, expiry dates, permission-based sharing and a review workflow. The demo only stores file metadata (name, size, type), not the content.'
    },
    who: { vi: 'Mọi nhân viên (thấy tài liệu của mình và được chia sẻ), quản lý (phòng ban, duyệt), quản trị tài liệu (tất cả).', en: 'Every employee (own and shared), managers (department, review), document admins (all).' },
    pages: [
      P('', 'Tổng quan tài liệu', 'Overview', 'Số tài liệu, chờ tôi duyệt, sắp hết hạn, dung lượng đã dùng, tài liệu đang làm và theo loại.', 'Document count, waiting for my review, expiring soon, storage used, my drafts and by type.'),
      P('library', 'Thư viện', 'Library', 'Cây thư mục (Company, Policies & handbooks…) và danh sách tài liệu; <b>Thư mục mới</b>, <b>Tải tài liệu lên</b>, <b>Xuất CSV</b>. Lọc theo bản ghi liên kết.', 'Folder tree (Company, Policies & handbooks…) and the document list; <b>New folder</b>, <b>Upload</b>, <b>Export CSV</b>. Filter by linked record.'),
      P('reviews', 'Duyệt', 'Reviews', 'Ba tab: <b>Chờ tôi</b>, <b>Tôi đã gửi</b>, <b>Đã quyết định</b>. Duyệt = Approved (ghi phiên bản được duyệt); từ chối = “Changes asked” kèm ghi chú.', 'Three tabs: <b>Waiting for me</b>, <b>Sent by me</b>, <b>Decided</b>. Approve = Approved (the approved version is recorded); reject = “Changes asked” with a note.'),
      P('reports', 'Báo cáo tài liệu', 'Reports', 'Tài liệu theo loại, sắp hết hạn, dung lượng (xuất CSV).', 'Documents by type, expiring, storage (CSV).')
    ],
    tasks: [
      { t: { vi: 'Tải lên và gửi duyệt một tài liệu', en: 'Upload and send a document for review' }, s: { vi: ['Trong <b>Thư viện</b>, mở thư mục rồi bấm <b>Tải tài liệu lên</b>; chọn loại (hợp đồng, chính sách, đề xuất…).', 'Thêm thẻ, ngày hết hạn, liên kết khách hàng/deal/dự án nếu cần. Tài liệu mới thừa hưởng chia sẻ của thư mục.', 'Chọn <b>người duyệt</b> (mặc định là trưởng phòng gần nhất có quyền duyệt) và gửi.', 'Tải bản mới lên sẽ tạo phiên bản mới và huỷ yêu cầu duyệt đang chờ.'], en: ['In the <b>Library</b> open a folder and press <b>Upload</b>; choose the type (contract, policy, proposal…).', 'Add tags, an expiry date, and links to customer/deal/project if needed. A new document inherits the folder\'s sharing.', 'Pick a <b>reviewer</b> (default: the nearest department lead with review rights) and send.', 'Uploading a new file creates a new version and cancels any pending review.'] } },
      { t: { vi: 'Chia sẻ tài liệu', en: 'Share a document' }, s: { vi: ['Mở tài liệu, chọn chia sẻ.', 'Chọn cả tổ chức, phòng ban (và phòng con), vai trò hoặc từng người; chỉ xem hoặc được sửa.', 'Chủ sở hữu luôn mở và sửa được tài liệu của mình.'], en: ['Open the document and choose share.', 'Pick the whole organization, a department (and sub-departments), a role, or individuals; view-only or can-edit.', 'The owner can always open and edit their own document.'] } }
    ],
    tips: { vi: ['Chủ sở hữu được nhắc một lần khi tài liệu hết hạn trong 45 ngày.', 'Xoá tài liệu cần xác nhận; có thể lưu trữ và khôi phục.'], en: ['The owner is reminded once when a document expires within 45 days.', 'Deleting needs confirmation; documents can be archived and restored.'] }
  });

  M.push({
    id: 'insight', color: '#1098ad', shot: 'insight',
    name: { vi: 'Phân tích (BI)', en: 'Insight (BI)' }, tag: { vi: 'Bảng điều hành, KPI, phân tích sâu, dự báo, rủi ro, luồng dữ liệu', en: 'Executive dashboard, KPIs, drill-down, forecast, risk, data pipeline' },
    about: {
      vi: 'Phân tích tổng hợp dữ liệu từ các phân hệ thành bảng điều hành, chỉ số tài chính (DIO, DSO, DPO, CCC), phân tích sâu theo vùng/kênh/sản phẩm, dự báo có mùa vụ, điểm rủi ro khách hàng và luồng dữ liệu nạp vào khối dữ liệu.',
      en: 'Insight combines data from the modules into an executive dashboard, financial indicators (DIO, DSO, DPO, CCC), drill-down by region/channel/product, seasonal forecasts, customer risk scores and the data pipeline feeding the cube.'
    },
    who: { vi: 'Ban điều hành, giám đốc tài chính, quản lý kinh doanh, người làm dữ liệu.', en: 'Executives, finance director, sales managers, data staff.' },
    pages: [
      P('', 'Bảng điều hành', 'Executive', 'Chỉ số chính của toàn công ty trên một màn hình.', 'The company\'s key figures on one screen.'),
      P('kpis', 'Chỉ số KPI', 'KPIs', 'Theo tháng: DIO, DSO, DPO, CCC, vòng quay tồn kho. Có <b>Xuất CSV</b>.', 'By month: DIO, DSO, DPO, CCC, inventory turnover. With <b>Export CSV</b>.'),
      P('explore', 'Phân tích sâu', 'Drill-down', 'Doanh thu theo vùng (Nam, Bắc, Trung), kênh, sản phẩm; bấm vào một phần để đi sâu.', 'Revenue by region (South, North, Central), channel, product; click a slice to go deeper.'),
      P('forecast', 'Dự báo & bất thường', 'Forecast', 'Xu hướng kèm chỉ số mùa vụ khi có đủ hai năm dữ liệu. Sai số kiểm chứng (MAPE) cho 3 tháng gần nhất cho biết mức tin cậy. Đánh dấu tháng bất thường bằng điểm Z.', 'Trend with seasonality when two years of data exist. The back-test error (MAPE) for the last 3 months shows reliability. Anomalous months are flagged by Z-score.'),
      P('risk', 'Rủi ro khách hàng', 'Customer risk', 'Ngày chưa đặt hàng, nguy cơ rời bỏ, dư nợ, mức dùng hạn mức, số ngày trễ trung bình.', 'Days since last order, churn risk, balance due, credit-limit use, average days late.'),
      P('etl', 'Luồng dữ liệu', 'Data pipeline', 'Dòng dữ liệu vào vùng đệm, được kiểm tra rồi nạp vào khối dữ liệu bán hàng. Dòng lỗi bị loại kèm lý do.', 'Data lands in a staging area, is validated, then loaded into the sales cube. Bad rows are rejected with a reason.')
    ],
    tips: { vi: ['Chỉ số KPI lấy từ dữ liệu các phân hệ khác, nên sai số liệu ở đó sẽ hiện ra ở đây.'], en: ['KPIs are derived from the other modules\' data, so errors there show up here.'] }
  });

  M.push({
    id: 'admin', color: '#212529', shot: 'admin',
    name: { vi: 'Quản trị', en: 'Administration' }, tag: { vi: 'Người dùng, tổ chức, vai trò, phân hệ, bảo mật, nhật ký', en: 'Users, organization, roles, modules, security, audit' },
    about: {
      vi: 'Dành cho <b>quản trị viên tổ chức</b>: mời và quản lý người dùng, cây phòng ban, ma trận quyền, bật/tắt phân hệ và suất dùng, gói và thanh toán, thông tin kinh doanh, tích hợp, bảo mật và nhật ký kiểm toán.',
      en: 'For the <b>organization admin</b>: invite and manage users, the department tree, the permission matrix, which modules and seats are on, plan and billing, business settings, integrations, security and the audit log.'
    },
    who: { vi: 'Quản trị viên tổ chức (org-admin).', en: 'Organization admins.' },
    pages: [
      P('', 'Quản trị', 'Overview', 'Người dùng đang hoạt động, lời mời chờ, tỷ lệ bật 2FA, suất dùng từng phân hệ.', 'Active users, pending invitations, 2FA rate, seat use per module.'),
      P('users', 'Người dùng', 'Users', 'Mời, sửa, đình chỉ, xoá, thao tác hàng loạt. Thống kê Đang hoạt động / Lời mời chờ / Bị khoá / Chưa bật 2FA và suất CRM đã dùng.', 'Invite, edit, suspend, delete, bulk actions. Counters Active / Pending invitations / Locked / Without 2FA and CRM seats used.'),
      P('users-server', 'Người dùng (máy chủ)', 'Users (server)', 'Tài khoản đăng nhập thật trên máy chủ ERP: mời, vai trò, khoá.', 'Real sign-in accounts on the ERP server: invite, roles, lock.', true),
      P('organization', 'Tổ chức', 'Organization', 'Cây phòng ban với người phụ trách và quân số; xem dạng <b>Cây</b> hoặc <b>Sơ đồ</b>, thu gọn tất cả.', 'The department tree with heads and headcount; view as <b>Tree</b> or <b>Chart</b>, collapse all.'),
      P('roles', 'Vai trò & quyền', 'Roles & permissions', 'Ma trận quyền theo phân hệ và tài nguyên; <b>So sánh</b> các vai trò. Mỗi vai trò có phạm vi dữ liệu (toàn công ty, nhóm, phòng ban, của mình).', 'The permission matrix by module and resource; <b>Compare</b> roles. Each role has a data scope (company, team, department, own).'),
      P('modules', 'Phân hệ & licence', 'Modules & licences', 'Phân hệ nào được bật, số suất đã dùng/mua, và ai có quyền.', 'Which modules are on, seats used/bought, and who has access.'),
      P('billing', 'Gói & thanh toán', 'Plan & billing', 'Gói hiện tại (Starter, Business, Enterprise), hoá đơn từ Vạn Vật Số, thanh toán bằng chuyển khoản (ảnh VietQR kèm nội dung) hoặc cổng thử nghiệm; thêm hoặc bớt suất và phân hệ.', 'Current plan (Starter, Business, Enterprise), invoices from Vạn Vật Số, payment by bank transfer (VietQR image with a reference) or a test gateway; add or remove seats and modules.'),
      P('business', 'Thông tin kinh doanh', 'Business info', 'Tiền tệ, VAT, ngưỡng chiết khấu, hiệu lực báo giá và các cấu hình nghiệp vụ dùng chung.', 'Currency, VAT, discount thresholds, quote validity and other shared business settings.'),
      P('integrations', 'Tích hợp', 'Integrations', 'Kết nối dịch vụ ngoài (nhắn tin, thanh toán, hoá đơn điện tử…).', 'Connections to outside services (messaging, payments, e-invoice…).'),
      P('security', 'Bảo mật', 'Security', 'Đăng nhập một lần (Google Workspace, Microsoft Entra ID, OIDC, SAML 2.0), chính sách MFA (không bắt buộc / bắt buộc với quản trị / tất cả), mật khẩu, phiên, danh sách IP.', 'Single sign-on (Google Workspace, Microsoft Entra ID, OIDC, SAML 2.0), MFA policy (optional / admins / everyone), password, sessions, IP list.'),
      P('audit', 'Nhật ký kiểm toán', 'Audit log', 'Ai làm gì, lên đối tượng nào, lúc nào; lọc Hôm nay / 7 ngày / 30 ngày / Tất cả; <b>Xuất CSV</b>.', 'Who did what to which object and when; filter Today / 7 days / 30 days / All; <b>Export CSV</b>.'),
      P('access', 'Rà soát quyền truy cập', 'Access review', 'Mỗi người có quyền làm gì (ví dụ “Tạo đơn bán và sửa bảng giá”), để rà soát định kỳ. Xuất CSV.', 'What each person may do (for example “Create sales orders and edit the price list”), for periodic review. CSV export.'),
      P('mdm', 'Chất lượng dữ liệu chủ', 'Master data quality', 'Phát hiện bản ghi trùng hoặc thiếu trong dữ liệu chủ (đối tác, sản phẩm…). Xuất CSV.', 'Finds duplicate or incomplete master records (partners, products…). CSV export.'),
      P('events', 'Nhật ký sự kiện', 'Event log', 'Mọi yêu cầu, đăng nhập, thay đổi dữ liệu, lượt mở/xuất và lỗi của tổ chức, ghi trên máy chủ và giữ 12 tháng. Lọc theo nhóm, mức độ, thời gian, từ khoá, mã yêu cầu; mở một dòng để xem giá trị <b>trước/sau</b> của thay đổi. Khung <b>Cảnh báo</b> báo đăng nhập sai nhiều lần, xoá hàng loạt, lỗi máy chủ tăng đột biến. <b>Xuất CSV</b>. Mật khẩu, mã xác thực không bao giờ được ghi; lương, tài khoản ngân hàng được che.', 'Every request, sign-in, data change, record opened or exported, and error of the organization, recorded on the server and kept 12 months. Filter by category, level, time, keyword and request id; open a row to see the <b>before/after</b> of a change. The <b>Alerts</b> box flags repeated failed sign-ins, bulk deletion and server error spikes. <b>Export CSV</b>. Passwords and verification codes are never recorded; salary and bank accounts are masked.', true),
    ],
    tasks: [
      { t: { vi: 'Mời một người dùng mới và cấp quyền', en: 'Invite a new user and grant access' }, s: { vi: ['Vào <b>Người dùng</b>, mời bằng email, chọn phòng ban.', 'Vào <b>Vai trò & quyền</b> để xem vai trò phù hợp, rồi gán vai trò cho từng phân hệ.', 'Kiểm tra <b>Phân hệ & licence</b> còn đủ suất.', 'Người được mời nhận lời mời và đăng nhập (theo chính sách MFA nếu có).'], en: ['Open <b>Users</b>, invite by email and pick a department.', 'Open <b>Roles & permissions</b> to choose a fitting role and assign it per module.', 'Check <b>Modules & licences</b> has free seats.', 'The invitee accepts and signs in (with MFA if required).'] } },
      { t: { vi: 'Bật xác thực hai lớp cho cả tổ chức', en: 'Require two-factor sign-in for everyone' }, s: { vi: ['Vào <b>Bảo mật</b>.', 'Ở chính sách MFA chọn “Bắt buộc với quản trị viên” hoặc “Bắt buộc với tất cả”.', 'Theo dõi tỷ lệ bật 2FA ở trang tổng quan.'], en: ['Open <b>Security</b>.', 'In the MFA policy choose “Required for admins” or “Required for everyone”.', 'Track the 2FA rate on the overview page.'] } },
      { t: { vi: 'Rà soát quyền định kỳ', en: 'Run a periodic access review' }, s: { vi: ['Mở <b>Rà soát quyền truy cập</b> và xuất CSV.', 'Đối chiếu từng người với chức danh; thu hẹp quyền thừa ở <b>Vai trò & quyền</b>.', 'Mọi thay đổi nằm trong <b>Nhật ký kiểm toán</b>.'], en: ['Open <b>Access review</b> and export the CSV.', 'Compare each person with their job; narrow excess rights in <b>Roles & permissions</b>.', 'Every change is in the <b>Audit log</b>.'] } }
    ],
    extra: [{ f: 'admin-roles', c: { vi: 'Ma trận vai trò & quyền', en: 'Roles & permissions matrix' } }]
  });

  M.push({
    id: 'portal', color: '#0b7285', shot: 'portal',
    name: { vi: 'Portal VVS', en: 'VVS Portal' }, tag: { vi: 'Dành cho nhân sự Vạn Vật Số: tổ chức, gói, thu phí, licence', en: 'For Vạn Vật Số staff: organizations, plans, billing, licences' },
    about: {
      vi: 'Portal là bảng điều khiển của <b>nhà cung cấp nền tảng</b> (chỉ nhân sự Vạn Vật Số: owner, billing, support). Quản lý các tổ chức khách hàng, bảng giá theo gói × phân hệ, subscription, hoá đơn VVS, licence on-premise, nhân sự vận hành, tác vụ hệ thống và nhật ký vận hành.',
      en: 'The Portal is the <b>platform provider\'s</b> console (Vạn Vật Số staff only: owner, billing, support). It manages customer organizations, the price book by plan × module, subscriptions, VVS invoices, on-premise licences, operator staff, system jobs and the operations audit.'
    },
    who: { vi: 'Nhân sự VVS có vai trò owner, billing hoặc support. Tổ chức khách hàng không thấy phân hệ này.', en: 'VVS staff with the owner, billing or support role. Customer organizations never see this module.' },
    pages: [
      P('', 'Tổng quan', 'Overview', 'Hoá đơn cần chú ý, subscription, tình trạng hệ thống.', 'Invoices needing attention, subscriptions, system status.'),
      P('tenants', 'Tổ chức', 'Organizations', 'Mọi tổ chức khách hàng: Tất cả / Đang hoạt động / Dùng thử / Bị khoá, kèm gói và số suất. <b>Tổ chức mới</b>, <b>Xuất CSV</b>. Mở một tổ chức để bật phân hệ, cấp suất hoặc mở phiên hỗ trợ.', 'All customer organizations: All / Active / Trial / Suspended with plan and seats. <b>New organization</b>, <b>Export CSV</b>. Open one to enable modules, grant seats or start a support session.'),
      P('plans', 'Gói & giá', 'Plans & prices', 'Bảng giá theo gói × phân hệ (VND/suất/tháng, trước VAT 10%); trả theo năm = giá 10 tháng; <b>Mã mới</b> tạo mã giảm giá.', 'The price book by plan × module (VND/seat/month, before 10% VAT); yearly = 10 months\' price; <b>New code</b> creates a discount code.'),
      P('subscriptions', 'Subscription', 'Subscriptions', 'Ba tab: <b>Subscription</b> (trial, active, past_due, suspended), <b>Yêu cầu</b> (tổ chức xin thêm suất/phân hệ), <b>Thay đổi seat</b>. Thêm giữa kỳ tính theo ngày còn lại; bớt tính từ kỳ sau.', 'Three tabs: <b>Subscriptions</b> (trial, active, past_due, suspended), <b>Requests</b> (organizations asking for seats/modules), <b>Seat changes</b>. Mid-period additions are prorated by days left; reductions apply from the next period.'),
      P('invoices', 'Hoá đơn', 'Invoices', 'Hoá đơn VVS gửi tổ chức: số <code>VVS-năm-00001</code>, hạn 14 ngày, nhắc khi trễ 3, 7, 14 ngày. Lọc Nháp / Đã phát hành / Quá hạn / Đã trả. <b>Hoá đơn mới</b>, <b>Xuất CSV</b>, ghi nhận thanh toán.', 'VVS invoices to organizations: number <code>VVS-year-00001</code>, due in 14 days, reminders at 3, 7, 14 days late. Filter Draft / Issued / Overdue / Paid. <b>New invoice</b>, <b>Export CSV</b>, record payment.'),
      P('licences', 'Licence on-premise', 'On-premise licences', '<b>Cấp licence</b>, <b>Tải .lic</b>, <b>Gia hạn</b>, <b>Thu hồi</b> cho khách cài tại chỗ.', '<b>Issue licence</b>, <b>Download .lic</b>, <b>Renew</b>, <b>Revoke</b> for customers who install on their own servers.'),
      P('staff', 'Nhân sự VVS', 'VVS staff', 'Người vận hành nền tảng và vai trò (owner, support, billing). <b>Thêm người vận hành</b>.', 'Platform operators and their roles (owner, support, billing). <b>Add operator</b>.'),
      P('system', 'Hệ thống', 'System', 'Ngày tính phí và các tác vụ nền. Nút <b>+7d / +14d / +30d</b> đẩy đồng hồ demo; <b>Chạy job</b> chạy ngay tác vụ tính phí, nhắc nợ.', 'The billing date and background jobs. The <b>+7d / +14d / +30d</b> buttons advance the demo clock; <b>Run job</b> runs billing and dunning at once.'),
      P('reports', 'Báo cáo doanh thu', 'Revenue reports', 'Doanh thu theo tháng, tổ chức, gói; công nợ và các tổ chức sắp hết hạn dùng thử.', 'Revenue by month, organization and plan; receivables and trials about to end.'),
      P('audit', 'Nhật ký vận hành', 'Operations audit', 'Mọi thao tác của nhân sự VVS, lọc Tổ chức / Thu phí / Nhân sự / Job. Phiên hỗ trợ có lý do và thời hạn, được ghi lại.', 'Every action by VVS staff, filtered Organizations / Billing / Staff / Jobs. Support sessions carry a reason and an end time and are recorded.')
    ],
    tasks: [
      { t: { vi: 'Tạo tổ chức mới và đưa vào thu phí', en: 'Onboard an organization and start billing' }, s: { vi: ['Vào <b>Tổ chức</b>, bấm <b>Tổ chức mới</b>, chọn gói và phân hệ.', 'Tổ chức bắt đầu dùng thử 30 ngày; hệ thống nhắc trước 7 và 1 ngày khi sắp hết.', 'Hết dùng thử hoặc khi chuyển sang trả phí, subscription thành <b>active</b> và hoá đơn kỳ đầu được phát hành.', 'Ghi nhận thanh toán khi nhận chuyển khoản.'], en: ['Open <b>Organizations</b>, press <b>New organization</b>, pick a plan and modules.', 'The organization starts a 30-day trial; reminders go out 7 and 1 days before it ends.', 'At the end of the trial or when switching to paid, the subscription becomes <b>active</b> and the first invoice is issued.', 'Record the payment when the transfer arrives.'] } },
      { t: { vi: 'Hỗ trợ khách bằng phiên hỗ trợ', en: 'Support a customer with a support session' }, s: { vi: ['Mở tổ chức cần hỗ trợ và chọn mở phiên hỗ trợ.', 'Nhập <b>lý do</b> (ví dụ số ticket) và <b>thời hạn</b>.', 'Làm việc trong tổ chức với quyền quản trị; mọi thao tác được ghi vào nhật ký vận hành.'], en: ['Open the organization to support and start a support session.', 'Enter a <b>reason</b> (for example a ticket number) and a <b>duration</b>.', 'Work inside the organization with admin rights; every action is recorded in the operations audit.'] } },
      { t: { vi: 'Xử lý tổ chức nợ quá hạn', en: 'Handle an organization that is overdue' }, s: { vi: ['Trễ 30 ngày, tổ chức chỉ được xem và xuất dữ liệu (vẫn đăng nhập và thanh toán được).', 'Khi trả xong, tổ chức tự mở lại.', 'Cần nới, VVS có thể <b>gia hạn thêm 7 ngày</b>.'], en: ['At 30 days late the organization can only view and export data (it can still sign in and pay).', 'Once paid, it reopens automatically.', 'To give slack, VVS can grant a <b>7-day extension</b>.'] } }
    ],
    extra: [{ f: 'portal-tenants', c: { vi: 'Danh sách tổ chức', en: 'Organization list' } }]
  });
})();
