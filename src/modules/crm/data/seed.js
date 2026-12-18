// Demo data for the Vạn Vật Số CRM module. "Today" in the demo is Monday, Nov 23, 2026.
// Amounts are in thousands of USD (52 → $52K).

export const REPS = [
  { id: 'ava', name: 'Ava Patel', role: 'Head of Sales', initials: 'AP' },
  { id: 'marcus', name: 'Marcus Chen', role: 'Account Executive', initials: 'MC' },
  { id: 'lena', name: 'Lena Okafor', role: 'Account Executive', initials: 'LO' },
  { id: 'diego', name: 'Diego Ruiz', role: 'Account Executive', initials: 'DR' },
];

// source: referral | outbound | organic | events | paid
// status: lead | prospect | customer
export const CONTACTS = [
  { id: 'c1', name: 'Chloe Martin', title: 'VP Operations', company: 'Pinecrest Bank', email: 'chloe.martin@pinecrest.com', phone: '+1 415 555 0142', source: 'referral', status: 'prospect', owner: 'ava', lastContact: '2026-11-20', created: '2026-08-04' },
  { id: 'c2', name: 'Jonas Weber', title: 'CFO', company: 'Pinecrest Bank', email: 'j.weber@pinecrest.com', phone: '+1 415 555 0178', source: 'referral', status: 'prospect', owner: 'ava', lastContact: '2026-11-09', created: '2026-08-04' },
  { id: 'c3', name: 'Mateo Silva', title: 'Head of Logistics', company: 'Orbital Freight', email: 'mateo@orbitalfreight.io', phone: '+1 312 555 0119', source: 'outbound', status: 'prospect', owner: 'ava', lastContact: '2026-11-13', created: '2026-09-02' },
  { id: 'c4', name: 'Samuel Adeyemi', title: 'CISO', company: 'Cobalt Security', email: 'samuel@cobaltsec.com', phone: '+1 646 555 0163', source: 'events', status: 'prospect', owner: 'diego', lastContact: '2026-11-18', created: '2026-09-21' },
  { id: 'c5', name: 'Victor Alvarez', title: 'Procurement Lead', company: 'Helios Energy', email: 'valvarez@helios.energy', phone: '+1 713 555 0190', source: 'organic', status: 'customer', owner: 'marcus', lastContact: '2026-11-19', created: '2025-11-10' },
  { id: 'c6', name: 'Priya Raman', title: 'Director of IT', company: 'Lumen Health', email: 'priya.raman@lumenhealth.org', phone: '+1 617 555 0107', source: 'organic', status: 'customer', owner: 'lena', lastContact: '2026-11-17', created: '2026-06-12' },
  { id: 'c7', name: 'Hannah Brooks', title: 'Founder', company: 'Northwind Studio', email: 'hannah@northwind.studio', phone: '+1 503 555 0125', source: 'referral', status: 'customer', owner: 'ava', lastContact: '2026-11-16', created: '2026-07-01' },
  { id: 'c8', name: 'Kenji Watanabe', title: 'COO', company: 'Atlas Retail', email: 'kenji.w@atlasretail.com', phone: '+1 206 555 0156', source: 'outbound', status: 'customer', owner: 'marcus', lastContact: '2026-11-20', created: '2026-07-19' },
  { id: 'c9', name: 'Sofia Rossi', title: 'Head of Product', company: 'Vertex Labs', email: 'sofia@vertexlabs.ai', phone: '+1 650 555 0181', source: 'organic', status: 'customer', owner: 'marcus', lastContact: '2026-11-12', created: '2026-08-27' },
  { id: 'c10', name: "Liam O'Connor", title: 'Operations Manager', company: 'Harbor Logistics', email: 'liam@harborlogistics.com', phone: '+1 617 555 0133', source: 'events', status: 'customer', owner: 'lena', lastContact: '2026-11-13', created: '2026-08-15' },
  { id: 'c11', name: 'Amara Nwosu', title: 'CMO', company: 'Brightline Media', email: 'amara@brightline.media', phone: '+1 404 555 0172', source: 'paid', status: 'prospect', owner: 'lena', lastContact: '2026-11-18', created: '2026-10-08' },
  { id: 'c12', name: 'Elena Petrova', title: 'CTO', company: 'Quantum Dynamics', email: 'elena@quantumdyn.com', phone: '+1 512 555 0148', source: 'outbound', status: 'lead', owner: 'ava', lastContact: '2026-11-11', created: '2026-11-03' },
  { id: 'c13', name: 'Noah Fischer', title: 'Managing Partner', company: 'Summit Partners', email: 'noah@summitpartners.vc', phone: '+1 212 555 0115', source: 'referral', status: 'customer', owner: 'ava', lastContact: '2026-11-10', created: '2026-09-09' },
  { id: 'c14', name: 'Isabel Moreno', title: 'Revenue Director', company: 'Coral Hotels', email: 'isabel@coralhotels.com', phone: '+1 305 555 0166', source: 'events', status: 'prospect', owner: 'lena', lastContact: '2026-11-23', created: '2026-10-14' },
  { id: 'c15', name: 'Ryan Park', title: 'CEO', company: 'Fjord Analytics', email: 'ryan@fjordanalytics.co', phone: '+1 720 555 0121', source: 'organic', status: 'prospect', owner: 'marcus', lastContact: '2026-11-17', created: '2026-10-21' },
  { id: 'c16', name: 'Grace Liu', title: 'Head of Claims', company: 'Maple Insurance', email: 'grace.liu@mapleins.com', phone: '+1 416 555 0194', source: 'paid', status: 'prospect', owner: 'diego', lastContact: '2026-11-13', created: '2026-10-29' },
  { id: 'c17', name: 'Omar Haddad', title: 'VP Engineering', company: 'Sable Robotics', email: 'omar@sablerobotics.com', phone: '+1 408 555 0138', source: 'outbound', status: 'lead', owner: 'marcus', lastContact: '2026-11-12', created: '2026-11-05' },
  { id: 'c18', name: 'Zoe Laurent', title: 'Procurement', company: 'Lumen Health', email: 'zoe.laurent@lumenhealth.org', phone: '+1 617 555 0186', source: 'organic', status: 'customer', owner: 'diego', lastContact: '2026-11-17', created: '2026-06-30' },
  { id: 'c19', name: 'Daniel Kim', title: 'IT Manager', company: 'Cobalt Security', email: 'daniel.kim@cobaltsec.com', phone: '+1 646 555 0109', source: 'events', status: 'prospect', owner: 'diego', lastContact: '2026-11-18', created: '2026-09-21' },
  { id: 'c20', name: 'Fatima Zahra', title: 'Head of Partnerships', company: 'Nimbus Cloud', email: 'fatima@nimbuscloud.dev', phone: '+1 415 555 0151', source: 'referral', status: 'lead', owner: 'lena', lastContact: '2026-11-16', created: '2026-11-09' },
  { id: 'c21', name: 'Lucas Becker', title: 'Plant Director', company: 'Ironclad Manufacturing', email: 'l.becker@ironclad-mfg.com', phone: '+1 313 555 0177', source: 'outbound', status: 'lead', owner: 'diego', lastContact: '2026-11-19', created: '2026-11-12' },
  { id: 'c22', name: 'Mia Johansson', title: 'Marketing Lead', company: 'Aurora Travel', email: 'mia@auroratravel.se', phone: '+46 8 555 0129', source: 'paid', status: 'lead', owner: 'lena', lastContact: '2026-11-20', created: '2026-11-16' },
  { id: 'c23', name: 'Ethan Wright', title: 'Project Director', company: 'Granite Construction', email: 'ewright@graniteco.com', phone: '+1 602 555 0144', source: 'events', status: 'lead', owner: 'ava', lastContact: '2026-11-21', created: '2026-11-18' },
  { id: 'c24', name: 'Nora Lindqvist', title: 'Data Lead', company: 'Vertex Labs', email: 'nora@vertexlabs.ai', phone: '+1 650 555 0103', source: 'organic', status: 'customer', owner: 'marcus', lastContact: '2026-11-12', created: '2026-08-27' },
];

// stage: lead | qualified | proposal | negotiation | won
export const DEALS = [
  // Negotiation
  { id: 'd1', name: 'Core platform expansion', company: 'Pinecrest Bank', contact: 'c1', owner: 'ava', value: 52, stage: 'negotiation', close: '2026-11-27' },
  { id: 'd2', name: 'Renewal + analytics add-on', company: 'Helios Energy', contact: 'c5', owner: 'marcus', value: 38.5, stage: 'negotiation', close: '2026-11-25' },
  // Proposal
  { id: 'd3', name: 'Clinic network rollout', company: 'Lumen Health', contact: 'c6', owner: 'lena', value: 29, stage: 'proposal', close: '2026-11-30' },
  { id: 'd4', name: 'Fleet tracking suite', company: 'Orbital Freight', contact: 'c3', owner: 'ava', value: 23, stage: 'proposal', close: '2026-12-11' },
  { id: 'd5', name: 'Team plan · 40 seats', company: 'Brightline Media', contact: 'c11', owner: 'lena', value: 12.2, stage: 'proposal', close: '2026-12-16' },
  // Qualified
  { id: 'd6', name: 'Zero-trust bundle', company: 'Cobalt Security', contact: 'c4', owner: 'diego', value: 71.5, stage: 'qualified', close: '2026-11-29' },
  { id: 'd7', name: 'Revenue management pilot', company: 'Coral Hotels', contact: 'c14', owner: 'lena', value: 26, stage: 'qualified', close: '2026-12-15' },
  { id: 'd8', name: 'Data workspace', company: 'Fjord Analytics', contact: 'c15', owner: 'marcus', value: 22.5, stage: 'qualified', close: '2026-12-18' },
  { id: 'd9', name: 'Claims automation', company: 'Maple Insurance', contact: 'c16', owner: 'diego', value: 18, stage: 'qualified', close: '2027-01-12' },
  // Lead
  { id: 'd10', name: 'Enterprise license', company: 'Quantum Dynamics', contact: 'c12', owner: 'ava', value: 96, stage: 'lead', close: '2027-01-30' },
  { id: 'd11', name: 'Factory analytics', company: 'Sable Robotics', contact: 'c17', owner: 'marcus', value: 72, stage: 'lead', close: '2027-02-14' },
  { id: 'd12', name: 'Plant operations suite', company: 'Ironclad Manufacturing', contact: 'c21', owner: 'diego', value: 61.3, stage: 'lead', close: '2027-02-20' },
  { id: 'd13', name: 'Partner program', company: 'Nimbus Cloud', contact: 'c20', owner: 'lena', value: 48, stage: 'lead', close: '2027-01-22' },
  { id: 'd14', name: 'Project hub', company: 'Granite Construction', contact: 'c23', owner: 'ava', value: 41, stage: 'lead', close: '2027-03-03' },
  { id: 'd15', name: 'Marketing seats', company: 'Aurora Travel', contact: 'c22', owner: 'lena', value: 30, stage: 'lead', close: '2027-01-09' },
  // Won this quarter
  { id: 'd16', name: 'Studio workspace', company: 'Northwind Studio', contact: 'c7', owner: 'ava', value: 39.6, stage: 'won', close: '2026-10-14' },
  { id: 'd17', name: 'Portfolio CRM', company: 'Summit Partners', contact: 'c13', owner: 'ava', value: 27.5, stage: 'won', close: '2026-11-06' },
  { id: 'd18', name: 'Store ops rollout', company: 'Atlas Retail', contact: 'c8', owner: 'marcus', value: 30.2, stage: 'won', close: '2026-10-22' },
  { id: 'd19', name: 'Product analytics', company: 'Vertex Labs', contact: 'c9', owner: 'marcus', value: 18, stage: 'won', close: '2026-11-12' },
  { id: 'd20', name: 'Warehouse suite', company: 'Harbor Logistics', contact: 'c10', owner: 'lena', value: 34.5, stage: 'won', close: '2026-10-30' },
  { id: 'd21', name: 'Pilot license', company: 'Lumen Health', contact: 'c18', owner: 'diego', value: 21.5, stage: 'won', close: '2026-10-09' },
];

// type: call | email | meeting | todo ; priority: high | medium | low
export const TASKS = [
  { id: 't1', owner: 'ava', title: 'Update Q4 forecast', type: 'todo', due: '2026-11-21', time: null, contact: null, priority: 'medium', done: false },
  { id: 't2', owner: 'ava', title: 'Check in with Orbital Freight', type: 'call', due: '2026-11-22', time: null, contact: 'c3', priority: 'high', done: false },
  { id: 't3', owner: 'ava', title: 'Follow up on Pinecrest proposal', type: 'email', due: '2026-11-23', time: '10:30', contact: 'c1', priority: 'high', done: false },
  { id: 't4', owner: 'diego', title: 'Discovery call with Cobalt Security', type: 'call', due: '2026-11-23', time: '13:00', contact: 'c4', priority: 'high', done: false },
  { id: 't5', owner: 'marcus', title: 'Send Helios renewal redlines', type: 'email', due: '2026-11-23', time: '15:30', contact: 'c5', priority: 'high', done: false },
  { id: 't6', owner: 'lena', title: 'Prep demo for Lumen Health', type: 'todo', due: '2026-11-23', time: '17:00', contact: 'c6', priority: 'medium', done: false },
  { id: 't7', owner: 'ava', title: 'Send recap to Coral Hotels', type: 'email', due: '2026-11-23', time: '09:00', contact: 'c14', priority: 'low', done: true },
  { id: 't8', owner: 'ava', title: 'Quarterly review with Northwind', type: 'meeting', due: '2026-11-24', time: '11:00', contact: 'c7', priority: 'medium', done: false },
  { id: 't9', owner: 'marcus', title: 'Intro call with Sable Robotics', type: 'call', due: '2026-11-25', time: '09:30', contact: 'c17', priority: 'low', done: false },
  { id: 't10', owner: 'marcus', title: 'Send pricing to Fjord Analytics', type: 'email', due: '2026-11-25', time: '14:00', contact: 'c15', priority: 'medium', done: false },
  { id: 't11', owner: 'ava', title: 'Negotiation sync with Pinecrest', type: 'meeting', due: '2026-11-26', time: '10:00', contact: 'c2', priority: 'high', done: false },
  { id: 't12', owner: 'ava', title: 'Share case study with Quantum', type: 'email', due: '2026-11-27', time: null, contact: 'c12', priority: 'low', done: false },
  { id: 't13', owner: 'marcus', title: 'Onboarding call with Atlas Retail', type: 'call', due: '2026-11-20', time: '16:00', contact: 'c8', priority: 'medium', done: true },
  { id: 't14', owner: 'lena', title: 'Log notes for Harbor Logistics', type: 'todo', due: '2026-11-19', time: null, contact: 'c10', priority: 'low', done: true },
];

// Extra calendar entries that are not tasks
export const EVENTS = [
  { id: 'e1', title: 'Team stand-up', day: '2026-11-23', start: '09:00', end: '09:30', kind: 'internal' },
  { id: 'e2', title: 'Team stand-up', day: '2026-11-24', start: '09:00', end: '09:30', kind: 'internal' },
  { id: 'e3', title: 'Team stand-up', day: '2026-11-25', start: '09:00', end: '09:30', kind: 'internal' },
  { id: 'e4', title: 'Team stand-up', day: '2026-11-26', start: '09:00', end: '09:30', kind: 'internal' },
  { id: 'e5', title: 'Pipeline review', day: '2026-11-27', start: '15:00', end: '16:00', kind: 'internal' },
  { id: 'e6', title: '1:1 with Marcus', day: '2026-11-24', start: '14:00', end: '14:30', kind: 'internal' },
  { id: 'e7', title: 'Lumen Health demo', day: '2026-11-24', start: '16:00', end: '17:00', kind: 'meeting' },
  { id: 'e8', title: 'Forecast call · leadership', day: '2026-11-26', start: '13:30', end: '14:30', kind: 'internal' },
];

export const NOTIFICATIONS = [
  { id: 'n1', title: 'Helios Energy opened your renewal proposal', meta: '12 min ago', kind: 'deal', read: false },
  { id: 'n2', title: 'Marcus moved Vertex Labs to Won', meta: '2 hours ago', kind: 'won', read: false },
  { id: 'n3', title: 'New lead: Ethan Wright · Granite Construction', meta: 'Yesterday', kind: 'lead', read: true },
  { id: 'n4', title: '"Update Q4 forecast" is 2 days overdue', meta: 'Yesterday', kind: 'task', read: true },
];

export const REVENUE_SERIES = {
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  // closed-won revenue ($K); index 11 (Dec) is a forecast
  revenue: [96, 104, 98, 121, 131, 128, 138, 146, 143, 156, 164, 176],
  target: [101, 105, 109, 113, 117, 121, 125, 129, 133, 137, 141, 145],
  deals: [3, 4, 3, 5, 6, 5, 6, 7, 6, 8, 9, 10],
  dealsTarget: [4, 4, 4.5, 5, 5, 5.5, 6, 6, 6.5, 7, 7, 7.5],
};

export const REPORT_SERIES = {
  months6: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
  created6: [24, 29, 31, 28, 33, 35],
  won6: [8, 10, 11, 9, 11, 12],
  months12: ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
  created12: [18, 20, 22, 21, 25, 26, 24, 29, 31, 28, 33, 35],
  won12: [5, 6, 7, 6, 8, 9, 8, 10, 11, 9, 11, 12],
};

export const SPARKS = {
  revenue: [8, 10, 9, 13, 12, 15, 14, 17, 18, 21],
  pipeline: [6, 7, 7, 8, 10, 9, 11, 12, 14, 16],
  winrate: [5, 7, 6, 9, 8, 10, 12, 11, 14, 13],
  leads: [3, 6, 4, 8, 5, 9, 7, 11, 8, 12],
  deals: [2, 3, 3, 4, 5, 5, 6, 7, 7, 8],
  cycle: [16, 15, 15, 13, 13, 12, 11, 11, 10, 9],
  coverage: [5, 5, 6, 5, 6, 6, 7, 7, 8, 11],
};
