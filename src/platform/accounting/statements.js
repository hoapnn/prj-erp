// Sổ cái → bảng cân đối phát sinh và báo cáo tài chính (TT99/TT200/TT133, mẫu rút gọn). Logic thuần, dùng ở màn hình và kiểm thử.
// Số tiền là số nguyên đơn vị nhỏ nhất. Mỗi dòng sổ: { code, open, debit, credit } với open = dư đầu kỳ theo chiều Nợ (âm = dư Có).
// Dư cuối kỳ = open + debit − credit.

export const closing = (r) => r.open + r.debit - r.credit;

/**
 * Bảng cân đối phát sinh theo cấp tài khoản.
 * @param {{code:string,parent_code?:string|null,level?:number,name?:string}[]} accounts  danh sách tài khoản (có cấp trên)
 * @param {{code:string,open:number,debit:number,credit:number}[]} rows  số liệu theo tài khoản chi tiết có phát sinh
 * @param {number} level  lấy đến cấp này (1 = tài khoản gốc); tài khoản sâu hơn gộp vào cấp trên
 * @returns {{lines:{code:string,name:string,level:number,openDr:number,openCr:number,debit:number,credit:number,closeDr:number,closeCr:number}[],total:{openDr:number,openCr:number,debit:number,credit:number,closeDr:number,closeCr:number},balanced:boolean}}
 */
export function trialBalance(accounts, rows, level = 1) {
  const byCode = new Map(accounts.map((a) => [a.code, a]));
  const depth = (code) => {
    let n = 1;
    for (let a = byCode.get(code); a?.parent_code; a = byCode.get(a.parent_code)) n++;
    return n;
  };
  const up = (code) => {
    let a = byCode.get(code);
    while (a && depth(a.code) > level && a.parent_code) a = byCode.get(a.parent_code);
    return a?.code ?? code;
  };
  const sum = new Map();
  for (const r of rows) {
    const k = up(r.code);
    const s = sum.get(k) || { open: 0, debit: 0, credit: 0 };
    s.open += r.open;
    s.debit += r.debit;
    s.credit += r.credit;
    sum.set(k, s);
  }
  const lines = [...sum.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([code, s]) => {
      const close = s.open + s.debit - s.credit;
      return {
        code,
        name: byCode.get(code)?.name ?? '',
        level: depth(code),
        openDr: Math.max(s.open, 0),
        openCr: Math.max(-s.open, 0),
        debit: s.debit,
        credit: s.credit,
        closeDr: Math.max(close, 0),
        closeCr: Math.max(-close, 0),
      };
    });
  const total = lines.reduce(
    (t, l) => ({ openDr: t.openDr + l.openDr, openCr: t.openCr + l.openCr, debit: t.debit + l.debit, credit: t.credit + l.credit, closeDr: t.closeDr + l.closeDr, closeCr: t.closeCr + l.closeCr }),
    { openDr: 0, openCr: 0, debit: 0, credit: 0, closeDr: 0, closeCr: 0 },
  );
  return { lines, total, balanced: total.openDr === total.openCr && total.debit === total.credit && total.closeDr === total.closeCr };
}

// ───────── Bảng cân đối kế toán (B01-DN, rút gọn) ─────────
// side: 'dr' lấy dư Nợ (dư Có của chính tài khoản đó chuyển sang bên Nguồn vốn), 'cr' lấy dư Có.
// Mỗi tài khoản gốc (3 chữ số đầu) rơi vào đúng một dòng; tài khoản lớp 1-2 không khai báo → 'Tài sản khác', lớp 3 → 'Phải trả khác', lớp 4 → 'Vốn khác'.
const BS_ASSET = [
  ['110', 'Tiền và các khoản tương đương tiền', ['111', '112', '113']],
  ['120', 'Đầu tư tài chính', ['121', '128', '228', '229']],
  ['130', 'Các khoản phải thu', ['131', '136', '138', '139', '141', '331']],
  ['140', 'Hàng tồn kho', ['151', '152', '153', '154', '155', '156', '157', '158']],
  ['150', 'Tài sản ngắn hạn khác', ['133', '242', '244']],
  ['220', 'Tài sản cố định (giá trị còn lại)', ['211', '212', '213', '214', '217']],
  ['230', 'Xây dựng cơ bản dở dang', ['241']],
  ['260', 'Tài sản dài hạn khác', ['243', '215']],
];
const BS_LIAB = [
  ['310', 'Phải trả người bán', ['331']],
  ['311', 'Người mua trả tiền trước', ['131']],
  ['312', 'Thuế và các khoản phải nộp Nhà nước', ['333']],
  ['313', 'Phải trả người lao động', ['334']],
  ['314', 'Chi phí phải trả', ['335']],
  ['315', 'Phải trả khác', ['136', '138', '336', '337', '338', '344', '347']],
  ['316', 'Vay và nợ thuê tài chính', ['341', '343']],
  ['317', 'Dự phòng phải trả', ['352']],
  ['318', 'Quỹ khen thưởng, phúc lợi', ['353', '356']],
];
const BS_EQUITY = [
  ['411', 'Vốn đầu tư của chủ sở hữu', ['411']],
  ['412', 'Thặng dư vốn và vốn khác', ['412', '413', '414', '417', '418', '419', '441']],
  ['421', 'Lợi nhuận sau thuế chưa phân phối', ['421']],
];
const sideOf = (code, table) => table.find(([, , prefixes]) => prefixes.includes(code.slice(0, 3)))?.[0];

/** Dư theo tài khoản gốc 3 số: { '111': số dư Nợ (+) / Có (−) } đến cuối kỳ (cuối = open + debit − credit) */
function byRoot(rows, at = 'close') {
  const m = {};
  for (const r of rows) {
    const k = r.code.slice(0, 3);
    m[k] = (m[k] || 0) + (at === 'open' ? r.open : closing(r));
  }
  return m;
}

/** Lãi lỗ lũy kế của các tài khoản loại 5-9 từ số dư (Có − Nợ) */
const profitOf = (bal) => -Object.entries(bal).filter(([k]) => /^[5-9]/.test(k)).reduce((s, [, v]) => s + v, 0);

/**
 * Bảng cân đối kế toán đến cuối kỳ (at = 'close') hoặc đầu kỳ ('open').
 * Tài khoản hai chiều (131, 331, 136, 138): dư Nợ hiện bên Tài sản, dư Có hiện bên Nguồn vốn.
 * Lợi nhuận lũy kế của loại 5-9 chưa kết chuyển cộng vào 421. Mọi tài khoản đều rơi vào một dòng nên bảng cân khi sổ cân.
 */
export function balanceSheet(rows, at = 'close') {
  const bal = byRoot(rows, at);
  const asset = new Map(BS_ASSET.map(([c, n]) => [c, { code: c, name: n, amount: 0 }]));
  const liab = new Map(BS_LIAB.map(([c, n]) => [c, { code: c, name: n, amount: 0 }]));
  const eq = new Map(BS_EQUITY.map(([c, n]) => [c, { code: c, name: n, amount: 0 }]));
  const TWO_SIDED = { 131: '311', 331: '310', 136: '315', 138: '315' };
  for (const [root, v] of Object.entries(bal)) {
    if (/^[5-9]/.test(root) || v === 0) continue;
    const cls = root[0];
    if (TWO_SIDED[root]) (v < 0 ? liab.get(TWO_SIDED[root]) : asset.get('130')).amount += Math.abs(v);
    else if (cls === '1' || cls === '2') asset.get(sideOf(root, BS_ASSET) ?? (cls === '2' ? '260' : '150')).amount += v;
    else if (cls === '3') liab.get(sideOf(root, BS_LIAB) ?? '315').amount += -v;
    else if (cls === '4') eq.get(sideOf(root, BS_EQUITY) ?? '412').amount += -v;
  }
  eq.get('421').amount += profitOf(bal);
  const list = (m) => [...m.values()].filter((x) => x.amount !== 0);
  const assets = list(asset);
  const liabilities = list(liab);
  const equity = list(eq);
  const sum = (a) => a.reduce((s, x) => s + x.amount, 0);
  const totalAssets = sum(assets);
  const totalLiabilities = sum(liabilities);
  const totalEquity = sum(equity);
  return { assets, liabilities, equity, totalAssets, totalLiabilities, totalEquity, totalSources: totalLiabilities + totalEquity, balanced: totalAssets === totalLiabilities + totalEquity };
}

// ───────── Báo cáo kết quả kinh doanh (B02-DN) ─────────
/** rows: dòng sổ của KỲ (chỉ phát sinh debit/credit được dùng). Mỗi dòng báo cáo = Có − Nợ (doanh thu) hoặc Nợ − Có (chi phí). */
export function incomeStatement(rows) {
  const mv = {};
  for (const r of rows) mv[r.code.slice(0, 3)] = (mv[r.code.slice(0, 3)] || 0) + (r.credit - r.debit); // Có − Nợ
  const pick = (...pre) => Object.entries(mv).filter(([k]) => pre.some((p) => k.startsWith(p))).reduce((s, [, v]) => s + v, 0);
  const rev = pick('511', '512');
  const deduct = pick('521'); // âm
  const cogs = pick('632', '621', '622', '623', '627', '154');
  const finRev = pick('515');
  const finExp = pick('635');
  const selling = pick('641');
  const admin = pick('642');
  const otherInc = pick('711');
  const otherExp = pick('811');
  const tax = pick('821', '822');
  // Tài khoản 5xx/6xx/7xx/8xx khác không khai báo ở trên: dồn vào dòng gần nhất để tổng khớp sổ
  const known = ['511', '512', '521', '632', '621', '622', '623', '627', '154', '515', '635', '641', '642', '711', '811', '821', '822'];
  const rest = Object.entries(mv).filter(([k]) => /^[5-8]/.test(k) && !known.includes(k)).reduce((s, [, v]) => s + v, 0);
  const net = rev + deduct;
  const gross = net + cogs; // cogs là số âm
  const operating = gross + finRev + finExp + selling + admin + rest;
  const other = otherInc + otherExp;
  const pbt = operating + other;
  const profit = pbt + tax;
  const lines = [
    { code: '01', name: 'Doanh thu bán hàng và cung cấp dịch vụ', amount: rev },
    { code: '02', name: 'Các khoản giảm trừ doanh thu', amount: deduct },
    { code: '10', name: 'Doanh thu thuần', amount: net, total: true },
    { code: '11', name: 'Giá vốn hàng bán', amount: cogs },
    { code: '20', name: 'Lợi nhuận gộp', amount: gross, total: true },
    { code: '21', name: 'Doanh thu hoạt động tài chính', amount: finRev },
    { code: '22', name: 'Chi phí tài chính', amount: finExp },
    { code: '25', name: 'Chi phí bán hàng', amount: selling },
    { code: '26', name: 'Chi phí quản lý doanh nghiệp', amount: admin },
    ...(rest ? [{ code: '27', name: 'Khoản khác trong hoạt động kinh doanh', amount: rest }] : []),
    { code: '30', name: 'Lợi nhuận thuần từ hoạt động kinh doanh', amount: operating, total: true },
    { code: '31', name: 'Thu nhập khác', amount: otherInc },
    { code: '32', name: 'Chi phí khác', amount: otherExp },
    { code: '40', name: 'Lợi nhuận khác', amount: other, total: true },
    { code: '50', name: 'Tổng lợi nhuận kế toán trước thuế', amount: pbt, total: true },
    { code: '51', name: 'Chi phí thuế TNDN', amount: tax },
    { code: '60', name: 'Lợi nhuận sau thuế', amount: profit, total: true },
  ];
  return { lines, profitBeforeTax: pbt, profit };
}

// ───────── Lưu chuyển tiền tệ (B03-DN, gián tiếp, rút gọn) ─────────
/**
 * Lập từ chênh lệch số dư đầu/cuối kỳ nên luôn khớp biến động tiền (111, 112, 113); `reconciled` kiểm điều đó.
 * rows: dòng sổ của kỳ (open/debit/credit). "Lợi nhuận" là thay đổi lợi nhuận giữ lại (421 và loại 5-9), kể cả phần chia cổ tức nếu có.
 */
export function cashFlow(rows) {
  const start = byRoot(rows, 'open');
  const end = byRoot(rows, 'close');
  const sumRoots = (prefixes, bal) => Object.entries(bal).filter(([k]) => prefixes.some((p) => k.startsWith(p))).reduce((s, [, v]) => s + v, 0);
  const delta = (prefixes) => sumRoots(prefixes, end) - sumRoots(prefixes, start); // biến động dư Nợ
  const profit = -delta(['421']) + (profitOf(end) - profitOf(start));
  const depreciation = -delta(['214']);
  const receivable = delta(['131', '133', '136', '138', '139', '141']);
  const inventory = delta(['15']);
  const otherAssets = delta(['242', '244']);
  const payable = -delta(['331', '333', '334', '335', '336', '337', '338', '344', '347', '352', '353', '356']);
  const operating = profit + depreciation - receivable - inventory - otherAssets + payable;
  const investing = -(delta(['211', '212', '213', '215', '217', '241', '243']) + delta(['12', '228', '229']));
  const cashStart = sumRoots(['111', '112', '113'], start);
  const cashEnd = sumRoots(['111', '112', '113'], end);
  const fin = -delta(['341', '343']) - (delta(['4']) - delta(['421'])); // vốn chủ sở hữu trừ 421 (đã tính ở lợi nhuận)
  const net = operating + investing + fin;
  const lines = [
    { code: '01', name: 'Lợi nhuận trong kỳ', amount: profit },
    { code: '02', name: 'Khấu hao và hao mòn', amount: depreciation },
    { code: '03', name: 'Tăng/giảm các khoản phải thu', amount: -receivable },
    { code: '04', name: 'Tăng/giảm hàng tồn kho', amount: -inventory },
    { code: '05', name: 'Tăng/giảm tài sản ngắn hạn khác', amount: -otherAssets },
    { code: '06', name: 'Tăng/giảm các khoản phải trả', amount: payable },
    { code: '20', name: 'Lưu chuyển tiền thuần từ hoạt động kinh doanh', amount: operating, total: true },
    { code: '30', name: 'Lưu chuyển tiền thuần từ hoạt động đầu tư', amount: investing, total: true },
    { code: '40', name: 'Lưu chuyển tiền thuần từ hoạt động tài chính', amount: fin, total: true },
    { code: '50', name: 'Lưu chuyển tiền thuần trong kỳ', amount: net, total: true },
    { code: '60', name: 'Tiền đầu kỳ', amount: cashStart },
    { code: '70', name: 'Tiền cuối kỳ', amount: cashEnd, total: true },
  ];
  return { lines, operating, investing, financing: fin, net, cashStart, cashEnd, reconciled: net === cashEnd - cashStart };
}
