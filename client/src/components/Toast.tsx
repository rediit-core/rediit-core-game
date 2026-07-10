import { AnimatePresence, motion } from 'framer-motion';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ToneStyle {
  text: string;
  dot: string;
  glow: string;
}

const TONE: Record<ToastMessage['tone'], ToneStyle> = {
  success: { text: 'text-lime', dot: 'bg-lime', glow: '0 0 0 1px rgba(111,217,138,0.4), 0 18px 50px -18px rgba(111,217,138,0.5)' },
  error: { text: 'text-danger', dot: 'bg-danger', glow: '0 0 0 1px rgba(224,87,111,0.4), 0 18px 50px -18px rgba(224,87,111,0.5)' },
  info: { text: 'text-cyan', dot: 'bg-cyan', glow: '0 0 0 1px rgba(223,227,230,0.4), 0 18px 50px -18px rgba(223,227,230,0.5)' },
};

export function ToastStack({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => {
          const tone = TONE[t.tone];
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className={`glass-strong flex items-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold ${tone.text}`}
              style={{ boxShadow: tone.glow }}
            >
              <span className={`h-2 w-2 rounded-full ${tone.dot} shadow-[0_0_10px_currentColor]`} />
              {t.text}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
