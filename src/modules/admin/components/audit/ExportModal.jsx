// CSV export of the (filtered) audit log: preview, Copy, Download — same approach as the Reports export.
import { Copy, Download } from 'lucide-react';
import { useMemo } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { useUi } from '../../../../platform/store';
import { Btn, Modal } from '../../../../ui/ui';
import { copyText } from '../../../../ui/clipboard';
import { useAuditFormat } from './format';

// quote every cell; neutralise leading formula characters so a spreadsheet never evaluates a cell
const cell = (v) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export default function ExportModal({ open, onClose, entries, filename }) {
  const { t } = useI18n();
  const { toast } = useUi();
  const f = useAuditFormat();

  const csv = useMemo(() => {
    if (!open) return '';
    const h = (k) => t(`adminAudit.export.head.${k}`);
    const head = ['time', 'actor', 'action', 'event', 'target', 'module', 'details', 'ip'].map((k) => cell(h(k))).join(',');
    const rows = entries.map((e) => [new Date(e.at).toISOString(), f.actorName(e.actor), e.action, f.text(e), f.target(e).label, f.moduleName(e.module), f.meta(e), e.ip].map(cell).join(','));
    return [head, ...rows].join('\n');
  }, [open, entries, f, t]);

  const copy = async () => {
    const ok = await copyText(csv);
    toast(t(ok ? 'adminAudit.export.copied' : 'adminAudit.export.copyBlocked'), ok ? undefined : { tone: 'error' });
  };

  const download = async () => {
    // Inside a Claude artifact, files go through the platform's downloads capability.
    // use() may return the capability directly or a promise, and may throw synchronously: normalise all three.
    let host = null;
    if (typeof window !== 'undefined' && typeof window.claude?.use === 'function') {
      try {
        host = await window.claude.use('downloads');
      } catch {
        host = null;
      }
    }
    if (host && typeof host.save === 'function') {
      try {
        await host.save({ filename, data: csv });
        toast(t('adminAudit.export.saved', { file: filename }));
      } catch (e) {
        if (e?.code !== 'declined') toast(t('adminAudit.export.unavailable'));
      }
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a); // Firefox ignores clicks on detached links
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(t('adminAudit.export.downloading', { file: filename }));
    } catch {
      copy();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('adminAudit.export.title')}
      subtitle={t('adminAudit.export.subtitle', { count: entries.length })}
      width={680}
      footer={
        <>
          <Btn variant="soft" icon={Copy} onClick={copy}>
            {t('adminAudit.export.copy')}
          </Btn>
          <Btn icon={Download} onClick={download}>
            {t('adminAudit.export.download')}
          </Btn>
        </>
      }
    >
      <pre className="max-h-[300px] overflow-auto whitespace-pre rounded-xl bg-soft p-3 text-[11.5px] leading-relaxed text-ink-2">{csv}</pre>
    </Modal>
  );
}
