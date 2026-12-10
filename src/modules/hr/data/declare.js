// Dữ liệu kê khai từ bảng lương (CSV để nhập vào phần mềm BHXH / thuế; không phải XML gửi cơ quan thuế). Hàm thuần, có test.
import { toCsv } from '../../../platform/books/declare';
export { toCsv };

/**
 * Kê khai BHXH/BHYT/BHTN của một kỳ lương: mỗi người một dòng (người không đóng — thử việc — không có dòng).
 * @param {{ slips: Record<string, object> }} run
 * @param {Record<string, { name: string, code?: string, profile: object }>} people theo mã user
 */
export function insuranceRows(run, people) {
  const head = ['Kỳ', 'Mã NV', 'Họ tên', 'Số sổ BHXH', 'Số thẻ BHYT', 'Mức lương đóng', 'BHXH NLĐ', 'BHYT NLĐ', 'BHTN NLĐ', 'BHXH NSDLĐ', 'BHYT NSDLĐ', 'BHTN NSDLĐ', 'Tổng NLĐ', 'Tổng NSDLĐ'];
  const body = Object.entries(run.slips)
    .filter(([, s]) => s.insEmp + s.insEr > 0)
    .map(([id, s]) => {
      const p = people[id] || { name: id, profile: {} };
      return [run.month, p.code || '', p.name, p.profile.siBookNo || '', p.profile.hiCardNo || '', s.insuredBase, s.emp.bhxh, s.emp.bhyt, s.emp.bhtn, s.er.bhxh, s.er.bhyt, s.er.bhtn, s.insEmp, s.insEr];
    })
    .sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  return [head, ...body];
}

/** Kê khai thuế TNCN của một kỳ: thu nhập chịu thuế, giảm trừ, thuế phải nộp; kèm dòng tổng */
export function pitRows(run, people) {
  const head = ['Kỳ', 'Mã NV', 'Họ tên', 'Mã số thuế', 'Tổng thu nhập', 'BHXH/BHYT/BHTN NLĐ', 'Giảm trừ gia cảnh', 'Thu nhập tính thuế', 'Thuế TNCN'];
  const body = Object.entries(run.slips).map(([id, s]) => {
    const p = people[id] || { name: id, profile: {} };
    return [run.month, p.code || '', p.name, p.profile.taxCode || '', s.gross, s.insEmp, s.deduction, s.taxable, s.tax];
  }).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const sum = (i) => body.reduce((t, r) => t + r[i], 0);
  return [head, ...body, ['', '', 'Tổng', '', sum(4), sum(5), sum(6), sum(7), sum(8)]];
}
