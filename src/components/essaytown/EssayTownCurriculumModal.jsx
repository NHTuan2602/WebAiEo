import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle
} from 'lucide-react';
import { ESSAY_TOWN_REGIONS_META } from '../../constants/essayTownData';

/**
 * Staff-only live Essay & Sentence Curriculum Manager + Grader Tester.
 * Zero em-dash policy.
 */
export default function EssayTownCurriculumModal({
  busy = false,
  chains = [],
  customChainIds = [],
  graderMode = 'deterministic',
  onBulkImportChain = null,
  onResetChain = null,
  onSaveChain = null,
  onTestGrade = null
}) {
  const [subTab, setSubTab] = useState('manage'); // 'manage' | 'tester'
  const [selectedChainId, setSelectedChainId] = useState(chains[0]?.id || 'tomato_education');
  const [draftSentences, setDraftSentences] = useState([]);
  const [bulkLines, setBulkLines] = useState('');
  const [dirty, setDirty] = useState(false);

  // Grader tester state
  const [testSentenceId, setTestSentenceId] = useState('');
  const [testVi, setTestVi] = useState('');
  const [testModelEn, setTestModelEn] = useState('');
  const [testUserText, setTestUserText] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  const activeChain = chains.find(c => c.id === selectedChainId) || chains[0] || null;
  const isCustom = activeChain ? customChainIds.includes(activeChain.id) : false;

  useEffect(() => {
    if (!activeChain) return;
    setDraftSentences((activeChain.sentences || []).map(s => ({
      ...s,
      keywordsText: Array.isArray(s.keywords) ? s.keywords.join(', ') : ''
    })));
    setDirty(false);
    const firstS = activeChain.sentences?.[0];
    if (firstS) {
      setTestSentenceId(firstS.id);
      setTestVi(firstS.vi || '');
      setTestModelEn(firstS.modelEn || '');
    } else {
      setTestSentenceId('');
      setTestVi('');
      setTestModelEn('');
    }
    setTestResult(null);
  }, [activeChain]);

  const handleFieldChange = (idx, field, val) => {
    setDirty(true);
    setDraftSentences(prev => prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s)));
  };

  const handleMove = (idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= draftSentences.length) return;
    setDirty(true);
    setDraftSentences(prev => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleAddBlank = () => {
    if (draftSentences.length >= 24 || !activeChain) return;
    const seq = draftSentences.length + 1;
    setDirty(true);
    setDraftSentences(prev => [
      ...prev,
      {
        id: `${activeChain.id.slice(0, 3)}_c${seq}_${Date.now().toString(36).slice(-4)}`,
        order: seq,
        section: `Câu ${seq}`,
        vi: '',
        modelEn: '',
        vocabHint: '',
        frameHint: '',
        keywordsText: ''
      }
    ]);
  };

  const handleSave = async () => {
    if (!activeChain || busy) return;
    const payload = draftSentences.map(s => ({
      id: s.id,
      section: s.section,
      vi: s.vi,
      modelEn: s.modelEn,
      vocabHint: s.vocabHint,
      frameHint: s.frameHint,
      buildingZone: s.buildingZone,
      actionLabel: s.actionLabel,
      productReward: s.productReward,
      keywords: String(s.keywordsText || '')
        .split(',')
        .map(k => k.trim().toLowerCase())
        .filter(Boolean)
    }));
    const ok = await onSaveChain?.(activeChain.id, payload);
    if (ok) setDirty(false);
  };

  const handleBulk = async (mode) => {
    if (!activeChain || !bulkLines.trim() || busy) return;
    const ok = await onBulkImportChain?.(activeChain.id, bulkLines, mode);
    if (ok) setBulkLines('');
  };

  const handleRunTest = async (e) => {
    e.preventDefault();
    if (!onTestGrade || testing) return;
    setTesting(true);
    try {
      const res = await onTestGrade({
        sentenceId: testSentenceId || undefined,
        vi: testVi,
        modelEn: testModelEn,
        userText: testUserText
      });
      if (res) setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs text-[#4e342e] dark:text-[#FAFAFA]" data-testid="curriculum-modal-body">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#4e342e]/20 dark:border-[#27272A]">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('manage')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-extrabold border-2 transition-colors ${
              subTab === 'manage'
                ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                : 'bg-white dark:bg-[#18181B] border-[#4e342e]/25 text-[#6d4c41] dark:text-[#A1A1AA]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Quản lý Bộ Đề (7 Vùng)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tester')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-extrabold border-2 transition-colors ${
              subTab === 'tester'
                ? 'bg-[#bbf7d0] border-[#166534] text-[#14532d]'
                : 'bg-white dark:bg-[#18181B] border-[#4e342e]/25 text-[#6d4c41] dark:text-[#A1A1AA]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Cơ chế chấm &amp; Test chấm thử</span>
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef3d6] dark:bg-[#18181B] border border-[#4e342e]/30 font-bold text-[#4e342e] dark:text-[#fde68a]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#15803d]" />
          <span>{graderMode === 'gemini_ai' ? 'Đang bật: Gemini AI + Bộ lọc ngữ pháp' : 'Đang bật: Chấm quy tắc (Từ khóa + Chính tả)'}</span>
        </span>
      </div>

      {/* Region Pills */}
      <div className="flex flex-wrap gap-1.5">
        {chains.map(ch => {
          const meta = ESSAY_TOWN_REGIONS_META[ch.id];
          const active = ch.id === activeChain?.id;
          const modified = customChainIds.includes(ch.id);
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => setSelectedChainId(ch.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-extrabold border-2 transition-colors ${
                active
                  ? 'bg-[#0369A1] border-[#075985] text-white'
                  : 'bg-white dark:bg-[#18181B] border-[#4e342e]/25 text-[#4e342e] dark:text-[#FAFAFA]'
              }`}
            >
              <span>{meta?.shortLabel || ch.shortTitle}</span>
              <span className="opacity-80">({(ch.sentences || []).length})</span>
              {modified && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${active ? 'bg-[#fde047] text-[#4e342e]' : 'bg-amber-100 text-amber-800'}`}>
                  Đã sửa
                </span>
              )}
            </button>
          );
        })}
      </div>

      {subTab === 'manage' ? (
        <div className="space-y-3">
          {/* Bulk Import Panel */}
          <div className="rounded-xl bg-[#fef3d6] dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-extrabold text-[#4e342e] dark:text-[#FAFAFA] flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-[#0369A1]" />
                <span>Nhập nhanh hàng loạt (mỗi dòng: Câu Tiếng Việt | Câu Tiếng Anh mẫu | Gợi ý từ vựng)</span>
              </p>
              <span className="text-[11px] opacity-75">Tối đa 24 câu/vùng · Tự động tách từ khóa</span>
            </div>
            <textarea
              rows={3}
              data-testid="curriculum-bulk-input"
              value={bulkLines}
              onChange={e => setBulkLines(e.target.value)}
              placeholder="Ví dụ: Chính phủ nên đầu tư vào giao thông công cộng. | Governments should invest in public transport. | invest in, public transport"
              className="w-full rounded-lg border-2 border-[#4e342e]/25 px-2.5 py-2 text-xs bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !bulkLines.trim()}
                data-testid="curriculum-bulk-append-btn"
                onClick={() => handleBulk('append')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-45 text-white font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm vào cuối vùng này</span>
              </button>
              <button
                type="button"
                disabled={busy || !bulkLines.trim()}
                onClick={() => handleBulk('replace')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#b45309] disabled:opacity-45 text-white font-bold"
              >
                <span>Thay toàn bộ câu vùng này</span>
              </button>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || draftSentences.length >= 24}
                onClick={handleAddBlank}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#bbf7d0] hover:bg-[#86efac] border-2 border-[#4e342e] text-[#14532d] font-extrabold disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm 1 câu mới</span>
              </button>
              {isCustom && (
                <button
                  type="button"
                  disabled={busy}
                  data-testid="curriculum-reset-btn"
                  onClick={() => onResetChain?.(activeChain.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#fef3d6] border-2 border-[#4e342e]/35 text-[#6d4c41] font-bold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục đề gốc</span>
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={busy || draftSentences.length === 0}
              data-testid="curriculum-save-btn"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#fde047] hover:bg-[#facc15] disabled:opacity-45 border-2 border-[#4e342e] text-[#4e342e] font-extrabold shadow-[0_2px_0_#4e342e]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{dirty ? 'Lưu bộ đề *' : 'Lưu bộ đề'}</span>
            </button>
          </div>

          {/* Inline Sentence Editor Cards */}
          <div className="space-y-2.5 max-h-[44vh] overflow-y-auto pr-1">
            {draftSentences.map((s, idx) => (
              <div key={s.id || idx} className="rounded-xl bg-white dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#fef3d6] border border-[#4e342e]/30 font-extrabold">
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={s.section || ''}
                      onChange={e => handleFieldChange(idx, 'section', e.target.value)}
                      placeholder="Phần (vd: Mở bài)"
                      className="px-2 py-1 rounded border border-[#4e342e]/25 text-xs bg-[#fffdf7] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] w-36"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" disabled={idx === 0} onClick={() => handleMove(idx, -1)} className="p-1 rounded bg-[#fef3d6] border border-[#4e342e]/30 disabled:opacity-35" title="Lên">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" disabled={idx === draftSentences.length - 1} onClick={() => handleMove(idx, 1)} className="p-1 rounded bg-[#fef3d6] border border-[#4e342e]/30 disabled:opacity-35" title="Xuống">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={draftSentences.length <= 1}
                      onClick={() => {
                        setDirty(true);
                        setDraftSentences(prev => prev.filter((_, i) => i !== idx));
                      }}
                      className="p-1 rounded bg-rose-100 text-rose-700 border border-rose-300 disabled:opacity-35"
                      title="Xóa câu"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={s.vi || ''}
                  onChange={e => handleFieldChange(idx, 'vi', e.target.value)}
                  placeholder="Câu tiếng Việt nguồn..."
                  className="w-full rounded-lg border border-[#4e342e]/25 px-2.5 py-1.5 text-xs bg-[#fffdf7] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
                />
                <textarea
                  rows={2}
                  value={s.modelEn || ''}
                  onChange={e => handleFieldChange(idx, 'modelEn', e.target.value)}
                  placeholder="Câu tiếng Anh mẫu chuẩn Band 8-9..."
                  className="w-full rounded-lg border border-[#4e342e]/25 px-2.5 py-1.5 text-xs font-medium bg-[#f0f9ff] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={s.vocabHint || ''}
                    onChange={e => handleFieldChange(idx, 'vocabHint', e.target.value)}
                    placeholder="Gợi ý từ vựng (15 Xu)..."
                    className="rounded-lg border border-[#4e342e]/25 px-2.5 py-1 text-xs bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
                  />
                  <input
                    type="text"
                    value={s.keywordsText || ''}
                    onChange={e => handleFieldChange(idx, 'keywordsText', e.target.value)}
                    placeholder="Từ khóa chấm điểm (cách dấu phẩy)..."
                    className="rounded-lg border border-[#4e342e]/25 px-2.5 py-1 text-xs bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Anti-exploit & grading rules explainer */}
          <div className="rounded-xl bg-[#fef3d6] dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] p-3 space-y-1.5">
            <p className="font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
              Quy tắc chấm &amp; chống gian lận hiện hành:
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px] leading-relaxed text-[#6d4c41] dark:text-[#A1A1AA]">
              <li><strong>0 Xu:</strong> Bỏ trống, có dấu tiếng Việt, dưới 4 từ, gõ bừa hoặc lạc đề hoàn toàn.</li>
              <li><strong>1-5 Xu:</strong> Có ý chính nhưng sai chính tả, ngữ pháp hoặc hòa hợp chủ vị.</li>
              <li><strong>6-8 Xu:</strong> Đúng nghĩa, ngữ pháp ổn; đạt 8-10 Xu giúp giảm thời gian cây chín (-30s / -45s).</li>
              <li><strong>9-10 Xu:</strong> Chuẩn xác, mạch lạc, dùng từ học thuật Band 8.0-9.0.</li>
              <li><strong>Chống farm đáp án lặp lại:</strong> Chặn nộp lại y hệt bản cũ (<code>DUPLICATE_ANSWER</code>), khóa câu đã đạt 10/10 (<code>ALREADY_MASTERED</code>), và tăng tốc chỉ kích hoạt khi đạt mốc điểm mới &ge; 8/10.</li>
            </ul>
          </div>

          <form onSubmit={handleRunTest} className="rounded-xl bg-white dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="font-bold">Chọn câu có sẵn trong vùng</label>
                <select
                  value={testSentenceId}
                  onChange={e => {
                    const sid = e.target.value;
                    setTestSentenceId(sid);
                    const found = (activeChain?.sentences || []).find(x => x.id === sid);
                    if (found) {
                      setTestVi(found.vi || '');
                      setTestModelEn(found.modelEn || '');
                    }
                    setTestResult(null);
                  }}
                  className="w-full rounded-lg border border-[#4e342e]/25 px-2.5 py-1.5 bg-[#fffdf7] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
                >
                  <option value="">-- Tự nhập câu bên dưới --</option>
                  {(activeChain?.sentences || []).map(s => (
                    <option key={s.id} value={s.id}>
                      #{s.order}: {String(s.vi || '').slice(0, 56)}...
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-[11px] flex items-end text-[#6d4c41] dark:text-[#A1A1AA]">
                Test chấm thử KHÔNG cộng/trừ Xu hay làm thay đổi hồ sơ người chơi.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <textarea
                rows={2}
                value={testVi}
                onChange={e => { setTestVi(e.target.value); setTestSentenceId(''); }}
                placeholder="Câu tiếng Việt nguồn..."
                className="w-full rounded-lg border border-[#4e342e]/25 px-2.5 py-1.5 bg-[#fffdf7] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
              />
              <textarea
                rows={2}
                value={testModelEn}
                onChange={e => { setTestModelEn(e.target.value); setTestSentenceId(''); }}
                placeholder="Câu tiếng Anh mẫu (Band 8-9)..."
                className="w-full rounded-lg border border-[#4e342e]/25 px-2.5 py-1.5 bg-[#f0f9ff] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>

            <textarea
              rows={2}
              data-testid="curriculum-test-input"
              value={testUserText}
              onChange={e => setTestUserText(e.target.value)}
              placeholder="Nhập câu học sinh viết để kiểm tra hệ thống chấm điểm..."
              className="w-full rounded-lg border-2 border-[#0369A1]/40 px-2.5 py-2 bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]"
            />

            <button
              type="submit"
              disabled={testing || !testUserText.trim()}
              data-testid="curriculum-test-grade-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white font-extrabold"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
              <span>{testing ? 'Đang chấm thử...' : 'Chấm thử ngay'}</span>
            </button>
          </form>

          {testResult?.grade && (
            <div
              data-testid="curriculum-test-result"
              className={`rounded-xl border-2 p-3 space-y-1.5 ${
                testResult.grade.passed
                  ? 'bg-[#dcfce7] border-[#166534] text-[#14532d]'
                  : 'bg-[#fee2e2] border-[#b91c1c] text-[#7f1d1d]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold inline-flex items-center gap-1.5">
                  {testResult.grade.passed ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  Điểm: {testResult.grade.score}/10 Xu ({testResult.grade.level})
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/85 border border-current text-[10px] font-extrabold">
                  Nguồn: {testResult.grade.gradedBy === 'ai' ? 'Gemini AI' : 'Quy tắc'}
                  {testResult.grade.cached ? ' · Cache' : ''}
                </span>
              </div>
              {(testResult.grade.errors || []).length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                  {testResult.grade.errors.map((err, i) => <li key={i}>{err}</li>)}
                </ul>
              )}
              {testResult.grade.suggestionVi && <p className="text-[11px] font-semibold">{testResult.grade.suggestionVi}</p>}
              {testResult.deterministic && testResult.grade.gradedBy === 'ai' && (
                <p className="text-[10px] opacity-80 pt-1 border-t border-current/20">
                  Điểm quy tắc tham khảo: {testResult.deterministic.score}/10 ({testResult.deterministic.level})
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
