import { Suspense, useState } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import {
  AlertTriangle,
  Camera,
  CheckCircle,
  Crop,
  Crown,
  Key,
  Loader2,
  Lock,
  Plus,
  Rocket,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  UserPlus,
  X
} from 'lucide-react';
import { VOCAB_PRESETS } from '../../constants/seedData';
import {
  AIEO_VIP_PRICE_VND,
  VIP_ANIMATED_AVATAR_MAX_DATA_URL_LENGTH,
  canCreateFriendRoomNow,
  formatVndCurrency,
  getFriendRoomTicketCredits,
  hasAnimatedAvatarPermission,
  hasVipFriendRoomAccess,
  isAnimatedDataUrl,
  isSyncMediaUrl,
  normalizePaymentConfig,
  resolveEffectiveUserAvatarUrl
} from '../../constants/profileCustomization';
import { detectAnimatedImageFile, normalizeRoomObject, parseBulkStudentsText, readImageFileAsDataUrl } from '../../utils/examHelpers';
import { safeLocalRemove } from '../../utils/safeStorage';
import UserAvatarBadge from '../../components/common/UserAvatarBadge';
import AnimalPilotAvatar from '../../components/common/AnimalPilotAvatar';
import ImageCropperModal from './ImageCropperModal';

const TeacherGradingModal = lazyWithRetry(() => import('./TeacherGradingModal'), 'teacher-grading-modal');
const GameVocabBankModal = lazyWithRetry(() => import('../game/GameVocabBankModal'), 'game-vocab-bank-modal');

export default function GlobalModals({
  addStudentMode,
  aiApiKey,
  aiConfigSummary = { configured: false, provider: null, maskedKey: '' },
  aiConfigured = false,
  aiGradingStep,
  apiTestState,
  bulkStudentsText,
  currentRoomPin,
  currentUser,
  customVocabInput,
  customVocabTopics = [],
  hiddenPresetVocabKeys = [],
  handleHidePresetVocabKey = null,
  handleHideAllPresetVocabKeys = null,
  handleRestorePresetVocabKeys = null,
  dispatchSyncAction,
  editingStudentAccount,
  editingTargetUser,
  globalToast,
  gradingAttempt,
  gradingScores,
  handleChangeCrewColor,
  handleCreateRoom,
  handleDeleteCustomVocabTopic,
  handleResetStudentPassword,
  handleSaveCustomVocabTopic,
  handleSaveNewStudents,
  handleTeacherAIGrade,
  handleTeacherAIGradeSpeaking,
  handleTestGeminiKey,
  handleUpdateUserAvatar,
  handleUpdateUserProfileFields,
  isGradingAI,
  myAccessoryId = 'crown',
  myAnimalId = 'cat',
  myCrewColor,
  newRoomForm,
  newStudentForm,
  onOpenVipCheckout = null,
  paymentConfig = null,
  recalculateObjectiveScores,
  saveTeacherGrading,
  saveTeacherScoreOverride = null,
  setAddStudentMode,
  setAiApiKey,
  setApiTestState,
  setBulkStudentsText,
  setCustomVocabInput,
  setEditingStudentAccount,
  setEditingTargetUser,
  setGradingAttempt,
  setGradingScores,
  setNewRoomForm,
  setNewStudentForm,
  setRoomsDb,
  setShowAddStudentModal,
  setShowApiKeyModal,
  setShowAvatarModal,
  setShowCreateRoomModal,
  setShowVocabModal,
  setStudentPasswordDraft,
  setZoomedReadingImg,
  showAddStudentModal,
  showApiKeyModal,
  showAvatarModal,
  showCreateRoomModal,
  showToast,
  showVocabModal,
  studentPasswordDraft,
  zoomedReadingImg
}) {
  const [avatarCropState, setAvatarCropState] = useState(null);
  const [gifAvatarLinkInput, setGifAvatarLinkInput] = useState('');
  const [aiKeyBusy, setAiKeyBusy] = useState(false);
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  const canUseSelfAnimatedAvatar = hasAnimatedAvatarPermission(currentUser);
  const canUseTargetAnimatedAvatar = hasAnimatedAvatarPermission(editingTargetUser);
  const effectiveSelfAvatarUrl = resolveEffectiveUserAvatarUrl(currentUser);
  const vipPriceLabel = formatVndCurrency(normalizePaymentConfig(paymentConfig || {}).aieoVipPrice ?? AIEO_VIP_PRICE_VND);

  return (
    <>
    {/* AI Key Configuration Modal (Strictly Teacher Only) */}
    {showApiKeyModal && currentUser?.role === 'teacher' && (
      <div className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="apple-modal-sheet bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-700 p-6">
          <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Cấu Hình Gemini / OpenRouter API Key
            </h3>
            <button onClick={() => setShowApiKeyModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                API Key — hỗ trợ Google AI Studio (<code className="font-mono">AIza...</code>) hoặc OpenRouter (<code className="font-mono">sk-or-v1-...</code>)
              </label>
              {(aiConfigSummary?.configured || aiConfigured) && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>Đã khóa kín trên máy chủ</span>
                        {aiConfigSummary?.provider && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[10px] uppercase tracking-wider">
                            {aiConfigSummary.provider === 'openrouter' ? 'OpenRouter' : 'Google Gemini'}
                          </span>
                        )}
                        {aiConfigSummary?.maskedKey && (
                          <code className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[11px]">
                            {aiConfigSummary.maskedKey}
                          </code>
                        )}
                      </div>
                      <p className="text-[11px] font-medium opacity-85 mt-0.5">
                        Key không lưu trên trình duyệt. Mọi yêu cầu AI đều đi qua máy chủ bảo mật.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={apiTestState.testing || aiKeyBusy}
                    onClick={async () => {
                      if (aiKeyBusy) return;
                      setAiKeyBusy(true);
                      try {
                        setAiApiKey('');
                        safeLocalRemove('ielts_ai_key');
                        await dispatchSyncAction?.('SET_AI_CONFIG', { geminiApiKey: '' });
                        setApiTestState({ testing: false, ok: null, message: '', model: '' });
                        showToast('Đã xóa API Key khỏi máy chủ.');
                      } finally {
                        setAiKeyBusy(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white text-[11px] font-extrabold shrink-0 transition disabled:opacity-50"
                  >
                    {aiKeyBusy ? 'Đang xử lý...' : 'Xóa Key'}
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={
                    aiConfigSummary?.configured || aiConfigured
                      ? 'Nhập key mới nếu muốn thay thế key trên máy chủ...'
                      : 'AIzaSy... hoặc sk-or-v1-...'
                  }
                  value={aiApiKey}
                  onChange={e => {
                    setAiApiKey(e.target.value);
                    if (apiTestState.ok !== null) setApiTestState({ testing: false, ok: null, message: '', model: '' });
                  }}
                  className="flex-1 px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleTestGeminiKey(aiApiKey)}
                  disabled={apiTestState.testing}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-60 shrink-0"
                >
                  {apiTestState.testing ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang thử...</>
                  ) : (
                    <><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Kiểm Tra Key</>
                  )}
                </button>
              </div>
              {/^sk-or-/i.test((aiApiKey || '').replace(/[\s\u200B-\u200D\uFEFF'"]/g, '')) && (
                <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 mt-1.5">
                  Đã nhận diện OpenRouter Key — bóc đề dùng Flash-Lite (native PDF, minimal reasoning); chấm Writing/Speaking dùng Flash (light reasoning).
                </p>
              )}
              <p className="text-xs text-[#475569] dark:text-slate-400 mt-2 leading-relaxed">
                Dán key từ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 underline font-semibold">Google AI Studio</a> hoặc <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 underline font-semibold">OpenRouter</a> — key chỉ lưu trên máy chủ (tối đa 10 lượt/phút, giới hạn PDF 10MB / ảnh 4MB).
              </p>
            </div>

            {apiTestState.ok !== null && (
              <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                apiTestState.ok
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
              }`}>
                {apiTestState.ok ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-bold">{apiTestState.ok ? 'Key hoạt động bình thường!' : 'Không thể xác thực API Key'}</p>
                  <p className="mt-0.5 text-xs opacity-90">{apiTestState.message}</p>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={apiTestState.testing || aiKeyBusy}
                onClick={async () => {
                  if (aiKeyBusy) return;
                  const trimmed = (aiApiKey || '').replace(/[\s\u200B-\u200D\uFEFF'"]/g, '').trim();
                  safeLocalRemove('ielts_ai_key');
                  if (!trimmed) {
                    setShowApiKeyModal(false);
                    if (aiConfigSummary?.configured || aiConfigured) {
                      showToast('Đang giữ nguyên API Key đã khóa trên máy chủ.');
                    }
                    return;
                  }
                  setAiKeyBusy(true);
                  try {
                    await dispatchSyncAction?.('SET_AI_CONFIG', { geminiApiKey: trimmed });
                    setAiApiKey('');
                    setShowApiKeyModal(false);
                    showToast('Đã lưu & khóa kín API Key trên máy chủ (không lưu ở trình duyệt)!');
                  } finally {
                    setAiKeyBusy(false);
                  }
                }}
                className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm disabled:opacity-50"
              >
                {aiKeyBusy ? 'Đang lưu...' : 'Lưu Lên Máy Chủ'}
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Shared Modal: Edit Account Info / Role / Target Band & Study Goal */}
    {editingTargetUser && (currentUser?.role === 'teacher' || editingTargetUser.username === currentUser?.username) && (
      <div className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <form
          onSubmit={e => {
            e.preventDefault();
            handleUpdateUserProfileFields(editingTargetUser.username, {
              name: editingTargetUser.name,
              role: editingTargetUser.role,
              targetBand: editingTargetUser.targetBand,
              targetListening: editingTargetUser.targetListening,
              targetReading: editingTargetUser.targetReading,
              targetWriting: editingTargetUser.targetWriting,
              targetSpeaking: editingTargetUser.targetSpeaking,
              studyGoal: editingTargetUser.studyGoal,
              avatarUrl: editingTargetUser.avatarUrl
            });
            setEditingTargetUser(null);
          }}
          className="apple-modal-sheet bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-700 p-6"
        >
          <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-amber-500" />
              {editingTargetUser.username === currentUser?.username ? 'Chỉnh Sửa Mục Tiêu & Hồ Sơ' : 'Chỉnh Sửa Thông Tin Tài Khoản'}
            </h3>
            <button type="button" onClick={() => setEditingTargetUser(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
              <UserAvatarBadge user={editingTargetUser} sizeClass="w-12 h-12" textClass="text-base" rounded="rounded-2xl" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Ảnh Đại Diện (@{editingTargetUser.username})</p>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <label className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> {editingTargetUser.avatarUrl ? 'Đổi ảnh' : 'Tải ảnh'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const animated = await detectAnimatedImageFile(file);
                          const rawDataUrl = await readImageFileAsDataUrl(file);
                          if (animated) {
                            if (!canUseTargetAnimatedAvatar) {
                              showToast('Ảnh Avatar Động (.GIF/.WebP) thuộc gói IELTS VIP - ảnh sẽ được cắt tĩnh.', 'info');
                              setAvatarCropState({ sourceUrl: rawDataUrl, target: 'editing_avatar' });
                              return;
                            }
                            if (rawDataUrl.length > VIP_ANIMATED_AVATAR_MAX_DATA_URL_LENGTH) {
                              showToast('Ảnh GIF/WebP động vượt quá 20 MB. Vui lòng chọn tệp nhẹ hơn.', 'error');
                              return;
                            }
                            setEditingTargetUser(prev => (prev ? { ...prev, avatarUrl: rawDataUrl } : prev));
                            showToast('Đã chọn Ảnh Avatar Động VIP - bấm Lưu để hoàn tất!');
                            return;
                          }
                          setAvatarCropState({ sourceUrl: rawDataUrl, target: 'editing_avatar' });
                        } catch (err) {
                          showToast(err.message || 'Không thể xử lý ảnh này!', 'error');
                        }
                      }}
                    />
                  </label>
                  {(editingTargetUser.avatarUrl?.startsWith('data:image/') || isSyncMediaUrl(editingTargetUser.avatarUrl)) && (
                    <button
                      type="button"
                      onClick={() => setAvatarCropState({ sourceUrl: editingTargetUser.avatarUrl, target: 'editing_avatar' })}
                      className="px-2 py-1 rounded-lg bg-[#EDFFFD] dark:bg-teal-950/50 text-[#007A7A] dark:text-[#1EE1D6] border border-teal-200 dark:border-teal-800 text-xs font-bold hover:bg-teal-100/70 transition inline-flex items-center gap-1"
                    >
                      <Crop className="w-3 h-3" /> Cắt ảnh
                    </button>
                  )}
                  {editingTargetUser.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setEditingTargetUser(prev => (prev ? { ...prev, avatarUrl: '' } : prev))}
                      className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold hover:bg-rose-100 transition"
                    >
                      Gỡ ảnh
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tên hiển thị (@{editingTargetUser.username})
              </label>
              <input
                type="text"
                value={editingTargetUser.name}
                onChange={e => setEditingTargetUser(prev => ({ ...prev, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            {currentUser?.role === 'teacher' && editingTargetUser.username !== currentUser?.username && !editingTargetUser.isSuperAdmin && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Vai trò tài khoản
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditingTargetUser(prev => ({ ...prev, role: 'student' }))}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      (editingTargetUser.role || 'student') === 'student'
                        ? 'bg-white dark:bg-slate-900 text-[#007A7A] dark:text-[#1EE1D6] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Học viên
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTargetUser(prev => ({ ...prev, role: 'teacher' }))}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      editingTargetUser.role === 'teacher'
                        ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Giáo viên
                  </button>
                </div>
              </div>
            )}

            {editingTargetUser.role !== 'teacher' && (() => {
              const baseOverall = Number(editingTargetUser.targetBand) || 7.5;
              const skillInputs = [
                { key: 'targetListening', label: 'Listening' },
                { key: 'targetReading', label: 'Reading' },
                { key: 'targetWriting', label: 'Writing' },
                { key: 'targetSpeaking', label: 'Speaking' }
              ];
              const handleSkillTargetChange = (skillKey, rawVal) => {
                setEditingTargetUser(prev => {
                  if (!prev) return prev;
                  const next = { ...prev, [skillKey]: rawVal === '' ? '' : rawVal };
                  const l = Number(next.targetListening || baseOverall);
                  const r = Number(next.targetReading || baseOverall);
                  const w = Number(next.targetWriting || baseOverall);
                  const s = Number(next.targetSpeaking || baseOverall);
                  if ([l, r, w, s].every(v => Number.isFinite(v) && v >= 4 && v <= 9)) {
                    const avg = (l + r + w + s) / 4;
                    const roundedOverall = Math.min(9.0, Math.max(4.0, Math.round((avg + 1e-9) * 2) / 2));
                    next.targetBand = roundedOverall;
                  }
                  return next;
                });
              };
              return (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mục Tiêu Từng Kỹ Năng (Listening · Reading · Writing · Speaking)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {skillInputs.map(sk => (
                      <div key={sk.key} className="space-y-1">
                        <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                          {sk.label}
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="4.0"
                          max="9.0"
                          placeholder={String(baseOverall)}
                          value={editingTargetUser[sk.key] ?? ''}
                          onChange={e => handleSkillTargetChange(sk.key, e.target.value)}
                          className="w-full px-2.5 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mục Tiêu Band Overall (4.0 – 9.0)
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {[6.0, 6.5, 7.0, 7.5, 8.0, 8.5].map(bandVal => (
                      <button
                        key={bandVal}
                        type="button"
                        onClick={() =>
                          setEditingTargetUser(prev => ({
                            ...prev,
                            targetBand: bandVal,
                            targetListening: prev.targetListening || bandVal,
                            targetReading: prev.targetReading || bandVal,
                            targetWriting: prev.targetWriting || bandVal,
                            targetSpeaking: prev.targetSpeaking || bandVal
                          }))
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                          Number(editingTargetUser.targetBand) === bandVal
                            ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {bandVal.toFixed(1)}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="0.5"
                    min="4.0"
                    max="9.0"
                    value={editingTargetUser.targetBand}
                    onChange={e => setEditingTargetUser(prev => ({ ...prev, targetBand: e.target.value }))}
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>
              );
            })()}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {editingTargetUser.role === 'teacher'
                  ? 'Giới thiệu chuyên môn / Khẩu hiệu giảng dạy'
                  : 'Ghi chú mục tiêu học tập / Kỳ thi'}
              </label>
              <input
                type="text"
                value={editingTargetUser.studyGoal || ''}
                onChange={e => setEditingTargetUser(prev => ({ ...prev, studyGoal: e.target.value }))}
                placeholder={
                  editingTargetUser.role === 'teacher'
                    ? 'VD: Chuyên sâu IELTS 4 kỹ năng • Practice makes perfect.'
                    : 'VD: Thi IELTS Academic tháng 12 - Ưu tiên Reading 8.0'
                }
                className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTargetUser(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-sm flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Lưu Thay Đổi
              </button>
            </div>
          </div>
        </form>
      </div>
    )}

    {/* Zoomed Reading Passage Image Lightbox */}
    {zoomedReadingImg && (
      <div
        onClick={() => setZoomedReadingImg('')}
        className="apple-backdrop-enter fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-[60] flex flex-col items-center justify-center p-4"
      >
        <div className="max-w-5xl w-full flex justify-end mb-2">
          <button
            type="button"
            onClick={() => setZoomedReadingImg('')}
            className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 border border-slate-700"
          >
            <X className="w-4 h-4" /> Đóng ảnh
          </button>
        </div>
        <img
          src={zoomedReadingImg}
          alt="Zoomed Reading Passage"
          onClick={e => e.stopPropagation()}
          className="apple-modal-sheet max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl bg-white dark:bg-slate-900 p-2"
        />
      </div>
    )}

    {/* Teacher, VIP, or 5k Ticket Friend Room Creation Modal */}
    {showCreateRoomModal && (currentUser?.role === 'teacher' || canCreateFriendRoomNow(currentUser)) && (
      <div className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <form onSubmit={handleCreateRoom} className="apple-modal-sheet bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-700 p-6">
          <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Rocket className="w-4 h-4 text-emerald-500" />
              {currentUser?.role === 'teacher'
                ? 'Tạo Phòng Đấu Từ Vựng Mới'
                : hasVipFriendRoomAccess(currentUser)
                ? '👑 Tạo Phòng Chơi Cùng Bạn Bè (IELTS VIP)'
                : `🎫 Tạo Phòng Đấu Bạn Bè (Còn ${getFriendRoomTicketCredits(currentUser)} vé)`}
            </h3>
            <button type="button" onClick={() => setShowCreateRoomModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X className="w-5 h-5" />
            </button>
          </div>

          {currentUser?.role !== 'teacher' && !hasVipFriendRoomAccess(currentUser) && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 text-xs font-bold text-amber-800 dark:text-amber-200">
              🎫 Bấm Tạo Phòng sẽ dùng 1 vé tạo phòng 5.000đ (bạn hiện còn {getFriendRoomTicketCredits(currentUser)} vé).
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tên phòng đấu</label>
              <input
                type="text"
                value={newRoomForm.name}
                onChange={e => setNewRoomForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="VD: Phòng Ôn Từ Vựng Band 7.0"
                className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mã PIN (Để trống = Tự tạo)</label>
                <input
                  type="text"
                  value={newRoomForm.pin}
                  onChange={e => setNewRoomForm(prev => ({ ...prev, pin: e.target.value }))}
                  placeholder="6 số ngẫu nhiên"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mật khẩu phòng</label>
                <input
                  type="text"
                  value={newRoomForm.pass}
                  onChange={e => setNewRoomForm(prev => ({ ...prev, pass: e.target.value }))}
                  placeholder="ielts"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Số từ mỗi vòng</label>
                <select
                  value={newRoomForm.roundSize || 4}
                  onChange={e => setNewRoomForm(prev => ({ ...prev, roundSize: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  {[2, 4, 6, 8, 10, 12, 16, 20, 30, 50, 100, 200].map(n => (
                    <option key={n} value={n}>{n === 200 ? 'Tất cả từ trong kho' : `${n} từ / vòng`}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tốc độ giới hạn giờ</label>
                <select
                  value={newRoomForm.speedMode || 'normal'}
                  onChange={e => setNewRoomForm(prev => ({ ...prev, speedMode: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="relaxed">Chậm rãi (+6 giây/từ)</option>
                  <option value="normal">Tốc độ chuẩn</option>
                  <option value="turbo">Siêu tốc (-5 giây/từ)</option>
                </select>
              </div>
            </div>

            {(() => {
              const chosenMax = Math.max(2, Math.min(30, Number(newRoomForm.maxPlayers || 4)));
              const chosenTeams = [2, 3, 4].includes(Number(newRoomForm.teamCount)) && Number(newRoomForm.teamCount) <= chosenMax
                ? Number(newRoomForm.teamCount)
                : 0;
              const perTeamAvg = chosenTeams >= 2 ? Math.max(1, Math.floor(chosenMax / chosenTeams)) : 0;
              return (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Số người tối đa
                      </label>
                      <select
                        value={chosenMax}
                        onChange={e => {
                          const nextMax = Number(e.target.value) || 4;
                          setNewRoomForm(prev => {
                            const prevTeam = Number(prev.teamCount || 0);
                            return {
                              ...prev,
                              maxPlayers: nextMax,
                              teamCount: prevTeam > nextMax ? (nextMax >= 2 ? 2 : 0) : prevTeam
                            };
                          });
                        }}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      >
                        {[2, 4, 6, 8, 10, 12, 16, 20, 30].map(n => (
                          <option key={n} value={n}>{n} người</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Chế độ chia Team
                      </label>
                      <select
                        value={chosenTeams}
                        onChange={e => setNewRoomForm(prev => ({ ...prev, teamCount: Number(e.target.value) || 0 }))}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      >
                        <option value={0}>Đấu Đơn (Solo tự do)</option>
                        <option value={2} disabled={chosenMax < 2}>Chia 2 Team (A vs B)</option>
                        <option value={3} disabled={chosenMax < 3}>Chia 3 Team (A · B · C)</option>
                        <option value={4} disabled={chosenMax < 4}>Chia 4 Team (A · B · C · D)</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {chosenTeams >= 2
                      ? `⚡ Dự kiến: ${chosenMax} người · ${chosenTeams} Team (~${perTeamAvg} người/team) - tự động chia cân bằng khi vào phòng.`
                      : `⚡ Đấu Đơn: Tối đa ${chosenMax} người chơi tranh hạng trực tiếp.`}
                  </p>
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Bộ Từ Vựng Sử Dụng Trong Phòng</label>
              <select
                value={newRoomForm.topicPreset || 'core'}
                onChange={e => setNewRoomForm(prev => ({ ...prev, topicPreset: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="core">🎯 IELTS Core Academic (Mặc định)</option>
                {Object.entries(VOCAB_PRESETS || {})
                  .filter(([key]) => !(hiddenPresetVocabKeys || []).includes(key))
                  .map(([key, preset]) => (
                    <option key={key} value={key}>📚 {preset.label}</option>
                  ))}
                {(customVocabTopics || []).map(t => (
                  <option key={t.id} value={`custom:${t.id}`}>⭐ {t.label}</option>
                ))}
              </select>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(newRoomForm.shufflePerPlayer)}
                onChange={e => setNewRoomForm(prev => ({ ...prev, shufflePerPlayer: e.target.checked }))}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-600"
              />
              <div>
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">Đảo thứ tự từ riêng cho từng học sinh</p>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  {newRoomForm.shufflePerPlayer
                    ? 'Đang BẬT: Mỗi học sinh gặp thứ tự câu khác nhau (hạn chế nhìn bài nhau).'
                    : 'Đang TẮT: Tất cả cùng làm chung một bộ câu hỏi - ai trả lời nhanh nhất được điểm cao hơn.'}
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateRoomModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Tạo Phòng & Mở Lobby
              </button>
            </div>
          </div>
        </form>
      </div>
    )}

    {/* Visual Blooket/Quizizz-style Question Bank Editor for Game Arena */}
    {showVocabModal && (
      <Suspense fallback={null}>
      <GameVocabBankModal
        aiApiKey={aiApiKey}
        currentRoomPin={currentRoomPin}
        currentUser={currentUser}
        customVocabInput={customVocabInput}
        customVocabTopics={customVocabTopics}
        hiddenPresetVocabKeys={hiddenPresetVocabKeys}
        onHidePresetVocabKey={handleHidePresetVocabKey}
        onHideAllPresetVocabKeys={handleHideAllPresetVocabKeys}
        onRestorePresetVocabKeys={handleRestorePresetVocabKeys}
        onClose={() => setShowVocabModal(false)}
        onDeleteCustomVocabTopic={handleDeleteCustomVocabTopic}
        onSaveCustomVocabTopic={handleSaveCustomVocabTopic}
        onSaveRoomVocab={(serializedVocab, itemCount) => {
          if (currentRoomPin) {
            setRoomsDb(prev => ({
              ...prev,
              [currentRoomPin]: {
                ...normalizeRoomObject(prev[currentRoomPin], currentRoomPin),
                rawVocab: serializedVocab
              }
            }));
            dispatchSyncAction('UPSERT_ROOM', {
              pin: currentRoomPin,
              updates: { rawVocab: serializedVocab }
            });
          }
          setShowVocabModal(false);
          showToast(
            currentRoomPin
              ? `Đã lưu ${itemCount} câu hỏi cho phòng #${currentRoomPin}!`
              : `Đã lưu bộ ${itemCount} câu hỏi thành công!`
          );
        }}
        setCustomVocabInput={setCustomVocabInput}
        showToast={showToast}
      />
      </Suspense>
    )}

    {/* Teacher Add / Bulk Import Account Modal */}
    {showAddStudentModal && currentUser?.role === 'teacher' && (() => {
      const bulkParsedCount = parseBulkStudentsText(bulkStudentsText).length;
      const isCreatingTeacher = (newStudentForm.role || 'student') === 'teacher';
      return (
      <div className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
        <form
          onSubmit={async e => {
            e.preventDefault();
            if (creatingStudent) return;
            setCreatingStudent(true);
            try {
              await handleSaveNewStudents(e);
            } finally {
              setCreatingStudent(false);
            }
          }}
          className="apple-modal-sheet bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-700 p-6"
        >
          <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#007A7A] dark:text-[#1EE1D6]" /> Tạo Tài Khoản Mới
            </h3>
            <button type="button" onClick={() => setShowAddStudentModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-4">
            <button
              type="button"
              onClick={() => setAddStudentMode('single')}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                addStudentMode === 'single' ? 'bg-white dark:bg-slate-900 text-[#007A7A] dark:text-[#1EE1D6] shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tạo 1 Tài Khoản
            </button>
            <button
              type="button"
              onClick={() => setAddStudentMode('bulk')}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                addStudentMode === 'bulk' ? 'bg-white dark:bg-slate-900 text-[#007A7A] dark:text-[#1EE1D6] shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Nhập Hàng Loạt Học Viên ({bulkParsedCount})
            </button>
          </div>

          {addStudentMode === 'single' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Loại tài khoản</label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setNewStudentForm(prev => ({ ...prev, role: 'student' }))}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      !isCreatingTeacher ? 'bg-white dark:bg-slate-900 text-[#007A7A] dark:text-[#1EE1D6] shadow-sm' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Tài khoản Học viên
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewStudentForm(prev => ({ ...prev, role: 'teacher' }))}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      isCreatingTeacher ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-300 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Tài khoản Giáo viên
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tên đăng nhập</label>
                  <input
                    type="text"
                    value={newStudentForm.username}
                    onChange={e => setNewStudentForm(prev => ({ ...prev, username: e.target.value }))}
                    placeholder={isCreatingTeacher ? 'VD: teacher_lan' : 'VD: hocsinh_04'}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mật khẩu ban đầu</label>
                  <input
                    type="text"
                    value={newStudentForm.password}
                    onChange={e => setNewStudentForm(prev => ({ ...prev, password: e.target.value }))}
                    placeholder="123"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
              </div>
              <div className={`grid ${isCreatingTeacher ? 'grid-cols-1' : 'grid-cols-3'} gap-3`}>
                <div className={isCreatingTeacher ? '' : 'col-span-2'}>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Họ và tên</label>
                  <input
                    type="text"
                    value={newStudentForm.name}
                    onChange={e => setNewStudentForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder={isCreatingTeacher ? 'VD: Cô Ms. Như / Cô Ngọc Lan' : 'VD: Nguyễn Minh Khôi'}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
                {!isCreatingTeacher && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Target Band</label>
                    <select
                      value={newStudentForm.targetBand}
                      onChange={e => setNewStudentForm(prev => ({ ...prev, targetBand: Number(e.target.value) }))}
                      className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold"
                    >
                      {[5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0].map(b => (
                        <option key={b} value={b}>Band {b}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {isCreatingTeacher && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>Tài khoản Giáo viên có toàn quyền tạo đề thi, chấm bài và tạo/quản lý các tài khoản khác.</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Mỗi dòng 1 học viên theo định dạng: <code className="font-bold text-indigo-600 dark:text-indigo-300">username | Họ tên | mật khẩu | TargetBand</code>
              </p>
              <textarea
                rows={6}
                value={bulkStudentsText}
                onChange={e => setBulkStudentsText(e.target.value)}
                className="w-full p-3 font-mono text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Nhận diện hợp lệ: {bulkParsedCount} tài khoản học viên
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-5">
            <button
              type="button"
              onClick={() => setShowAddStudentModal(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creatingStudent}
              className="px-4 py-2 text-xs font-bold bg-[#007A7A] hover:bg-[#065B5B] disabled:opacity-55 text-white rounded-xl shadow flex items-center gap-1.5"
            >
              {creatingStudent ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}{' '}
              {creatingStudent ? 'Đang tạo...' : 'Tạo Tài Khoản'}
            </button>
          </div>
        </form>
      </div>
      );
    })()}

    {/* Teacher Reset Account Password Modal */}
    {editingStudentAccount && currentUser?.role === 'teacher' && (
      <div className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <form
          onSubmit={async e => {
            e.preventDefault();
            if (resettingPassword) return;
            setResettingPassword(true);
            try {
              await handleResetStudentPassword(e);
            } finally {
              setResettingPassword(false);
            }
          }}
          className="apple-modal-sheet bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full shadow-2xl border border-slate-200 dark:border-slate-700 p-6"
        >
          <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-500" /> Đặt Lại Mật Khẩu Tài Khoản
            </h3>
            <button type="button" onClick={() => setEditingStudentAccount(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-[#475569] dark:text-slate-400 mb-3">
            Tài khoản: <b className="text-slate-900 dark:text-white">{editingStudentAccount.name}</b> (<code className="font-mono">@{editingStudentAccount.username}</code>)
          </p>
          {currentUser?.isSuperAdmin && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs font-semibold text-amber-800 dark:text-amber-200">
              Quyền Quản Trị Hệ Thống: Có thể đặt lại mật khẩu mới cho mọi Giáo viên &amp; Học viên (tự động đăng xuất phiên cũ).
            </div>
          )}
          <div className="mb-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Mật khẩu mới</label>
              <button
                type="button"
                onClick={() => setStudentPasswordDraft('123456')}
                className="text-xs font-extrabold text-[#007A7A] dark:text-[#1EE1D6] hover:underline"
              >
                Đặt MK mặc định (123456)
              </button>
            </div>
            <input
              type="text"
              value={studentPasswordDraft}
              onChange={e => setStudentPasswordDraft(e.target.value)}
              placeholder="Nhập mật khẩu mới hoặc chọn 123456..."
              className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingStudentAccount(null)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={resettingPassword}
              className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-600 disabled:opacity-55 text-slate-950 rounded-xl shadow inline-flex items-center gap-1.5"
            >
              {resettingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {resettingPassword ? 'Đang lưu...' : 'Lưu Mật Khẩu'}
            </button>
          </div>
        </form>
      </div>
    )}
    {/* Account Avatar Upload & In-Game Head Preview Modal */}
    {showAvatarModal && currentUser && (
      <div className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="apple-modal-sheet bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-700 p-6">
          <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-500" /> Ảnh Đại Diện & Nhân Vật Game
            </h3>
            <button
              type="button"
              onClick={() => setShowAvatarModal(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 flex flex-col items-center text-center">
              <p className="text-xs font-bold text-[#475569] dark:text-slate-400 mb-2">Avatar Tài Khoản</p>
              <UserAvatarBadge user={currentUser} sizeClass="w-20 h-20" textClass="text-2xl" rounded="rounded-2xl" />
              {isAnimatedDataUrl(effectiveSelfAvatarUrl) && (
                <span className="mt-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-red-600 to-amber-500 text-white text-xs font-black uppercase">
                  ✨ Avatar Động VIP
                </span>
              )}
            </div>
            <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 flex flex-col items-center text-center">
              <p className="text-xs font-bold text-cyan-300 mb-2">Phi Thuyền Thú Cưng</p>
              <AnimalPilotAvatar
                animalId={myAnimalId}
                accessoryId={myAccessoryId}
                colorId={effectiveSelfAvatarUrl ? 'avatar' : myCrewColor}
                avatarUrl={effectiveSelfAvatarUrl}
                size={68}
                animate={true}
                onShip={true}
              />
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
            Tải ảnh khuôn mặt lên để dùng làm Avatar tài khoản và mở khóa tùy chọn <b>Đầu Avatar</b> trên phi hành gia trong Sảnh Chờ &amp; Bảng Đua Top.
          </p>

          {canUseSelfAnimatedAvatar ? (
            <div className="mb-3.5 p-3 rounded-2xl bg-gradient-to-r from-amber-50 to-rose-50 dark:from-amber-950/30 dark:to-rose-950/25 border border-amber-300 dark:border-amber-500/40 space-y-2">
              <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Đặc quyền Avatar Động VIP đang mở (.GIF / .WebP động ≤ 20 MB)</span>
              </p>
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={gifAvatarLinkInput}
                  onChange={e => setGifAvatarLinkInput(e.target.value)}
                  placeholder="Hoặc dán link ảnh động https://...gif"
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const cleanUrl = gifAvatarLinkInput.trim();
                    if (!/^https:\/\/.+/i.test(cleanUrl)) {
                      showToast('Vui lòng nhập đường dẫn ảnh bắt đầu bằng https://', 'error');
                      return;
                    }
                    const ok = await handleUpdateUserAvatar(cleanUrl);
                    if (ok) setGifAvatarLinkInput('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shrink-0 transition"
                >
                  Lưu Link
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-3.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/75 border border-rose-200 dark:border-rose-500/35 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Avatar Động (.GIF / .WebP động) - Đặc quyền IELTS VIP</span>
                </p>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  Mở Gói IELTS VIP ({vipPriceLabel}/1 tháng) để đặt ảnh đại diện chuyển động &amp; LED Neon nhiều màu.
                </p>
              </div>
              {onOpenVipCheckout && (
                <button
                  type="button"
                  onClick={onOpenVipCheckout}
                  className="vip-shimmer-badge px-3 py-1.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white text-xs font-black shrink-0 shadow-xs"
                >
                  Mở VIP ({vipPriceLabel})
                </button>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <label className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer transition flex items-center justify-center gap-2 shadow-sm">
              <Upload className="w-4 h-4" />
              <span>
                {canUseSelfAnimatedAvatar
                  ? (currentUser.avatarUrl ? 'Chọn Ảnh / GIF Động Khác' : 'Tải Ảnh Hoặc GIF Động (.GIF / .WebP)')
                  : (currentUser.avatarUrl ? 'Chọn Ảnh Khác' : 'Tải Ảnh Khuôn Mặt Lên')}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const animated = await detectAnimatedImageFile(file);
                    const rawDataUrl = await readImageFileAsDataUrl(file);
                    if (animated) {
                      if (!canUseSelfAnimatedAvatar) {
                        showToast(`Ảnh Avatar Động (.GIF/.WebP) chỉ dành cho Gói IELTS VIP (${vipPriceLabel}/1 tháng) - ảnh sẽ được cắt thành ảnh tĩnh.`, 'info');
                        setAvatarCropState({ sourceUrl: rawDataUrl, target: 'self_avatar' });
                        return;
                      }
                      if (rawDataUrl.length > VIP_ANIMATED_AVATAR_MAX_DATA_URL_LENGTH) {
                        showToast('Ảnh GIF/WebP động vượt quá 20 MB. Vui lòng nén nhẹ hơn hoặc dán link https:// bên trên!', 'error');
                        return;
                      }
                      await handleUpdateUserAvatar(rawDataUrl);
                      return;
                    }
                    setAvatarCropState({ sourceUrl: rawDataUrl, target: 'self_avatar' });
                  } catch (err) {
                    showToast(err.message || 'Không thể xử lý ảnh này!', 'error');
                  }
                }}
              />
            </label>

            {effectiveSelfAvatarUrl && (
              <div className="flex flex-wrap items-center gap-2">
                {(effectiveSelfAvatarUrl.startsWith('data:image/') || isSyncMediaUrl(effectiveSelfAvatarUrl)) && !isAnimatedDataUrl(effectiveSelfAvatarUrl) && (
                  <button
                    type="button"
                    onClick={() => setAvatarCropState({ sourceUrl: effectiveSelfAvatarUrl, target: 'self_avatar' })}
                    className="flex-1 min-w-[110px] py-2 px-3 rounded-xl bg-[#EDFFFD] dark:bg-teal-950/50 hover:bg-teal-100/70 dark:hover:bg-teal-900/50 border border-teal-200 dark:border-teal-800 text-[#007A7A] dark:text-[#1EE1D6] text-xs font-bold transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Crop className="w-3.5 h-3.5" /> Cắt Ảnh
                  </button>
                )}
                {myCrewColor !== 'avatar' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleChangeCrewColor('avatar');
                      showToast('Đã chọn đầu Avatar làm nhân vật Game!');
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-xs font-bold transition"
                  >
                    Đặt làm nhân vật Game
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleUpdateUserAvatar('')}
                  className="flex-1 py-2 px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-bold transition"
                >
                  Gỡ Ảnh Avatar
                </button>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Teacher Grading Modal (Listening, Reading, Writing & Speaking) */}
    {(currentUser?.role === 'teacher' || currentUser?.isSuperAdmin) && gradingAttempt && (
      <Suspense fallback={null}>
      <TeacherGradingModal
        aiGradingStep={aiGradingStep}
        gradingAttempt={gradingAttempt}
        gradingScores={gradingScores}
        handleTeacherAIGrade={handleTeacherAIGrade}
        handleTeacherAIGradeSpeaking={handleTeacherAIGradeSpeaking}
        isGradingAI={isGradingAI}
        recalculateObjectiveScores={recalculateObjectiveScores}
        saveTeacherGrading={saveTeacherGrading}
        saveTeacherScoreOverride={saveTeacherScoreOverride}
        setGradingAttempt={setGradingAttempt}
        setGradingScores={setGradingScores}
      />
      </Suspense>
    )}

    <ImageCropperModal
      isOpen={Boolean(avatarCropState?.sourceUrl)}
      sourceUrl={avatarCropState?.sourceUrl || ''}
      mode="avatar"
      confirmLabel="Lưu Ảnh Đại Diện"
      onCancel={() => setAvatarCropState(null)}
      onError={msg => showToast(msg || 'Không thể cắt ảnh đại diện.', 'error')}
      onConfirm={croppedUrl => {
        const target = avatarCropState?.target;
        setAvatarCropState(null);
        if (target === 'editing_avatar') {
          setEditingTargetUser(prev => (prev ? { ...prev, avatarUrl: croppedUrl } : prev));
        } else {
          handleUpdateUserAvatar(croppedUrl);
        }
      }}
    />

    {/* Global Floating Toast */}
    {globalToast.visible && (
      <div className={`fixed bottom-6 right-6 z-50 text-white text-xs font-bold px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-2 max-w-md ${
        globalToast.type === 'error'
          ? 'bg-rose-900 dark:bg-rose-950 border-rose-500'
          : 'bg-slate-900 dark:bg-slate-800 border-slate-700'
      }`}>
        {globalToast.type === 'error' ? (
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
        ) : (
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        <span>{globalToast.text}</span>
      </div>
    )}
    </>
  );
}
