import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpToLine,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  FileText,
  Filter,
  Folder,
  Loader2,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  extractSpeakingPdfRichLines,
  mapParsedGroupsToExistingFolders,
  mergeAutoSplitIntoPartGroups,
  parseSpeakingAutoSplit,
  splitSpeakingWithAi
} from '../../utils/speakingAutoSplit';

export default function SpeakingAutoSplitModal({
  aiApiKey = '',
  aiConfigured = false,
  isOpen = false,
  initialPartKey = 'part1',
  initialGroupId = '',
  zoneData = {},
  onClose,
  onCommitPartGroups,
  showToast
}) {
  const [targetPartKey, setTargetPartKey] = useState(initialPartKey || 'part1');
  // 'ai' = AI Chia Chuẩn (default, uses server OpenRouter/Gemini key) | 'fast' = Tách nhanh không cần AI
  const [splitEngine, setSplitEngine] = useState('ai');
  const [aiProgress, setAiProgress] = useState({ current: 0, total: 0, label: '' });
  // '__auto_existing__' = map every topic into existing folders of the Part (exact old folder names!)
  // '__pdf_groups__' = keep PDF's own group headers (PERSON, PLACE...)
  // or a specific existing group.id = push all selected topics into that one folder
  const [targetGroupMode, setTargetGroupMode] = useState(initialGroupId || '__auto_existing__');
  const [mergeDuplicateFolders, setMergeDuplicateFolders] = useState(true);
  const [rawInputText, setRawInputText] = useState('');
  const [sourceFileName, setSourceFileName] = useState('');
  const [parsingPdf, setParsingPdf] = useState(false);
  const [saving, setSaving] = useState(false);

  // Raw parsed structure from PDF/text (kept so switching Part or mapping mode re-maps instantly without re-uploading!)
  const [rawParsedGroups, setRawParsedGroups] = useState([]);
  // Displayed/editable structure: [{ id, name, targetExistingGroupId?, topics: [{ id, name, questions }] }]
  const [parsedGroups, setParsedGroups] = useState([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState({});
  const [expandedTopicIds, setExpandedTopicIds] = useState({});
  const [filterQuery, setFilterQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTargetPartKey(initialPartKey || 'part1');
    setSplitEngine('ai');
    setAiProgress({ current: 0, total: 0, label: '' });
    setTargetGroupMode(initialGroupId || '__auto_existing__');
    setMergeDuplicateFolders(true);
    setRawInputText('');
    setSourceFileName('');
    setRawParsedGroups([]);
    setParsedGroups([]);
    setSelectedTopicIds({});
    setExpandedTopicIds({});
    setFilterQuery('');
  }, [isOpen, initialPartKey, initialGroupId]);

  const targetPartNumber = targetPartKey === 'part1' ? 1 : targetPartKey === 'part2' ? 2 : 3;
  const existingPartGroups = Array.isArray(zoneData?.[targetPartKey]) ? zoneData[targetPartKey] : [];

  const buildDisplayedGroups = (rawGroups, mode, partGroups) => {
    if (!Array.isArray(rawGroups) || rawGroups.length === 0) return [];
    if (mode === '__auto_existing__' && partGroups.length > 0) {
      return mapParsedGroupsToExistingFolders(rawGroups, partGroups);
    }
    return rawGroups.map(g => ({
      ...g,
      targetExistingGroupId: '',
      topics: (g.topics || []).map(t => ({ ...t }))
    }));
  };

  const applyParsedResult = (result, label = '') => {
    const groups = Array.isArray(result?.groups) ? result.groups : [];
    setRawParsedGroups(groups);
    const displayed = buildDisplayedGroups(groups, targetGroupMode, existingPartGroups);
    setParsedGroups(displayed);
    const nextSel = {};
    displayed.forEach(g => {
      (g.topics || []).forEach(t => {
        nextSel[t.id] = true;
      });
    });
    setSelectedTopicIds(nextSel);
    setExpandedTopicIds({});
    setFilterQuery('');
    if (groups.length === 0) {
      showToast?.('Không nhận diện được Topic / câu hỏi hợp lệ. Hãy kiểm tra lại nội dung hoặc chọn đúng Part.', 'error');
    } else {
      showToast?.(
        `Đã tách tự động ${displayed.length} thư mục · ${result.totalTopics} topic · ${result.totalQuestions} câu hỏi${label ? ` từ ${label}` : ''}!`,
        'success'
      );
    }
  };

  // Re-map already-parsed topics cleanly whenever teacher switches Part or switches between Auto-Existing vs PDF-Groups
  const handleChangeTargetPart = (nextPartKey) => {
    setTargetPartKey(nextPartKey);
    const nextMode = '__auto_existing__';
    setTargetGroupMode(nextMode);
    if (rawParsedGroups.length > 0) {
      const nextExisting = Array.isArray(zoneData?.[nextPartKey]) ? zoneData[nextPartKey] : [];
      setParsedGroups(buildDisplayedGroups(rawParsedGroups, nextMode, nextExisting));
    }
  };

  const handleChangeTargetGroupMode = (nextMode) => {
    setTargetGroupMode(nextMode);
    if (rawParsedGroups.length > 0 && (nextMode === '__auto_existing__' || nextMode === '__pdf_groups__')) {
      setParsedGroups(buildDisplayedGroups(rawParsedGroups, nextMode, existingPartGroups));
    }
  };

  const handleUploadPdf = async (file) => {
    if (!file) return;
    if (!file.name?.toLowerCase().endsWith('.pdf')) {
      showToast?.('Vui lòng chọn file định dạng .PDF.', 'error');
      return;
    }
    setParsingPdf(true);
    setAiProgress({ current: 0, total: 0, label: 'Đang đọc văn bản từ file PDF...' });
    try {
      const { lines, numPages } = await extractSpeakingPdfRichLines(file);
      let result;
      if (splitEngine === 'ai') {
        if (!aiApiKey?.trim() && !aiConfigured) {
          showToast?.('Chưa cấu hình API Key AI trên máy chủ — tự chuyển sang chế độ Tách nhanh.', 'info');
          result = parseSpeakingAutoSplit({
            richLines: lines,
            partNumber: targetPartNumber,
            defaultGroupName:
              existingPartGroups.find(g => g.id === targetGroupMode)?.name || `Nhóm 1: Part ${targetPartNumber}`
          });
        } else {
          result = await splitSpeakingWithAi({
            richLines: lines,
            partNumber: targetPartNumber,
            existingGroups: existingPartGroups,
            apiKey: aiApiKey,
            onProgress: prog => setAiProgress(prog)
          });
        }
      } else {
        result = parseSpeakingAutoSplit({
          richLines: lines,
          partNumber: targetPartNumber,
          defaultGroupName:
            existingPartGroups.find(g => g.id === targetGroupMode)?.name || `Nhóm 1: Part ${targetPartNumber}`
        });
      }
      setSourceFileName(`${file.name} (${numPages} trang)`);
      applyParsedResult(result, `${file.name} (${numPages} trang)`);
    } catch (err) {
      showToast?.(err?.message || 'Lỗi khi đọc & chia đề từ file PDF.', 'error');
    } finally {
      setParsingPdf(false);
      setAiProgress({ current: 0, total: 0, label: '' });
    }
  };

  const handleParsePastedText = async () => {
    if (!rawInputText.trim()) return;
    setParsingPdf(true);
    setAiProgress({ current: 0, total: 0, label: 'Đang phân tích văn bản...' });
    try {
      let result;
      if (splitEngine === 'ai') {
        if (!aiApiKey?.trim() && !aiConfigured) {
          showToast?.('Chưa cấu hình API Key AI trên máy chủ — tự chuyển sang chế độ Tách nhanh.', 'info');
          result = parseSpeakingAutoSplit({
            rawText: rawInputText,
            partNumber: targetPartNumber,
            defaultGroupName:
              existingPartGroups.find(g => g.id === targetGroupMode)?.name || `Nhóm 1: Part ${targetPartNumber}`
          });
        } else {
          result = await splitSpeakingWithAi({
            rawText: rawInputText,
            partNumber: targetPartNumber,
            existingGroups: existingPartGroups,
            apiKey: aiApiKey,
            onProgress: prog => setAiProgress(prog)
          });
        }
      } else {
        result = parseSpeakingAutoSplit({
          rawText: rawInputText,
          partNumber: targetPartNumber,
          defaultGroupName:
            existingPartGroups.find(g => g.id === targetGroupMode)?.name || `Nhóm 1: Part ${targetPartNumber}`
        });
      }
      setSourceFileName('Văn bản đã dán');
      applyParsedResult(result, 'văn bản đã dán');
    } catch (err) {
      showToast?.(err?.message || 'Lỗi khi AI phân tích văn bản.', 'error');
    } finally {
      setParsingPdf(false);
      setAiProgress({ current: 0, total: 0, label: '' });
    }
  };

  const normalizedFilter = filterQuery.trim().toLowerCase();

  const filteredViewGroups = useMemo(() => {
    if (!normalizedFilter) return parsedGroups;
    return parsedGroups
      .map(g => {
        const groupMatches = String(g.name || '').toLowerCase().includes(normalizedFilter);
        const matchingTopics = groupMatches
          ? g.topics
          : (g.topics || []).filter(
              t =>
                String(t.name || '').toLowerCase().includes(normalizedFilter) ||
                (t.questions || []).some(q => String(q.prompt || '').toLowerCase().includes(normalizedFilter))
            );
        return { ...g, topics: matchingTopics };
      })
      .filter(g => g.topics.length > 0);
  }, [parsedGroups, normalizedFilter]);

  const stats = useMemo(() => {
    let totalTopics = 0;
    let selectedTopics = 0;
    let selectedQuestions = 0;
    parsedGroups.forEach(g => {
      (g.topics || []).forEach(t => {
        totalTopics += 1;
        if (selectedTopicIds[t.id]) {
          selectedTopics += 1;
          selectedQuestions += (t.questions || []).length;
        }
      });
    });
    return { totalTopics, selectedTopics, selectedQuestions };
  }, [parsedGroups, selectedTopicIds]);

  const setAllSelection = (checked, onlyFiltered = false) => {
    if (!onlyFiltered) {
      const next = {};
      parsedGroups.forEach(g => {
        (g.topics || []).forEach(t => {
          next[t.id] = checked;
        });
      });
      setSelectedTopicIds(next);
      return;
    }
    setSelectedTopicIds(prev => {
      const next = { ...prev };
      filteredViewGroups.forEach(g => {
        (g.topics || []).forEach(t => {
          next[t.id] = checked;
        });
      });
      return next;
    });
  };

  const toggleGroupSelection = (group, checked) => {
    setSelectedTopicIds(prev => {
      const next = { ...prev };
      (group.topics || []).forEach(t => {
        next[t.id] = checked;
      });
      return next;
    });
  };

  const handleRenameGroup = (groupId, nextName) => {
    setParsedGroups(prev => prev.map(g => (g.id === groupId ? { ...g, name: nextName } : g)));
  };

  const handleMoveTopicToExistingFolder = (fromGroupId, topicId, destExistingGroupId) => {
    if (!destExistingGroupId) return;
    const destExisting = existingPartGroups.find(eg => eg.id === destExistingGroupId);
    if (!destExisting) return;
    setParsedGroups(prev => {
      let movedTopic = null;
      const stripped = prev
        .map(g => {
          if (g.id !== fromGroupId) return g;
          const found = (g.topics || []).find(t => t.id === topicId);
          if (found) movedTopic = { ...found, targetExistingGroupId: destExisting.id };
          return { ...g, topics: (g.topics || []).filter(t => t.id !== topicId) };
        })
        .filter(g => g.topics.length > 0);
      if (!movedTopic) return prev;
      const existingBucketIdx = stripped.findIndex(g => g.targetExistingGroupId === destExisting.id);
      if (existingBucketIdx >= 0) {
        return stripped.map((g, idx) =>
          idx === existingBucketIdx ? { ...g, topics: [...g.topics, movedTopic] } : g
        );
      }
      return [
        ...stripped,
        {
          id: `mapped_${destExisting.id}`,
          targetExistingGroupId: destExisting.id,
          name: destExisting.name,
          topics: [movedTopic]
        }
      ];
    });
  };

  const handleRenameTopic = (groupId, topicId, nextName) => {
    setParsedGroups(prev =>
      prev.map(g =>
        g.id === groupId
          ? { ...g, topics: g.topics.map(t => (t.id === topicId ? { ...t, name: nextName } : t)) }
          : g
      )
    );
  };

  const handleMergeTopicUp = (groupId, topicId) => {
    setParsedGroups(prev =>
      prev.map(g => {
        if (g.id !== groupId) return g;
        const idx = g.topics.findIndex(t => t.id === topicId);
        if (idx <= 0) return g;
        const upper = g.topics[idx - 1];
        const curr = g.topics[idx];
        const mergedUpper = {
          ...upper,
          questions: [...(upper.questions || []), ...(curr.questions || [])]
        };
        const nextTopics = [...g.topics.slice(0, idx - 1), mergedUpper, ...g.topics.slice(idx + 1)];
        return { ...g, topics: nextTopics };
      })
    );
  };

  const handleDeleteQuestion = (groupId, topicId, qId) => {
    setParsedGroups(prev =>
      prev
        .map(g =>
          g.id === groupId
            ? {
                ...g,
                topics: g.topics
                  .map(t =>
                    t.id === topicId
                      ? { ...t, questions: (t.questions || []).filter(q => q.id !== qId) }
                      : t
                  )
                  .filter(t => t.questions.length > 0)
              }
            : g
        )
        .filter(g => g.topics.length > 0)
    );
  };

  const handlePushSelected = async () => {
    const selectedPayload = parsedGroups
      .map(g => ({
        ...g,
        topics: (g.topics || []).filter(t => Boolean(selectedTopicIds[t.id]) && (t.questions || []).length > 0)
      }))
      .filter(g => g.topics.length > 0);

    if (selectedPayload.length === 0) {
      showToast?.('Hãy chọn ít nhất 1 Topic trước khi đẩy câu hỏi lên.', 'error');
      return;
    }

    setSaving(true);
    try {
      const explicitSingleGroupId =
        targetGroupMode !== '__auto_existing__' && targetGroupMode !== '__pdf_groups__'
          ? targetGroupMode
          : '';
      const merged = mergeAutoSplitIntoPartGroups(existingPartGroups, selectedPayload, {
        targetGroupId: explicitSingleGroupId,
        mergeDuplicateFolders,
        partKey: targetPartKey
      });
      const summaryMsg = `Đã đẩy ${merged.addedTopicsCount} topic mới${
        merged.mergedTopicsCount > 0 ? ` · gộp ${merged.mergedTopicsCount} topic trùng` : ''
      } (${merged.addedQuestionsCount} câu hỏi) vào Speaking Part ${targetPartNumber}!`;

      await onCommitPartGroups?.(targetPartKey, merged.nextGroups, summaryMsg, merged.firstTouchedGroupId);
      onClose?.();
    } catch (err) {
      showToast?.(err?.message || 'Có lỗi khi lưu câu hỏi lên máy chủ.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={() => !saving && !parsingPdf && onClose?.()}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-500/15 text-[#0369A1] dark:text-[#38BDF8] border border-sky-500/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                Tự Động Chia Đề · Lọc Topic &amp; Đẩy Câu Hỏi Speaking
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate">
                Tải file PDF (hỗ trợ 50+ trang) hoặc dán văn bản → Tự tách Nhóm &amp; Topic → Lọc chọn rồi đẩy lên Part {targetPartNumber}.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving || parsingPdf}
            onClick={() => onClose?.()}
            className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A]"
            aria-label="Đóng hộp thoại chia đề Speaking"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Target Part + Target Group Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                Part đích
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'part1', label: 'Part 1' },
                  { id: 'part2', label: 'Part 2' },
                  { id: 'part3', label: 'Part 3' }
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleChangeTargetPart(p.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold border transition-colors ${
                      targetPartKey === p.id
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                Nơi đẩy Topic lên
              </label>
              <select
                value={targetGroupMode}
                onChange={e => handleChangeTargetGroupMode(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
              >
                <option value="__auto_existing__">
                  Tự phân loại vào {existingPartGroups.length} thư mục cũ (Giữ nguyên tên folder cũ)
                </option>
                <option value="__pdf_groups__">Giữ tên nhóm theo file PDF (PERSON, PLACE...)</option>
                {existingPartGroups.map(g => (
                  <option key={g.id} value={g.id}>
                    Đẩy tất cả vào: {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-[#D4D4D8] cursor-pointer py-1.5">
                <input
                  type="checkbox"
                  checked={mergeDuplicateFolders}
                  onChange={e => setMergeDuplicateFolders(e.target.checked)}
                  className="rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1]"
                />
                <span>Tự gộp Topic trùng tên &amp; bỏ câu trùng</span>
              </label>
            </div>
          </div>

          {/* Engine Mode Switcher: AI Chia Chuẩn (Default) vs Tách nhanh không cần AI */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
            <span className="text-xs font-semibold text-[#334155] dark:text-[#D4D4D8]">
              Chế độ chia đề:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={parsingPdf}
                onClick={() => setSplitEngine('ai')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                  splitEngine === 'ai'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Chia Chuẩn (Khuyên dùng)
              </button>
              <button
                type="button"
                disabled={parsingPdf}
                onClick={() => setSplitEngine('fast')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  splitEngine === 'fast'
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
              >
                Tách nhanh không cần AI
              </button>
            </div>
          </div>

          {/* Live AI Chunk Progress Bar */}
          {parsingPdf && (
            <div className="p-3.5 rounded-lg bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  {aiProgress.label || 'Đang xử lý & tách Topic...'}
                </span>
                {aiProgress.total > 0 && (
                  <span className="tabular-nums">
                    {Math.round((aiProgress.current / aiProgress.total) * 100)}%
                  </span>
                )}
              </div>
              <div className="w-full h-2 rounded-full bg-sky-200/70 dark:bg-sky-900/50 overflow-hidden">
                <div
                  className="h-full bg-[#0369A1] dark:bg-[#38BDF8] rounded-full transition-all duration-300"
                  style={{
                    width:
                      aiProgress.total > 0
                        ? `${Math.max(8, Math.round((aiProgress.current / aiProgress.total) * 100))}%`
                        : '35%'
                  }}
                />
              </div>
            </div>
          )}

          {/* Step 1: PDF Upload or Paste Text */}
          {parsedGroups.length === 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <label className="cursor-pointer rounded-xl border-2 border-dashed border-[#0369A1]/50 dark:border-[#38BDF8]/40 bg-sky-50/40 dark:bg-sky-950/15 hover:border-[#0369A1] dark:hover:border-[#38BDF8] p-6 flex flex-col items-center justify-center text-center gap-2.5 transition-colors">
                {parsingPdf ? (
                  <>
                    <Loader2 className="w-7 h-7 text-[#0369A1] dark:text-[#38BDF8] animate-spin" />
                    <p className="text-sm font-bold text-[#0369A1] dark:text-[#38BDF8]">
                      Đang quét PDF &amp; tách toàn bộ Nhóm / Topic...
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="w-7 h-7 text-[#0369A1] dark:text-[#38BDF8]" />
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Tải file PDF Speaking Part {targetPartNumber}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-xs leading-relaxed">
                      {splitEngine === 'ai'
                        ? 'AI tự động chia nhỏ PDF (kể cả 40–50 trang), nhận diện chuẩn Nhóm, Topic, Cue Card Part 2 & câu hỏi để bạn lọc trước khi đẩy lên.'
                        : 'Tách nhanh trực tiếp trên máy không cần AI (dự phòng khi chưa có kết nối AI).'}
                    </p>
                  </>
                )}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={parsingPdf}
                  className="hidden"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleUploadPdf(f);
                  }}
                />
              </label>

              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] inline-flex items-center gap-1.5">
                    <ClipboardPaste className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                    Hoặc dán toàn bộ văn bản đề Speaking:
                  </span>
                </div>
                <textarea
                  rows={7}
                  value={rawInputText}
                  onChange={e => setRawInputText(e.target.value)}
                  placeholder={
                    targetPartNumber === 2
                      ? 'I. PERSON\nDescribe a famous person in your local area\nYou should say:\n- Who this person is\n- Why they are famous\n\nII. PLACE & EVENT\nDescribe a quiet place you like...'
                      : 'PERSON\nA famous person in your local area\nWhat kinds of children tend to be popular at school?\nWhy do many people want to be famous?\n\nII. PLACE & EVENT\nA noisy place\nWhat are some common sources of noise?'
                  }
                  className="w-full flex-1 p-3 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleParsePastedText}
                    disabled={!rawInputText.trim() || parsingPdf}
                    className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Filter className="w-3.5 h-3.5" /> {splitEngine === 'ai' ? 'AI Phân Tích & Lọc Topic' : 'Tách Nhanh & Lọc Topic'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Step 2: Interactive Topic Filter & Review */
            <div className="space-y-3">
              {/* Filter Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/50">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="font-bold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    {sourceFileName || 'Kết quả tách đề'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-[#18181B] border border-sky-200 dark:border-sky-800/60 font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                    {parsedGroups.length} nhóm · {stats.selectedTopics}/{stats.totalTopics} topic · {stats.selectedQuestions} câu hỏi
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllSelection(true, false)}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1]"
                  >
                    Chọn tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllSelection(false, false)}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:border-rose-400"
                  >
                    Bỏ chọn hết
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawParsedGroups([]);
                      setParsedGroups([]);
                      setSelectedTopicIds({});
                      setSourceFileName('');
                    }}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:border-[#0369A1]"
                  >
                    Chọn file / dán lại
                  </button>
                </div>
              </div>

              {/* Search Filter Input */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={e => setFilterQuery(e.target.value)}
                    placeholder="Lọc nhanh theo tên nhóm, tên topic hoặc nội dung câu hỏi..."
                    className="w-full pl-8 pr-8 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                  {filterQuery && (
                    <button
                      type="button"
                      onClick={() => setFilterQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {normalizedFilter && (
                  <button
                    type="button"
                    onClick={() => setAllSelection(true, true)}
                    className="px-3 py-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]"
                  >
                    Chọn kết quả đang lọc
                  </button>
                )}
              </div>

              {/* Groups -> Topics Accordion List */}
              <div className="space-y-3">
                {filteredViewGroups.map(g => {
                  const groupSelectedCount = (g.topics || []).filter(t => selectedTopicIds[t.id]).length;
                  const allGroupChecked = g.topics.length > 0 && groupSelectedCount === g.topics.length;
                  const groupQCount = (g.topics || []).reduce((s, t) => s + (t.questions?.length || 0), 0);

                  return (
                    <div
                      key={g.id}
                      className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden"
                    >
                      <div className="px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleGroupSelection(g, !allGroupChecked)}
                            className="text-[#0369A1] dark:text-[#38BDF8] shrink-0"
                            title={allGroupChecked ? 'Bỏ chọn cả nhóm' : 'Chọn cả nhóm'}
                          >
                            {allGroupChecked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                          </button>
                          <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                          <input
                            type="text"
                            value={g.name}
                            onChange={e => handleRenameGroup(g.id, e.target.value)}
                            className="flex-1 min-w-[140px] bg-transparent text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] border-b border-transparent hover:border-slate-300 focus:border-[#0369A1] focus:outline-none px-1 py-0.5"
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] tabular-nums shrink-0">
                          {groupSelectedCount}/{g.topics.length} topic · {groupQCount} câu
                        </span>
                      </div>

                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                        {g.topics.map((t, tIdx) => {
                          const isChecked = Boolean(selectedTopicIds[t.id]);
                          const isExpanded = Boolean(expandedTopicIds[t.id]);
                          return (
                            <div key={t.id} className={isChecked ? '' : 'opacity-55'}>
                              <div className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/35">
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedTopicIds(prev => ({ ...prev, [t.id]: !prev[t.id] }))
                                    }
                                    className="text-[#0369A1] dark:text-[#38BDF8] shrink-0"
                                  >
                                    {isChecked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedTopicIds(prev => ({ ...prev, [t.id]: !prev[t.id] }))
                                    }
                                    className="p-0.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white shrink-0"
                                    title="Xem danh sách câu hỏi"
                                  >
                                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                  </button>
                                  <input
                                    type="text"
                                    value={t.name}
                                    onChange={e => handleRenameTopic(g.id, t.id, e.target.value)}
                                    className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] border-b border-transparent hover:border-slate-300 focus:border-[#0369A1] focus:outline-none px-1 py-0.5"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {targetGroupMode === '__auto_existing__' && existingPartGroups.length > 1 && (
                                    <select
                                      value={g.targetExistingGroupId || ''}
                                      onChange={e => handleMoveTopicToExistingFolder(g.id, t.id, e.target.value)}
                                      title="Chuyển Topic này sang thư mục cũ khác"
                                      className="hidden sm:block max-w-[175px] truncate px-1.5 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA] cursor-pointer"
                                    >
                                      {existingPartGroups.map(eg => (
                                        <option key={eg.id} value={eg.id}>
                                          → {eg.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  <span className="px-2 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#27272A] text-[11px] font-semibold text-[#334155] dark:text-[#D4D4D8] tabular-nums">
                                    {(t.questions || []).length} câu
                                  </span>
                                  {tIdx > 0 && !normalizedFilter && (
                                    <button
                                      type="button"
                                      onClick={() => handleMergeTopicUp(g.id, t.id)}
                                      className="p-1 rounded text-[#64748B] hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:bg-sky-50 dark:hover:bg-sky-950/40"
                                      title="Gộp các câu hỏi này vào Topic phía trên"
                                    >
                                      <ArrowUpToLine className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="px-10 pb-3 pt-1 space-y-1.5 bg-[#F8FAFC]/70 dark:bg-[#09090B]/50">
                                  {(t.questions || []).map((q, qIdx) => (
                                    <div
                                      key={q.id || qIdx}
                                      className="flex items-start justify-between gap-2 text-xs text-[#334155] dark:text-[#D4D4D8] py-1 border-b border-[#E2E8F0]/60 dark:border-[#27272A]/60 last:border-b-0"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <span className="font-bold text-[#0369A1] dark:text-[#38BDF8] mr-1.5 tabular-nums">
                                          {qIdx + 1}.
                                        </span>
                                        <span>{q.prompt}</span>
                                        {Array.isArray(q.bullets) && q.bullets.length > 0 && (
                                          <ul className="pl-5 mt-1 list-disc text-[11px] text-[#475569] dark:text-[#A1A1AA] space-y-0.5">
                                            {q.bullets.map((b, bi) => (
                                              <li key={bi}>{b}</li>
                                            ))}
                                          </ul>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteQuestion(g.id, t.id, q.id)}
                                        className="p-1 rounded text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                                        title="Bỏ câu hỏi này"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
            {parsedGroups.length > 0
              ? `Sẵn sàng đẩy ${stats.selectedTopics} topic (${stats.selectedQuestions} câu hỏi) lên Speaking Part ${targetPartNumber}.`
              : 'Hỗ trợ đầy đủ Part 1, Part 2 (Cue Card + bullets) và Part 3.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || parsingPdf}
              onClick={() => onClose?.()}
              className="px-4 py-2 rounded-md text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-50 dark:hover:bg-[#27272A]"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={saving || parsingPdf || stats.selectedTopics === 0}
              onClick={handlePushSelected}
              className="px-4 py-2 rounded-md text-xs font-bold text-white bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang đẩy lên...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" /> Đẩy {stats.selectedTopics} Topic ({stats.selectedQuestions} câu) Lên Part {targetPartNumber}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

