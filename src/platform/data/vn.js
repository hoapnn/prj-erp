// Vietnam reference data shared by every module.
// Provinces: the 34 provincial-level units in force since 1 July 2025 (Resolution 202/2025/QH15), no district level.
export const PROVINCES = [
  'Hà Nội', 'Huế', 'Hải Phòng', 'Đà Nẵng', 'TP. Hồ Chí Minh', 'Cần Thơ',
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Điện Biên', 'Đắk Lắk', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Tĩnh',
  'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi',
  'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long',
];

/** Enterprise tax code: 10 digits, or 13 for a dependent unit written 0123456789-001 */
export const validTaxCode = (s) => !s || /^\d{10}(-\d{3})?$/.test(String(s).trim());

/** VAT choices on a line: exempt (không chịu thuế, e.g. software) or a rate */
export const VAT_RATES = [
  { value: 'exempt', label: 'Exempt', rate: 0 },
  { value: '0', label: '0%', rate: 0 },
  { value: '5', label: '5%', rate: 0.05 },
  { value: '8', label: '8%', rate: 0.08 },
  { value: '10', label: '10%', rate: 0.1 },
];
export const vatRate = (v) => VAT_RATES.find((x) => x.value === String(v))?.rate ?? 0;
