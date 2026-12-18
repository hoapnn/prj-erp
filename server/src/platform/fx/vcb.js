// Đọc bảng tỷ giá Vietcombank (XML công khai) thành dòng tỷ giá (Q4). Hàm thuần, có unit test (test/money.test.ts).
// Định dạng: <ExrateList><DateTime>12/8/2026 8:01:23 AM</DateTime>
//   <Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Buy="25,040.00" Transfer="25,070.00" Sell="25,430.00" /> …</ExrateList>
// Giá trị "-" là ngân hàng không niêm yết loại đó (ví dụ không mua tiền mặt): bỏ qua, không ghi 0.

export const VCB_URL = 'https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx';

const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(tag);
  return m ? m[1].trim() : null;
};
/** "25,040.00" → "25040.00"; "-" hoặc rỗng → null */
const num = (s) => {
  if (!s || s === '-') return null;
  const v = s.replace(/,/g, '');
  return /^\d+(\.\d+)?$/.test(v) && Number(v) > 0 ? v : null;
};

/** "12/8/2026 8:01:23 AM" (tháng/ngày/năm, giờ Việt Nam) → { date: '2026-12-08', time: '2026-12-08T08:01:23+07:00' } */
export function parseVcbTime(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?$/i.exec(String(s).trim());
  if (!m) throw new Error(`Mốc giờ VCB không đọc được: "${s}"`);
  let h = Number(m[4]);
  if (m[7]) {
    const pm = m[7].toUpperCase() === 'PM';
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  const p2 = (n) => String(n).padStart(2, '0');
  const date = `${m[3]}-${p2(m[1])}-${p2(m[2])}`;
  return { date, time: `${date}T${p2(h)}:${m[5]}:${m[6]}+07:00` };
}

/**
 * @returns {{ date: string, time: string, rows: { currency: string, kind: 'buy_cash'|'buy_transfer'|'sell', rate: string }[] }}
 */
export function parseVcbXml(xml) {
  const dt = /<DateTime>([^<]+)<\/DateTime>/i.exec(xml);
  if (!dt) throw new Error('Không thấy <DateTime> trong bảng tỷ giá VCB');
  const { date, time } = parseVcbTime(dt[1]);
  const rows = [];
  const seen = new Set();
  for (const m of xml.matchAll(/<Exrate\b[^>]*>/gi)) {
    const code = (attr(m[0], 'CurrencyCode') || '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || seen.has(code)) continue;
    seen.add(code);
    for (const [kind, name] of [['buy_cash', 'Buy'], ['buy_transfer', 'Transfer'], ['sell', 'Sell']]) {
      const rate = num(attr(m[0], name));
      if (rate) rows.push({ currency: code, kind, rate });
    }
  }
  if (!rows.length) throw new Error('Bảng tỷ giá VCB không có dòng nào');
  return { date, time, rows };
}
