import { Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { ExportBtn, SortTh, useSort } from '../../../ui/reportKit';
import { Avatar, Empty, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import EmployeeDrawer from '../components/EmployeeDrawer';
import '../messages.more';
import { useStaff } from '../store';

const TONE = { indefinite: 'green', fixed: 'blue', probation: 'amber' };

export default function Employees({ params }) {
  const { t } = useI18n();
  const staff = useStaff();
  const access = useAccess();
  const { sort, toggle, apply } = useSort();
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('all');
  const [open, setOpen] = useState(params?.employee || null);
  useEffect(() => {
    if (params?.employee) setOpen(params.employee);
  }, [params]);
  const depts = [...new Set(staff.rows.map((r) => r.deptName).filter(Boolean))];
  const s = stripAccents(q.trim().toLowerCase());
  const filtered = staff.rows
    .filter((r) => (dept === 'all' || r.deptName === dept) && (!s || stripAccents(`${r.name} ${r.code} ${r.title} ${r.email}`.toLowerCase()).includes(s)))
    .sort((a, b) => a.code.localeCompare(b.code));
  const shown = apply(filtered, { code: (r) => r.code, name: (r) => r.name, department: (r) => r.deptName, manager: (r) => (r.manager ? personById(r.manager)?.name : ''), contract: (r) => r.profile.contract, joined: (r) => r.joined });
  const pay = access.can('hr', 'payroll', 'edit');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('hr.employees.eyebrow')} title={t('hr.employees.title')} subtitle={t('hr.employees.subtitle', { count: staff.rows.length })} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        {depts.length > 1 && <Segmented size="sm" value={dept} onChange={setDept} className="bg-[#f1f3f2]" options={[{ value: 'all', label: t('hr.employees.all') }, ...depts.slice(0, 6).map((d) => ({ value: d, label: d }))]} />}
        <ExportBtn
          filename="employees.csv"
          rows={shown}
          columns={[
            { label: t('hr.employees.col.code'), get: (r) => r.code },
            { label: t('hr.employees.col.name'), get: (r) => r.name },
            { label: 'Email', get: (r) => r.email },
            { label: 'Title', get: (r) => r.title },
            { label: t('hr.employees.col.department'), get: (r) => r.deptName },
            { label: t('hr.employees.col.manager'), get: (r) => (r.manager ? personById(r.manager)?.name : '') },
            { label: t('hr.employees.col.contract'), get: (r) => t(`hr.contract.${r.profile.contract}`) },
            { label: t('hr.reports.endDate'), get: (r) => r.profile.contractEnd || '' },
            { label: t('hr.employees.col.joined'), get: (r) => r.joined },
            { label: 'Status', get: (r) => t(`hr.employees.status.${r.status}`) },
            ...(pay ? [{ label: 'Base salary', get: (r) => r.profile.salary }, { label: 'Allowance', get: (r) => r.profile.allowance }] : []),
          ]}
        />
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('hr.search')} aria-label={t('hr.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={Users} title={t('hr.employees.empty')} text="" />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[820px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['code', 'name', 'department', 'manager', 'contract', 'joined'].map((k) => (
                    <SortTh key={k} col={k} sort={sort} onSort={toggle}>
                      {t(`hr.employees.col.${k}`)}
                    </SortTh>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} onClick={() => setOpen(r.id)} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                    <td className="px-4 py-2.5 font-semibold text-ink-3">{r.code}</td>
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <Avatar name={r.name} size={30} />
                        <span>
                          <b className="block text-ink">{r.name}</b>
                          <span className="block text-[11px] text-ink-4">{r.title}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-ink-3">{r.deptName}</td>
                    <td className="px-4 py-2.5 text-ink-3">{r.manager ? personById(r.manager)?.name : '—'}</td>
                    <td className="px-4 py-2.5">
                      <Pill tone={r.status === 'active' ? TONE[r.profile.contract] : 'grey'}>{r.status === 'active' ? t(`hr.contract.${r.profile.contract}`) : r.status}</Pill>
                    </td>
                    <td className="px-4 py-2.5 text-ink-3">{fmtDay(r.joined)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <EmployeeDrawer id={open} onClose={() => setOpen(null)} />
    </div>
  );
}
