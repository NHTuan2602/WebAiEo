import { ChevronLeft, ChevronRight } from 'lucide-react';

export function paginateItems(items = [], page = 1, pageSize = 5) {
  const list = Array.isArray(items) ? items : [];
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = list.slice(startIdx, startIdx + pageSize);
  return {
    pageItems,
    safePage,
    totalPages,
    totalItems,
    startIdx,
    endIdx: Math.min(startIdx + pageSize, totalItems)
  };
}

export default function ListPaginationBar({
  currentPage = 1,
  totalItems = 0,
  pageSize = 5,
  onPageChange,
  itemLabel = 'bài'
}) {
  if (!totalItems || totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startNum = (safePage - 1) * pageSize + 1;
  const endNum = Math.min(safePage * pageSize, totalItems);

  const buildPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set([1, totalPages, safePage, safePage - 1, safePage + 1]);
    return Array.from(pages)
      .filter(p => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b);
  };

  const pageNums = buildPageNumbers();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 py-2 text-xs">
      <span className="font-medium text-[#475569] dark:text-[#A1A1AA] tabular-nums">
        Hiển thị <b className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{startNum}–{endNum}</b> / <b className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{totalItems}</b> {itemLabel} · Trang <b className="font-semibold text-[#0369A1] dark:text-[#38BDF8]">{safePage}/{totalPages}</b>
      </span>

      <div className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange?.(safePage - 1)}
          className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors inline-flex items-center gap-1"
          aria-label="Trang trước"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Trước
        </button>

        {pageNums.map((p, idx) => {
          const prevP = pageNums[idx - 1];
          const showEllipsis = prevP && p - prevP > 1;
          const isCurrent = p === safePage;
          return (
            <span key={p} className="inline-flex items-center gap-1">
              {showEllipsis && (
                <span className="px-1 text-[#475569] dark:text-[#A1A1AA] font-semibold select-none">…</span>
              )}
              <button
                type="button"
                onClick={() => onPageChange?.(p)}
                aria-current={isCurrent ? 'page' : undefined}
                className={`min-w-[30px] h-[30px] px-2 rounded-md font-semibold tabular-nums border transition-colors ${
                  isCurrent
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                {p}
              </button>
            </span>
          );
        })}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange?.(safePage + 1)}
          className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors inline-flex items-center gap-1"
          aria-label="Trang sau"
        >
          Sau <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
