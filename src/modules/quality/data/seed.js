// Sample data: incoming, in-process and final inspection at Vạn Vật Số's assembly line.
import { TODAY_ISO, addDays } from '../../../platform/format';

export function seedQuality(tenantId) {
  const empty = { plans: [], lots: [], inspections: [], spc: [], ncrs: [], capas: [], vendorBlocks: [], names: {}, handled: [] };
  if (tenantId !== 'vvs') return empty;
  const d = (n) => addDays(TODAY_ISO, n);
  const plans = [
    { id: 'pl-mcu', name: 'IQC · MCU ARM Cortex-M4', type: 'iqc', item: 'RM-MCU', aql: 1, characteristics: [{ id: 'c1', name: 'Package length', kind: 'var', lsl: 9.8, usl: 10.2, unit: 'mm' }, { id: 'c2', name: 'Pins and marking', kind: 'attr' }] },
    { id: 'pl-lte', name: 'IQC · LTE Cat-1 module', type: 'iqc', item: 'RM-LTE', aql: 0.65, characteristics: [{ id: 'c1', name: 'RF output power', kind: 'var', lsl: 21, usl: 24, unit: 'dBm' }, { id: 'c2', name: 'Visual', kind: 'attr' }] },
    { id: 'pl-enc', name: 'IQC · Gateway enclosure', type: 'iqc', item: 'RM-ENC-G', aql: 2.5, characteristics: [{ id: 'c1', name: 'Wall thickness', kind: 'var', lsl: 2.3, usl: 2.7, unit: 'mm' }, { id: 'c2', name: 'Surface finish', kind: 'attr' }] },
    { id: 'pl-smt', name: 'IPQC · SMT reflow', type: 'ipqc', item: 'PCB-G', aql: 1, characteristics: [{ id: 'c1', name: 'Reflow peak temperature', kind: 'var', lsl: 240, usl: 250, unit: '°C' }] },
    { id: 'pl-g1', name: 'OQC · Gateway G1 final test', type: 'oqc', item: 'GW-G1', aql: 0.65, characteristics: [{ id: 'c1', name: 'Functional test', kind: 'attr' }, { id: 'c2', name: 'LTE throughput', kind: 'var', lsl: 8, usl: '', unit: 'Mbit/s' }] },
  ];
  const lots = [
    { id: 'L-2611-001', lot: 'MCU-2611-A', item: 'RM-MCU', name: 'MCU ARM Cortex-M4', qty: 200, source: 'GRN', vendor: 'Shenzhen XT Components', date: d(-9), status: 'unrestricted', exp: '' },
    { id: 'L-2611-002', lot: 'LTE-2611-B', item: 'RM-LTE', name: 'LTE Cat-1 module', qty: 100, source: 'GRN', vendor: 'Quectel VN Distribution', date: d(-6), status: 'blocked', exp: '' },
    { id: 'L-2611-003', lot: 'ENC-2611-C', item: 'RM-ENC-G', name: 'Gateway enclosure', qty: 400, source: 'GRN', vendor: 'Binh Duong Plastics', date: d(-2), status: 'quarantine', exp: '' },
    { id: 'L-2611-004', lot: 'MCU-2611-D', item: 'RM-MCU', name: 'MCU ARM Cortex-M4', qty: 500, source: 'GRN', vendor: 'Shenzhen XT Components', date: d(-1), status: 'quarantine', exp: '' },
    { id: 'L-2611-005', lot: 'G1-2611-01', item: 'GW-G1', name: 'VVS Gateway G1', qty: 60, source: 'MO', vendor: '', date: d(0), status: 'quarantine', exp: '' },
  ];
  const insp = (id, number, plan, lot, date, defects, result, extra = {}) => ({ id, number, plan, lot, date, defects, result, inspector: 'u-hieu', measurements: [], ...extra });
  const inspections = [
    insp('qi1', 'QI-0001', 'pl-mcu', 'L-2611-001', d(-9), 1, 'accepted', { lotSize: 200, sample: 50, ac: 1, re: 2 }),
    insp('qi2', 'QI-0002', 'pl-lte', 'L-2611-002', d(-6), 3, 'rejected', { lotSize: 100, sample: 32, ac: 0, re: 1, ncr: 'n1' }),
    insp('qi3', 'QI-0003', 'pl-enc', 'L-2611-003', d(-2), null, 'open', { lotSize: 400, sample: 50, ac: 3, re: 4 }),
    insp('qi4', 'QI-0004', 'pl-mcu', 'L-2611-004', d(-1), null, 'open', { lotSize: 500, sample: 50, ac: 1, re: 2 }),
    insp('qi5', 'QI-0005', 'pl-g1', 'L-2611-005', d(0), null, 'open', { lotSize: 60, sample: 60, ac: 0, re: 1 }),
  ];
  // reflow temperature, subgroups of 4, drifting upwards at the end
  const base = [244.8, 245.2, 245.0, 244.9, 245.3, 245.1, 244.7, 245.0, 245.4, 245.6, 245.8, 246.1, 246.3, 246.6];
  const spc = base.map((m, i) => ({ id: `sp${i}`, plan: 'pl-smt', char: 'c1', date: d(-14 + i), values: [m - 0.6, m + 0.4, m - 0.2, m + 0.4].map((x) => Math.round(x * 10) / 10) }));
  const ncrs = [
    { id: 'n1', number: 'NCR-0001', inspection: 'qi2', lot: 'LTE-2611-B', item: 'RM-LTE', name: 'LTE Cat-1 module', vendor: 'Quectel VN Distribution', qty: 100, defect: 'RF output power below 21 dBm in 3 of 32 samples', severity: 'major', disposition: 'return', status: 'capa', opened: d(-6), owner: 'u-hieu', capa: 'c1' },
    { id: 'n2', number: 'NCR-0002', inspection: null, lot: 'G1-2611-00', item: 'GW-G1', name: 'VVS Gateway G1', vendor: '', qty: 4, defect: 'Antenna connector loose after burn-in', severity: 'minor', disposition: 'rework', status: 'open', opened: d(-3), owner: 'u-quan', capa: null },
  ];
  const capas = [
    { id: 'c1', number: 'CAPA-0001', ncr: 'n1', title: 'LTE module RF power out of range', whys: ['Output power low on 3 units', 'PA bias not calibrated at supplier', 'Supplier calibration step skipped on the new line'], rootCause: 'Supplier skipped RF calibration on a new line', actions: [{ id: 'a1', text: 'Supplier corrective action report', owner: 'u-hieu', due: d(5), done: false }, { id: 'a2', text: 'Add RF power check to every incoming lot for 3 months', owner: 'u-hieu', due: d(-2), done: true }], status: 'in_progress', effective: null, opened: d(-5) },
  ];
  return { plans, lots, inspections, spc, ncrs, capas, vendorBlocks: [], names: {}, handled: [] };
}
