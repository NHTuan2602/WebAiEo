import { ChevronLeft, Compass, Lock, Scale, Sprout } from 'lucide-react';

// ==========================================
// IELTS SIMULATION WORLD HUB
// Separate dedicated zone for life-simulation IELTS games:
// 1. EssayTown - Farm & Conveyor Belt IELTS Translation Tycoon
// 2. Toa An IELTS - Tham Phan Tranh Bien (Coming Soon)
// Admin & Teacher have full access to EssayTown during testing;
// Students & Guests see Coming Soon when essayTownStudentAccess === false.
// Zero em-dash policy in UI strings.
// ==========================================

export default function IeltsWorldHub({
  currentUser = null,
  essayTownStudentAccess = false,
  onBack = null,
  onOpenEssayTown = null
}) {
  const isStaff = currentUser?.role === 'teacher' || Boolean(currentUser?.isSuperAdmin || currentUser?.username === 'tuanpro123s');
  const canEnterEssayTown = isStaff || Boolean(essayTownStudentAccess);

  // Strict lock screen for students / guests while staff-only testing is enabled
  if (!canEnterEssayTown) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 sm:py-20">
        <div
          data-testid="world-hub-coming-soon"
          className="rounded-2xl border-2 border-[#4e342e]/25 dark:border-[#27272A] bg-[#fff8e7] dark:bg-[#18181B] p-7 sm:p-9 text-center space-y-4 shadow-[0_6px_0_rgba(78,52,46,0.12)]"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/50 border-2 border-amber-400/70 flex items-center justify-center">
            <Lock className="w-7 h-7 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
            <Compass className="w-3.5 h-3.5" /> Coming Soon · Đang thử nghiệm nội bộ
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#4e342e] dark:text-[#FAFAFA] tracking-tight">
            Thế Giới Mô Phỏng IELTS
          </h1>
          <p className="text-xs sm:text-sm text-[#6d4c41] dark:text-[#A1A1AA] leading-relaxed">
            Khu vực này hiện chỉ mở riêng cho Quản trị viên &amp; Giáo viên kiểm thử trước khi phát hành chính thức cho học viên. Vui lòng quay lại sau!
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
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
          >
            <ChevronLeft className="w-4 h-4" /> Quay lại
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
              <Compass className="w-3.5 h-3.5" /> Khu Mô Phỏng Đời Sống
            </span>
            {isStaff && !essayTownStudentAccess && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
                Chế độ thử nghiệm GV / Admin
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
            Thế Giới Mô Phỏng IELTS
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA]">
            Tách riêng khỏi Đấu Trường Từ Vựng. Học Writing &amp; Speaking qua các trò chơi nhập vai và xây dựng dài hạn.
          </p>
        </div>
      </div>

      {/* Game Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Game 1: EssayTown */}
        <div className="rounded-2xl border-2 border-[#4e342e]/25 dark:border-[#27272A] bg-[#fff8e7] dark:bg-[#18181B] p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-[0_4px_0_rgba(78,52,46,0.12)]">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#dcfce7] dark:bg-emerald-950/50 border border-[#16a34a]/40 text-[#166534] dark:text-emerald-300 text-xs font-extrabold">
                <Sprout className="w-3.5 h-3.5" /> Game 1 · Nông trại &amp; Băng chuyền
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                canEnterEssayTown
                  ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8]'
                  : 'bg-amber-100 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
              }`}>
                {canEnterEssayTown
                  ? (isStaff && !essayTownStudentAccess ? 'GV / Admin' : 'Đã mở')
                  : <><Lock className="w-3 h-3" /> Coming Soon</>}
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
                EssayTown v2 - Thị Trấn IELTS
              </h2>
              <p className="text-xs font-semibold text-[#15803d] dark:text-emerald-400">
                1 bản đồ lớn kiểu Township · 12 bài luận/vùng · Phong cách Animal Crossing · Tặng hạt giống
              </p>
            </div>

            <p className="text-xs sm:text-sm text-[#6d4c41] dark:text-[#A1A1AA] leading-relaxed">
              Không tự sinh tiền thụ động: mỗi Level tương ứng 1 bài luận hoàn chỉnh để khánh thành 7 nhà máy cắt mái và đón 5 cư dân Animal Crossing về thị trấn. Hoàn tất 12/12 bài và đủ 1.800 Xu để mở khóa Vùng 2.
            </p>
          </div>

          <button
            type="button"
            data-testid="open-essaytown-btn"
            disabled={!canEnterEssayTown}
            onClick={() => canEnterEssayTown && onOpenEssayTown?.()}
            className={`w-full py-3 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 border-2 transition-transform ${
              canEnterEssayTown
                ? 'bg-[#fde047] hover:bg-[#facc15] border-[#4e342e] text-[#4e342e] shadow-[0_3px_0_#4e342e] active:translate-y-0.5'
                : 'bg-[#E2E8F0] dark:bg-[#27272A] border-[#CBD5E1] dark:border-[#3F3F46] text-[#64748B] dark:text-[#A1A1AA] cursor-not-allowed'
            }`}
          >
            {canEnterEssayTown
              ? <span>Vào EssayTown →</span>
              : <><Lock className="w-4 h-4" /><span>Coming Soon</span></>}
          </button>
        </div>

        {/* Game 2: Toa An IELTS (Judge / Courtroom Game - Coming Soon) */}
        <div className="rounded-2xl border-2 border-[#CBD5E1] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold">
                <Scale className="w-3.5 h-3.5" /> Game 2 · Xét xử &amp; Tranh biện
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
                <Lock className="w-3 h-3" /> Coming Soon
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                Tòa Án IELTS - Thẩm Phán Tranh Biện
              </h2>
              <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Writing Task 2 &amp; Speaking Part 3 · Phản biện &amp; ra phán quyết
              </p>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
              Nhập vai Thẩm phán lắng nghe hai luồng ý kiến trái chiều của một đề bài xã hội IELTS, phát hiện ngụy biện, chất vấn bằng chứng và tuyên án bằng lập luận chặt chẽ.
            </p>
          </div>

          <button
            type="button"
            disabled
            className="w-full py-3 px-4 rounded-xl bg-[#F1F5F9] dark:bg-[#27272A] border border-[#CBD5E1] dark:border-[#3F3F46] text-[#64748B] dark:text-[#A1A1AA] font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed"
          >
            <Lock className="w-4 h-4" />
            <span>Coming Soon · Sắp ra mắt</span>
          </button>
        </div>
      </div>
    </div>
  );
}
