'use client';

import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export default function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 500);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!visible) return null;

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      title="Voltar ao topo"
      aria-label="Voltar ao topo"
      className="fixed bottom-20 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-slate-200/80 bg-white/95 text-slate-700 shadow-lg backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-gradient-to-r hover:from-indigo-600 hover:to-violet-600 hover:text-white dark:border-slate-800/80 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-indigo-500 md:bottom-6 md:right-6"
    >
      <ArrowUp className="h-4 w-4" />
    </button>
  );
}