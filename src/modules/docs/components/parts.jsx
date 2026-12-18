// Small pieces shared by the Documents pages: file badge, status pill, people and departments, share labels.
import { File, FileImage, FileSpreadsheet, FileText, Presentation } from 'lucide-react';
import { useMemo } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useStore as usePlatform } from '../../../platform/store';
import { cx } from '../../../ui/ui';
import { DOC_STATUS, extOf } from '../store';

const EXT = {
  pdf: [FileText, 'bg-[#fdecec] text-[#c83e3e]'],
  docx: [FileText, 'bg-[#eaf0fd] text-[#3f5fc4]'],
  doc: [FileText, 'bg-[#eaf0fd] text-[#3f5fc4]'],
  xlsx: [FileSpreadsheet, 'bg-[#e8f5ee] text-[#1f7d52]'],
  csv: [FileSpreadsheet, 'bg-[#e8f5ee] text-[#1f7d52]'],
  pptx: [Presentation, 'bg-[#fdf0e6] text-[#c0602a]'],
  png: [FileImage, 'bg-[#f2ecfc] text-[#7c4dc9]'],
  jpg: [FileImage, 'bg-[#f2ecfc] text-[#7c4dc9]'],
  jpeg: [FileImage, 'bg-[#f2ecfc] text-[#7c4dc9]'],
};
export function FileBadge({ file, size = 36 }) {
  const ext = extOf(file);
  const [Icon, tone] = EXT[ext] || [File, 'bg-brand-50 text-brand-600'];
  return (
    <span className={cx('relative grid shrink-0 place-items-center rounded-xl', tone)} style={{ width: size, height: size }} aria-hidden>
      <Icon size={size * 0.48} />
      {ext && size >= 32 && <span className="absolute -bottom-1 rounded bg-white px-1 text-[8.5px] font-bold uppercase leading-[13px] text-ink-3 shadow-chip">{ext.slice(0, 4)}</span>}
    </span>
  );
}

// The module's accent is graphite, so "green" means a real green here (Pill's green follows the accent)
const TONE = { green: 'bg-[#e6f4ec] text-[#1d7a4c]', amber: 'bg-[#fdf3dc] text-[#b97c0c]', red: 'bg-[#fdecec] text-[#d24545]', grey: 'bg-[#eef0ef] text-ink-3' };
export function Tag({ tone = 'grey', children }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-[3px] text-[11px] font-semibold', TONE[tone] || TONE.grey)}>{children}</span>;
}
export function StatusPill({ status }) {
  const { t } = useI18n();
  const [label, tone] = DOC_STATUS[status] || DOC_STATUS.draft;
  return <Tag tone={tone}>{t(label)}</Tag>;
}

/** Active people of the organization, departments and roles (for sharing and links) */
export function useDirectory() {
  const { state } = usePlatform();
  const { users, departments, roles, modules } = state.erp;
  return useMemo(() => {
    const people = users.filter((u) => u.status !== 'suspended').sort((a, b) => a.name.localeCompare(b.name));
    return { people, departments, roles, user: (id) => users.find((u) => u.id === id), dept: (id) => departments.find((d) => d.id === id), role: (id) => roles.find((r) => r.id === id), moduleName: (id) => modules.find((m) => m.id === id)?.name || id };
  }, [users, departments, roles, modules]);
}

/** Display name of a share entry */
export function useShareLabel() {
  const { t } = useI18n();
  const dir = useDirectory();
  return (e) => (e.kind === 'org' ? t('docs.everyone') : e.kind === 'dept' ? dir.dept(e.id)?.name || e.id : e.kind === 'role' ? `${dir.moduleName(dir.role(e.id)?.module)} · ${dir.role(e.id)?.name || e.id}` : dir.user(e.id)?.name || e.id);
}
