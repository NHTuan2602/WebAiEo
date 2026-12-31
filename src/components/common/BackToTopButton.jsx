import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export default function BackToTopButton({ view = 'HOME' }) {
  const [visible, setVisible] = useState(false);

  const isHiddenView = view === 'AUTH' || view === 'GAME_ARENA' || view === 'ESSAY_TOWN';
  const isExamView = view === 'EXAM_MODE';

  useEffect(() => {
    if (isHiddenView) {
      setVisible(false);
      return undefined;
    }

    const checkScroll = () => {
      const winScrolled = (window.scrollY || document.documentElement.scrollTop || 0) > 280;
      if (winScrolled) {
        setVisible(true);
        return;
      }
      if (isExamView) {
        const panes = document.querySelectorAll('.cd-exam-scroll');
        for (const el of panes) {
          if (el.scrollTop > 260) {
            setVisible(true);
            return;
          }
        }
      }
      setVisible(false);
    };

    checkScroll();
    window.addEventListener('scroll', checkScroll, { passive: true });
    if (isExamView) {
      document.addEventListener('scroll', checkScroll, { passive: true, capture: true });
    }
    return () => {
      window.removeEventListener('scroll', checkScroll);
      if (isExamView) {
        document.removeEventListener('scroll', checkScroll, true);
      }
    };
  }, [isHiddenView, isExamView]);

  if (isHiddenView || !visible) return null;

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (isExamView) {
      document.querySelectorAll('.cd-exam-scroll').forEach(el => {
        if (el.scrollTop > 0) {
          el.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="Quay lại đầu trang"
      title="Quay lại đầu trang"
      className={`fixed right-4 sm:right-6 z-40 inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold shadow-lg shadow-sky-900/25 border border-white/15 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
        isExamView ? 'bottom-16 sm:bottom-20' : 'bottom-6'
      }`}
    >
      <ArrowUp className="w-4 h-4 shrink-0" />
      <span className="hidden sm:inline">Đầu trang</span>
    </button>
  );
}
