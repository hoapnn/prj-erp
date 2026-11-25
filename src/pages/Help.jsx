import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, ChevronDown, Keyboard, LifeBuoy, MessageCircle, Search } from 'lucide-react';
import { useState } from 'react';
import { Btn, Card, CardTitle, EASE, PageHeader, Reveal, cx } from '../components/ui';
import { useUi } from '../store';

const FAQ = [
  ['How is “Revenue won” calculated?', 'It adds up every deal in the Won stage with a close date in the current quarter (Oct 1 – Dec 31). Move a deal to Won on the Deals board and the dashboard, quota ring and reports update instantly.'],
  ['What counts as Commit and Best case?', 'Commit is closed-won plus deals in Proposal and Negotiation. Best case adds Qualified deals on top. Leads are excluded from both.'],
  ['How do I change my quota?', 'Open Settings → Sales targets and type a new Q4 team quota. Coverage, the gap to quota and every progress ring follow it.'],
  ['Can I change the colours?', 'Yes — Settings → Appearance has six accent themes and a corner-roundness slider. Your choice is remembered in this browser.'],
  ['Where is my data stored?', 'This demo keeps everything in your browser’s local storage. Use Settings → Your data to copy it as JSON or reset to the sample data.'],
];

const KEYS = [
  ['⌘ K', 'Search and quick actions'],
  ['↑ ↓', 'Move through results'],
  ['Enter', 'Open result / add task'],
  ['Esc', 'Close dialogs and menus'],
];

export default function Help() {
  const { setPalette, toast } = useUi();
  const [open, setOpen] = useState(FAQ[0][0]); // keyed by question, so filtering doesn't open a different answer
  const [q, setQ] = useState('');
  const list = FAQ.filter(([a, b]) => `${a} ${b}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow="Support" title="Help center" subtitle="Answers about the numbers, shortcuts and settings in Vạn Vật Số." />

      <Reveal i={1} className="relative max-w-[560px]">
        <Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-4" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help articles" aria-label="Search help articles" className="h-12 w-full rounded-full bg-white pl-10 pr-4 text-[16px] text-ink shadow-[0_1px_2px_rgba(16,24,20,.05),0_8px_24px_-14px_rgba(16,24,20,.22)] outline-none ring-1 ring-black/[.04] placeholder:text-ink-4 focus:ring-brand-300 sm:text-[14px]" />
      </Reveal>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Reveal i={2}>
          <Card className="p-2">
            {list.map(([qq, a]) => (
              <div key={qq} className="border-b border-black/[.05] last:border-0">
                <button onClick={() => setOpen(open === qq ? null : qq)} className="flex w-full items-center justify-between gap-4 rounded-xl px-3.5 py-3.5 text-left text-[13.5px] font-semibold text-ink hover:bg-white/70" aria-expanded={open === qq}>
                  {qq}
                  <ChevronDown size={16} className={cx('shrink-0 text-ink-4 transition', open === qq && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {open === qq && (
                    <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: EASE }} className="overflow-hidden px-3.5 text-[13px] leading-relaxed text-ink-3">
                      <span className="block pb-4">{a}</span>
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            ))}
            {!list.length && <p className="px-4 py-8 text-center text-[13px] text-ink-3">No articles match “{q}”.</p>}
          </Card>
        </Reveal>
        <div className="space-y-4">
          <Reveal i={3}>
            <Card className="p-5">
              <CardTitle title="Keyboard shortcuts" right={<Keyboard size={16} className="text-ink-4" />} />
              <div className="mt-3 space-y-2">
                {KEYS.map(([k, d]) => (
                  <div key={k} className="flex items-center justify-between text-[12.5px]">
                    <span className="text-ink-3">{d}</span>
                    <kbd className="rounded-md bg-white px-2 py-0.5 font-sans text-[11px] font-bold text-ink-2 shadow-chip">{k}</kbd>
                  </div>
                ))}
              </div>
              <Btn variant="soft" icon={Search} className="mt-4 w-full" onClick={() => setPalette(true)}>
                Try the command menu
              </Btn>
            </Card>
          </Reveal>
          <Reveal i={4}>
            <div className="rounded-card p-5 text-white" style={{ background: 'linear-gradient(150deg, rgb(var(--b-700)), rgb(var(--b-900)) 75%)' }}>
              <LifeBuoy size={20} className="text-white/70" />
              <p className="mt-2 text-[15px] font-bold">Still stuck?</p>
              <p className="mt-0.5 text-[12.5px] text-white/60">Our team replies within a business day.</p>
              <div className="mt-4 flex gap-2">
                <button onClick={() => toast('Chat would open here in the live product')} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[12.5px] font-semibold text-ink">
                  <MessageCircle size={14} /> Chat
                </button>
                <button onClick={() => toast('Docs would open in a new tab')} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 text-[12.5px] font-semibold text-white hover:bg-white/20">
                  <BookOpen size={14} /> Docs
                </button>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
