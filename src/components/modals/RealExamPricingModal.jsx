import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Info,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Ticket,
  X
} from 'lucide-react';
import {
  DEFAULT_EXAM_PRICE_VND,
  EXAM_PURCHASE_TIERS,
  PERIODIC_MOCK_PRICE_VND,
  REAL_EXAM_COMBOS,
  formatVndCurrency,
  getRealExamCredits,
  normalizePaymentConfig
} from '../../constants/profileCustomization';

const COMBO_RANK_MAP = {
  3: 'standard',
  5: 'plus',
  8: 'advanced',
  10: 'premier'
};

export default function RealExamPricingModal({
  isOpen = false,
  currentUser = null,
  paymentConfig = null,
  onClose = null,
  onSelectCombo = null,
  onGoToRealExams = null
}) {
  const [hoveredRank, setHoveredRank] = useState(null); // { id: string, accent: 'emerald' | 'amber' }

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = e => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !currentUser) return null;

  const cfg = normalizePaymentConfig(paymentConfig || {});
  const singleExamPrice =
    Number(cfg.defaultExamPriceVnd) > 0 ? Number(cfg.defaultExamPriceVnd) : DEFAULT_EXAM_PRICE_VND;
  const periodicMockPrice =
    Number(cfg.periodicMockPrice) > 0 ? Number(cfg.periodicMockPrice) : PERIODIC_MOCK_PRICE_VND;
  const myCredits = getRealExamCredits(currentUser);

  return (
    <div
      className="apple-backdrop-enter fixed inset-0 z-[125] flex items-center justify-center p-2.5 sm:p-5 md:p-7 bg-slate-950/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="real-exam-pricing-title"
      onClick={() => onClose?.()}
    >
      <div
        className="apple-modal-sheet relative w-full max-w-[1180px] max-h-[94vh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white dark:bg-[#0F141B] text-[#0F172A] dark:text-[#F1F5F9] border border-slate-200 dark:border-white/[0.08] shadow-[0_24px_80px_-12px_rgba(0,0,0,0.65)]"
        onClick={e => e.stopPropagation()}
      >
        {/* 1. TOP HEADER */}
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0F141B]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-white/[0.07] px-5 py-4 sm:px-8 sm:py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
              {/* Brand Monogram Badge */}
              <div className="shrink-0 w-12 h-12 sm:w-13 sm:h-13 rounded-xl bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-slate-100 dark:to-slate-900 border border-emerald-500/35 flex items-center justify-center shadow-inner">
                <span className="font-extrabold text-2xl tracking-tight bg-gradient-to-b from-emerald-600 to-teal-700 dark:from-emerald-300 dark:to-teal-500 bg-clip-text text-transparent">
                  H
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                  <h2
                    id="real-exam-pricing-title"
                    className="text-lg sm:text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight leading-snug"
                  >
                    Bảng Giá &amp; Combo Thực Chiến IELTS
                  </h2>
                  <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold tracking-wide bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 whitespace-nowrap">
                    Full 4 Kỹ Năng
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-400 mt-1 leading-relaxed">
                  Đề lẻ{' '}
                  <span className="text-[#0F172A] dark:text-slate-200 font-semibold tabular-nums">
                    {formatVndCurrency(singleExamPrice)}/đề
                  </span>
                  <span className="mx-1.5 text-slate-400 dark:text-slate-600">•</span>
                  Mua Combo để nhận lượt mở bất kỳ đề Thực Chiến nào với giá ưu đãi.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onClose?.()}
              aria-label="Đóng bảng giá"
              className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.04] dark:hover:bg-white/[0.1] border border-slate-200 dark:border-white/[0.08] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* MODAL BODY */}
        <div className="px-5 py-5 sm:px-8 sm:py-7 space-y-6 sm:space-y-7">
          {/* 2. CREDIT STATUS BAR */}
          <section
            aria-label="Trạng thái lượt làm đề"
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 px-4 sm:px-5 py-3.5 sm:py-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#111822] border border-slate-200 dark:border-white/[0.07]"
          >
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Ticket className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#334155] dark:text-slate-300">
                Lượt làm đề có phí hiện có:
              </span>
              <span
                className={`inline-flex items-center px-3.5 py-1 rounded-lg border text-sm sm:text-base font-bold tabular-nums transition-all ${
                  myCredits > 0
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-[#0F172A] dark:text-white'
                }`}
              >
                {myCredits} lượt
              </span>
              {myCredits > 0 && onGoToRealExams && (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onGoToRealExams();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-bold transition-all active:scale-[0.98]"
                >
                  Dùng Lượt Ngay →
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs sm:text-[13px]">
              <span className="text-[#475569] dark:text-slate-400">
                (1 lượt = mở 1 đề Thực Chiến 4 kỹ năng bất kỳ)
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/25 text-teal-700 dark:text-teal-300 font-medium whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Quét mã VietQR · Kích hoạt tự động
              </span>
            </div>
          </section>

          {/* 3. PRICING SECTION HEADER */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white tracking-tight">
                Chọn Gói Combo Thực Chiến Thi Thật
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs font-semibold text-[#334155] dark:text-slate-300">
                <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                VietQR 24/7
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-400 tabular-nums">
              So với giá lẻ{' '}
              <span className="text-[#0F172A] dark:text-slate-200 font-semibold">
                {formatVndCurrency(singleExamPrice)}/đề
              </span>
            </p>
          </div>

          {/* 4. 4-COLUMN PRICING GRID */}
          <section
            aria-label="Danh sách gói Combo"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 items-stretch"
          >
            {REAL_EXAM_COMBOS.map((combo, idx) => {
              const comboPrice =
                Number(cfg[combo.priceKey]) > 0 ? Number(cfg[combo.priceKey]) : combo.defaultPriceVnd;
              const normalPrice = singleExamPrice * combo.credits;
              const savedAmount = Math.max(0, normalPrice - comboPrice);
              const discountPct = normalPrice > 0 ? Math.round((savedAmount / normalPrice) * 100) : 0;
              const perTestRounded = Math.round(comboPrice / combo.credits / 100) * 100;
              const isPopular = idx === 1 || combo.credits === 5;
              const isBestValue = combo.credits >= 10 || idx === REAL_EXAM_COMBOS.length - 1;
              const rankKey = COMBO_RANK_MAP[combo.credits] || 'standard';
              const rankAccent = isBestValue ? 'amber' : 'emerald';

              const badgeText =
                combo.credits === 3
                  ? 'Hạng Standard'
                  : combo.credits === 5
                  ? 'Phổ biến · Plus'
                  : combo.credits === 8
                  ? 'Hạng Advanced'
                  : 'Tiết kiệm nhất';

              return (
                <article
                  key={combo.id}
                  onMouseEnter={() => setHoveredRank({ id: rankKey, accent: rankAccent })}
                  onMouseLeave={() => setHoveredRank(null)}
                  className={`group relative flex flex-col justify-between rounded-2xl border p-5 sm:p-6 transition-all duration-200 hover:-translate-y-1 ${
                    isPopular
                      ? 'border-emerald-500/75 dark:border-emerald-500/70 bg-gradient-to-b from-emerald-50/90 via-white to-white dark:from-[#162826] dark:via-[#141B24] dark:to-[#141B24] shadow-[0_0_36px_-10px_rgba(16,185,129,0.35)]'
                      : isBestValue
                      ? 'border-slate-200 dark:border-white/[0.08] hover:border-amber-400 dark:hover:border-amber-500/55 bg-white dark:bg-[#141B24] hover:bg-amber-50/30 dark:hover:bg-[#18212D]'
                      : 'border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 bg-white dark:bg-[#141B24] hover:bg-slate-50/70 dark:hover:bg-[#18212D]'
                  }`}
                >
                  <div>
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2 mb-4">
                      {isPopular ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-sm whitespace-nowrap">
                          <Star className="w-3 h-3 fill-current shrink-0" />
                          {badgeText}
                        </span>
                      ) : isBestValue ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 whitespace-nowrap">
                          {badgeText}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800/90 text-[#334155] dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.06] whitespace-nowrap">
                          {badgeText}
                        </span>
                      )}

                      {discountPct > 0 && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold tabular-nums border ${
                            isPopular
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/35'
                              : isBestValue
                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                              : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
                          }`}
                        >
                          -{discountPct}%
                        </span>
                      )}
                    </div>

                    {/* Title & Price */}
                    <h4 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white tracking-tight">
                      {combo.label}
                    </h4>
                    <div className="mt-3 flex items-baseline gap-2 flex-wrap">
                      <span
                        className={`text-[28px] sm:text-[30px] font-extrabold tracking-tight tabular-nums leading-none ${
                          isPopular
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#0F172A] dark:text-white'
                        }`}
                      >
                        {formatVndCurrency(comboPrice)}
                      </span>
                      {savedAmount > 0 && (
                        <span className="text-xs sm:text-[13px] text-slate-400 dark:text-slate-500 line-through tabular-nums">
                          {formatVndCurrency(normalPrice)}
                        </span>
                      )}
                    </div>

                    {/* Unit Price Pill */}
                    <div
                      className={`mt-3.5 inline-flex items-center px-3 py-1.5 rounded-lg border text-xs sm:text-[13px] tabular-nums ${
                        isPopular
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-900 dark:text-emerald-100'
                          : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.06] text-[#334155] dark:text-slate-300'
                      }`}
                    >
                      Cộng{' '}
                      <span
                        className={`font-bold mx-1 ${
                          isPopular
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-[#0F172A] dark:text-white'
                        }`}
                      >
                        +{combo.credits} lượt
                      </span>{' '}
                      · ~{formatVndCurrency(perTestRounded)}/đề
                    </div>

                    {/* Divider */}
                    <div
                      className={`my-4 sm:my-5 border-t ${
                        isPopular
                          ? 'border-emerald-200/80 dark:border-emerald-500/20'
                          : 'border-slate-200/80 dark:border-white/[0.07]'
                      }`}
                    />

                    {/* Features */}
                    <ul className="space-y-3 text-[13px] sm:text-sm text-[#334155] dark:text-slate-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>Full 4 kỹ năng L·R·W·S</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>Ms. Như chấm &amp; duyệt điểm chi tiết</span>
                      </li>
                      {savedAmount > 0 && (
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isBestValue
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          />
                          <span
                            className={`tabular-nums ${
                              isBestValue
                                ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                : isPopular
                                ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'text-emerald-700 dark:text-emerald-300 font-medium'
                            }`}
                          >
                            Tiết kiệm {formatVndCurrency(savedAmount)} so với mua lẻ
                          </span>
                        </li>
                      )}
                    </ul>
                  </div>

                  {/* CTA Button */}
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      onSelectCombo?.({
                        itemType: combo.id,
                        itemId: combo.id,
                        itemLabel: `${combo.label} - Thực Chiến Thi Thật 4 Kỹ Năng`,
                        itemPrice: comboPrice
                      });
                    }}
                    className={`mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm whitespace-nowrap transition-all active:scale-[0.98] ${
                      isPopular
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 shadow-[0_8px_24px_-6px_rgba(16,185,129,0.5)]'
                        : isBestValue
                        ? 'bg-slate-900 hover:bg-amber-600 text-white dark:bg-white/[0.08] dark:hover:bg-amber-500/20 border border-slate-900 dark:border-white/10 dark:hover:border-amber-500/45 dark:text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-white/[0.08] dark:hover:bg-white/[0.15] border border-slate-900 dark:border-white/10 dark:text-white'
                    }`}
                  >
                    {isPopular && <ShoppingBag className="w-4 h-4 shrink-0" />}
                    <span>{isPopular ? `Mua ${combo.label}` : `Chọn ${combo.label}`}</span>
                  </button>
                </article>
              );
            })}
          </section>

          {/* 5. BOTTOM INFO BENTO */}
          <section
            aria-label="Thông tin bổ sung và lộ trình nâng hạng"
            className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5"
          >
            {/* Left Bento Card: Mua Đề Lẻ */}
            <div className="md:col-span-5 rounded-2xl bg-[#F8FAFC] dark:bg-[#111822] border border-slate-200 dark:border-white/[0.07] p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 mb-2.5">
                  <div className="w-9 h-9 rounded-lg bg-teal-500/10 border border-teal-500/25 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-[#0F172A] dark:text-white tabular-nums">
                    Mua Đề Lẻ Trực Tiếp: {formatVndCurrency(singleExamPrice)}/đề
                  </h4>
                </div>
                <p className="text-xs sm:text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed">
                  Ấn{' '}
                  <span className="text-[#0F172A] dark:text-slate-200 font-semibold">Mua Đề Lẻ</span>{' '}
                  ngay trên đề muốn thi ở Trang Chủ → quét VietQR sẽ{' '}
                  <span className="text-[#0F172A] dark:text-white font-semibold">
                    mở khóa thẳng đúng đề đó
                  </span>{' '}
                  (không trừ lượt Combo).
                </p>
              </div>
            </div>

            {/* Right Bento Card: Interactive Rank Roadmap */}
            <div className="md:col-span-7 rounded-2xl bg-[#F8FAFC] dark:bg-[#111822] border border-slate-200 dark:border-white/[0.07] p-5">
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Cách Dùng Lượt &amp; Lộ Trình Nâng Hạng
                </h4>
              </div>
              <p className="text-xs sm:text-[13px] text-[#475569] dark:text-slate-400 mb-3 leading-relaxed">
                Lượt hiển thị ngay cạnh tên bạn. Mỗi đề nạp sẽ tích lũy nâng hạng cạnh tên:
              </p>

              {/* Scannable Interactive Rank Pills */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                {EXAM_PURCHASE_TIERS.map((tier, tIdx) => {
                  const isHighlighted = hoveredRank?.id === tier.id;
                  const isAmberHighlight = isHighlighted && hoveredRank?.accent === 'amber';
                  const isLast = tIdx === EXAM_PURCHASE_TIERS.length - 1;
                  return (
                    <span key={tier.id} className="inline-flex items-center gap-1.5">
                      {tIdx > 0 && (
                        <span className="text-slate-400 dark:text-slate-600 select-none">→</span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-md border transition-all duration-200 ${
                          isAmberHighlight
                            ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 dark:border-amber-500/60 text-amber-800 dark:text-amber-300 -translate-y-0.5 shadow-[0_0_14px_-3px_rgba(245,158,11,0.45)] font-bold'
                            : isHighlighted
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-400 dark:border-emerald-500/65 text-emerald-800 dark:text-emerald-300 -translate-y-0.5 shadow-[0_0_14px_-3px_rgba(16,185,129,0.45)] font-bold'
                            : 'bg-white dark:bg-white/[0.04] border-slate-200 dark:border-white/[0.08] text-[#334155] dark:text-slate-300'
                        }`}
                      >
                        {tier.label} ({tier.minExams}
                        {isLast ? ' đề' : ''})
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* 6. CLEAN FOOTER */}
        <footer className="border-t border-slate-200 dark:border-white/[0.07] bg-[#F8FAFC] dark:bg-[#0C1016] px-5 py-4 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed max-w-2xl">
            <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <p>
              <span className="text-[#0F172A] dark:text-slate-200 font-semibold">
                Mock Test Định Kỳ (3 tháng/lần):
              </span>{' '}
              <span className="tabular-nums text-[#0F172A] dark:text-slate-300 font-medium">
                {formatVndCurrency(periodicMockPrice)}/kỳ
              </span>{' '}
              (mở riêng tại tab Mock Test Định Kỳ, không dùng chung lượt Combo).
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white bg-white hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] transition-colors whitespace-nowrap"
            >
              Để sau
            </button>
            {onGoToRealExams && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onGoToRealExams();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 bg-emerald-50 hover:bg-emerald-100/80 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 transition-all whitespace-nowrap active:scale-[0.98]"
              >
                Chọn Đề Lẻ ({formatVndCurrency(singleExamPrice)})
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
