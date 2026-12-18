// Printable handover record (biên bản bàn giao / thu hồi tài sản), bilingual, with signature boxes.
import { esc, printHtml } from '../../../ui/print';

const TITLE = { issue: ['BIÊN BẢN BÀN GIAO TÀI SẢN', 'Asset handover record'], transfer: ['BIÊN BẢN ĐIỀU CHUYỂN TÀI SẢN', 'Asset transfer record'], return: ['BIÊN BẢN THU HỒI TÀI SẢN', 'Asset return record'] };
const COND = { new: 'Mới / New', good: 'Tốt / Good', fair: 'Khá / Fair', poor: 'Kém / Poor', broken: 'Hỏng / Broken' };

export function printHandover(h, { org, assets, name, title, fmt }) {
  const [vi, en] = TITLE[h.type] || TITLE.issue;
  const rows = h.assets
    .map((id, i) => {
      const a = assets.find((x) => x.id === id) || { code: id, name: '' };
      return `<tr><td>${i + 1}</td><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td>${esc(a.serial || '')}</td><td>${esc(COND[h.conditions?.[id] || a.condition] || '')}</td><td class="r">${esc(fmt(a.cost || 0))}</td></tr>`;
    })
    .join('');
  const giver = h.type === 'return' ? name(h.user) : h.type === 'transfer' ? name(h.from) : name(h.by);
  const taker = h.type === 'return' ? name(h.by) : name(h.user);
  const [d, m, y] = [h.date.slice(8, 10), h.date.slice(5, 7), h.date.slice(0, 4)];
  printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(h.number)}</title><style>
    body{font-family:'Times New Roman',serif;color:#111;margin:32px 40px;font-size:13.5px}
    .top{display:flex;justify-content:space-between;font-size:12.5px}.c{text-align:center}.r{text-align:right}
    h1{font-size:18px;margin:22px 0 2px;text-align:center}h2{font-size:13px;font-weight:normal;margin:0 0 18px;text-align:center;font-style:italic}
    table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #444;padding:5px 7px;font-size:12.5px}th{background:#f1f1f1}
    .sign{display:grid;grid-template-columns:1fr 1fr;margin-top:28px;text-align:center}.sign div{height:110px}
  </style></head><body>
    <div class="top"><div><b>${esc(org)}</b><br/>Số / No.: ${esc(h.number)}</div><div class="c"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br/>Độc lập – Tự do – Hạnh phúc</div></div>
    <h1>${vi}</h1><h2>${en}</h2>
    <p>Hôm nay, ngày ${d} tháng ${m} năm ${y}, chúng tôi gồm / Today, ${esc(h.date)}:</p>
    <p><b>Bên giao / Handed over by:</b> ${esc(giver)}<br/><b>Bên nhận / Received by:</b> ${esc(taker)}${title(h.type === 'return' ? h.by : h.user) ? ` — ${esc(title(h.type === 'return' ? h.by : h.user))}` : ''}</p>
    <table><thead><tr><th>#</th><th>Mã / Code</th><th>Tên tài sản / Asset</th><th>Số serial</th><th>Tình trạng / Condition</th><th>Nguyên giá / Cost</th></tr></thead><tbody>${rows}</tbody></table>
    ${h.note ? `<p><b>Ghi chú / Note:</b> ${esc(h.note)}</p>` : ''}
    <p>Bên nhận có trách nhiệm bảo quản, sử dụng đúng mục đích và hoàn trả khi nghỉ việc hoặc khi công ty yêu cầu. / The receiver keeps the assets safe, uses them for work only and returns them on leaving or when asked.</p>
    ${h.confirmed ? `<p><i>Đã xác nhận trên hệ thống ngày / Confirmed in the system on ${esc(h.confirmed.at)}</i></p>` : ''}
    <div class="sign"><p><b>BÊN GIAO / GIVER</b><br/>(Ký, ghi rõ họ tên)</p><p><b>BÊN NHẬN / RECEIVER</b><br/>(Ký, ghi rõ họ tên)</p><div>${esc(giver)}</div><div>${esc(taker)}</div></div>
  </body></html>`);
}
