import { useState } from 'react';
import {
  CheckCircle,
  Edit3,
  Eye,
  PenTool,
  Plus,
  Sparkles,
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
        className="rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900/60 p-5 text-center space-y-3"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-500/15 text-[#007A7A] dark:text-[#1EE1D6] text-xs font-bold border border-teal-200 dark:border-teal-500/30">
          <Sparkles className="w-3.5 h-3.5" /> Chưa có bảng phân tích chi tiết AI Writing
        </div>
        <p className="text-xs text-[#475569] dark:text-zinc-400 mx-auto max-w-xl leading-relaxed">
          Bấm <strong>AI Gợi Ý Chấm Điểm</strong> để AI chấm 4 tiêu chí, phân tích từng câu có gắn nhãn{' '}
          <span className="font-bold text-rose-600 dark:text-rose-400">[GR]</span> /{' '}
          <span className="font-bold text-amber-700 dark:text-amber-300">[LR]</span>, tổng hợp lỗi ngữ pháp tiếng Việt và viết bài sửa Band 8.5+ — sau đó giáo viên có thể xem trước và chỉnh sửa toàn bộ trước khi duyệt trả cho học sinh.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            disabled={isGradingAI}
            onClick={onRunAiGrade}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#007A7A] hover:bg-[#065B5B] disabled:opacity-55 text-white flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Chạy AI Chấm &amp; Phân Tích Ngay
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftAiDetails(createEditableAiDetailsSnapshot(null, { task1Band, task2Band }));
              setMode('edit');
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 transition"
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

  return (
    <div
      data-surface-panel="true"
      className="rounded-2xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm"
    >
      {/* Header Bar */}
      <div className="px-4 py-3 bg-slate-50 dark:bg-zinc-950/80 border-b border-slate-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wide flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#007A7A] dark:text-[#1EE1D6]" />
              Kết Quả Phân Tích Chi Tiết AI Writing
            </h4>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                isPublishedToStudent
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              {isPublishedToStudent ? 'Đã trả điểm cho HS' : 'Bản nháp · HS chưa thấy'}
            </span>
          </div>
          <p className="text-xs text-[#475569] dark:text-zinc-400">
            Giáo viên xem lại toàn bộ nhận xét, bảng sửa từng câu và chỉnh sửa trực tiếp trước khi duyệt trả cho học sinh.
          </p>
        </div>

        {/* Mode Switch */}
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/75 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              mode === 'preview'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Xem trước HS
          </button>
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              mode === 'edit'
                ? 'bg-[#007A7A] text-white shadow-sm'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa AI
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="px-4 py-2 bg-white dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap gap-1.5">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === t.id
                ? 'bg-teal-50 dark:bg-teal-500/20 text-[#007A7A] dark:text-[#1EE1D6] border border-teal-200 dark:border-teal-500/40'
                : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="p-4 space-y-4 max-h-[52vh] overflow-y-auto cd-exam-scroll">
        {/* TAB 1: 4 CRITERIA */}
        {activeTab === 'criteria' && (
          <div className="space-y-4">
            <div className={`grid grid-cols-1 ${writingTaskScope === 'both' ? 'md:grid-cols-2' : ''} gap-4`}>
              {writingTaskScope !== 'task2' && (
                <div
                  data-surface-panel="true"
                  className="p-4 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-950/60 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5" /> Task 1 Criteria (Band {task1Band})
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Điểm chẵn 0–9</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { k: 'ta', label: 'TA' },
                      { k: 'cc', label: 'CC' },
                      { k: 'lr', label: 'LR' },
                      { k: 'gra', label: 'GRA' }
                    ].map(c => (
                      <div key={c.k} className="bg-white dark:bg-zinc-900 p-2 rounded-lg border border-slate-200 dark:border-zinc-700">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 block mb-1">{c.label}</span>
                        {mode === 'edit' ? (
                          <input
                            type="number"
                            min="0"
                            max="9"
                            step="1"
                            value={draftAiDetails.task1Criteria?.[c.k] ?? 0}
                            onChange={e => updateCriterion('task1Criteria', c.k, e.target.value)}
                            className="w-full text-center py-1 bg-slate-50 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-600 rounded text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
                          />
                        ) : (
                          <strong className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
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
                      className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-[#007A7A] focus:outline-none"
                    />
                  ) : (
                    <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line max-w-none">
                      {draftAiDetails.task1Criteria?.comment || 'Chưa có nhận xét chi tiết Task 1.'}
                    </p>
                  )}
                </div>
              )}

              {writingTaskScope !== 'task1' && (
                <div
                  data-surface-panel="true"
                  className="p-4 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-950/60 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5" /> Task 2 Criteria (Band {task2Band})
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Điểm chẵn 0–9</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { k: 'tr', label: 'TR' },
                      { k: 'cc', label: 'CC' },
                      { k: 'lr', label: 'LR' },
                      { k: 'gra', label: 'GRA' }
                    ].map(c => (
                      <div key={c.k} className="bg-white dark:bg-zinc-900 p-2 rounded-lg border border-slate-200 dark:border-zinc-700">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 block mb-1">{c.label}</span>
                        {mode === 'edit' ? (
                          <input
                            type="number"
                            min="0"
                            max="9"
                            step="1"
                            value={draftAiDetails.task2Criteria?.[c.k] ?? 0}
                            onChange={e => updateCriterion('task2Criteria', c.k, e.target.value)}
                            className="w-full text-center py-1 bg-slate-50 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-600 rounded text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
                          />
                        ) : (
                          <strong className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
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
                      className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-[#007A7A] focus:outline-none"
                    />
                  ) : (
                    <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line max-w-none">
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
                className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2"
              >
                <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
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
                    className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/40 rounded-lg text-xs text-slate-800 dark:text-zinc-100"
                  />
                ) : (draftAiDetails.strengths || []).length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-zinc-300">
                    {draftAiDetails.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 italic">Chưa có ghi chú điểm mạnh.</p>
                )}
              </div>

              <div
                data-surface-panel="true"
                className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 space-y-2"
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
                    className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/40 rounded-lg text-xs text-slate-800 dark:text-zinc-100"
                  />
                ) : (draftAiDetails.improvements || []).length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-zinc-300">
                    {draftAiDetails.improvements.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 italic">Chưa có ghi chú cần cải thiện.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SENTENCE-BY-SENTENCE TABLE */}
        {activeTab === 'sentences' && (
          <div className="space-y-3">
            {mode === 'preview' ? (
              sentenceList.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400 italic py-4 text-center">
                  Chưa có dòng phân tích câu nào. Chuyển sang chế độ <strong>Chỉnh sửa AI</strong> hoặc bấm <strong>AI Gợi Ý Chấm Điểm</strong>.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-700">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-b border-slate-200 dark:border-zinc-700">
                        <th className="py-2 px-2.5 font-extrabold w-10 text-center">#</th>
                        <th className="py-2 px-3 font-extrabold w-[31%]">Sentence</th>
                        <th className="py-2 px-3 font-extrabold w-[34%]">Grammatical or Vocabulary Error</th>
                        <th className="py-2 px-3 font-extrabold w-[31%]">Correction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {sentenceList.map((row, idx) => (
                        <tr key={idx} className="align-top hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                          <td className="py-2 px-2.5 text-center font-black tabular-nums text-slate-500 dark:text-zinc-400">
                            {row.sentenceNumber ?? idx + 1}
                          </td>
                          <td className="py-2 px-3 text-slate-800 dark:text-zinc-200 leading-relaxed">
                            <span className="inline-block text-[11px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200 mr-1.5">
                              {row.task || 'Essay'}
                            </span>
                            {renderWritingHighlightedTokens(row.sentence, 'error')}
                          </td>
                          <td className="py-2 px-3 text-slate-700 dark:text-zinc-300 leading-relaxed">
                            {renderWritingHighlightedTokens(row.errorDescription, 'default')}
                          </td>
                          <td className="py-2 px-3 text-emerald-800 dark:text-emerald-300 font-medium leading-relaxed">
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
                <p className="text-xs text-[#475569] dark:text-zinc-400 max-w-none">
                  Mẹo: Bọc từ sai hoặc từ sửa bằng <code>**từ**</code> để tô nổi trực quan, và mở đầu lỗi bằng <code>[GR]</code>, <code>[LR]</code> hoặc <code>[OK]</code>.
                </p>
                {sentenceList.map((row, idx) => (
                  <div
                    key={idx}
                    data-surface-panel="true"
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-950/60 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black px-2 py-0.5 rounded-md bg-slate-800 text-white tabular-nums">
                          #{row.sentenceNumber ?? idx + 1}
                        </span>
                        <select
                          value={row.task || 'Task 2'}
                          onChange={e => updateSentenceRow(idx, 'task', e.target.value)}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-800 dark:text-zinc-100"
                        >
                          <option value="Task 1">Task 1</option>
                          <option value="Task 2">Task 2</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSentenceRow(idx)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition"
                        title="Xóa dòng câu này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 mb-1">
                          Câu gốc (bọc **lỗi**)
                        </label>
                        <textarea
                          rows={3}
                          value={row.sentence || ''}
                          onChange={e => updateSentenceRow(idx, 'sentence', e.target.value)}
                          className="w-full p-2 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-800 dark:text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-rose-700 dark:text-rose-400 mb-1">
                          Lỗi [GR] / [LR]
                        </label>
                        <textarea
                          rows={3}
                          value={row.errorDescription || ''}
                          onChange={e => updateSentenceRow(idx, 'errorDescription', e.target.value)}
                          className="w-full p-2 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-800 dark:text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                          Câu sửa Band 8+ (bọc **sửa**)
                        </label>
                        <textarea
                          rows={3}
                          value={row.correction || ''}
                          onChange={e => updateSentenceRow(idx, 'correction', e.target.value)}
                          className="w-full p-2 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-800 dark:text-zinc-100"
                        />
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addSentenceRow}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 text-[#007A7A] dark:text-[#1EE1D6] border border-teal-200 dark:border-teal-500/40 flex items-center gap-1.5 transition"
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
              <div className="flex items-center justify-between gap-2">
                <h5 className="text-xs font-extrabold text-rose-800 dark:text-rose-300 uppercase">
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
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm nhóm [GR]
                  </button>
                )}
              </div>

              {grSummaryList.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Chưa có nhóm lỗi [GR] nào.</p>
              ) : mode === 'preview' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {grSummaryList.map((grp, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold text-rose-800 dark:text-rose-300">{grp.categoryVi}</span>
                        {Array.isArray(grp.sentenceNumbers) && grp.sentenceNumbers.length > 0 && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
                            Câu: {grp.sentenceNumbers.map(n => `#${n}`).join(', ')}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 dark:text-zinc-300 leading-relaxed max-w-none">{grp.explanationVi}</p>
                      {Array.isArray(grp.examples) && grp.examples.length > 0 && (
                        <ul className="space-y-0.5 pt-1 border-t border-rose-200/60 dark:border-rose-500/20 font-mono text-[11px] text-slate-700 dark:text-zinc-300">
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
                      className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/30 dark:bg-zinc-950/60 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={grp.categoryVi || ''}
                          onChange={e => updateListFieldItem('grErrorSummaryVi', idx, 'categoryVi', e.target.value)}
                          placeholder="Tên nhóm lỗi (VD: Thiếu mạo từ / Sai giới từ)"
                          className="flex-1 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-bold"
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
                          className="w-32 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeListFieldItem('grErrorSummaryVi', idx)}
                          className="p-1.5 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-500/15 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={grp.explanationVi || ''}
                        onChange={e => updateListFieldItem('grErrorSummaryVi', idx, 'explanationVi', e.target.value)}
                        placeholder="Giải thích quy tắc ngữ pháp bằng tiếng Việt..."
                        className="w-full p-2 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs"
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
                        className="w-full p-2 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Spelling & Quick Grammar Notes */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <h5 className="text-xs font-extrabold text-slate-800 dark:text-zinc-200 uppercase">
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
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm lỗi
                  </button>
                )}
              </div>

              {spellingList.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Chưa có ghi chú lỗi chính tả nào.</p>
              ) : mode === 'preview' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {spellingList.map((item, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-950/60 text-xs space-y-1"
                    >
                      <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
                        {item.type || 'Lỗi'}
                      </span>
                      <p className="text-slate-800 dark:text-zinc-100 max-w-none">
                        <span className="line-through text-rose-600 dark:text-rose-400 font-semibold">{item.wrong}</span>
                        {' → '}
                        <span className="text-emerald-700 dark:text-emerald-400 font-extrabold">{item.fixed}</span>
                      </p>
                      {item.note && <p className="text-xs text-[#475569] dark:text-zinc-400 max-w-none">{item.note}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {spellingList.map((item, idx) => (
                    <div
                      key={idx}
                      data-surface-panel="true"
                      className="p-3 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-950/60 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={item.type || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'type', e.target.value)}
                        placeholder="Loại lỗi"
                        className="sm:col-span-2 px-2 py-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={item.wrong || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'wrong', e.target.value)}
                        placeholder="Từ/cụm sai"
                        className="sm:col-span-3 px-2 py-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-rose-700 dark:text-rose-300"
                      />
                      <input
                        type="text"
                        value={item.fixed || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'fixed', e.target.value)}
                        placeholder="Sửa đúng"
                        className="sm:col-span-3 px-2 py-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 font-bold"
                      />
                      <input
                        type="text"
                        value={item.note || ''}
                        onChange={e => updateListFieldItem('spellingGrammarNotes', idx, 'note', e.target.value)}
                        placeholder="Giải thích ngắn"
                        className="sm:col-span-3 px-2 py-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeListFieldItem('spellingGrammarNotes', idx)}
                        className="sm:col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg justify-self-end"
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
                <label className="block text-xs font-extrabold text-blue-800 dark:text-blue-300 uppercase">
                  Bài Sửa Nâng Cấp Task 1 (Band 8.5+)
                </label>
                {mode === 'edit' ? (
                  <textarea
                    rows={5}
                    value={draftAiDetails.revisedTask1 || ''}
                    onChange={e => setDraftAiDetails(prev => ({ ...prev, revisedTask1: e.target.value }))}
                    placeholder="Nhập hoặc chỉnh sửa bài sửa Task 1..."
                    className="w-full p-3 bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded-xl text-xs leading-relaxed"
                  />
                ) : (
                  <div
                    data-surface-panel="true"
                    className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-950/15 text-xs text-slate-800 dark:text-zinc-200 whitespace-pre-line leading-relaxed"
                  >
                    {draftAiDetails.revisedTask1 || 'Chưa có bài sửa nâng cấp Task 1.'}
                  </div>
                )}
              </div>
            )}

            {writingTaskScope !== 'task1' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-indigo-800 dark:text-indigo-300 uppercase">
                  Bài Sửa Nâng Cấp Task 2 (Band 8.5+)
                </label>
                {mode === 'edit' ? (
                  <textarea
                    rows={6}
                    value={draftAiDetails.revisedTask2 || ''}
                    onChange={e => setDraftAiDetails(prev => ({ ...prev, revisedTask2: e.target.value }))}
                    placeholder="Nhập hoặc chỉnh sửa bài sửa Task 2..."
                    className="w-full p-3 bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded-xl text-xs leading-relaxed"
                  />
                ) : (
                  <div
                    data-surface-panel="true"
                    className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/30 dark:bg-indigo-950/15 text-xs text-slate-800 dark:text-zinc-200 whitespace-pre-line leading-relaxed"
                  >
                    {draftAiDetails.revisedTask2 || 'Chưa có bài sửa nâng cấp Task 2.'}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-slate-800 dark:text-zinc-200 uppercase">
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
                  className="w-full p-2.5 bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded-xl text-xs"
                />
              ) : revBullets.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-zinc-300">
                  {revBullets.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              ) : (
                <p className="text-xs text-slate-500 italic">Chưa có ghi chú điểm nâng cấp.</p>
              )}
            </div>

            {/* Summary counts of Logic & Vocab upgrades */}
            {(logicList.length > 0 || vocabList.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-zinc-800">
                {logicList.length > 0 && (
                  <div data-surface-panel="true" className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15 space-y-1.5 text-xs">
                    <span className="font-extrabold text-amber-800 dark:text-amber-300 block">
                      Lỗi Tư Duy Đề &amp; Lập Luận ({logicList.length})
                    </span>
                    {logicList.map((c, i) => (
                      <div key={i} className="pb-1.5 border-b last:border-b-0 border-amber-200/60 dark:border-amber-500/20">
                        <p className="font-semibold text-slate-800 dark:text-zinc-100 max-w-none">{c.issue}</p>
                        {c.suggestion && <p className="text-emerald-700 dark:text-emerald-300 max-w-none">→ {c.suggestion}</p>}
                      </div>
                    ))}
                  </div>
                )}
                {vocabList.length > 0 && (
                  <div data-surface-panel="true" className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-1.5 text-xs">
                    <span className="font-extrabold text-emerald-800 dark:text-emerald-300 block">
                      Nâng Cấp Từ Vựng &amp; Collocation ({vocabList.length})
                    </span>
                    {vocabList.slice(0, 8).map((v, i) => (
                      <div key={i} className="pb-1 border-b last:border-b-0 border-emerald-200/60 dark:border-emerald-500/20">
                        <span className="line-through text-slate-500">{v.basic}</span> →{' '}
                        <strong className="text-emerald-700 dark:text-emerald-300">{v.upgraded}</strong>
                        {v.collocation ? <span className="text-[#007A7A] dark:text-[#1EE1D6]"> ({v.collocation})</span> : null}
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
