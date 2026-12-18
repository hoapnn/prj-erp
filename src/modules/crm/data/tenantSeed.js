// Small CRM data sets for the customer tenants, so the demo shows that every organization has its own records.
import { CONNECTIONS } from './channels';

const disconnected = () => Object.fromEntries(Object.entries(CONNECTIONS).map(([k, v]) => [k, { status: 'disconnected', settings: v.settings, ...(v.rules ? { rules: v.rules } : {}) }]));

const SETS = {
  anphu: {
    contacts: [
      ['Vũ Hoàng Yến', 'Purchasing Manager', 'Bách Hóa Xanh', 'customer', 'ap-quang', '2026-11-18'],
      ['Ngô Đức Thắng', 'Category Buyer', 'Co.opmart', 'prospect', 'ap-dung', '2026-11-12'],
      ['Lý Thanh Tâm', 'Owner', 'Tâm Café Chain', 'prospect', 'ap-khang', '2026-11-20'],
      ['Đinh Bảo Châu', 'F&B Director', 'Rex Hotel', 'lead', 'ap-dung', '2026-11-21'],
      ['Hà Minh Triết', 'Procurement', 'GS25 Vietnam', 'lead', 'ap-khang', '2026-11-16'],
    ],
    deals: [
      ['Q1 dried fruit supply', 0, 'ap-quang', 48, 'negotiation', '2026-12-05'],
      ['Private label snacks', 1, 'ap-dung', 31, 'proposal', '2026-12-18'],
      ['Café chain pastry contract', 2, 'ap-khang', 12, 'qualified', '2027-01-10'],
      ['Hotel breakfast range', 3, 'ap-dung', 9, 'lead', '2027-01-20'],
      ['Convenience store pilot', 4, 'ap-khang', 15, 'won', '2026-11-14'],
    ],
    tasks: [
      ['Send price list to Bách Hóa Xanh', 'email', '2026-11-23', 0, 'ap-quang', 'high'],
      ['Tasting session at Rex Hotel', 'meeting', '2026-11-25', 3, 'ap-dung', 'medium'],
      ['Follow up GS25 pilot results', 'call', '2026-11-20', 4, 'ap-khang', 'high'],
    ],
  },
  minhlong: {
    contacts: [
      ['Kiều Văn Hải', 'Supply Chain Lead', 'Thép Hòa Phát Hải Dương', 'prospect', 'ml-yen', '2026-11-19'],
      ['Mạc Thị Ngân', 'Logistics Manager', 'May 10 Garment', 'lead', 'ml-duc', '2026-11-22'],
    ],
    deals: [
      ['Haiphong port trucking', 0, 'ml-yen', 22, 'proposal', '2026-12-12'],
      ['Garment export consolidation', 1, 'ml-duc', 8, 'lead', '2027-01-05'],
    ],
    tasks: [['Prepare trucking quote', 'todo', '2026-11-24', 0, 'ml-yen', 'high']],
  },
  hoabinh: {
    contacts: [['Lương Quốc Việt', 'Interior Designer', 'Việt Decor Studio', 'customer', 'hb-phuc', '2026-10-02']],
    deals: [['Showroom furniture set', 0, 'hb-phuc', 6, 'won', '2026-10-01']],
    tasks: [],
  },
};

export function tenantSeed(tenantId) {
  const s = SETS[tenantId] || { contacts: [], deals: [], tasks: [] };
  const contacts = s.contacts.map(([name, title, company, status, owner, lastContact], i) => ({
    id: `${tenantId}-c${i + 1}`, name, title, company, status, owner, lastContact, created: '2026-11-01', source: 'outbound',
    email: `${name.split(' ').at(-1).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')}@example.vn`, phone: '',
  }));
  const deals = s.deals.map(([name, ci, owner, value, stage, close], i) => ({ id: `${tenantId}-d${i + 1}`, name, company: contacts[ci].company, contact: contacts[ci].id, owner, value, stage, close }));
  const tasks = s.tasks.map(([title, type, due, ci, owner, priority], i) => ({ id: `${tenantId}-t${i + 1}`, title, type, due, time: null, contact: contacts[ci]?.id || null, owner, priority, done: false }));
  return { contacts, deals, tasks, events: [], conversations: [], connections: disconnected() };
}
