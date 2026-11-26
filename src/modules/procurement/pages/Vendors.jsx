// Vendors: suppliers in the shared partner directory, with Purchasing's terms, open orders, spend and what we owe.
import { Building2, Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { Btn, Card, Empty, PageHeader, Reveal } from '../../../ui/ui';
import VendorModal from '../components/VendorModal';
import { poTotals, useBills, useProc, useToBase, useVendors } from '../store';

export default function Vendors({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const vendors = useVendors();
  const orders = useProc((s) => s.orders);
  const bills = useBills();
  const [edit, setEdit] = useState(null);
  const money = (n) => fmtMoney(n, md.business.currency);
  const stats = useMemo(
    () =>
      Object.fromEntries(
        vendors.map((v) => {
          const mine = orders.filter((o) => o.vendor === v.id);
          return [v.id, { open: mine.filter((o) => ['pending', 'approved', 'sent', 'partial'].includes(o.status)).length, spend: mine.filter((o) => ['sent', 'partial', 'received'].includes(o.status) && o.orderDate.startsWith('2026')).reduce((s, o) => s + toBase(poTotals(o).total, o.currency), 0), owed: bills.filter((b) => b.vendor === v.id).reduce((s, b) => s + toBase(b.balance, b.currency), 0) }];
        }),
      ),
    [vendors, orders, bills, toBase],
  );
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('procurement.name')} title={t('procurement.vendors.title')} subtitle={t('procurement.vendors.subtitle', { count: vendors.length })} actions={access.can('procurement', 'vendors', 'create') && <Btn icon={Plus} onClick={() => setEdit({})}>{t('procurement.vendors.new')}</Btn>} />
      <Reveal className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {vendors.length === 0 && <Empty icon={Building2} title={t('procurement.vendors.empty')} text="" />}
        {vendors.map((v) => {
          const st = stats[v.id];
          return (
            <Card key={v.id} className="p-4" data-vendor={v.name}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-ink">{v.name}</p>
                  <p className="text-[11.5px] text-ink-4">{v.code}{v.taxCode ? ` · MST ${v.taxCode}` : ''}{v.address?.province ? ` · ${v.address.province}` : ''}</p>
                </div>
                {access.can('procurement', 'vendors', 'edit') && (
                  <button type="button" onClick={() => setEdit(v)} aria-label={`${t('procurement.vendors.edit')} ${v.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-black/5">
                    <Pencil size={14} />
                  </button>
                )}
              </div>
              <p className="mt-2 text-[12px] text-ink-3">
                {[v.info.category, t('procurement.vendors.terms', { days: v.info.terms }), t('procurement.vendors.lead', { days: v.info.leadDays })].filter(Boolean).join(' · ')}
              </p>
              {(v.info.contact || v.info.phone || v.info.email) && <p className="mt-0.5 truncate text-[11.5px] text-ink-4">{[v.info.contact, v.info.phone, v.info.email].filter(Boolean).join(' · ')}</p>}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[['open', st.open, false], ['spend', money(st.spend), false], ['owed', money(st.owed), st.owed > 0]].map(([k, val, warn]) => (
                  <button key={k} type="button" onClick={() => onNavigate(k === 'owed' ? 'procurement-bills' : 'procurement-orders')} className="rounded-xl bg-soft px-2.5 py-2 text-left hover:bg-black/[.04]">
                    <span className="block text-[10.5px] font-semibold text-ink-4">{t(`procurement.vendors.${k}`)}</span>
                    <span className={`block truncate text-[13px] font-bold tabular-nums ${warn ? 'text-[#b4532a]' : 'text-ink'}`}>{val}</span>
                  </button>
                ))}
              </div>
            </Card>
          );
        })}
      </Reveal>
      <VendorModal open={!!edit} onClose={() => setEdit(null)} vendor={edit?.id ? edit : null} />
    </div>
  );
}
