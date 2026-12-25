import { useEffect, useRef, useState } from 'react';
import { safeLocalGetJson, safeLocalRemove, safeLocalSetJson } from '../../utils/safeStorage';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ClipboardPaste,
  Clock,
  Edit,
  FileText,
  Folder,
  FolderOpen,
  Headphones,
  History,
  Image as ImageIcon,
  Key,
  Loader2,
  Music,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap
} from 'lucide-react';
import {
  DAILY_WRITING_T1_SUBCATEGORIES,
  DAILY_WRITING_T2_QUESTION_TYPES,
  DAILY_WRITING_T2_TOPICS,
  getDailySubCategoryLabel
} from '../../constants/seedData';
import { MAX_AUDIO_UPLOAD_BYTES } from '../../constants/profileCustomization';
import { readFileAsDataUrl } from '../../utils/pdfImageCropper';
import { uploadSpeakingRecording } from '../../utils/speakingApi';
import { unpackUploadedWritingFiles } from '../../utils/wordImportHelpers';
import {
  classifyListeningUploadFiles,
  getListeningDraftAnswerStats,
  matchAudioItemsToListeningDrafts
} from '../../utils/bulkListeningMultiParser';
import {
  appendBulkWritingImportHistory,
  applyUploadedAnswerKeyFilesToListeningDrafts,
  buildBulkDestinationFolderOptions,
  buildDailyListeningTestObjects,
  buildDailyReadingTestObjects,
  buildDailyTask1TestObjects,
  buildDailyTask2TestObjects,
  clearBulkWritingImportHistory,
  deleteBulkWritingImportHistoryEntry,
  detectTestImportIssue,
  loadBulkWritingImportHistory,
  runBulkListeningAiPipeline,
  runBulkReadingAiPipeline,
  runBulkTask1AiPipeline,
  runBulkTask2AiPipeline
} from '../../utils/dailyWritingBulkAi';
import ListPaginationBar, { paginateItems } from '../common/ListPaginationBar';

function formatBytes(bytes = 0) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const BULK_LISTENING_DRAFTS_CACHE_KEY = 'ielts_bulk_listening_drafts_v1';
const BULK_READING_DRAFTS_CACHE_KEY = 'ielts_bulk_reading_drafts_v1';

function loadCachedListeningDrafts() {
  const parsed = safeLocalGetJson(BULK_LISTENING_DRAFTS_CACHE_KEY, []);
  return Array.isArray(parsed) ? parsed.filter(d => d && Array.isArray(d.parts) && d.parts.length > 0) : [];
}

function saveCachedListeningDrafts(drafts) {
  if (!Array.isArray(drafts) || drafts.length === 0) {
    safeLocalRemove(BULK_LISTENING_DRAFTS_CACHE_KEY);
    return;
  }
  // Always strip inline base64 data URIs before caching drafts so localStorage stays compact (< 5 MB)
  const compact = drafts.map(d => ({
    ...d,
    parts: (Array.isArray(d.parts) ? d.parts : []).map(p => ({
      ...p,
      imageUrl: String(p?.imageUrl || '').startsWith('data:') ? '' : p?.imageUrl || ''
    }))
  }));
  safeLocalSetJson(BULK_LISTENING_DRAFTS_CACHE_KEY, compact, { maxBytes: 512 * 1024 });
}

function loadCachedReadingDrafts() {
  const parsed = safeLocalGetJson(BULK_READING_DRAFTS_CACHE_KEY, []);
  return Array.isArray(parsed) ? parsed.filter(d => d && Array.isArray(d.passages) && d.passages.length > 0) : [];
}

function saveCachedReadingDrafts(drafts) {
  if (!Array.isArray(drafts) || drafts.length === 0) {
    safeLocalRemove(BULK_READING_DRAFTS_CACHE_KEY);
    return;
  }
  const compact = drafts.map(d => ({
    ...d,
    passages: (Array.isArray(d.passages) ? d.passages : []).map(p => ({
      ...p,
      imageUrl: String(p?.imageUrl || '').startsWith('data:') ? '' : p?.imageUrl || '',
      questions: (Array.isArray(p?.questions) ? p.questions : []).map(q => ({
        ...q,
        imageUrl: String(q?.imageUrl || '').startsWith('data:') ? '' : q?.imageUrl || ''
      }))
    }))
  }));
  safeLocalSetJson(BULK_READING_DRAFTS_CACHE_KEY, compact, { maxBytes: 512 * 1024 });
}

function normalizeBulkMode(raw) {
  if (raw === 'reading') return 'reading';
  if (raw === 'listening') return 'listening';
  if (raw === 'task1') return 'task1';
  return 'task2';
}

function pickInitialDestFolderValue({
  mode,
  dailyCustomFolders,
  dailyFolderLabels,
  customFolderId,
  readingSubCategory,
  listeningSubCategory,
  task1SubCategory
}) {
  const opts = buildBulkDestinationFolderOptions({ mode, dailyCustomFolders, dailyFolderLabels });
  if (customFolderId) {
    const customVal = `custom::${customFolderId}`;
    if (opts.some(o => o.value === customVal)) return customVal;
  }
  if (mode === 'reading' && readingSubCategory) {
    const subVal = `builtin::${readingSubCategory}`;
    if (opts.some(o => o.value === subVal)) return subVal;
  }
  if (mode === 'listening' && listeningSubCategory) {
    const subVal = `builtin::${listeningSubCategory}`;
    if (opts.some(o => o.value === subVal)) return subVal;
  }
  if (mode === 'task1' && task1SubCategory && task1SubCategory !== 'auto') {
    const subVal = `builtin::${task1SubCategory}`;
    if (opts.some(o => o.value === subVal)) return subVal;
  }
  return opts[0]?.value || 'root::';
}

export default function DailyWritingBulkModal({
  isOpen = false,
  initialMode = 'task2', // 'reading' | 'listening' | 'task1' | 'task2'
  initialTask1SubCategory = 'w1_dynamic',
  initialReadingSubCategory = 'shw_1',
  initialListeningSubCategory = 'listening_shw',
  initialCustomFolderId = '',
  dailyCustomFolders = [],
  dailyFolderLabels = {},
  initialShowHistory = false,
  aiApiKey = '',
  aiConfigured = false,
  tests = [],
  onClose,
  onBulkSaveTests,
  onOpenTestForEdit = null,
  setApiTestState,
  setShowApiKeyModal,
  showToast
}) {
  const [mode, setMode] = useState(() => normalizeBulkMode(initialMode));
  const [t1SubCategory, setT1SubCategory] = useState(initialTask1SubCategory || 'w1_dynamic');
  const [destFolderValue, setDestFolderValue] = useState(() =>
    pickInitialDestFolderValue({
      mode: normalizeBulkMode(initialMode),
      dailyCustomFolders,
      dailyFolderLabels,
      customFolderId: initialCustomFolderId,
      readingSubCategory: initialReadingSubCategory,
      listeningSubCategory: initialListeningSubCategory,
      task1SubCategory: initialTask1SubCategory
    })
  );
  const [showHistoryPanel, setShowHistoryPanel] = useState(Boolean(initialShowHistory));
  const [importHistory, setImportHistory] = useState(() => loadBulkWritingImportHistory());
  const [t1OnlyWarnings, setT1OnlyWarnings] = useState(false);

  // Reading inputs & drafts (auto-restored from localStorage so reload never loses AI progress)
  const [rFiles, setRFiles] = useState([]);
  const [rDrafts, setRDrafts] = useState(() => loadCachedReadingDrafts());
  const [rDraftsRestoredFromCache, setRDraftsRestoredFromCache] = useState(() => loadCachedReadingDrafts().length > 0);
  const [rPage, setRPage] = useState(1);

  useEffect(() => {
    saveCachedReadingDrafts(rDrafts);
  }, [rDrafts]);

  // Listening inputs & drafts (auto-restored from localStorage so reload never loses AI progress)
  const [lPdfFiles, setLPdfFiles] = useState([]);
  const [lAnswerKeyFiles, setLAnswerKeyFiles] = useState([]);
  const [lAudioFiles, setLAudioFiles] = useState([]);
  const [uploadingAudioDraftId, setUploadingAudioDraftId] = useState('');
  const [lDrafts, setLDrafts] = useState(() => loadCachedListeningDrafts());
  const [lDraftsRestoredFromCache, setLDraftsRestoredFromCache] = useState(() => loadCachedListeningDrafts().length > 0);
  const [lPage, setLPage] = useState(1);

  useEffect(() => {
    saveCachedListeningDrafts(lDrafts);
  }, [lDrafts]);

  // Task 1 inputs & drafts
  const [t1DocxItems, setT1DocxItems] = useState([]); // extracted .docx objects (from direct .docx, .zip or folder)
  const [t1Images, setT1Images] = useState([]); // { id, name, size, dataUrl, inferredSubCategory? }
  const [t1PdfFiles, setT1PdfFiles] = useState([]); // File[]
  const [t1DetectedFolders, setT1DetectedFolders] = useState([]); // e.g. ['w1_dynamic', 'w1_map']
  const [t1UseAiForDocx, setT1UseAiForDocx] = useState(true);
  const [t1Unpacking, setT1Unpacking] = useState(false);
  const [t1Drafts, setT1Drafts] = useState([]);
  const [t1Page, setT1Page] = useState(1);
  const t1FolderInputRef = useRef(null);

  // Task 2 inputs & drafts
  const [t2DocxItems, setT2DocxItems] = useState([]); // extracted .docx objects
  const [t2PdfFiles, setT2PdfFiles] = useState([]); // File[]
  const [t2RawText, setT2RawText] = useState('');
  const [t2UseAi, setT2UseAi] = useState(true);
  const [t2Drafts, setT2Drafts] = useState([]);
  const [t2Search, setT2Search] = useState('');
  const [t2TopicFilter, setT2TopicFilter] = useState('all');
  const [t2TypeFilter, setT2TypeFilter] = useState('all');
  const [t2Page, setT2Page] = useState(1);

  // Shared execution state
  const [hashtagsInput, setHashtagsInput] = useState('#DailyZone');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState({ phase: '', done: 0, total: 0, message: '' });
  const [warnings, setWarnings] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [usedModelLabel, setUsedModelLabel] = useState('');
  const abortRef = useRef(null);
  const prevIsOpenRef = useRef(false);

  const hasGeminiAccess = Boolean(String(aiApiKey || '').trim() || aiConfigured);

  useEffect(() => {
    const justOpened = Boolean(isOpen) && !prevIsOpenRef.current;
    prevIsOpenRef.current = Boolean(isOpen);
    if (!justOpened) return;
    const nextMode = normalizeBulkMode(initialMode);
    setMode(nextMode);
    if (initialTask1SubCategory) {
      setT1SubCategory(initialTask1SubCategory);
    }
    setDestFolderValue(
      pickInitialDestFolderValue({
        mode: nextMode,
        dailyCustomFolders,
        dailyFolderLabels,
        customFolderId: initialCustomFolderId,
        readingSubCategory: initialReadingSubCategory,
        listeningSubCategory: initialListeningSubCategory,
        task1SubCategory: initialTask1SubCategory
      })
    );
    setImportHistory(loadBulkWritingImportHistory());
    setShowHistoryPanel(Boolean(initialShowHistory));
    setT1OnlyWarnings(false);
    setErrorMsg('');
  }, [
    isOpen,
    initialMode,
    initialTask1SubCategory,
    initialReadingSubCategory,
    initialListeningSubCategory,
    initialCustomFolderId,
    dailyCustomFolders,
    dailyFolderLabels,
    initialShowHistory
  ]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    if (running) {
      abortRef.current?.abort();
    }
    onClose?.();
  };

  const folderOptions = buildBulkDestinationFolderOptions({
    mode,
    dailyCustomFolders,
    dailyFolderLabels
  });
  const activeDestFolder =
    folderOptions.find(opt => opt.value === destFolderValue) || folderOptions[0] || {
      value: 'root::',
      kind: 'root',
      label: 'Thư mục gốc',
      pathLabel: 'Thư mục gốc',
      subCategory:
        mode === 'reading'
          ? 'shw_1'
          : mode === 'listening'
          ? 'listening_shw'
          : mode === 'task2'
          ? 'w2_essay'
          : '',
      customFolderId: '',
      depth: 0
    };

  const handleSwitchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setDestFolderValue(
      pickInitialDestFolderValue({
        mode: nextMode,
        dailyCustomFolders,
        dailyFolderLabels,
        customFolderId: initialCustomFolderId,
        readingSubCategory: initialReadingSubCategory,
        listeningSubCategory: initialListeningSubCategory,
        task1SubCategory: t1SubCategory
      })
    );
  };

  const handleSelectDestFolder = (nextValue) => {
    setDestFolderValue(nextValue);
    const matched = folderOptions.find(opt => opt.value === nextValue);
    if (mode === 'task1' && matched?.subCategory) {
      setT1SubCategory(matched.subCategory);
      if (t1Drafts.length > 0) {
        setT1Drafts(prev => prev.map(d => ({ ...d, dailySubCategory: matched.subCategory })));
      }
    }
  };

  // ==========================================
  // READING FILE HANDLERS (WORD .DOCX & PDF MULTI-PASSAGE)
  // ==========================================
  const handleSelectReadingFiles = (e) => {
    const raw = Array.from(e.target.files || []);
    e.target.value = '';
    const legacyDoc = raw.filter(f => /\.doc$/i.test(f.name || '') && !/\.docx$/i.test(f.name || ''));
    if (legacyDoc.length > 0) {
      setWarnings(prev => [
        ...prev,
        ...legacyDoc.map(f => `File "${f.name}" là .doc đời cũ — hãy mở bằng Word/Google Docs và lưu lại thành .docx.`)
      ]);
    }
    const valid = raw.filter(
      f =>
        f.type === 'application/pdf' ||
        f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        /\.(?:pdf|docx)$/i.test(f.name || '')
    );
    if (valid.length === 0) return;
    setErrorMsg('');
    setRFiles(prev => [...prev, ...valid]);
    showToast?.(`Đã chọn ${valid.length} file đề Reading (.docx / .pdf).`, 'info');
  };

  const handleRunReadingAi = async () => {
    if (running || t1Unpacking) return;
    setErrorMsg('');
    setWarnings([]);
    if (rFiles.length === 0) {
      setErrorMsg('Hãy tải lên ít nhất 1 file Word (.docx) hoặc PDF đề Reading để AI tách & trích xuất.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setProgress({
      phase: 'reading_split',
      done: 0,
      total: rFiles.length,
      message: `Đang quét & tách từng bài đọc từ ${rFiles.length} file Reading (.docx/.pdf)...`
    });

    try {
      const res = await runBulkReadingAiPipeline({
        examFiles: rFiles,
        apiKey: aiApiKey,
        signal: controller.signal,
        onProgress: p => setProgress(p),
        onDraftReady: (draftItem, _allSoFar, modelName) => {
          setRDraftsRestoredFromCache(false);
          setRDrafts(prev => {
            const next = [...prev, draftItem];
            saveCachedReadingDrafts(next);
            return next;
          });
          if (modelName) setUsedModelLabel(modelName);
        }
      });
      setRPage(1);
      setWarnings(res.warnings || []);
      if (res.model) setUsedModelLabel(res.model);
      showToast?.(
        `AI đã tách & trích xuất xong ${res.drafts.length} bài đọc Reading! Kiểm tra lại rồi bấm Đăng Công Khai.`
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xử lý hàng loạt bài đọc Reading.');
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmSaveReading = async () => {
    if (saving || running) return;
    const selectedItems = rDrafts.filter(d => d.selected !== false && Array.isArray(d.passages) && d.passages.length > 0);
    if (selectedItems.length === 0) {
      setErrorMsg('Chưa có bài đọc Reading nào được chọn để đăng.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const targetSub = activeDestFolder?.subCategory || 'shw_1';
      const targetCustomId = activeDestFolder?.customFolderId || '';
      const builtTests = buildDailyReadingTestObjects(selectedItems, {
        hashtags: hashtagsInput,
        subCategory: targetSub,
        customFolderId: targetCustomId
      });
      const folderLabel = activeDestFolder?.pathLabel || 'Daily Reading';
      await onBulkSaveTests?.(builtTests, {
        summaryLabel: folderLabel,
        notify: true
      });
      const warningItems = builtTests
        .filter(t => Boolean(t.importWarning))
        .map(t => ({
          testId: t.id,
          title: t.title,
          sourceLabel: t.importSourceFile || t.title,
          reason: t.importWarning,
          subCategory: t.dailySubCategory
        }));
      const nextHistory = appendBulkWritingImportHistory({
        mode: 'reading',
        summaryLabel: folderLabel,
        totalSaved: builtTests.length,
        warningItems,
        generalWarnings: warnings
      });
      setImportHistory(nextHistory);
      showToast?.(
        `Đã đăng công khai ${builtTests.length} đề Reading vào "${folderLabel}" (bạn có thể vào từng đề để điền Answer Key sau)!`
      );
      setRDrafts([]);
      setRDraftsRestoredFromCache(false);
      saveCachedReadingDrafts([]);
      setRFiles([]);
      setWarnings([]);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Lỗi khi lưu hàng loạt đề Reading.');
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // LISTENING FILE HANDLERS (WORD .DOCX & PDF MULTI-TEST + OPTIONAL ANSWER KEY, AUDIO OPTIONAL)
  // ==========================================
  const handleSelectListeningPdfs = (e) => {
    const raw = Array.from(e.target.files || []);
    e.target.value = '';
    const {
      examFiles,
      answerKeyFiles,
      audioFiles,
      misplacedAnswerKeyFiles,
      rejectedLegacyDocFiles
    } = classifyListeningUploadFiles(raw);

    if (rejectedLegacyDocFiles.length > 0) {
      setWarnings(prev => [
        ...prev,
        ...rejectedLegacyDocFiles.map(f => `File "${f.name}" là .doc đời cũ — hãy lưu lại thành .docx rồi tải lên.`)
      ]);
    }
    if (examFiles.length === 0 && answerKeyFiles.length === 0 && audioFiles.length === 0) return;

    setErrorMsg('');
    if (examFiles.length > 0) {
      setLPdfFiles(prev => [...prev, ...examFiles]);
    }
    if (answerKeyFiles.length > 0) {
      setLAnswerKeyFiles(prev => [...prev, ...answerKeyFiles]);
    }
    if (audioFiles.length > 0) {
      setLAudioFiles(prev => [...prev, ...audioFiles]);
    }

    const parts = [];
    if (examFiles.length > 0) parts.push(`${examFiles.length} file Đề vào Ô 1`);
    if (misplacedAnswerKeyFiles.length > 0) {
      parts.push(`tự chuyển ${misplacedAnswerKeyFiles.length} file Đáp Án (${misplacedAnswerKeyFiles.map(f => f.name).join(', ')}) sang Ô 2`);
    }
    if (audioFiles.length > 0) {
      parts.push(`tự chuyển ${audioFiles.length} file Audio sang Ô 3`);
    }
    showToast?.(`Đã nhận: ${parts.join(' · ')}.`, misplacedAnswerKeyFiles.length > 0 && examFiles.length === 0 ? 'info' : 'info');
  };

  const handleSelectListeningAnswerKeyFiles = (e) => {
    const files = Array.from(e.target.files || []).filter(
      f =>
        f.type?.startsWith('image/') ||
        f.type === 'application/pdf' ||
        f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        f.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        f.type === 'text/csv' ||
        f.type === 'text/plain' ||
        /\.(?:docx|pdf|xlsx|csv|txt|png|jpe?g|webp|gif|bmp)$/i.test(f.name || '')
    );
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg('');
    setLAnswerKeyFiles(prev => [...prev, ...files]);
    showToast?.(`Đã chọn ${files.length} file Đáp Án đi kèm (Word/PDF/Excel/CSV/Ảnh).`, 'info');
  };

  const uploadSingleListeningAudioFile = async (file, tag = 'bulk') => {
    if (!file) throw new Error('Không tìm thấy file âm thanh.');
    if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
      throw new Error(`File "${file.name}" quá lớn (giới hạn tối đa 100MB/file).`);
    }
    const uploaded = await uploadSpeakingRecording({
      blob: file,
      audioId: `spk_prompt_listening_${Date.now()}_${tag}_${Math.random().toString(36).slice(2, 7)}`,
      mimeType: file.type || 'audio/mpeg',
      questionId: `bulk_listening_${tag}`
    });
    if (!uploaded?.audioUrl) {
      throw new Error(`Máy chủ chưa lưu được file "${file.name}".`);
    }
    return {
      audioUrl: uploaded.audioUrl,
      audioFileName: file.name
    };
  };

  const applyAudioFilesToListeningDraftsList = async (filesToUpload = [], targetDrafts = lDrafts) => {
    const validFiles = Array.from(filesToUpload || []).filter(Boolean);
    if (validFiles.length === 0 || targetDrafts.length === 0) {
      return { drafts: targetDrafts, matchedCount: 0, uploadedCount: 0, errors: [] };
    }
    const uploadedItems = [];
    const errors = [];
    for (let i = 0; i < validFiles.length; i += 1) {
      const f = validFiles[i];
      setProgress({
        phase: 'audio_upload',
        done: i,
        total: validFiles.length,
        message: `Đang tải file Audio (${i + 1}/${validFiles.length}): ${f.name}...`
      });
      try {
        const res = await uploadSingleListeningAudioFile(f, `batch_${i + 1}`);
        uploadedItems.push(res);
      } catch (err) {
        errors.push(err?.message || `Không thể tải lên "${f.name}".`);
      }
    }
    setProgress({
      phase: 'audio_upload',
      done: validFiles.length,
      total: validFiles.length,
      message: `Đã tải xong ${uploadedItems.length}/${validFiles.length} file Audio!`
    });
    if (uploadedItems.length === 0) {
      return { drafts: targetDrafts, matchedCount: 0, uploadedCount: 0, errors };
    }
    const matched = matchAudioItemsToListeningDrafts(targetDrafts, uploadedItems);
    return {
      drafts: matched.drafts,
      matchedCount: matched.matchedCount,
      uploadedCount: uploadedItems.length,
      errors
    };
  };

  const handleSelectListeningAudioFiles = async (e) => {
    const raw = Array.from(e.target.files || []);
    const audioFiles = raw.filter(
      f =>
        f.type?.startsWith('audio/') ||
        /\.(?:mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(f.name || '')
    );
    e.target.value = '';
    if (audioFiles.length === 0) return;
    setErrorMsg('');

    // If drafts are already extracted, upload to R2 and auto-match them immediately!
    if (lDrafts.length > 0 && !running && !saving) {
      setUploadingAudioDraftId('bulk');
      try {
        const res = await applyAudioFilesToListeningDraftsList(audioFiles, lDrafts);
        setLDrafts(res.drafts);
        saveCachedListeningDrafts(res.drafts);
        if (res.errors.length > 0) setWarnings(prev => [...prev, ...res.errors]);
        showToast?.(
          res.matchedCount > 0
            ? `Đã tải & gắn tự động ${res.matchedCount} file Audio vào các đề Listening!`
            : 'Chưa gắn được file Audio nào — kiểm tra lại dung lượng/định dạng file.',
          res.matchedCount > 0 ? 'success' : 'error'
        );
      } catch (err) {
        setErrorMsg(err?.message || 'Không thể tải file Audio lên máy chủ.');
      } finally {
        setUploadingAudioDraftId('');
      }
      return;
    }

    // Otherwise queue audio files to auto-upload & match right after AI extraction finishes!
    setLAudioFiles(prev => [...prev, ...audioFiles]);
    showToast?.(
      `Đã xếp hàng ${audioFiles.length} file Audio (.mp3/.wav) — sẽ tự động tải lên & khớp vào từng đề sau khi AI trích xuất xong!`,
      'info'
    );
  };

  const handleAttachSingleDraftAudio = async (draftId, file) => {
    if (!file || !draftId || running || saving) return;
    setErrorMsg('');
    setUploadingAudioDraftId(draftId);
    try {
      const uploaded = await uploadSingleListeningAudioFile(file, 'single');
      setLDrafts(prev => {
        const next = prev.map(d => {
          if (d.id !== draftId) return d;
          const nextParts = (Array.isArray(d.parts) ? d.parts : []).map((part, pIdx) =>
            pIdx === 0
              ? { ...part, audioUrl: uploaded.audioUrl, audioFileName: uploaded.audioFileName }
              : part
          );
          return {
            ...d,
            parts: nextParts,
            hasAudio: true,
            audioUrl: uploaded.audioUrl,
            audioFileName: uploaded.audioFileName
          };
        });
        saveCachedListeningDrafts(next);
        return next;
      });
      showToast?.(`Đã gắn file Audio "${uploaded.audioFileName}"!`, 'success');
    } catch (err) {
      showToast?.(err?.message || 'Không thể tải file Audio lên máy chủ.', 'error');
    } finally {
      setUploadingAudioDraftId('');
    }
  };

  const handleRemoveSingleDraftAudio = (draftId) => {
    setLDrafts(prev => {
      const next = prev.map(d => {
        if (d.id !== draftId) return d;
        const nextParts = (Array.isArray(d.parts) ? d.parts : []).map(part => ({
          ...part,
          audioUrl: '',
          audioFileName: ''
        }));
        return {
          ...d,
          parts: nextParts,
          hasAudio: false,
          audioUrl: '',
          audioFileName: ''
        };
      });
      saveCachedListeningDrafts(next);
      return next;
    });
  };

  const handleApplyListeningAnswerKeysNow = async () => {
    if (running || saving || lAnswerKeyFiles.length === 0 || lDrafts.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setErrorMsg('');
    setProgress({
      phase: 'answer_key',
      done: 0,
      total: lAnswerKeyFiles.length,
      message: 'Đang đọc File Đáp Án & tự động khớp vào các đề Listening...'
    });
    try {
      const res = await applyUploadedAnswerKeyFilesToListeningDrafts({
        drafts: lDrafts,
        answerKeyFiles: lAnswerKeyFiles,
        apiKey: aiApiKey,
        signal: controller.signal,
        onProgress: p => setProgress(p)
      });
      setLDrafts(res.drafts);
      saveCachedListeningDrafts(res.drafts);
      if (res.warnings?.length) setWarnings(prev => [...prev, ...res.warnings]);
      if (res.usedModel) setUsedModelLabel(res.usedModel);
      showToast?.(
        res.matchedDraftCount > 0
          ? `Đã khớp đáp án vào ${res.matchedDraftCount}/${res.drafts.length} đề (${res.totalAnswersApplied} câu được điền đáp án)!`
          : 'Chưa khớp được đáp án nào — hãy kiểm tra tiêu đề TEST hoặc định dạng file đáp án.',
        res.matchedDraftCount > 0 ? 'success' : 'info'
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể đọc hoặc khớp File Đáp Án.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunListeningAi = async () => {
    if (running || t1Unpacking) return;
    setErrorMsg('');
    setWarnings([]);
    if (lPdfFiles.length === 0) {
      setErrorMsg('Hãy tải lên ít nhất 1 file Word (.docx) hoặc PDF đề Listening để AI trích xuất.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setProgress({
      phase: 'listening_extract',
      done: 0,
      total: lPdfFiles.length,
      message: `Đang quét & tách đề từ ${lPdfFiles.length} file Listening (.docx/.pdf)...`
    });

    try {
      const batchIds = new Set();
      const res = await runBulkListeningAiPipeline({
        examFiles: lPdfFiles,
        answerKeyFiles: lAnswerKeyFiles,
        apiKey: aiApiKey,
        signal: controller.signal,
        onProgress: p => setProgress(p),
        onDraftReady: (draftItem, _allSoFar, modelName) => {
          batchIds.add(draftItem.id);
          setLDraftsRestoredFromCache(false);
          setLDrafts(prev => {
            const next = [...prev, draftItem];
            saveCachedListeningDrafts(next);
            return next;
          });
          if (modelName) setUsedModelLabel(modelName);
        }
      });
      // Replace this run's streamed drafts with the final answer-key-matched versions
      let finalBatchDrafts = Array.isArray(res.drafts) ? res.drafts : [];
      let audioMatchedCount = 0;
      const runWarnings = [...(res.warnings || [])];

      // If teacher pre-selected Audio files before running AI, upload & auto-match them right away!
      if (lAudioFiles.length > 0 && finalBatchDrafts.length > 0) {
        const audioRes = await applyAudioFilesToListeningDraftsList(lAudioFiles, finalBatchDrafts);
        finalBatchDrafts = audioRes.drafts;
        audioMatchedCount = audioRes.matchedCount;
        if (audioRes.errors.length > 0) runWarnings.push(...audioRes.errors);
        if (audioRes.uploadedCount > 0) setLAudioFiles([]);
      }

      if (finalBatchDrafts.length > 0) {
        const finalById = new Map(finalBatchDrafts.map(d => [d.id, d]));
        setLDrafts(prev => {
          const next = prev.map(d => (finalById.has(d.id) ? finalById.get(d.id) : d));
          saveCachedListeningDrafts(next);
          return next;
        });
      }
      setLPage(1);
      setWarnings(runWarnings);
      if (res.model) setUsedModelLabel(res.model);
      const km = res.keyMatchSummary;
      showToast?.(
        `AI đã tách & trích xuất xong ${finalBatchDrafts.length} đề Listening${
          km && km.matchedDraftCount > 0
            ? ` · Khớp đáp án ${km.matchedDraftCount}/${finalBatchDrafts.length} đề (${km.totalAnswersApplied} câu)`
            : ''
        }${
          audioMatchedCount > 0
            ? ` · Đã gắn ${audioMatchedCount} file Audio`
            : ' · Có thể gắn Audio MP3 ngay bên dưới'
        }!`
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xử lý hàng loạt đề Listening.');
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmSaveListening = async () => {
    if (saving || running) return;
    const selectedItems = lDrafts.filter(d => d.selected !== false && Array.isArray(d.parts) && d.parts.length > 0);
    if (selectedItems.length === 0) {
      setErrorMsg('Chưa có đề Listening nào được chọn để đăng.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const targetSub = activeDestFolder?.subCategory || 'listening_shw';
      const targetCustomId = activeDestFolder?.customFolderId || '';
      const builtTests = buildDailyListeningTestObjects(selectedItems, {
        hashtags: hashtagsInput,
        subCategory: targetSub,
        customFolderId: targetCustomId
      });
      const folderLabel = activeDestFolder?.pathLabel || 'Daily Listening';
      await onBulkSaveTests?.(builtTests, {
        summaryLabel: folderLabel,
        notify: true
      });
      const warningItems = builtTests
        .filter(t => Boolean(t.importWarning))
        .map(t => ({
          testId: t.id,
          title: t.title,
          sourceLabel: t.importSourceFile || t.title,
          reason: t.importWarning,
          subCategory: t.dailySubCategory
        }));
      const nextHistory = appendBulkWritingImportHistory({
        mode: 'listening',
        summaryLabel: folderLabel,
        totalSaved: builtTests.length,
        warningItems,
        generalWarnings: warnings
      });
      setImportHistory(nextHistory);
      const audioAttachedCount = selectedItems.filter(d => getListeningDraftAnswerStats(d).hasAudio).length;
      showToast?.(
        audioAttachedCount === builtTests.length
          ? `Đã đăng ${builtTests.length} đề Listening (đủ Audio ${audioAttachedCount}/${builtTests.length} đề) vào "${folderLabel}"!`
          : `Đã đăng ${builtTests.length} đề Listening vào "${folderLabel}" (đã gắn Audio ${audioAttachedCount}/${builtTests.length} đề — bài còn lại có thể gắn sau)!`
      );
      setLDrafts([]);
      setLDraftsRestoredFromCache(false);
      saveCachedListeningDrafts([]);
      setLPdfFiles([]);
      setLAnswerKeyFiles([]);
      setLAudioFiles([]);
      setWarnings([]);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Lỗi khi lưu hàng loạt đề Listening.');
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // TASK 1 FILE HANDLERS (WORD .DOCX / GOOGLE DRIVE .ZIP / FOLDER / IMAGES / PDF)
  // ==========================================
  const appendTask1Images = async (fileList) => {
    const imgFiles = Array.from(fileList || []).filter(
      f => f.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || '')
    );
    if (imgFiles.length === 0) return;
    setErrorMsg('');
    try {
      const loaded = await Promise.all(
        imgFiles.map(async (f, idx) => ({
          id: `img_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          name: f.name || `task1-chart-${idx + 1}.png`,
          size: f.size || 0,
          dataUrl: await readFileAsDataUrl(f),
          inferredSubCategory: f._inferredSubCategory || ''
        }))
      );
      setT1Images(prev => [...prev, ...loaded]);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể đọc file hình ảnh Task 1.');
    }
  };

  const handleSelectTask1Files = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg('');
    setT1Unpacking(true);

    try {
      const unpacked = await unpackUploadedWritingFiles(files, {
        onProgress: msg => setProgress({ phase: 'unpack', done: 1, total: 2, message: msg })
      });

      if (unpacked.docxItems.length > 0) {
        setT1DocxItems(prev => [...prev, ...unpacked.docxItems]);
      }
      if (unpacked.pdfFiles.length > 0) {
        setT1PdfFiles(prev => [...prev, ...unpacked.pdfFiles]);
      }
      if (unpacked.imageFiles.length > 0) {
        await appendTask1Images(unpacked.imageFiles);
      }
      if (unpacked.skippedWarnings.length > 0) {
        setWarnings(prev => [...prev, ...unpacked.skippedWarnings]);
      }

      if (unpacked.detectedFolders.length > 0) {
        setT1DetectedFolders(prev => [...new Set([...prev, ...unpacked.detectedFolders])]);
        if (unpacked.detectedFolders.length >= 2) {
          setT1SubCategory('auto');
          showToast?.(
            `Đã nhận diện ${unpacked.docxItems.length + unpacked.imageFiles.length} đề từ ${unpacked.detectedFolders.length} thư mục (tự động chia đúng Map / Process / Dynamic / Static)!`,
            'info'
          );
        } else if (unpacked.detectedFolders.length === 1) {
          setT1SubCategory(unpacked.detectedFolders[0]);
        }
      } else if (unpacked.docxItems.length > 0) {
        showToast?.(`Đã nạp xong ${unpacked.docxItems.length} file Word (.docx) kèm chữ & biểu đồ!`, 'info');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể giải nén hoặc đọc danh sách file đã chọn.');
    } finally {
      setT1Unpacking(false);
    }
  };

  const handlePasteInModal = (e) => {
    if (mode !== 'task1') return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedImgs = [];
    for (const item of items) {
      if (item.type?.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) pastedImgs.push(f);
      }
    }
    if (pastedImgs.length > 0) {
      e.preventDefault();
      appendTask1Images(pastedImgs);
      showToast?.(`Đã dán ${pastedImgs.length} hình biểu đồ Task 1 từ Clipboard!`, 'info');
    }
  };

  // ==========================================
  // TASK 2 FILE HANDLERS (WORD .DOCX / .ZIP / 350+ PROMPTS PDF)
  // ==========================================
  const handleSelectTask2Pdfs = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg('');
    setT1Unpacking(true);
    try {
      const unpacked = await unpackUploadedWritingFiles(files, {
        onProgress: msg => setProgress({ phase: 'unpack', done: 1, total: 2, message: msg })
      });
      if (unpacked.docxItems.length > 0) {
        setT2DocxItems(prev => [...prev, ...unpacked.docxItems]);
        showToast?.(`Đã nạp ${unpacked.docxItems.length} file Word (.docx) đề Task 2!`, 'info');
      }
      if (unpacked.pdfFiles.length > 0) {
        setT2PdfFiles(prev => [...prev, ...unpacked.pdfFiles]);
      }
      if (unpacked.skippedWarnings.length > 0) {
        setWarnings(prev => [...prev, ...unpacked.skippedWarnings]);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể đọc file Word / PDF Task 2.');
    } finally {
      setT1Unpacking(false);
    }
  };

  // ==========================================
  // RUN AI PIPELINES
  // ==========================================
  const handleRunTask1Ai = async () => {
    if (running || t1Unpacking) return;
    setErrorMsg('');
    setWarnings([]);
    if (t1DocxItems.length === 0 && t1Images.length === 0 && t1PdfFiles.length === 0) {
      setErrorMsg('Hãy tải lên ít nhất 1 file Word (.docx), file .ZIP Google Drive, hình biểu đồ hoặc file PDF Task 1.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setProgress({
      phase: 'init',
      done: 0,
      total: t1DocxItems.length + t1Images.length + t1PdfFiles.length,
      message: 'Đang chuẩn bị dữ liệu Word / hình ảnh / PDF...'
    });

    try {
      const res = await runBulkTask1AiPipeline({
        docxItems: t1DocxItems,
        visualSources: t1Images,
        pdfFiles: t1PdfFiles,
        targetSubCategory: t1SubCategory,
        useAiForDocx: t1UseAiForDocx,
        apiKey: aiApiKey,
        aiConfigured,
        signal: controller.signal,
        onProgress: p => setProgress(p)
      });
      setT1Drafts(res.items);
      setT1Page(1);
      setWarnings(res.warnings || []);
      setUsedModelLabel(res.usedModel || '');
      showToast?.(`Đã soạn xong ${res.items.length} đề Writing Task 1!`);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xử lý hàng loạt đề Task 1.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunTask2Ai = async () => {
    if (running || t1Unpacking) return;
    setErrorMsg('');
    setWarnings([]);
    if (t2DocxItems.length === 0 && t2PdfFiles.length === 0 && !t2RawText.trim()) {
      setErrorMsg('Hãy chọn file Word (.docx), file .ZIP, file PDF bộ câu hỏi Task 2 hoặc dán danh sách đề vào ô văn bản.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setProgress({ phase: 'init', done: 0, total: 1, message: 'Đang quét file Word / PDF & tách danh sách đề Task 2...' });

    try {
      const res = await runBulkTask2AiPipeline({
        docxItems: t2DocxItems,
        pdfFiles: t2PdfFiles,
        rawPastedText: t2RawText,
        apiKey: aiApiKey,
        aiConfigured,
        useAi: t2UseAi,
        signal: controller.signal,
        onProgress: p => setProgress(p)
      });
      setT2Drafts(res.items);
      setT2Page(1);
      setT2TopicFilter('all');
      setT2TypeFilter('all');
      setT2Search('');
      setWarnings(res.warnings || []);
      setUsedModelLabel(res.usedModel || '');
      showToast?.(`AI đã phân loại & đặt tên danh từ xong cho ${res.items.length} đề Task 2!`);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xử lý hàng loạt đề Task 2.');
    } finally {
      setRunning(false);
    }
  };

  // ==========================================
  // BULK SAVE TO DAILY ZONE
  // ==========================================
  const handleConfirmSaveTask1 = async () => {
    if (saving || running) return;
    const selectedItems = t1Drafts.filter(d => d.selected !== false && String(d.prompt || '').trim());
    if (selectedItems.length === 0) {
      setErrorMsg('Chưa có đề Task 1 nào được chọn để đăng.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const targetCustomId = activeDestFolder?.customFolderId || '';
      const rawBuilt = buildDailyTask1TestObjects(selectedItems, {
        hashtags: hashtagsInput
      });
      const builtTests = rawBuilt.map(t => ({
        ...t,
        ...(activeDestFolder?.subCategory && activeDestFolder.kind !== 'root'
          ? { dailySubCategory: activeDestFolder.subCategory }
          : {}),
        ...(targetCustomId
          ? {
              dailyCustomFolderId: targetCustomId,
              ...(t?.examConfig ? { examConfig: { ...t.examConfig, dailyCustomFolderId: targetCustomId } } : {})
            }
          : {})
      }));
      const folderLabel =
        activeDestFolder?.kind !== 'root' && activeDestFolder?.pathLabel
          ? `Daily Writing Task 1 (${activeDestFolder.pathLabel})`
          : t1SubCategory !== 'auto'
          ? `Daily Writing Task 1 (${getDailySubCategoryLabel(t1SubCategory) || t1SubCategory})`
          : 'Daily Writing Task 1 (W1)';
      await onBulkSaveTests?.(builtTests, { summaryLabel: folderLabel, notify: true });
      const warningItems = builtTests
        .filter(t => Boolean(t.importWarning))
        .map(t => ({
          testId: t.id,
          title: t.title,
          sourceLabel: t.importSourceFile || t.title,
          reason: t.importWarning,
          subCategory: t.dailySubCategory
        }));
      const nextHistory = appendBulkWritingImportHistory({
        mode: 'task1',
        summaryLabel: folderLabel,
        totalSaved: builtTests.length,
        warningItems,
        generalWarnings: warnings.filter(w => !warningItems.some(wi => w.includes(wi.sourceLabel)))
      });
      setImportHistory(nextHistory);
      showToast?.(
        warningItems.length > 0
          ? `Đã đăng ${builtTests.length} đề Task 1 (${warningItems.length} đề có cảnh báo đã được đánh dấu & lưu lịch sử để bạn sửa lại)!`
          : `Đã tạo & đăng công khai ${builtTests.length} đề Task 1 (20 phút • Làm lại nhiều lần)!`,
        warningItems.length > 0 ? 'info' : 'success'
      );
      setT1Drafts([]);
      setT1DocxItems([]);
      setT1Images([]);
      setT1PdfFiles([]);
      setT1DetectedFolders([]);
      setWarnings([]);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Lỗi khi lưu hàng loạt đề Task 1.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSaveTask2 = async () => {
    if (saving || running) return;
    const selectedItems = t2Drafts.filter(d => d.selected !== false && String(d.prompt || '').trim());
    if (selectedItems.length === 0) {
      setErrorMsg('Chưa có đề Task 2 nào được chọn để đăng.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const targetCustomId = activeDestFolder?.customFolderId || '';
      const rawBuilt = buildDailyTask2TestObjects(selectedItems, {
        hashtags: hashtagsInput
      });
      const builtTests = targetCustomId
        ? rawBuilt.map(t => ({
            ...t,
            dailyCustomFolderId: targetCustomId,
            ...(t?.examConfig ? { examConfig: { ...t.examConfig, dailyCustomFolderId: targetCustomId } } : {})
          }))
        : rawBuilt;
      const folderLabel =
        activeDestFolder?.kind !== 'root' && activeDestFolder?.pathLabel
          ? `Daily Writing Task 2 (${activeDestFolder.pathLabel})`
          : 'Daily Writing Task 2 (W2)';
      await onBulkSaveTests?.(builtTests, {
        summaryLabel: folderLabel,
        notify: true
      });
      const nextHistory = appendBulkWritingImportHistory({
        mode: 'task2',
        summaryLabel: folderLabel,
        totalSaved: builtTests.length,
        warningItems: [],
        generalWarnings: warnings
      });
      setImportHistory(nextHistory);
      showToast?.(
        `Đã tạo & đăng công khai ${builtTests.length} đề Task 2 (40 phút • Làm lại nhiều lần)!`
      );
      setT2Drafts([]);
      setT2DocxItems([]);
      setT2PdfFiles([]);
      setT2RawText('');
      setWarnings([]);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Lỗi khi lưu hàng loạt đề Task 2.');
    } finally {
      setSaving(false);
    }
  };

  // Change folder for all existing Task 1 drafts when teacher clicks a specific folder pill
  const handleSelectT1FolderPill = (nextFolderId) => {
    setT1SubCategory(nextFolderId);
    if (nextFolderId !== 'auto' && t1Drafts.length > 0) {
      setT1Drafts(prev => prev.map(d => ({ ...d, dailySubCategory: nextFolderId })));
    }
  };

  // Filtered & Paginated Task 2 Drafts (handles 350–1,000 items at 60 FPS)
  const filteredT2Drafts = t2Drafts.filter(item => {
    if (t2TopicFilter !== 'all' && item.writingTask2Topic !== t2TopicFilter) return false;
    if (t2TypeFilter !== 'all' && item.writingTask2QuestionType !== t2TypeFilter) return false;
    if (t2Search.trim()) {
      const q = t2Search.trim().toLowerCase();
      const hitTitle = String(item.title || '').toLowerCase().includes(q);
      const hitPrompt = String(item.prompt || '').toLowerCase().includes(q);
      const hitNum = String(item.sourceNumber || '') === q;
      if (!hitTitle && !hitPrompt && !hitNum) return false;
    }
    return true;
  });

  const t1WarningCount = t1Drafts.filter(d => Boolean(d.importWarning)).length;
  const visibleT1Drafts = t1OnlyWarnings ? t1Drafts.filter(d => Boolean(d.importWarning)) : t1Drafts;
  const paginatedR = paginateItems(rDrafts, rPage, 10);
  const paginatedL = paginateItems(lDrafts, lPage, 10);
  const paginatedT1 = paginateItems(visibleT1Drafts, t1Page, 8);
  const paginatedT2 = paginateItems(filteredT2Drafts, t2Page, 20);
  const selectedRCount = rDrafts.filter(d => d.selected !== false).length;
  const selectedLCount = lDrafts.filter(d => d.selected !== false).length;
  const selectedT1Count = t1Drafts.filter(d => d.selected !== false).length;
  const selectedT2Count = t2Drafts.filter(d => d.selected !== false).length;
  const totalHistoryWarnings = importHistory.reduce(
    (sum, h) => sum + (h.warningItems?.length || 0) + (h.generalWarnings?.length || 0),
    0
  );
  const liveTestById = new Map((tests || []).map(t => [t.id, t]));
  const liveBrokenWritingTests = (tests || [])
    .filter(t => t?.focusSkill === 'writing')
    .map(t => ({ test: t, issue: detectTestImportIssue(t) }))
    .filter(x => x.issue.hasIssue);
  const totalBadgeErrorCount = Math.max(liveBrokenWritingTests.length, totalHistoryWarnings);
  const progressPct = progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div
      data-testid="daily-writing-bulk-modal"
      onPaste={handlePasteInModal}
      className="apple-backdrop-enter fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={handleCloseModal}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="apple-modal-sheet bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl max-w-6xl w-full max-h-[94vh] flex flex-col shadow-xl overflow-hidden text-[#0F172A] dark:text-[#FAFAFA]"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#18181B]">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA]">
              {mode === 'reading'
                ? 'Tạo Đề Reading Hàng Loạt (Word / PDF)'
                : mode === 'listening'
                ? 'Tạo Đề Listening Hàng Loạt (PDF/AI)'
                : mode === 'task1'
                ? 'Tạo Đề Writing Task 1 Hàng Loạt'
                : 'Tạo Đề Writing Task 2 Hàng Loạt'}
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
              Công khai · Làm lại nhiều lần ·{' '}
              {mode === 'reading'
                ? 'Reading: 20 phút/bài · Tự tách nhiều bài đọc từ 1 file'
                : mode === 'listening'
                ? 'Listening: 30 phút · Không bắt buộc Audio lúc tạo'
                : mode === 'task1'
                ? 'Task 1: 20 phút'
                : 'Task 2: 40 phút'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="toggle-bulk-import-history-btn"
              onClick={() => setShowHistoryPanel(prev => !prev)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                showHistoryPanel
                  ? 'bg-amber-600 text-white border-amber-600'
                  : totalBadgeErrorCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-950/70'
                  : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
              }`}
              title="Xem lịch sử các lần nhập hàng loạt và danh sách những đề bị cảnh báo / lỗi để mở sửa lại"
            >
              <History className="w-3.5 h-3.5" />
              <span>
                Lịch sử &amp; Đề lỗi
                {totalBadgeErrorCount > 0 ? ` (${totalBadgeErrorCount})` : importHistory.length > 0 ? ` (${importHistory.length})` : ''}
              </span>
            </button>
            {!hasGeminiAccess && setShowApiKeyModal && (
              <button
                type="button"
                onClick={() => {
                  setApiTestState?.({ testing: false, ok: null, message: '', model: '' });
                  setShowApiKeyModal(true);
                }}
                className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Key className="w-3.5 h-3.5" /> Cấu hình Gemini Key
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseModal}
              className="p-1.5 rounded-md bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] transition-colors"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Mode Switcher Tabs + Destination Folder Picker */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 w-full lg:w-auto">
              <button
                type="button"
                data-testid="bulk-switch-reading-tab"
                disabled={running || saving}
                onClick={() => handleSwitchMode('reading')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-2 border transition-colors ${
                  mode === 'reading'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Reading — Word / PDF (Tự tách nhiều bài)</span>
              </button>

              <button
                type="button"
                data-testid="bulk-switch-listening-tab"
                disabled={running || saving}
                onClick={() => handleSwitchMode('listening')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-2 border transition-colors ${
                  mode === 'listening'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <span>Listening — Word / PDF (Tự tách nhiều đề)</span>
              </button>

              <button
                type="button"
                data-testid="bulk-switch-task1-tab"
                disabled={running || saving}
                onClick={() => handleSwitchMode('task1')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-2 border transition-colors ${
                  mode === 'task1'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>Task 1 — Word / ZIP / Ảnh / PDF (20p)</span>
              </button>

              <button
                type="button"
                data-testid="bulk-switch-task2-tab"
                disabled={running || saving}
                onClick={() => handleSwitchMode('task2')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-2 border transition-colors ${
                  mode === 'task2'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Task 2 — Word / PDF 350+ Đề (40p)</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
              <Clock className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
              <span>Công khai · Làm lại nhiều lần</span>
            </div>
          </div>

          {/* Destination Folder Picker */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#E2E8F0]/80 dark:border-[#27272A]/80">
            <label
              htmlFor="bulk-dest-folder-select"
              className="text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] inline-flex items-center gap-1.5 shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
              <span>Thư mục đích lưu đề:</span>
            </label>
            <select
              id="bulk-dest-folder-select"
              data-testid="bulk-dest-folder-select"
              disabled={running || saving}
              value={activeDestFolder?.value || 'root::'}
              onChange={e => handleSelectDestFolder(e.target.value)}
              className="flex-1 min-w-[240px] max-w-xl px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#3F3F46] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
            >
              {folderOptions.map(opt => {
                const indent = opt.depth > 0 ? `${'— '.repeat(opt.depth)}` : '';
                return (
                  <option key={opt.value} value={opt.value}>
                    {indent}
                    {opt.kind === 'custom' ? `📁 ${opt.pathLabel}` : opt.label}
                  </option>
                );
              })}
            </select>
            <span className="text-[11px] font-medium px-2 py-1 rounded-md bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/50 truncate max-w-full">
              Lưu vào: {activeDestFolder?.pathLabel || 'Thư mục gốc'}
            </span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Persistent Import History & Error Log Panel */}
          {showHistoryPanel && (
            <div
              data-testid="bulk-import-history-panel"
              className="rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                  <h3 className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200">
                    Lịch Sử Nhập Đề Hàng Loạt &amp; Đề Cần Sửa ({importHistory.length} đợt)
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {importHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const lines = [];
                        importHistory.forEach(entry => {
                          const dt = new Date(entry.createdAt).toLocaleString('vi-VN');
                          lines.push(`[${dt}] ${entry.summaryLabel || entry.mode.toUpperCase()} — Đã lưu ${entry.totalSaved} đề`);
                          (entry.warningItems || []).forEach(wi => {
                            lines.push(`  - [CẦN SỬA] ${wi.sourceLabel} -> "${wi.title}": ${wi.reason}`);
                          });
                          (entry.generalWarnings || []).forEach(gw => {
                            lines.push(`  - [LƯU Ý] ${gw}`);
                          });
                        });
                        navigator.clipboard?.writeText(lines.join('\n'));
                        showToast?.('Đã copy toàn bộ lịch sử lỗi nhập đề vào Clipboard!', 'info');
                      }}
                      className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-amber-300 dark:border-amber-700/60 text-[11px] font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 hover:bg-amber-100/70 dark:hover:bg-amber-950/60"
                    >
                      <ClipboardCopy className="w-3 h-3" /> Copy log lỗi
                    </button>
                  )}
                  {importHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setImportHistory(clearBulkWritingImportHistory());
                        showToast?.('Đã xóa lịch sử nhập đề trên trình duyệt này.', 'info');
                      }}
                      className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-rose-200 dark:border-rose-800/60 text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Xóa lịch sử
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowHistoryPanel(false)}
                    className="p-1 rounded-md text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                    aria-label="Đóng lịch sử"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {liveBrokenWritingTests.length > 0 && (
                <div className="rounded-lg bg-white dark:bg-[#18181B] border border-amber-300 dark:border-amber-700/60 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Đề Writing đang bị lỗi / thiếu ảnh ({liveBrokenWritingTests.length} bài):
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {liveBrokenWritingTests.map(({ test, issue }) => (
                      <div
                        key={test.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                            [{getDailySubCategoryLabel(test.dailySubCategory) || 'Writing'}] {test.title}
                          </p>
                          {issue.sourceFile && (
                            <p className="font-mono text-[10px] text-[#475569] dark:text-[#A1A1AA] truncate">
                              File gốc: {issue.sourceFile}
                            </p>
                          )}
                          <p className="text-[11px] text-amber-800 dark:text-amber-300">{issue.reason}</p>
                        </div>
                        {onOpenTestForEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose?.();
                              onOpenTestForEdit(test);
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                          >
                            <Edit className="w-3 h-3" /> Mở sửa
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {importHistory.length === 0 ? (
                <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                  Chưa có đợt nhập hàng loạt nào được lưu.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {importHistory.map(entry => {
                    const warnCount = (entry.warningItems?.length || 0) + (entry.generalWarnings?.length || 0);
                    return (
                      <div
                        key={entry.id}
                        className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                              {entry.summaryLabel || (entry.mode === 'task1' ? 'Writing Task 1' : 'Writing Task 2')}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-semibold tabular-nums">
                              +{entry.totalSaved} đề
                            </span>
                            {warnCount > 0 ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums">
                                <AlertTriangle className="w-3 h-3 shrink-0" /> {warnCount} cảnh báo
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-medium inline-flex items-center gap-1">
                                <Check className="w-3 h-3 shrink-0" /> Sạch lỗi
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                            <span className="tabular-nums">{new Date(entry.createdAt).toLocaleString('vi-VN')}</span>
                            <button
                              type="button"
                              onClick={() => setImportHistory(deleteBulkWritingImportHistoryEntry(entry.id))}
                              className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                              title="Xóa mục lịch sử này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {(entry.warningItems || []).length > 0 && (
                          <div className="space-y-1.5">
                            {entry.warningItems.map((wi, idx) => {
                              const liveTest = liveTestById.get(wi.testId);
                              const alreadyFixed = liveTest && !liveTest.importWarning && !liveTest.needsImportReview;
                              return (
                                <div
                                  key={`${wi.testId || idx}`}
                                  className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md border text-xs ${
                                    alreadyFixed
                                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/50'
                                      : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate inline-flex items-center gap-1.5">
                                      {alreadyFixed ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                      ) : (
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                      )}
                                      <span className="truncate">
                                        {alreadyFixed ? 'Đã sửa: ' : ''}
                                        {wi.sourceLabel}
                                        {wi.title && wi.title !== wi.sourceLabel ? ` → ${wi.title}` : ''}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-amber-800 dark:text-amber-300">{wi.reason}</p>
                                  </div>
                                  {liveTest && onOpenTestForEdit && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose?.();
                                        onOpenTestForEdit(liveTest);
                                      }}
                                      className="px-2.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                                    >
                                      <Edit className="w-3 h-3" /> {alreadyFixed ? 'Xem lại' : 'Mở sửa'}
                                    </button>
                                  )}
                                  {!liveTest && (
                                    <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] italic">Đã xóa đề</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {(entry.generalWarnings || []).length > 0 && (
                          <ul className="list-disc pl-5 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                            {entry.generalWarnings.map((gw, i) => (
                              <li key={i}>{gw}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* MODE R: DAILY READING (MULTI-PASSAGE DOCX / PDF -> AI)     */}
          {/* ========================================================== */}
          {mode === 'reading' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/25 p-3.5 flex items-start gap-2.5 text-xs text-[#0F172A] dark:text-[#E4E4E7]">
                <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Tự tách nhiều bài đọc (R1–R16…) từ 1 file Word (.docx) hoặc PDF
                  </p>
                  <p className="text-[#475569] dark:text-[#A1A1AA]">
                    Hỗ trợ tách tự động các bài đọc gộp chung, giữ nguyên bảng (Table Completion), Flow-chart, List of Headings và ảnh Diagram Labelling. File đáp án có thể bỏ qua — sau khi đăng bạn có thể vào từng đề điền Answer Key sau. Lưu vào{' '}
                    <span className="font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                      {activeDestFolder?.pathLabel || 'Daily Reading'}
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#3F3F46] bg-[#F8FAFC] dark:bg-[#09090B] p-5 text-center space-y-2.5">
                <div className="w-10 h-10 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-[#0369A1] dark:text-[#38BDF8] flex items-center justify-center mx-auto">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    Chọn file đề Reading (.docx hoặc .pdf)
                  </p>
                  <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                    Có thể chọn 1 file gộp 16+ bài (vd: <code>SUPERHOMEWORK_11.docx</code> hoặc PDF 66 trang) hoặc nhiều file lẻ cùng lúc.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <label className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Chọn Đề Reading (.docx / .pdf)</span>
                    <input
                      type="file"
                      data-testid="bulk-reading-file-input"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      multiple
                      disabled={running || saving}
                      onChange={handleSelectReadingFiles}
                      className="hidden"
                    />
                  </label>
                  {rFiles.length > 0 && (
                    <button
                      type="button"
                      disabled={running || saving}
                      onClick={() => setRFiles([])}
                      className="px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                    >
                      Xóa ({rFiles.length})
                    </button>
                  )}
                </div>
              </div>

              {rFiles.length > 0 && (
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Danh sách file chờ AI tách &amp; trích xuất ({rFiles.length} file)
                    </span>
                    <button
                      type="button"
                      data-testid="run-bulk-reading-ai-btn"
                      disabled={running || saving}
                      onClick={handleRunReadingAi}
                      className="px-4 py-2 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 disabled:opacity-45 text-white dark:text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>AI Tách &amp; Trích Xuất ({rFiles.length} file)</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                    {rFiles.map((file, idx) => (
                      <div
                        key={`${file.name}_${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs"
                      >
                        <span className="truncate font-medium text-[#0F172A] dark:text-[#FAFAFA]">
                          {idx + 1}. {file.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] tabular-nums">
                            {formatBytes(file.size)}
                          </span>
                          <button
                            type="button"
                            disabled={running || saving}
                            onClick={() => setRFiles(prev => prev.filter((_, i) => i !== idx))}
                            className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                            title="Gỡ file này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {rDrafts.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      <span>
                        Kết quả AI trích xuất: {rDrafts.length} đề Reading (đang chọn {selectedRCount})
                      </span>
                      {usedModelLabel && (
                        <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 text-[11px] font-medium">
                          {usedModelLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRDrafts(prev =>
                            prev.map(d => ({ ...d, selected: selectedRCount < rDrafts.length }))
                          )
                        }
                        className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-[11px] font-semibold text-[#334155] dark:text-[#D4D4D8]"
                      >
                        {selectedRCount < rDrafts.length ? 'Chọn tất cả' : 'Bỏ chọn tất cả'}
                      </button>
                      <button
                        type="button"
                        disabled={running || saving}
                        onClick={() => {
                          setRDrafts([]);
                          setRDraftsRestoredFromCache(false);
                          saveCachedReadingDrafts([]);
                        }}
                        className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-[#18181B] text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        Xóa bản nháp
                      </button>
                    </div>
                  </div>

                  {rDraftsRestoredFromCache && rFiles.length === 0 && (
                    <div className="rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Đang hiển thị <strong>bản nháp lưu tạm từ lần trước</strong>. Hãy bấm <strong>“Xóa bản nháp”</strong> nếu muốn tải file mới và tách lại từ đầu!
                      </span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {paginatedR.pageItems.map(draft => (
                      <div
                        key={draft.id}
                        className={`rounded-lg border p-3.5 space-y-2 transition-colors ${
                          draft.selected !== false
                            ? 'bg-white dark:bg-[#18181B] border-[#CBD5E1] dark:border-[#3F3F46]'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] opacity-60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="checkbox"
                            checked={draft.selected !== false}
                            onChange={e =>
                              setRDrafts(prev =>
                                prev.map(x => (x.id === draft.id ? { ...x, selected: e.target.checked } : x))
                              )
                            }
                            className="w-4 h-4 rounded accent-[#0369A1] shrink-0"
                          />
                          <input
                            type="text"
                            value={draft.title}
                            onChange={e =>
                              setRDrafts(prev =>
                                prev.map(x => (x.id === draft.id ? { ...x, title: e.target.value } : x))
                              )
                            }
                            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                          />
                          <div className="flex items-center gap-1.5 text-xs shrink-0">
                            <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">Thời lượng:</span>
                            <input
                              type="number"
                              min={5}
                              max={90}
                              value={draft.durationMinutes || 20}
                              onChange={e =>
                                setRDrafts(prev =>
                                  prev.map(x =>
                                    x.id === draft.id
                                      ? { ...x, durationMinutes: Math.max(5, Number(e.target.value) || 20) }
                                      : x
                                  )
                                )
                              }
                              className="w-16 px-2 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-center tabular-nums"
                            />
                            <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">phút</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setRDrafts(prev => prev.filter(x => x.id !== draft.id))}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                            title="Xóa bản nháp này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 font-semibold tabular-nums">
                            {draft.passageCount || draft.passages?.length || 1} Passage
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-[#334155] dark:text-[#E4E4E7] border border-[#CBD5E1] dark:border-[#3F3F46] font-semibold tabular-nums">
                            {draft.questionCount || 0} câu hỏi
                          </span>
                          {draft.filledAnswers > 0 && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-semibold tabular-nums">
                              Đáp án sẵn: {draft.filledAnswers}/{draft.questionCount || 0}
                            </span>
                          )}
                          {draft.diagramCount > 0 && (
                            <span className="px-2 py-0.5 rounded bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/50 font-medium">
                              Có hình sơ đồ ({draft.diagramCount})
                            </span>
                          )}
                          <span className="text-[#64748B] dark:text-[#A1A1AA] truncate">
                            Nguồn: {draft.sourceLabel}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {rDrafts.length > 10 && (
                    <ListPaginationBar
                      currentPage={paginatedR.safePage}
                      totalItems={rDrafts.length}
                      pageSize={10}
                      onPageChange={setRPage}
                      itemLabel="bài đọc Reading"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* MODE 0: DAILY LISTENING (BULK PDF -> AI, AUDIO OPTIONAL)   */}
          {/* ========================================================== */}
          {mode === 'listening' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/25 p-3.5 flex items-start gap-2.5 text-xs text-[#0F172A] dark:text-[#E4E4E7]">
                <Headphones className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Tách đề tự động · Khớp Đáp Án · Gắn nhanh Audio MP3 ngay tại đây (không bắt buộc)
                  </p>
                  <p className="text-[#475569] dark:text-[#A1A1AA]">
                    Hỗ trợ <strong>Word (.docx)</strong> và <strong>PDF</strong> (tự tách nhiều đề gộp chung, giữ ảnh Map/Diagram), khớp <strong>File Đáp Án</strong> (báo rõ số câu <code>X/40</code>) và gắn nhiều file <strong>Audio MP3</strong> tự động theo tên/thứ tự trước khi đăng vào{' '}
                    <span className="font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                      {activeDestFolder?.pathLabel || 'Daily Listening'}
                    </span>
                    .
                  </p>
                </div>
              </div>

              {/* 3-Column Upload Area: Exam Files (.docx/.pdf) + Optional Answer Key Files + Optional Audio MP3 */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* 1: Exam Files */}
                <div className="lg:col-span-5 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#3F3F46] bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 text-center space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="w-9 h-9 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-[#0369A1] dark:text-[#38BDF8] flex items-center justify-center mx-auto">
                      <Headphones className="w-4 h-4" />
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      1. File Đề Listening (.docx / .pdf)
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                      Tự tách nhiều đề gộp chung &amp; giữ ảnh Map/Diagram.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    <label className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Chọn Đề Word / PDF</span>
                      <input
                        type="file"
                        data-testid="bulk-listening-pdf-input"
                        accept=".pdf,.docx,.xlsx,.csv,.mp3,.wav,.m4a,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,audio/*"
                        multiple
                        disabled={running || saving}
                        onChange={handleSelectListeningPdfs}
                        className="hidden"
                      />
                    </label>
                    {lPdfFiles.length > 0 && (
                      <button
                        type="button"
                        disabled={running || saving}
                        onClick={() => setLPdfFiles([])}
                        className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      >
                        Xóa ({lPdfFiles.length})
                      </button>
                    )}
                  </div>
                </div>

                {/* 2: Optional Answer Key Files */}
                <div className="lg:col-span-4 rounded-lg border border-dashed border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/40 dark:bg-emerald-950/15 p-3.5 text-center space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      2. File Đáp Án (Tùy chọn)
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                      Word, PDF, Excel, CSV hoặc Ảnh — tự khớp đủ 40 câu.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    <label className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Chọn Đáp Án</span>
                      <input
                        type="file"
                        data-testid="bulk-listening-answerkey-input"
                        accept=".docx,.pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,image/*"
                        multiple
                        disabled={running || saving}
                        onChange={handleSelectListeningAnswerKeyFiles}
                        className="hidden"
                      />
                    </label>
                    {lAnswerKeyFiles.length > 0 && (
                      <button
                        type="button"
                        disabled={running || saving}
                        onClick={() => setLAnswerKeyFiles([])}
                        className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      >
                        Xóa ({lAnswerKeyFiles.length})
                      </button>
                    )}
                  </div>
                </div>

                {/* 3: Optional Audio MP3 Files (Auto-match by name/order) */}
                <div className="lg:col-span-3 rounded-lg border border-dashed border-violet-300 dark:border-violet-700/60 bg-violet-50/40 dark:bg-violet-950/15 p-3.5 text-center space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="w-9 h-9 rounded-lg bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center mx-auto">
                      <Music className="w-4 h-4" />
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      3. File Audio (Tùy chọn)
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                      Chọn nhiều MP3/WAV/M4A — tự khớp vào từng đề.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    <label className="px-3 py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                      {uploadingAudioDraftId === 'bulk' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{lDrafts.length > 0 ? 'Gắn Nhiều Audio' : 'Chọn Audio'}</span>
                      <input
                        type="file"
                        data-testid="bulk-listening-audio-input"
                        accept="audio/*,.mp3,.wav,.m4a,.ogg"
                        multiple
                        disabled={running || saving || Boolean(uploadingAudioDraftId)}
                        onChange={handleSelectListeningAudioFiles}
                        className="hidden"
                      />
                    </label>
                    {lAudioFiles.length > 0 && (
                      <button
                        type="button"
                        disabled={running || saving || Boolean(uploadingAudioDraftId)}
                        onClick={() => setLAudioFiles([])}
                        className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      >
                        Xóa ({lAudioFiles.length})
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Queued Audio Files (when chosen before running AI) */}
              {lAudioFiles.length > 0 && (
                <div className="rounded-lg border border-violet-200 dark:border-violet-800/60 bg-violet-50/40 dark:bg-violet-950/20 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-violet-900 dark:text-violet-200 inline-flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      File Audio chờ gắn tự động ({lAudioFiles.length} file) — sẽ tải lên R2 &amp; khớp theo tên đề
                    </span>
                    {lDrafts.length > 0 && (
                      <button
                        type="button"
                        disabled={running || saving || Boolean(uploadingAudioDraftId)}
                        onClick={async () => {
                          setUploadingAudioDraftId('bulk');
                          try {
                            const res = await applyAudioFilesToListeningDraftsList(lAudioFiles, lDrafts);
                            setLDrafts(res.drafts);
                            saveCachedListeningDrafts(res.drafts);
                            if (res.errors.length > 0) setWarnings(prev => [...prev, ...res.errors]);
                            if (res.uploadedCount > 0) setLAudioFiles([]);
                            showToast?.(`Đã tải & gắn ${res.matchedCount} file Audio vào bản nháp!`, 'success');
                          } finally {
                            setUploadingAudioDraftId('');
                          }
                        }}
                        className="px-3 py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {uploadingAudioDraftId === 'bulk' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                        <span>Tải &amp; Gắn Ngay Vào {lDrafts.length} Đề</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lAudioFiles.map((file, idx) => (
                      <span
                        key={`${file.name}_${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-violet-200 dark:border-violet-800/60 text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA]"
                      >
                        <span className="truncate max-w-[240px]">{file.name}</span>
                        <span className="text-[10px] text-[#64748B] tabular-nums">{formatBytes(file.size)}</span>
                        <button
                          type="button"
                          disabled={running || saving || Boolean(uploadingAudioDraftId)}
                          onClick={() => setLAudioFiles(prev => prev.filter((_, i) => i !== idx))}
                          className="text-[#64748B] hover:text-rose-600"
                          title="Gỡ file audio"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Listening Answer Key Files List */}
              {lAnswerKeyFiles.length > 0 && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      File Đáp Án đính kèm ({lAnswerKeyFiles.length} file) — sẽ tự khớp vào các đề
                    </span>
                    {lDrafts.length > 0 && (
                      <button
                        type="button"
                        data-testid="apply-listening-answerkey-now-btn"
                        disabled={running || saving}
                        onClick={handleApplyListeningAnswerKeysNow}
                        className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                        <span>Khớp Đáp Án Ngay Vào {lDrafts.length} Bản Nháp</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lAnswerKeyFiles.map((file, idx) => (
                      <span
                        key={`${file.name}_${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-emerald-200 dark:border-emerald-800/60 text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA]"
                      >
                        <span className="truncate max-w-[240px]">{file.name}</span>
                        <span className="text-[10px] text-[#64748B] tabular-nums">{formatBytes(file.size)}</span>
                        <button
                          type="button"
                          disabled={running || saving}
                          onClick={() => setLAnswerKeyFiles(prev => prev.filter((_, i) => i !== idx))}
                          className="text-[#64748B] hover:text-rose-600"
                          title="Gỡ file đáp án"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Listening Exam Files queue */}
              {lPdfFiles.length > 0 && (
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Danh sách file đề chờ AI tách &amp; trích xuất ({lPdfFiles.length} file)
                    </span>
                    <button
                      type="button"
                      data-testid="run-bulk-listening-ai-btn"
                      disabled={running || saving || Boolean(uploadingAudioDraftId)}
                      onClick={handleRunListeningAi}
                      className="px-4 py-2 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 disabled:opacity-45 text-white dark:text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>
                        AI Tách &amp; Trích Xuất ({lPdfFiles.length} file
                        {lAnswerKeyFiles.length > 0 ? ' + Đáp án' : ''}
                        {lAudioFiles.length > 0 ? ' + Audio' : ''})
                      </span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                    {lPdfFiles.map((file, idx) => (
                      <div
                        key={`${file.name}_${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs"
                      >
                        <span className="truncate font-medium text-[#0F172A] dark:text-[#FAFAFA]">
                          {idx + 1}. {file.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] tabular-nums">
                            {formatBytes(file.size)}
                          </span>
                          <button
                            type="button"
                            disabled={running || saving}
                            onClick={() => setLPdfFiles(prev => prev.filter((_, i) => i !== idx))}
                            className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                            title="Gỡ file này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Extracted Listening Drafts Review List */}
              {lDrafts.length > 0 && (() => {
                const draftStatsList = lDrafts.map(d => getListeningDraftAnswerStats(d));
                const totalFilledAnswers = draftStatsList.reduce((s, x) => s + x.filledSlots, 0);
                const totalAllSlots = draftStatsList.reduce((s, x) => s + x.totalSlots, 0);
                const audioReadyCount = draftStatsList.filter(x => x.hasAudio).length;
                return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      <span>
                        Kết quả AI trích xuất: {lDrafts.length} đề Listening (đang chọn {selectedLCount})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold tabular-nums ${
                          totalAllSlots > 0 && totalFilledAnswers >= totalAllSlots
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                            : totalFilledAnswers > 0
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                        }`}
                      >
                        Đáp án: {totalFilledAnswers}/{totalAllSlots || lDrafts.length * 40} câu
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold tabular-nums ${
                          audioReadyCount === lDrafts.length
                            ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60'
                            : 'bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#D4D4D8] border-[#CBD5E1] dark:border-[#3F3F46]'
                        }`}
                      >
                        Audio: {audioReadyCount}/{lDrafts.length} đề
                      </span>
                      {usedModelLabel && (
                        <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 text-[11px] font-medium">
                          {usedModelLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-2.5 py-1 rounded-md border border-violet-300 dark:border-violet-700/60 bg-violet-50 dark:bg-violet-950/40 hover:bg-violet-100 dark:hover:bg-violet-950/60 text-[11px] font-semibold text-violet-700 dark:text-violet-300 inline-flex items-center gap-1 cursor-pointer transition-colors">
                        {uploadingAudioDraftId === 'bulk' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Music className="w-3 h-3" />
                        )}
                        <span>Gắn nhanh nhiều MP3</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.m4a,.ogg"
                          multiple
                          disabled={running || saving || Boolean(uploadingAudioDraftId)}
                          onChange={handleSelectListeningAudioFiles}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setLDrafts(prev =>
                            prev.map(d => ({ ...d, selected: selectedLCount < lDrafts.length }))
                          )
                        }
                        className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-[11px] font-semibold text-[#334155] dark:text-[#D4D4D8]"
                      >
                        {selectedLCount < lDrafts.length ? 'Chọn tất cả' : 'Bỏ chọn tất cả'}
                      </button>
                      <button
                        type="button"
                        disabled={running || saving}
                        onClick={() => {
                          setLDrafts([]);
                          setLDraftsRestoredFromCache(false);
                          saveCachedListeningDrafts([]);
                        }}
                        className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-[#18181B] text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        Xóa bản nháp
                      </button>
                    </div>
                  </div>

                  {lDraftsRestoredFromCache && lPdfFiles.length === 0 && (
                    <div className="rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Đang hiển thị <strong>bản nháp lưu tạm từ lần trước</strong> (chưa phải kết quả quét mới). Hãy bấm <strong>“Xóa bản nháp”</strong> rồi chọn lại file đề PDF (vd: <code>L4.pdf</code>) vào <strong>Ô 1</strong> để AI tách lại từ đầu!
                      </span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {paginatedL.pageItems.map(draft => {
                      const stats = getListeningDraftAnswerStats(draft);
                      const targetSlots = stats.totalSlots || draft.questionCount || 40;
                      const isUploadingThisAudio = uploadingAudioDraftId === draft.id;
                      const answersComplete = targetSlots > 0 && stats.filledSlots >= targetSlots;
                      const answersPartial = stats.filledSlots > 0 && stats.filledSlots < targetSlots;
                      return (
                      <div
                        key={draft.id}
                        className={`rounded-lg border p-3.5 space-y-2.5 transition-colors ${
                          draft.selected !== false
                            ? 'bg-white dark:bg-[#18181B] border-[#CBD5E1] dark:border-[#3F3F46]'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] opacity-60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="checkbox"
                            checked={draft.selected !== false}
                            onChange={e =>
                              setLDrafts(prev =>
                                prev.map(x => (x.id === draft.id ? { ...x, selected: e.target.checked } : x))
                              )
                            }
                            className="w-4 h-4 rounded accent-[#0369A1] shrink-0"
                          />
                          <input
                            type="text"
                            value={draft.title}
                            onChange={e =>
                              setLDrafts(prev =>
                                prev.map(x => (x.id === draft.id ? { ...x, title: e.target.value } : x))
                              )
                            }
                            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                          />
                          <div className="flex items-center gap-1.5 text-xs shrink-0">
                            <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">Thời lượng:</span>
                            <input
                              type="number"
                              min={5}
                              max={90}
                              value={draft.durationMinutes || 30}
                              onChange={e =>
                                setLDrafts(prev =>
                                  prev.map(x =>
                                    x.id === draft.id
                                      ? { ...x, durationMinutes: Math.max(5, Number(e.target.value) || 30) }
                                      : x
                                  )
                                )
                              }
                              className="w-16 px-2 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-center tabular-nums"
                            />
                            <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">phút</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLDrafts(prev => prev.filter(x => x.id !== draft.id))}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                            title="Xóa đề này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 font-semibold tabular-nums">
                            {draft.partCount || draft.parts?.length || 0} Part
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-[#334155] dark:text-[#E4E4E7] border border-[#CBD5E1] dark:border-[#3F3F46] font-semibold tabular-nums">
                            {targetSlots} câu hỏi
                          </span>
                          {/* ALWAYS-visible Answer Key count badge (X/40) */}
                          <span
                            data-testid={`bulk-listening-answer-count-${draft.id}`}
                            title={draft.matchedKeySourceTitle ? `Khớp đáp án từ: ${draft.matchedKeySourceTitle}` : 'Số câu đã có đáp án'}
                            className={`px-2 py-0.5 rounded border font-semibold inline-flex items-center gap-1 tabular-nums ${
                              answersComplete
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700/60'
                                : answersPartial
                                ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700/60'
                                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                            }`}
                          >
                            {answersComplete ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            <span>
                              Đáp án: {stats.filledSlots}/{targetSlots}
                            </span>
                          </span>
                          {draft.hasTranscript && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50 font-medium">
                              Có Transcript
                            </span>
                          )}
                          {draft.mapCount > 0 && (
                            <span className="px-2 py-0.5 rounded bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/50 font-medium">
                              {draft.mapCount} hình Map
                            </span>
                          )}
                          <span className="text-[#64748B] dark:text-[#A1A1AA] truncate">
                            Nguồn: {draft.sourceLabel}
                          </span>
                        </div>

                        {/* Inline Audio Attachment Row for this Listening Draft */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]/70 dark:border-[#27272A]/80">
                          {stats.hasAudio ? (
                            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                              <span className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-semibold inline-flex items-center gap-1.5 max-w-[260px]">
                                <Volume2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span className="truncate">{stats.audioFileName || 'Audio đã gắn'}</span>
                              </span>
                              <audio
                                controls
                                preload="none"
                                src={stats.audioUrl}
                                className="h-7 max-w-[240px]"
                              />
                            </div>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[11px] font-medium inline-flex items-center gap-1">
                              <VolumeX className="w-3 h-3" /> Chưa gắn Audio (có thể gắn ngay bên phải hoặc thêm sau)
                            </span>
                          )}

                          <div className="flex items-center gap-1.5 shrink-0">
                            <label
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                                stats.hasAudio
                                  ? 'bg-white dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#CBD5E1] dark:border-[#3F3F46] hover:border-violet-500'
                                  : 'bg-violet-600 hover:bg-violet-700 text-white border-violet-600'
                              }`}
                            >
                              {isUploadingThisAudio ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Music className="w-3 h-3" />
                              )}
                              <span>
                                {isUploadingThisAudio
                                  ? 'Đang tải...'
                                  : stats.hasAudio
                                  ? 'Đổi Audio'
                                  : 'Gắn Audio (.mp3)'}
                              </span>
                              <input
                                type="file"
                                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                                disabled={running || saving || Boolean(uploadingAudioDraftId)}
                                onChange={e => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) handleAttachSingleDraftAudio(draft.id, f);
                                }}
                                className="hidden"
                              />
                            </label>
                            {stats.hasAudio && (
                              <button
                                type="button"
                                disabled={running || saving || Boolean(uploadingAudioDraftId)}
                                onClick={() => handleRemoveSingleDraftAudio(draft.id)}
                                className="p-1 rounded-md border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                title="Gỡ file Audio này"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {lDrafts.length > 10 && (
                    <ListPaginationBar
                      currentPage={paginatedL.safePage}
                      totalItems={lDrafts.length}
                      pageSize={10}
                      onPageChange={setLPage}
                      itemLabel="đề Listening"
                    />
                  )}
                </div>
                );
              })()}
            </div>
          )}

          {/* ========================================================== */}
          {/* MODE 1: WRITING TASK 1 (BULK IMAGES / PDF PER FOLDER)      */}
          {/* ========================================================== */}
          {mode === 'task1' && (
            <div className="space-y-4">
              {/* Step 1: Target Folder Selection (Map / Process / Dynamic / Static) */}
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <Folder className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                    1. Thư mục nhận đề Task 1:
                  </span>
                  <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                    Đích:{' '}
                    <b className="font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                      {t1SubCategory === 'auto'
                        ? 'AI Tự nhận diện (Map/Process/Dynamic/Static)'
                        : getDailySubCategoryLabel(t1SubCategory)}
                    </b>
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {DAILY_WRITING_T1_SUBCATEGORIES.map(sub => {
                    const active = t1SubCategory === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={`bulk-w1-target-folder-${sub.id}`}
                        onClick={() => handleSelectT1FolderPill(sub.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                            : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5" />
                        <span>Thư mục {sub.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    data-testid="bulk-w1-target-folder-auto"
                    onClick={() => handleSelectT1FolderPill('auto')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                      t1SubCategory === 'auto'
                        ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#0F172A] dark:border-[#FAFAFA]'
                        : 'bg-white dark:bg-[#18181B] text-[#0369A1] dark:text-[#38BDF8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                    }`}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Để AI Tự Chia Thư Mục</span>
                  </button>
                </div>
              </div>

              {/* Step 2: Drop Word (.docx), Google Drive .ZIP, Folder, Images or PDF */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                <div className="lg:col-span-8 flex flex-col gap-2.5">
                  <label className="flex-1 cursor-pointer rounded-lg border border-dashed border-[#0369A1]/60 dark:border-[#38BDF8]/50 bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] p-5 flex flex-col items-center justify-center text-center gap-2 transition-colors">
                    {t1Unpacking ? (
                      <Loader2 className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8] animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
                    )}
                    <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Chọn file Word (.docx), .ZIP Google Drive, Hình ảnh hoặc PDF Task 1
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-xl leading-relaxed">
                      Hỗ trợ .docx, .zip Google Drive, hình ảnh hoặc PDF. Tự tách đề &amp; ảnh vào 4 thư mục Map / Process / Dynamic / Static.
                    </p>
                    <input
                      type="file"
                      data-testid="bulk-w1-file-input"
                      accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.zip,application/zip,application/x-zip-compressed,image/*,.pdf,application/pdf"
                      multiple
                      onChange={handleSelectTask1Files}
                      className="hidden"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={running || saving || t1Unpacking}
                      onClick={() => t1FolderInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <FolderOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                      <span>Hoặc chọn nguyên thư mục từ máy tính</span>
                    </button>
                    <input
                      ref={t1FolderInputRef}
                      type="file"
                      data-testid="bulk-w1-folder-input"
                      webkitdirectory=""
                      directory=""
                      multiple
                      onChange={handleSelectTask1Files}
                      className="hidden"
                    />
                    {t1DetectedFolders.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-xs font-medium">
                        <Zap className="w-3.5 h-3.5" />
                        Tự nhận diện thư mục: {t1DetectedFolders.map(id => getDailySubCategoryLabel(id) || id).join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 text-xs">
                    <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                      Đã nạp chờ xử lý:{' '}
                      <span className="text-[#0369A1] dark:text-[#38BDF8]">
                        {t1DocxItems.length} Word (.docx)
                      </span>{' '}
                      + {t1Images.length} hình + {t1PdfFiles.length} PDF
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                      • Thời gian mặc định: <b>20 phút / bài</b>
                      <br />• Chế độ: <b>Công khai · Làm lại nhiều lần</b>
                      <br />• File Word (.docx) tự tách đề bài &amp; ảnh biểu đồ gốc.
                    </p>
                    {t1DocxItems.length > 0 && (
                      <label className="flex items-start gap-2 pt-1 text-[11px] font-medium text-[#334155] dark:text-[#D4D4D8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={t1UseAiForDocx}
                          onChange={e => setT1UseAiForDocx(e.target.checked)}
                          className="w-3.5 h-3.5 mt-0.5 rounded accent-[#0369A1]"
                        />
                        <span>
                          Dùng AI chuẩn hóa Tên Cụm Danh Từ cho file Word (bỏ chọn để nhập tức thì)
                        </span>
                      </label>
                    )}
                  </div>

                  <div className="space-y-2">
                    {(t1DocxItems.length > 0 || t1Images.length > 0 || t1PdfFiles.length > 0) && !running && (
                      <button
                        type="button"
                        onClick={() => {
                          setT1DocxItems([]);
                          setT1Images([]);
                          setT1PdfFiles([]);
                          setT1DetectedFolders([]);
                        }}
                        className="w-full py-1.5 px-3 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      >
                        Xóa danh sách file đang chọn
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="run-bulk-w1-ai-btn"
                      disabled={
                        running ||
                        saving ||
                        t1Unpacking ||
                        (t1DocxItems.length === 0 && t1Images.length === 0 && t1PdfFiles.length === 0)
                      }
                      onClick={handleRunTask1Ai}
                      className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      {running || t1Unpacking ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{t1Unpacking ? 'Đang giải nén file...' : 'Đang soạn hàng loạt đề Task 1...'}</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4" />
                          <span>Soạn Hàng Loạt Đề Task 1</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Queued Files Strip */}
              {(t1DocxItems.length > 0 || t1Images.length > 0 || t1PdfFiles.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 max-h-32 overflow-y-auto p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                  {t1DocxItems.map((doc, idx) => (
                    <span
                      key={doc.id}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium"
                    >
                      {doc.primaryImageUrl ? (
                        <img
                          src={doc.primaryImageUrl}
                          alt={doc.fileName}
                          className="w-6 h-6 rounded object-cover border border-[#E2E8F0] dark:border-[#27272A]"
                        />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      )}
                      {doc.matchedFromFolder && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] text-[10px] font-semibold">
                          {getDailySubCategoryLabel(doc.inferredSubCategory) || doc.inferredSubCategory}
                        </span>
                      )}
                      <span className="max-w-[150px] truncate">#{idx + 1} {doc.fileName}</span>
                      <button
                        type="button"
                        onClick={() => setT1DocxItems(prev => prev.filter(x => x.id !== doc.id))}
                        className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                  {t1PdfFiles.map((pdf, idx) => (
                    <span
                      key={`${pdf.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      <span className="max-w-[180px] truncate">{pdf.name}</span>
                      <span className="text-[10px] text-[#64748B] dark:text-[#A1A1AA]">({formatBytes(pdf.size)})</span>
                      <button
                        type="button"
                        onClick={() => setT1PdfFiles(prev => prev.filter((_, i) => i !== idx))}
                        className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                  {t1Images.map((img, idx) => (
                    <span
                      key={img.id}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium"
                    >
                      <img src={img.dataUrl} alt={img.name} className="w-6 h-6 rounded object-cover border border-[#E2E8F0] dark:border-[#27272A]" />
                      <span className="max-w-[130px] truncate">#{idx + 1} {img.name}</span>
                      <button
                        type="button"
                        onClick={() => setT1Images(prev => prev.filter(x => x.id !== img.id))}
                        className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Task 1 AI Draft Preview Cards */}
              {t1Drafts.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-[#27272A]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Đã soạn {t1Drafts.length} đề Task 1 (Đã chọn {selectedT1Count}/{t1Drafts.length})
                      </span>
                      {usedModelLabel && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-mono text-[#475569] dark:text-[#A1A1AA]">
                          {usedModelLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      {t1WarningCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setT1OnlyWarnings(prev => !prev);
                            setT1Page(1);
                          }}
                          className={`px-2.5 py-1 rounded-md font-semibold border inline-flex items-center gap-1 transition-colors ${
                            t1OnlyWarnings
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-100'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>
                            {t1OnlyWarnings ? `Đang lọc ${t1WarningCount} đề lỗi (Xem hết)` : `Chỉ xem ${t1WarningCount} đề có cảnh báo`}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setT1Drafts(prev => prev.map(d => ({ ...d, selected: true })))}
                        className="font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                      >
                        Chọn tất cả
                      </button>
                      <span className="text-[#CBD5E1] dark:text-zinc-700">|</span>
                      <button
                        type="button"
                        onClick={() => setT1Drafts(prev => prev.map(d => ({ ...d, selected: false })))}
                        className="font-semibold text-[#475569] dark:text-[#A1A1AA] hover:underline"
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  </div>

                  {visibleT1Drafts.length > 8 && (
                    <ListPaginationBar
                      currentPage={paginatedT1.safePage}
                      totalItems={visibleT1Drafts.length}
                      pageSize={8}
                      onPageChange={setT1Page}
                      itemLabel="đề Task 1"
                    />
                  )}

                  <div className="space-y-3">
                    {paginatedT1.pageItems.map((draft, idxOnPage) => {
                      const globalIdx = paginatedT1.startIdx + idxOnPage;
                      return (
                        <div
                          key={draft.id}
                          data-testid={`bulk-w1-draft-card-${globalIdx}`}
                          className={`rounded-lg border p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3.5 transition-colors ${
                            draft.selected === false
                              ? 'bg-[#F8FAFC] dark:bg-[#09090B]/50 border-[#E2E8F0] dark:border-[#27272A] opacity-60'
                              : draft.importWarning
                              ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-400 dark:border-amber-600/70'
                              : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A]'
                          }`}
                        >
                          {draft.importWarning && (
                            <div className="md:col-span-12 px-3 py-1.5 rounded-md bg-amber-100/90 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 text-[11px] font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Cần kiểm tra lại ({draft.sourceLabel}): {draft.importWarning}</span>
                            </div>
                          )}
                          <div className="md:col-span-4 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draft.selected !== false}
                                  onChange={e =>
                                    setT1Drafts(prev =>
                                      prev.map(x => (x.id === draft.id ? { ...x, selected: e.target.checked } : x))
                                    )
                                  }
                                  className="w-4 h-4 rounded accent-[#0369A1]"
                                />
                                <span>Đề #{globalIdx + 1}</span>
                              </label>
                              <span className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate max-w-[160px]">{draft.sourceLabel}</span>
                            </div>

                            <div className="h-36 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] flex items-center justify-center p-1.5 overflow-hidden">
                              {draft.imageUrl ? (
                                <img
                                  src={draft.imageUrl}
                                  alt={draft.title}
                                  className="max-h-full max-w-full object-contain"
                                />
                              ) : (
                                <div className="text-center px-3 space-y-1 text-[#64748B] dark:text-[#A1A1AA]">
                                  <ImageIcon className="w-5 h-5 mx-auto opacity-60" />
                                  <p className="text-[11px] font-medium">Chưa có ảnh biểu đồ trong file Word</p>
                                </div>
                              )}
                            </div>

                            {draft.croppedImageUrl && draft.fullImageUrl && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setT1Drafts(prev =>
                                      prev.map(x =>
                                        x.id === draft.id
                                          ? { ...x, imageUrl: x.croppedImageUrl, usingCropped: true }
                                          : x
                                      )
                                    )
                                  }
                                  className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold border transition-colors ${
                                    draft.usingCropped
                                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                                  }`}
                                >
                                  Ảnh cắt biểu đồ
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setT1Drafts(prev =>
                                      prev.map(x =>
                                        x.id === draft.id
                                          ? { ...x, imageUrl: x.fullImageUrl, usingCropped: false }
                                          : x
                                      )
                                    )
                                  }
                                  className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold border transition-colors ${
                                    !draft.usingCropped
                                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                                  }`}
                                >
                                  Ảnh gốc
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="md:col-span-8 space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <div className="sm:col-span-8">
                                <label className="block text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA] mb-0.5">
                                  Tên bài (Cụm danh từ):
                                </label>
                                <input
                                  type="text"
                                  value={draft.title}
                                  onChange={e =>
                                    setT1Drafts(prev =>
                                      prev.map(x => (x.id === draft.id ? { ...x, title: e.target.value } : x))
                                    )
                                  }
                                  className="w-full px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                                />
                              </div>

                              <div className="sm:col-span-4">
                                <label className="block text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA] mb-0.5">
                                  Thư mục Task 1:
                                </label>
                                <select
                                  value={draft.dailySubCategory}
                                  onChange={e =>
                                    setT1Drafts(prev =>
                                      prev.map(x =>
                                        x.id === draft.id ? { ...x, dailySubCategory: e.target.value } : x
                                      )
                                    )
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                                >
                                  {DAILY_WRITING_T1_SUBCATEGORIES.map(s => (
                                    <option key={s.id} value={s.id}>
                                      {s.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA] mb-0.5">
                                Câu hỏi đề bài Writing Task 1 (Tối thiểu 150 từ · 20 phút):
                              </label>
                              <textarea
                                rows={3}
                                value={draft.prompt}
                                onChange={e =>
                                  setT1Drafts(prev =>
                                    prev.map(x => (x.id === draft.id ? { ...x, prompt: e.target.value } : x))
                                  )
                                }
                                className="w-full px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed"
                              />
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                              <span>Công khai · 20 phút · Làm lại nhiều lần</span>
                              <button
                                type="button"
                                onClick={() => setT1Drafts(prev => prev.filter(x => x.id !== draft.id))}
                                className="text-rose-700 dark:text-rose-400 font-semibold inline-flex items-center gap-1 hover:underline"
                              >
                                <Trash2 className="w-3 h-3" /> Xóa bài này
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* MODE 2: WRITING TASK 2 (BULK 350+ QUESTIONS PDF / TEXT)    */}
          {/* ========================================================== */}
          {mode === 'task2' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                {/* PDF Uploader */}
                <div className="lg:col-span-6 flex flex-col gap-2.5">
                  <label className="flex-1 cursor-pointer rounded-lg border border-dashed border-[#0369A1]/60 dark:border-[#38BDF8]/50 bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] p-5 flex flex-col items-center justify-center text-center gap-2 transition-colors">
                    <Upload className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
                    <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Chọn file Word (.docx), .ZIP hoặc .PDF bộ đề Task 2 (350+ đề)
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-md">
                      Hỗ trợ .docx, .zip hoặc .pdf (350+ đề). Tự tách câu hỏi, phân loại 24 Chủ đề &amp; 5 Dạng bài.
                    </p>
                    <input
                      type="file"
                      data-testid="bulk-w2-pdf-input"
                      accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.zip,application/zip,application/x-zip-compressed,.pdf,application/pdf"
                      multiple
                      onChange={handleSelectTask2Pdfs}
                      className="hidden"
                    />
                  </label>

                  {(t2DocxItems.length > 0 || t2PdfFiles.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2 max-h-28 overflow-y-auto p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                      {t2DocxItems.map((doc, idx) => (
                        <span
                          key={doc.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                          <span className="max-w-[200px] truncate">#{idx + 1} {doc.fileName}</span>
                          <button
                            type="button"
                            onClick={() => setT2DocxItems(prev => prev.filter(x => x.id !== doc.id))}
                            className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                      {t2PdfFiles.map((pdf, idx) => (
                        <span
                          key={`${pdf.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                          <span className="max-w-[200px] truncate">{pdf.name}</span>
                          <span className="text-[10px] text-[#64748B] dark:text-[#A1A1AA]">({formatBytes(pdf.size)})</span>
                          <button
                            type="button"
                            onClick={() => setT2PdfFiles(prev => prev.filter((_, i) => i !== idx))}
                            className="text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Optional Paste Raw Text + AI Controls */}
                <div className="lg:col-span-6 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <ClipboardPaste className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                        Hoặc dán danh sách câu hỏi Task 2 (tùy chọn):
                      </span>
                      {t2RawText.trim() && (
                        <button
                          type="button"
                          onClick={() => setT2RawText('')}
                          className="text-[11px] text-rose-700 dark:text-rose-400 hover:underline font-semibold"
                        >
                          Xóa ô dán
                        </button>
                      )}
                    </label>
                    <textarea
                      rows={4}
                      data-testid="bulk-w2-raw-text-input"
                      value={t2RawText}
                      onChange={e => setT2RawText(e.target.value)}
                      placeholder={'1. Everyone should stay at school until the age of 18. Agree/disagree?\n2. In many countries, people are choosing other means of transport...'}
                      className="w-full px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-[#D4D4D8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={t2UseAi}
                        onChange={e => setT2UseAi(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#0369A1]"
                      />
                      <span>
                        Dùng Gemini AI đặt tên Cụm Danh Từ &amp; phân loại Chủ đề / Dạng bài
                      </span>
                    </label>

                    <button
                      type="button"
                      data-testid="run-bulk-w2-ai-btn"
                      disabled={running || saving || t1Unpacking || (t2DocxItems.length === 0 && t2PdfFiles.length === 0 && !t2RawText.trim())}
                      onClick={handleRunTask2Ai}
                      className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      {running ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>AI đang phân loại &amp; đặt tên danh từ...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4" />
                          <span>Đọc Đề, Phân Loại Chủ Đề · Dạng Bài</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Task 2 Drafts Review Table (Supports 350+ items smoothly) */}
              {t2Drafts.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-[#27272A]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Đã trích xuất &amp; phân loại {t2Drafts.length} đề Task 2 (Đã chọn {selectedT2Count}/{t2Drafts.length})
                      </span>
                      {usedModelLabel && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-mono text-[#475569] dark:text-[#A1A1AA]">
                          {usedModelLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setT2Drafts(prev => prev.map(d => ({ ...d, selected: true })))}
                        className="font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                      >
                        Chọn tất cả ({t2Drafts.length})
                      </button>
                      <span className="text-[#CBD5E1] dark:text-zinc-700">|</span>
                      <button
                        type="button"
                        onClick={() => setT2Drafts(prev => prev.map(d => ({ ...d, selected: false })))}
                        className="font-semibold text-[#475569] dark:text-[#A1A1AA] hover:underline"
                      >
                        Bỏ chọn hết
                      </button>
                    </div>
                  </div>

                  {/* Filter & Search Bar inside Preview */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-[#F8FAFC] dark:bg-[#09090B] p-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                    <div className="sm:col-span-5 relative">
                      <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={t2Search}
                        onChange={e => {
                          setT2Search(e.target.value);
                          setT2Page(1);
                        }}
                        placeholder="Tìm theo số thứ tự, tên danh từ hoặc nội dung đề..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        value={t2TopicFilter}
                        onChange={e => {
                          setT2TopicFilter(e.target.value);
                          setT2Page(1);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                      >
                        <option value="all">Tất cả Chủ đề ({t2Drafts.length})</option>
                        {DAILY_WRITING_T2_TOPICS.map(t => {
                          const cnt = t2Drafts.filter(d => d.writingTask2Topic === t.id).length;
                          if (cnt === 0) return null;
                          return (
                            <option key={t.id} value={t.id}>
                              {t.label} ({cnt})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <select
                        value={t2TypeFilter}
                        onChange={e => {
                          setT2TypeFilter(e.target.value);
                          setT2Page(1);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                      >
                        <option value="all">Tất cả Dạng bài ({t2Drafts.length})</option>
                        {DAILY_WRITING_T2_QUESTION_TYPES.map(qt => {
                          const cnt = t2Drafts.filter(d => d.writingTask2QuestionType === qt.id).length;
                          return (
                            <option key={qt.id} value={qt.id}>
                              {qt.label} ({cnt})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {filteredT2Drafts.length > 20 && (
                    <ListPaginationBar
                      currentPage={paginatedT2.safePage}
                      totalItems={filteredT2Drafts.length}
                      pageSize={20}
                      onPageChange={setT2Page}
                      itemLabel="đề Task 2"
                    />
                  )}

                  <div className="space-y-2.5">
                    {paginatedT2.pageItems.map((draft, idxOnPage) => {
                      const displayNum = draft.sourceNumber || paginatedT2.startIdx + idxOnPage + 1;
                      return (
                        <div
                          key={draft.id}
                          data-testid={`bulk-w2-draft-row-${paginatedT2.startIdx + idxOnPage}`}
                          className={`rounded-lg border p-3 space-y-2 transition-colors ${
                            draft.selected !== false
                              ? 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A]'
                              : 'bg-[#F8FAFC] dark:bg-[#09090B]/50 border-[#E2E8F0] dark:border-[#27272A] opacity-60'
                          }`}
                        >
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                            <div className="md:col-span-6 flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={draft.selected !== false}
                                onChange={e =>
                                  setT2Drafts(prev =>
                                    prev.map(x => (x.id === draft.id ? { ...x, selected: e.target.checked } : x))
                                  )
                                }
                                className="w-4 h-4 rounded accent-[#0369A1] shrink-0"
                              />
                              <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-[11px] font-bold shrink-0 tabular-nums">
                                #{displayNum}
                              </span>
                              <input
                                type="text"
                                value={draft.title}
                                onChange={e =>
                                  setT2Drafts(prev =>
                                    prev.map(x => (x.id === draft.id ? { ...x, title: e.target.value } : x))
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                                title="Tên đề đặt dựa trên danh từ của bài"
                              />
                            </div>

                            <div className="md:col-span-3">
                              <select
                                value={draft.writingTask2Topic}
                                onChange={e =>
                                  setT2Drafts(prev =>
                                    prev.map(x =>
                                      x.id === draft.id ? { ...x, writingTask2Topic: e.target.value } : x
                                    )
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                              >
                                {DAILY_WRITING_T2_TOPICS.map(t => (
                                  <option key={t.id} value={t.id}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="md:col-span-3 flex items-center gap-1.5">
                              <select
                                value={draft.writingTask2QuestionType}
                                onChange={e =>
                                  setT2Drafts(prev =>
                                    prev.map(x =>
                                      x.id === draft.id
                                        ? { ...x, writingTask2QuestionType: e.target.value }
                                        : x
                                    )
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                              >
                                {DAILY_WRITING_T2_QUESTION_TYPES.map(qt => (
                                  <option key={qt.id} value={qt.id}>
                                    {qt.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setT2Drafts(prev => prev.filter(x => x.id !== draft.id))}
                                className="p-1.5 rounded-md text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                                title="Xóa đề này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={draft.prompt}
                            onChange={e =>
                              setT2Drafts(prev =>
                                prev.map(x => (x.id === draft.id ? { ...x, prompt: e.target.value } : x))
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#334155] dark:text-[#D4D4D8] leading-relaxed"
                          />
                        </div>
                      );
                    })}
                  </div>

                  {filteredT2Drafts.length > 20 && (
                    <ListPaginationBar
                      currentPage={paginatedT2.safePage}
                      totalItems={filteredT2Drafts.length}
                      pageSize={20}
                      onPageChange={setT2Page}
                      itemLabel="đề Task 2"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Live AI Progress Bar */}
          {running && (
            <div className="rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{progress.message || 'AI đang xử lý...'}</span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="tabular-nums">{progressPct}%</span>
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                  >
                    Dừng
                  </button>
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-white dark:bg-[#18181B] overflow-hidden border border-sky-200 dark:border-sky-800/60">
                <div
                  className="h-full bg-[#0369A1] dark:bg-[#38BDF8] transition-[width] duration-200"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/60 text-xs text-amber-800 dark:text-amber-200 space-y-1">
              <p className="font-bold">Lưu ý xử lý tự động ({warnings.length}):</p>
              <ul className="list-disc pl-5 space-y-0.5 max-h-24 overflow-y-auto">
                {warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Sticky Bottom Publish Bar */}
        <div className="px-4 sm:px-6 py-3 border-t border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#334155] dark:text-[#D4D4D8]">Hashtag gắn kèm:</span>
            <input
              type="text"
              value={hashtagsInput}
              onChange={e => setHashtagsInput(e.target.value)}
              placeholder="#ThiThật, #DailyZone"
              className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] w-52"
            />
            <span className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
              · Công khai ·{' '}
              {mode === 'reading'
                ? 'Reading (20 phút/bài • điền đáp án sau nếu cần)'
                : mode === 'listening'
                ? 'Listening (gắn Audio ngay hoặc thêm sau)'
                : mode === 'task1'
                ? '20 phút'
                : '40 phút'}{' '}
              · Làm lại nhiều lần
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={saving || Boolean(uploadingAudioDraftId)}
              onClick={handleCloseModal}
              className="px-4 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors"
            >
              Đóng
            </button>

            {mode === 'reading' ? (
              <button
                type="button"
                data-testid="confirm-save-bulk-reading-btn"
                disabled={running || saving || selectedRCount === 0}
                onClick={handleConfirmSaveReading}
                className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>
                  {saving
                    ? 'Đang đăng lên Daily Reading...'
                    : `Đăng Công Khai ${selectedRCount} Đề Reading`}
                </span>
              </button>
            ) : mode === 'listening' ? (
              <button
                type="button"
                data-testid="confirm-save-bulk-listening-btn"
                disabled={running || saving || Boolean(uploadingAudioDraftId) || selectedLCount === 0}
                onClick={handleConfirmSaveListening}
                className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>
                  {saving
                    ? 'Đang đăng lên Daily Listening...'
                    : `Đăng Công Khai ${selectedLCount} Đề Listening`}
                </span>
              </button>
            ) : mode === 'task1' ? (
              <button
                type="button"
                data-testid="confirm-save-bulk-w1-btn"
                disabled={running || saving || selectedT1Count === 0}
                onClick={handleConfirmSaveTask1}
                className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>
                  {saving
                    ? 'Đang đăng lên Daily Zone...'
                    : `Đăng Công Khai ${selectedT1Count} Đề Task 1 (20p)`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="confirm-save-bulk-w2-btn"
                disabled={running || saving || selectedT2Count === 0}
                onClick={handleConfirmSaveTask2}
                className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>
                  {saving
                    ? 'Đang đăng lên Daily Zone...'
                    : `Đăng Công Khai ${selectedT2Count} Đề Task 2 (40p)`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
