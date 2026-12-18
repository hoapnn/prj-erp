// Logistics overview: stock value, lots near expiry, backorders, shipments on the road, OTIF and counts due.
import { ClipboardCheck, PackageX, Timer, Truck, Warehouse } from 'lucide-react';
import { TODAY_ISO, addDays, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { sum } from '../../../ui/kitlib.js';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { PageHeader } from '../../../ui/ui';
import { countDue, otif } from '../logic';
import { SH_STATUS, useLg } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const md = useMasterData();
  const items = useLg((s) => s.items);
  const stock = useLg((s) => s.stock);
  const orders = useLg((s) => s.orders);
  const shipments = useLg((s) => s.shipments);
  const lastCounted = useLg((s) => s.lastCounted);
  const cost = (sku) => items.find((i) => i.sku === sku)?.cost || 0;
  const near = stock.filter((s) => s.qty > 0 && s.expiry && s.expiry <= addDays(TODAY_ISO, 60));
  const due = countDue({ items, lastCounted, today: TODAY_ISO });
  const live = shipments.filter((s) => ['loaded', 'on_route'].includes(s.status));
  const o = otif(shipments);
  return (
    <Screen>
      <PageHeader eyebrow={t('logistics.name')} title={t('logistics.dash.title')} subtitle={t('logistics.dash.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Warehouse} label={t('logistics.dash.value')} value={fmtMoney(sum(stock, (s) => s.qty * cost(s.sku)), md.business.currency)} />
        <Kpi icon={Timer} label={t('logistics.dash.near')} value={near.length} down={near.length > 0} />
        <Kpi icon={PackageX} label={t('logistics.dash.back')} value={orders.filter((x) => x.status === 'backorder').length} />
        <Kpi icon={Truck} label={t('logistics.dash.live')} value={live.length} />
        <Kpi icon={ClipboardCheck} label={`${t('logistics.dash.counts')} · OTIF ${o ?? '—'}${o == null ? '' : '%'}`} value={due.length} />
      </div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('logistics.dash.expiring')}</p>
      <DataTable rows={near} empty={t('logistics.dash.none')} onRow={() => onNavigate('logistics-stock')} columns={[{ key: 'sku', label: 'SKU' }, { key: 'lot', label: t('logistics.col.lot') }, { key: 'loc', label: t('logistics.col.bin') }, { key: 'qty', label: t('logistics.col.qty'), right: true }, { key: 'expiry', label: t('logistics.col.expiry') }]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('logistics.dash.road')}</p>
      <DataTable rows={live} empty={t('logistics.dash.none')} onRow={() => onNavigate('logistics-transport')} columns={[{ key: 'number', label: t('logistics.col.number') }, { key: 'customer', label: t('logistics.col.customer') }, { key: 'promised', label: t('logistics.col.promised'), render: (s) => s.promised.replace('T', ' ') }, { key: 'status', label: t('logistics.col.status'), render: (s) => <Status map={SH_STATUS} value={s.status} /> }]} />
    </Screen>
  );
}
