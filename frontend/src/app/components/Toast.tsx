import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_IN, EASE_OUT } from '../lib/motion';

// toast อย่างง่าย — เรียก toast('ข้อความ') จากที่ไหนก็ได้
type ToastEvent = CustomEvent<string>;

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent<string>('pm-toast', { detail: message }));
}

export function Toaster() {
  const [messages, setMessages] = useState<{ id: number; text: string }[]>([]);

  useEffect(() => {
    let nextId = 1;
    const onToast = (e: ToastEvent) => {
      const id = nextId++;
      setMessages((list) => [...list, { id, text: e.detail }]);
      setTimeout(() => setMessages((list) => list.filter((m) => m.id !== id)), 3000);
    };
    window.addEventListener('pm-toast', onToast as EventListener);
    return () => window.removeEventListener('pm-toast', onToast as EventListener);
  }, []);

  return (
    <div className="no-print fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence initial={false}>
        {messages.map((m) => (
          <motion.div
            key={m.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.25, ease: EASE_OUT } }}
            exit={{ opacity: 0, y: 6, scale: 0.98, transition: { duration: 0.18, ease: EASE_IN } }}
            className="rounded-md border border-[#0066B3] bg-white px-4 py-2 text-sm text-[#111111] shadow-lg"
          >
            {m.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
