/* Vạn Vật Số ERP user guide: shared text (UI strings, getting started, cross-module flows, FAQ). VI + EN. */
window.GUIDE = {
  demoUrl: 'https://sub-erp.vanvatso.vn/',
  modules: [],
  ui: {
    docs: { vi: 'Hướng dẫn sử dụng', en: 'User guide' },
    search: { vi: 'Tìm phân hệ, trang, chức năng…', en: 'Search modules, pages, features…' },
    language: { vi: 'Ngôn ngữ', en: 'Language' },
    theme: { vi: 'Đổi giao diện sáng/tối', en: 'Switch light/dark theme' },
    top: { vi: 'Lên đầu trang', en: 'Back to top' },
    menu: { vi: 'Mục lục', en: 'Contents' },
    heroEyebrow: { vi: 'Tài liệu cho người dùng cuối', en: 'For everyday users' },
    heroTitle: { vi: 'Hướng dẫn sử dụng Vạn Vật Số ERP', en: 'Vạn Vật Số ERP user guide' },
    heroText: {
      vi: 'Một nơi để làm quen với toàn bộ 19 phân hệ: từ đăng nhập, bán hàng, kế toán, kho, mua hàng, sản xuất đến quản trị. Mỗi phân hệ có ảnh màn hình, mô tả từng trang và các việc thường làm theo từng bước.',
      en: 'One place to learn all 19 modules, from signing in, sales, accounting, stock and purchasing to production and administration. Every module has a screenshot, a description of each page and step-by-step common tasks.'
    },
    openDemo: { vi: 'Mở bản demo', en: 'Open the demo' },
    startHere: { vi: 'Bắt đầu từ đây', en: 'Start here' },
    statModules: { vi: 'phân hệ', en: 'modules' },
    statPages: { vi: 'trang được mô tả', en: 'pages described' },
    statLangs: { vi: 'ngôn ngữ', en: 'languages' },
    startTitle: { vi: 'Bắt đầu', en: 'Getting started' },
    startLead: { vi: 'Những điều dùng chung cho mọi phân hệ. Đọc phần này một lần là đủ.', en: 'What every module has in common. Read this once and you are set.' },
    overviewTitle: { vi: 'Các phân hệ', en: 'Modules' },
    overviewLead: { vi: 'Chọn một phân hệ để xem chi tiết. Các phân hệ cùng dùng một khung giao diện, một hệ thống quyền và một bộ số chứng từ.', en: 'Pick a module for details. All modules share one layout, one permission system and one set of document numbers.' },
    pagesTitle: { vi: 'Các trang trong phân hệ', en: 'Pages in this module' },
    page: { vi: 'Trang', en: 'Page' },
    does: { vi: 'Dùng để làm gì', en: 'What it is for' },
    tasksTitle: { vi: 'Việc thường làm', en: 'Common tasks' },
    who: { vi: 'Ai dùng', en: 'Who uses it' },
    shotCap: { vi: 'màn hình tổng quan', en: 'overview screen' },
    needServer: { vi: 'Cần kết nối máy chủ', en: 'Needs the ERP server' },
    flowsTitle: { vi: 'Luồng nghiệp vụ xuyên phân hệ', en: 'End-to-end flows across modules' },
    flowsLead: { vi: 'Dữ liệu đi từ phân hệ này sang phân hệ khác. Biết đường đi giúp bạn tìm đúng chỗ khi cần sửa hoặc tra cứu.', en: 'Data moves from one module to the next. Knowing the route helps you find the right place to fix or look something up.' },
    faqTitle: { vi: 'Câu hỏi thường gặp', en: 'Frequently asked questions' },
    noResult: { vi: 'Không tìm thấy nội dung phù hợp.', en: 'Nothing matches your search.' },
    tocStart: { vi: 'Bắt đầu', en: 'Start' },
    tocMore: { vi: 'Thêm', en: 'More' },
    footer: {
      vi: 'Tài liệu cho bản Vạn Vật Số ERP hiện tại. Ngày trong bản demo luôn là Thứ Hai 23/11/2026. Ảnh chụp từ bản demo; giao diện thật có thể khác đôi chút theo vai trò và gói đang dùng.',
      en: 'Written for the current Vạn Vật Số ERP. In the demo, today is always Monday 23 Nov 2026. Screenshots come from the demo; your screens may differ slightly by role and plan.'
    }
  },

  groups: [
    { t: { vi: 'Kinh doanh', en: 'Sales & customers' }, mods: ['crm', 'sales', 'marketing', 'service'] },
    { t: { vi: 'Tài chính & tài sản', en: 'Finance & assets' }, mods: ['finance', 'controlling', 'assets'] },
    { t: { vi: 'Chuỗi cung ứng & sản xuất', en: 'Supply chain & production' }, mods: ['inventory', 'procurement', 'logistics', 'production', 'quality', 'maintenance'] },
    { t: { vi: 'Con người, dự án, tài liệu', en: 'People, projects, documents' }, mods: ['hr', 'projects', 'docs'] },
    { t: { vi: 'Phân tích', en: 'Analytics' }, mods: ['insight'] },
    { t: { vi: 'Quản trị & nền tảng', en: 'Administration & platform' }, mods: ['admin', 'portal'] }
  ],

  start: [
    {
      t: { vi: '1. Đăng nhập và chọn tổ chức', en: '1. Sign in and choose your organization' },
      b: {
        vi: '<img src="img/login-vi.jpg" alt="" style="width:100%;border-radius:12px;border:1px solid var(--line);margin:6px 0 10px"><ol><li>Mở địa chỉ ERP của công ty. Màn hình đăng nhập có <b>danh sách tổ chức ở bên trái</b> và khung đăng nhập ở bên phải.</li><li>Chọn tổ chức của bạn. Mỗi người chỉ thuộc một tổ chức; dữ liệu của tổ chức khác hoàn toàn không hiển thị.</li><li>Nhập <b>tên đăng nhập hoặc email</b> và <b>mật khẩu</b>, rồi bấm <b>Sign in</b>. Mật khẩu do quản trị tổ chức cấp. Nếu quên, bấm <b>Forgot password?</b>.</li><li>Nếu tổ chức bật <b>xác thực hai lớp (MFA)</b>, nhập thêm mã khi được hỏi. Chính sách MFA có thể là tắt, chỉ quản trị viên, hoặc tất cả mọi người.</li></ol><div class="note">Tổ chức có nhãn <b>Trial</b> là đang dùng thử 30 ngày. Tổ chức <b>Suspended</b> (bị khoá) chỉ được xem và xuất dữ liệu cho đến khi thanh toán xong. Nút đăng nhập bằng Google và Microsoft hiện ghi “coming soon”.</div>',
        en: '<img src="img/login-en.jpg" alt="" style="width:100%;border-radius:12px;border:1px solid var(--line);margin:6px 0 10px"><ol><li>Open your company\'s ERP address. The sign-in screen has the <b>organization list on the left</b> and the form on the right.</li><li>Pick your organization. Each person belongs to one organization; other organizations\' data is never shown.</li><li>Enter your <b>username or email</b> and <b>password</b>, then press <b>Sign in</b>. Your organization admin issues the password. If you forgot it, press <b>Forgot password?</b>.</li><li>If your organization enforces <b>two-factor authentication (MFA)</b>, enter the code when asked. The policy can be off, admins only, or everyone.</li></ol><div class="note">An organization tagged <b>Trial</b> is on a 30-day trial. A <b>Suspended</b> organization can only view and export data until the bill is paid. The Google and Microsoft buttons currently read “coming soon”.</div>'
      }
    },
    {
      t: { vi: '2. Làm quen với giao diện', en: '2. Find your way around' },
      b: {
        vi: '<ul><li><b>Trang chủ (Home):</b> hiện “Các ứng dụng của bạn” và những việc đang chờ bạn (ví dụ yêu cầu cần duyệt). Chỉ thấy các phân hệ mà tổ chức đã mua và bạn có quyền.</li><li><b>Chuyển phân hệ:</b> bấm nút lưới (chín ô) ở góc trên bên trái, hoặc bấm tên phân hệ ở đầu thanh bên.</li><li><b>Thanh bên trái:</b> các trang của phân hệ. Số trong vòng tròn là việc đang chờ (đơn nháp, phiếu giao cần xuất…).</li><li><b>Ô tìm kiếm</b> ở thanh trên tìm trong phạm vi phân hệ đang mở. Trong CRM có thể bấm <kbd>⌘K</kbd> hoặc <kbd>Ctrl</kbd>+<kbd>K</kbd>.</li><li><b>Chuông thông báo:</b> việc được giao, yêu cầu duyệt, nhắc hết hạn. Chấm cam là có thông báo mới.</li><li><b>Tài khoản:</b> bấm tên của bạn ở góc dưới thanh bên để vào hồ sơ, đổi ngôn ngữ hoặc đăng xuất.</li><li><b>Điện thoại:</b> mọi màn hình dùng được từ 390 px; thanh bên thu lại thành menu.</li></ul>',
        en: '<ul><li><b>Home:</b> shows “Your apps” and what needs you (for example approvals). You only see modules your organization bought and you may use.</li><li><b>Switching modules:</b> press the grid button (nine squares) at the top left, or the module name at the top of the sidebar.</li><li><b>Left sidebar:</b> the module\'s pages. A number in a circle means pending work (draft orders, deliveries to ship…).</li><li><b>The search box</b> in the top bar searches inside the open module. In CRM you can press <kbd>⌘K</kbd> or <kbd>Ctrl</kbd>+<kbd>K</kbd>.</li><li><b>Bell:</b> assigned work, approval requests, expiry reminders. An orange dot means something new.</li><li><b>Account:</b> press your name at the bottom of the sidebar for your profile, language and sign-out.</li><li><b>Phone:</b> every screen works from 390 px wide; the sidebar folds into a menu.</li></ul>'
      }
    },
    {
      t: { vi: '3. Đổi ngôn ngữ của ứng dụng', en: '3. Change the app language' },
      b: {
        vi: '<img src="img/account-vi.jpg" alt="" style="width:100%;border-radius:12px;border:1px solid var(--line);margin:6px 0 10px"><p>Giao diện ERP có tiếng Anh, tiếng Việt và tiếng Trung. Mặc định là tiếng Anh.</p><ol><li>Bấm tên bạn ở góc dưới thanh bên để mở <b>Tài khoản</b>.</li><li>Vào mục <b>Tuỳ chọn</b>: chọn ngôn ngữ ở ô “Ngôn ngữ”, và chọn <b>Sáng, Tối hoặc Theo hệ thống</b> ở mục “Giao diện”.</li><li>Toàn bộ menu, bảng, nút và định dạng ngày/tiền đổi ngay. Lựa chọn được nhớ theo trình duyệt này.</li><li>Ở chân thanh bên còn có <b>nút mặt trời/mặt trăng</b> để đổi sáng/tối nhanh bất cứ lúc nào.</li></ol><div class="note">Trang tài liệu này cũng có <b>nút đổi ngôn ngữ riêng</b> (cờ ở góc trên bên phải) và <b>nút sáng/tối</b>. Giao diện tiếng Trung của ứng dụng hiện phủ phần khung (trang chủ, đăng nhập, điều hướng, từ chung); các phân hệ chưa dịch sẽ hiện tiếng Anh.</div>',
        en: '<img src="img/account-en.jpg" alt="" style="width:100%;border-radius:12px;border:1px solid var(--line);margin:6px 0 10px"><p>The ERP is available in English, Vietnamese and Chinese. English is the default.</p><ol><li>Press your name at the bottom of the sidebar to open <b>Account</b>.</li><li>Open <b>Preferences</b>: pick a language under “Language”, and <b>Light, Dark or Match system</b> under “Appearance”.</li><li>Every menu, table, button and the date/money formats switch at once. The choice is remembered per browser.</li><li>The sidebar footer also has a <b>sun/moon button</b> for a quick light/dark switch anywhere.</li></ol><div class="note">This guide has its <b>own language switch</b> (the flag at the top right) and a <b>light/dark toggle</b> too. The Chinese interface of the app currently covers the shell (home, sign-in, navigation, common words); modules not translated yet show English.</div>'
      }
    },
    {
      t: { vi: '4. Vai trò, quyền và phạm vi dữ liệu', en: '4. Roles, permissions and data scope' },
      b: {
        vi: '<ul><li>Quyền được cấp theo <b>phân hệ → tài nguyên → hành động</b> (xem, tạo, sửa, xoá, duyệt, xuất). Nút nào bạn không có quyền sẽ bị ẩn.</li><li><b>Phạm vi dữ liệu</b> của vai trò: <code>all</code> toàn công ty · <code>team</code> nhóm bạn quản lý · <code>department</code> phòng ban · <code>own</code> chỉ của bạn.</li><li>Nếu mở một trang và thấy <b>“Bạn không có quyền vào trang này”</b>, vai trò của bạn không gồm trang đó. Bấm “Đến Tổng quan” và nhờ quản trị viên tổ chức cấp quyền (xem phân hệ Quản trị → Vai trò & quyền).</li><li>Người tạo chứng từ <b>không tự duyệt</b> chứng từ của chính mình (đơn mua, đề nghị thanh lý, bảng giờ…).</li></ul>',
        en: '<ul><li>Permissions are granted per <b>module → resource → action</b> (view, create, edit, delete, approve, export). Buttons you may not use are hidden.</li><li>A role\'s <b>data scope</b>: <code>all</code> whole company · <code>team</code> people you manage · <code>department</code> your department · <code>own</code> only your records.</li><li>If a page says <b>“You don’t have access to this page”</b>, your role does not include it. Press “Go to Overview” and ask your organization admin (see Administration → Roles & permissions).</li><li>Whoever creates a document <b>cannot approve it</b> themselves (purchase orders, disposal requests, timesheets…).</li></ul>'
      }
    },
    {
      t: { vi: '5. Phê duyệt và thông báo', en: '5. Approvals and notifications' },
      b: {
        vi: '<ul><li>Mọi yêu cầu cần duyệt (nghỉ phép, đơn mua vượt ngưỡng, giảm giá, bảng lương, bảng giờ, tài liệu, đề nghị cấp tài sản, thanh lý) đi vào <b>hộp phê duyệt chung</b>. Hộp này hiện ở Trang chủ và trong từng phân hệ.</li><li>Chỉ người có quyền <b>duyệt</b> và thuộc danh sách người duyệt mới quyết định được. Quyết định gửi lại cho phân hệ gốc để cập nhật chứng từ.</li><li>Người gửi có thể <b>rút</b> yêu cầu khi chưa có quyết định. Bị từ chối thì chứng từ trở về nháp để sửa.</li><li>Mọi thay đổi được ghi vào <b>Nhật ký kiểm toán</b> (người, hành động, đối tượng, thời điểm); quản trị viên xuất CSV ở Quản trị → Nhật ký kiểm toán.</li></ul>',
        en: '<ul><li>Every request that needs a decision (leave, purchase orders over the limit, discounts, payroll, timesheets, documents, asset requests, disposals) goes into the <b>shared approvals inbox</b>, shown on Home and inside each module.</li><li>Only someone with the <b>approve</b> right who is on the approver list can decide. The decision returns to the source module, which updates the document.</li><li>The sender can <b>withdraw</b> a request before it is decided. If rejected, the document returns to draft for editing.</li><li>Every change is written to the <b>audit log</b> (who, what, on which object, when); admins export it as CSV under Administration → Audit log.</li></ul>'
      }
    },
    {
      t: { vi: '6. Số chứng từ, tiền tệ, thuế và ngày', en: '6. Document numbers, currency, tax and dates' },
      b: {
        vi: '<ul><li><b>Số chứng từ</b> tự sinh: tiền tố + năm + số thứ tự, ví dụ <code>DH-2026-0004</code> (đơn bán), <code>HD-2026-0002</code> (hoá đơn), <code>PT-</code> (phiếu thu), <code>PC-</code> (phiếu chi), <code>PO-</code> (đơn mua), <code>GR-</code>/<code>GI-</code>/<code>GT-</code> (nhập/xuất/chuyển kho), <code>TL-</code> (tài liệu), <code>TS-</code> (tài sản). Mỗi tổ chức có bộ đếm riêng. Hoá đơn nháp chưa có số.</li><li><b>Tiền tệ</b> theo tổ chức (VND hoặc USD). VND không có phần lẻ; USD hiện hai số lẻ khi cần.</li><li><b>VAT</b> theo từng sản phẩm: miễn thuế, 0%, 5%, 8%, 10%. Chiết khấu dòng được trừ trước VAT; tổng hợp theo thuế suất.</li><li><b>Ngày:</b> bản demo luôn coi “hôm nay” là <b>Thứ Hai 23/11/2026</b>, nên số liệu quá hạn, công nợ và nghỉ phép tính theo ngày đó.</li><li><b>Xuất CSV:</b> hầu hết bảng có nút <b>Xuất CSV</b> (nếu bạn có quyền xuất) để mở bằng Excel.</li></ul>',
        en: '<ul><li><b>Document numbers</b> are automatic: prefix + year + sequence, for example <code>DH-2026-0004</code> (sales order), <code>HD-2026-0002</code> (invoice), <code>PT-</code> (receipt), <code>PC-</code> (payment out), <code>PO-</code> (purchase order), <code>GR-</code>/<code>GI-</code>/<code>GT-</code> (stock in/out/transfer), <code>TL-</code> (document), <code>TS-</code> (asset). Each organization has its own counters. Draft invoices have no number yet.</li><li><b>Currency</b> follows the organization (VND or USD). VND has no decimals; USD shows two decimals where needed.</li><li><b>VAT</b> is per product: exempt, 0%, 5%, 8%, 10%. Line discounts come off before VAT; totals are grouped by rate.</li><li><b>Dates:</b> the demo always treats “today” as <b>Monday 23 Nov 2026</b>, so overdue, receivables and leave are computed from that day.</li><li><b>CSV export:</b> most tables have an <b>Export CSV</b> button (if you may export) for Excel.</li></ul>'
      }
    },
    {
      t: { vi: '7. Dùng bản demo an toàn', en: '7. Using the demo safely' },
      b: {
        vi: '<ul><li>Tổ chức <b>Vạn Vật Số</b> kết nối máy chủ thật: dữ liệu lưu trong cơ sở dữ liệu, nhiều người dùng chung. Các tổ chức demo khác lưu dữ liệu ngay trong trình duyệt của bạn (xoá dữ liệu trình duyệt là mất).</li><li>Mọi tài khoản demo của một tổ chức dùng <b>chung một mật khẩu demo</b>; hãy xin mật khẩu từ người quản trị bản demo, không chia sẻ công khai.</li><li>Đừng nhập dữ liệu thật của khách hàng vào bản demo.</li></ul>',
        en: '<ul><li>The <b>Vạn Vật Số</b> organization is connected to the real server: data is stored in the database and shared by many users. The other demo organizations keep their data inside your own browser (clearing browser data erases it).</li><li>All demo accounts of an organization share <b>one demo password</b>; ask the demo administrator for it and do not share it publicly.</li><li>Never enter real customer data into the demo.</li></ul>'
      }
    }
  ],

  flows: [
    {
      t: { vi: 'Từ báo giá đến thu tiền (CRM → Bán hàng → Kho → Tài chính)', en: 'Quote to cash (CRM → Sales → Inventory → Finance)' },
      s: {
        vi: ['<b>CRM:</b> tạo deal, lập báo giá (VAT, đa tiền tệ). Chiết khấu vượt ngưỡng cần duyệt.', 'Deal <b>thắng</b> hoặc báo giá <b>được chấp nhận</b> thì hiện ở Bán hàng để tạo <b>đơn bán</b> (DH-).', 'Đơn <b>xác nhận</b> rồi tạo các <b>phiếu giao</b> (GH-). Giao đủ thì đơn chuyển “Đã giao”.', '<b>Kho:</b> đơn giao đủ tự xuất kho đúng một lần cho mỗi đơn, trừ tồn của kho mặc định.', '<b>Tài chính:</b> từ đơn đã giao, phát hành <b>hoá đơn</b> (HD-). Ghi <b>thu tiền</b> (PT-) cho từng đợt.', '<b>CRM:</b> hoa hồng tính trên số <b>tiền thực thu</b> (phần chưa VAT), không tính trên hoá đơn.', 'Hoá đơn quá hạn hiện ở <b>Công nợ phải thu</b> theo tuổi nợ.'],
        en: ['<b>CRM:</b> create a deal and a quote (VAT, multi-currency). Discounts above the limit need approval.', 'A deal that is <b>won</b> or a quote that is <b>accepted</b> appears in Sales so you can create a <b>sales order</b> (DH-).', '<b>Confirm</b> the order, then create <b>deliveries</b> (GH-). When fully delivered the order becomes “Delivered”.', '<b>Inventory:</b> a fully delivered order issues stock exactly once, from the default warehouse.', '<b>Finance:</b> from a delivered order, issue an <b>invoice</b> (HD-). Record <b>receipts</b> (PT-) for each payment.', '<b>CRM:</b> commission is computed on <b>cash actually received</b> (excluding VAT), not on invoices.', 'Overdue invoices appear in <b>Receivables</b> by age.']
      }
    },
    {
      t: { vi: 'Từ yêu cầu mua đến chi tiền (Mua hàng → Kho → Tài chính)', en: 'Procure to pay (Procurement → Inventory → Finance)' },
      s: {
        vi: ['<b>Yêu cầu mua</b> (PR-): ai có quyền cũng tạo được; luôn cần người có quyền duyệt.', 'Yêu cầu đã duyệt chuyển thành <b>đơn mua</b> (PO-). Nếu tổng (gồm VAT) ≥ ngưỡng duyệt thì chờ duyệt, dưới ngưỡng thì tự duyệt.', 'Gửi nhà cung cấp, rồi <b>nhận hàng</b> một phần hoặc đủ. Không nhận vượt số còn lại.', 'Dòng hàng kho tạo <b>phiếu nhập GR-</b> trong Kho và cập nhật giá vốn bình quân.', '<b>Hoá đơn mua</b> (HDM-) đối chiếu 3 chiều (đơn – nhận – hoá đơn); đơn giá lệch PO sẽ cảnh báo và ghi audit.', 'Hoá đơn mua sang <b>Công nợ phải trả</b> ở Tài chính để chi tiền (PC-). Số đã trả báo ngược về Mua hàng.'],
        en: ['A <b>purchase request</b> (PR-): anyone with the right can create one; it always needs an approver.', 'An approved request becomes a <b>purchase order</b> (PO-). If the total (with VAT) is ≥ the approval limit it waits for approval, below the limit it auto-approves.', 'Send to the vendor, then <b>receive</b> goods partly or fully. You cannot receive more than what is left.', 'Stock lines create a <b>goods receipt GR-</b> in Inventory and update the average cost.', 'The <b>vendor bill</b> (HDM-) is matched three ways (order – receipt – bill); a price different from the PO raises a warning and an audit entry.', 'The bill moves to <b>Payables</b> in Finance to be paid (PC-). The paid amount flows back to Procurement.']
      }
    },
    {
      t: { vi: 'Từ lệnh sản xuất đến sổ cái (Sản xuất → Chất lượng → Tài chính)', en: 'Make to ledger (Production → Quality → Finance)' },
      s: {
        vi: ['<b>Vật tư & BOM:</b> khai báo định mức; <b>Routing:</b> khai báo trạm máy và công đoạn.', '<b>Hoạch định MRP:</b> nhu cầu từ đơn bán và dự báo, trừ tồn kho, hàng đang về và tồn an toàn, cho ra đề xuất lệnh.', '<b>Lệnh sản xuất</b>: dự kiến → đã phát lệnh → đang chạy → hoàn thành.', '<b>Xưởng (MES):</b> xác nhận công đoạn, sản lượng, thời gian, dừng máy.', '<b>Chất lượng:</b> kiểm tra theo AQL; lô không đạt mở NCR và CAPA.', 'Lệnh <b>hoàn thành</b> được <b>ghi sổ</b> (chỉ người có quyền quản lý Tài chính): nợ 154/có 152 vật tư, nợ 154/có 3388 chi phí chuyển đổi, nợ 155/có 154 thành phẩm theo giá chuẩn, chênh lệch vào 632 hoặc ngược lại. Mỗi lệnh chỉ ghi sổ một lần; có thể đảo bút toán.'],
        en: ['<b>Items & BOM:</b> define the bill of materials; <b>Routing:</b> define work centres and operations.', '<b>MRP planning:</b> demand from sales orders and forecast, minus stock, incoming goods and safety stock, yields suggested orders.', '<b>Production order:</b> planned → released → running → done.', '<b>Shop floor (MES):</b> confirm operations, output, time and downtime.', '<b>Quality:</b> inspect by AQL; a failed lot opens an NCR and CAPA.', 'A <b>done</b> order can be <b>posted</b> (finance managers only): Dr 154/Cr 152 materials, Dr 154/Cr 3388 conversion, Dr 155/Cr 154 finished goods at standard, variance to 632 or the reverse. Each order posts once; the entry can be reversed.']
      }
    },
    {
      t: { vi: 'Từ tuyển dụng đến trả lương (Nhân sự → Tài chính)', en: 'Hire to pay (HR → Finance)' },
      s: {
        vi: ['Hồ sơ nhân viên lấy từ danh bạ chung; <b>Nhân sự</b> bổ sung lương, phụ cấp, hợp đồng, người phụ thuộc, tài khoản ngân hàng.', 'Nhân viên <b>xin nghỉ phép</b>; quản lý trực tiếp và HR duyệt qua hộp phê duyệt.', '<b>Chấm công</b> check-in/check-out hằng ngày (sau 09:00 là đi muộn).', '<b>Bảng lương tháng</b>: nháp → gửi duyệt (giám đốc) → đã chi trả. BHXH 8%, BHYT 1,5%, BHTN 1%; thuế TNCN luỹ tiến 5 bậc; giảm trừ bản thân 15,5 triệu, người phụ thuộc 6,2 triệu.', 'Nhân viên xem và in <b>phiếu lương</b> của mình.', 'Khi nhân viên nghỉ việc, <b>Tài sản</b> báo người đang giữ thiết bị để thu hồi.'],
        en: ['Employee records come from the shared directory; <b>HR</b> adds salary, allowances, contract, dependants and bank account.', 'Employees <b>request leave</b>; the line manager and HR approve in the approvals inbox.', 'Daily <b>attendance</b> check-in/check-out (after 09:00 is late).', 'The <b>monthly payroll</b>: draft → submitted for approval (director) → paid. Employee social insurance 8%, health 1.5%, unemployment 1%; five-bracket progressive personal income tax; personal deduction 15.5 million, 6.2 million per dependant.', 'Employees see and print their own <b>payslip</b>.', 'When someone leaves, <b>Assets</b> flags the equipment they hold so it can be returned.']
      }
    },
    {
      t: { vi: 'Từ sự cố đến sửa xong (Dịch vụ → Bảo trì → Kho)', en: 'Issue to fixed (Service → Maintenance → Inventory)' },
      s: {
        vi: ['Khách báo sự cố: mở <b>phiếu dịch vụ</b> theo số serial; diện bảo hành và hạn SLA lấy từ thiết bị đã bán.', 'Điều <b>kỹ thuật viên và xe</b> theo kỹ năng và khoảng cách; xe có sẵn phụ tùng.', 'Kỹ thuật viên xử lý, khách ký xác nhận; phiếu đóng.', 'Với máy trong nhà máy: cảm biến IoT vượt ngưỡng tự mở <b>lệnh bảo trì</b>; kế hoạch định kỳ cũng sinh lệnh.', 'Theo dõi MTBF, MTTR, tính sẵn sàng và chi phí bảo trì ở trang <b>Độ tin cậy</b>.'],
        en: ['A customer reports an issue: open a <b>service ticket</b> by serial number; warranty cover and the SLA deadline come from the installed base.', 'Dispatch a <b>technician and van</b> by skill and distance; vans carry spare parts.', 'The technician fixes it, the customer signs; the ticket closes.', 'For plant machines: an IoT sensor over its threshold opens a <b>maintenance work order</b> automatically; preventive plans also create orders.', 'Track MTBF, MTTR, availability and maintenance cost on the <b>Reliability</b> page.']
      }
    }
  ],

  faq: [
    { q: { vi: 'Tôi không thấy một phân hệ hoặc một trang nào đó?', en: 'I cannot see a module or a page?' }, a: { vi: 'Có hai lý do: tổ chức chưa mua/bật phân hệ đó (quản trị viên vào Quản trị → Phân hệ & licence), hoặc vai trò của bạn không có quyền. Nhờ quản trị viên tổ chức kiểm tra ở Quản trị → Vai trò & quyền.', en: 'Two reasons: your organization has not bought or enabled the module (an admin checks Administration → Modules & licences), or your role lacks the right. Ask your organization admin to check Administration → Roles & permissions.' } },
    { q: { vi: 'Sao có trang ghi “Cần kết nối máy chủ”?', en: 'Why do some pages say “Needs the ERP server”?' }, a: { vi: 'Sổ cái kế toán, thuế, đối tác/sản phẩm dùng chung, hoá đơn điện tử… lưu trên máy chủ ERP. Chúng chỉ có với tổ chức đã kết nối máy chủ (ví dụ Vạn Vật Số trong bản demo). Các tổ chức demo cục bộ không có nhóm trang này.', en: 'The accounting ledger, tax, shared partners/products, e-invoices… live on the ERP server. They are only available to organizations connected to it (for example Vạn Vật Số in the demo). Local demo organizations do not have these pages.' } },
    { q: { vi: 'Tôi sửa nhầm chứng từ đã ghi sổ?', en: 'I changed a posted document by mistake?' }, a: { vi: 'Chứng từ đã ghi sổ không sửa trực tiếp. Hoá đơn dùng chức năng <b>huỷ hoá đơn</b>; bút toán dùng <b>đảo bút toán</b>; kỳ đã khoá thì phải mở lại kỳ (nếu được phép). Mọi thao tác đều có trong nhật ký kiểm toán.', en: 'Posted documents are not edited directly. For invoices use <b>cancel invoice</b>; for journal entries use <b>reverse</b>; a closed period must be reopened first (if allowed). Every action is in the audit log.' } },
    { q: { vi: 'Số liệu “quá hạn” có vẻ sai ngày?', en: 'The “overdue” figures look off by date?' }, a: { vi: 'Bản demo cố định “hôm nay” là 23/11/2026 để số liệu mẫu luôn khớp. Trên hệ thống thật, ngày lấy theo đồng hồ.', en: 'The demo fixes “today” at 23 Nov 2026 so sample data always lines up. On a live system the date follows the clock.' } },
    { q: { vi: 'Làm sao xuất dữ liệu ra Excel?', en: 'How do I export data to Excel?' }, a: { vi: 'Bấm <b>Xuất CSV</b> ở đầu bảng rồi mở tệp bằng Excel. Nếu không thấy nút, vai trò của bạn không có quyền xuất.', en: 'Press <b>Export CSV</b> above the table and open the file in Excel. If you do not see the button, your role cannot export.' } },
    { q: { vi: 'Ai thấy dữ liệu của tôi?', en: 'Who can see my data?' }, a: { vi: 'Chỉ người trong cùng tổ chức, theo phạm vi vai trò (toàn công ty, nhóm, phòng ban, của mình). Tổ chức khác không bao giờ thấy. Nhân sự Vạn Vật Số chỉ vào tổ chức của bạn qua phiên hỗ trợ có lý do và thời hạn, được ghi audit.', en: 'Only people inside the same organization, by role scope (company, team, department, own). Other organizations never see it. Vạn Vật Số staff enter your organization only through a support session with a reason and an end time, recorded in the audit log.' } },
    { q: { vi: 'Tôi muốn đổi sang giao diện tối trong ERP?', en: 'Can I get a dark theme inside the ERP?' }, a: { vi: 'Có. Vào Tài khoản → Tuỳ chọn → Giao diện để chọn Sáng, Tối hoặc Theo hệ thống, hoặc bấm nút mặt trời/mặt trăng ở chân thanh bên. Lựa chọn được nhớ theo trình duyệt.', en: 'Yes. Go to Account → Preferences → Appearance and pick Light, Dark or Match system, or press the sun/moon button in the sidebar footer. It is remembered per browser.' } }
  ]
};
