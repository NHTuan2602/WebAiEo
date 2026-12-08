import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ClipboardPaste,
  Edit3,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  History,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Plus,
  Search,
  Share2,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X
} from 'lucide-react';
import {
  buildTransientSpeakingPracticeTest,
  extractSpeakingQuestionsFromPdf,
  normalizeSpeakingForecastBank,
  parsePastedSpeakingQuestions
} from '../../constants/speakingForecast';
import AssignFolderModal from '../modals/AssignFolderModal';
import SpeakingAutoSplitModal from './SpeakingAutoSplitModal';
import { formatClassDisplayName } from '../../utils/teacherAnalytics';

function readPdfAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc file PDF.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function getAssignedClassLabels(assignedClassIds = [], classesDb = {}) {
  if (!Array.isArray(assignedClassIds) || assignedClassIds.length === 0) return [];
  return assignedClassIds
    .map(cid => classesDb?.[cid])
    .filter(Boolean)
    .map(cls => ({ id: cls.id, name: cls.name }));
}

export default function SpeakingForecastZone({
  aiApiKey = '',
  aiConfigured = false,
  bank: bankProp = null,
  classesDb = {},
  isTeacher = false,
  onSaveBank,
  onStartPracticeTest,
  showToast,
  speakingForecast = null,
  zoneKey = 'forecast' // 'daily' | 'forecast'
}) {
  const bank = useMemo(
    () => normalizeSpeakingForecastBank(speakingForecast || bankProp),
    [speakingForecast, bankProp]
  );
  const zoneData = bank[zoneKey] || bank.forecast;

  const [partTab, setPartTab] = useState('part1'); // 'part1' | 'part2' | 'part3' | 'part3_random'
  // null = Drive Folder Grid (all groups in Part); string = opened Group ID
  const [openedGroupIdByPart, setOpenedGroupIdByPart] = useState({
    part1: null,
    part2: null,
    part3: null
  });
  const [selectedFolderIdByGroup, setSelectedFolderIdByGroup] = useState({});
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [searchQuery, setSearchQuery] = useState('');

  // Teacher editing states
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState('append_folder'); // 'append_folder' | 'new_folder'
  const [newImportFolderName, setNewImportFolderName] = useState('');
  const [pdfExtracting, setPdfExtracting] = useState(false);

  // Bulk Assign Folder to Classes modal state
  // { scope: 'part' | 'group' | 'folder', groupId?: string, folderId?: string, label: string, count: number, unit: string, initialClassIds: string[] }
  const [assignModalTarget, setAssignModalTarget] = useState(null);
  const [autoSplitModalState, setAutoSplitModalState] = useState({ open: false, groupId: '' });
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreSubmitting, setRestoreSubmitting] = useState('');
  const [crudBusy, setCrudBusy] = useState(false);
  const [restoreSources, setRestoreSources] = useState({ history: [], r2Backups: [], hasLocalBak: false, r2Error: null });

  const openRestoreSpeakingModal = async () => {
    setRestoreModalOpen(true);
    setRestoreLoading(true);
    try {
      const res = await fetch('/api/sync/admin/speaking-forecast-backups', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Không tải được danh sách bản khôi phục.');
      }
      setRestoreSources({
        history: Array.isArray(data.history) ? data.history : [],
        r2Backups: Array.isArray(data.r2Backups) ? data.r2Backups : [],
        hasLocalBak: Boolean(data.hasLocalBak),
        r2Error: data.r2Error || null
      });
    } catch (err) {
      showToast?.(err?.message || 'Lỗi tải danh sách bản khôi phục Speaking.', 'error');
    } finally {
      setRestoreLoading(false);
    }
  };

  const handleConfirmRestoreSpeaking = async (payload, keyLabel) => {
    setRestoreSubmitting(keyLabel);
    try {
      const res = await fetch('/api/sync/admin/restore-speaking-forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Khôi phục Kho Speaking thất bại.');
      }
      if (data.speakingForecast) {
        await onSaveBank?.(data.speakingForecast);
      }
      showToast?.(data.message || 'Đã hoàn tác / khôi phục Kho Speaking thành công!', 'success');
      setRestoreModalOpen(false);
    } catch (err) {
      showToast?.(err?.message || 'Lỗi khi khôi phục Kho Speaking.', 'error');
    } finally {
      setRestoreSubmitting('');
    }
  };

  // Part 3 Random Practice states
  const [randomScopeGroupIds, setRandomScopeGroupIds] = useState([]);
  const [randomCount, setRandomCount] = useState(6);
  const [randomSeed, setRandomSeed] = useState(1);

  const activePartKey = partTab === 'part3_random' ? 'part3' : partTab;
  const activePartNumber = activePartKey === 'part1' ? 1 : activePartKey === 'part2' ? 2 : 3;
  const groups = Array.isArray(zoneData?.[activePartKey]) ? zoneData[activePartKey] : [];
  const openedGroupId = openedGroupIdByPart[activePartKey] || null;

  const activeGroup = useMemo(
    () => (openedGroupId ? groups.find(g => g.id === openedGroupId) || null : null),
    [groups, openedGroupId]
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(g => {
      if (String(g.name || '').toLowerCase().includes(q)) return true;
      return (g.folders || []).some(
        f =>
          String(f.name || '').toLowerCase().includes(q) ||
          (f.questions || []).some(item => String(item.prompt || '').toLowerCase().includes(q))
      );
    });
  }, [groups, searchQuery]);

  const filteredFolders = useMemo(() => {
    const folders = Array.isArray(activeGroup?.folders) ? activeGroup.folders : [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter(
      f =>
        String(f.name || '').toLowerCase().includes(q) ||
        (f.questions || []).some(item => String(item.prompt || '').toLowerCase().includes(q))
    );
  }, [activeGroup, searchQuery]);

  const activeFolder = useMemo(() => {
    if (!activeGroup) return null;
    const pickedId = selectedFolderIdByGroup[activeGroup.id];
    return (
      filteredFolders.find(f => f.id === pickedId) ||
      filteredFolders[0] ||
      (activeGroup.folders || [])[0] ||
      null
    );
  }, [activeGroup, filteredFolders, selectedFolderIdByGroup]);

  const commitUpdatedGroups = async (partKeyToUpdate, nextGroups, toastMsg = '') => {
    if (crudBusy) return false;
    setCrudBusy(true);
    try {
      const nextBank = {
        ...bank,
        [zoneKey]: {
          ...zoneData,
          [partKeyToUpdate]: nextGroups
        }
      };
      await onSaveBank?.(nextBank);
      if (toastMsg) showToast?.(toastMsg, 'success');
      return true;
    } finally {
      setCrudBusy(false);
    }
  };

  // Teacher CRUD: Groups
  const handleAddGroup = async () => {
    const nextNum = groups.length + 1;
    const newGroup = {
      id: `${activePartKey}_g_${Date.now()}`,
      name: `Nhóm ${nextNum}: Chủ đề mới`,
      assignedClassIds: [],
      folders: [
        {
          id: `${activePartKey}_f_${Date.now()}`,
          name: 'Thư mục mới',
          assignedClassIds: [],
          questions: []
        }
      ]
    };
    await commitUpdatedGroups(activePartKey, [...groups, newGroup], `Đã thêm ${newGroup.name}!`);
    setEditingGroupId(newGroup.id);
    setEditingGroupName(newGroup.name);
  };

  const handleRenameGroup = async (groupId) => {
    const clean = editingGroupName.trim();
    if (!clean) {
      setEditingGroupId(null);
      return;
    }
    const nextGroups = groups.map(g => (g.id === groupId ? { ...g, name: clean } : g));
    await commitUpdatedGroups(activePartKey, nextGroups, 'Đã đổi tên thư mục nhóm!');
    setEditingGroupId(null);
  };

  const handleDeleteGroup = async (groupId) => {
    if (groups.length <= 1) {
      showToast?.('Mỗi phần cần giữ lại ít nhất 1 nhóm.', 'info');
      return;
    }
    const nextGroups = groups.filter(g => g.id !== groupId);
    if (openedGroupId === groupId) {
      setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: null }));
    }
    await commitUpdatedGroups(activePartKey, nextGroups, 'Đã xóa nhóm!');
  };

  // Teacher CRUD: Subfolders / Topics
  const handleAddFolder = async () => {
    if (!activeGroup) return;
    const nextNum = (activeGroup.folders || []).length + 1;
    const newFolder = {
      id: `${activeGroup.id}_f_${Date.now()}`,
      name: `Topic mới #${nextNum}`,
      assignedClassIds: [],
      questions: []
    };
    const nextGroups = groups.map(g =>
      g.id === activeGroup.id ? { ...g, folders: [...(g.folders || []), newFolder] } : g
    );
    await commitUpdatedGroups(activePartKey, nextGroups, `Đã tạo thư mục con "${newFolder.name}"!`);
    setSelectedFolderIdByGroup(prev => ({ ...prev, [activeGroup.id]: newFolder.id }));
    setEditingFolderId(newFolder.id);
    setEditingFolderName(newFolder.name);
  };

  const handleRenameFolder = async (folderId) => {
    if (!activeGroup) return;
    const clean = editingFolderName.trim();
    if (!clean) {
      setEditingFolderId(null);
      return;
    }
    const nextGroups = groups.map(g =>
      g.id === activeGroup.id
        ? { ...g, folders: (g.folders || []).map(f => (f.id === folderId ? { ...f, name: clean } : f)) }
        : g
    );
    await commitUpdatedGroups(activePartKey, nextGroups, 'Đã đổi tên thư mục con!');
    setEditingFolderId(null);
  };

  const handleDeleteFolder = async (folderId) => {
    if (!activeGroup) return;
    const nextGroups = groups.map(g =>
      g.id === activeGroup.id
        ? { ...g, folders: (g.folders || []).filter(f => f.id !== folderId) }
        : g
    );
    await commitUpdatedGroups(activePartKey, nextGroups, 'Đã xóa thư mục con!');
  };

  // Bulk Class Assignment for Speaking Part / Group / Subfolder
  const handleConfirmSpeakingAssign = async ({ assignedClassIds, mode }) => {
    if (!assignModalTarget) return;
    const applyIds = (prevIds = []) => {
      const prev = Array.isArray(prevIds) ? prevIds : [];
      if (mode === 'add') {
        return assignedClassIds.length === 0 ? [] : Array.from(new Set([...prev, ...assignedClassIds]));
      }
      if (mode === 'remove') {
        const rem = new Set(assignedClassIds);
        return prev.filter(id => !rem.has(id));
      }
      return assignedClassIds;
    };

    let nextGroups = groups;
    if (assignModalTarget.scope === 'part') {
      nextGroups = groups.map(g => ({ ...g, assignedClassIds: applyIds(g.assignedClassIds) }));
    } else if (assignModalTarget.scope === 'group') {
      nextGroups = groups.map(g =>
        g.id === assignModalTarget.groupId ? { ...g, assignedClassIds: applyIds(g.assignedClassIds) } : g
      );
    } else if (assignModalTarget.scope === 'folder') {
      nextGroups = groups.map(g =>
        g.id === assignModalTarget.groupId
          ? {
              ...g,
              folders: (g.folders || []).map(f =>
                f.id === assignModalTarget.folderId
                  ? { ...f, assignedClassIds: applyIds(f.assignedClassIds) }
                  : f
              )
            }
          : g
      );
    }

    const scopeMsg =
      assignedClassIds.length > 0
        ? `Đã giao "${assignModalTarget.label}" cho ${assignedClassIds.length} lớp học!`
        : `Đã mở "${assignModalTarget.label}" cho tất cả học viên!`;
    await commitUpdatedGroups(activePartKey, nextGroups, scopeMsg);
  };

  // Teacher CRUD: Questions (Paste / PDF / Delete)
  const handleApplyPastedQuestions = async () => {
    if (!activeGroup) return;
    const parsed = parsePastedSpeakingQuestions(pasteText, activePartNumber);
    if (parsed.length === 0) {
      showToast?.('Không tìm thấy câu hỏi hợp lệ trong nội dung đã dán.', 'error');
      return;
    }

    let nextGroups;
    if (importMode === 'new_folder' || !activeFolder) {
      const folderName = newImportFolderName.trim() || `Topic ${new Date().toLocaleDateString('vi-VN')}`;
      const createdFolder = {
        id: `${activeGroup.id}_f_${Date.now()}`,
        name: folderName,
        assignedClassIds: [],
        questions: parsed
      };
      nextGroups = groups.map(g =>
        g.id === activeGroup.id ? { ...g, folders: [...(g.folders || []), createdFolder] } : g
      );
      setSelectedFolderIdByGroup(prev => ({ ...prev, [activeGroup.id]: createdFolder.id }));
    } else {
      nextGroups = groups.map(g =>
        g.id === activeGroup.id
          ? {
              ...g,
              folders: (g.folders || []).map(f =>
                f.id === activeFolder.id
                  ? { ...f, questions: [...(f.questions || []), ...parsed] }
                  : f
              )
            }
          : g
      );
    }

    await commitUpdatedGroups(activePartKey, nextGroups, `Đã thêm ${parsed.length} câu hỏi vào ${activeGroup.name}!`);
    setPasteText('');
    setNewImportFolderName('');
    setShowImportPanel(false);
  };

  const handleUploadSpeakingPdf = async (file) => {
    if (!file || !activeGroup) return;
    if (!file.name?.toLowerCase().endsWith('.pdf')) {
      showToast?.('Vui lòng chọn file định dạng .PDF', 'error');
      return;
    }
    if (!aiApiKey?.trim() && !aiConfigured) {
      showToast?.('Chưa cấu hình Gemini API Key để đọc file PDF tự động.', 'error');
      return;
    }
    setPdfExtracting(true);
    try {
      const pdfDataUrl = await readPdfAsDataUrl(file);
      const extractedFolders = await extractSpeakingQuestionsFromPdf({
        apiKey: aiApiKey,
        pdfDataUrl,
        partNumber: activePartNumber,
        groupName: activeGroup.name
      });
      if (!extractedFolders.length) {
        showToast?.('AI không trích xuất được câu hỏi từ file PDF này.', 'error');
        return;
      }
      const totalQs = extractedFolders.reduce((sum, f) => sum + (f.questions?.length || 0), 0);
      const nextGroups = groups.map(g =>
        g.id === activeGroup.id
          ? { ...g, folders: [...(g.folders || []), ...extractedFolders] }
          : g
      );
      await commitUpdatedGroups(
        activePartKey,
        nextGroups,
        `AI đã trích xuất ${extractedFolders.length} thư mục (${totalQs} câu hỏi) từ PDF!`
      );
      setSelectedFolderIdByGroup(prev => ({ ...prev, [activeGroup.id]: extractedFolders[0].id }));
      setShowImportPanel(false);
    } catch (err) {
      showToast?.(err?.message || 'Lỗi khi trích xuất câu hỏi từ PDF.', 'error');
    } finally {
      setPdfExtracting(false);
    }
  };

  const handleDeleteQuestion = async (qId) => {
    if (!activeGroup || !activeFolder) return;
    const nextGroups = groups.map(g =>
      g.id === activeGroup.id
        ? {
            ...g,
            folders: (g.folders || []).map(f =>
              f.id === activeFolder.id
                ? { ...f, questions: (f.questions || []).filter(q => q.id !== qId) }
                : f
            )
          }
        : g
    );
    await commitUpdatedGroups(activePartKey, nextGroups, 'Đã xóa câu hỏi.');
  };

  // Part 3 Random Pool Builder
  const part3Groups = Array.isArray(zoneData?.part3) ? zoneData.part3 : [];
  const randomPart3Pool = useMemo(() => {
    const scopeSet = new Set(randomScopeGroupIds);
    const items = [];
    part3Groups.forEach(g => {
      if (scopeSet.size > 0 && !scopeSet.has(g.id)) return;
      (g.folders || []).forEach(f => {
        (f.questions || []).forEach(q => {
          if (q?.prompt) {
            items.push({ ...q, topic: `${g.name} · ${f.name}` });
          }
        });
      });
    });
    return items;
  }, [part3Groups, randomScopeGroupIds]);

  const previewRandomPart3Questions = useMemo(() => {
    if (!randomPart3Pool.length) return [];
    const copy = [...randomPart3Pool];
    let s = randomSeed * 9301 + 49297;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 9301 + 49297) % 233280;
      const j = Math.floor((s / 233280) * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, Math.min(copy.length, Math.max(1, Number(randomCount) || 6)));
  }, [randomPart3Pool, randomCount, randomSeed]);

  const handleStartFolderPractice = (targetFolder = activeFolder) => {
    if (!targetFolder || !(targetFolder.questions || []).length) {
      showToast?.('Thư mục này chưa có câu hỏi nào để luyện tập.', 'info');
      return;
    }
    const testPayload = buildTransientSpeakingPracticeTest({
      title: `${zoneKey === 'daily' ? 'Daily' : 'Forecast'} Part ${activePartNumber}: ${targetFolder.name}`,
      partNumber: activePartNumber,
      topicName: targetFolder.name,
      questions: targetFolder.questions,
      zone: zoneKey
    });
    onStartPracticeTest?.(testPayload, `part${activePartNumber}`);
  };

  const handleStartGroupRandomPractice = (targetGroup = activeGroup) => {
    if (!targetGroup) return;
    const allQs = (targetGroup.folders || []).flatMap(f =>
      (f.questions || []).map(q => ({ ...q, topic: f.name }))
    );
    if (allQs.length === 0) {
      showToast?.('Nhóm này chưa có câu hỏi nào để random.', 'info');
      return;
    }
    const shuffled = [...allQs].sort(() => Math.random() - 0.5).slice(0, Math.min(allQs.length, 8));
    const testPayload = buildTransientSpeakingPracticeTest({
      title: `Random Part ${activePartNumber} · ${targetGroup.name}`,
      partNumber: activePartNumber,
      topicName: targetGroup.name,
      questions: shuffled,
      zone: zoneKey
    });
    onStartPracticeTest?.(testPayload, `part${activePartNumber}`);
  };

  const handleStartRandomPart3 = () => {
    if (!previewRandomPart3Questions.length) {
      showToast?.('Chưa có câu hỏi Part 3 nào trong nhóm đã chọn.', 'info');
      return;
    }
    const testPayload = buildTransientSpeakingPracticeTest({
      title: `Random Part 3 (${previewRandomPart3Questions.length} câu hỏi)`,
      partNumber: 3,
      topicName: 'Random Part 3',
      questions: previewRandomPart3Questions,
      zone: zoneKey
    });
    onStartPracticeTest?.(testPayload, 'part3');
  };

  const zoneTitle = zoneKey === 'daily' ? 'Daily Speaking Drive' : 'Kho Forecast Drive';
  const partTitleLabel = `Part ${activePartNumber}`;

  return (
    <section className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
      {/* DRIVE TOP BAR: Part Tabs + Mode Note */}
      <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'part1', label: 'Part 1', count: `${(zoneData?.part1 || []).length} thư mục` },
            { id: 'part2', label: 'Part 2', count: `${(zoneData?.part2 || []).length} thư mục` },
            { id: 'part3', label: 'Part 3', count: `${(zoneData?.part3 || []).length} thư mục` },
            { id: 'part3_random', label: 'Random Part 3', isRandom: true, count: `${randomPart3Pool.length} câu` }
          ].map(tab => {
            const active = partTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPartTab(tab.id);
                  setSearchQuery('');
                  setShowImportPanel(false);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                {tab.isRandom && <Shuffle className="w-3.5 h-3.5 shrink-0" />}
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <span className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium">
          Không đếm ngược · Thu âm lại tự do
        </span>
      </div>

      {/* DRIVE CONTENT BODY */}
      <div
        key={`sfz-tab-${partTab}-${activeGroup?.id || 'root'}`}
        className="apple-tab-enter p-4 sm:p-5 space-y-4"
        onAnimationEnd={e => {
          if (e.currentTarget === e.target) {
            e.currentTarget.classList.remove('apple-tab-enter');
          }
        }}
      >
        {partTab === 'part3_random' ? (
          /* SPECIAL MODE: PART 3 RANDOM PRACTICE */
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <Shuffle className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                  <span>Luyện Random — Speaking Part 3 ({part3Groups.length} nhóm)</span>
                </h3>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  Chọn nhóm bên dưới hoặc để trống để trộn toàn bộ.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={randomCount}
                  onChange={e => setRandomCount(Number(e.target.value) || 6)}
                  className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                >
                  {[3, 5, 6, 8, 10, 15, 20].map(n => (
                    <option key={n} value={n}>{n} câu ngẫu nhiên</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRandomSeed(s => s + 1)}
                  className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Trộn lại
                </button>
                <button
                  type="button"
                  onClick={handleStartRandomPart3}
                  disabled={previewRandomPart3Questions.length === 0}
                  className="px-3.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Bắt đầu Random
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setRandomScopeGroupIds([])}
                className={`px-3 py-2 rounded-md text-xs font-semibold border text-left flex items-center gap-2 transition-colors ${
                  randomScopeGroupIds.length === 0
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                <Folder className="w-4 h-4 shrink-0" />
                <span className="truncate">Tất cả {part3Groups.length} nhóm ({randomPart3Pool.length} câu)</span>
              </button>
              {part3Groups.map(g => {
                const selected = randomScopeGroupIds.includes(g.id);
                const qTotal = (g.folders || []).reduce((acc, f) => acc + (f.questions?.length || 0), 0);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      setRandomScopeGroupIds(prev =>
                        prev.includes(g.id) ? prev.filter(id => id !== g.id) : [...prev, g.id]
                      )
                    }
                    className={`px-3 py-2 rounded-md text-xs font-semibold border text-left flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-[#0369A1] dark:border-[#38BDF8]'
                        : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Folder className={`w-4 h-4 shrink-0 ${selected ? 'text-[#0369A1] dark:text-[#38BDF8]' : 'text-[#475569] dark:text-[#A1A1AA]'}`} />
                      <span className="truncate">{g.name}</span>
                    </span>
                    <span className={`text-[11px] shrink-0 px-1.5 py-0.5 rounded tabular-nums ${selected ? 'bg-sky-100 dark:bg-sky-900/60 text-[#0369A1] dark:text-[#38BDF8]' : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'}`}>
                      {qTotal}
                    </span>
                  </button>
                );
              })}
            </div>

            {previewRandomPart3Questions.length === 0 ? (
              <div className="p-8 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                Chưa có câu hỏi Part 3 nào trong phạm vi đã chọn.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {previewRandomPart3Questions.map((q, idx) => (
                  <div
                    key={`${q.id}_${idx}`}
                    className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-5 h-5 rounded bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA] truncate">
                        {q.topic}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed">
                      {q.prompt}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* DRIVE FILE EXPLORER */
          <>
            {/* Breadcrumb + Search + View Toggle + Bulk Assign Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
              {/* Breadcrumb */}
              <div className="flex items-center flex-wrap gap-1 text-xs font-semibold min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: null }));
                    setShowImportPanel(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                    !activeGroup
                      ? 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                      : 'text-[#475569] dark:text-[#A1A1AA] hover:bg-slate-100 dark:hover:bg-[#27272A]'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                  <span>{zoneTitle}</span>
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-zinc-500 shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: null }));
                    setShowImportPanel(false);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    !activeGroup
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8]'
                      : 'text-[#475569] dark:text-[#A1A1AA] hover:bg-slate-100 dark:hover:bg-[#27272A]'
                  }`}
                >
                  {partTitleLabel} ({groups.length} thư mục)
                </button>
                {activeGroup && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-zinc-500 shrink-0" />
                    <span className="px-2.5 py-1 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1.5 truncate max-w-[260px]">
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{activeGroup.name}</span>
                    </span>
                  </>
                )}
              </div>

              {/* Right Drive Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder={activeGroup ? 'Tìm topic hoặc câu hỏi...' : 'Tìm thư mục...'}
                    className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                </div>

                {!activeGroup && (
                  <div className="inline-flex rounded-md border border-[#E2E8F0] dark:border-[#27272A] overflow-hidden bg-[#F8FAFC] dark:bg-[#09090B]">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      title="Hiển thị dạng lưới thư mục"
                      className={`p-1.5 transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                          : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      title="Hiển thị dạng danh sách"
                      className={`p-1.5 transition-colors ${
                        viewMode === 'list'
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                          : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {isTeacher && !activeGroup && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAutoSplitModalState({ open: true, groupId: '' })}
                      className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-sm"
                      title={`Tự động chia đề PDF/văn bản, lọc Topic rồi đẩy câu hỏi lên ${partTitleLabel}`}
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Tự Động Chia Đề &amp; Lọc Topic
                    </button>
                    <button
                      type="button"
                      onClick={openRestoreSpeakingModal}
                      className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-amber-500 border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      title="Hoàn tác / Khôi phục chỉ riêng Kho Speaking từ bản sao lưu R2 hôm qua hoặc lịch sử gần đây"
                    >
                      <History className="w-3.5 h-3.5 text-amber-500" /> Hoàn Tác / Khôi Phục
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAssignModalTarget({
                          scope: 'part',
                          label: `${zoneTitle} • Toàn bộ ${partTitleLabel}`,
                          count: groups.length,
                          unit: 'nhóm',
                          initialClassIds: []
                        })
                      }
                      className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      title="Giao toàn bộ các nhóm trong Part này cho 1 hoặc nhiều lớp"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Giao Cả {partTitleLabel}
                    </button>
                    <button
                      type="button"
                      onClick={handleAddGroup}
                      className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <FolderPlus className="w-3.5 h-3.5" /> Tạo Thư Mục
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* LEVEL 1: FOLDER GRID / LIST (ALL GROUPS IN PART) */}
            {!activeGroup ? (
              filteredGroups.length === 0 ? (
                <div className="p-8 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#27272A] text-center space-y-1.5">
                  <Folder className="w-8 h-8 mx-auto text-[#475569] dark:text-[#A1A1AA]" />
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                    Không tìm thấy thư mục nào phù hợp.
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    {searchQuery ? 'Xóa từ khóa tìm kiếm để xem toàn bộ thư mục.' : 'Chưa có thư mục nào trong mục này.'}
                  </p>
                </div>
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredGroups.map(g => {
                    const folderCount = (g.folders || []).length;
                    const qCount = (g.folders || []).reduce((sum, f) => sum + (f.questions?.length || 0), 0);
                    const assignedClasses = getAssignedClassLabels(g.assignedClassIds, classesDb);
                    const isEditing = editingGroupId === g.id;

                    return (
                      <div
                        key={g.id}
                        className="group rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-white dark:hover:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600 p-4 flex flex-col justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: g.id }))}
                            className="mt-0.5 text-[#475569] dark:text-[#A1A1AA] group-hover:text-[#0369A1] dark:group-hover:text-[#38BDF8] shrink-0 transition-colors"
                            aria-label={`Mở ${g.name}`}
                          >
                            <Folder className="w-4 h-4" />
                          </button>

                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingGroupName}
                                  onChange={e => setEditingGroupName(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') handleRenameGroup(g.id);
                                    if (e.key === 'Escape') setEditingGroupId(null);
                                  }}
                                  className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#0369A1] dark:border-[#38BDF8] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRenameGroup(g.id)}
                                  className="p-1.5 rounded-md bg-emerald-600 text-white"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: g.id }))}
                                className="text-left w-full"
                              >
                                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] group-hover:text-[#0369A1] dark:group-hover:text-[#38BDF8] line-clamp-2 leading-snug transition-colors">
                                  {g.name}
                                </p>
                                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 tabular-nums">
                                  {folderCount} thư mục con · <b className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{qCount}</b> câu hỏi
                                </p>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Class assignment pills */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {assignedClasses.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                              <Globe className="w-3 h-3" /> Tất cả HS
                            </span>
                          ) : (
                            assignedClasses.map(cls => (
                              <span
                                key={cls.id}
                                className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60"
                              >
                                <Users className="w-3 h-3" /> {formatClassDisplayName(cls.name)}
                              </span>
                            ))
                          )}
                        </div>

                        {/* Drive Card Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E2E8F0] dark:border-[#27272A]">
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: g.id }))}
                              className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                            >
                              Mở thư mục
                            </button>
                            {qCount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleStartGroupRandomPractice(g)}
                                className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                title="Luyện random câu hỏi trong nhóm này"
                              >
                                <Shuffle className="w-3 h-3 shrink-0" /> Random
                              </button>
                            )}
                          </div>

                          {isTeacher && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setAssignModalTarget({
                                    scope: 'group',
                                    groupId: g.id,
                                    label: g.name,
                                    count: folderCount,
                                    unit: 'thư mục con',
                                    initialClassIds: g.assignedClassIds || []
                                  })
                                }
                                className="px-2 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                title="Giao cả thư mục này cho lớp"
                              >
                                <Share2 className="w-3 h-3 shrink-0" /> Giao lớp
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGroupId(g.id);
                                  setEditingGroupName(g.name);
                                }}
                                className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors"
                                title="Đổi tên thư mục"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {groups.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGroup(g.id)}
                                  className="p-1.5 rounded-md text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                  title="Xóa thư mục"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* DRIVE LIST VIEW */
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] overflow-hidden divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                  <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                    <span className="col-span-5">Tên thư mục</span>
                    <span className="col-span-2">Nội dung</span>
                    <span className="col-span-3">Lớp được giao</span>
                    <span className="col-span-2 text-right">Thao tác</span>
                  </div>
                  {filteredGroups.map(g => {
                    const folderCount = (g.folders || []).length;
                    const qCount = (g.folders || []).reduce((sum, f) => sum + (f.questions?.length || 0), 0);
                    const assignedClasses = getAssignedClassLabels(g.assignedClassIds, classesDb);
                    return (
                      <div
                        key={g.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 px-4 py-3 items-center bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: g.id }))}
                          className="sm:col-span-5 flex items-center gap-2 text-left min-w-0"
                        >
                          <Folder className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA] shrink-0" />
                          <span className="text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate hover:text-[#0369A1] dark:hover:text-[#38BDF8] transition-colors">
                            {g.name}
                          </span>
                        </button>
                        <div className="sm:col-span-2 text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                          {folderCount} mục · {qCount} câu
                        </div>
                        <div className="sm:col-span-3 flex flex-wrap gap-1">
                          {assignedClasses.length === 0 ? (
                            <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">Tất cả HS</span>
                          ) : (
                            assignedClasses.map(c => (
                              <span
                                key={c.id}
                                className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60"
                              >
                                {formatClassDisplayName(c.name)}
                              </span>
                            ))
                          )}
                        </div>
                        <div className="sm:col-span-2 flex items-center sm:justify-end gap-1.5">
                          {isTeacher && (
                            <button
                              type="button"
                              onClick={() =>
                                setAssignModalTarget({
                                  scope: 'group',
                                  groupId: g.id,
                                  label: g.name,
                                  count: folderCount,
                                  unit: 'thư mục con',
                                  initialClassIds: g.assignedClassIds || []
                                })
                              }
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold"
                            >
                              Giao lớp
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: g.id }))}
                            className="px-2.5 py-1 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                          >
                            Mở
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              /* LEVEL 2: INSIDE AN OPENED GROUP FOLDER (SUBFOLDERS + QUESTION VIEW) */
              <div className="space-y-4">
                {/* Group Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                  <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenedGroupIdByPart(prev => ({ ...prev, [activePartKey]: null }));
                        setShowImportPanel(false);
                      }}
                      className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Tất cả thư mục
                    </button>
                    <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                      {activeGroup.name}
                    </h3>
                    {(() => {
                      const clsList = getAssignedClassLabels(activeGroup.assignedClassIds, classesDb);
                      return clsList.length === 0 ? (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                          Tất cả HS
                        </span>
                      ) : (
                        clsList.map(cls => (
                          <span
                            key={cls.id}
                            className="text-xs font-medium px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60"
                          >
                            {formatClassDisplayName(cls.name)}
                          </span>
                        ))
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isTeacher && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setAssignModalTarget({
                              scope: 'group',
                              groupId: activeGroup.id,
                              label: activeGroup.name,
                              count: (activeGroup.folders || []).length,
                              unit: 'thư mục con',
                              initialClassIds: activeGroup.assignedClassIds || []
                            })
                          }
                          className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Giao Nhóm Cho Lớp
                        </button>
                        <button
                          type="button"
                          onClick={() => setAutoSplitModalState({ open: true, groupId: activeGroup.id })}
                          className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-sm"
                          title={`Tự động chia đề PDF/văn bản, lọc Topic rồi đẩy vào ${activeGroup.name}`}
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Chia Đề &amp; Lọc Topic
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowImportPanel(v => !v)}
                          className={`px-3 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                            showImportPanel
                              ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                              : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" /> Thêm PDF / Dán Câu Hỏi
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStartGroupRandomPractice(activeGroup)}
                      className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Random nhóm này
                    </button>
                  </div>
                </div>

                {/* Subfolder Drive Chips Row */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                      Thư mục con / Topics ({filteredFolders.length})
                    </span>
                    {isTeacher && (
                      <button
                        type="button"
                        onClick={handleAddFolder}
                        className="px-2.5 py-1 rounded-md bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100/70 dark:hover:bg-sky-950/70 border border-sky-200 dark:border-sky-800/60 text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tạo thư mục con
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredFolders.map(f => {
                      const isActive = activeFolder?.id === f.id;
                      const isEditing = editingFolderId === f.id;
                      const fClasses = getAssignedClassLabels(f.assignedClassIds, classesDb);
                      return (
                        <div
                          key={f.id}
                          className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-sky-50/80 dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
                              : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600'
                          }`}
                        >
                          {isEditing ? (
                            <div className="flex items-center gap-1 flex-1">
                              <input
                                type="text"
                                autoFocus
                                value={editingFolderName}
                                onChange={e => setEditingFolderName(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') handleRenameFolder(f.id);
                                  if (e.key === 'Escape') setEditingFolderId(null);
                                }}
                                className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#09090B] border border-[#0369A1] dark:border-[#38BDF8] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRenameFolder(f.id)}
                                className="p-1 rounded-md bg-emerald-600 text-white"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedFolderIdByGroup(prev => ({ ...prev, [activeGroup.id]: f.id }))}
                              className="flex items-center gap-2 text-left min-w-0 flex-1"
                            >
                              {isActive ? (
                                <FolderOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                              ) : (
                                <Folder className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA] shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                  {f.name}
                                </p>
                                <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate tabular-nums">
                                  {(f.questions || []).length} câu hỏi
                                  {fClasses.length > 0 ? ` · ${fClasses.map(c => `Lớp ${c.name}`).join(', ')}` : ''}
                                </p>
                              </div>
                            </button>
                          )}

                          {isTeacher && !isEditing && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setAssignModalTarget({
                                    scope: 'folder',
                                    groupId: activeGroup.id,
                                    folderId: f.id,
                                    label: `${activeGroup.name} / ${f.name}`,
                                    count: (f.questions || []).length,
                                    unit: 'câu hỏi',
                                    initialClassIds: f.assignedClassIds || []
                                  })
                                }
                                className="p-1.5 rounded-md text-[#0369A1] dark:text-[#38BDF8] hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors"
                                title="Giao riêng thư mục con này cho lớp"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFolderId(f.id);
                                  setEditingFolderName(f.name);
                                }}
                                className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                                title="Đổi tên thư mục con"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteFolder(f.id)}
                                className="p-1.5 rounded-md text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400"
                                title="Xóa thư mục con"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Teacher PDF Drop & Copy-Paste Drawer */}
                {isTeacher && showImportPanel && (
                  <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5">
                        <FileText className="w-4 h-4" />
                        Nhập câu hỏi cho {activeGroup.name} (Part {activePartNumber})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowImportPanel(false)}
                        className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* PDF Upload / Drop */}
                      <label className="cursor-pointer rounded-lg border border-dashed border-[#0369A1]/60 dark:border-[#38BDF8]/50 bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] p-4 flex flex-col items-center justify-center text-center gap-2 transition-colors">
                        {pdfExtracting ? (
                          <>
                            <Loader2 className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8] animate-spin" />
                            <p className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                              Đang đọc PDF &amp; tách thư mục câu hỏi...
                            </p>
                          </>
                        ) : (
                          <>
                            <Upload className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
                            <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                              Chọn file PDF đề Speaking Part {activePartNumber}
                            </p>
                            <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                              Tự tách từng Topic thành thư mục con &amp; trích toàn bộ câu hỏi.
                            </p>
                          </>
                        )}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          disabled={pdfExtracting}
                          className="hidden"
                          onChange={e => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleUploadSpeakingPdf(f);
                          }}
                        />
                      </label>

                      {/* Direct Copy-Paste */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#334155] dark:text-[#D4D4D8] inline-flex items-center gap-1">
                            <ClipboardPaste className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Dán câu hỏi trực tiếp:
                          </span>
                          <select
                            value={importMode}
                            onChange={e => setImportMode(e.target.value)}
                            className="px-2 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                          >
                            <option value="append_folder">Thêm vào "{activeFolder?.name || 'thư mục hiện tại'}"</option>
                            <option value="new_folder">Tạo thư mục con mới</option>
                          </select>
                        </div>

                        {importMode === 'new_folder' && (
                          <input
                            type="text"
                            value={newImportFolderName}
                            onChange={e => setNewImportFolderName(e.target.value)}
                            placeholder="Tên thư mục con mới (VD: Watches, Dreams...)..."
                            className="w-full px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA]"
                          />
                        )}

                        <textarea
                          rows={4}
                          value={pasteText}
                          onChange={e => setPasteText(e.target.value)}
                          placeholder={
                            activePartNumber === 2
                              ? 'Dán Cue Card Part 2 (cách nhau bởi dòng trống):\nDescribe a quiet place you like...\n- Where it is\n- How often you go there'
                              : 'Dán mỗi câu hỏi 1 dòng:\n1. Do you like wearing watches?\n2. Have you ever received a watch as a gift?'
                          }
                          className="w-full p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                        />

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleApplyPastedQuestions}
                            disabled={!pasteText.trim()}
                            className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-40 text-white text-xs font-semibold transition-colors"
                          >
                            Lưu Câu Hỏi Đã Dán
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Active Subfolder Question Cards (div.grid > div preserved for E2E) */}
                {activeFolder && (
                  <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                        <h4 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                          {activeFolder.name}
                        </h4>
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                          {(activeFolder.questions || []).length} câu hỏi
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartFolderPractice(activeFolder)}
                        disabled={!(activeFolder.questions || []).length}
                        className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Bắt đầu luyện Topic này
                      </button>
                    </div>

                    {(activeFolder.questions || []).length === 0 ? (
                      <div className="p-8 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#27272A] text-center space-y-2.5">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                          Thư mục "{activeFolder.name}" chưa có câu hỏi nào.
                        </p>
                        {isTeacher && (
                          <button
                            type="button"
                            onClick={() => setShowImportPanel(true)}
                            className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5" /> Thêm PDF hoặc dán câu hỏi
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(activeFolder.questions || []).map((q, qIdx) => (
                          <div
                            key={q.id || qIdx}
                            className="group relative p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600 transition-colors space-y-2"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="w-5 h-5 rounded bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                                {qIdx + 1}
                              </span>
                              <p className="text-sm font-medium text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed flex-1 pr-5">
                                {q.prompt}
                              </p>
                            </div>
                            {Array.isArray(q.bullets) && q.bullets.length > 0 && (
                              <ul className="pl-8 space-y-1 text-xs text-[#475569] dark:text-[#A1A1AA] list-disc">
                                {q.bullets.map((b, bIdx) => (
                                  <li key={bIdx}>{b}</li>
                                ))}
                              </ul>
                            )}
                            {isTeacher && (
                              <button
                                type="button"
                                onClick={() => handleDeleteQuestion(q.id)}
                                className="opacity-0 group-hover:opacity-100 absolute top-2.5 right-2.5 p-1 rounded-md text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                title="Xóa câu hỏi này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Auto-Split & Topic Filter Modal (Part 1, Part 2, Part 3) */}
      {isTeacher && (
        <SpeakingAutoSplitModal
          aiApiKey={aiApiKey}
          aiConfigured={aiConfigured}
          isOpen={autoSplitModalState.open}
          initialPartKey={activePartKey}
          initialGroupId={autoSplitModalState.groupId || ''}
          zoneData={zoneData}
          onClose={() => setAutoSplitModalState({ open: false, groupId: '' })}
          showToast={showToast}
          onCommitPartGroups={async (partKeyToUpdate, nextGroups, summaryMsg, firstTouchedGroupId) => {
            await commitUpdatedGroups(partKeyToUpdate, nextGroups, summaryMsg);
            if (partKeyToUpdate !== activePartKey) {
              setPartTab(partKeyToUpdate);
            }
            if (firstTouchedGroupId) {
              setOpenedGroupIdByPart(prev => ({ ...prev, [partKeyToUpdate]: firstTouchedGroupId }));
            }
          }}
          onCommitMultiPartGroups={async (nextGroupsByPart, summaryMsg, firstTouchedPartKey, firstTouchedGroupId) => {
            const nextBank = {
              ...bank,
              [zoneKey]: {
                ...zoneData,
                ...nextGroupsByPart
              }
            };
            await onSaveBank?.(nextBank);
            if (summaryMsg) showToast?.(summaryMsg, 'success');
            if (firstTouchedPartKey && firstTouchedPartKey !== activePartKey) {
              setPartTab(firstTouchedPartKey);
            }
            if (firstTouchedPartKey && firstTouchedGroupId) {
              setOpenedGroupIdByPart(prev => ({ ...prev, [firstTouchedPartKey]: firstTouchedGroupId }));
            }
          }}
        />
      )}

      {/* Speaking Forecast Undo / Restore Backup Modal */}
      {isTeacher && restoreModalOpen && (
        <div
          className="apple-backdrop-enter fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !restoreSubmitting && setRestoreModalOpen(false)}
        >
          <div
            className="apple-modal-sheet w-full max-w-2xl max-h-[85vh] rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-500 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    Hoàn Tác / Khôi Phục Kho Speaking
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Chỉ khôi phục dữ liệu Kho Speaking — giữ nguyên 100% bài thi, điểm số &amp; tài khoản học sinh.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(restoreSubmitting)}
                onClick={() => setRestoreModalOpen(false)}
                className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {restoreLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0369A1]" />
                  Đang tải danh sách bản sao lưu...
                </div>
              ) : (
                <>
                  {/* R2 Daily Backups (Yesterday's 03:00 backup lives right here!) */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8]">
                      Bản Sao Lưu Hằng Ngày Trên R2 ({restoreSources.r2Backups.length})
                    </h4>
                    {restoreSources.r2Backups.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">
                        {restoreSources.r2Error || 'Chưa có bản sao lưu R2 nào.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] overflow-hidden">
                        {restoreSources.r2Backups.slice(0, 10).map(b => {
                          const key = b.key || '';
                          const busy = restoreSubmitting === key;
                          return (
                            <div
                              key={key}
                              className="px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                  {key.replace(/^backups\//, '')}
                                </p>
                                <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">
                                  {b.lastModified ? new Date(b.lastModified).toLocaleString('vi-VN') : ''}
                                  {b.size ? ` · ${(b.size / 1024).toFixed(0)} KB` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={Boolean(restoreSubmitting)}
                                onClick={() => handleConfirmRestoreSpeaking({ source: 'r2_backup', backupKey: key }, key)}
                                className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-bold transition-colors shrink-0"
                              >
                                {busy ? 'Đang khôi phục...' : 'Khôi phục Speaking bản này'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Recent In-App Speaking Edit History */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                      Lịch Sử Chỉnh Sửa Speaking Gần Đây ({restoreSources.history.length})
                    </h4>
                    {restoreSources.history.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">
                        Chưa có mốc lịch sử nào (từ giờ mỗi lần bạn đẩy/sửa Speaking, hệ thống sẽ tự lưu mốc hoàn tác tại đây).
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] overflow-hidden">
                        {restoreSources.history.map(h => {
                          const busy = restoreSubmitting === h.id;
                          return (
                            <div
                              key={h.id}
                              className="px-3.5 py-2.5 bg-white dark:bg-[#18181B] flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                                  {new Date(h.savedAt).toLocaleString('vi-VN')} · {h.actor}
                                </p>
                                <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">{h.summary}</p>
                              </div>
                              <button
                                type="button"
                                disabled={Boolean(restoreSubmitting)}
                                onClick={() => handleConfirmRestoreSpeaking({ source: 'history', snapshotId: h.id }, h.id)}
                                className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] disabled:opacity-50 text-white text-xs font-bold transition-colors shrink-0"
                              >
                                {busy ? 'Đang hoàn tác...' : 'Hoàn tác về mốc này'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Local .bak fallback */}
                  {restoreSources.hasLocalBak && (
                    <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2">
                      <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        File dự phòng cục bộ gần nhất trên máy chủ (<code>.bak</code>)
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(restoreSubmitting)}
                        onClick={() => handleConfirmRestoreSpeaking({ source: 'local_bak' }, 'local_bak')}
                        className="px-3 py-1.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                      >
                        {restoreSubmitting === 'local_bak' ? 'Đang khôi phục...' : 'Khôi phục từ .bak'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Class Assignment Modal for Speaking Drive Folders */}
      <AssignFolderModal
        isOpen={Boolean(assignModalTarget)}
        folderLabel={assignModalTarget?.label || ''}
        itemCount={assignModalTarget?.count || 0}
        itemUnit={assignModalTarget?.unit || 'nhóm'}
        classesDb={classesDb}
        initialClassIds={assignModalTarget?.initialClassIds || []}
        showModeToggle={assignModalTarget?.scope === 'part'}
        showPublishOption={false}
        showNotifyOption={false}
        showScheduleOption={false}
        subtitle={
          assignModalTarget?.scope === 'part'
            ? `Giao một lượt toàn bộ ${assignModalTarget.count} thư mục nhóm trong Part ${activePartNumber} cho lớp học.`
            : 'Chỉ học viên trong lớp được chọn (hoặc Tất cả học viên) mới nhìn thấy thư mục Speaking này.'
        }
        onClose={() => setAssignModalTarget(null)}
        onConfirm={handleConfirmSpeakingAssign}
      />
    </section>
  );
}
