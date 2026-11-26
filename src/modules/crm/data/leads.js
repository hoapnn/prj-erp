// Lead records: the stages a lead goes through before it is converted, and the extra profile the demo leads start
// with. Leads are CRM contacts with status 'lead'; everything here sits on the contact record, so a lead keeps its
// history when it is converted into a prospect with a deal.

/** Working stages of an open lead, in order. Progress is the share of the path a lead has covered. */
export const LEAD_STAGES = ['new', 'attempted', 'working', 'nurturing', 'qualified'];
export const leadStageOf = (c) => (LEAD_STAGES.includes(c?.leadStage) ? c.leadStage : 'new');
export const leadProgress = (c) => Math.round(((LEAD_STAGES.indexOf(leadStageOf(c)) + 1) / LEAD_STAGES.length) * 100);

export const RATINGS = ['cold', 'warm', 'hot'];
export const DISQUALIFY_REASONS = ['budget', 'need', 'competitor', 'unreachable', 'duplicate', 'other'];
export const ACTIVITY_KINDS = ['note', 'email', 'task', 'call', 'meeting', 'sms', 'chat'];

/** A lead's state in the funnel: open, converted (now a prospect or customer) or disqualified */
export const leadStatus = (c) => (c.converted ? 'converted' : c.disqualified ? 'disqualified' : 'open');
/** Whether a contact belongs on the Leads page */
export const isLeadRecord = (c) => c.status === 'lead' || !!c.converted;

// local time, like the demo clock
const at = (iso, hm = '09:00') => new Date(`${iso}T${hm}:00`).getTime();

// Extra profile of the host tenant's demo leads (c12, c17, c20, c21, c22, c23). Saved edits override these.
const SEED = {
  c12: {
    leadStage: 'working', rating: 'hot',
    emails: ['elena.petrova@quantumdyn.com'], phones: ['+1 512 555 0199'],
    address: '401 Congress Ave, Suite 1540, Austin, TX 78701, United States',
    description: 'Evaluating a company-wide CRM and approval workflow to replace spreadsheets across three offices.',
    industry: 'Technology', revenue: 42000000, employees: 320, companyPhones: ['+1 512 555 0100'], websites: ['https://quantumdyn.com'],
    updated: at('2026-11-20', '16:40'),
    activities: [
      { id: 'la1', kind: 'meeting', by: 'ava', at: at('2026-11-20', '16:27'), subject: 'Demo of CRM and approvals', text: 'Showed contacts, the deal board and the approval flow for discounts.\nElena asked about:\n- linking to their accounting software\n- monthly reports by region\n- per-region access for managers\nShe wants a proposal with pricing for 120 seats.' },
      { id: 'la2', kind: 'call', by: 'ava', at: at('2026-11-17', '10:05'), subject: 'Discovery call', text: 'Current setup is spreadsheets plus email. Pain points: no history when people leave, slow approvals. Booked a demo for Friday.' },
      { id: 'la3', kind: 'email', by: 'ava', at: at('2026-11-11', '14:12'), subject: 'Intro and case study', text: 'Sent an intro and the logistics case study. Elena replied asking for a demo slot next week.' },
      { id: 'la4', kind: 'note', by: 'ava', at: at('2026-11-03', '09:30'), text: 'Met at the Austin SaaS meetup. Budget approved for Q1; decision with the CFO.' },
    ],
  },
  c17: {
    leadStage: 'attempted', rating: 'warm',
    address: '2150 N First St, San Jose, CA 95131, United States',
    description: 'Robotics maker looking for factory analytics; first contact through outbound sequence.',
    industry: 'Manufacturing', revenue: 18500000, employees: 140, websites: ['https://sablerobotics.com'],
    activities: [
      { id: 'la5', kind: 'call', by: 'marcus', at: at('2026-11-12', '11:20'), subject: 'No answer', text: 'Left a voicemail. Will try again after the intro call is confirmed.' },
      { id: 'la6', kind: 'email', by: 'marcus', at: at('2026-11-06', '08:45'), subject: 'Factory analytics for Sable', text: 'First outreach email with the two-minute product video.' },
    ],
  },
  c20: {
    leadStage: 'nurturing', rating: 'warm',
    industry: 'Cloud services', employees: 85, websites: ['https://nimbuscloud.dev'],
    description: 'Interested in a partner program; timing is after their funding round closes.',
    activities: [{ id: 'la7', kind: 'note', by: 'lena', at: at('2026-11-16', '15:00'), text: 'Not ready before February. Added to the monthly newsletter and set a check-in for January.' }],
  },
  c21: {
    leadStage: 'new', rating: 'cold', doNotCall: true,
    address: '8800 Michigan Ave, Detroit, MI 48210, United States',
    industry: 'Manufacturing', revenue: 96000000, employees: 1200, companyPhones: ['+1 313 555 0100'], websites: ['https://ironclad-mfg.com'],
    description: 'Asked to be contacted by email only.',
  },
  c22: { leadStage: 'new', rating: 'cold', industry: 'Travel', employees: 60, websites: ['https://auroratravel.se'] },
  c23: {
    leadStage: 'qualified', rating: 'hot', emails: ['ethan.wright@graniteco.com'],
    industry: 'Construction', revenue: 230000000, employees: 2100, companyPhones: ['+1 602 555 0100'], websites: ['https://graniteco.com'],
    description: 'Project hub for 14 active sites. Budget and decision maker confirmed; ready to convert.',
    activities: [{ id: 'la8', kind: 'meeting', by: 'ava', at: at('2026-11-21', '14:00'), subject: 'Qualification', text: 'Budget confirmed for January. Ethan is the decision maker with the CFO signing.' }],
  },
};

/** The contact with the demo profile underneath (saved fields win). Only the host tenant has the demo profile. */
export const withLeadSeed = (c, tenantId) => (c && tenantId === 'vvs' && SEED[c.id] ? { ...SEED[c.id], ...c } : c);
