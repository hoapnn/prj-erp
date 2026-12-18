import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { EASE } from './ui';

/** Right-hand panel for a record (deal, company, …). Escape closes it unless a dialog is open on top. */
export default function Drawer({ open, onClose, width = 440, label, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role="dialog"]') && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0b1410]/30" onClick={onClose} />
          <motion.aside
            aria-label={label}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            style={{ width: `min(${width}px, calc(100vw - 16px))` }}
            className="absolute bottom-2 right-2 top-2 flex flex-col overflow-y-auto rounded-[22px] bg-panel shadow-pop"
          >
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5 hover:text-ink">
              <X size={16} />
            </button>
            {children}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
