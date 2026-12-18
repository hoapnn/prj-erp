// Sample data: installed gateways at customers, two AMC contracts, three technicians with vans, five tickets.
import { TODAY_ISO, addDays } from '../../../platform/format';

const at = (days, hhmm) => `${addDays(TODAY_ISO, days)}T${hhmm}`;
const EMPTY = { units: [], contracts: [], techs: [], vans: {}, vanMin: {}, parts: [], tickets: [], settings: { rate: 350000, kmRate: 8000 } };

export function seedService(tenantId) {
  if (tenantId !== 'vvs') return EMPTY;
  const units = [
    { id: 'un1', serial: 'GW-24-00101', model: 'VVS Gateway G2', customer: 'Minh Long Logistics', site: 'Thu Duc depot', soldOn: addDays(TODAY_ISO, -200), warrantyMonths: 12, geo: { lat: 10.85, lng: 106.77 } },
    { id: 'un2', serial: 'GW-23-00044', model: 'VVS Gateway G2', customer: 'An Phu Foods', site: 'Binh Duong plant', soldOn: addDays(TODAY_ISO, -700), warrantyMonths: 12, geo: { lat: 10.98, lng: 106.65 } },
    { id: 'un3', serial: 'TR-24-00310', model: 'Cold-chain tracker T1', customer: 'Hoa Sen Cold Storage', site: 'District 7', soldOn: addDays(TODAY_ISO, -400), warrantyMonths: 12, geo: { lat: 10.73, lng: 106.72 } },
    { id: 'un4', serial: 'GW-24-00177', model: 'VVS Gateway G2', customer: 'Dong Nam Retail', site: 'Bien Hoa', soldOn: addDays(TODAY_ISO, -90), warrantyMonths: 24, geo: { lat: 10.95, lng: 106.82 } },
    { id: 'un5', serial: 'TR-23-00091', model: 'Cold-chain tracker T1', customer: 'An Phu Foods', site: 'Binh Duong plant', soldOn: addDays(TODAY_ISO, -900), warrantyMonths: 12, geo: { lat: 10.98, lng: 106.65 } },
  ];
  const contracts = [
    { id: 'am1', number: 'AMC-0001', unit: 'un2', from: addDays(TODAY_ISO, -300), to: addDays(TODAY_ISO, 45), fee: 18000000 },
    { id: 'am2', number: 'AMC-0002', unit: 'un3', from: addDays(TODAY_ISO, -100), to: addDays(TODAY_ISO, 265), fee: 9000000 },
  ];
  const techs = [
    { id: 'u-long', skills: ['gateway', 'network'], status: 'available', geo: { lat: 10.8, lng: 106.7 }, phone: '0901 000 111' },
    { id: 'u-nam', skills: ['tracker', 'gateway'], status: 'busy', geo: { lat: 10.76, lng: 106.69 }, phone: '0901 000 222' },
    { id: 'u-hieu', skills: ['tracker', 'network'], status: 'available', geo: { lat: 10.93, lng: 106.8 }, phone: '0901 000 333' },
  ];
  const parts = [
    { sku: 'PSU-12V', name: 'Power supply 12 V', price: 450000 },
    { sku: 'ANT-LTE', name: 'LTE antenna', price: 280000 },
    { sku: 'SNS-T1', name: 'Temperature probe', price: 650000 },
  ];
  const vans = { 'u-long': { 'PSU-12V': 3, 'ANT-LTE': 1, 'SNS-T1': 0 }, 'u-nam': { 'PSU-12V': 1, 'ANT-LTE': 4, 'SNS-T1': 2 }, 'u-hieu': { 'PSU-12V': 0, 'ANT-LTE': 2, 'SNS-T1': 3 } };
  const vanMin = { 'PSU-12V': 2, 'ANT-LTE': 2, 'SNS-T1': 1 };
  const tk = (o) => ({ visits: 1, fixed: true, tech: null, part: null, notes: '', resolvedAt: null, hours: 0, parts: [], ...o });
  const tickets = [
    tk({ id: 'tk1', number: 'FS-0001', unit: 'un1', priority: 'urgent', skill: 'gateway', title: 'Gateway offline, no LTE signal', status: 'open', openedAt: at(0, '07:30'), dueAt: at(0, '23:30'), cover: 'warranty', geo: units[0].geo, part: 'ANT-LTE' }),
    tk({ id: 'tk2', number: 'FS-0002', unit: 'un2', priority: 'high', skill: 'gateway', title: 'Power supply fails every night', status: 'assigned', tech: 'u-long', openedAt: at(-1, '15:00'), dueAt: at(0, '23:00'), cover: 'amc', geo: units[1].geo, part: 'PSU-12V' }),
    tk({ id: 'tk3', number: 'FS-0003', unit: 'un5', priority: 'normal', skill: 'tracker', title: 'Temperature probe reads 4 °C high', status: 'open', openedAt: at(-2, '09:00'), dueAt: at(-1, '09:00'), cover: 'chargeable', geo: units[4].geo, part: 'SNS-T1' }),
    tk({ id: 'tk4', number: 'FS-0004', unit: 'un3', priority: 'normal', skill: 'tracker', title: 'Replace worn battery', status: 'closed', tech: 'u-hieu', openedAt: at(-6, '10:00'), dueAt: at(-5, '10:00'), resolvedAt: at(-5, '16:00'), cover: 'amc', hours: 1.5, geo: units[2].geo, signed: 'Pham Hoa', invoice: null }),
    tk({ id: 'tk5', number: 'FS-0005', unit: 'un4', priority: 'low', skill: 'gateway', title: 'Firmware update', status: 'closed', tech: 'u-long', openedAt: at(-9, '08:00'), dueAt: at(-6, '08:00'), resolvedAt: at(-8, '11:00'), cover: 'warranty', hours: 1, geo: units[3].geo, signed: 'Le Tuan' }),
  ];
  return { units, contracts, techs, vans, vanMin, parts, tickets, settings: { rate: 350000, kmRate: 8000 } };
}
