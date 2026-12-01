import { useState } from 'react';
import {
  CheckCircle,
  Edit3,
  Eye,
  PenTool,
  Plus,
  Trash2,
  XCircle
} from 'lucide-react';
import { roundDownIeltsHalfBand, roundWholeBand } from '../../utils/examHelpers';
import {
  createEditableAiDetailsSnapshot,
  renderWritingHighlightedTokens
} from '../../utils/writingHighlight';

export default function TeacherWritingAiEditor({
  draftAiDetails,
  setDraftAiDetails,
  writingTaskScope = 'both',
  task1Band = 0,
  task2Band = 0,
  onSyncTaskBand,
  onRunAiGrade,
  isGradingAI = false,
  isPublishedToStudent = false
}) {
  const [mode, setMode] = useState('preview'); // 'preview' | 'edit'
  const [activeTab, setActiveTab] = useState('criteria'); // 'criteria' | 'sentences' | 'errors' | 'revision'

  if (!draftAiDetails) {
    return (
      <div
        data-surface-panel="true"
        className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-5 text-center space-y-3"
      >
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold border border-[#BAE6FD] dark:border-[#0284C7]/40">
          <PenTool className="w-3.5 h-3.5" /> Chưa có bảng phân tích chi tiết AI Writing
        </div>
        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mx-auto max-w-lg leading-relaxed">
          Chạy AI để tạo bảng 4 tiêu chí, phân tích từng câu{' '}
          <span className="font-bold text-rose-600 dark:text-rose-400">[GR]</span> /{' '}
          <span className="font-bold text-amber-700 dark:text-amber-300">[LR]</span> và bài sửa Band 8.5+, hoặc tự nhập thủ công.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            disabled={isGradingAI}
            onClick={onRunAiGrade}
            className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-55 text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <PenTool className="w-3.5 h-3.5" /> Chạy AI Chấm &amp; Phân Tích Ngay
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftAiDetails(createEditableAiDetailsSnapshot(null, { task1Band, task2Band }));
              setMode('edit');
            }}
            className="px-3.5 py-2 rounded-md text-xs font-bold bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
          >
            Tự Tạo Bảng Phân Tích Thủ Công
          </button>
        </div>
      </div>
    );
  }

  const sentenceList = Array.isArray(draftAiDetails.sentenceAnalysis) ? draftAiDetails.sentenceAnalysis : [];
  const spellingList = Array.isArray(draftAiDetails.spellingGrammarNotes) ? draftAiDetails.spellingGrammarNotes : [];
  const grSummaryList = Array.isArray(draftAiDetails.grErrorSummaryVi) ? draftAiDetails.grErrorSummaryVi : [];
  const logicList = Array.isArray(draftAiDetails.taskLogicCritiques) ? draftAiDetails.taskLogicCritiques : [];
  const vocabList = Array.isArray(draftAiDetails.vocabularyUpgrades) ? draftAiDetails.vocabularyUpgrades : [];
  const revBullets = Array.isArray(draftAiDetails.revisionKeyImprovementsVi) ? draftAiDetails.revisionKeyImprovementsVi : [];
  const totalErrorsCount = spellingList.length + grSummaryList.length;

  const updateCriterion = (taskField, key, rawVal) => {
    const isScore = key !== 'comment';
    const nextVal = isScore ? roundWholeBand(Math.max(0, Math.min(9, Number(rawVal) || 0))) : rawVal;
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      const curTask = prev[taskField] || {};
      const nextTask = { ...curTask, [key]: nextVal };
      if (isScore && onSyncTaskBand) {
        const firstKey = taskField === 'task1Criteria' ? 'ta' : 'tr';
        const avg = (
          (Number(nextTask[firstKey]) || 0) +
          (Number(nextTask.cc) || 0) +
          (Number(nextTask.lr) || 0) +
          (Number(nextTask.gra) || 0)
        ) / 4;
        const computedBand = avg > 0 ? roundDownIeltsHalfBand(avg) : 0;
        onSyncTaskBand(taskField === 'task1Criteria' ? 'task1Band' : 'task2Band', computedBand);
      }
      return { ...prev, [taskField]: nextTask };
    });
  };

  const updateSentenceRow = (idx, field, val) => {
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      const next = [...(prev.sentenceAnalysis || [])];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, sentenceAnalysis: next };
    });
  };

  const addSentenceRow = () => {
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      const current = prev.sentenceAnalysis || [];
      return {
        ...prev,
        sentenceAnalysis: [
          ...current,
          {
            sentenceNumber: current.length + 1,
            task: writingTaskScope === 'task1' ? 'Task 1' : 'Task 2',
            sentence: '',
            errorType: '[GR] / [LR]',
            errorDescription: '[GR] ',
            correction: ''
          }
        ]
      };
    });
  };

  const removeSentenceRow = (idx) => {
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      const next = (prev.sentenceAnalysis || [])
        .filter((_, i) => i !== idx)
        .map((row, i) => ({ ...row, sentenceNumber: i + 1 }));
      return { ...prev, sentenceAnalysis: next };
    });
  };

  const updateListFieldItem = (listKey, idx, field, val) => {
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      const next = [...(prev[listKey] || [])];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, [listKey]: next };
    });
  };

  const addListFieldItem = (listKey, template) => {
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      return { ...prev, [listKey]: [...(prev[listKey] || []), template] };
    });
  };

  const removeListFieldItem = (listKey, idx) => {
    setDraftAiDetails(prev => {
      if (!prev) return prev;
      return { ...prev, [listKey]: (prev[listKey] || []).filter((_, i) => i !== idx) };
    });
  };

  const tabs = [
    { id: 'criteria', label: '4 Tiêu chí & Nhận xét' },
    { id: 'sentences', label: `Phân tích từng câu (${sentenceList.length})` },
    { id: 'errors', label: `Lỗi & Tổng hợp [GR] (${totalErrorsCount})` },
    { id: 'revision', label: 'Bài sửa Band 8.5+ & Từ vựng' }
  ];

  const inputClass =
    'w-full min-w-0 px-3 py-2 bg-white dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs sm:text-[13px] leading-relaxed text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]';
  const textareaClass = `${inputClass} resize-y`;

  return (
    <div
      data-surface-panel="true"
      className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden min-w-0"
    >
      {/* Header Bar */}
      <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] uppercase tracking-wide flex items-center gap-1.5">
              <PenTool className="w-3.5 h-3.5 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
              Kết Quả Phân Tích Chi Tiết AI Writing
            </h4>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                isPublishedToStudent
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              {isPublishedToStudent ? 'Đã trả điểm cho HS' : 'Bản nháp · HS chưa thấy'}
            </span>
          </div>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
            Xem trước hoặc chỉnh sửa trực tiếp nhận xét AI trước khi duyệt trả điểm.
          </p>
        </div>

        {/* Mode Switch */}
        <div className="inline-flex items-center p-1 rounded-md bg-[#E2E8F0]/70 dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
              mode === 'preview'
                ? 'bg-white dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Xem trước HS
          </button>
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
              mode === 'edit'
                ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa AI
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="px-4 py-2 bg-white dark:bg-[#18181B] border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-nowrap overflow-x-auto max-w-full gap-1.5 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-bold shrink-0 transition-colors ${
              activeTab === t.id
                ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] border border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body — natural scroll on mobile/tablet inside modal, spacious scroll on large desktop */}
      <div className="p-3.5 sm:p-4 space-y-4 lg:max-h-[65vh] lg:overflow-y-auto cd-exam-scroll min-w-0">
        {/* TAB 1: 4 CRITERIA */}
        {activeTab === 'criteria' && (
          <div className="space-y-4">
            <div className={`grid grid-cols-1 ${writingTaskScope === 'both' ? 'md:grid-cols-2' : ''} gap-4`}>
              {writingTaskScope !== 'task2' && (
                <div
                  data-surface-panel="true"
                  className="p-3.5 sm:p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] space-y-3 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5 tabular-nums">
                      <PenTool className="w-3.5 h-3.5" /> Task 1 Criteria (Band {task1Band})
                    </span>
                    <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA]">Điểm chẵn 0–9</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { k: 'ta', label: 'TA' },
                      { k: 'cc', label: 'CC' },
                      { k: 'lr', label: 'LR' },
                      { k: 'gra', label: 'GRA' }
                    ].map(c => (
                      <div key={c.k} className="bg-white dark:bg-[#18181B] p-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A]">
                        <span className="text-[11px] font-bold text-[#64748B] dark:text-[#A1A1AA] block mb-1">{c.label}</span>
                        {mode === 'edit' ? (
                          <input
                            type="number"
                            min="0"
                            max="9"
                            step="1"
                            value={draftAiDetails.task1Criteria?.[c.k] ?? 0}
                            onChange={e => updateCriterion('task1Criteria', c.k, e.target.value)}
                            className="w-full min-w-0 text-center py-1 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-extrabold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                          />
                        ) : (
                          <strong className="text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
                            {draftAiDetails.task1Criteria?.[c.k] ?? 0}
                          </strong>
                        )}
                      </div>
                    ))}
                  </div>
                  {mode === 'edit' ? (
                    <textarea
                      rows={3}
                      value={draftAiDetails.task1Criteria?.comment || ''}
                      onChange={e => updateCriterion('task1Criteria', 'comment', e.target.value)}
                      placeholder="Nhận xét chi tiết 4 tiêu chí Task 1..."
                      className={textareaClass}
                    />
                  ) : (
                    <p className="text-xs sm:text-[13px] text-[#334155] dark:text-[#D4D4D8] leading-relaxed whitespace-pre-line max-w-none">
                      {draftAiDetails.task1Criteria?.comment || 'Chưa có nhận xét chi tiết Task 1.'}
                    </p>
                  )}
                </div>
              )}

              {writingTaskScope !== 'task1' && (
                <div
                  data-surface-panel="true"
                  className="p-3.5 sm:p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] space-y-3 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5 tabular-nums">
                      <PenTool className="w-3.5 h-3.5" /> Task 2 Criteria (Band {task2Band})
                    </span>
                    <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA]">Điểm chẵn 0–9</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { k: 'tr', label: 'TR' },
                      { k: 'cc', label: 'CC' },
                      { k: 'lr', label: 'LR' },
                      { k: 'gra', label: 'GRA' }
                    ].map(c => (
                      <div key={c.k} className="bg-white dark:bg-[#18181B] p-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A]">
                        <span className="text-[11px] font-bold text-[#64748B] dark:text-[#A1A1AA] block mb-1">{c.label}</span>
                        {mode === 'edit' ? (
                          <input
                            type="number"
                            min="0"
                            max="9"
                            step="1"
                            value={draftAiDetails.task2Criteria?.[c.k] ?? 0}
                            onChange={e => updateCriterion('task2Criteria', c.k, e.target.value)}
                            className="w-full min-w-0 text-center py-1 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-extrabold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                          />
                        ) : (
                          <strong className="text-sm font-extrabold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
                            {draftAiDetails.task2Criteria?.[c.k] ?? 0}
                          </strong>
                        )}
                      </div>
                    ))}
                  </div>
                  {mode === 'edit' ? (
                    <textarea
                      rows={3}
                      value={draftAiDetails.task2Criteria?.comment || ''}
                      onChange={e => updateCriterion('task2Criteria', 'comment', e.target.value)}
                      placeholder="Nhận xét chi tiết 4 tiêu chí Task 2..."
                      className={textareaClass}
                    />
                  ) : (
                    <p className="text-xs sm:text-[13px] text-[#334155] dark:text-[#D4D4D8] leading-relaxed whitespace-pre-line max-w-none">
                      {draftAiDetails.task2Criteria?.comment || 'Chưa có nhận xét chi tiết Task 2.'}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Strengths & Improvements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                data-surface-panel="true"
                className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2 min-w-0"
              >
                <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5" /> Điểm mạnh nổi bật
                </span>
                {mode === 'edit' ? (
                  <textarea
                    rows={3}
                    value={(draftAiDetails.strengths || []).join('\n')}
                    onChange={e =>
                      setDraftAiDetails(prev => ({
                        ...prev,
                        strengths: e.target.value.split('\n').map(s => s.trim()).filter(Boolean)
                      }))
                    }
                    placeholder="Mỗi dòng 1 điểm mạnh..."
                    className={textareaClass}
                  />
                ) : (draftAiDetails.strengths || []).length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs sm:text-[13px] text-[#334155] dark:text-[#D4D4D8] leading-relaxed">
                    {draftAiDetails.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                ) : (
                  <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">Chưa có ghi chú điểm mạnh.</p>
                )}
              </div>

              <div
                data-surface-panel="true"
                className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 space-y-2 min-w-0"
              >
                <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5" /> Điểm cần cải thiện ưu tiên
                </span>
                {mode === 'edit' ? (
                  <textarea
                    rows={3}
                    value={(draftAiDetails.improvements || []).join('\n')}
                    onChange={e =>
                      setDraftAiDetails(prev => ({
                        ...prev,
                        improvements: e.target.value.split('\n').map(s => s.trim()).filter(Boolean)
                      }))
                    }
                    placeholder="Mỗi dòng 1 điểm cần cải thiện..."
                    className={textareaClass}
                  />
                ) : (draftAiDetails.improvements || []).length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs sm:text-[13px] text-[#334155] dark:text-[#D4D4D8] leading-relaxed">
                    {draftAiDetails.improvements.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                ) : (
                  <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">Chưa có ghi chú cần cải thiện.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SENTENCE-BY-SENTENCE TABLE */}
        {activeTab === 'sentences' && (
          <div className="space-y-3 min-w-0">
            {mode === 'preview' ? (
              sentenceList.length === 0 ? (
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic py-4 text-center">
                  Chưa có dòng phân tích câu nào. Chuyển sang chế độ <strong>Chỉnh sửa AI</strong> hoặc bấm <strong>AI Gợi Ý Chấm Điểm</strong>.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
                  <table className="w-full min-w-[600px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-b border-[#E2E8F0] dark:border-[#27272A]">
                        <th className="py-2.5 px-2.5 font-bold w-10 text-center">#</th>
                        <th className="py-2.5 px-3 font-bold w-[31%]">Sentence</th>
                        <th className="py-2.5 px-3 font-bold w-[34%]">Grammatical or Vocabulary Error</th>
                        <th className="py-2.5 px-3 font-bold w-[31%]">Correction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                      {sentenceList.map((row, idx) => (
                        <tr key={idx} className="align-top hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60">
                          <td className="py-2.5 px-2.5 text-center font-extrabold tabular-nums text-[#64748B] dark:text-[#A1A1AA]">
                            {row.sentenceNumber ?? idx + 1}
                          </td>
                          <td className="py-2.5 px-3 text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed">
                            <span className="inline-block text-[11px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#D4D4D8] mr-1.5">
                              {row.task || 'Essay'}
                            </span>
                            {renderWritingHighlightedTokens(row.sentence, 'error')}
                          </td>
                          <td className="py-2.5 px-3 text-[#334155] dark:text-[#D4D4D8] leading-relaxed">
                            {renderWritingHighlightedTokens(row.errorDescription, 'default')}
                          </td>
                          <td className="py-2.5 px-3 text-emerald-800 dark:text-emerald-400 font-medium leading-relaxed">
                            {renderWritingHighlightedTokens(row.correction, 'correction')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-none">
                  Mẹo: Bọc từ sai hoặc từ sửa bằng <code>**từ**</code> để tô nổi, mở đầu lỗi bằng <code>[GR]</code>, <code>[LR]</code> hoặc <code>[OK]</code>.
                </p>
                {sentenceList.map((row, idx) => (
                  <div
                    key={idx}
                    data-surface-panel="true"
                    className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#0F172A] dark:bg-[#27272A] text-white tabular-nums">
                          #{row.sentenceNumber ?? idx + 1}
                        </span>
                        <select
                          value={row.task || 'Task 2'}
                          onChange={e => updateSentenceRow(idx, 'task', e.target.value)}
                          className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]"
                        >
                          <option value="Task 1">Task 1</option>
                          <option value="Task 2">Task 2</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSentenceRow(idx)}
                        className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                        title="Xóa dòng câu này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-[#475569] dark:text-[#A1A1AA] mb-1">
                          Câu gốc (bọc **lỗi**)
                        </label>
                        <textarea
                          rows={3}
                          value={row.sentence || ''}
                          onChange={e => updateSentenceRow(idx, 'sentence', e.target.value)}
                          className={textareaClass}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-rose-700 dark:text-rose-400 mb-1">
                          Lỗi [GR] / [LR]
                        </label>
                        <textarea
                          rows={3}
                          value={row.errorDescription || ''}
                          onChange={e => updateSentenceRow(idx, 'errorDescription', e.target.value)}
                          className={textareaClass}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                          Câu sửa Band 8+ (bọc **sửa**)
                        </label>
                        <textarea
                          rows={3}
                          value={row.correction || ''}
                          onChange={e => updateSentenceRow(idx, 'correction', e.target.value)}
                          className={textareaClass}
                        />
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addSentenceRow}
                  className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#F0F9FF] dark:bg-[#0284C7]/20 hover:bg-[#E0F2FE] dark:hover:bg-[#0284C7]/30 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm dòng phân tích câu
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SPELLING NOTES + VIETNAMESE [GR] SUMMARY */}
        {activeTab === 'errors' && (
          <div className="space-y-5">
            {/* Vietnamese [GR] Summary */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-extrabold text-rose-800 dark:text-rose-400 uppercase tabular-nums">
                  Tổng Hợp Lỗi Ngữ Pháp ([GR]) Tiếng Việt ({grSummaryList.length})
                </h5>
                {mode === 'edit' && (
                  <button
                    type="button"
                    onClick={() =>
                      addListFieldItem('grErrorSummaryVi', {
                        categoryVi: '',
                        sentenceNumbers: [],
                        explanationVi: '',
                        examples: []
                      })
                    }
                    className="px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm nhóm [GR]
                  </button>
                )}
              </div>

              {grSummaryList.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">Chưa có nhóm lỗi [GR] nào.</p>
              ) : mode === 'preview' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {grSummaryList.map((grp, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold text-rose-800 dark:text-rose-300">{grp.categoryVi}</span>
                        {Array.isArray(grp.sentenceNumbers) && grp.sentenceNumbers.length > 0 && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 tabular-nums">
                            Câu: {grp.sentenceNumbers.map(n => `#${n}`).join(', ')}
                          </span>
                        )}
                      </div>
                      <p className="text-[#334155] dark:text-[#D4D4D8] leading-relaxed max-w-none">{grp.explanationVi}</p>
                      {Array.isArray(grp.examples) && grp.examples.length > 0 && (
                        <ul className="space-y-0.5 pt-1 border-t border-rose-200/60 dark:border-rose-500/20 font-mono text-[11px] text-[#334155] dark:text-[#D4D4D8]">
                          {grp.examples.map((ex, i) => <li key={i}>• {ex}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {grSummaryList.map((grp, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/30 dark:bg-[#09090B] space-y-2"
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <input
                          type="text"
                          value={grp.categoryVi || ''}
                          onChange={e => updateListFieldItem('grErrorSummaryVi', idx, 'categoryVi', e.target.value)}
                          placeholder="Tên nhóm lỗi (VD: Thiếu mạo từ / Sai giới từ)"
                          className={`${inputClass} flex-1 font-bold`}
                        />
                        <input
                          type="text"
                          value={(grp.sentenceNumbers || []).join(', ')}
                          onChange={e =>
                            updateListFieldItem(
                              'grErrorSummaryVi',
                              idx,
                              'sentenceNumbers',
                              e.target.value
                                .split(',')
                                .map(x => Number(x.trim()))
                                .filter(n => Number.isFinite(n) && n > 0)
                            )
                          }
                          placeholder="Số câu: 1, 3, 5"
                          className="w-full sm:w-32 min-w-0 px-3 py-2 bg-white dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                        />
                        <button
                          type="button"
                          onClick={() => removeListFieldItem('grErrorSummaryVi', idx)}
                          className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/15 rounded-md shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={grp.explanationVi || ''}
                        onChange={e => updateListFieldItem('grErrorSummaryVi', idx, 'explanationVi', e.target.value)}
                        placeholder="Giải thích quy tắc ngữ pháp bằng tiếng Việt..."
                        className={textareaClass}
                      />
                      <textarea
                        rows={2}
                        value={(grp.examples || []).join('\n')}
                        onChange={e =>
                          updateListFieldItem(
                            'grErrorSummaryVi',
                            idx,
                            'examples',
                            e.target.value.split('\n').map(s => s.trim()).filter(Boolean)
                          )
                        }
                        placeholder="Mỗi dòng 1 ví dụ: sai -> đúng"
                        className={`${textareaClass} font-mono`}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Spelling & Quick Grammar Notes */}
            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-[#27272A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] uppercase tabular-nums">
                  Lỗi Chính Tả &amp; Dùng Từ Cần Sửa Ngay ({spellingList.length})
                </h5>
                {mode === 'edit' && (
                  <button
                    type="button"
                    onClick={() =>
                      addListFieldItem('spellingGrammarNotes', {
                        type: 'Chính tả',
                        wrong: '',
                        fixed: '',
                        note: ''
                      })
                    }
                    className="px-2.5 py-1 rounded-md text-xs font-bold bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm lỗi
                  </button>
                )}
              </div>

              {spellingList.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">Chưa có ghi chú lỗi chính tả nào.</p>
              ) : mode === 'preview' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {spellingList.map((item, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-xs space-y-1"
                    >
                      <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300">
                        {item.type || 'Lỗi'}
                      </span>
                      <p className="text-[#0F172A] dark:text-[#FAFAFA] max-w-none">
                        <span className="line-through text-rose-600 dark:text-rose-400 font-semibold">{item.wrong}</span>
                        {' → '}
                        <span className="text-emerald-700 dark:text-emerald-400 font-extrabold">{item.fixed}</span>
                      </p>
                      {item.note && <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-none">{item.note}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {spellingList.map((item, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={item.type || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'type', e.target.value)}
                        placeholder="Loại lỗi"
                        className="sm:col-span-2 min-w-0 px-2.5 py-1.5 bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]"
                      />
                      <input
                        type="text"
                        value={item.wrong || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'wrong', e.target.value)}
                        placeholder="Từ/cụm sai"
                        className="sm:col-span-3 min-w-0 px-2.5 py-1.5 bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs text-rose-700 dark:text-rose-400"
                      />
                      <input
                        type="text"
                        value={item.fixed || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'fixed', e.target.value)}
                        placeholder="Sửa đúng"
                        className="sm:col-span-3 min-w-0 px-2.5 py-1.5 bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs text-emerald-700 dark:text-emerald-400 font-bold"
                      />
                      <input
                        type="text"
                        value={item.note || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'note', e.target.value)}
                        placeholder="Giải thích ngắn"
                        className="sm:col-span-3 min-w-0 px-2.5 py-1.5 bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                      />
                      <button
                        type="button"
                        onClick={() => removeListFieldItem('spellingGrammarNotes', idx)}
                        className="sm:col-span-1 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-md justify-self-end"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: REVISED ESSAYS, LOGIC & VOCAB */}
        {activeTab === 'revision' && (
          <div className="space-y-4">
            {writingTaskScope !== 'task2' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#0369A1] dark:text-[#38BDF8] uppercase">
                  Bài Sửa Nâng Cấp Task 1 (Band 8.5+)
                </label>
                {mode === 'edit' ? (
                  <textarea
                    rows={5}
                    value={draftAiDetails.revisedTask1 || ''}
                    onChange={e => setDraftAiDetails(prev => ({ ...prev, revisedTask1: e.target.value }))}
                    placeholder="Nhập hoặc chỉnh sửa bài sửa Task 1..."
                    className={textareaClass}
                  />
                ) : (
                  <div
                    data-surface-panel="true"
                    className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-xs sm:text-[13px] text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed"
                  >
                    {draftAiDetails.revisedTask1 || 'Chưa có bài sửa nâng cấp Task 1.'}
                  </div>
                )}
              </div>
            )}

            {writingTaskScope !== 'task1' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#0369A1] dark:text-[#38BDF8] uppercase">
                  Bài Sửa Nâng Cấp Task 2 (Band 8.5+)
                </label>
                {mode === 'edit' ? (
                  <textarea
                    rows={6}
                    value={draftAiDetails.revisedTask2 || ''}
                    onChange={e => setDraftAiDetails(prev => ({ ...prev, revisedTask2: e.target.value }))}
                    placeholder="Nhập hoặc chỉnh sửa bài sửa Task 2..."
                    className={textareaClass}
                  />
                ) : (
                  <div
                    data-surface-panel="true"
                    className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-xs sm:text-[13px] text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed"
                  >
                    {draftAiDetails.revisedTask2 || 'Chưa có bài sửa nâng cấp Task 2.'}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] uppercase">
                Điểm Nâng Cấp Chính (TA/TR &amp; Coherence/Cohesion)
              </label>
              {mode === 'edit' ? (
                <textarea
                  rows={3}
                  value={revBullets.join('\n')}
                  onChange={e =>
                    setDraftAiDetails(prev => ({
                      ...prev,
                      revisionKeyImprovementsVi: e.target.value.split('\n').map(s => s.trim()).filter(Boolean)
                    }))
                  }
                  placeholder="Mỗi dòng 1 ý giải thích điểm nâng cấp..."
                  className={textareaClass}
                />
              ) : revBullets.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-[13px] text-[#334155] dark:text-[#D4D4D8] leading-relaxed">
                  {revBullets.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              ) : (
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">Chưa có ghi chú điểm nâng cấp.</p>
              )}
            </div>

            {/* Summary counts of Logic & Vocab upgrades */}
            {(logicList.length > 0 || vocabList.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#E2E8F0] dark:border-[#27272A]">
                {logicList.length > 0 && (
                  <div data-surface-panel="true" className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15 space-y-1.5 text-xs">
                    <span className="font-extrabold text-amber-800 dark:text-amber-300 block tabular-nums">
                      Lỗi Tư Duy Đề &amp; Lập Luận ({logicList.length})
                    </span>
                    {logicList.map((c, i) => (
                      <div key={i} className="pb-1.5 border-b last:border-b-0 border-amber-200/60 dark:border-amber-500/20">
                        <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] max-w-none">{c.issue}</p>
                        {c.suggestion && <p className="text-emerald-700 dark:text-emerald-400 max-w-none">→ {c.suggestion}</p>}
                      </div>
                    ))}
                  </div>
                )}
                {vocabList.length > 0 && (
                  <div data-surface-panel="true" className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-1.5 text-xs">
                    <span className="font-extrabold text-emerald-800 dark:text-emerald-400 block tabular-nums">
                      Nâng Cấp Từ Vựng &amp; Collocation ({vocabList.length})
                    </span>
                    {vocabList.slice(0, 8).map((v, i) => (
                      <div key={i} className="pb-1 border-b last:border-b-0 border-emerald-200/60 dark:border-emerald-500/20">
                        <span className="line-through text-[#64748B] dark:text-[#A1A1AA]">{v.basic}</span> →{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400">{v.upgraded}</strong>
                        {v.collocation ? <span className="text-[#0369A1] dark:text-[#38BDF8]"> ({v.collocation})</span> : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
