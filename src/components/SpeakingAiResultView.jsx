import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Heart,
  Info,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Pin,
  Play,
  Printer,
  Share2,
  Sparkles,
  Square,
  Target,
  Volume2,
  X
} from 'lucide-react';
import {
  buildNormalizedSpeakingViews,
  evaluatePronunciationPractice,
  matchAnnotationsToSegments,
  splitInlineCorrectionDiff
} from '../utils/speakingAnnotationMatcher';

const SAVED_VOCAB_STORAGE_KEY = 'ielts_speaking_saved_vocab_v1';
const PINNED_TIPS_STORAGE_KEY = 'ielts_speaking_pinned_tips_v1';
const FAVORITE_SAMPLES_STORAGE_KEY = 'ielts_speaking_fav_samples_v1';

const CRITERIA_TABS = [
  { key: 'fluency', label: 'Trôi chảy', short: 'FC' },
  { key: 'lexical', label: 'Từ vựng', short: 'LR' },
  { key: 'grammar', label: 'Ngữ pháp', short: 'GRA' },
  { key: 'pronunciation', label: 'Phát âm', short: 'PR' }
];

const IMPROVED_STYLE_KEYS = [
  { key: 'sample', displayLabel: 'Mẫu' },
  { key: 'concise', displayLabel: 'Gọn gàng' },
  { key: 'natural', displayLabel: 'Chill' },
  { key: 'originalIdea', displayLabel: 'Giống gốc' }
];

function getBandBadgeTone(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) {
    return 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200';
  }
  if (n >= 8.0) return 'bg-[#7C3AED] text-white';
  if (n >= 6.5) return 'bg-[#00C49A] text-white';
  if (n >= 5.5) return 'bg-amber-400 text-slate-950';
  return 'bg-rose-500 text-white';
}

function getOverallCircleTone(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) {
    return 'bg-slate-400 dark:bg-zinc-600 text-white';
  }
  if (n >= 8.0) return 'bg-[#7C3AED] text-white shadow-violet-500/30';
  if (n >= 6.5) return 'bg-[#00C49A] text-white shadow-emerald-500/30';
  if (n >= 5.5) return 'bg-amber-500 text-white shadow-amber-500/25';
  return 'bg-rose-500 text-white shadow-rose-500/25';
}

function stripMarkdownBold(text = '') {
  return String(text || '').replace(/\*\*(.+?)\*\*/g, '$1').trim();
}

function renderBoldCollocations(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const parts = raw.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong
          key={i}
          className="font-extrabold text-[#0F172A] dark:text-white"
        >
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function buildWaveformBars(seedStr = '', count = 54) {
  const s = String(seedStr || 'speaking');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars = [];
  for (let i = 0; i < count; i += 1) {
    h ^= i * 2654435761;
    h = Math.imul(h, 2246822519);
    const norm = ((h >>> 0) % 100) / 100;
    // Give realistic speech cadence with gentle pauses
    const pauseDip = (i % 13 === 4 || i % 19 === 11) ? 0.25 : 1;
    const heightPct = Math.round((22 + norm * 74) * pauseDip);
    bars.push(Math.max(16, Math.min(96, heightPct)));
  }
  return bars;
}

function loadJsonArrayLocal(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistJsonArrayLocal(key, list, limit = 120) {
  try {
    localStorage.setItem(key, JSON.stringify((list || []).slice(0, limit)));
  } catch {}
}

function loadSavedVocabLocal() {
  return loadJsonArrayLocal(SAVED_VOCAB_STORAGE_KEY);
}

function persistSavedVocabLocal(list) {
  persistJsonArrayLocal(SAVED_VOCAB_STORAGE_KEY, list, 120);
}

function pickEnglishVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  return (
    voices.find(v => /^en-GB/i.test(v.lang) && /natural|google|daniel|serena|samantha|libby/i.test(v.name)) ||
    voices.find(v => /^en-US/i.test(v.lang) && /natural|google|samantha|aria|guy/i.test(v.name)) ||
    voices.find(v => /^en-GB/i.test(v.lang)) ||
    voices.find(v => /^en-US/i.test(v.lang)) ||
    voices.find(v => /^en/i.test(v.lang)) ||
    null
  );
}

export default function SpeakingAiResultView({
  attempt = null,
  aiSpeakingDetail = null,
  canShowApprovedScores = true,
  compact = false,
  onShowToast = null
}) {
  const views = useMemo(
    () => buildNormalizedSpeakingViews({ attempt, aiSpeakingDetail }),
    [attempt, aiSpeakingDetail]
  );

  const [selectedQIdx, setSelectedQIdx] = useState(0);
  const [activeCriterionKey, setActiveCriterionKey] = useState('grammar');
  const [activeAnnotation, setActiveAnnotation] = useState(null);
  const [activeStyleKey, setActiveStyleKey] = useState('sample');
  const [showImproveSentences, setShowImproveSentences] = useState(false);
  const [showCriterionDetail, setShowCriterionDetail] = useState(false);
  const [highlightRightCol, setHighlightRightCol] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [pinnedTips, setPinnedTips] = useState(() => loadJsonArrayLocal(PINNED_TIPS_STORAGE_KEY));
  const [favoriteSampleIds, setFavoriteSampleIds] = useState(() => loadJsonArrayLocal(FAVORITE_SAMPLES_STORAGE_KEY));

  // Audio playback state
  const audioElRef = useRef(null);
  const rightColRef = useRef(null);
  const improvedBoxRef = useRef(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  // TTS state
  const [ttsActiveKey, setTtsActiveKey] = useState('');

  // Text selection -> Quick Translate state
  const [selectionPopup, setSelectionPopup] = useState(null); // { phrase, contextSentence }
  const [translatingPhrase, setTranslatingPhrase] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [savedVocabCards, setSavedVocabCards] = useState(() => loadSavedVocabLocal());

  // Pronunciation practice mini-modal state
  const [practiceCard, setPracticeCard] = useState(null);
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [recognizedText, setRecognizedText] = useState('');
  const [practiceError, setPracticeError] = useState('');
  const recognitionRef = useRef(null);

  const safeIdx = Math.min(selectedQIdx, Math.max(0, views.length - 1));
  const currentView = views[safeIdx] || null;

  const handleSelectQuestion = (idx) => {
    setSelectedQIdx(idx);
    setActiveAnnotation(null);
    setSelectionPopup(null);
    setTranslateError('');
    setIsPlayingAudio(false);
    setAudioTime(0);
    setAudioDuration(views[idx]?.durationSec || 0);
  };

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {}
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const speakText = useCallback((text, key) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      onShowToast?.('Trình duyệt không hỗ trợ đọc giọng nói (TTS).', 'error');
      return;
    }
    const clean = stripMarkdownBold(text);
    if (!clean) return;
    if (ttsActiveKey === key) {
      window.speechSynthesis.cancel();
      setTtsActiveKey('');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    const voice = pickEnglishVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = 'en-GB';
    }
    utter.rate = 0.96;
    utter.onend = () => setTtsActiveKey('');
    utter.onerror = () => setTtsActiveKey('');
    setTtsActiveKey(key);
    window.speechSynthesis.speak(utter);
  }, [ttsActiveKey, onShowToast]);

  const toggleAudioPlay = () => {
    const el = audioElRef.current;
    if (!el) return;
    if (isPlayingAudio) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  const activeCriterion = currentView?.criteria?.[activeCriterionKey] || {
    band: 0,
    summary: '',
    annotations: []
  };

  const { segments } = useMemo(
    () => matchAnnotationsToSegments(currentView?.verbatimTranscript || '', activeCriterion.annotations || []),
    [currentView?.verbatimTranscript, activeCriterion.annotations]
  );

  const improvedObj = currentView?.improvedVersions || {};
  const activeImprovedText =
    improvedObj?.[activeStyleKey]?.text ||
    improvedObj?.sample?.text ||
    improvedObj?.natural?.text ||
    '';

  const mergedVocabCards = useMemo(() => {
    const base = Array.isArray(currentView?.vocabCards) ? currentView.vocabCards : [];
    const savedKeys = new Set(savedVocabCards.map(c => String(c.phrase || '').toLowerCase()));
    const combined = [...base.map(c => ({ ...c, isSaved: savedKeys.has(String(c.phrase || '').toLowerCase()) }))];
    const seen = new Set(combined.map(c => String(c.phrase || '').toLowerCase()));
    savedVocabCards.forEach(sc => {
      const k = String(sc.phrase || '').toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        combined.push({ ...sc, isSaved: true, userAdded: true });
      }
    });
    return combined;
  }, [currentView, savedVocabCards]);

  const toggleSaveVocabCard = (card) => {
    const key = String(card?.phrase || '').toLowerCase();
    if (!key) return;
    setSavedVocabCards(prev => {
      const exists = prev.some(c => String(c.phrase || '').toLowerCase() === key);
      const next = exists
        ? prev.filter(c => String(c.phrase || '').toLowerCase() !== key)
        : [{ phrase: card.phrase, meaningVi: card.meaningVi || '', ipa: card.ipa || '', example: card.example || '' }, ...prev];
      persistSavedVocabLocal(next);
      return next;
    });
  };

  const handleImprovedTextSelection = () => {
    if (typeof window === 'undefined' || !window.getSelection) return;
    const sel = window.getSelection();
    const raw = String(sel?.toString() || '').replace(/\s+/g, ' ').trim();
    if (!raw) {
      setSelectionPopup(null);
      return;
    }
    const cleanPhrase = raw.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '').trim();
    const words = cleanPhrase.split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 6 || cleanPhrase.length < 2) {
      setSelectionPopup(null);
      return;
    }
    setTranslateError('');
    setSelectionPopup({
      phrase: cleanPhrase,
      contextSentence: stripMarkdownBold(activeImprovedText).slice(0, 280)
    });
  };

  const handleQuickTranslateAndSave = async () => {
    if (!selectionPopup?.phrase || translatingPhrase) return;
    setTranslatingPhrase(true);
    setTranslateError('');
    try {
      const res = await fetch('/api/sync/speaking/quick-translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phrase: selectionPopup.phrase,
          contextSentence: selectionPopup.contextSentence
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setTranslateError(data?.error || 'Không thể dịch cụm từ lúc này.');
        return;
      }
      const newCard = {
        phrase: data.phrase || selectionPopup.phrase,
        meaningVi: data.meaningVi || 'Đã lưu cụm từ',
        ipa: data.ipa || '',
        example: data.usageTip || selectionPopup.contextSentence || ''
      };
      setSavedVocabCards(prev => {
        const key = newCard.phrase.toLowerCase();
        const filtered = prev.filter(c => String(c.phrase || '').toLowerCase() !== key);
        const next = [newCard, ...filtered];
        persistSavedVocabLocal(next);
        return next;
      });
      setSelectionPopup(null);
      onShowToast?.(`Đã dịch & lưu cụm từ "${newCard.phrase}"!`);
    } catch {
      setTranslateError('Lỗi mạng khi gọi dịch nhanh.');
    } finally {
      setTranslatingPhrase(false);
    }
  };

  const handleCopyShareSummary = async () => {
    if (!currentView) return;
    const summaryText = [
      `IELTS Speaking — ${currentView.prompt}`,
      `Overall Band: ${Number(currentView.overallBand || 0).toFixed(1)} (FC ${Number(currentView.criteria.fluency.band || 0).toFixed(1)} · LR ${Number(currentView.criteria.lexical.band || 0).toFixed(1)} · GRA ${Number(currentView.criteria.grammar.band || 0).toFixed(1)} · PR ${Number(currentView.criteria.pronunciation.band || 0).toFixed(1)})`,
      '',
      `Transcript: ${currentView.verbatimTranscript}`,
      activeImprovedText ? `\nBài mẫu nâng cấp:\n${stripMarkdownBold(activeImprovedText)}` : ''
    ].filter(Boolean).join('\n');

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedShare(true);
      onShowToast?.('Đã sao chép kết quả phân tích Speaking!');
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      onShowToast?.('Không thể sao chép tự động trên trình duyệt này.', 'error');
    }
  };

  const handleFocusImproveSentence = () => {
    const hasSentences = Array.isArray(currentView?.sentenceImprovements) && currentView.sentenceImprovements.length > 0;
    const hasAnns = Array.isArray(activeCriterion?.annotations) && activeCriterion.annotations.length > 0;
    if (hasSentences || hasAnns) {
      setShowImproveSentences(v => !v);
      return;
    }
    setHighlightRightCol(true);
    rightColRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setTimeout(() => setHighlightRightCol(false), 1600);
  };

  const togglePinNextTimeTip = (tipText) => {
    const clean = String(tipText || '').trim();
    if (!clean) return;
    setPinnedTips(prev => {
      const exists = prev.includes(clean);
      const next = exists ? prev.filter(t => t !== clean) : [clean, ...prev];
      persistJsonArrayLocal(PINNED_TIPS_STORAGE_KEY, next, 40);
      onShowToast?.(exists ? 'Đã bỏ ghim lưu ý này.' : 'Đã ghim lưu ý để chú ý khi nói lại!');
      return next;
    });
  };

  const toggleFavoriteSample = (sampleId) => {
    if (!sampleId) return;
    setFavoriteSampleIds(prev => {
      const exists = prev.includes(sampleId);
      const next = exists ? prev.filter(id => id !== sampleId) : [sampleId, ...prev];
      persistJsonArrayLocal(FAVORITE_SAMPLES_STORAGE_KEY, next, 80);
      return next;
    });
  };

  const startPronunciationRecognition = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setPracticeError('Trình duyệt hiện tại chưa hỗ trợ Web Speech Recognition (khuyên dùng Chrome / Edge mới nhất).');
      return;
    }
    if (isListeningMic) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListeningMic(false);
      return;
    }
    setPracticeError('');
    setRecognizedText('');
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => setIsListeningMic(true);
      rec.onresult = (event) => {
        let joined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          joined += `${event.results[i][0]?.transcript || ''} `;
        }
        setRecognizedText(joined.trim());
      };
      rec.onerror = (ev) => {
        setIsListeningMic(false);
        if (ev?.error === 'not-allowed') {
          setPracticeError('Trình duyệt đã chặn quyền Micro. Vui lòng cấp quyền Micro để luyện phát âm.');
        } else if (ev?.error !== 'aborted') {
          setPracticeError('Không nghe rõ giọng nói. Hãy thử lại gần micro hơn.');
        }
      };
      rec.onend = () => setIsListeningMic(false);
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListeningMic(false);
      setPracticeError('Không thể khởi động Micro trên thiết bị này.');
    }
  };

  const practiceResult = useMemo(
    () => (practiceCard && recognizedText ? evaluatePronunciationPractice(practiceCard.phrase, recognizedText) : null),
    [practiceCard, recognizedText]
  );

  // Backward compatibility fallback for legacy attempts without structured Speaking AI details
  if (!currentView) {
    const legacyFeedback = String(attempt?.teacherFeedback || '').trim();
    const legacyRecs = Array.isArray(attempt?.speakingRecordings) ? attempt.speakingRecordings : [];
    return (
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            <span>Kết quả Speaking</span>
          </h3>
          {canShowApprovedScores && attempt?.scores?.speaking?.band !== undefined && (
            <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${getBandBadgeTone(attempt.scores.speaking.band)}`}>
              Band {Number(attempt.scores.speaking.band || 0).toFixed(1)}
            </span>
          )}
        </div>
        {legacyFeedback ? (
          <p className="text-sm text-[#334155] dark:text-zinc-300 whitespace-pre-line leading-relaxed">
            {legacyFeedback}
          </p>
        ) : (
          <p className="text-xs text-[#64748B] dark:text-zinc-400">
            Chưa có dữ liệu phân tích chi tiết AI cho bài nói này.
          </p>
        )}
        {legacyRecs.length > 0 && (
          <div className="space-y-2">
            {legacyRecs.map((r, i) => (
              <div key={r.questionId || i} className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-1.5">
                <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                  Part {r.part || 1} • Câu {i + 1}: {r.prompt}
                </p>
                {r.audioUrl && <audio controls src={r.audioUrl} className="w-full h-9" />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const fmtTime = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  const engineLabel =
    currentView.acousticEngine === 'azure_hybrid'
      ? 'Hybrid Acoustic + AI'
      : currentView.hasAudio
      ? 'Nghe trực tiếp Audio'
      : 'Chỉ Transcript (PR ≤ 5.0)';

  const waveformBars = buildWaveformBars(`${currentView.questionId}_${currentView.verbatimTranscript?.length || 0}`, 54);
  const totalAudioDur = Math.max(1, audioDuration || currentView.durationSec || 1);
  const audioProgressRatio = Math.max(0, Math.min(1, audioTime / totalAudioDur));
  const nextTimeTipText = activeCriterion.nextTimeTip || activeCriterion.summary || '';
  const isTipPinned = Boolean(nextTimeTipText && pinnedTips.includes(nextTimeTipText));
  const currentSampleFavKey = `${currentView.questionId}_${activeStyleKey}`;
  const isSampleFavorited = favoriteSampleIds.includes(currentSampleFavKey);
  const gradedCount = views.filter(v => Number(v.overallBand || 0) > 0 || Boolean(v.verbatimTranscript)).length;

  const sentenceImprovementsList =
    Array.isArray(currentView.sentenceImprovements) && currentView.sentenceImprovements.length > 0
      ? currentView.sentenceImprovements
      : (activeCriterion.annotations || [])
          .filter(a => a.correction || a.explanation)
          .map(a => ({
            original: a.exactText,
            improved: a.correction || '(Bỏ từ thừa)',
            reason: a.explanation
          }));

  const handleSeekWaveform = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const nextTime = ratio * totalAudioDur;
    setAudioTime(nextTime);
    if (audioElRef.current) audioElRef.current.currentTime = nextTime;
  };

  return (
    <div className="space-y-4">
      {/* Question Switcher when multiple Speaking questions exist */}
      {views.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400 px-1.5">
            Đã chấm {gradedCount}/{views.length} câu:
          </span>
          {views.map((v, idx) => {
            const isSel = idx === safeIdx;
            return (
              <button
                key={v.questionId || idx}
                type="button"
                onClick={() => handleSelectQuestion(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  isSel
                    ? 'bg-[#4F46E5] dark:bg-[#6366F1] text-white border-[#4F46E5] dark:border-[#6366F1] shadow-sm'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-zinc-300 border-[#E2E8F0] dark:border-[#27272A] hover:border-[#4F46E5] dark:hover:border-[#818CF8]'
                }`}
              >
                <span>Part {v.part || 1} · Câu {idx + 1}</span>
                {canShowApprovedScores && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-extrabold tabular-nums ${isSel ? 'bg-white/20 text-white' : getBandBadgeTone(v.overallBand)}`}>
                    {Number(v.overallBand || 0).toFixed(1)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Active Question Prompt Header (luyennoi breadcrumb style) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="min-w-0 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-[11px] font-bold uppercase tracking-wider text-[#4F46E5] dark:text-[#A5B4FC]">
            <span>PART {currentView.part || 1}</span>
          </span>
          <span className="text-slate-300 dark:text-zinc-600">›</span>
          <h3 className="text-sm sm:text-[15px] font-bold text-[#0F172A] dark:text-[#FAFAFA] break-words">
            {currentView.prompt}
          </h3>
          <span className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">
            ({engineLabel})
          </span>
        </div>
      </div>

      {/* Main 2-Column Responsive Grid */}
      <div className={`grid grid-cols-1 ${compact ? 'xl:grid-cols-12' : 'lg:grid-cols-12'} gap-4 items-start`}>
        {/* LEFT COLUMN — luyennoi.com Periwinkle Analysis Card */}
        <div className={`${compact ? 'xl:col-span-7' : 'lg:col-span-7'} rounded-2xl border border-[#C7D2FE]/80 dark:border-indigo-500/25 bg-[#D8E1FF]/75 dark:bg-[#151828] p-4 sm:p-5 space-y-3.5 shadow-sm`}>
          {/* Top Audio Waveform Player Bar + Big Circular Overall Band Badge */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {currentView.audioUrl ? (
                <>
                  <audio
                    ref={audioElRef}
                    src={currentView.audioUrl}
                    preload="metadata"
                    onPlay={() => setIsPlayingAudio(true)}
                    onPause={() => setIsPlayingAudio(false)}
                    onEnded={() => setIsPlayingAudio(false)}
                    onTimeUpdate={e => setAudioTime(e.currentTarget.currentTime || 0)}
                    onLoadedMetadata={e => {
                      if (Number.isFinite(e.currentTarget.duration)) {
                        setAudioDuration(e.currentTarget.duration);
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={toggleAudioPlay}
                    aria-label={isPlayingAudio ? 'Tạm dừng audio' : 'Phát audio bài nói'}
                    className="w-11 h-11 rounded-full bg-white/80 dark:bg-[#1E2235] border-2 border-[#14B8A6] text-[#14B8A6] flex items-center justify-center shrink-0 hover:bg-[#14B8A6] hover:text-white transition-colors shadow-sm"
                  >
                    {isPlayingAudio ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>
                  <div className="flex-1 min-w-0 flex items-center gap-2.5">
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Thanh sóng âm audio"
                      aria-valuemin={0}
                      aria-valuemax={Math.round(totalAudioDur)}
                      aria-valuenow={Math.round(audioTime)}
                      onClick={handleSeekWaveform}
                      className="relative flex-1 h-8 flex items-center gap-[2px] cursor-pointer select-none px-1"
                    >
                      {waveformBars.map((hPct, bi) => {
                        const barRatio = (bi + 0.5) / waveformBars.length;
                        const played = barRatio <= audioProgressRatio;
                        return (
                          <span
                            key={bi}
                            style={{ height: `${hPct}%` }}
                            className={`flex-1 max-w-[4px] rounded-full transition-colors ${
                              played
                                ? 'bg-[#14B8A6] dark:bg-[#2DD4BF]'
                                : 'bg-[#64748B]/55 dark:bg-slate-500/55 hover:bg-[#475569]'
                            }`}
                          />
                        );
                      })}
                      <span
                        style={{ left: `${audioProgressRatio * 100}%` }}
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white dark:ring-[#151828] pointer-events-none shadow"
                      />
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-[#475569] dark:text-zinc-300 tabular-nums shrink-0">
                      {fmtTime(audioTime)} / {fmtTime(audioDuration || currentView.durationSec)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 rounded-xl">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Không có file audio gốc cho câu hỏi này.</span>
                </div>
              )}
            </div>

            {canShowApprovedScores && (
              <div
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-lg sm:text-xl font-black tabular-nums shrink-0 shadow-md ${getOverallCircleTone(currentView.overallBand)}`}
                title="Overall Speaking Band"
              >
                {Number(currentView.overallBand || 0).toFixed(1)}
              </div>
            )}
          </div>

          {/* 4 Criterion Pill Tabs (luyennoi rounded-full capsule bar) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1.5 rounded-2xl sm:rounded-full bg-white/55 dark:bg-[#0D101C]/80 border border-white/70 dark:border-zinc-800">
            {CRITERIA_TABS.map(tab => {
              const critBand = Number(currentView.criteria?.[tab.key]?.band ?? 0);
              const isSelected = activeCriterionKey === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveCriterionKey(tab.key);
                    setActiveAnnotation(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-full text-xs font-bold transition-all ${
                    isSelected
                      ? 'bg-white dark:bg-[#1E2235] text-[#0F172A] dark:text-white shadow-sm'
                      : 'text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-200'
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  {canShowApprovedScores && (
                    <span className={`inline-flex items-center justify-center min-w-[26px] h-[20px] px-1.5 rounded-full text-[11px] font-extrabold tabular-nums ${getBandBadgeTone(critBand)}`}>
                      {critBand.toFixed(1)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Verbatim Transcript Box with luyennoi-style Tight Inline Diff (red strike + green insert/suffix) */}
          <div className="bg-white dark:bg-[#18181B] rounded-xl border border-white/90 dark:border-[#27272A] p-4 sm:p-5 shadow-sm">
            {currentView.verbatimTranscript ? (
              <p className="text-[14px] sm:text-[15px] leading-[1.9] text-[#1E293B] dark:text-zinc-100 whitespace-pre-wrap break-words">
                {segments.map((seg, idx) => {
                  if (seg.type !== 'annotation') {
                    return <span key={idx}>{seg.text}</span>;
                  }
                  const ann = seg.annotation;
                  const isOpened = activeAnnotation?.id === ann.id;

                  if (ann.type === 'pronunciation') {
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                        className={`inline px-1 py-0.2 rounded font-semibold underline decoration-wavy decoration-[#7C3AED] dark:decoration-[#A78BFA] underline-offset-4 transition-colors ${
                          isOpened
                            ? 'bg-violet-100 dark:bg-violet-500/30 text-violet-950 dark:text-violet-100'
                            : 'bg-violet-50/75 dark:bg-violet-500/15 text-[#0F172A] dark:text-zinc-100 hover:bg-violet-100 dark:hover:bg-violet-500/25'
                        }`}
                        title={ann.explanation || 'Bấm xem chi tiết phát âm'}
                      >
                        {seg.text}
                      </button>
                    );
                  }

                  if (ann.type === 'fluency') {
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                        className={`inline px-1 py-0.2 rounded font-medium line-through decoration-rose-400/90 transition-colors ${
                          isOpened
                            ? 'bg-rose-200/85 dark:bg-rose-500/35 text-rose-950 dark:text-rose-100'
                            : 'bg-rose-100/75 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 hover:bg-rose-200/70'
                        }`}
                        title={ann.explanation || 'Bấm xem nhận xét độ trôi chảy'}
                      >
                        {seg.text}
                      </button>
                    );
                  }

                  // Smart suffix / word inline diff matching luyennoi.com ("play" + green "s", or ~~are~~ + green "is", or ~~the~~)
                  const diff = ann.type === 'replace' && ann.correction
                    ? splitInlineCorrectionDiff(seg.text, ann.correction)
                    : { mode: 'delete', removed: seg.text, added: '' };

                  if (diff.mode === 'suffix_add') {
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                        className={`inline rounded transition-colors ${isOpened ? 'ring-1 ring-emerald-500' : ''}`}
                        title={ann.explanation || 'Bấm xem giải thích'}
                      >
                        <span>{diff.stem}</span>
                        <span className="px-0.5 rounded-[3px] bg-emerald-200/90 dark:bg-emerald-500/35 text-emerald-950 dark:text-emerald-200 font-bold">
                          {diff.added}
                        </span>
                      </button>
                    );
                  }

                  if (diff.mode === 'suffix_del') {
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                        className={`inline rounded transition-colors ${isOpened ? 'ring-1 ring-rose-500' : ''}`}
                        title={ann.explanation || 'Bấm xem giải thích'}
                      >
                        <span>{diff.stem}</span>
                        <span className="px-0.5 rounded-[3px] bg-rose-200/85 dark:bg-rose-500/30 text-rose-900 dark:text-rose-200 line-through decoration-rose-600">
                          {diff.removed}
                        </span>
                      </button>
                    );
                  }

                  return (
                    <span key={idx} className="inline-flex flex-wrap items-baseline gap-0.5">
                      <button
                        type="button"
                        onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                        className={`px-1 py-0.2 rounded-[4px] line-through decoration-rose-500/90 transition-colors ${
                          isOpened
                            ? 'bg-rose-200/90 dark:bg-rose-500/35 text-rose-950 dark:text-rose-100'
                            : 'bg-rose-100/90 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 hover:bg-rose-200/75'
                        }`}
                        title={ann.explanation || 'Bấm xem giải thích lỗi'}
                      >
                        {seg.text}
                      </button>
                      {diff.mode === 'replace' && diff.added && (
                        <button
                          type="button"
                          onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                          className="px-1 py-0.2 rounded-[4px] bg-emerald-100/95 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 font-semibold hover:bg-emerald-200/85 transition-colors"
                          title={ann.explanation || 'Bấm xem giải thích lỗi'}
                        >
                          {diff.added}
                        </button>
                      )}
                    </span>
                  );
                })}
              </p>
            ) : (
              <p className="text-xs italic text-[#64748B] dark:text-zinc-400">
                (Chưa có transcript cho câu trả lời này.)
              </p>
            )}

            {/* Inline Vietnamese Explanation Card when user clicks any highlighted token */}
            {activeAnnotation && (
              <div className="apple-tab-enter mt-3.5 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-zinc-700 text-xs space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold line-through">
                      {activeAnnotation.exactText}
                    </span>
                    {activeAnnotation.correction && (
                      <>
                        <span className="text-slate-400">→</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold">
                          {activeAnnotation.correction}
                        </span>
                      </>
                    )}
                    {activeAnnotation.ipa && (
                      <span className="px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 font-mono font-semibold">
                        {activeAnnotation.ipa}
                      </span>
                    )}
                    {activeAnnotation.type === 'pronunciation' && (
                      <button
                        type="button"
                        onClick={() => speakText(activeAnnotation.correction || activeAnnotation.exactText, `ann_${activeAnnotation.id}`)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold hover:opacity-85"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>Nghe mẫu</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveAnnotation(null)}
                    aria-label="Đóng giải thích"
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {activeAnnotation.explanation && (
                  <p className="text-[#334155] dark:text-zinc-200 leading-relaxed font-medium">
                    {activeAnnotation.explanation}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 🎯 Lần sau: + Ghim để chú ý khi nói lại (luyennoi dashed banner) */}
          {nextTimeTipText && (
            <div className="rounded-xl border border-dashed border-[#94A3B8]/70 dark:border-indigo-400/35 bg-white/75 dark:bg-[#101320]/85 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0 text-xs leading-relaxed text-[#334155] dark:text-zinc-200">
                <Target className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="min-w-0">
                  <strong className="text-[#0F172A] dark:text-white">Lần sau:</strong>{' '}
                  <span>{nextTimeTipText}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePinNextTimeTip(nextTimeTipText)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors shrink-0 ${
                  isTipPinned
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                    : 'bg-white dark:bg-[#1E2235] text-[#334155] dark:text-zinc-200 border-[#CBD5E1] dark:border-zinc-700 hover:border-[#4F46E5]'
                }`}
              >
                {isTipPinned ? <Check className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                <span>{isTipPinned ? 'Đã ghim chú ý' : 'Ghim để chú ý khi nói lại'}</span>
              </button>
            </div>
          )}

          {/* Optional Expandable Criterion Evidence Summary */}
          {activeCriterion.summary && activeCriterion.summary !== nextTimeTipText && (
            <div>
              <button
                type="button"
                onClick={() => setShowCriterionDetail(v => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-200"
              >
                <Info className="w-3.5 h-3.5" />
                <span>{showCriterionDetail ? 'Ẩn nhận xét chi tiết tiêu chí' : 'Xem nhận xét chi tiết tiêu chí'}</span>
                {showCriterionDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {showCriterionDetail && (
                <div className="mt-2 p-3 rounded-xl bg-white/85 dark:bg-[#18181B]/90 border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#334155] dark:text-zinc-300 leading-relaxed">
                  {activeCriterion.summary}
                </div>
              )}
            </div>
          )}

          {/* Action Footer: Cải thiện câu & Chia sẻ */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleFocusImproveSentence}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold transition-colors shadow-sm ${
                showImproveSentences
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-white dark:bg-[#1E2235] border-white/80 dark:border-zinc-700 text-[#0F172A] dark:text-white hover:border-[#4F46E5] dark:hover:border-[#818CF8]'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${showImproveSentences ? 'text-white' : 'text-[#4F46E5] dark:text-[#818CF8]'}`} />
              <span>Cải thiện câu</span>
              {sentenceImprovementsList.length > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${showImproveSentences ? 'bg-white/20 text-white' : 'bg-indigo-50 dark:bg-indigo-500/20 text-[#4F46E5] dark:text-[#A5B4FC]'}`}>
                  {sentenceImprovementsList.length}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShareSummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-[#4F46E5] dark:text-[#818CF8] hover:bg-indigo-100/70 dark:hover:bg-indigo-500/15 transition-colors"
              >
                {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedShare ? 'Đã sao chép' : 'Chia sẻ'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print?.()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold text-[#475569] dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-zinc-800 transition-colors"
                title="In / Lưu PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">In / PDF</span>
              </button>
            </div>
          </div>

          {/* Expandable Sentence-by-Sentence Improvement Panel */}
          {showImproveSentences && sentenceImprovementsList.length > 0 && (
            <div className="apple-tab-enter bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-3.5 space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#4F46E5] dark:text-[#818CF8]" />
                  Gợi ý diễn đạt lại tự nhiên hơn
                </span>
                <button
                  type="button"
                  onClick={() => setShowImproveSentences(false)}
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2">
                {sentenceImprovementsList.map((item, sIdx) => (
                  <div
                    key={sIdx}
                    className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-1 text-xs"
                  >
                    <p className="text-rose-700 dark:text-rose-300 line-through decoration-rose-400/80">
                      {item.original}
                    </p>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-emerald-700 dark:text-emerald-300 leading-relaxed">
                        → {item.improved}
                      </p>
                      {item.improved && item.improved !== '(Bỏ từ thừa)' && (
                        <button
                          type="button"
                          onClick={() => speakText(item.improved, `imp_sent_${safeIdx}_${sIdx}`)}
                          className="p-1 rounded-full text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-500/15 shrink-0"
                          title="Nghe đọc câu cải thiện"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {item.reason && (
                      <p className="text-[11px] text-[#475569] dark:text-zinc-400">{item.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN — luyennoi.com Model Answer & Compact Collocation Cards */}
        <div
          ref={rightColRef}
          className={`${compact ? 'xl:col-span-5' : 'lg:col-span-5'} space-y-3.5 transition-all ${
            highlightRightCol ? 'ring-2 ring-[#7C3AED] dark:ring-[#A78BFA] rounded-2xl' : ''
          }`}
        >
          {/* Card 1: Improved Answer Versions */}
          <div className="bg-white dark:bg-[#18181B] rounded-2xl border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-zinc-800">
              <button
                type="button"
                onClick={() => speakText(activeImprovedText, `improved_${safeIdx}_${activeStyleKey}`)}
                disabled={!activeImprovedText}
                aria-label="Nghe đọc bài mẫu nâng cấp"
                className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 ${
                  ttsActiveKey === `improved_${safeIdx}_${activeStyleKey}`
                    ? 'bg-[#14B8A6] text-white border-[#14B8A6]'
                    : 'bg-white dark:bg-[#09090B] text-[#14B8A6] border-[#14B8A6]/70 hover:bg-[#14B8A6] hover:text-white'
                }`}
              >
                {ttsActiveKey === `improved_${safeIdx}_${activeStyleKey}` ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              <div className="flex flex-wrap items-center gap-1">
                {IMPROVED_STYLE_KEYS.map(st => {
                  const isActiveStyle = activeStyleKey === st.key;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => {
                        setActiveStyleKey(st.key);
                        setSelectionPopup(null);
                      }}
                      className={`px-2 py-1 text-xs font-bold transition-colors border-b-2 ${
                        isActiveStyle
                          ? 'text-[#9333EA] dark:text-[#C084FC] border-[#A855F7] dark:border-[#C084FC]'
                          : 'text-[#64748B] dark:text-zinc-400 border-transparent hover:text-[#0F172A] dark:hover:text-zinc-200'
                      }`}
                    >
                      {st.displayLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              ref={improvedBoxRef}
              onMouseUp={handleImprovedTextSelection}
              onTouchEnd={handleImprovedTextSelection}
              className="text-[14px] leading-[1.85] text-[#1E293B] dark:text-zinc-200 select-text cursor-text"
            >
              {activeImprovedText ? (
                renderBoldCollocations(activeImprovedText)
              ) : (
                <p className="text-xs italic text-[#64748B] dark:text-zinc-400">
                  Chưa có bài mẫu nâng cấp cho câu này. Bấm &quot;AI Chấm Lại Từ Ghi Âm&quot; để tạo đủ 4 phiên bản.
                </p>
              )}
            </div>

            {/* Floating Quick-Translate Action Bar when user highlights 1-6 words */}
            {selectionPopup && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/60 text-xs">
                <span className="font-semibold text-[#0F172A] dark:text-zinc-100 truncate max-w-[210px]">
                  &ldquo;{selectionPopup.phrase}&rdquo;
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={translatingPhrase}
                    onClick={handleQuickTranslateAndSave}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold transition-colors disabled:opacity-60"
                  >
                    {translatingPhrase ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bookmark className="w-3.5 h-3.5" />}
                    <span>{translatingPhrase ? 'Đang dịch...' : 'Dịch & Lưu'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectionPopup(null)}
                    aria-label="Hủy chọn"
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {translateError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{translateError}</p>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9] dark:border-zinc-800">
              <p className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-zinc-400">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>Bôi đen cụm từ bất kỳ để dịch và lưu lại.</span>
              </p>
              <button
                type="button"
                onClick={() => toggleFavoriteSample(currentSampleFavKey)}
                aria-label={isSampleFavorited ? 'Bỏ yêu thích bài mẫu' : 'Lưu yêu thích bài mẫu'}
                className={`p-1 rounded-full transition-colors ${
                  isSampleFavorited ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'
                }`}
              >
                <Heart className={`w-4 h-4 ${isSampleFavorited ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Card 2: Compact luyennoi.com Collocation Cards Grid */}
          {mergedVocabCards.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {mergedVocabCards.map((card, cIdx) => {
                const ttsKey = `vocab_${cIdx}_${card.phrase}`;
                const isSpeakingThis = ttsActiveKey === ttsKey;
                return (
                  <div
                    key={`${card.phrase}_${cIdx}`}
                    className="bg-[#F8FAFC] dark:bg-[#18181B] rounded-2xl border border-[#E2E8F0] dark:border-[#27272A] px-3.5 py-3 flex flex-col justify-between gap-1.5 hover:border-[#14B8A6]/60 dark:hover:border-[#2DD4BF]/50 transition-colors shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => speakText(card.phrase, ttsKey)}
                          aria-label={`Nghe phát âm ${card.phrase}`}
                          className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isSpeakingThis
                              ? 'bg-[#14B8A6] text-white border-[#14B8A6]'
                              : 'bg-white dark:bg-[#09090B] text-[#14B8A6] border-[#14B8A6]/60 hover:bg-[#14B8A6] hover:text-white'
                          }`}
                        >
                          <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                        </button>
                        <span className="font-extrabold text-[13px] text-[#0F172A] dark:text-[#FAFAFA] break-words leading-snug">
                          {card.phrase}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSaveVocabCard(card)}
                        aria-label={card.isSaved ? 'Đã lưu cụm từ' : 'Lưu cụm từ'}
                        title={card.isSaved ? 'Đã lưu cụm từ' : 'Lưu vào kho từ vựng'}
                        className={`p-1 rounded-full transition-colors shrink-0 ${
                          card.isSaved
                            ? 'text-[#00C49A]'
                            : 'text-slate-400 hover:text-[#4F46E5]'
                        }`}
                      >
                        {card.isSaved ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {card.meaningVi && (
                      <p className="text-[11px] text-[#64748B] dark:text-zinc-400 text-center leading-snug px-1">
                        {card.meaningVi}
                      </p>
                    )}

                    <div className="text-center pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeCard(card);
                          setRecognizedText('');
                          setPracticeError('');
                          setIsListeningMic(false);
                        }}
                        className="text-[11px] font-bold text-[#A855F7] dark:text-[#C084FC] underline underline-offset-2 hover:text-[#7E22CE] dark:hover:text-[#D8B4FE] transition-colors"
                      >
                        Luyện phát âm
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pronunciation Practice Mini-Modal */}
      {practiceCard && (
        <div
          className="apple-backdrop-enter fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            try {
              recognitionRef.current?.stop();
            } catch {}
            setIsListeningMic(false);
            setPracticeCard(null);
          }}
        >
          <div
            className="apple-modal-sheet w-full max-w-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-2xl p-5 shadow-xl space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8]">
                  Luyện phát âm cụm từ
                </p>
                <h4 className="text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA] mt-0.5">
                  {practiceCard.phrase}
                </h4>
                {practiceCard.ipa && (
                  <p className="text-xs font-mono text-[#64748B] dark:text-zinc-400 mt-0.5">
                    {practiceCard.ipa}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    recognitionRef.current?.stop();
                  } catch {}
                  setIsListeningMic(false);
                  setPracticeCard(null);
                }}
                aria-label="Đóng hộp thoại luyện phát âm"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {practiceCard.meaningVi && (
              <p className="text-xs text-[#334155] dark:text-zinc-300 bg-[#F8FAFC] dark:bg-[#09090B] p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                <b>Nghĩa:</b> {practiceCard.meaningVi}
                {practiceCard.example ? (
                  <span className="block mt-1 italic text-[#64748B] dark:text-zinc-400">
                    &ldquo;{practiceCard.example}&rdquo;
                  </span>
                ) : null}
              </p>
            )}

            <div className="flex items-center justify-center gap-3 py-2">
              <button
                type="button"
                onClick={() => speakText(practiceCard.phrase, `practice_tts_${practiceCard.phrase}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold text-[#0F172A] dark:text-zinc-100 hover:border-[#0369A1]"
              >
                <Volume2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                <span>Nghe mẫu</span>
              </button>

              <button
                type="button"
                onClick={startPronunciationRecognition}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white transition-colors ${
                  isListeningMic
                    ? 'bg-rose-500 hover:bg-rose-600'
                    : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1]'
                }`}
              >
                {isListeningMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{isListeningMic ? 'Đang nghe... (Bấm dừng)' : 'Bấm để đọc thử'}</span>
              </button>
            </div>

            {practiceError && (
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-2.5 rounded-lg">
                {practiceError}
              </p>
            )}

            {practiceResult && (
              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#475569] dark:text-zinc-400">
                    Bạn vừa đọc: <b className="text-[#0F172A] dark:text-white">&ldquo;{recognizedText}&rdquo;</b>
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${practiceResult.passed ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-950'}`}>
                    {practiceResult.passed && <CheckCircle2 className="w-3 h-3" />}
                    {practiceResult.scorePct}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {practiceResult.words.map((w, wi) => (
                    <span
                      key={wi}
                      className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                        w.matched
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {w.word}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
