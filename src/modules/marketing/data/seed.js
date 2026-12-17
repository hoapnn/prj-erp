// Sample data: 12 leads, 3 segments, scoring rules and 4 campaigns (one still a draft).
import { TODAY_ISO, addDays } from '../../../platform/format';

const d = (n) => addDays(TODAY_ISO, n);
const EMPTY = { leads: [], segments: [], rules: [], campaigns: [], settings: { mql: 60, model: 'linear' }, touches: [] };

export function seedMarketing(tenantId) {
  if (tenantId !== 'vvs') return EMPTY;
  const L = (id, name, company, source, size, role, visits, o = {}) => ({ id, name, company, email: `${id}@example.vn`, source, size: Number(size), role, visits, consent: true, unsubscribed: false, createdAt: d(-visits), status: 'new', campaign: null, ...o });
  const leads = [
    L('ld1', 'Tran Van An', 'Minh Long Logistics', 'webinar', 250, 'director', 6), L('ld2', 'Le Thu Ha', 'An Phu Foods', 'web', 120, 'manager', 4), L('ld3', 'Pham Quoc Bao', 'Dong Nam Retail', 'zalo', 60, 'manager', 3),
    L('ld4', 'Nguyen Mai', 'Hoa Sen Cold Storage', 'web', 40, 'staff', 1), L('ld5', 'Vo Thanh', 'Viet Pack', 'event', 300, 'director', 5), L('ld6', 'Do Khanh', 'Sai Gon Print', 'web', 15, 'staff', 1),
    L('ld7', 'Bui Lan', 'Thanh Cong Garment', 'email', 500, 'director', 7), L('ld8', 'Ly Tuan', 'Song Hong Trading', 'zalo', 35, 'manager', 2, { unsubscribed: true }), L('ld9', 'Ho Diep', 'Nam Viet Steel', 'event', 220, 'manager', 4),
    L('ld10', 'Dang Phuc', 'Cuu Long Rice', 'web', 80, 'staff', 2, { consent: false }), L('ld11', 'Mai Quyen', 'Phuong Nam Tech', 'webinar', 150, 'manager', 5), L('ld12', 'Cao Duy', 'Tan Binh Auto', 'email', 90, 'staff', 1),
  ];
  const rules = [
    { id: 'r1', field: 'role', op: 'in', value: 'director,manager', points: 25 }, { id: 'r2', field: 'size', op: '>=', value: 100, points: 20 },
    { id: 'r3', field: 'visits', op: '>=', value: 3, points: 20 }, { id: 'r4', field: 'source', op: 'in', value: 'webinar,event', points: 15 },
  ];
  const segments = [
    { id: 'sg1', name: 'Decision makers', rules: [{ field: 'role', op: 'in', value: 'director,manager' }] },
    { id: 'sg2', name: 'Mid-size and up', rules: [{ field: 'size', op: '>=', value: 100 }] },
    { id: 'sg3', name: 'Engaged on Zalo', rules: [{ field: 'source', op: '=', value: 'zalo' }] },
  ];
  const campaigns = [
    { id: 'cp1', name: 'Autumn webinar invitation', channel: 'email', segment: 'sg1', status: 'done', budget: 15000000, spend: 12000000, sent: 8, opens: 3, clicks: 1, leads: 1, revenue: 48000000, startedAt: d(-40) },
    { id: 'cp2', name: 'Zalo OA product tips', channel: 'zalo', segment: 'sg3', status: 'done', budget: 6000000, spend: 5000000, sent: 2, opens: 1, clicks: 0, leads: 0, revenue: 0, startedAt: d(-20) },
    { id: 'cp3', name: 'Logistics fair booth', channel: 'event', segment: null, status: 'done', budget: 60000000, spend: 52000000, sent: 120, opens: 120, clicks: 60, leads: 18, revenue: 150000000, startedAt: d(-60) },
    { id: 'cp4', name: 'IoT gateway launch mail', channel: 'email', segment: 'sg2', status: 'draft', budget: 10000000, spend: 0, sent: 0, opens: 0, clicks: 0, leads: 0, revenue: 0, startedAt: null },
  ];
  return { ...EMPTY, leads, rules, segments, campaigns, touches: [{ customer: 'Minh Long Logistics', campaigns: ['cp3', 'cp1'], revenue: 90000000 }, { customer: 'Thanh Cong Garment', campaigns: ['cp3'], revenue: 60000000 }, { customer: 'An Phu Foods', campaigns: ['cp1', 'cp2'], revenue: 48000000 }] };
}
