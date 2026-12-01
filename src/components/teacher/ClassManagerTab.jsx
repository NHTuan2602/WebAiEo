import { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  EyeOff,
  FolderPlus,
  Globe,
  Headphones,
  Mic,
  PenTool,
  Plus,
  Search,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
  Users
} from 'lucide-react';
import UserAvatarBadge from '../common/UserAvatarBadge';

const CLASS_COLORS = [
  { id: 'teal', label: 'Xanh Dương', chip: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD] dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:border-[#0284C7]/40', dot: 'bg-[#0369A1] dark:bg-[#38BDF8]' },
  { id: 'indigo', label: 'Chàm', chip: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-500/40', dot: 'bg-indigo-500' },
  { id: 'rose', label: 'Hồng', chip: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40', dot: 'bg-rose-500' },
  { id: 'amber', label: 'Hổ Phách', chip: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40', dot: 'bg-amber-500' },
  { id: 'emerald', label: 'Lục Bảo', chip: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40', dot: 'bg-emerald-500' },
  { id: 'violet', label: 'Tím', chip: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/40', dot: 'bg-violet-500' }
];

export default function ClassManagerTab({
  classesDb = {},
  usersDb = {},
  tests = [],
  onUpsertClass,
  onDeleteClass,
  onUpdateClassMembers,
  onAssignTestClasses,
  onCreateTestForClass,
  onCreateSkillForClass,
  openMemberProfile,
  openExamBuilder,
  showToast
}) {
  const classList = Object.values(classesDb || {}).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const [selectedClassId, setSelectedClassId] = useState('');
  const activeClass = classList.find(c => c.id === selectedClassId) || classList[0] || null;

  // Create / Edit Class form
  const [showClassForm, setShowClassForm] = useState(false);
  const [editingClassId, setEditingClassId] = useState(null);
  const [classForm, setClassForm] = useState({ name: '', description: '', color: 'teal' });

  // Roster search & multi-add
  const [memberSearch, setMemberSearch] = useState('');
  const [showAddMembersBox, setShowAddMembersBox] = useState(false);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [checkedCandidates, setCheckedCandidates] = useState([]);

  // Assign existing test picker
  const [selectedExistingTestId, setSelectedExistingTestId] = useState('');

  const studentAccounts = Object.values(usersDb || {}).filter(
    u => u && u.role !== 'teacher' && !u.isSuperAdmin && u.username !== 'tuanpro123s'
  );

  const handleOpenCreateForm = () => {
    setEditingClassId(null);
    setClassForm({ name: '', description: '', color: CLASS_COLORS[classList.length % CLASS_COLORS.length].id });
    setShowClassForm(true);
  };

  const handleOpenEditForm = (cls) => {
    if (!cls) return;
    setEditingClassId(cls.id);
    setClassForm({
      name: cls.name || '',
      description: cls.description || '',
      color: cls.color || 'teal'
    });
    setShowClassForm(true);
  };

  const handleSubmitClassForm = async (e) => {
    e.preventDefault();
    const cleanName = String(classForm.name || '').trim();
    if (!cleanName) {
      showToast?.('Vui lòng nhập tên lớp học!', 'error');
      return;
    }
    const existing = editingClassId ? classesDb?.[editingClassId] : null;
    const nextId = existing?.id || `cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ok = await onUpsertClass?.({
      id: nextId,
      name: cleanName,
      description: String(classForm.description || '').trim(),
      color: classForm.color || 'teal',
      studentUsernames: existing?.studentUsernames || []
    });
    if (ok !== false) {
      setSelectedClassId(nextId);
      setShowClassForm(false);
      setEditingClassId(null);
    }
  };

  const activeMembers = activeClass
    ? (activeClass.studentUsernames || [])
        .map(uname => usersDb?.[uname])
        .filter(Boolean)
        .filter(u => {
          const q = memberSearch.trim().toLowerCase();
          if (!q) return true;
          return (
            String(u.name || '').toLowerCase().includes(q) ||
            String(u.username || '').toLowerCase().includes(q)
          );
        })
    : [];

  const activeMemberSet = new Set(activeClass?.studentUsernames || []);
  const addableCandidates = studentAccounts.filter(u => {
    if (activeMemberSet.has(u.username)) return false;
    const q = candidateSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(u.name || '').toLowerCase().includes(q) ||
      String(u.username || '').toLowerCase().includes(q)
    );
  });

  const handleAddCheckedMembers = async () => {
    if (!activeClass || checkedCandidates.length === 0) return;
    await onUpdateClassMembers?.(activeClass.id, 'add', checkedCandidates);
    setCheckedCandidates([]);
    setShowAddMembersBox(false);
  };

  const classTests = activeClass
    ? tests.filter(t => Array.isArray(t?.assignedClassIds) && t.assignedClassIds.includes(activeClass.id))
    : [];

  const assignableTests = activeClass
    ? tests.filter(t => !Array.isArray(t?.assignedClassIds) || !t.assignedClassIds.includes(activeClass.id))
    : [];

  return (
    <div className="space-y-4 min-w-0">
      {/* Top Banner */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <Users className="w-5 h-5 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
            <span>Quản Lý Lớp Học &amp; Giao Bài Theo Lớp ({classList.length} lớp)</span>
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1">
            Quản lý danh sách học viên và giao bài riêng theo từng lớp.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateForm}
          className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
        >
          <FolderPlus className="w-4 h-4" /> + Tạo Lớp Mới
        </button>
      </div>

      {/* Create / Edit Class Inline Form */}
      {showClassForm && (
        <form
          onSubmit={handleSubmitClassForm}
          className="bg-white dark:bg-[#18181B] border border-[#0369A1] dark:border-[#38BDF8] rounded-lg p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">
              {editingClassId ? 'Chỉnh Sửa Thông Tin Lớp Học' : 'Tạo Lớp Học Mới'}
            </h3>
            <button
              type="button"
              onClick={() => setShowClassForm(false)}
              className="text-xs font-bold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
            >
              Đóng
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1">
                Tên lớp học *
              </label>
              <input
                type="text"
                value={classForm.name}
                onChange={e => setClassForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="VD: IELTS Foundation A1, Lớp Target 6.5..."
                className="w-full min-w-0 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1">
                Lịch học / Ghi chú ngắn (tùy chọn)
              </label>
              <input
                type="text"
                value={classForm.description}
                onChange={e => setClassForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="VD: Tối 2-4-6 (19h30) • Mục tiêu Band 6.5"
                className="w-full min-w-0 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[#475569] dark:text-[#A1A1AA]">Màu nhãn:</span>
              {CLASS_COLORS.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setClassForm(prev => ({ ...prev, color: c.id }))}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                    classForm.color === c.id
                      ? `${c.chip} ring-2 ring-[#0369A1]/25 dark:ring-[#38BDF8]/30`
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${c.dot}`} />
                  {c.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {editingClassId ? 'Lưu Thay Đổi' : 'Tạo Lớp Ngay'}
            </button>
          </div>
        </form>
      )}

      {classList.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-8 sm:p-10 text-center space-y-3">
          <Users className="w-9 h-9 mx-auto text-[#0369A1] dark:text-[#38BDF8]" />
          <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">
            Chưa có lớp học nào được tạo
          </h3>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
            Tạo lớp để gom học viên, giao bài tập riêng và gửi thông báo đúng từng lớp.
          </p>
          <button
            type="button"
            onClick={handleOpenCreateForm}
            className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" /> Tạo Lớp Đầu Tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-w-0">
          {/* Left Column: Class Selector */}
          <div className="lg:col-span-4 space-y-2 min-w-0">
            {classList.map(cls => {
              const isSelected = activeClass?.id === cls.id;
              const palette = CLASS_COLORS.find(c => c.id === cls.color) || CLASS_COLORS[0];
              const assignedCount = tests.filter(t => Array.isArray(t?.assignedClassIds) && t.assignedClassIds.includes(cls.id)).length;
              return (
                <div
                  key={cls.id}
                  onClick={() => {
                    setSelectedClassId(cls.id);
                    setShowAddMembersBox(false);
                    setCheckedCandidates([]);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedClassId(cls.id);
                    }
                  }}
                  className={`p-3.5 rounded-lg border cursor-pointer transition-colors space-y-2 ${
                    isSelected
                      ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/15 border-[#0369A1] dark:border-[#38BDF8]'
                      : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]/60 dark:hover:border-[#38BDF8]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.dot}`} />
                        <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                          {cls.name}
                        </h3>
                      </div>
                      {cls.description && (
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 line-clamp-1">
                          {cls.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleOpenEditForm(cls)}
                        className="p-1.5 rounded-md text-[#64748B] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-[#F1F5F9] dark:hover:bg-[#27272A]"
                        title="Sửa tên lớp"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa "${cls.name}"? Tài khoản học viên không bị xóa; đề thi chỉ giao riêng lớp này sẽ tự chuyển sang Ẩn.`)) {
                            onDeleteClass?.(cls.id);
                          }
                        }}
                        className="p-1.5 rounded-md text-[#64748B] dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                        title="Xóa lớp"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums">
                    <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                      {(cls.studentUsernames || []).length} học viên
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 border border-[#BAE6FD] dark:border-[#0284C7]/40 text-[#0369A1] dark:text-[#38BDF8]">
                      {assignedCount} bài giao lớp
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Active Class Members & Homework */}
          {activeClass && (
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {/* Members Management Card */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                      Thành Viên: {activeClass.name} ({(activeClass.studentUsernames || []).length})
                    </h3>
                    {activeClass.description && (
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">{activeClass.description}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddMembersBox(v => !v)}
                    className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> {showAddMembersBox ? 'Đóng Chọn Học Viên' : '+ Thêm Học Viên Vào Lớp'}
                  </button>
                </div>

                {/* Add Members Picker Box */}
                {showAddMembersBox && (
                  <div className="p-3.5 sm:p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#BAE6FD] dark:border-[#0284C7]/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                        Chọn học viên thêm vào {activeClass.name} ({addableCandidates.length} học viên chưa vào lớp):
                      </span>
                      {addableCandidates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (checkedCandidates.length === addableCandidates.length) {
                              setCheckedCandidates([]);
                            } else {
                              setCheckedCandidates(addableCandidates.map(u => u.username));
                            }
                          }}
                          className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                        >
                          {checkedCandidates.length === addableCandidates.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={candidateSearch}
                        onChange={e => setCandidateSearch(e.target.value)}
                        placeholder="Tìm tên hoặc @username học viên..."
                        className="w-full min-w-0 pl-8 pr-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                      />
                    </div>

                    {addableCandidates.length === 0 ? (
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic py-2">
                        Không còn học viên nào ngoài lớp này (tạo thêm tài khoản học viên ở tab 5. Tài Khoản Lớp nếu cần).
                      </p>
                    ) : (
                      <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {addableCandidates.map(stu => {
                          const isChecked = checkedCandidates.includes(stu.username);
                          return (
                            <label
                              key={stu.username}
                              className={`flex items-center gap-2.5 p-2.5 rounded-md border cursor-pointer transition-colors min-w-0 ${
                                isChecked
                                  ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/15 border-[#0369A1] dark:border-[#38BDF8]'
                                  : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]/60 dark:hover:border-[#38BDF8]/60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => {
                                  setCheckedCandidates(prev =>
                                    e.target.checked
                                      ? [...prev, stu.username]
                                      : prev.filter(u => u !== stu.username)
                                  );
                                }}
                                className="w-4 h-4 accent-[#0369A1] dark:accent-[#38BDF8] shrink-0"
                              />
                              <UserAvatarBadge user={stu} sizeClass="w-7 h-7" textClass="text-xs" rounded="rounded-md" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">{stu.name}</p>
                                <p className="text-xs font-mono text-[#475569] dark:text-[#A1A1AA] truncate">@{stu.username}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={checkedCandidates.length === 0}
                        onClick={handleAddCheckedMembers}
                        className="px-3.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 tabular-nums transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" /> Thêm {checkedCandidates.length} Học Viên Vào Lớp
                      </button>
                    </div>
                  </div>
                )}

                {/* Member Search */}
                {(activeClass.studentUsernames || []).length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={e => setMemberSearch(e.target.value)}
                      placeholder="Lọc thành viên trong lớp..."
                      className="w-full min-w-0 pl-8 pr-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                  </div>
                )}

                {activeMembers.length === 0 ? (
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic py-4 text-center">
                    {(activeClass.studentUsernames || []).length === 0
                      ? 'Lớp chưa có học viên nào. Bấm "+ Thêm Học Viên Vào Lớp" ở trên để đưa học viên vào lớp.'
                      : 'Không tìm thấy học viên khớp với từ khóa.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
                    {activeMembers.map(stu => (
                      <div
                        key={stu.username}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <UserAvatarBadge user={stu} sizeClass="w-8 h-8" textClass="text-xs" rounded="rounded-md" />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] truncate">{stu.name}</p>
                            <p className="text-xs font-mono text-[#475569] dark:text-[#A1A1AA] truncate tabular-nums">
                              @{stu.username} · Target Band {stu.targetBand || 7.0}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openMemberProfile?.(stu.username)}
                            className="px-2.5 py-1.5 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 border border-[#BAE6FD] dark:border-[#0284C7]/40 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold hover:opacity-90 transition-opacity"
                          >
                            Hồ sơ
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateClassMembers?.(activeClass.id, 'remove', [stu.username])}
                            className="px-2.5 py-1.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold inline-flex items-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-500/25 transition-colors"
                            title="Kích học sinh khỏi lớp này"
                          >
                            <UserMinus className="w-3.5 h-3.5" /> Kích khỏi lớp
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Homework & Tests Assigned to This Class */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                      Bài Tập &amp; Đề Thi Của Lớp: {activeClass.name} ({classTests.length})
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                      Bài công khai gán cho <b>{activeClass.name}</b> chỉ hiển thị và gửi thông báo tới học viên lớp này.
                    </p>
                  </div>
                </div>

                {/* Quick Create Homework Directly for Class */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onCreateTestForClass?.(activeClass.id)}
                    className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> + Tạo Đề IELTS Full Cho Lớp
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateSkillForClass?.(activeClass.id, 'speaking')}
                    className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> + Bài Tập Speaking AI
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateSkillForClass?.(activeClass.id, 'reading')}
                    className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> + Bài Tập Reading
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateSkillForClass?.(activeClass.id, 'listening')}
                    className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Headphones className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> + Bài Tập Listening
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateSkillForClass?.(activeClass.id, 'writing')}
                    className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <PenTool className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> + Bài Tập Writing
                  </button>
                </div>

                {/* Assign Existing Test to Class + Trigger Notification */}
                {assignableTests.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                    <select
                      value={selectedExistingTestId}
                      onChange={e => setSelectedExistingTestId(e.target.value)}
                      className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    >
                      <option value="">-- Chọn đề thi / bài tập có sẵn để giao cho lớp này --</option>
                      {assignableTests.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.testMode === 'single_skill' ? `Kỹ năng ${t.focusSkill || ''}` : 'Đề Full'})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedExistingTestId}
                      onClick={() => {
                        const targetTest = tests.find(t => t.id === selectedExistingTestId);
                        if (!targetTest) return;
                        const nextIds = Array.from(new Set([...(Array.isArray(targetTest.assignedClassIds) ? targetTest.assignedClassIds : []), activeClass.id]));
                        onAssignTestClasses?.(targetTest.id, nextIds, { publish: true, notify: true });
                        setSelectedExistingTestId('');
                      }}
                      className="w-full sm:w-auto justify-center px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" /> Giao Bài &amp; Báo Lớp
                    </button>
                  </div>
                )}

                {classTests.length === 0 ? (
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic text-center py-3">
                    Chưa có đề thi/bài tập nào được gán riêng cho {activeClass.name}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {classTests.map(t => {
                      const isPrivate = (t.visibility || 'public') === 'private';
                      return (
                        <div
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                {t.title}
                              </span>
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                                  isPrivate
                                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30'
                                }`}
                              >
                                {isPrivate ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                                {isPrivate ? 'Đang ẩn' : 'Công khai'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openExamBuilder?.(t)}
                              className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                            >
                              Sửa bài
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = (t.assignedClassIds || []).filter(cid => cid !== activeClass.id);
                                onAssignTestClasses?.(t.id, remaining, { notify: false, makePrivateIfEmpty: true });
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-500/25 transition-colors"
                            >
                              Gỡ khỏi lớp
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
