import { ChevronLeft, FileSearch, Lock, Mic, PenTool, Search, ShieldCheck } from 'lucide-react';

// ==========================================
// CASE CLOSED: DETECTIVE 9.0 (COMING SOON)
// Dedicated IELTS Mystery & Investigation Game Zone
// Zero em-dash policy in UI strings.
// ==========================================

export default function CaseClosedPreview({ currentUser = null, onBack = null }) {
  const isStaff = Boolean(
    currentUser?.role === 'teacher' ||
    currentUser?.isSuperAdmin ||
    currentUser?.username === 'tuanpro123s'
  );

  if (!isStaff) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <div
          data-testid="case-closed-coming-soon"
          className="rounded-2xl border-2 border-slate-300 dark:border-[#27272A] bg-white dark:bg-[#18181B] p-7 sm:p-9 text-center space-y-4 shadow-sm"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border-2 border-indigo-300 dark:border-indigo-700/60 flex items-center justify-center">
            <Lock className="w-7 h-7 text-indigo-600 dark:text-indigo-300" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold">
            <Search className="w-3.5 h-3.5" /> Coming Soon · Đang lên kế hoạch
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
            Case Closed: Detective 9.0
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
            Chế độ phá án IELTS nhập vai Thám tử đang được phát triển và sẽ ra mắt trong đợt cập nhật tiếp theo!
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs sm:text-sm font-bold"
          >
            <ChevronLeft className="w-4 h-4" /> Quay lại Trang chủ
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="space-y-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
        >
          <ChevronLeft className="w-4 h-4" /> Quay lại
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
            <Search className="w-3.5 h-3.5" /> Hồ sơ Thám tử · Dự án tiếp theo
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Sắp phát triển - Coming Soon
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
          Case Closed: Detective 9.0
        </h1>
        <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] max-w-2xl leading-relaxed">
          Nhập vai thám tử điều tra các vụ án bí ẩn bằng trọn bộ 4 kỹ năng IELTS: đọc lời khai, nghe băng ghi âm manh mối, thẩm vấn nhân chứng và viết báo cáo kết luận phá án chuẩn Band 9.0.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center">
            <FileSearch className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">1. Điều tra Hồ sơ &amp; Manh mối</h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
            Luyện Reading &amp; Listening qua thư tín, biên bản hiện trường và băng ghi âm cuộc gọi để khoanh vùng nghi phạm.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center">
            <Mic className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">2. Thẩm vấn Nhân chứng</h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
            Luyện Speaking phản xạ khi đặt câu hỏi chất vấn, phát hiện mâu thuẫn thời gian và bảo vệ giả thuyết phá án.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center">
            <PenTool className="w-5 h-5 text-amber-700 dark:text-amber-300" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">3. Kết luận Phá án Band 9.0</h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
            Viết báo cáo luận cứ bằng tiếng Anh (Writing Task 2 style) tổng hợp bằng chứng xác thực để khép lại hồ sơ vụ án.
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569] dark:text-[#A1A1AA]">
        <span>Bản xem trước nội bộ dành riêng cho Quản trị viên &amp; Giáo viên. Học viên hiện chỉ thấy thẻ khóa Coming Soon.</span>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white font-bold shrink-0"
        >
          Quay lại
        </button>
      </div>
    </div>
  );
}
