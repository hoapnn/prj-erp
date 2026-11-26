import { Card, Delta, Sparkline } from './ui';

export default function Kpi({ icon: Icon, label, value, unit, delta, down, spark }) {
  return (
    <Card className="relative overflow-hidden p-[14px] transition-shadow hover:shadow-card min-[480px]:h-[128px] min-[480px]:p-[18px]">
      <div className="flex items-center gap-2 text-[12px] font-medium text-ink-3">
        <span className="grid h-[18px] w-[18px] place-items-center rounded-md bg-brand-100/70 text-brand-700">
          <Icon size={11} strokeWidth={2.6} />
        </span>
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-[13px] flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <span className="text-[22px] font-bold min-[480px]:text-[27px] leading-none tracking-[-0.03em] text-ink tabular-nums">{value}</span>
        {unit && <span className="truncate text-[11px] font-medium text-ink-4">{unit}</span>}
      </div>
      {delta != null && (
        <div className="mt-[15px]">
          <Delta value={delta} down={down} />
        </div>
      )}
      {spark && <Sparkline data={spark} width={86} height={32} className="absolute bottom-[14px] right-[16px] max-[479px]:hidden" />}
    </Card>
  );
}
