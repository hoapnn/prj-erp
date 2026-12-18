import vi from './messages.vi';
// English dictionary of the HR module (registered with the platform i18n through the manifest)
export default {
  en: {
    hr: {
      name: 'People & HR',
      nav: { dashboard: 'Overview', employees: 'Employees', leave: 'Leave', attendance: 'Attendance', payroll: 'Payroll' },
      search: 'Search people…',
      requestLeave: 'Request leave',
      contract: { indefinite: 'Indefinite', fixed: 'Fixed term', probation: 'Probation' },
      leaveType: { annual: 'Annual leave', sick: 'Sick leave', unpaid: 'Unpaid leave', wedding: 'Wedding', bereavement: 'Bereavement', maternity: 'Maternity' },
      leaveStatus: { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled' },
      runStatus: { draft: 'Draft', pending: 'Waiting for approval', approved: 'Approved', paid: 'Paid' },
      dashboard: {
        eyebrow: 'People & HR', title: 'People overview', subtitle: '{count} people on the team. {out} out of office today.',
        kPeople: 'People', kOut: 'Out today', kWaiting: 'Waiting for you', kRenew: 'Contracts to renew', kBalance: 'Leave days left',
        approve: 'Needs your approval', approveSub: 'Leave requests and payroll runs', approveEmpty: 'Nothing is waiting for you.', review: 'Review',
        outSoon: 'Out of office, next 2 weeks', outEmpty: 'Nobody is away.', today: 'Today',
        renew: 'Contracts ending soon', renewEmpty: 'No fixed-term contract ends in the next 75 days.',
        payroll: 'Latest payroll', hires: 'New joiners, last 90 days', hiresEmpty: 'No new joiners.',
      },
      employees: {
        eyebrow: 'People & HR', title: 'Employees', subtitle: { one: '{count} person', other: '{count} people' }, all: 'All', empty: 'Nobody matches',
        col: { code: 'ID', name: 'Employee', department: 'Department', manager: 'Manager', contract: 'Contract', joined: 'Joined' },
      },
      emp: {
        department: 'Department', manager: 'Manager', email: 'Work email', location: 'Location', joined: 'Joined', years: { one: '{n} year', other: '{n} years' }, contractEnd: 'Contract ends',
        annualLeft: 'Annual leave left', annualUsed: 'Annual used', sickUsed: 'Sick days',
        salary: 'Base salary (VND / month)', allowance: 'Allowances (VND / month)', dependents: 'Registered dependants', bank: 'Bank', taxCode: 'Personal tax code', contract: 'Contract type',
        insurance: 'Social insurance', siBookNo: 'Social insurance book no.', siSalary: 'Insured salary (VND / month)', siSameAsBase: 'Same as base salary', siRegisteredAt: 'Registered on', hiCardNo: 'Health insurance card no.', siPlace: 'Registered clinic',
      },
      leave: {
        eyebrow: 'People & HR', title: 'Leave', subtitle: { one: '{count} request waiting', other: '{count} requests waiting' },
        left: 'Annual leave left', used: 'Taken this year', pending: 'Waiting for approval', sick: 'Sick days', of: 'of {total}', days: 'days', mine: 'Mine', empty: 'No leave requests here',
        nDays: { one: '{count} day', other: '{count} days' }, halfDay: 'half day', note: 'Note (optional)', approve: 'Approve', reject: 'Reject', cancel: 'Cancel request',
        type: 'Leave type', from: 'From', to: 'To', reason: 'Reason', half: 'Half day', send: 'Send for approval', balanceLine: '{left} of {total} annual days left this year',
        counted: 'Counts as {days} working days. Weekends and public holidays are not counted.',
        noDays: 'Pick at least one working day.', clash: 'You already have leave on some of these days.', overBalance: 'More than the {left} annual days you have left.', overLimit: 'This type allows at most {limit} days.',
      },
      attendance: {
        eyebrow: 'People & HR', title: 'Attendance', subtitle: '{month}. Late means checking in after 09:00.', today: 'Today', notIn: 'You haven’t checked in yet.', in: 'Checked in at {time}.', done: 'Worked {from} – {to}.',
        checkIn: 'Check in', checkOut: 'Check out', worked: 'Days worked', lateDays: 'Late', leaveDays: 'Leave', absent: 'Absent', month: 'Month',
        legend: { ok: 'On time', late: 'Late', leave: 'On leave', absent: 'No record' },
      },
      payroll: {
        eyebrow: 'People & HR', title: 'Payroll', subtitle: 'Monthly runs with social insurance and personal income tax.', mine: 'My payslips', mineSub: 'Available once a payroll run is approved.', noSlips: 'No payslips yet',
        empty: 'No payroll runs yet', newRun: 'Start {month}', people: { one: '{count} person', other: '{count} people' }, allRuns: 'All payroll runs',
        recalc: 'Recalculate', submit: 'Send for approval', markPaid: 'Mark as paid', export: 'Export CSV', exportInsurance: 'Insurance declaration (CSV)', exportPit: 'Income tax declaration (CSV)', waiting: 'Waiting for an executive to approve.', paidOn: 'Paid on {date}.',
        gross: 'Gross pay', deductions: 'Insurance and tax', net: 'Net pay', cost: 'Cost to company', days: 'Paid days', insurance: 'Insurance', tax: 'Income tax',
      },
      slip: {
        title: 'Payslip', salary: 'Salary ({paid} of {std} days)', allowance: 'Allowances', gross: 'Gross pay', bhxh: 'Social insurance (8%)', bhyt: 'Health insurance (1.5%)', bhtn: 'Unemployment insurance (1%)',
        deduction: 'Family deductions (you + {dep} dependants)', taxable: 'Taxable income', tax: 'Personal income tax', net: 'Net pay', print: 'Print', employer: 'The company also pays {amount} in insurance on top of this.',
      },
      rules: {
        title: 'Payroll rules', hint: '2026 tax year. Set by law, so check them when decrees change.', stdDays: 'Working days per month', self: 'Personal deduction', dependent: 'Deduction per dependant', capSi: 'Social / health insurance ceiling', capUi: 'Unemployment insurance ceiling',
        employee: 'Employee', employer: 'Employer', brackets: 'Income tax brackets (monthly taxable income)', upTo: 'Up to', above: 'Above', rate: 'Rate %',
      },
    },
  },
  vi: vi,
};
