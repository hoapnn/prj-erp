// Sample data: the assembly line's equipment, its sensors and its maintenance history.
import { TODAY_ISO, addDays } from '../../../platform/format';

const at = (days, hhmm) => `${addDays(TODAY_ISO, days)}T${hhmm}`;

export function seedMaintenance(tenantId) {
  if (tenantId !== 'vvs') return { equipment: [], devices: [], rules: [], series: {}, workOrders: [], pmPlans: [], parts: [], settings: { rate: 150000 }, alerts: [] };
  const equipment = [
    { id: 'eq-smt', code: 'SMT-01', name: 'SMT pick & place', line: 'SMT line', value: 1800000000, runHoursPerDay: 16, meterHours: 5120, owner: 'u-quan' },
    { id: 'eq-oven', code: 'OVN-01', name: 'Reflow oven', line: 'SMT line', value: 650000000, runHoursPerDay: 16, meterHours: 4890, owner: 'u-quan' },
    { id: 'eq-burn', code: 'BRN-01', name: 'Burn-in chamber', line: 'Test', value: 280000000, runHoursPerDay: 20, meterHours: 7200, owner: 'u-quan' },
    { id: 'eq-comp', code: 'CMP-01', name: 'Air compressor', line: 'Utilities', value: 95000000, runHoursPerDay: 12, meterHours: 3300, owner: 'u-thinh' },
    { id: 'eq-fork', code: 'FLT-01', name: 'Forklift 2.5 t', line: 'Warehouse', value: 420000000, runHoursPerDay: 6, meterHours: 2100, owner: 'u-quan' },
  ];
  const devices = [
    { id: 'dv1', name: 'SMT vibration sensor', asset: 'eq-smt', metric: 'vibration', unit: 'mm/s', protocol: 'MQTT', status: 'online', lastSeen: at(0, '13:58') },
    { id: 'dv2', name: 'Oven bearing temperature', asset: 'eq-oven', metric: 'temperature', unit: '°C', protocol: 'OPC-UA', status: 'online', lastSeen: at(0, '13:59') },
    { id: 'dv3', name: 'Chamber temperature', asset: 'eq-burn', metric: 'temperature', unit: '°C', protocol: 'OPC-UA', status: 'online', lastSeen: at(0, '13:59') },
    { id: 'dv4', name: 'Compressor pressure', asset: 'eq-comp', metric: 'pressure', unit: 'bar', protocol: 'Modbus', status: 'online', lastSeen: at(0, '13:57') },
    { id: 'dv5', name: 'SMT power meter', asset: 'eq-smt', metric: 'energy', unit: 'kWh', protocol: 'MQTT', status: 'offline', lastSeen: at(-2, '22:10') },
  ];
  const rules = [
    { id: 'rl1', asset: 'eq-smt', metric: 'vibration', op: '>', value: 8, unit: 'mm/s', severity: 'high', active: true },
    { id: 'rl2', asset: 'eq-oven', metric: 'temperature', op: '>', value: 85, unit: '°C', severity: 'high', active: true },
    { id: 'rl3', asset: 'eq-burn', metric: 'temperature', op: '>', value: 90, unit: '°C', severity: 'medium', active: true },
    { id: 'rl4', asset: 'eq-comp', metric: 'pressure', op: '<', value: 5.5, unit: 'bar', severity: 'medium', active: true },
  ];
  const wave = (base, amp, n, drift = 0) => Array.from({ length: n }, (_, i) => Math.round((base + Math.sin(i / 2) * amp + drift * i) * 100) / 100);
  const series = {
    'eq-smt|vibration': wave(5.2, 0.5, 24),
    'eq-oven|temperature': wave(70, 0.4, 24, 0.5), // creeping up: ~3 more readings to the limit
    'eq-burn|temperature': wave(72, 1.2, 24),
    'eq-comp|pressure': wave(7.2, 0.15, 24),
  };
  const wo = (id, n, asset, type, title, status, extra = {}) => ({ id, number: `WO-${String(n).padStart(4, '0')}`, asset, type, title, status, priority: 'medium', reportedAt: at(-10, '08:00'), startedAt: null, doneAt: null, downMin: 0, laborHours: 0, parts: [], tech: null, source: 'manual', cause: '', notes: '', plan: null, ...extra });
  const workOrders = [
    wo('w1', 1, 'eq-smt', 'cm', 'Feeder jam: nozzle replaced', 'closed', { priority: 'high', reportedAt: at(-40, '08:10'), startedAt: at(-40, '08:40'), doneAt: at(-40, '11:10'), downMin: 180, laborHours: 2, tech: 'u-quan', source: 'qr', cause: 'wear', parts: [{ partId: 'p-noz', qty: 2, cost: 350000 }] }),
    wo('w2', 2, 'eq-smt', 'cm', 'Conveyor belt slipping', 'closed', { priority: 'medium', reportedAt: at(-18, '14:00'), startedAt: at(-18, '14:30'), doneAt: at(-18, '16:00'), downMin: 120, laborHours: 1.5, tech: 'u-quan', source: 'qr', cause: 'wear', parts: [{ partId: 'p-belt', qty: 1, cost: 620000 }] }),
    wo('w3', 3, 'eq-oven', 'cm', 'Exhaust fan bearing noise', 'closed', { priority: 'high', reportedAt: at(-25, '09:00'), startedAt: at(-25, '09:20'), doneAt: at(-25, '15:00'), downMin: 330, laborHours: 4, tech: 'u-quan', source: 'iot', cause: 'lubrication', parts: [{ partId: 'p-brg', qty: 2, cost: 280000 }] }),
    wo('w4', 4, 'eq-comp', 'pm', 'Quarterly service: filters and oil', 'closed', { reportedAt: at(-30, '08:00'), startedAt: at(-30, '08:30'), doneAt: at(-30, '11:00'), laborHours: 2.5, tech: 'u-quan', source: 'schedule', plan: 'pm-comp', parts: [{ partId: 'p-oil', qty: 1, cost: 450000 }, { partId: 'p-flt', qty: 2, cost: 180000 }] }),
    wo('w5', 5, 'eq-burn', 'cm', 'Chamber door seal leaking heat', 'in_progress', { priority: 'medium', reportedAt: at(0, '07:50'), startedAt: at(0, '10:00'), tech: 'u-quan', source: 'qr', downMin: 0 }),
    wo('w6', 6, 'eq-fork', 'cm', 'Hydraulic hose weeping', 'open', { priority: 'low', reportedAt: at(0, '12:30'), source: 'qr' }),
  ];
  const pmPlans = [
    { id: 'pm-smt', asset: 'eq-smt', title: 'Nozzle and feeder service', every: { hours: 5000 }, lastHours: 0, lastDone: addDays(TODAY_ISO, -200), lead: 7, parts: [{ partId: 'p-noz', qty: 4 }] },
    { id: 'pm-oven', asset: 'eq-oven', title: 'Conveyor chain and fan lubrication', every: { days: 90 }, lastDone: addDays(TODAY_ISO, -85), lead: 7, parts: [{ partId: 'p-oil', qty: 1 }] },
    { id: 'pm-burn', asset: 'eq-burn', title: 'Calibrate temperature probes', every: { days: 180 }, lastDone: addDays(TODAY_ISO, -60), lead: 14, parts: [] },
    { id: 'pm-comp', asset: 'eq-comp', title: 'Quarterly service: filters and oil', every: { days: 90 }, lastDone: addDays(TODAY_ISO, -30), lead: 7, parts: [{ partId: 'p-oil', qty: 1 }, { partId: 'p-flt', qty: 2 }] },
    { id: 'pm-fork', asset: 'eq-fork', title: '250-hour inspection', every: { hours: 250 }, lastHours: 1900, lastDone: addDays(TODAY_ISO, -40), lead: 7, parts: [{ partId: 'p-flt', qty: 1 }] },
  ];
  const parts = [
    { id: 'p-noz', sku: 'SP-NOZ', name: 'SMT nozzle set', stock: 6, reserved: 0, cost: 350000 }, { id: 'p-belt', sku: 'SP-BELT', name: 'Conveyor belt', stock: 2, reserved: 0, cost: 620000 },
    { id: 'p-brg', sku: 'SP-BRG', name: 'Bearing 6204', stock: 8, reserved: 0, cost: 140000 }, { id: 'p-oil', sku: 'SP-OIL', name: 'Compressor oil 5 L', stock: 3, reserved: 0, cost: 450000 },
    { id: 'p-flt', sku: 'SP-FLT', name: 'Air / oil filter', stock: 5, reserved: 0, cost: 90000 }, { id: 'p-seal', sku: 'SP-SEAL', name: 'Door seal 2 m', stock: 1, reserved: 0, cost: 800000 },
  ];
  return { equipment, devices, rules, series, workOrders, pmPlans, parts, settings: { rate: 150000 }, alerts: [] };
}
