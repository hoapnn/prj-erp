import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { navigateTo } from '../platform/router';
import { useUi } from '../platform/store';

/** Toast stack shared by every module (platform useUi().toast) */
export default function Toasts() {
  const { toasts, dismissToast } = useUi();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-[min(420px,calc(100vw-24px))] -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto flex w-full items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-[12.5px] text-white shadow-pop"
          >
            {t.tone === 'error' ? <CircleAlert size={16} className="shrink-0 text-[#ff8f86]" /> : <CircleCheck size={16} className="shrink-0 text-[var(--accent-2)]" />}
            <span className="min-w-0 flex-1 break-words">{t.msg}</span>
            {(t.link || t.conversation) && !t.action && (
              <button
                onClick={() => {
                  // t.link = { page, params } anywhere in the ERP; t.conversation is the CRM inbox shortcut
                  navigateTo(t.link?.page || 'inbox', t.link ? t.link.params || null : { conversation: t.conversation });
                  dismissToast(t.id);
                }}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/20"
              >
                Open
              </button>
            )}
            {t.action && (
              <button
                onClick={() => {
                  t.action.run();
                  dismissToast(t.id);
                }}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/20"
              >
                {t.action.label}
              </button>
            )}
            <button onClick={() => dismissToast(t.id)} className="text-white/50 hover:text-white" aria-label="Dismiss">
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
