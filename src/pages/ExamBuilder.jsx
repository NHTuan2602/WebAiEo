import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Copy,
  EyeOff,
  FileText,
  Globe,
  Hash,
  Headphones,
  HelpCircle,
  Image,
  KeyRound,
  Layers,
  Lock,
  Mic,
  PenTool,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
  Users,
  X
} from 'lucide-react';
import { formatVndCurrency } from '../constants/profileCustomization';
import {
  DAILY_LISTENING_SUBCATEGORIES,
  DAILY_READING_SUBCATEGORIES,
  DAILY_WRITING_T1_SUBCATEGORIES,
  DAILY_WRITING_T2_SUBCATEGORIES,
  DAILY_WRITING_T2_TOPICS,
  DAILY_WRITING_T2_QUESTION_TYPES,
  PRESET_TEST_HASHTAGS,
  formatViDateTime,
  getEffectiveTestHashtags,
  getListeningTracks,
  getReadingPassages,
  getSpeakingQuestionItems,
  getVietnamTodayDateKey,
  normalizeExamConfig,
  normalizeSingleHashtag,
  normalizeSpeakingSection,
  normalizeTestHashtags,
  parseScheduleTimestamp,
  toDatetimeLocalInputValue
} from '../constants/seedData';
import { applyAnswerKeyTextToQuestions, syncClozeBlanksWithQuestions } from '../utils/clozeHelpers';
import {
  countExamQuestionSlots,
  getQuestionDisplayNumber,
  reconcileScopedClozeAndQuestions,
  sortClozeTextSectionsByBlankNumber
} from '../utils/examUiHelpers';
import { clearBuilderDraft } from '../utils/sessionPersistence';
import { generateAiIllustrationDataUrl } from '../utils/geminiGrader';
import BuilderGuideBanner, { BuilderGuideModal } from '../components/teacher/BuilderGuideAssistant';
import AiWritingExtractorPanel from '../components/teacher/AiWritingExtractorPanel';
import QuickThreePdfImporter from '../components/teacher/QuickThreePdfImporter';
import SkillQuestionWorkspace from '../components/teacher/SkillQuestionWorkspace';
import SpeakingBuilderPanel from '../components/teacher/SpeakingBuilderPanel';
import QuickPassageSplitModal from '../components/teacher/QuickPassageSplitModal';

export default function ExamBuilder({
  addQuestionToSkill,
  aiApiKey,
  aiConfigured = false,
  builderListeningIdx,
  builderReadingIdx,
  builderTab,
  classesDb = {},
  currentUser,
  defaultExamPriceVnd = 100000,
  editingTest,
  handleAudioFileUpload,
  handleListeningImageUpload,
  handleReadingImageUpload,
  handleSaveTestBuilder,
  handleWritingTask1ImageUpload,
  previousView = 'TEACHER_DASHBOARD',
  removeQuestionFromSkill,
  setApiTestState,
  setBuilderListeningIdx,
  setBuilderReadingIdx,
  setBuilderTab,
  setEditingTest,
  setShowApiKeyModal,
  setTestForm,
  setView,
  setZoomedReadingImg,
  showToast,
  testForm,
  updateListeningTrackField,
  updateOptionInSkill,
  updateQuestionInSkill,
  updateReadingPassageField
}) {
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showAdvancedListeningExtras, setShowAdvancedListeningExtras] = useState(false);
  const [showAdvancedReadingImg, setShowAdvancedReadingImg] = useState(false);
  const [filterListeningByTrack, setFilterListeningByTrack] = useState(true);
  const [filterReadingByPassage, setFilterReadingByPassage] = useState(false);
  const [questionTabBySkill, setQuestionTabBySkill] = useState({ listening: 'all', reading: 'all' });
  const [sourceFilterBySkill, setSourceFilterBySkill] = useState({ listening: 'all', reading: 'all' });
  const [customHashtagInput, setCustomHashtagInput] = useState('');
  const [showPassageSplitModal, setShowPassageSplitModal] = useState(false);

  const handleApplyPassageSplit = ({ p1End = 13, p2End = 26 } = {}) => {
    const p1E = Math.max(1, Number(p1End) || 13);
    const p2E = Math.max(p1E + 1, Number(p2End) || 26);

    setTestForm(prev => {
      const currentPassages = getReadingPassages(prev.reading);
      const nextPassages = [...currentPassages];
      const defaultTitles = [
        'Bài 1: Reading Passage 1',
        'Bài 2: Reading Passage 2',
        'Bài 3: Reading Passage 3'
      ];
      while (nextPassages.length < 3) {
        const nextNum = nextPassages.length + 1;
        nextPassages.push({
          id: `passage-${Date.now()}-${nextNum}`,
          title: defaultTitles[nextNum - 1] || `Bài ${nextNum}: Reading Passage ${nextNum}`,
          imageUrl: '',
          imageFileName: '',
          passageText: '',
          clozeText: ''
        });
      }

      const currentQuestions = Array.isArray(prev.reading?.questions) ? prev.reading.questions : [];
      const updatedQuestions = currentQuestions.map((q, idx) => {
        let num = idx + 1;
        if (typeof q?.questionNumber === 'number' && q.questionNumber > 0) {
          num = q.questionNumber;
        } else if (typeof q?.blankNum === 'number' && q.blankNum > 0) {
          num = q.blankNum;
        } else {
          const match = String(q?.question || '').trim().match(/^(?:(?:questions?|q|câu)\s*)?(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?=\b|\s|[.):])/i);
          if (match) {
            const parsedNum = Number(match[1]);
            if (Number.isFinite(parsedNum) && parsedNum > 0) num = parsedNum;
          }
        }

        let targetPassageIdx = 0;
        if (num > p2E) {
          targetPassageIdx = 2;
        } else if (num > p1E) {
          targetPassageIdx = 1;
        } else {
          targetPassageIdx = 0;
        }

        return {
          ...q,
          passageIdx: targetPassageIdx
        };
      });

      const reconciled = reconcileScopedClozeAndQuestions({
        items: nextPassages,
        allQuestions: updatedQuestions,
        scopeField: 'passageIdx'
      });
      const finalPassages = reconciled.items;
      const finalQuestions = reconciled.questions;
      const p1Count = countExamQuestionSlots(finalQuestions.filter(q => q.passageIdx === 0));
      const p2Count = countExamQuestionSlots(finalQuestions.filter(q => q.passageIdx === 1));
      const p3Count = countExamQuestionSlots(finalQuestions.filter(q => q.passageIdx === 2));
      const totalSlots = p1Count + p2Count + p3Count;

      showToast?.(`Đã chia ${totalSlots} câu: Passage 1 (${p1Count} câu), Passage 2 (${p2Count} câu), Passage 3 (${p3Count} câu)!`);

      return {
        ...prev,
        reading: {
          ...prev.reading,
          passages: finalPassages,
          clozeText: finalPassages[0]?.clozeText || '',
          questions: finalQuestions
        }
      };
    });

    setBuilderReadingIdx(0);
    setShowPassageSplitModal(false);
  };

  const handleQuickSplitListening4Parts = () => {
    setTestForm(prev => {
      const existingTracks = getListeningTracks(prev.listening);
      const nextTracks = [...existingTracks];
      const defaultTitles = [
        'Part 1: Listening Part 1 (Q1–10)',
        'Part 2: Listening Part 2 (Q11–20)',
        'Part 3: Listening Part 3 (Q21–30)',
        'Part 4: Listening Part 4 (Q31–40)'
      ];
      while (nextTracks.length < 4) {
        const nextNum = nextTracks.length + 1;
        nextTracks.push({
          id: `track-${Date.now()}-${nextNum}`,
          title: defaultTitles[nextNum - 1] || `Part ${nextNum}`,
          audioUrl: '',
          audioFileName: '',
          imageUrl: '',
          imageFileName: '',
          contextText: '',
          clozeText: '',
          transcript: ''
        });
      }
      const currentQs = Array.isArray(prev.listening?.questions) ? prev.listening.questions : [];
      const updatedQs = currentQs.map((q, idx) => {
        const num = getQuestionDisplayNumber(q, idx + 1);
        const targetTrackIdx = num <= 10 ? 0 : num <= 20 ? 1 : num <= 30 ? 2 : 3;
        return { ...q, trackIdx: targetTrackIdx };
      });
      const reconciled = reconcileScopedClozeAndQuestions({
        items: nextTracks,
        allQuestions: updatedQs,
        scopeField: 'trackIdx'
      });
      const finalTracks = reconciled.items;
      const finalQs = reconciled.questions;
      const counts = [0, 1, 2, 3].map(i => countExamQuestionSlots(finalQs.filter(q => q.trackIdx === i)));
      showToast?.(
        `Đã chuẩn hóa Listening thành 4 Part: P1 (${counts[0]} câu) · P2 (${counts[1]} câu) · P3 (${counts[2]} câu) · P4 (${counts[3]} câu)!`
      );
      return {
        ...prev,
        listening: {
          ...prev.listening,
          tracks: finalTracks,
          clozeText: finalTracks[0]?.clozeText || '',
          questions: finalQs
        }
      };
    });
    setBuilderListeningIdx(0);
  };

  const updateTestHashtags = (updater) => {
    setTestForm(prev => {
      const current = normalizeTestHashtags(prev.hashtags || prev.speaking?.hashtags || []);
      const nextList = normalizeTestHashtags(typeof updater === 'function' ? updater(current, prev) : updater);
      const isSp = prev.testMode === 'single_skill' && prev.focusSkill === 'speaking';
      return {
        ...prev,
        hashtags: nextList,
        ...(isSp
          ? {
              speaking: {
                ...normalizeSpeakingSection(prev.speaking),
                hashtags: nextList
              }
            }
          : {})
      };
    });
  };

  const togglePresetHashtag = (rawTag) => {
    const clean = normalizeSingleHashtag(rawTag);
    if (!clean) return;
    const lower = clean.toLowerCase();
    setTestForm(prev => {
      const current = normalizeTestHashtags(prev.hashtags || prev.speaking?.hashtags || []);
      const exists = current.some(t => t.toLowerCase() === lower);
      const nextList = exists
        ? current.filter(t => t.toLowerCase() !== lower)
        : normalizeTestHashtags([...current, clean]);
      const isSp = prev.testMode === 'single_skill' && prev.focusSkill === 'speaking';
      const sp = normalizeSpeakingSection(prev.speaking);
      const nextForecast = lower === '#forecast' ? !exists : sp.isForecast;
      return {
        ...prev,
        hashtags: nextList,
        ...(isSp
          ? {
              speaking: {
                ...sp,
                isForecast: nextForecast,
                hashtags: nextList
              }
            }
          : {})
      };
    });
  };

  const handleAddCustomHashtag = () => {
    const clean = normalizeSingleHashtag(customHashtagInput);
    if (!clean) return;
    updateTestHashtags(curr => [...curr, clean]);
    setCustomHashtagInput('');
    showToast?.(`Đã gắn hashtag ${clean} hiển thị bên học sinh!`);
  };

  const sessionKey = `${editingTest?.id || 'new'}::${testForm?.id || 'draft'}`;
  const initialSnapshotRef = useRef({ key: null, json: '' });
  useEffect(() => {
    if (initialSnapshotRef.current.key !== sessionKey) {
      initialSnapshotRef.current = {
        key: sessionKey,
        json: JSON.stringify(testForm || {})
      };
    }
  }, [sessionKey, testForm]);

  const builderBackView = ['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME'].includes(previousView)
    ? previousView
    : 'TEACHER_DASHBOARD';
  const builderBackLabel =
    builderBackView === 'SKILL_HUB'
      ? 'Quay Lại Daily Zone'
      : builderBackView === 'HOME'
      ? 'Quay Lại Phòng Luyện Đề'
      : 'Quay Lại Bảng Điều Khiển Giáo Viên';

  const handleExitBuilder = () => {
    const hasUnsavedChanges =
      initialSnapshotRef.current.key === sessionKey &&
      JSON.stringify(testForm || {}) !== initialSnapshotRef.current.json;
    if (
      hasUnsavedChanges &&
      !window.confirm('Bạn có thay đổi chưa lưu trong trình soạn đề. Rời trang lúc này sẽ mất các chỉnh sửa vừa nhập. Bạn vẫn muốn quay lại?')
    ) {
      return;
    }
    clearBuilderDraft(currentUser?.username);
    setEditingTest(null);
    setView(builderBackView);
  };

  const handleLoadSampleTemplate = () => {
    const hasExistingData =
      Boolean(testForm.title?.trim()) ||
      (testForm.listening?.questions?.length || 0) > 0 ||
      (testForm.reading?.questions?.length || 0) > 0;
    if (
      hasExistingData &&
      !window.confirm(
        'Bạn muốn nạp bộ khung đề mẫu để tham khảo và chỉnh sửa? Dữ liệu bạn đang soạn trên màn hình này sẽ được thay bằng đề mẫu.'
      )
    ) {
      return;
    }
    const stamp = Date.now();
    const sampleCloze = `Questions 1-2
Complete the notes below.
Write ONE WORD AND/OR A NUMBER for each answer.

**CLINIC APPOINTMENT BOOKING**
• Patient surname: {{1}}
• Preferred morning: {{2}}`;

    setTestForm(prev => ({
      ...prev,
      title: 'Đề Tập Soạn IELTS Mini (Mẫu Hướng Dẫn)',
      description: 'Đề mẫu Full 4 kỹ năng ngắn gọn giúp giáo viên dễ xem cấu trúc và sửa lại nội dung.',
      visibility: 'private',
      maxAttempts: 1,
      sequentialMode: false,
      allowEarlyNextSection: true,
      antiCheatEnabled: false,
      sectionOrder: ['listening', 'reading', 'writing', 'speaking'],
      sectionDurations: { listening: 20, reading: 30, writing: 30, speaking: 12 },
      maxAudioPlays: 2,
      allowViewAnswers: true,
      listening: {
        ...prev.listening,
        audioUrl: '',
        audioFileName: '',
        imageUrl: '',
        imageFileName: '',
        contextText: '',
        clozeText: sampleCloze,
        transcript:
          'Receptionist: Good morning, Greenfield Clinic. Could I confirm your appointment details? Caller: Yes, my surname is Miller, M-I-L-L-E-R, and I prefer Tuesday morning if available.',
        tracks: [
          {
            id: `track_tpl_${stamp}`,
            title: 'Part 1: Clinic Booking (Mẫu)',
            audioUrl: '',
            audioFileName: '',
            imageUrl: '',
            imageFileName: '',
            contextText: '',
            clozeText: sampleCloze,
            transcript:
              'Receptionist: Good morning, Greenfield Clinic. Could I confirm your appointment details? Caller: Yes, my surname is Miller, M-I-L-L-E-R, and I prefer Tuesday morning if available.'
          }
        ],
        questions: [
          {
            id: `lq_tpl_1_${stamp}`,
            type: 'fill',
            blankNum: 1,
            trackIdx: 0,
            question: '1. Patient surname: ______',
            options: [],
            correctAnswer: 'Miller|miller'
          },
          {
            id: `lq_tpl_2_${stamp}`,
            type: 'fill',
            blankNum: 2,
            trackIdx: 0,
            question: '2. Preferred morning: ______',
            options: [],
            correctAnswer: 'Tuesday|tuesday'
          }
        ]
      },
      reading: {
        ...prev.reading,
        passageTitle: 'Bài 1: Urban Rooftop Gardens (Mẫu)',
        passageText:
          'Many modern cities are turning flat building rooftops into productive green gardens. These spaces cool concrete roofs by several degrees in summer and provide fresh herbs and vegetables directly to nearby restaurants while absorbing rainwater during heavy storms.',
        clozeText: '',
        imageUrl: '',
        imageFileName: '',
        passages: [
          {
            id: `pass_tpl_${stamp}`,
            title: 'Bài 1: Urban Rooftop Gardens (Mẫu)',
            imageUrl: '',
            imageFileName: '',
            passageText:
              'Many modern cities are turning flat building rooftops into productive green gardens. These spaces cool concrete roofs by several degrees in summer and provide fresh herbs and vegetables directly to nearby restaurants while absorbing rainwater during heavy storms.',
            clozeText: ''
          }
        ],
        questions: [
          {
            id: `rq_tpl_1_${stamp}`,
            type: 'tfng',
            passageIdx: 0,
            question: '1. Rooftop gardens help lower building roof temperatures during summer.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            correctAnswer: 'TRUE'
          },
          {
            id: `rq_tpl_2_${stamp}`,
            type: 'mcq',
            passageIdx: 0,
            question: '2. What environmental benefit is mentioned besides cooling?',
            options: [
              'A. Absorbing heavy storm rainwater',
              'B. Generating wind electricity',
              'C. Filtering underground metro air',
              'D. Eliminating street traffic noise'
            ],
            correctAnswer: 'A. Absorbing heavy storm rainwater'
          }
        ]
      },
      writing: {
        task1: {
          prompt:
            'Task 1: The chart below shows the percentage of households recycling plastic waste between 2015 and 2025. Summarise the main features.',
          minWords: 150,
          imageUrl: '',
          modelAnswer: ''
        },
        task2: {
          prompt:
            'Task 2: Some people believe public transport should be free for all residents in major cities. Do you agree or disagree?',
          minWords: 250,
          modelAnswer: ''
        }
      }
    }));
    setBuilderListeningIdx(0);
    setBuilderReadingIdx(0);
    showToast?.('Đã nạp bộ khung đề mẫu! Hãy bấm xem từng Tab 1–4 rồi sửa chữ theo ý bạn.');
  };

  const applyQuickPreset = (presetType) => {
    const defaultPrice = Math.max(1000, Number(defaultExamPriceVnd) || 100000);
    const currentCfg = normalizeExamConfig(testForm);
    const isSingle = currentCfg.testMode === 'single_skill' && Boolean(currentCfg.focusSkill);
    const isSpeakingSingle = isSingle && currentCfg.focusSkill === 'speaking';

    if (presetType === 'real_exam' || presetType === 'official') {
      setTestForm(prev => {
        const baseTags = normalizeTestHashtags(prev.hashtags || []).filter(
          t => !['#luyệntậptựdo', '#speakingdaily', '#mocktestđịnhkỳ'].includes(t.toLowerCase())
        );
        const nextTags = normalizeTestHashtags(['#ThựcChiến4KỹNăng', '#ThiThật', ...baseTags]);
        return {
          ...prev,
          testMode: 'full_exam',
          focusSkill: null,
          examCategory: 'real_exam',
          sectionOrder: ['listening', 'reading', 'writing', 'speaking'],
          visibility: 'public',
          examPurpose: 'real_exam',
          priceVnd: Number(prev.priceVnd) > 0 && Number(prev.priceVnd) < 300000 ? Number(prev.priceVnd) : defaultPrice,
          hashtags: nextTags,
          maxAttempts: 1,
          sequentialMode: true,
          allowEarlyNextSection: true,
          antiCheatEnabled: true,
          allowInternalCopyPaste: false,
          enableLiveMonitor: false,
          maxViolations: 3,
          allowViewAnswers: false,
          maxAudioPlays: 1,
          sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 }
        };
      });
      showToast?.('Đã áp dụng: Thực Chiến Thi Thật 4 Kỹ Năng (L·R·W·S · 100.000đ hoặc Combo · 1 lượt · Chờ Ms. Như duyệt điểm).');
    } else if (presetType === 'periodic_mock') {
      setTestForm(prev => {
        const baseTags = normalizeTestHashtags(prev.hashtags || []).filter(
          t => !['#luyệntậptựdo', '#speakingdaily', '#thựcchiến4kỹnăng'].includes(t.toLowerCase())
        );
        const nextTags = normalizeTestHashtags(['#MockTestĐịnhKỳ', '#ThiThật', ...baseTags]);
        return {
          ...prev,
          testMode: 'full_exam',
          focusSkill: null,
          examCategory: 'periodic_mock',
          sectionOrder: ['listening', 'reading', 'writing', 'speaking'],
          visibility: 'public',
          examPurpose: 'real_exam',
          priceVnd: 300000,
          hashtags: nextTags,
          maxAttempts: 1,
          sequentialMode: true,
          allowEarlyNextSection: true,
          antiCheatEnabled: true,
          allowInternalCopyPaste: false,
          enableLiveMonitor: true,
          maxViolations: 3,
          allowViewAnswers: false,
          maxAudioPlays: 1,
          sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 }
        };
      });
      showToast?.('Đã áp dụng: Mock Test Định Kỳ Ms. Như (300.000đ · 3 tháng/lần · Full 4 kỹ năng · 1 lượt).');
    } else if (presetType === 'speaking_daily') {
      const todayKey = getVietnamTodayDateKey();
      setTestForm(prev => {
        const sp = normalizeSpeakingSection(prev.speaking);
        const baseTags = normalizeTestHashtags(prev.hashtags || sp.hashtags || []).filter(
          t => !['#thithật', '#cópass', '#teamsắpthi', '#luyệntậptựdo', '#forecast'].includes(t.toLowerCase())
        );
        const nextTags = normalizeTestHashtags(['#DailySpeaking', ...baseTags]);
        return {
          ...prev,
          testMode: 'single_skill',
          focusSkill: 'speaking',
          examCategory: 'daily_zone',
          dailySubCategory: 'speaking_daily',
          sectionOrder: ['speaking'],
          visibility: 'public',
          examPurpose: 'free_practice',
          priceVnd: 0,
          hashtags: nextTags,
          maxAttempts: 0,
          antiCheatEnabled: false,
          allowViewAnswers: true,
          speaking: {
            ...sp,
            speakingTrack: 'daily',
            isForecast: false,
            dailyDate: sp.dailyDate || todayKey,
            dailyMandatory: true,
            hashtags: nextTags
          }
        };
      });
      showToast?.('Đã áp dụng: Daily Speaking (Bài nói hàng ngày trong Daily Zone).');
    } else if (presetType === 'speaking_forecast') {
      setTestForm(prev => {
        const sp = normalizeSpeakingSection(prev.speaking);
        const baseTags = normalizeTestHashtags(prev.hashtags || sp.hashtags || []).filter(
          t => !['#speakingdaily', '#dailyspeaking'].includes(t.toLowerCase())
        );
        const nextTags = normalizeTestHashtags(['#Forecast', '#CayForecastMsNhu', ...baseTags]);
        return {
          ...prev,
          testMode: 'single_skill',
          focusSkill: 'speaking',
          examCategory: 'daily_zone',
          dailySubCategory: 'speaking_forecast',
          sectionOrder: ['speaking'],
          visibility: 'public',
          examPurpose: 'free_practice',
          priceVnd: 0,
          hashtags: nextTags,
          maxAttempts: 0,
          antiCheatEnabled: false,
          allowViewAnswers: true,
          speaking: {
            ...sp,
            speakingTrack: 'general',
            isForecast: true,
            hashtags: nextTags
          }
        };
      });
      showToast?.('Đã áp dụng: Cày Forecast Cùng Ms. Như (Daily Zone).');
    } else if (presetType === 'paid_practice') {
      const chosenPrice = Number(testForm.priceVnd) > 0 ? Number(testForm.priceVnd) : defaultPrice;
      setTestForm(prev => ({
        ...prev,
        testMode: 'full_exam',
        focusSkill: null,
        examCategory: chosenPrice >= 300000 ? 'periodic_mock' : 'real_exam',
        sectionOrder: ['listening', 'reading', 'writing', 'speaking'],
        visibility: 'public',
        examPurpose: 'real_exam',
        priceVnd: chosenPrice,
        maxAttempts: 1,
        sequentialMode: true,
        allowEarlyNextSection: true,
        antiCheatEnabled: true,
        allowInternalCopyPaste: false,
        allowViewAnswers: false,
        maxAudioPlays: 1,
        sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 }
      }));
      showToast?.(`Đã áp dụng: Chi phí test ${formatVndCurrency(chosenPrice)} · Full 4 kỹ năng · 1 lượt.`);
    } else if (presetType === 'free_practice' || presetType === 'practice') {
      setTestForm(prev => {
        const sp = normalizeSpeakingSection(prev.speaking);
        const baseTags = normalizeTestHashtags(prev.hashtags || sp.hashtags || []).filter(
          t => !['#thithật', '#cópass', '#teamsắpthi', '#speakingdaily'].includes(t.toLowerCase())
        );
        const nextTags = normalizeTestHashtags(['#DailyZone', ...baseTags]);
        const isWritingSingle = isSingle && prev.focusSkill === 'writing';
        return {
          ...prev,
          visibility: 'public',
          examCategory: isSingle ? 'daily_zone' : 'real_exam',
          examPurpose: 'free_practice',
          priceVnd: 0,
          hashtags: nextTags,
          maxAttempts: isSingle ? 0 : 1,
          sequentialMode: !isSingle,
          allowEarlyNextSection: true,
          antiCheatEnabled: isWritingSingle,
          antiCheatExplicitlyDisabled: false,
          allowInternalCopyPaste: isWritingSingle ? false : true,
          allowViewAnswers: true,
          maxAudioPlays: 3,
          sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 },
          ...(isSpeakingSingle
            ? {
                speaking: {
                  ...sp,
                  speakingTrack: 'general',
                  roomPassword: '',
                  hasRoomPassword: false,
                  hashtags: nextTags
                }
              }
            : {})
        };
      });
      showToast?.('Đã áp dụng chế độ: Luyện Tập Miễn Phí (Gắn #LuyệnTậpTựDo · làm nhiều lần, mở đáp án).');
    } else {
      setTestForm(prev => {
        const isWritingSingle = prev.testMode === 'single_skill' && prev.focusSkill === 'writing';
        return {
          ...prev,
          visibility: 'private',
          examPurpose: 'draft',
          antiCheatEnabled: isWritingSingle,
          ...(isWritingSingle ? { allowInternalCopyPaste: false, antiCheatExplicitlyDisabled: false } : {})
        };
      });
      showToast?.('Đã đặt về Nháp Chỉ Mình Tôi (học sinh chưa nhìn thấy đề này).', 'info');
    }
  };
  const handleSyncClozeQuestions = (skill, scopeField, scopeIdx, clozeText) => {
    setTestForm(prev => {
      const synced = syncClozeBlanksWithQuestions({
        clozeText,
        existingQuestions: prev[skill]?.questions || [],
        scopeField,
        scopeIdx,
        skill
      });
      return {
        ...prev,
        [skill]: {
          ...prev[skill],
          questions: synced
        }
      };
    });
    showToast?.('Đã đồng bộ các ô đục lỗ sang danh sách câu hỏi chấm điểm!');
  };

  const handleQuickAnswerKeyText = (skill, scopeField, scopeIdx, rawText, opts = {}) => {
    const currentQuestions = testForm[skill]?.questions || [];
    const result = applyAnswerKeyTextToQuestions(
      rawText,
      currentQuestions,
      scopeField,
      scopeIdx,
      { allScopes: Boolean(opts?.allScopes) }
    );
    const matchedSlots = Number(result.matchedSlots || result.matchedCount || 0);
    const totalSlots = Number(result.totalSlots || countExamQuestionSlots(currentQuestions));
    if (matchedSlots > 0) {
      setTestForm(prev => {
        const freshResult = applyAnswerKeyTextToQuestions(
          rawText,
          prev[skill]?.questions || [],
          scopeField,
          scopeIdx,
          { allScopes: Boolean(opts?.allScopes) }
        );
        return {
          ...prev,
          [skill]: {
            ...prev[skill],
            questions: freshResult.updated
          }
        };
      });
      showToast?.(
        totalSlots > 0
          ? `Đã tự động điền ${matchedSlots}/${totalSlots} đáp án vào danh sách câu hỏi!`
          : `Đã tự động điền ${matchedSlots} đáp án vào danh sách câu hỏi!`
      );
    } else {
      showToast?.('Chưa khớp được số câu nào. Hãy đảm bảo đã có danh sách câu hỏi hoặc dán mỗi đáp án 1 dòng (hỗ trợ cả không đánh số).', 'info');
    }
    return matchedSlots;
  };

  const handleSyncOptionsToGroup = (skill, scopeField, scopeIdx, sourceQuestionId, overrideOptions = null) => {
    let syncedCount = 0;
    setTestForm(prev => {
      const prevQs = Array.isArray(prev[skill]?.questions) ? prev[skill].questions : [];
      const sourceQ = prevQs.find(q => q.id === sourceQuestionId);
      const effectiveSourceOpts =
        Array.isArray(overrideOptions) && overrideOptions.length > 0
          ? overrideOptions
          : sourceQ?.options;
      if (!sourceQ || !Array.isArray(effectiveSourceOpts) || effectiveSourceOpts.length === 0) return prev;
      const targetType = sourceQ.type;
      const isMapLike = targetType === 'map_diagram' || targetType === 'diagram_label';
      const targetScope = sourceQ[scopeField];
      const nextOpts = effectiveSourceOpts
        .map(o => String(o ?? '').replace(/\u00a0/g, ' ').trim())
        .filter(Boolean);
      const lastLetter = nextOpts[nextOpts.length - 1] || 'I';
      const rawInst = sourceQ.instruction || '';
      const nextInstruction =
        isMapLike && rawInst
          ? rawInst.replace(/\bA\s*[-–—]\s*[F-L]\b/g, `A–${lastLetter}`)
          : rawInst;
      const sharedImageUrl = isMapLike ? (sourceQ.imageUrl || '') : '';

      const nextQs = prevQs.map(q => {
        if (q.id === sourceQuestionId) {
          return {
            ...q,
            options: [...nextOpts],
            ...(nextInstruction ? { instruction: nextInstruction } : {})
          };
        }
        const sameScope =
          typeof targetScope !== 'number' ||
          typeof q[scopeField] !== 'number' ||
          q[scopeField] === targetScope;
        const sameTypeGroup =
          q.type === targetType ||
          (isMapLike && (q.type === 'map_diagram' || q.type === 'diagram_label'));
        if (!sameScope || !sameTypeGroup) return q;
        syncedCount += 1;
        return {
          ...q,
          options: [...nextOpts],
          ...(nextInstruction ? { instruction: nextInstruction } : {}),
          ...(sharedImageUrl && !q.imageUrl ? { imageUrl: sharedImageUrl } : {})
        };
      });
      return {
        ...prev,
        [skill]: {
          ...prev[skill],
          questions: nextQs
        }
      };
    });
    if (syncedCount > 0) {
      showToast?.(`Đã đồng bộ Khung Đáp Án (A, B, C...) sang ${syncedCount} câu cùng nhóm để hiển thị 1 khung chung chuẩn Cambridge!`);
    } else if (!overrideOptions) {
      showToast?.('Chưa có câu hỏi nào khác cùng dạng trong phần này để đồng bộ khung đáp án.', 'info');
    }
  };

  const handleApplyFlowchartBoxTemplate = (skill, scopeField, scopeIdx, flowchartClozeText, wordBoxOptions = []) => {
    setTestForm(prev => {
      const prevSkill = prev[skill] || {};
      const currentCloze =
        skill === 'listening'
          ? getListeningTracks(prev.listening)[scopeIdx]?.clozeText || ''
          : getReadingPassages(prev.reading)[scopeIdx]?.clozeText || '';
      const nextCloze = currentCloze.trim()
        ? `${currentCloze.trim()}\n\n${flowchartClozeText}`
        : flowchartClozeText;

      const templateBlanks = new Set(
        [...flowchartClozeText.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map(m => Number(m[1]))
      );

      let synced = syncClozeBlanksWithQuestions({
        clozeText: nextCloze,
        existingQuestions: prevSkill.questions || [],
        scopeField,
        scopeIdx,
        skill
      });

      if (Array.isArray(wordBoxOptions) && wordBoxOptions.length > 0) {
        synced = synced.map(q => {
          if (typeof q.blankNum === 'number' && templateBlanks.has(q.blankNum)) {
            return {
              ...q,
              type: 'flowchart_completion',
              options: [...wordBoxOptions],
              instruction:
                'Complete the flowchart below. Choose FIVE answers from the box and write the correct letter, A - H, next to Questions 26 - 30.',
              correctAnswer: q.correctAnswer || wordBoxOptions[0]
            };
          }
          return q;
        });
      }

      if (skill === 'listening') {
        const tracks = getListeningTracks(prev.listening).map((tr, i) =>
          i === scopeIdx ? { ...tr, clozeText: nextCloze } : tr
        );
        return {
          ...prev,
          listening: {
            ...prevSkill,
            tracks,
            clozeText: tracks[0]?.clozeText || '',
            questions: synced
          }
        };
      }

      const passages = getReadingPassages(prev.reading).map((p, i) =>
        i === scopeIdx ? { ...p, clozeText: nextCloze } : p
      );
      return {
        ...prev,
        reading: {
          ...prevSkill,
          passages,
          clozeText: passages[0]?.clozeText || '',
          questions: synced
        }
      };
    });
    showToast?.('Đã chèn Mẫu Lưu Đồ (Flow-chart) kèm Hộp từ A–H 2 cột và các ô chọn [ — ▾ ] chuẩn Cambridge!');
  };

  const handleInsertCambridgePattern = (skill, scopeField, scopeIdx, patternId) => {
    const stamp = Date.now();
    const existingQsForSkill = Array.isArray(testForm?.[skill]?.questions) ? testForm[skill].questions : [];
    const existingMaxNums = existingQsForSkill.map((q, idx) => {
      const start = getQuestionDisplayNumber(q, idx + 1);
      const end = Number(q?.questionEndNumber) > start ? Number(q.questionEndNumber) : start;
      return end;
    });
    const computedStartNum = existingMaxNums.length > 0 ? Math.max(...existingMaxNums) + 1 : 1;

    if (patternId === 'flowchart_box_ah') {
      const f1 = computedStartNum;
      const f2 = f1 + 1;
      const f3 = f1 + 2;
      const f4 = f1 + 3;
      const f5 = f1 + 4;
      const flowTpl = `Questions ${f1}-${f5}
Complete the flowchart below. Choose FIVE answers from the box and write the correct letter, A - H, next to Questions ${f1} - ${f5}.

Choose mice which are all the same {{${f1}}}
↓
Divide the mice into two groups, each with a different {{${f2}}}
↓
Put each group in a separate cage.
Feed group A commercial mouse food.
Feed group B the same, but also sugar contained in {{${f3}}}
↓
Take measurements using an electronic scale.
Place them in a weighing chamber to prevent {{${f4}}}
↓
Do all necessary {{${f5}}}`;
      const boxOpts = [
        'A size',
        'B escape',
        'C age',
        'D water',
        'E cereal',
        'F calculations',
        'G changes',
        'H colour'
      ];
      handleApplyFlowchartBoxTemplate(skill, scopeField, scopeIdx, flowTpl, boxOpts);
      return;
    }

    if (patternId === 'table_completion') {
      const tStart = computedStartNum;
      const tEnd = tStart + 9;
      const tableTpl = `Questions ${tStart}-${tEnd}
Complete the table below.
Write ONE WORD AND/OR A NUMBER for each answer.

| Name of restaurant | Location | Reason for recommendation | Other comments |
| --- | --- | --- | --- |
| The Junction | Greyson Street, near the station | Good for people who are especially keen on {{${tStart}}} | • Quite expensive<br>• The {{${tStart + 1}}} is a good place for a drink |
| Paloma | In Bow Street next to the cinema | {{${tStart + 2}}} food, good for sharing | • Staff are very friendly<br>• Need to pay £50 deposit<br>• A limited selection of {{${tStart + 3}}} food on the menu |
| The {{${tStart + 4}}} | At the top of a {{${tStart + 5}}} | • A famous chef<br>• All the {{${tStart + 6}}} are very good<br>• Only uses {{${tStart + 7}}} ingredients | • Set lunch costs: £ {{${tStart + 8}}} per person<br>• Portions probably of {{${tStart + 9}}} size |`;

      setTestForm(prev => {
        const prevSkill = prev[skill] || {};
        const currentCloze =
          skill === 'listening'
            ? getListeningTracks(prev.listening)[scopeIdx]?.clozeText || ''
            : getReadingPassages(prev.reading)[scopeIdx]?.clozeText || '';
        const nextCloze = currentCloze.trim()
          ? `${currentCloze.trim()}\n\n${tableTpl}`
          : tableTpl;
        const synced = syncClozeBlanksWithQuestions({
          clozeText: nextCloze,
          existingQuestions: prevSkill.questions || [],
          scopeField,
          scopeIdx,
          skill
        });
        if (skill === 'listening') {
          const tracks = getListeningTracks(prev.listening).map((tr, i) =>
            i === scopeIdx ? { ...tr, clozeText: nextCloze } : tr
          );
          return {
            ...prev,
            listening: {
              ...prevSkill,
              tracks,
              clozeText: tracks[0]?.clozeText || '',
              questions: synced
            }
          };
        }
        const passages = getReadingPassages(prev.reading).map((p, i) =>
          i === scopeIdx ? { ...p, clozeText: nextCloze } : p
        );
        return {
          ...prev,
          reading: {
            ...prevSkill,
            passages,
            clozeText: passages[0]?.clozeText || '',
            questions: synced
          }
        };
      });
      showToast?.('Đã chèn Mẫu Bảng (Table Completion) kẻ khung đen 4 cột kèm 10 ô điền từ chuẩn Cambridge!');
      return;
    }

    setTestForm(prev => {
      const prevSkill = prev[skill] || {};
      const prevQs = Array.isArray(prevSkill.questions) ? prevSkill.questions : [];
      const existingNums = prevQs.map((q, idx) => {
        const start = getQuestionDisplayNumber(q, idx + 1);
        const end = Number(q?.questionEndNumber) > start ? Number(q.questionEndNumber) : start;
        return end;
      });
      const baseNextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;

      let newQuestions = [];
      if (patternId === 'mcq_single_abc') {
        const sampleStems = [
          'Carly says the quality of information on the internet regarding family history is good because',
          "What advice does Carly's tutor give her about source of information?",
          'What do the speakers agree about methodology?'
        ];
        const sampleOptsList = [
          [
            'A. different websites provide a range of information',
            'B. many people have contributed to the information',
            'C. the information is sometimes needed for legal reasons'
          ],
          [
            'A. refer to reliable books',
            'B. contact a local teacher',
            'C. join an internet discussion group'
          ],
          [
            'A. Tracing male ancestors enables researchers to go back a long way',
            'B. Tracing female ancestors provides detailed family histories',
            'C. Tracing male and female ancestors is rewarding'
          ]
        ];
        newQuestions = sampleStems.map((stem, i) => {
          const qNum = baseNextNum + i;
          return {
            id: `${skill[0]}q_pat_mcq_${stamp}_${i}`,
            type: 'mcq',
            source: 'manual',
            [scopeField]: scopeIdx,
            questionNumber: qNum,
            questionEndNumber: qNum,
            requiredSelections: 1,
            instruction: 'Choose the correct answer.',
            question: `${qNum}. ${stem}`,
            options: sampleOptsList[i],
            correctAnswer: sampleOptsList[i][0],
            correctAnswers: [sampleOptsList[i][0]]
          };
        });
      } else if (patternId === 'matching_box_dropdown') {
        const sharedBox = [
          'A. All the members must do it.',
          'B. Members have the option of doing it.',
          'C. The organiser is responsible for doing it.'
        ];
        const items = [
          'Taking tents',
          'Booking campsites',
          'Taking bicycles',
          'Buying train tickets'
        ];
        const startN = baseNextNum;
        const endN = baseNextNum + items.length - 1;
        newQuestions = items.map((itemText, i) => {
          const qNum = startN + i;
          return {
            id: `${skill[0]}q_pat_match_${stamp}_${i}`,
            type: 'matching',
            source: 'manual',
            [scopeField]: scopeIdx,
            questionNumber: qNum,
            questionEndNumber: qNum,
            instruction: `What does the organiser tell the members about who should do each of the following tasks? Choose the correct letter, A, B or C, next to Questions ${startN}–${endN}.`,
            question: `${qNum}. ${itemText}`,
            options: [...sharedBox],
            correctAnswer: sharedBox[i % sharedBox.length]
          };
        });
      } else if (patternId === 'mcq_multi_three') {
        const startN = baseNextNum;
        const endN = baseNextNum + 2;
        const multiOpts = [
          'A. Communication Skills',
          'B. Data Collection',
          'C. Discourse Analysis',
          'D. Language and Society',
          'E. Phonology',
          'F. Psycholinguistics',
          'G. Research Methodology',
          'H. Social Interaction'
        ];
        newQuestions = [
          {
            id: `${skill[0]}q_pat_multi_${stamp}`,
            type: 'mcq',
            source: 'manual',
            [scopeField]: scopeIdx,
            questionNumber: startN,
            questionEndNumber: endN,
            requiredSelections: 3,
            instruction: 'Choose THREE correct answers.',
            question: `${startN}–${endN}. Which THREE modules will Karen study next year?`,
            options: multiOpts,
            correctAnswer: multiOpts[0],
            correctAnswers: [multiOpts[0], multiOpts[2], multiOpts[5]]
          }
        ];
      }

      return {
        ...prev,
        [skill]: {
          ...prevSkill,
          questions: [...prevQs, ...newQuestions]
        }
      };
    });

    if (patternId === 'mcq_single_abc') {
      showToast?.('Đã thêm nhóm câu Trắc nghiệm 1 đáp án (A, B, C) chuẩn Cambridge!');
    } else if (patternId === 'matching_box_dropdown') {
      showToast?.('Đã thêm nhóm câu Nối thông tin có Khung A–C + Ô chọn [ — ▾ ] chuẩn Cambridge!');
    } else if (patternId === 'mcq_multi_three') {
      showToast?.('Đã thêm nhóm câu Chọn 3 đáp án đúng (Choose THREE • A–H) chuẩn Cambridge!');
    }
  };

  const handleAssignImageToQuestionRange = (skill, fromNum, toNum, imageUrl, options = {}) => {
    const start = Math.min(Number(fromNum) || 0, Number(toNum) || 0);
    const end = Math.max(Number(fromNum) || 0, Number(toNum) || 0);
    if (start <= 0 || end < start) return 0;

    const convertToMapMatrix = Boolean(options?.convertToMapMatrix && imageUrl);
    const maxLetterChar = String(options?.maxLetter || 'I').trim().toUpperCase().charCodeAt(0);
    const safeMaxCode = Number.isFinite(maxLetterChar) && maxLetterChar >= 68 && maxLetterChar <= 76 ? maxLetterChar : 73; // 'I'
    const letterOptions = [];
    for (let code = 65; code <= safeMaxCode; code += 1) {
      letterOptions.push(String.fromCharCode(code));
    }
    const lastLetter = letterOptions[letterOptions.length - 1] || 'I';
    const rangeText = start === end ? `${start}` : `${start}–${end}`;

    const stripRangeTokensFromCloze = (text = '') => {
      if (!text || !convertToMapMatrix) return text;
      return String(text)
        .split('\n')
        .filter(line => {
          const matches = [...line.matchAll(/\{\{\s*(\d+)\s*\}\}/g)];
          if (matches.length === 0) return true;
          return !matches.every(m => {
            const n = Number(m[1]);
            return n >= start && n <= end;
          });
        })
        .map(line =>
          line.replace(/\{\{\s*(\d+)\s*\}\}/g, (full, digits) => {
            const n = Number(digits);
            return n >= start && n <= end ? `(${n})` : full;
          })
        )
        .join('\n');
    };

    let updatedCount = 0;
    setTestForm(prev => {
      const prevSkill = prev[skill] || {};
      const prevQs = Array.isArray(prevSkill.questions) ? prevSkill.questions : [];
      const nextQs = prevQs.map((q, idx) => {
        const qNum = getQuestionDisplayNumber(q, idx + 1);
        const qEnd = Number(q?.questionEndNumber) > qNum ? Number(q.questionEndNumber) : qNum;
        const overlaps = qNum <= end && qEnd >= start;
        if (!overlaps) return q;
        updatedCount += 1;
        if (!convertToMapMatrix) {
          return { ...q, imageUrl: imageUrl || '' };
        }
        const existingAns = String(q.correctAnswer || '').trim();
        const matchedLetter = letterOptions.find(l => l.toLowerCase() === existingAns.toLowerCase()) || existingAns;
        const nextQ = {
          ...q,
          type: 'map_diagram',
          imageUrl: imageUrl || '',
          options: letterOptions,
          requiredSelections: 1,
          questionNumber: qNum,
          questionEndNumber: qNum,
          instruction: `Label the map below. Choose the correct letter, A–${lastLetter}, next to questions ${rangeText}.`,
          wordLimit: 'CHỌN CHỮ CÁI TRÊN BẢN ĐỒ',
          correctAnswer: matchedLetter,
          correctAnswers: matchedLetter ? [matchedLetter] : []
        };
        delete nextQ.blankNum;
        return nextQ;
      });

      const nextSkill = {
        ...prevSkill,
        questions: nextQs
      };
      if (convertToMapMatrix) {
        if (typeof nextSkill.clozeText === 'string' && nextSkill.clozeText) {
          nextSkill.clozeText = stripRangeTokensFromCloze(nextSkill.clozeText);
        }
        if (Array.isArray(nextSkill.tracks)) {
          nextSkill.tracks = nextSkill.tracks.map(tr =>
            typeof tr?.clozeText === 'string' && tr.clozeText
              ? { ...tr, clozeText: stripRangeTokensFromCloze(tr.clozeText) }
              : tr
          );
        }
        if (Array.isArray(nextSkill.passages)) {
          nextSkill.passages = nextSkill.passages.map(p =>
            typeof p?.clozeText === 'string' && p.clozeText
              ? { ...p, clozeText: stripRangeTokensFromCloze(p.clozeText) }
              : p
          );
        }
      }

      return {
        ...prev,
        [skill]: nextSkill
      };
    });

    if (updatedCount > 0) {
      showToast?.(
        imageUrl
          ? convertToMapMatrix
            ? `Đã gắn bản đồ & chuyển ${updatedCount} câu (Câu ${start}–${end}) sang Bảng Chọn Chữ Cái A–${lastLetter} chuẩn Cambridge!`
            : `Đã gắn hình ảnh vào ${updatedCount} câu (Câu ${start}–${end})! Ảnh sẽ hiển thị bên trái nhóm câu này khi thi.`
          : `Đã gỡ hình ảnh khỏi ${updatedCount} câu (Câu ${start}–${end}).`
      );
    } else {
      showToast?.(`Không tìm thấy câu hỏi nào trong khoảng Câu ${start}–${end}.`, 'info');
    }
    return updatedCount;
  };

  const sortQuestionsListByNumber = (questionsList = [], scopeField = 'trackIdx') => {
    return [...(Array.isArray(questionsList) ? questionsList : [])]
      .map((q, idx) => ({
        q,
        idx,
        scopeVal: typeof q?.[scopeField] === 'number' ? q[scopeField] : 0,
        qNum: getQuestionDisplayNumber(q, idx + 1)
      }))
      .sort((a, b) => a.scopeVal - b.scopeVal || a.qNum - b.qNum || a.idx - b.idx)
      .map(item => item.q);
  };

  const handleSortSkillQuestionsByNumber = (skill) => {
    const scopeField = skill === 'reading' ? 'passageIdx' : 'trackIdx';
    setTestForm(prev => {
      const currentQs = prev[skill]?.questions || [];
      const sortedQs = sortQuestionsListByNumber(currentQs, scopeField);
      if (skill === 'listening') {
        const tracks = getListeningTracks(prev.listening).map(tr => ({
          ...tr,
          clozeText: sortClozeTextSectionsByBlankNumber(tr.clozeText || '')
        }));
        const first = tracks[0] || {};
        return {
          ...prev,
          listening: {
            ...prev.listening,
            tracks,
            clozeText: first.clozeText || '',
            questions: sortedQs
          }
        };
      }
      const passages = getReadingPassages(prev.reading).map(p => ({
        ...p,
        clozeText: sortClozeTextSectionsByBlankNumber(p.clozeText || '')
      }));
      const first = passages[0] || {};
      return {
        ...prev,
        reading: {
          ...prev.reading,
          passages,
          clozeText: first.clozeText || '',
          questions: sortedQs
        }
      };
    });
    showToast?.('Đã sắp xếp toàn bộ câu hỏi & phần đục lỗ theo đúng thứ tự số câu (1 → 40)!');
  };

  const handleApplyAiExtraction = (skill, scopeField, scopeIdx, extracted, { replaceScope = true }) => {
    const stampedQuestions = (extracted.questions || []).map((q, idx) => ({
      id: `${skill[0]}q_ai_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      type: q.type || 'fill',
      source: 'ai',
      ...(typeof q.blankNum === 'number' ? { blankNum: q.blankNum } : {}),
      ...(typeof q.questionNumber === 'number' ? { questionNumber: q.questionNumber } : {}),
      ...(typeof q.questionEndNumber === 'number' ? { questionEndNumber: q.questionEndNumber } : {}),
      ...(q.wordLimit ? { wordLimit: q.wordLimit } : {}),
      ...(q.instruction ? { instruction: q.instruction } : {}),
      ...(q.hasNB ? { hasNB: true } : {}),
      [scopeField]: scopeIdx,
      question: q.question || `${q.questionNumber || q.blankNum || idx + 1}. Câu hỏi`,
      options: q.options || [],
      correctAnswer: q.correctAnswer || q.correctAnswers?.[0] || '',
      requiredSelections: q.type === 'mcq' ? Math.max(1, q.correctAnswers?.length || 1) : 1,
      ...(Array.isArray(q.correctAnswers) ? { correctAnswers: q.correctAnswers } : {})
    }));

    setTestForm(prev => {
      const currentQs = prev[skill]?.questions || [];
      const hasScoped = currentQs.some(q => typeof q?.[scopeField] === 'number');
      const retainedQs = replaceScope
        ? currentQs.filter(q => {
            if (!hasScoped) return false;
            return typeof q?.[scopeField] === 'number' && q[scopeField] !== scopeIdx;
          })
        : currentQs;

      const resolveNextClozeText = (existingCloze = '') => {
        if (extracted.clozeText === undefined) return sortClozeTextSectionsByBlankNumber(existingCloze);
        const newCloze = String(extracted.clozeText || '').trim();
        if (replaceScope) return sortClozeTextSectionsByBlankNumber(newCloze);
        const oldCloze = String(existingCloze || '').trim();
        const combined = [oldCloze, newCloze].filter(Boolean).join('\n\n');
        return sortClozeTextSectionsByBlankNumber(combined);
      };

      const activeExistingCloze =
        skill === 'listening'
          ? (getListeningTracks(prev.listening)[scopeIdx]?.clozeText || '')
          : (getReadingPassages(prev.reading)[scopeIdx]?.clozeText || '');
      const effectiveClozeText = resolveNextClozeText(activeExistingCloze);

      let mergedQs = [...retainedQs, ...stampedQuestions];
      if (effectiveClozeText) {
        mergedQs = syncClozeBlanksWithQuestions({
          clozeText: effectiveClozeText,
          existingQuestions: mergedQs,
          scopeField,
          scopeIdx,
          skill,
          defaultSource: 'ai'
        });
      }
      mergedQs = sortQuestionsListByNumber(mergedQs, scopeField);

      if (skill === 'listening') {
        const tracks = getListeningTracks(prev.listening);
        const updatedTracks = tracks.map((tr, i) =>
          i === scopeIdx
            ? {
                ...tr,
                title: extracted.title || tr.title,
                clozeText: effectiveClozeText
              }
            : tr
        );
        const first = updatedTracks[0] || {};
        return {
          ...prev,
          listening: {
            ...prev.listening,
            tracks: updatedTracks,
            clozeText: first.clozeText || '',
            questions: mergedQs
          }
        };
      }

      const passages = getReadingPassages(prev.reading);
      const updatedPassages = passages.map((p, i) =>
        i === scopeIdx
          ? {
              ...p,
              title: extracted.title || p.title,
              passageText: extracted.passageText || p.passageText,
              clozeText: effectiveClozeText
            }
          : p
      );
      const first = updatedPassages[0] || {};
      return {
        ...prev,
        reading: {
          ...prev.reading,
          passages: updatedPassages,
          passageTitle: first.title || '',
          passageText: first.passageText || '',
          clozeText: first.clozeText || '',
          questions: mergedQs
        }
      };
    });

    return { totalInScope: stampedQuestions.length };
  };

  const handleApplyReadingPdfExtraction = (extracted, { replaceAll = true, skipConfirm = false } = {}) => {
    const extractedPassages = Array.isArray(extracted?.passages) ? extracted.passages : [];
    if (extractedPassages.length === 0) {
      showToast?.('PDF chưa có passage Reading để áp dụng.', 'error');
      return { cancelled: true };
    }

    const currentPassages = getReadingPassages(testForm.reading);
    const currentQuestions = Array.isArray(testForm.reading?.questions) ? testForm.reading.questions : [];
    const hasExistingContent = currentQuestions.length > 0 || currentPassages.some(
      passage => String(passage?.passageText || '').trim() || String(passage?.clozeText || '').trim()
    );
    const shouldReplaceAll = replaceAll || !hasExistingContent;
    if (
      !skipConfirm &&
      shouldReplaceAll &&
      hasExistingContent &&
      !window.confirm('Thay toàn bộ passages, nội dung và câu hỏi Reading hiện tại bằng dữ liệu từ PDF?')
    ) {
      return { cancelled: true };
    }

    const stamp = Date.now();
    const importedPassages = extractedPassages.map((passage, idx) => ({
      id: `pass_pdf_${stamp}_${idx}`,
      title: String(passage?.title || `Passage ${idx + 1}`).trim(),
      imageUrl: '',
      imageFileName: '',
      passageText: String(passage?.passageText || '').trim(),
      clozeText: String(passage?.clozeText || '').trim()
    }));

    setTestForm(prev => {
      const previousPassages = getReadingPassages(prev.reading);
      const passageOffset = shouldReplaceAll ? 0 : previousPassages.length;
      const nextPassages = shouldReplaceAll
        ? importedPassages
        : [...previousPassages, ...importedPassages];
      const importedQuestions = extractedPassages.flatMap((passage, passageIdx) =>
        (Array.isArray(passage?.questions) ? passage.questions : []).map((question, questionIdx) => ({
          id: `rq_pdf_${stamp}_${passageIdx}_${questionIdx}`,
          type: question.type || 'fill',
          source: 'ai',
          ...(typeof question.blankNum === 'number' ? { blankNum: question.blankNum } : {}),
          ...(typeof question.questionNumber === 'number' ? { questionNumber: question.questionNumber } : {}),
          ...(typeof question.questionEndNumber === 'number' ? { questionEndNumber: question.questionEndNumber } : {}),
          ...(question.instruction ? { instruction: question.instruction } : {}),
          ...(question.hasNB ? { hasNB: true } : {}),
          passageIdx: passageOffset + passageIdx,
          question: question.question || `${question.blankNum || questionIdx + 1}. Câu hỏi`,
          ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
          options: Array.isArray(question.options) ? question.options : [],
          wordLimit: String(question.wordLimit || '').trim(),
          correctAnswer: question.correctAnswer || question.correctAnswers?.[0] || '',
          ...(question.type === 'mcq'
            ? { requiredSelections: Math.max(1, Number(question.requiredSelections) || question.correctAnswers?.length || 1) }
            : {}),
          ...(Array.isArray(question.correctAnswers) ? { correctAnswers: question.correctAnswers } : {})
        }))
      );
      let readingQuestions = shouldReplaceAll
        ? importedQuestions
        : [...(Array.isArray(prev.reading?.questions) ? prev.reading.questions : []), ...importedQuestions];
      const preReconciled = reconcileScopedClozeAndQuestions({
        items: nextPassages,
        allQuestions: readingQuestions,
        scopeField: 'passageIdx'
      });
      const routedPassages = preReconciled.items;
      readingQuestions = preReconciled.questions;
      routedPassages.forEach((p, pIdx) => {
        if (String(p?.clozeText || '').trim()) {
          readingQuestions = syncClozeBlanksWithQuestions({
            clozeText: p.clozeText,
            existingQuestions: readingQuestions,
            scopeField: 'passageIdx',
            scopeIdx: pIdx,
            skill: 'reading',
            defaultSource: 'ai'
          });
        }
      });
      const postReconciled = reconcileScopedClozeAndQuestions({
        items: routedPassages,
        allQuestions: readingQuestions,
        scopeField: 'passageIdx'
      });
      const finalPassages = postReconciled.items;
      readingQuestions = sortQuestionsListByNumber(postReconciled.questions, 'passageIdx');
      const firstPassage = finalPassages[0] || {};

      return {
        ...prev,
        reading: {
          ...prev.reading,
          passages: finalPassages,
          passageTitle: firstPassage.title || '',
          passageText: firstPassage.passageText || '',
          clozeText: firstPassage.clozeText || '',
          imageUrl: firstPassage.imageUrl || '',
          imageFileName: firstPassage.imageFileName || '',
          questions: readingQuestions
        }
      };
    });

    setBuilderReadingIdx(0);
    const questionCount = extractedPassages.reduce(
      (sum, passage) => sum + countExamQuestionSlots(Array.isArray(passage?.questions) ? passage.questions : []),
      0
    );
    showToast?.(`Đã đưa ${importedPassages.length} passage và ${questionCount} câu Reading từ PDF vào đề. Hãy rà lại đáp án trước khi lưu.`);
    return { passageCount: importedPassages.length, questionCount };
  };

  const handleApplyListeningPdfExtraction = (extracted, { replaceAll = true, skipConfirm = false } = {}) => {
    const extractedParts = Array.isArray(extracted?.parts) ? extracted.parts : [];
    if (extractedParts.length === 0) {
      showToast?.('PDF chưa có phần Listening để áp dụng.', 'error');
      return { cancelled: true };
    }

    const currentTracks = getListeningTracks(testForm.listening);
    const currentQuestions = Array.isArray(testForm.listening?.questions) ? testForm.listening.questions : [];
    const hasExistingContent = currentQuestions.length > 0 || currentTracks.some(
      track => String(track?.clozeText || '').trim() || String(track?.transcript || '').trim()
    );
    const shouldReplaceAll = replaceAll || !hasExistingContent;
    if (
      !skipConfirm &&
      shouldReplaceAll &&
      hasExistingContent &&
      !window.confirm('Thay toàn bộ chủ đề (Parts) và câu hỏi Listening hiện tại bằng dữ liệu từ PDF? (Các file MP3 đã tải lên theo từng Part vẫn sẽ được giữ lại.)')
    ) {
      return { cancelled: true };
    }

    const stamp = Date.now();
    const importedTracks = extractedParts.map((part, idx) => {
      const prevTrack = shouldReplaceAll ? currentTracks[idx] : null;
      return {
        id: prevTrack?.id || `ltr_pdf_${stamp}_${idx}`,
        title: String(part?.title || `Part ${idx + 1}`).trim(),
        audioUrl: prevTrack?.audioUrl || '',
        audioFileName: prevTrack?.audioFileName || '',
        imageUrl: String(part?.imageUrl || prevTrack?.imageUrl || '').trim(),
        imageFileName: part?.imageUrl ? 'ai-map-crop.png' : (prevTrack?.imageFileName || ''),
        contextText: String(part?.contextText || prevTrack?.contextText || '').trim(),
        clozeText: String(part?.clozeText || '').trim(),
        transcript: String(part?.transcript || prevTrack?.transcript || '').trim()
      };
    });

    setTestForm(prev => {
      const previousTracks = getListeningTracks(prev.listening);
      const trackOffset = shouldReplaceAll ? 0 : previousTracks.length;
      const nextTracks = shouldReplaceAll
        ? importedTracks
        : [...previousTracks, ...importedTracks];
      const importedQuestions = extractedParts.flatMap((part, partIdx) =>
        (Array.isArray(part?.questions) ? part.questions : []).map((question, questionIdx) => ({
          id: `lq_pdf_${stamp}_${partIdx}_${questionIdx}`,
          type: question.type || 'fill',
          source: 'ai',
          ...(typeof question.blankNum === 'number' ? { blankNum: question.blankNum } : {}),
          ...(typeof question.questionNumber === 'number' ? { questionNumber: question.questionNumber } : {}),
          ...(typeof question.questionEndNumber === 'number' ? { questionEndNumber: question.questionEndNumber } : {}),
          ...(question.instruction ? { instruction: question.instruction } : {}),
          ...(question.hasNB ? { hasNB: true } : {}),
          trackIdx: trackOffset + partIdx,
          question: question.question || `${question.blankNum || questionIdx + 1}. Câu hỏi`,
          ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
          options: Array.isArray(question.options) ? question.options : [],
          wordLimit: String(question.wordLimit || '').trim(),
          correctAnswer: question.correctAnswer || question.correctAnswers?.[0] || '',
          ...(question.type === 'mcq'
            ? { requiredSelections: Math.max(1, Number(question.requiredSelections) || question.correctAnswers?.length || 1) }
            : {}),
          ...(Array.isArray(question.correctAnswers) ? { correctAnswers: question.correctAnswers } : {})
        }))
      );
      let listeningQuestions = shouldReplaceAll
        ? importedQuestions
        : [...(Array.isArray(prev.listening?.questions) ? prev.listening.questions : []), ...importedQuestions];
      const preReconciled = reconcileScopedClozeAndQuestions({
        items: nextTracks,
        allQuestions: listeningQuestions,
        scopeField: 'trackIdx'
      });
      const routedTracks = preReconciled.items;
      listeningQuestions = preReconciled.questions;
      routedTracks.forEach((tr, tIdx) => {
        if (String(tr?.clozeText || '').trim()) {
          listeningQuestions = syncClozeBlanksWithQuestions({
            clozeText: tr.clozeText,
            existingQuestions: listeningQuestions,
            scopeField: 'trackIdx',
            scopeIdx: tIdx,
            skill: 'listening',
            defaultSource: 'ai'
          });
        }
      });
      const postReconciled = reconcileScopedClozeAndQuestions({
        items: routedTracks,
        allQuestions: listeningQuestions,
        scopeField: 'trackIdx'
      });
      const finalTracks = postReconciled.items;
      listeningQuestions = sortQuestionsListByNumber(postReconciled.questions, 'trackIdx');
      const firstTrack = finalTracks[0] || {};

      return {
        ...prev,
        listening: {
          ...prev.listening,
          tracks: finalTracks,
          audioUrl: firstTrack.audioUrl || prev.listening?.audioUrl || '',
          transcript: firstTrack.transcript || '',
          clozeText: firstTrack.clozeText || '',
          questions: listeningQuestions
        }
      };
    });

    setBuilderListeningIdx(0);
    const questionCount = extractedParts.reduce(
      (sum, part) => sum + countExamQuestionSlots(Array.isArray(part?.questions) ? part.questions : []),
      0
    );
    showToast?.(`Đã đưa ${importedTracks.length} Part và ${questionCount} câu Listening từ PDF vào đề. Hãy tải file MP3 và rà lại đáp án trước khi lưu.`);
    return { partCount: importedTracks.length, questionCount };
  };

  const handleApplySpeakingExtraction = (extracted) => {
    if (!extracted || typeof extracted !== 'object') return;
    setTestForm(prev => {
      const prevSp = normalizeSpeakingSection(prev.speaking);
      const nextScripts = {
        ...(prevSp.examinerScripts || {}),
        enabled: true,
        ...(extracted.examinerScripts?.part1Intro ? { part1Intro: extracted.examinerScripts.part1Intro } : {}),
        ...(extracted.examinerScripts?.part2Intro ? { part2Intro: extracted.examinerScripts.part2Intro } : {}),
        ...(extracted.examinerScripts?.part3Intro ? { part3Intro: extracted.examinerScripts.part3Intro } : {})
      };
      const nextSpeaking = normalizeSpeakingSection({
        ...prevSp,
        examinerScripts: nextScripts,
        ...(Array.isArray(extracted.part1Questions) && extracted.part1Questions.length > 0
          ? {
              part1: {
                ...prevSp.part1,
                enabled: true,
                topic: extracted.part1Topic || prevSp.part1?.topic || 'General Questions',
                questions: extracted.part1Questions
              }
            }
          : {}),
        ...(extracted.part2CueCardPrompt || extracted.part2Title || (extracted.part2Bullets || []).length > 0
          ? {
              part2: {
                ...prevSp.part2,
                enabled: true,
                title: extracted.part2Title || extracted.part2CueCardPrompt || prevSp.part2?.title || '',
                cueCardPrompt: extracted.part2CueCardPrompt || extracted.part2Title || prevSp.part2?.cueCardPrompt || '',
                bullets:
                  Array.isArray(extracted.part2Bullets) && extracted.part2Bullets.length > 0
                    ? extracted.part2Bullets
                    : prevSp.part2?.bullets || [],
                followUpQuestion: extracted.part2FollowUpQuestion ?? prevSp.part2?.followUpQuestion ?? ''
              }
            }
          : {}),
        ...(Array.isArray(extracted.part3Questions) && extracted.part3Questions.length > 0
          ? {
              part3: {
                ...prevSp.part3,
                enabled: true,
                topic: extracted.part3Topic || prevSp.part3?.topic || 'Discussion Questions',
                questions: extracted.part3Questions
              }
            }
          : {})
      });
      return {
        ...prev,
        speaking: nextSpeaking
      };
    });
  };

  const handleApplyWritingExtraction = (extracted, { writingScope = 'both', imageOnly = false } = {}) => {
    if (!extracted || typeof extracted !== 'object') return;
    const t1 = extracted.task1 || {};
    const t2 = extracted.task2 || {};
    setTestForm(prev => {
      const prevWriting = prev.writing || {};
      const prevT1 = prevWriting.task1 || { prompt: '', minWords: 150, imageUrl: '', modelAnswer: '' };
      const prevT2 = prevWriting.task2 || { prompt: '', minWords: 250, modelAnswer: '' };
      const nextT1 =
        writingScope === 'task2'
          ? prevT1
          : imageOnly
          ? { ...prevT1, imageUrl: t1.imageUrl || prevT1.imageUrl || '' }
          : {
              ...prevT1,
              prompt: t1.prompt ? String(t1.prompt).trim() : prevT1.prompt,
              minWords: Number(t1.minWords) || prevT1.minWords || 150,
              imageUrl: t1.imageUrl ? t1.imageUrl : prevT1.imageUrl,
              modelAnswer: t1.modelAnswer ? String(t1.modelAnswer).trim() : prevT1.modelAnswer
            };
      const nextT2 =
        writingScope === 'task1' || imageOnly
          ? prevT2
          : {
              ...prevT2,
              prompt: t2.prompt ? String(t2.prompt).trim() : prevT2.prompt,
              minWords: Number(t2.minWords) || prevT2.minWords || 250,
              modelAnswer: t2.modelAnswer ? String(t2.modelAnswer).trim() : prevT2.modelAnswer
            };
      return {
        ...prev,
        writing: {
          ...prevWriting,
          task1: nextT1,
          task2: nextT2
        }
      };
    });
  };

  const handleSuggestExamTitle = (detectedTitle) => {
    const clean = String(detectedTitle || '').trim();
    if (!clean) return;
    setTestForm(prev => {
      const cur = String(prev.title || '').trim();
      const isDefaultPlaceholder =
        !cur ||
        /^Đề Thực Chiến IELTS Full 4 Kỹ Năng Mới$/i.test(cur) ||
        /^Mock Test Định Kỳ IELTS Full 4 Kỹ Năng/i.test(cur);
      return isDefaultPlaceholder ? { ...prev, title: clean } : prev;
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-5 sm:py-6 min-w-0">
      {/* Sticky Action Bar (flush below h-16 Navbar on desktop; natural flow on mobile to avoid covering 2-row Navbar) */}
      <div className="lg:sticky lg:top-16 z-20 mb-5 bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#27272A] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExitBuilder}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors bg-[#F8FAFC] dark:bg-[#09090B] px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#27272A]"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> {builderBackLabel}
            </button>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40">
              {normalizeExamConfig(testForm).testMode === 'single_skill' ? 'Daily Zone' : 'IELTS Full 4 Kỹ Năng'}
            </span>
          </div>
          <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA] truncate">
            {(() => {
              const isEx = normalizeExamConfig(testForm).testMode === 'single_skill';
              if (editingTest) return `${isEx ? 'Chỉnh Sửa Bài Tập' : 'Chỉnh Sửa Đề Thi'}: ${editingTest.title}`;
              return isEx ? 'Tạo & Biên Soạn Bài Tập Kỹ Năng Mới' : 'Tạo & Biên Soạn Đề Thi IELTS Mới';
            })()}
          </h1>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate">
            {normalizeExamConfig(testForm).testMode === 'single_skill'
              ? 'Biên soạn nội dung, câu hỏi và cài đặt cho bài tập Daily Zone.'
              : 'Soạn đề Listening, Reading, Writing, Speaking và cấu hình phòng thi.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="px-3 py-2 text-xs font-bold text-[#0369A1] dark:text-[#38BDF8] bg-[#F0F9FF] dark:bg-[#0284C7]/15 hover:bg-[#E0F2FE] dark:hover:bg-[#0284C7]/25 rounded-md border border-[#BAE6FD] dark:border-[#0284C7]/40 transition-colors inline-flex items-center gap-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5" /> Hướng Dẫn Cách Tạo
          </button>
          <button
            type="button"
            onClick={handleExitBuilder}
            className="px-3 py-2 text-xs font-bold text-[#475569] dark:text-[#A1A1AA] bg-white dark:bg-[#18181B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] rounded-md border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
          >
            Hủy Bỏ
          </button>
          <button
            type="button"
            onClick={handleSaveTestBuilder}
            className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-4 py-2 rounded-md transition-colors inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> {normalizeExamConfig(testForm).testMode === 'single_skill' ? 'Lưu Bài Tập' : 'Lưu Toàn Bộ Đề Thi'}
          </button>
        </div>
      </div>

      {/* Step-by-Step Interactive Guide Banner + Quick 3-PDF Importer (Hidden cleanly in Single-Skill focus mode) */}
      {normalizeExamConfig(testForm).testMode !== 'single_skill' && (
        <>
          <BuilderGuideBanner
            builderTab={builderTab}
            onJumpToTab={setBuilderTab}
            onLoadSampleTemplate={handleLoadSampleTemplate}
            onOpenGuideModal={() => setShowGuideModal(true)}
            testForm={testForm}
          />
          <QuickThreePdfImporter
            aiApiKey={aiApiKey}
            aiConfigured={aiConfigured}
            defaultExpanded={builderTab === 'general'}
            onApplyListeningPdfExtraction={handleApplyListeningPdfExtraction}
            onApplyReadingPdfExtraction={handleApplyReadingPdfExtraction}
            onApplySpeakingExtraction={handleApplySpeakingExtraction}
            onApplyWritingExtraction={handleApplyWritingExtraction}
            onJumpToTab={setBuilderTab}
            onSuggestExamTitle={handleSuggestExamTitle}
            setApiTestState={setApiTestState}
            setShowApiKeyModal={setShowApiKeyModal}
            showToast={showToast}
          />
        </>
      )}

      <BuilderGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onJumpToTab={setBuilderTab}
      />

      {/* Builder Sub-Navigation Tabs */}
      {(() => {
        const currentCfg = normalizeExamConfig(testForm);
        const isSingleSkill = currentCfg.testMode === 'single_skill' && currentCfg.focusSkill;
        const activeTabCls = 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]';
        const inactiveTabCls =
          'bg-transparent text-[#475569] dark:text-[#A1A1AA] border-transparent hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]';
        const singleMetaMap = {
          listening: { label: `2. Nội Dung & Câu Hỏi Listening (${countExamQuestionSlots(testForm.listening?.questions)} câu)`, icon: Headphones },
          reading: { label: `2. Nội Dung & Câu Hỏi Reading (${countExamQuestionSlots(testForm.reading?.questions)} câu)`, icon: BookOpen },
          writing: { label: '2. Nội Dung Đề Writing & Bài Mẫu', icon: PenTool },
          speaking: { label: `2. Câu Hỏi Speaking AI (${getSpeakingQuestionItems(testForm.speaking, 'all').length} câu)`, icon: Mic }
        };

        return (
          <div className="flex items-center justify-between gap-2 mb-5 bg-white dark:bg-[#18181B] p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
            <div className="flex flex-nowrap overflow-x-auto max-w-full gap-1 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0">
              <button
                type="button"
                onClick={() => setBuilderTab('general')}
                className={`px-3 py-2 rounded-md text-xs font-bold border shrink-0 flex items-center gap-1.5 transition-colors ${
                  builderTab === 'general' ? activeTabCls : inactiveTabCls
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> 1. Tên Đề &amp; Cài Đặt Chung
              </button>

              {isSingleSkill ? (() => {
                const sm = singleMetaMap[currentCfg.focusSkill] || singleMetaMap.speaking;
                const SkillIcon = sm.icon;
                return (
                  <button
                    type="button"
                    onClick={() => setBuilderTab(currentCfg.focusSkill)}
                    className={`px-3 py-2 rounded-md text-xs font-bold border shrink-0 flex items-center gap-1.5 tabular-nums transition-colors ${
                      builderTab === currentCfg.focusSkill ? activeTabCls : inactiveTabCls
                    }`}
                  >
                    <SkillIcon className="w-3.5 h-3.5" /> {sm.label}
                  </button>
                );
              })() : (
                <>
                  <button
                    type="button"
                    onClick={() => setBuilderTab('listening')}
                    className={`px-3 py-2 rounded-md text-xs font-bold border shrink-0 flex items-center gap-1.5 tabular-nums transition-colors ${
                      builderTab === 'listening' ? activeTabCls : inactiveTabCls
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" /> 2. Listening ({getListeningTracks(testForm.listening).length}/4 bài · {countExamQuestionSlots(testForm.listening?.questions)}/40 câu)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderTab('reading')}
                    className={`px-3 py-2 rounded-md text-xs font-bold border shrink-0 flex items-center gap-1.5 tabular-nums transition-colors ${
                      builderTab === 'reading' ? activeTabCls : inactiveTabCls
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" /> 3. Reading ({getReadingPassages(testForm.reading).length}/3 bài · {countExamQuestionSlots(testForm.reading?.questions)}/40 câu)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderTab('writing')}
                    className={`px-3 py-2 rounded-md text-xs font-bold border shrink-0 flex items-center gap-1.5 tabular-nums transition-colors ${
                      builderTab === 'writing' ? activeTabCls : inactiveTabCls
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" /> 4. Writing (2 bài: Task 1–2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderTab('speaking')}
                    className={`px-3 py-2 rounded-md text-xs font-bold border shrink-0 flex items-center gap-1.5 tabular-nums transition-colors ${
                      builderTab === 'speaking' ? activeTabCls : inactiveTabCls
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" /> 5. Speaking (3 phần · {getSpeakingQuestionItems(testForm.speaking, 'all').length} câu)
                  </button>
                </>
              )}
            </div>

            {isSingleSkill && (
              <span className="hidden sm:inline-flex px-2.5 py-1 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 text-xs font-bold shrink-0">
                Daily Zone: {currentCfg.focusSkill === 'writing' ? (currentCfg.writingTaskScope === 'task1' ? 'WRITING TASK 1 (W1)' : currentCfg.writingTaskScope === 'task2' ? 'WRITING TASK 2 (W2)' : 'WRITING') : currentCfg.focusSkill.toUpperCase()}
              </span>
            )}
          </div>
        );
      })()}

      {/* TAB 1: GENERAL SETTINGS, VISIBILITY, ATTEMPT LIMITS, SECTION TIMERS & ANSWER PERMISSIONS */}
      <div
        key={`builder-tab-${builderTab}`}
        className="apple-view-enter space-y-5 min-w-0"
        onAnimationEnd={e => {
          if (e.currentTarget === e.target) {
            e.currentTarget.classList.remove('apple-view-enter');
          }
        }}
      >
      {builderTab === 'general' && (() => {
        const cfg = normalizeExamConfig(testForm);
        const skillLabels = {
          listening: { name: 'Listening', icon: Headphones, color: 'text-[#0369A1] dark:text-[#38BDF8]' },
          reading: { name: 'Reading', icon: BookOpen, color: 'text-[#0369A1] dark:text-[#38BDF8]' },
          writing: { name: 'Writing', icon: PenTool, color: 'text-[#0369A1] dark:text-[#38BDF8]' },
          speaking: { name: 'Speaking AI', icon: Mic, color: 'text-[#0369A1] dark:text-[#38BDF8]' }
        };
        const moveSectionOrder = (idx, dir) => {
          const nextIdx = idx + dir;
          if (nextIdx < 0 || nextIdx >= cfg.order.length) return;
          const nextOrder = [...cfg.order];
          [nextOrder[idx], nextOrder[nextIdx]] = [nextOrder[nextIdx], nextOrder[idx]];
          setTestForm(prev => ({ ...prev, sectionOrder: nextOrder }));
        };

        return (
        <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-6 space-y-6 min-w-0">
          {/* 1. Exam Structure Mode Switcher: Full 4-Skill Mock Exam vs Daily Zone Exercises */}
          <section className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3">
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">
                Loại Nội Dung: Đề Thi IELTS Full 4 Kỹ Năng (L·R·W·S) vs Bài Tập Daily Zone
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                Chọn Đề Thi Full 4 Kỹ Năng (Thực Chiến / Mock Định Kỳ) hoặc bài lẻ từng kỹ năng cho Daily Zone.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setTestForm(prev => ({
                    ...prev,
                    testMode: 'full_exam',
                    focusSkill: null,
                    examCategory: prev.examCategory === 'periodic_mock' ? 'periodic_mock' : 'real_exam',
                    writingTaskScope: 'both',
                    sectionOrder: ['listening', 'reading', 'writing', 'speaking'],
                    sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 },
                    maxAttempts: 1,
                    sequentialMode: true
                  }))
                }
                className={`px-3 py-1.5 rounded-md text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                  cfg.testMode !== 'single_skill'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Đề Thi IELTS Full 4 Kỹ Năng (L·R·W·S)
              </button>
              {[
                { key: 'listening', skill: 'listening', scope: 'both', defaultSub: 'listening_shw', label: 'Daily Listening', icon: Headphones },
                { key: 'reading', skill: 'reading', scope: 'both', defaultSub: 'shw_1', label: 'Daily Reading (SHW 1–14)', icon: BookOpen },
                { key: 'writing_t1', skill: 'writing', scope: 'task1', defaultSub: 'w1_map', label: 'Daily Writing Task 1 (W1)', icon: PenTool },
                { key: 'writing_t2', skill: 'writing', scope: 'task2', defaultSub: 'w2_essay', label: 'Daily Writing Task 2 (W2)', icon: FileText },
                { key: 'speaking', skill: 'speaking', scope: 'both', defaultSub: 'speaking_daily', label: 'Daily Speaking / Forecast', icon: Mic }
              ].map(item => {
                const ItemIcon = item.icon;
                const isActiveSk =
                  cfg.testMode === 'single_skill' &&
                  cfg.focusSkill === item.skill &&
                  (item.skill !== 'writing' || cfg.writingTaskScope === item.scope);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setTestForm(prev => ({
                        ...prev,
                        testMode: 'single_skill',
                        focusSkill: item.skill,
                        examCategory: 'daily_zone',
                        writingTaskScope: item.scope,
                        dailySubCategory: item.defaultSub,
                        sectionOrder: [item.skill],
                        sequentialMode: false,
                        examPurpose: 'free_practice',
                        priceVnd: 0,
                        maxAttempts: 0,
                        allowViewAnswers: true,
                        antiCheatEnabled: item.skill === 'writing',
                        antiCheatExplicitlyDisabled: false,
                        allowInternalCopyPaste: item.skill === 'writing' ? false : true
                      }))
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                      isActiveSk
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    <ItemIcon className="w-3.5 h-3.5" /> {item.label}
                  </button>
                );
              })}
            </div>

            {/* Daily Zone Sub-Category Selector (Reading SHW 1-14 / Listening 3 mục / Writing W1 4 dạng / W2 / Speaking 2 mục) */}
            {cfg.testMode === 'single_skill' && (
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Phân Mục Hiển Thị Trong Daily Zone:
                </p>
                {cfg.focusSkill === 'reading' && (
                  <div className="flex flex-wrap gap-1.5">
                    {DAILY_READING_SUBCATEGORIES.map(sub => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setTestForm(prev => ({ ...prev, dailySubCategory: sub.id }))}
                        className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                          cfg.dailySubCategory === sub.id
                            ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0284C7]/50'
                            : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
                {cfg.focusSkill === 'listening' && (
                  <div className="flex flex-wrap gap-1.5">
                    {DAILY_LISTENING_SUBCATEGORIES.map(sub => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setTestForm(prev => ({ ...prev, dailySubCategory: sub.id }))}
                        className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                          cfg.dailySubCategory === sub.id
                            ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0284C7]/50'
                            : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
                {['reading', 'listening'].includes(cfg.focusSkill) && (
                  <label className="block max-w-xl space-y-1 pt-1">
                    <span className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Bộ bài / thư mục SuperHomework (tùy chọn)
                    </span>
                    <input
                      type="text"
                      value={testForm.dailyFolderName || ''}
                      onChange={e => setTestForm(prev => ({ ...prev, dailyFolderName: e.target.value }))}
                      maxLength={60}
                      placeholder="Ví dụ: Cuốn 1 • Tuần 1"
                      className="w-full min-w-0 px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                    <span className="block text-xs text-[#475569] dark:text-[#A1A1AA]">
                      Đặt cùng tên cho các bài lẻ để gom thành thư mục theo dõi tiến độ.
                    </span>
                  </label>
                )}
                {cfg.focusSkill === 'writing' && cfg.writingTaskScope === 'task1' && (
                  <div className="flex flex-wrap gap-1.5">
                    {DAILY_WRITING_T1_SUBCATEGORIES.map(sub => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setTestForm(prev => ({ ...prev, dailySubCategory: sub.id, writingTaskScope: 'task1' }))}
                        className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                          cfg.dailySubCategory === sub.id
                            ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0284C7]/50'
                            : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                      >
                        W1 · {sub.label}
                      </button>
                    ))}
                  </div>
                )}
                {cfg.focusSkill === 'writing' && cfg.writingTaskScope === 'task2' && (
                  <div className="flex flex-wrap gap-1.5">
                    {DAILY_WRITING_T2_SUBCATEGORIES.map(sub => (
                      <span
                        key={sub.id}
                        className="px-2.5 py-1 rounded-md text-xs font-bold bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/50"
                      >
                        {sub.label}
                      </span>
                    ))}
                  </div>
                )}
                {cfg.focusSkill === 'speaking' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyQuickPreset('speaking_forecast')}
                      className="px-3 py-1.5 rounded-md text-xs font-bold border transition-colors bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white border-[#0369A1] dark:border-[#0284C7]"
                    >
                      Cày Forecast Cùng Ms. Như
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Core Identity: Title, Audio Plays & Short Description */}
          <section className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 min-w-0">
                <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">
                  <span>Tên Đề Thi IELTS</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 font-bold">
                    Bắt buộc
                  </span>
                </label>
                <input
                  id="builder-test-title-input"
                  type="text"
                  value={testForm.title}
                  onChange={e => setTestForm({ ...testForm, title: e.target.value })}
                  className="w-full min-w-0 px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  placeholder="VD: Đề kiểm tra tuần 1 - Lớp IELTS Cơ Bản"
                />
              </div>

              <div className="min-w-0">
                <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">
                  <span>Số Lần Nghe Audio</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold">
                    Mặc định 1
                  </span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={testForm.maxAudioPlays}
                  onChange={e => setTestForm({ ...testForm, maxAudioPlays: Number(e.target.value) || 1 })}
                  className="w-full min-w-0 px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">
                <span>Mô Tả Ngắn Về Đề Thi</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold">
                  Tùy chọn
                </span>
              </label>
              <textarea
                rows={2}
                value={testForm.description}
                onChange={e => setTestForm({ ...testForm, description: e.target.value })}
                className="w-full min-w-0 px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                placeholder="VD: Gồm Listening Part 1 + Reading Passage 1, làm trong 45 phút..."
              />
            </div>
          </section>

          {/* 3. 1-Click Quick Configuration Presets, Password, Pricing & Hashtags */}
          <section className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-4">
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Chia Sẵn Chế Độ Đề Thi (1 Chạm)
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                {cfg.testMode === 'single_skill'
                  ? 'Bài Daily Zone miễn phí, làm lại nhiều lần, có thể đặt mật khẩu riêng cho từng Team.'
                  : 'Chọn nhanh Thực Chiến (100.000đ · 1 lượt), Mock Định Kỳ (300.000đ · 1 lượt) hoặc Lưu Nháp.'}
              </p>
            </div>

            {(() => {
              const isSingle = cfg.testMode === 'single_skill';
              const isSpeakingSingle = isSingle && cfg.focusSkill === 'speaking';
              const sp = normalizeSpeakingSection(testForm.speaking);
              const currentPass = String(
                (isSpeakingSingle ? (sp.roomPassword || testForm.examPassword) : testForm.examPassword) || ''
              ).trim();
              const hasPass = Boolean(
                currentPass ||
                testForm.hasExamPassword ||
                (isSpeakingSingle && sp.hasRoomPassword)
              );
              const activePurpose =
                testForm.visibility === 'private'
                  ? 'draft'
                  : !isSingle && (cfg.examCategory === 'periodic_mock' || Number(testForm.priceVnd || 0) >= 300000)
                  ? 'periodic_mock'
                  : !isSingle
                  ? 'real_exam'
                  : isSpeakingSingle && sp.isForecast
                  ? 'speaking_forecast'
                  : isSpeakingSingle
                  ? 'speaking_daily'
                  : 'free_practice';
              const effectiveTags = getEffectiveTestHashtags(testForm);
              const rawTagsList = normalizeTestHashtags(testForm.hashtags || sp.hashtags || []);

              const handleChangeUnifiedPassword = (nextVal) => {
                const cleanVal = String(nextVal || '').trimStart();
                setTestForm(prev => {
                  const prevSp = normalizeSpeakingSection(prev.speaking);
                  return {
                    ...prev,
                    examPassword: cleanVal,
                    hasExamPassword: Boolean(cleanVal.trim()),
                    ...(isSpeakingSingle
                      ? {
                          speaking: {
                            ...prevSp,
                            roomPassword: cleanVal,
                            hasRoomPassword: Boolean(cleanVal.trim())
                          }
                        }
                      : {})
                  };
                });
              };

              const handleClearUnifiedPassword = () => {
                setTestForm(prev => {
                  const prevSp = normalizeSpeakingSection(prev.speaking);
                  return {
                    ...prev,
                    examPassword: '',
                    hasExamPassword: false,
                    ...(isSpeakingSingle
                      ? {
                          speaking: {
                            ...prevSp,
                            roomPassword: '',
                            hasRoomPassword: false
                          }
                        }
                      : {})
                  };
                });
              };

              return (
                <>
                  {isSingle ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => applyQuickPreset(isSpeakingSingle ? 'speaking_daily' : 'free_practice')}
                        className={`text-left p-3 rounded-md bg-white dark:bg-[#18181B] border transition-colors ${
                          activePurpose !== 'draft' && activePurpose !== 'speaking_forecast'
                            ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-emerald-500'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          <span>{isSpeakingSingle ? 'Daily Speaking (Mở Daily Zone)' : 'Mở Công Khai Daily Zone (Làm Nhiều Lần)'}</span>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-snug">
                          Miễn phí · Làm lại không giới hạn · Tùy chọn mật khẩu Team bên dưới.
                        </p>
                      </button>

                      {isSpeakingSingle && (
                        <button
                          type="button"
                          onClick={() => applyQuickPreset('speaking_forecast')}
                          className={`text-left p-3 rounded-md bg-white dark:bg-[#18181B] border transition-colors ${
                            activePurpose === 'speaking_forecast'
                              ? 'border-[#0369A1] dark:border-[#38BDF8] ring-1 ring-[#0369A1]/30'
                              : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5">
                            <Mic className="w-3.5 h-3.5 shrink-0" />
                            <span>Cày Forecast Cùng Ms. Như</span>
                          </div>
                          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-snug">
                            Xếp vào kho Forecast Speaking của Ms. Như trong Daily Zone.
                          </p>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => applyQuickPreset('draft')}
                        className={`text-left p-3 rounded-md bg-white dark:bg-[#18181B] border transition-colors ${
                          activePurpose === 'draft'
                            ? 'border-amber-500 ring-1 ring-amber-500/30'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-amber-500'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Lưu Nháp Soạn Dở</span>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-snug">
                          Chỉ giáo viên thấy · Học sinh chưa nhìn thấy bài tập này.
                        </p>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => applyQuickPreset('real_exam')}
                        className={`text-left p-3 rounded-md bg-white dark:bg-[#18181B] border transition-colors ${
                          activePurpose === 'real_exam'
                            ? 'border-[#0369A1] dark:border-[#38BDF8] ring-1 ring-[#0369A1]/30'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5 tabular-nums">
                          <Layers className="w-3.5 h-3.5 shrink-0" />
                          <span>Thực Chiến Thi Thật (100.000đ · 1 Lượt)</span>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-snug">
                          Full 4 kỹ năng L·R·W·S · Áp dụng Combo 3/5/10 đề · Ms. Như duyệt điểm.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyQuickPreset('periodic_mock')}
                        className={`text-left p-3 rounded-md bg-white dark:bg-[#18181B] border transition-colors ${
                          activePurpose === 'periodic_mock'
                            ? 'border-amber-500 ring-1 ring-amber-500/30'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-amber-500'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5 tabular-nums">
                          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                          <span>Mock Test Định Kỳ (300.000đ)</span>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-snug">
                          Kỳ thi định kỳ 3 tháng/lần · Full 4 kỹ năng · 1 lượt duy nhất.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyQuickPreset('draft')}
                        className={`text-left p-3 rounded-md bg-white dark:bg-[#18181B] border transition-colors ${
                          activePurpose === 'draft'
                            ? 'border-[#64748B] ring-1 ring-[#64748B]/30'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-[#64748B]'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Lưu Nháp Soạn Dở</span>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-snug">
                          Chỉ mình tôi thấy · Chưa hiển thị cho học sinh.
                        </p>
                      </button>
                    </div>
                  )}

                  {/* Unified Password Strip (Team Pass for Daily Zone OR Class Pass for Full Exam) */}
                  <div className="p-3.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <KeyRound className="w-3.5 h-3.5 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                          {isSingle
                            ? 'Mật Khẩu Team / Lớp (Tùy chọn - Để trống nếu mở chung)'
                            : 'Mật Khẩu Phòng Thi Thực Chiến (Tùy chọn - Gửi cho lớp trước khi thi)'}
                        </span>
                      </div>
                      {hasPass && (
                        <button
                          type="button"
                          onClick={handleClearUnifiedPassword}
                          className="text-xs font-bold text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 underline"
                        >
                          Bỏ mật khẩu
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={currentPass}
                        onChange={e => handleChangeUnifiedPassword(e.target.value)}
                        placeholder={
                          hasPass && !currentPass
                            ? 'Đang có mật khẩu cũ - nhập mã mới nếu muốn đổi'
                            : isSingle
                            ? 'VD: TEAM65, TEAM70 hoặc để trống'
                            : 'VD: THI2026 hoặc để trống'
                        }
                        className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-bold tracking-wider text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const prefix = isSingle ? 'TEAM' : 'THI';
                          handleChangeUnifiedPassword(`${prefix}${Math.floor(1000 + Math.random() * 9000)}`);
                        }}
                        className="px-3 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Tạo Pass Mới
                      </button>
                      {Boolean(currentPass) && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(currentPass);
                            showToast?.(`Đã sao chép mật khẩu: ${currentPass}`);
                          }}
                          className="px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy Pass
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Contextual Inline Strip for Speaking Daily */}
                  {isSpeakingSingle && activePurpose === 'speaking_daily' && (
                    <div className="p-3.5 rounded-md bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div className="min-w-0">
                        <label className="text-xs font-bold text-amber-900 dark:text-amber-300 mb-1 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" /> Ngày giao bài Speaking Daily
                        </label>
                        <input
                          type="date"
                          value={sp.dailyDate || getVietnamTodayDateKey()}
                          onChange={e =>
                            setTestForm(prev => ({
                              ...prev,
                              speaking: {
                                ...normalizeSpeakingSection(prev.speaking),
                                speakingTrack: 'daily',
                                dailyDate: e.target.value
                              }
                            }))
                          }
                          className="w-full min-w-0 px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-amber-200 dark:border-[#27272A] text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]"
                        />
                      </div>
                      <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
                        <input
                          type="checkbox"
                          checked={sp.dailyMandatory}
                          onChange={e =>
                            setTestForm(prev => ({
                              ...prev,
                              speaking: {
                                ...normalizeSpeakingSection(prev.speaking),
                                speakingTrack: 'daily',
                                dailyMandatory: e.target.checked
                              }
                            }))
                          }
                          className="mt-0.5 w-4 h-4 accent-[#0369A1] dark:accent-[#38BDF8]"
                        />
                        <span className="text-xs text-[#334155] dark:text-[#D4D4D8] leading-snug">
                          <strong>Bắt buộc hoàn thành mỗi ngày</strong> — tự báo học viên chưa làm &amp; gắn <b>#SpeakingDaily</b>.
                        </span>
                      </label>
                    </div>
                  )}

                  {!isSingle && (
                    <div className="p-3.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <ShoppingBag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                            Chi Phí Test Full 4 Kỹ Năng (1 Lượt Duy Nhất)
                          </span>
                        </div>
                        <span className="text-xs font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                          {Number(testForm.priceVnd || 0) > 0 ? formatVndCurrency(Number(testForm.priceVnd)) : 'Miễn phí (0đ)'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { v: 100000, label: 'Thực chiến (100.000đ)' },
                          { v: 300000, label: 'Mock Test Định Kỳ (300.000đ)' },
                          { v: 0, label: 'Miễn phí (0đ)' }
                        ].map(preset => {
                          const isSelected = Number(testForm.priceVnd || 0) === preset.v;
                          return (
                            <button
                              key={preset.v}
                              type="button"
                              onClick={() =>
                                setTestForm(prev => ({
                                  ...prev,
                                  priceVnd: preset.v,
                                  examCategory: preset.v >= 300000 ? 'periodic_mock' : 'real_exam',
                                  examPurpose: 'real_exam',
                                  enableLiveMonitor: preset.v >= 300000,
                                  maxAttempts: 1
                                }))
                              }
                              className={`px-3 py-1.5 rounded-md text-xs font-bold border tabular-nums transition-colors ${
                                isSelected
                                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                  : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                        <div className="flex items-center gap-1.5 sm:ml-auto">
                          <span className="text-xs font-bold text-[#475569] dark:text-[#A1A1AA]">Khác:</span>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={Number(testForm.priceVnd || 0)}
                            onChange={e => {
                              const nextPrice = Math.max(0, Math.round(Number(e.target.value) || 0));
                              setTestForm(prev => ({
                                ...prev,
                                priceVnd: nextPrice,
                                examPurpose: nextPrice > 0 ? 'paid_practice' : 'free_practice'
                              }));
                            }}
                            className="w-28 px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Student-Facing Hashtags Strip */}
                  <div className="p-3.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Hash className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                          Hashtag Hiển Thị Bên Học Sinh
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-[#64748B] dark:text-[#A1A1AA]">Trên thẻ HS:</span>
                        {effectiveTags.map(item => (
                          <span
                            key={item.tag}
                            className={`text-xs font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                              item.kind === 'real_exam'
                                ? 'bg-rose-700 text-white border-rose-600'
                                : item.kind === 'password'
                                ? 'bg-[#0369A1] text-white border-[#0284C7]'
                                : item.kind === 'daily'
                                ? 'bg-amber-700 text-white border-amber-600'
                                : item.kind === 'forecast'
                                ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                : item.kind === 'practice'
                                ? 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD] dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:border-[#0284C7]/40'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                            }`}
                          >
                            <span>{item.tag}</span>
                            {rawTagsList.some(t => t.toLowerCase() === item.tag.toLowerCase()) && (
                              <button
                                type="button"
                                onClick={() => togglePresetHashtag(item.tag)}
                                title={`Gỡ ${item.tag}`}
                                className="hover:opacity-75"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRESET_TEST_HASHTAGS.map(preset => {
                        const isSelected = effectiveTags.some(
                          t => t.tag.toLowerCase() === preset.tag.toLowerCase()
                        );
                        return (
                          <button
                            key={preset.tag}
                            type="button"
                            onClick={() => togglePresetHashtag(preset.tag)}
                            className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                              isSelected
                                ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                            }`}
                          >
                            {isSelected ? `✓ ${preset.tag}` : `+ ${preset.tag}`}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <input
                        type="text"
                        value={customHashtagInput}
                        onChange={e => setCustomHashtagInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomHashtag();
                          }
                        }}
                        placeholder="Nhập #hashtag riêng (VD: #LớpTối246, #Cam19)..."
                        className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomHashtag}
                        className="px-3 py-1.5 rounded-md bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-bold hover:opacity-90 transition-opacity"
                      >
                        + Thêm #Hashtag
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </section>

          {/* 4. Visibility, Attempt Limit & Class Assignment */}
          <section className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Visibility Setting */}
              <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3 min-w-0">
                <div>
                  <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    {cfg.visibility === 'private' ? (
                      <EyeOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    Chế Độ Hiển Thị Đề Thi
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1">
                    Chọn <b>Chỉ mình tôi</b> khi đang soạn thảo để học viên chưa thấy đề.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTestForm(prev => ({ ...prev, visibility: 'public' }))}
                    className={`px-3 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                      cfg.visibility === 'public'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-emerald-500'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" /> Công khai (HS thấy)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestForm(prev => ({ ...prev, visibility: 'private' }))}
                    className={`px-3 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                      cfg.visibility === 'private'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-amber-500'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5 shrink-0" /> Chỉ mình tôi (Ẩn)
                  </button>
                </div>
              </div>

              {/* Attempt Limit Setting */}
              <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3 min-w-0">
                <div>
                  <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Số Lần Học Viên Được Làm Bài
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1">
                    Đặt <b>0</b> để luyện tự do không giới hạn, hoặc <b>1</b> cho bài thi thật.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTestForm(prev => ({ ...prev, maxAttempts: 0 }))}
                    className={`px-3 py-2 rounded-md text-xs font-bold border transition-colors ${
                      cfg.maxAttempts === 0
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                    }`}
                  >
                    Thi Thử (Nhiều lần)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestForm(prev => ({ ...prev, maxAttempts: 1 }))}
                    className={`px-3 py-2 rounded-md text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                      cfg.maxAttempts === 1
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-rose-500'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" /> Thi Thật (1 lần)
                  </button>
                  <div className="flex items-center gap-1.5 sm:ml-auto">
                    <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold">Tùy chỉnh:</span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={cfg.maxAttempts}
                      onChange={e => setTestForm(prev => ({ ...prev, maxAttempts: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-16 px-2.5 py-1.5 bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-bold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Class Scope Assignment Card */}
            {(() => {
              const classList = Object.values(classesDb || {}).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
              const assignedIds = Array.isArray(cfg.assignedClassIds) ? cfg.assignedClassIds : [];
              const isAllClasses = assignedIds.length === 0;
              const toggleAssignedClass = (cid) => {
                setTestForm(prev => {
                  const curr = Array.isArray(prev.assignedClassIds) ? prev.assignedClassIds : [];
                  const next = curr.includes(cid) ? curr.filter(x => x !== cid) : [...curr, cid];
                  return { ...prev, assignedClassIds: next };
                });
              };
              return (
                <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                        Giao Đề / Bài Tập Theo Lớp Học
                      </h3>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                        Chọn <strong>Tất cả học viên</strong> hoặc chỉ định riêng các lớp được nhìn thấy và nhận thông báo.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTestForm(prev => ({ ...prev, assignedClassIds: [] }))}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold border inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                        isAllClasses
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                          : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Tất cả học viên
                    </button>
                  </div>

                  {classList.length === 0 ? (
                    <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">
                      Chưa có lớp học nào. Tạo lớp tại tab <strong>6. Quản Lý Lớp Học</strong> trên Bảng Điều Khiển.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {classList.map(cls => {
                        const active = assignedIds.includes(cls.id);
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => toggleAssignedClass(cls.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                              active
                                ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border-[#0369A1] dark:border-[#38BDF8]'
                                : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                            }`}
                          >
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span>{cls.name}</span>
                            <span
                              className={`text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                                active
                                  ? 'bg-[#0369A1]/10 dark:bg-[#38BDF8]/20 text-[#0369A1] dark:text-[#38BDF8]'
                                  : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#64748B] dark:text-[#A1A1AA]'
                              }`}
                            >
                              {cls.studentUsernames?.length || 0} HS
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </section>

          {/* 5. Advanced Settings Divider & Group */}
          <section className="pt-5 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">
                Cài Đặt Nâng Cao (Hẹn Giờ · Thời Lượng · Quyền Xem &amp; Giám Sát)
              </h2>
            </div>

            {/* Schedule / Deadline Configuration */}
            <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Hẹn Giờ Mở Đề &amp; Hạn Chót Nộp Bài
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                    Mở tự do 24/7 hoặc đặt hạn chót nộp bài (luôn ghi nhận giờ vào, giờ nộp và thời gian làm).
                  </p>
                </div>
                {cfg.scheduleMode !== 'flexible' && cfg.dueAt && (
                  <span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 shrink-0">
                    Hạn: {formatViDateTime(cfg.dueAt)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'flexible',
                    icon: Clock,
                    title: 'Làm khi nào cũng được',
                    desc: 'Mở tự do 24/7, vẫn ghi lại thời gian làm và lúc nộp.'
                  },
                  {
                    id: 'deadline_lock',
                    icon: Lock,
                    title: 'Hẹn giờ — Khóa khi quá giờ',
                    desc: 'Hết hạn hệ thống tự khóa, học viên không vào làm hay nộp được nữa.'
                  },
                  {
                    id: 'deadline_track',
                    icon: Calendar,
                    title: 'Hẹn giờ — Quá giờ vẫn cho làm',
                    desc: 'Vượt hạn vẫn cho nộp nhưng bảng điểm đánh dấu nộp muộn.'
                  }
                ].map(opt => {
                  const active = cfg.scheduleMode === opt.id;
                  const OptIcon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setTestForm(prev => {
                          const defaultDue = prev.dueAt || Date.now() + 24 * 60 * 60 * 1000;
                          return {
                            ...prev,
                            scheduleMode: opt.id,
                            dueAt: opt.id === 'flexible' ? null : defaultDue
                          };
                        })
                      }
                      className={`p-3 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/15 border-[#0369A1] dark:border-[#38BDF8]'
                          : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                        <OptIcon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#0369A1] dark:text-[#38BDF8]' : 'text-[#64748B] dark:text-[#A1A1AA]'}`} />
                        <span>{opt.title}</span>
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-relaxed">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>

              {cfg.scheduleMode !== 'flexible' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 min-w-0">
                  <div className="space-y-1.5 min-w-0">
                    <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Hạn Chót Nộp Bài (Ngày &amp; Giờ) *
                    </label>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalInputValue(cfg.dueAt)}
                      onChange={e =>
                        setTestForm(prev => ({
                          ...prev,
                          dueAt: parseScheduleTimestamp(e.target.value)
                        }))
                      }
                      className="w-full max-w-full min-w-0 dark:[color-scheme:dark] px-3 py-2 bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {[
                        { label: '+1 giờ', ms: 3_600_000 },
                        { label: '+24 giờ', ms: 86_400_000 },
                        { label: '+3 ngày', ms: 3 * 86_400_000 },
                        { label: '+7 ngày', ms: 7 * 86_400_000 }
                      ].map(preset => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setTestForm(prev => ({ ...prev, dueAt: Date.now() + preset.ms }))}
                          className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-xs font-bold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                        Giờ Bắt Đầu Mở Đề (Tùy chọn)
                      </label>
                      {cfg.openAt && (
                        <button
                          type="button"
                          onClick={() => setTestForm(prev => ({ ...prev, openAt: null }))}
                          className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Mở ngay lập tức
                        </button>
                      )}
                    </div>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalInputValue(cfg.openAt)}
                      onChange={e =>
                        setTestForm(prev => ({
                          ...prev,
                          openAt: parseScheduleTimestamp(e.target.value)
                        }))
                      }
                      className="w-full max-w-full min-w-0 dark:[color-scheme:dark] px-3 py-2 bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                    <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                      {cfg.openAt ? `Học viên vào làm từ ${formatViDateTime(cfg.openAt)}.` : 'Bỏ trống để học viên làm ngay sau khi công khai.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Per-Skill Durations & Sequential Section Order */}
            <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3.5 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Thời Gian Từng Kỹ Năng &amp; Thứ Tự Thi Luân Phiên
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                    Đặt số phút cho từng kỹ năng và sắp xếp thứ tự làm bài từ trên xuống dưới.
                  </p>
                </div>
                <span className="text-xs font-bold tabular-nums bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 px-2.5 py-1 rounded-md shrink-0 self-start sm:self-auto">
                  Tổng thời gian: {cfg.order.reduce((acc, s) => acc + cfg.durations[s], 0)} phút
                </span>
              </div>

              <div className="space-y-2 min-w-0">
                {cfg.order.map((sId, idx) => {
                  const meta = skillLabels[sId];
                  const IconComp = meta.icon;
                  return (
                    <div
                      key={sId}
                      className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-[#18181B] px-3.5 py-2.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] min-w-0"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-[#F1F5F9] dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-extrabold text-xs tabular-nums flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <IconComp className={`w-4 h-4 shrink-0 ${meta.color}`} />
                        <span className="font-bold text-xs text-[#0F172A] dark:text-[#FAFAFA] truncate">{meta.name}</span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={cfg.durations[sId]}
                            onChange={e => {
                              const mins = Math.max(1, Number(e.target.value) || 1);
                              setTestForm(prev => ({
                                ...prev,
                                sectionDurations: { ...normalizeExamConfig(prev).durations, [sId]: mins }
                              }));
                            }}
                            className="w-16 px-2 py-1.5 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                          />
                          <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold">phút</span>
                        </div>

                        <div className="flex items-center gap-1 border-l border-[#E2E8F0] dark:border-[#27272A] pl-2.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSectionOrder(idx, -1)}
                            title="Đưa lên trước"
                            className="p-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] disabled:opacity-35 disabled:cursor-not-allowed text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === cfg.order.length - 1}
                            onClick={() => moveSectionOrder(idx, 1)}
                            title="Đưa xuống sau"
                            className="p-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] disabled:opacity-35 disabled:cursor-not-allowed text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-[#E2E8F0] dark:border-[#27272A]">
                <label className="flex items-start gap-2 cursor-pointer text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  <input
                    type="checkbox"
                    checked={cfg.sequentialMode}
                    onChange={e => setTestForm(prev => ({ ...prev, sequentialMode: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 rounded accent-[#0369A1] dark:accent-[#38BDF8] shrink-0"
                  />
                  <span>Khóa tuần tự theo từng phần (xong kỹ năng này mới sang kỹ năng sau, không quay lại)</span>
                </label>

                {cfg.sequentialMode && (
                  <label className="flex items-start gap-2 cursor-pointer text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                    <input
                      type="checkbox"
                      checked={cfg.allowEarlyNextSection}
                      onChange={e => setTestForm(prev => ({ ...prev, allowEarlyNextSection: e.target.checked }))}
                      className="mt-0.5 w-4 h-4 rounded accent-[#0369A1] dark:accent-[#38BDF8] shrink-0"
                    />
                    <span>Cho phép chuyển sớm sang phần sau (khóa phần cũ)</span>
                  </label>
                )}
              </div>
            </div>

            {/* Permission Control Card */}
            <div
              className={`p-4 rounded-lg border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 ${
                testForm.allowViewAnswers
                  ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex flex-wrap items-center gap-2">
                  {testForm.allowViewAnswers ? (
                    <Unlock className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>Quyền Xem Đáp Án Đúng Sau Khi Nộp Bài</span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                      testForm.allowViewAnswers
                        ? 'bg-emerald-100/80 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-amber-100/80 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                    }`}
                  >
                    {testForm.allowViewAnswers ? 'Đang bật' : 'Đang khóa'}
                  </span>
                </h3>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed max-w-xl">
                  Bật để học sinh xem đáp án đúng Listening, Reading và bài mẫu Writing sau khi nộp; tắt để chỉ hiện Đúng/Sai.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setTestForm(prev => ({ ...prev, allowViewAnswers: !prev.allowViewAnswers }))}
                className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                  testForm.allowViewAnswers
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                {testForm.allowViewAnswers ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" /> Đang Bật Cho Phép Xem Đáp Án
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" /> Đang Khóa Đáp Án Với Học Sinh
                  </>
                )}
              </button>
            </div>

            {/* Stealth Anti-Cheat Control Card (Hidden from Student UI) */}
            <div
              className={`p-4 rounded-lg border space-y-3 ${
                cfg.antiCheatEnabled
                  ? 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200 dark:border-rose-500/30'
                  : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A]'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5">
                <div className="min-w-0 space-y-1">
                  <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex flex-wrap items-center gap-2">
                    {cfg.antiCheatEnabled ? (
                      <ShieldCheck className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <EyeOff className="w-4 h-4 shrink-0 text-[#64748B] dark:text-[#A1A1AA]" />
                    )}
                    <span>Chế Độ Chống Gian Lận &amp; Kiểm Tra Extension</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#0F172A] dark:bg-[#27272A] text-[#FAFAFA]">
                      Ẩn với học sinh
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                        cfg.antiCheatEnabled
                          ? 'bg-rose-100/80 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                          : 'bg-white dark:bg-[#18181B] text-[#64748B] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                      }`}
                    >
                      {cfg.antiCheatEnabled ? 'Đang bật' : 'Đang tắt'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed max-w-xl">
                    Ghi nhận rời tab/mất focus, phát hiện side-panel &amp; extension can thiệp, chặn dán văn bản từ bên ngoài.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setTestForm(prev => ({
                      ...prev,
                      antiCheatEnabled: !cfg.antiCheatEnabled,
                      antiCheatExplicitlyDisabled: cfg.antiCheatEnabled
                    }))
                  }
                  className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                    cfg.antiCheatEnabled
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A]'
                  }`}
                >
                  {cfg.antiCheatEnabled ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" /> Đang Bật Chống Gian Lận
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" /> Đang Tắt (Luyện Tập Tự Do)
                    </>
                  )}
                </button>
              </div>

              {cfg.antiCheatEnabled && (
                <div className="pt-3 border-t border-rose-200/70 dark:border-rose-500/20 space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.allowInternalCopyPaste}
                      onChange={e =>
                        setTestForm(prev => ({
                          ...prev,
                          allowInternalCopyPaste: e.target.checked,
                          allowInternalCopyPasteExplicit: true
                        }))
                      }
                      className="mt-0.5 w-4 h-4 accent-[#0369A1] dark:accent-[#38BDF8] rounded shrink-0"
                    />
                    <span className="text-xs text-[#334155] dark:text-[#D4D4D8] leading-snug">
                      <strong>Cho phép Copy/Paste NỘI BỘ trong bài thi</strong> — được copy từ đề đọc/câu hỏi sang ô trả lời, vẫn <strong>CẤM 100%</strong> dán từ web/app bên ngoài.
                    </span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-rose-200/50 dark:border-rose-500/15">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.enableLiveMonitor}
                        onChange={e =>
                          setTestForm(prev => ({
                            ...prev,
                            enableLiveMonitor: e.target.checked
                          }))
                        }
                        className="mt-0.5 w-4 h-4 accent-[#0369A1] dark:accent-[#38BDF8] rounded shrink-0"
                      />
                      <span className="text-xs text-[#334155] dark:text-[#D4D4D8] leading-snug">
                        <strong>Giám Sát Trực Tiếp (Live Exam Monitor)</strong> — Mặc định bật cho Mock Test 300k (tắt cho đề 100k / Daily Zone). Bật lên sẽ chặn máy thứ 2 đang thi &amp; hiện trên bảng giám thị realtime.
                      </span>
                    </label>

                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                          Ngưỡng cảnh báo vi phạm (maxViolations)
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">
                          Vượt ngưỡng sẽ tô đỏ báo GV (không tự khóa nick hay tự buộc nộp).
                        </p>
                      </div>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={cfg.maxViolations}
                        onChange={e => {
                          const v = Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 3)));
                          setTestForm(prev => ({ ...prev, maxViolations: v }));
                        }}
                        className="w-16 px-2 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-bold text-center tabular-nums text-[#0F172A] dark:text-[#FAFAFA] shrink-0"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
        );
      })()}

      {/* TAB 2: LISTENING BUILDER (MULTI-TOPIC LIKE READING + AUDIO + IMAGE + CONTEXT + QUESTIONS) */}
      {builderTab === 'listening' && (() => {
        const tracks = getListeningTracks(testForm.listening);
        const activeIdx = Math.min(Math.max(0, builderListeningIdx), tracks.length - 1);
        const activeTrack = tracks[activeIdx];

        const addListeningTrack = () => {
          const nextNum = tracks.length + 1;
          const newTrack = {
            id: `track-${Date.now()}`,
            title: `Chủ đề ${nextNum}: Nội dung mới`,
            audioUrl: '',
            audioFileName: '',
            imageUrl: '',
            imageFileName: '',
            contextText: '',
            transcript: ''
          };
          setTestForm(prev => ({
            ...prev,
            listening: {
              ...prev.listening,
              tracks: [...getListeningTracks(prev.listening), newTrack]
            }
          }));
          setBuilderListeningIdx(tracks.length);
        };

        const removeListeningTrack = (removeIdx) => {
          if (tracks.length <= 1) return;
          const nextTracks = tracks.filter((_, i) => i !== removeIdx);
          const first = nextTracks[0] || {};
          const firstAudioTrack = nextTracks.find(tr => String(tr?.audioUrl || '').trim()) || first;
          setTestForm(prev => ({
            ...prev,
            listening: {
              ...prev.listening,
              tracks: nextTracks,
              audioUrl: firstAudioTrack.audioUrl || '',
              audioFileName: firstAudioTrack.audioFileName || '',
              imageUrl: first.imageUrl || '',
              imageFileName: first.imageFileName || '',
              contextText: first.contextText || '',
              transcript: first.transcript || '',
              questions: (prev.listening?.questions || []).map(q => {
                if (typeof q.trackIdx !== 'number') return q;
                if (q.trackIdx === removeIdx) return { ...q, trackIdx: 0 };
                if (q.trackIdx > removeIdx) return { ...q, trackIdx: q.trackIdx - 1 };
                return q;
              })
            }
          }));
          setBuilderListeningIdx(Math.max(0, Math.min(activeIdx, nextTracks.length - 1)));
        };

        return (
        <div className="space-y-5 min-w-0">
          {/* Listening Topics, Audio & Optional Diagram Card (mirroring Reading) */}
          <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-6 space-y-5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#27272A] pb-4">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2 flex-wrap tabular-nums">
                  <Headphones className="w-5 h-5 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                  <span>Nội Dung Bài Nghe Listening ({tracks.length} Bài · {countExamQuestionSlots(testForm.listening?.questions)}/40 câu)</span>
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1">
                  Chuẩn IELTS gồm 4 Part (Q1–10, Q11–20, Q21–30, Q31–40); Daily Zone dùng 1 hoặc nhiều bài tùy ý.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleQuickSplitListening4Parts}
                  className="bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold px-3 py-2 rounded-md transition-colors inline-flex items-center gap-1.5"
                  title="Tạo đủ 4 Part chuẩn IELTS Listening và tự động chia Q1–10, Q11–20, Q21–30, Q31–40"
                >
                  <Layers className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                  <span>Chia Chuẩn 4 Part (1–40)</span>
                </button>
                <button
                  type="button"
                  onClick={addListeningTrack}
                  className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors inline-flex items-center gap-1.5 tabular-nums"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm Bài Nghe #{tracks.length + 1}
                </button>
              </div>
            </div>

            {/* Numbered Topic Selector Bar (1, 2, 3...) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#F8FAFC] dark:bg-[#09090B] p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
              <div className="flex flex-nowrap overflow-x-auto max-w-full gap-1.5 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 flex-1">
                {tracks.map((tr, trIdx) => {
                  const trackSlotCount = countExamQuestionSlots(
                    (testForm.listening?.questions || []).filter(q =>
                      typeof q?.trackIdx === 'number' ? q.trackIdx === trIdx : trIdx === 0
                    )
                  );
                  return (
                  <button
                    key={tr.id || trIdx}
                    type="button"
                    onClick={() => setBuilderListeningIdx(trIdx)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold shrink-0 inline-flex items-center gap-1.5 border transition-colors ${
                      trIdx === activeIdx
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded text-xs font-extrabold tabular-nums inline-flex items-center justify-center shrink-0 ${
                        trIdx === activeIdx
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                      }`}
                    >
                      {trIdx + 1}
                    </span>
                    <span className="max-w-[160px] truncate">{tr.title || `Chủ đề ${trIdx + 1}`}</span>
                    <span
                      className={`text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded ${
                        trIdx === activeIdx
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {trackSlotCount} câu
                    </span>
                    {tr.audioUrl && (
                      <span title="Đã có file audio" className="inline-flex items-center">
                        <Headphones className="w-3 h-3 shrink-0 opacity-85" />
                      </span>
                    )}
                    {tr.imageUrl && (
                      <span title="Đã có ảnh minh họa" className="inline-flex items-center">
                        <Image className="w-3 h-3 shrink-0 opacity-85" />
                      </span>
                    )}
                  </button>
                  );
                })}
              </div>

              {tracks.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeListeningTrack(activeIdx)}
                  className="text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 px-2.5 py-1.5 rounded-md border border-rose-200 dark:border-rose-500/30 transition-colors inline-flex items-center gap-1 shrink-0 tabular-nums"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa Chủ Đề #{activeIdx + 1}
                </button>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5 tabular-nums">
                Tiêu Đề Chủ Đề / Bài Nghe #{activeIdx + 1}
              </label>
              <input
                type="text"
                value={activeTrack?.title || ''}
                onChange={e => updateListeningTrackField(activeIdx, { title: e.target.value })}
                className="w-full min-w-0 px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                placeholder={`VD: Chủ đề ${activeIdx + 1}: Everyday Conversation / Campus Map`}
              />
            </div>

            {/* Audio Upload & URL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              {/* Upload File Box */}
              <div className="border border-dashed border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg p-4 flex flex-col justify-between gap-3 min-w-0">
                <div>
                  <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] uppercase tracking-wide flex items-center gap-1.5 mb-1 tabular-nums">
                    <Upload className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Tải File Ghi Âm Chủ Đề #{activeIdx + 1}
                  </span>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Hỗ trợ MP3, WAV, OGG, M4A (tối đa 100MB/file).
                  </p>
                </div>

                <div className="space-y-2.5 min-w-0">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Chọn File Ghi Âm (.mp3 / .wav)</span>
                    <input
                      key={`audio-upload-${activeIdx}`}
                      type="file"
                      accept="audio/*"
                      onChange={e => handleAudioFileUpload(e, activeIdx)}
                      className="hidden"
                    />
                  </label>

                  {activeTrack?.audioFileName && (
                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#18181B] px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] text-xs min-w-0">
                      <span className="font-bold text-[#0369A1] dark:text-[#38BDF8] truncate inline-flex items-center gap-1.5 min-w-0">
                        <Headphones className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{activeTrack.audioFileName}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => updateListeningTrackField(activeIdx, { audioUrl: '', audioFileName: '' })}
                        className="text-rose-600 dark:text-rose-400 hover:underline font-bold shrink-0"
                      >
                        Xóa file
                      </button>
                    </div>
                  )}
                  {!activeTrack?.audioUrl &&
                    tracks.length > 1 &&
                    (() => {
                      const sharedSourceIdx = tracks.findIndex(tr => Boolean(String(tr?.audioUrl || '').trim()));
                      if (sharedSourceIdx < 0) return null;
                      return (
                        <div className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] bg-[#F0F9FF] dark:bg-[#0C4A6E]/25 border border-[#BAE6FD] dark:border-[#0369A1]/40 rounded-md px-2.5 py-2 leading-relaxed">
                          Đề này đang có sẵn file audio ở Chủ đề #{sharedSourceIdx + 1} — học sinh ở mọi Part sẽ tự động nghe chung file này. Chỉ cần tải thêm nếu muốn tách riêng audio cho từng Part.
                        </div>
                      );
                    })()}
                </div>
              </div>

              {/* Direct Audio URL & Preview */}
              <div className="space-y-3 min-w-0">
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5 tabular-nums">
                    Hoặc Dán URL File Audio Chủ Đề #{activeIdx + 1} (.mp3)
                  </label>
                  <input
                    type="text"
                    value={activeTrack?.audioUrl?.startsWith('data:') || activeTrack?.audioUrl?.startsWith('/api/sync/') ? '' : (activeTrack?.audioUrl || '')}
                    onChange={e =>
                      updateListeningTrackField(activeIdx, {
                        audioUrl: e.target.value,
                        audioFileName: e.target.value ? 'External Audio URL' : ''
                      })
                    }
                    placeholder={`https://example.com/ielts-listening-topic-${activeIdx + 1}.mp3`}
                    className="w-full min-w-0 px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                </div>

                {activeTrack?.audioUrl && (
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] p-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
                    <p className="text-xs font-bold text-[#475569] dark:text-[#A1A1AA] mb-2 tabular-nums">
                      Nghe thử file ghi âm Chủ đề #{activeIdx + 1}:
                    </p>
                    <audio
                      key={`preview-${activeIdx}-${activeTrack.audioUrl.slice(0, 32)}`}
                      controls
                      src={activeTrack.audioUrl}
                      className="w-full max-w-full min-w-0 h-9"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Optional Diagram & Context Text Collapsible Drawer */}
            {(() => {
              const hasListeningExtras = Boolean(activeTrack?.imageUrl || activeTrack?.contextText?.trim());
              const isExtrasOpen = hasListeningExtras || showAdvancedListeningExtras;
              return (
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] overflow-hidden min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedListeningExtras(v => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#18181B] transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] min-w-0">
                      <Image className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                      <span className="tabular-nums">Tùy chọn phụ: Ảnh Sơ Đồ / Bản Đồ &amp; Đề Dẫn Chủ Đề #{activeIdx + 1}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold">
                        {hasListeningExtras ? 'Đang có dữ liệu' : 'Tùy chọn'}
                      </span>
                    </div>
                    {isExtrasOpen ? <ChevronUp className="w-4 h-4 shrink-0 text-[#64748B]" /> : <ChevronDown className="w-4 h-4 shrink-0 text-[#64748B]" />}
                  </button>

                  {isExtrasOpen && (
                    <div className="p-4 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-4 bg-white dark:bg-[#18181B] min-w-0">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#F8FAFC] dark:bg-[#09090B] p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
                        <div className="space-y-3 min-w-0">
                          <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] uppercase flex items-center gap-1.5 tabular-nums">
                            <Image className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Ảnh Sơ Đồ / Map Chủ Đề #{activeIdx + 1}
                          </span>
                          <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                            Tải lên khi bài nghe có hình bản đồ (Map) hoặc sơ đồ (Diagram).
                          </p>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="cursor-pointer inline-flex items-center gap-1.5 bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors tabular-nums">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Tải Ảnh Chủ Đề #{activeIdx + 1}</span>
                              <input
                                key={`listening-img-upload-${activeIdx}`}
                                type="file"
                                accept="image/*"
                                onChange={e => handleListeningImageUpload(e, activeIdx)}
                                className="hidden"
                              />
                            </label>

                            {activeTrack?.imageUrl && (
                              <button
                                type="button"
                                onClick={() => updateListeningTrackField(activeIdx, { imageUrl: '', imageFileName: '' })}
                                className="px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-md border border-rose-200 dark:border-rose-500/30 transition-colors"
                              >
                                Xóa Ảnh
                              </button>
                            )}
                          </div>

                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                              Hoặc dán Link URL hình ảnh:
                            </label>
                            <input
                              type="text"
                              value={activeTrack?.imageUrl?.startsWith('data:') || activeTrack?.imageUrl?.startsWith('/api/sync/') ? '' : (activeTrack?.imageUrl || '')}
                              onChange={e => updateListeningTrackField(activeIdx, { imageUrl: e.target.value })}
                              placeholder="https://example.com/listening-map.png"
                              className="w-full min-w-0 px-3 py-2 bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-center bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-3 min-h-[140px] min-w-0">
                          {activeTrack?.imageUrl ? (
                            <img
                              src={activeTrack.imageUrl}
                              alt={`Listening Preview ${activeIdx + 1}`}
                              onClick={() => setZoomedReadingImg(activeTrack.imageUrl)}
                              className="max-h-44 max-w-full object-contain rounded-md border border-[#E2E8F0] dark:border-[#27272A] cursor-zoom-in"
                            />
                          ) : (
                            <div className="text-center text-xs text-[#64748B] dark:text-[#A1A1AA]">
                              <Image className="w-6 h-6 mx-auto mb-1 opacity-60" />
                              <span className="tabular-nums">Chưa có hình ảnh cho Chủ đề #{activeIdx + 1}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5 tabular-nums">
                          Văn Bản Đề Dẫn Phụ Cho Chủ Đề #{activeIdx + 1} (Tùy chọn)
                        </label>
                        <textarea
                          rows={3}
                          value={activeTrack?.contextText || ''}
                          onChange={e => updateListeningTrackField(activeIdx, { contextText: e.target.value })}
                          className="w-full min-w-0 p-3 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs leading-relaxed resize-y font-serif focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                          placeholder="Chỉ điền nếu muốn hiển thị thêm đoạn hướng dẫn dài ở cột trái..."
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Transcript Box (Clear Standalone Explanation for Teachers without MP3) */}
            <div className="min-w-0">
              <label className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5 tabular-nums">
                <span>Lời Thoại Audio / Transcript Chủ Đề #{activeIdx + 1}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 font-semibold">
                  Không có MP3? Dán văn bản vào đây máy tự đọc
                </span>
              </label>
              <textarea
                rows={4}
                value={activeTrack?.transcript || ''}
                onChange={e => updateListeningTrackField(activeIdx, { transcript: e.target.value })}
                className="w-full min-w-0 p-3 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                placeholder={`Dán lời thoại bài nghe tiếng Anh cho Chủ đề ${activeIdx + 1} tại đây (hoặc bỏ trống nếu đã tải file MP3 ở trên)...`}
              />
            </div>
          </div>

          <SkillQuestionWorkspace
            skill="listening"
            groups={tracks}
            activeIdx={activeIdx}
            activeGroup={activeTrack}
            questions={testForm.listening?.questions || []}
            activeTab={questionTabBySkill.listening}
            onChangeTab={tab => setQuestionTabBySkill(prev => ({ ...prev, listening: tab }))}
            sourceFilter={sourceFilterBySkill.listening}
            onChangeSourceFilter={f => setSourceFilterBySkill(prev => ({ ...prev, listening: f }))}
            filterByGroup={filterListeningByTrack}
            onSetFilterByGroup={setFilterListeningByTrack}
            onAddQuestion={qType => addQuestionToSkill('listening', qType)}
            onUpdateQuestion={(qId, field, value) => updateQuestionInSkill('listening', qId, field, value)}
            onUpdateOption={(qId, optIdx, val) => updateOptionInSkill('listening', qId, optIdx, val)}
            onRemoveQuestion={qId => removeQuestionFromSkill('listening', qId)}
            onChangeClozeText={val => updateListeningTrackField(activeIdx, { clozeText: val })}
            onChangeGroupImage={val => updateListeningTrackField(activeIdx, { imageUrl: val, imageFileName: val ? 'Uploaded Image' : '' })}
            onSyncCloze={() => handleSyncClozeQuestions('listening', 'trackIdx', activeIdx, activeTrack?.clozeText || '')}
            aiApiKey={aiApiKey}
            aiConfigured={aiConfigured}
            setApiTestState={setApiTestState}
            setShowApiKeyModal={setShowApiKeyModal}
            showToast={showToast}
            onApplyQuickAnswerText={(txt, opts) => handleQuickAnswerKeyText('listening', 'trackIdx', activeIdx, txt, opts)}
            onAssignImageToRange={(fromNum, toNum, imgUrl, opts) => handleAssignImageToQuestionRange('listening', fromNum, toNum, imgUrl, opts)}
            onApplyFlowchartBoxTemplate={(tpl, boxOpts) => handleApplyFlowchartBoxTemplate('listening', 'trackIdx', activeIdx, tpl, boxOpts)}
            onInsertCambridgePattern={patId => handleInsertCambridgePattern('listening', 'trackIdx', activeIdx, patId)}
            onSyncOptionsToGroup={(qId, overrideOpts) => handleSyncOptionsToGroup('listening', 'trackIdx', activeIdx, qId, overrideOpts)}
            onApplyAiExtraction={(extracted, opts) =>
              handleApplyAiExtraction('listening', 'trackIdx', activeIdx, extracted, opts)
            }
            onApplyListeningPdfExtraction={handleApplyListeningPdfExtraction}
            onSortQuestionsByNumber={() => handleSortSkillQuestionsByNumber('listening')}
          />
        </div>
        );
      })()}

      {/* TAB 3: READING BUILDER (MULTI-PASSAGE NUMBERED TOPICS + IMAGE UPLOAD + QUESTIONS CRUD) */}
      {builderTab === 'reading' && (() => {
        const passages = getReadingPassages(testForm.reading);
        const activeIdx = Math.min(Math.max(0, builderReadingIdx), passages.length - 1);
        const activePassage = passages[activeIdx];

        const addReadingPassage = () => {
          const nextNum = passages.length + 1;
          const newP = {
            id: `passage-${Date.now()}`,
            title: `Bài ${nextNum}: Chủ đề mới`,
            imageUrl: '',
            imageFileName: '',
            passageText: ''
          };
          setTestForm(prev => ({
            ...prev,
            reading: {
              ...prev.reading,
              passages: [...getReadingPassages(prev.reading), newP]
            }
          }));
          setBuilderReadingIdx(passages.length);
        };

        const removeReadingPassage = (removeIdx) => {
          if (passages.length <= 1) return;
          const nextPassages = passages.filter((_, i) => i !== removeIdx);
          const first = nextPassages[0] || {};
          setTestForm(prev => ({
            ...prev,
            reading: {
              ...prev.reading,
              passages: nextPassages,
              passageTitle: first.title || '',
              passageText: first.passageText || '',
              imageUrl: first.imageUrl || '',
              imageFileName: first.imageFileName || '',
              questions: (prev.reading?.questions || []).map(q => {
                if (typeof q.passageIdx !== 'number') return q;
                if (q.passageIdx === removeIdx) return { ...q, passageIdx: 0 };
                if (q.passageIdx > removeIdx) return { ...q, passageIdx: q.passageIdx - 1 };
                return q;
              })
            }
          }));
          setBuilderReadingIdx(Math.max(0, Math.min(activeIdx, nextPassages.length - 1)));
        };

        return (
        <div className="space-y-5 min-w-0">
          {/* Reading Passage & Image Upload Card */}
          <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-6 space-y-5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#27272A] pb-4">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2 flex-wrap tabular-nums">
                  <BookOpen className="w-5 h-5 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                  <span>Nội Dung Bài Đọc Reading ({passages.length} Bài · {countExamQuestionSlots(testForm.reading?.questions)}/40 câu)</span>
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1">
                  Chuẩn IELTS gồm 3 Passage: Bài 1 (Q1–13 · 13 câu), Bài 2 (Q14–26 · 13 câu), Bài 3 (Q27–40 · 14 câu) — tổng 40 câu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPassageSplitModal(true)}
                  className="bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold px-3 py-2 rounded-md transition-colors inline-flex items-center gap-1.5"
                  title="Tự động phân chia câu hỏi theo số thứ tự vào 3 Passage"
                >
                  <Layers className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                  <span>Chia Nhanh Câu Theo Passage</span>
                </button>
                <button
                  type="button"
                  onClick={addReadingPassage}
                  className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors inline-flex items-center gap-1.5 tabular-nums"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm Chủ Đề / Bài Đọc #{passages.length + 1}
                </button>
              </div>
            </div>

            {/* Numbered Passage Selector Bar (1, 2, 3...) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#F8FAFC] dark:bg-[#09090B] p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
              <div className="flex flex-nowrap overflow-x-auto max-w-full gap-1.5 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 flex-1">
                {passages.map((p, pIdx) => {
                  const passageSlotCount = countExamQuestionSlots(
                    (testForm.reading?.questions || []).filter(q =>
                      typeof q?.passageIdx === 'number' ? q.passageIdx === pIdx : pIdx === 0
                    )
                  );
                  return (
                  <button
                    key={p.id || pIdx}
                    type="button"
                    onClick={() => setBuilderReadingIdx(pIdx)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold shrink-0 inline-flex items-center gap-1.5 border transition-colors ${
                      pIdx === activeIdx
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded text-xs font-extrabold tabular-nums inline-flex items-center justify-center shrink-0 ${
                        pIdx === activeIdx
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                      }`}
                    >
                      {pIdx + 1}
                    </span>
                    <span className="max-w-[160px] truncate">{p.title || `Bài đọc ${pIdx + 1}`}</span>
                    <span
                      className={`text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded ${
                        pIdx === activeIdx
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {passageSlotCount} câu
                    </span>
                  </button>
                  );
                })}
              </div>

              {passages.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeReadingPassage(activeIdx)}
                  className="text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 px-2.5 py-1.5 rounded-md border border-rose-200 dark:border-rose-500/30 transition-colors inline-flex items-center gap-1 shrink-0 tabular-nums"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa Bài #{activeIdx + 1}
                </button>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5 tabular-nums">
                Tiêu Đề Bài Đọc / Chủ Đề #{activeIdx + 1}
              </label>
              <input
                type="text"
                value={activePassage?.title || ''}
                onChange={e => updateReadingPassageField(activeIdx, { title: e.target.value })}
                className="w-full min-w-0 px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                placeholder={`VD: Bài ${activeIdx + 1}: The Evolution of Urban Architecture`}
              />
            </div>

            {/* Collapsible Reading Image Upload & URL */}
            {(() => {
              const hasReadingImg = Boolean(activePassage?.imageUrl);
              const isImgOpen = hasReadingImg || showAdvancedReadingImg;
              return (
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] overflow-hidden min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedReadingImg(v => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#18181B] transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] min-w-0">
                      <Image className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                      <span className="tabular-nums">Tùy chọn phụ: Ảnh Minh Họa / Đề Chụp Kèm Bài Đọc #{activeIdx + 1}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold">
                        {hasReadingImg ? 'Đang có ảnh' : 'Tùy chọn'}
                      </span>
                    </div>
                    {isImgOpen ? <ChevronUp className="w-4 h-4 shrink-0 text-[#64748B]" /> : <ChevronDown className="w-4 h-4 shrink-0 text-[#64748B]" />}
                  </button>

                  {isImgOpen && (
                    <div className="p-4 border-t border-[#E2E8F0] dark:border-[#27272A] grid grid-cols-1 md:grid-cols-2 gap-4 bg-white dark:bg-[#18181B] min-w-0">
                      <div className="space-y-3 min-w-0">
                        <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] uppercase flex items-center gap-1.5 tabular-nums">
                          <Image className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Tải Ảnh Kèm Bài #{activeIdx + 1}
                        </span>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                          Chỉ dùng khi muốn hiển thị ảnh gốc cho học sinh (muốn AI tách chữ hãy dùng khung Tạo Tự Động bên dưới).
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="cursor-pointer inline-flex items-center gap-1.5 bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors tabular-nums">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Tải Ảnh Cho Bài #{activeIdx + 1}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={e => handleReadingImageUpload(e, activeIdx)}
                              className="hidden"
                            />
                          </label>

                          {activePassage?.imageUrl && (
                            <button
                              type="button"
                              onClick={() => updateReadingPassageField(activeIdx, { imageUrl: '', imageFileName: '' })}
                              className="px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-md border border-rose-200 dark:border-rose-500/30 transition-colors"
                            >
                              Xóa Ảnh
                            </button>
                          )}
                        </div>

                        <div className="min-w-0">
                          <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                            Hoặc dán Link URL hình ảnh:
                          </label>
                          <input
                            type="text"
                            value={activePassage?.imageUrl?.startsWith('data:') || activePassage?.imageUrl?.startsWith('/api/sync/') ? '' : (activePassage?.imageUrl || '')}
                            onChange={e => updateReadingPassageField(activeIdx, { imageUrl: e.target.value })}
                            placeholder="https://example.com/reading-diagram.png"
                            className="w-full min-w-0 px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-center bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-3 min-h-[140px] min-w-0">
                        {activePassage?.imageUrl ? (
                          <img
                            src={activePassage.imageUrl}
                            alt={`Reading Preview ${activeIdx + 1}`}
                            onClick={() => setZoomedReadingImg(activePassage.imageUrl)}
                            className="max-h-44 max-w-full object-contain rounded-md border border-[#E2E8F0] dark:border-[#27272A] cursor-zoom-in"
                          />
                        ) : (
                          <div className="text-center text-xs text-[#64748B] dark:text-[#A1A1AA]">
                            <Image className="w-6 h-6 mx-auto mb-1 opacity-60" />
                            <span className="tabular-nums">Chưa có hình ảnh cho Bài #{activeIdx + 1}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Passage Text */}
            <div className="min-w-0">
              <label className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5 tabular-nums">
                <span>Nội Dung Văn Bản Bài Đọc #{activeIdx + 1}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 font-semibold">
                  Dán từ Word/PDF hoặc dùng Tạo Tự Động (AI) bên dưới
                </span>
              </label>
              <textarea
                rows={7}
                value={activePassage?.passageText || ''}
                onChange={e => updateReadingPassageField(activeIdx, { passageText: e.target.value })}
                className="w-full min-w-0 p-3.5 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs sm:text-[13px] leading-relaxed resize-y font-serif focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                placeholder={`Dán đoạn văn Reading Bài ${activeIdx + 1} tại đây...`}
              />
            </div>
          </div>

          <SkillQuestionWorkspace
            skill="reading"
            groups={passages}
            activeIdx={activeIdx}
            activeGroup={activePassage}
            questions={testForm.reading?.questions || []}
            activeTab={questionTabBySkill.reading}
            onChangeTab={tab => setQuestionTabBySkill(prev => ({ ...prev, reading: tab }))}
            sourceFilter={sourceFilterBySkill.reading}
            onChangeSourceFilter={f => setSourceFilterBySkill(prev => ({ ...prev, reading: f }))}
            filterByGroup={filterReadingByPassage}
            onSetFilterByGroup={setFilterReadingByPassage}
            onAddQuestion={qType => addQuestionToSkill('reading', qType)}
            onUpdateQuestion={(qId, field, value) => updateQuestionInSkill('reading', qId, field, value)}
            onUpdateOption={(qId, optIdx, val) => updateOptionInSkill('reading', qId, optIdx, val)}
            onRemoveQuestion={qId => removeQuestionFromSkill('reading', qId)}
            onChangeClozeText={val => updateReadingPassageField(activeIdx, { clozeText: val })}
            onChangeGroupImage={val => updateReadingPassageField(activeIdx, { imageUrl: val, imageFileName: val ? 'Uploaded Image' : '' })}
            onSyncCloze={() => handleSyncClozeQuestions('reading', 'passageIdx', activeIdx, activePassage?.clozeText || '')}
            aiApiKey={aiApiKey}
            aiConfigured={aiConfigured}
            setApiTestState={setApiTestState}
            setShowApiKeyModal={setShowApiKeyModal}
            showToast={showToast}
            onApplyQuickAnswerText={(txt, opts) => handleQuickAnswerKeyText('reading', 'passageIdx', activeIdx, txt, opts)}
            onAssignImageToRange={(fromNum, toNum, imgUrl, opts) => handleAssignImageToQuestionRange('reading', fromNum, toNum, imgUrl, opts)}
            onApplyFlowchartBoxTemplate={(tpl, boxOpts) => handleApplyFlowchartBoxTemplate('reading', 'passageIdx', activeIdx, tpl, boxOpts)}
            onInsertCambridgePattern={patId => handleInsertCambridgePattern('reading', 'passageIdx', activeIdx, patId)}
            onSyncOptionsToGroup={(qId, overrideOpts) => handleSyncOptionsToGroup('reading', 'passageIdx', activeIdx, qId, overrideOpts)}
            onApplyAiExtraction={(extracted, opts) =>
              handleApplyAiExtraction('reading', 'passageIdx', activeIdx, extracted, opts)
            }
            onApplyReadingPdfExtraction={handleApplyReadingPdfExtraction}
            onQuickAllocatePassages={() => setShowPassageSplitModal(true)}
            onSortQuestionsByNumber={() => handleSortSkillQuestionsByNumber('reading')}
          />
        </div>
        );
      })()}

      {/* TAB 4: WRITING BUILDER (AI AUTO-EXTRACT, PROMPTS, CHART IMAGE & MODEL ANSWERS) */}
      {builderTab === 'writing' && (() => {
        const wCfg = normalizeExamConfig(testForm);
        const wScope = wCfg.writingTaskScope || 'both';
        return (
        <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-6 space-y-6 min-w-0">
          <AiWritingExtractorPanel
            aiApiKey={aiApiKey}
            aiConfigured={aiConfigured}
            onApplyWritingExtraction={handleApplyWritingExtraction}
            setApiTestState={setApiTestState}
            setShowApiKeyModal={setShowApiKeyModal}
            showToast={showToast}
            writingScope={wScope}
          />

          {/* Task 1 */}
          {wScope !== 'task2' && (
          <div className={`space-y-4 min-w-0 ${wScope === 'both' ? 'pb-6 border-b border-[#E2E8F0] dark:border-[#27272A]' : ''}`}>
            <h3 className="font-extrabold text-sm sm:text-base text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2 tabular-nums">
              <PenTool className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" /> Writing Academic Task 1 (Tối thiểu 150 từ)
            </h3>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">Đề Bài Writing Task 1 (Prompt)</label>
              <textarea
                rows={3}
                value={testForm.writing?.task1?.prompt || ''}
                onChange={e =>
                  setTestForm({
                    ...testForm,
                    writing: { ...testForm.writing, task1: { ...testForm.writing.task1, prompt: e.target.value } }
                  })
                }
                className="w-full min-w-0 p-3 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs sm:text-[13px] leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
            </div>

            {/* Task 1 Chart Image Upload */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#F8FAFC] dark:bg-[#09090B] p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] min-w-0">
              <div className="space-y-2.5 min-w-0">
                <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Hình Ảnh Biểu Đồ / Bản Đồ Writing Task 1 (Tùy chọn)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Tải Ảnh Biểu Đồ Task 1</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleWritingTask1ImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    data-testid="ai-generate-task1-image-btn"
                    onClick={async () => {
                      const defaultPrompt = String(testForm.writing?.task1?.prompt || 'IELTS Writing Task 1 Chart').trim();
                      const userPrompt =
                        typeof window !== 'undefined' && typeof window.prompt === 'function'
                          ? window.prompt('Nhập mô tả Biểu đồ / Bản đồ Task 1 để AI tự vẽ hình minh họa:', defaultPrompt)
                          : defaultPrompt;
                      if (userPrompt === null) return;
                      try {
                        const dataUrl = await generateAiIllustrationDataUrl({
                          apiKey: aiApiKey,
                          prompt: userPrompt || defaultPrompt,
                          kind: /map|plan|island|town|park|floor/i.test(userPrompt || defaultPrompt) ? 'map_diagram' : 'chart',
                          title: (userPrompt || defaultPrompt).slice(0, 64)
                        });
                        setTestForm(prev => ({
                          ...prev,
                          writing: {
                            ...prev.writing,
                            task1: { ...prev.writing?.task1, imageUrl: dataUrl }
                          }
                        }));
                        showToast?.('✨ Đã tạo hình ảnh Biểu đồ / Bản đồ Task 1 bằng AI!');
                      } catch (err) {
                        showToast?.(err?.message || 'Không thể tạo ảnh AI.', 'error');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 bg-[#F0F9FF] dark:bg-[#0284C7]/20 hover:bg-[#E0F2FE] dark:hover:bg-[#0284C7]/30 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 text-xs font-bold px-3.5 py-2 rounded-md transition-colors"
                  >
                    <Image className="w-3.5 h-3.5" />
                    <span>Tạo AI Hình Ảnh</span>
                  </button>
                  {testForm.writing?.task1?.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setTestForm(prev => ({
                          ...prev,
                          writing: { ...prev.writing, task1: { ...prev.writing.task1, imageUrl: '' } }
                        }))
                      }
                      className="text-xs text-rose-600 dark:text-rose-400 font-bold hover:underline"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>

              {testForm.writing?.task1?.imageUrl && (
                <div className="bg-white dark:bg-[#18181B] p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] flex justify-center min-w-0">
                  <img
                    src={testForm.writing.task1.imageUrl}
                    alt="Task 1 Chart Preview"
                    className="max-h-36 max-w-full object-contain rounded-md border border-[#E2E8F0] dark:border-[#27272A]"
                  />
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-emerald-800 dark:text-emerald-400 mb-1.5">
                Bài Mẫu Tham Khảo Task 1 (Hiển thị khi bật cho phép xem đáp án)
              </label>
              <textarea
                rows={4}
                value={testForm.writing?.task1?.modelAnswer || ''}
                onChange={e =>
                  setTestForm({
                    ...testForm,
                    writing: { ...testForm.writing, task1: { ...testForm.writing.task1, modelAnswer: e.target.value } }
                  })
                }
                placeholder="Nhập bài viết mẫu Band 8.0+ cho Task 1..."
                className="w-full min-w-0 p-3 border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/30 dark:bg-emerald-950/15 text-[#0F172A] dark:text-[#FAFAFA] rounded-md text-xs sm:text-[13px] leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>
          )}

          {/* Task 2 */}
          {wScope !== 'task1' && (
          <div className="space-y-4 min-w-0">
            <h3 className="font-extrabold text-sm sm:text-base text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2 tabular-nums">
              <PenTool className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" /> Writing Academic Task 2 (Tối thiểu 250 từ)
            </h3>

            {wCfg.testMode === 'single_skill' && wCfg.focusSkill === 'writing' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
                <label className="block space-y-1.5 min-w-0">
                  <span className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Chủ đề Writing Task 2</span>
                  <select
                    value={testForm.writingTask2Topic || ''}
                    onChange={e => setTestForm(prev => ({ ...prev, writingTask2Topic: e.target.value }))}
                    className="w-full min-w-0 px-3 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  >
                    <option value="">Chọn chủ đề</option>
                    {DAILY_WRITING_T2_TOPICS.map(topic => (
                      <option key={topic.id} value={topic.id}>{topic.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5 min-w-0">
                  <span className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Dạng câu hỏi</span>
                  <select
                    value={testForm.writingTask2QuestionType || ''}
                    onChange={e => setTestForm(prev => ({ ...prev, writingTask2QuestionType: e.target.value }))}
                    className="w-full min-w-0 px-3 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  >
                    <option value="">Chọn dạng bài</option>
                    {DAILY_WRITING_T2_QUESTION_TYPES.map(questionType => (
                      <option key={questionType.id} value={questionType.id}>{questionType.label}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="min-w-0">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">Đề Bài Writing Task 2 (Prompt)</label>
              <textarea
                rows={3}
                value={testForm.writing?.task2?.prompt || ''}
                onChange={e =>
                  setTestForm({
                    ...testForm,
                    writing: { ...testForm.writing, task2: { ...testForm.writing.task2, prompt: e.target.value } }
                  })
                }
                className="w-full min-w-0 p-3 bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#27272A] rounded-md text-xs sm:text-[13px] leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-emerald-800 dark:text-emerald-400 mb-1.5">
                Bài Mẫu Tham Khảo Task 2 (Hiển thị khi bật cho phép xem đáp án)
              </label>
              <textarea
                rows={4}
                value={testForm.writing?.task2?.modelAnswer || ''}
                onChange={e =>
                  setTestForm({
                    ...testForm,
                    writing: { ...testForm.writing, task2: { ...testForm.writing.task2, modelAnswer: e.target.value } }
                  })
                }
                placeholder="Nhập bài viết mẫu Band 8.0+ cho Task 2..."
                className="w-full min-w-0 p-3 border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/30 dark:bg-emerald-950/15 text-[#0F172A] dark:text-[#FAFAFA] rounded-md text-xs sm:text-[13px] leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>
          )}
        </div>
        );
      })()}
      {/* TAB 5: SPEAKING AI BUILDER (PART 1, PART 2 CUE CARD, PART 3) */}
      {builderTab === 'speaking' && (
        <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-6 min-w-0">
          <SpeakingBuilderPanel
            aiApiKey={aiApiKey}
            aiConfigured={aiConfigured}
            onChangeSpeaking={nextSp =>
              setTestForm(prev => {
                const normalizedSp = normalizeSpeakingSection(nextSp);
                const pass = String(normalizedSp.roomPassword || '').trim();
                return {
                  ...prev,
                  ...(normalizedSp.speakingTrack === 'exam_room'
                    ? {
                        examPurpose: 'real_exam',
                        examPassword: pass,
                        hasExamPassword: Boolean(pass || normalizedSp.hasRoomPassword),
                        maxAttempts: prev.maxAttempts > 0 ? prev.maxAttempts : 1
                      }
                    : {
                        examPurpose: prev.visibility === 'private' ? 'draft' : 'free_practice',
                        examPassword: '',
                        hasExamPassword: false
                      }),
                  hashtags: normalizedSp.hashtags?.length ? normalizedSp.hashtags : prev.hashtags,
                  speaking: normalizedSp
                };
              })
            }
            setApiTestState={setApiTestState}
            setShowApiKeyModal={setShowApiKeyModal}
            showToast={showToast}
            speakingData={testForm.speaking}
          />
        </div>
      )}

      <QuickPassageSplitModal
        isOpen={showPassageSplitModal}
        onClose={() => setShowPassageSplitModal(false)}
        questions={testForm.reading?.questions || []}
        passages={getReadingPassages(testForm.reading)}
        onApply={handleApplyPassageSplit}
      />
      </div>
    </div>
  );
}
