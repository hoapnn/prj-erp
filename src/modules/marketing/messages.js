import { dict } from '../../ui/dict';
import zh from './zh';

export default dict('marketing', {
  name: ['Marketing', 'Marketing'],
  'nav.dashboard': ['Overview', 'Tổng quan'], 'nav.leads': ['Leads & scoring', 'Lead & chấm điểm'], 'nav.segments': ['Segments', 'Phân khúc'], 'nav.campaigns': ['Campaigns', 'Chiến dịch'], 'nav.reports': ['ROI & attribution', 'ROI & ghi nhận doanh thu'],
  'col.name': ['Name', 'Tên'], 'col.channel': ['Channel', 'Kênh'], 'col.status': ['Status', 'Trạng thái'], 'col.leads': ['Leads', 'Lead'],
  'ch.email': ['Email', 'Email'], 'ch.zalo': ['Zalo OA', 'Zalo OA'], 'ch.sms': ['SMS', 'SMS'], 'ch.event': ['Event', 'Sự kiện'],
  'cp.draft': ['Draft', 'Nháp'], 'cp.done': ['Sent', 'Đã chạy'],
  'dash.title': ['Marketing overview', 'Tổng quan marketing'], 'dash.subtitle': ['Leads, qualified leads, spend, cost per lead and return on investment.', 'Lead, lead đủ điều kiện, chi phí, giá mỗi lead và hiệu quả đầu tư.'],
  'dash.leads': ['Leads', 'Lead'], 'dash.spend': ['Spend', 'Chi phí'], 'dash.cpl': ['Cost per lead', 'Giá mỗi lead'], 'dash.campaigns': ['Campaigns', 'Chiến dịch'],
  'leads.title': ['Leads & scoring', 'Lead & chấm điểm'], 'leads.subtitle': ['A lead scoring {mql} points or more becomes an MQL and is announced to CRM. Without consent nobody is mailed.', 'Lead đạt từ {mql} điểm thành MQL và báo sang CRM. Chưa đồng ý nhận tin thì không gửi.'],
  'leads.tab': ['Leads', 'Lead'], 'leads.rules': ['Scoring rules', 'Quy tắc chấm điểm'], 'leads.rescore': ['Re-score', 'Chấm lại'], 'leads.new': ['Capture lead', 'Thêm lead'], 'leads.new_': ['New', 'Mới'],
  'leads.company': ['Company', 'Công ty'], 'leads.source': ['Source', 'Nguồn'], 'leads.role': ['Role', 'Chức vụ'], 'leads.score': ['Score', 'Điểm'], 'leads.consent': ['Consent', 'Đồng ý'], 'leads.size': ['Employees', 'Số nhân sự'], 'leads.visits': ['Site visits', 'Lượt truy cập'],
  'leads.consentText': ['Agreed to receive messages', 'Đồng ý nhận thông tin'], 'leads.yes': ['Yes', 'Có'], 'leads.no': ['No', 'Không'], 'leads.unsub': ['Unsubscribed', 'Đã hủy nhận'], 'leads.unsubscribe': ['Unsubscribe', 'Hủy nhận tin'],
  'rule.field': ['Field', 'Trường'], 'rule.op': ['Condition', 'Điều kiện'], 'rule.value': ['Value', 'Giá trị'], 'rule.points': ['Points', 'Điểm'], 'rule.new': ['New rule', 'Thêm quy tắc'],
  'seg.title': ['Segments', 'Phân khúc'], 'seg.subtitle': ['Audiences defined by rules. Reach counts only people who consented and did not unsubscribe.', 'Tập khách theo quy tắc. Số tiếp cận chỉ tính người đã đồng ý và chưa hủy nhận.'], 'seg.new': ['New segment', 'Thêm phân khúc'], 'seg.rules': ['Rules', 'Quy tắc'], 'seg.match': ['Match', 'Khớp'], 'seg.reach': ['Reach', 'Tiếp cận được'],
  'cp.title': ['Campaigns', 'Chiến dịch'], 'cp.subtitle': ['Plan, send to the consented audience, then record the revenue it brought.', 'Lập kế hoạch, gửi cho người đã đồng ý, rồi ghi doanh thu mang về.'], 'cp.new': ['New campaign', 'Tạo chiến dịch'],
  'cp.sent': ['Sent', 'Đã gửi'], 'cp.open': ['Open', 'Mở'], 'cp.click': ['Click', 'Nhấp'], 'cp.send': ['Send to {n}', 'Gửi cho {n}'], 'cp.budget': ['Budget', 'Ngân sách'], 'cp.revenue': ['Revenue', 'Doanh thu'], 'cp.everyone': ['Everyone with consent', 'Mọi người đã đồng ý'],
  'rep.title': ['ROI & attribution', 'ROI & ghi nhận doanh thu'], 'rep.subtitle': ['Return by channel, and how sales revenue is shared among the campaigns that touched the customer.', 'Hiệu quả theo kênh, và doanh thu chia cho các chiến dịch đã chạm tới khách.'],
  'rep.campaigns': ['Campaigns', 'Chiến dịch'], 'rep.attr': ['Revenue by campaign', 'Doanh thu theo chiến dịch'], 'rep.model': ['Attribution model', 'Mô hình ghi nhận'], 'rep.first': ['First touch', 'Chạm đầu'], 'rep.last': ['Last touch', 'Chạm cuối'], 'rep.linear': ['Linear', 'Chia đều'],
}, zh);
