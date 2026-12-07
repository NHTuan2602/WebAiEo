import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  Heart,
  Info,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Printer,
  Share2,
  Sparkles,
  Square,
  Volume2,
  X
} from 'lucide-react';
import {
  buildNormalizedSpeakingViews,
  evaluatePronunciationPractice,
  matchAnnotationsToSegments
} from '../utils/speakingAnnotationMatcher';

const SAVED_VOCAB_STORAGE_KEY = 'ielts_speaking_saved_vocab_v1';

const CRITERIA_TABS = [
  { key: 'fluency', label: 'Trôi chảy', short: 'FC' },
  { key: 'lexical', label: 'Từ vựng', short: 'LR' },
  { key: 'grammar', label: 'Ngữ pháp', short: 'GRA' },
  { key: 'pronunciation', label: 'Phát âm', short: 'PR' }
];

const IMPROVED_STYLE_KEYS = [
  { key: 'sample', fallbackLabel: 'Mẫu' },
  { key: 'concise', fallbackLabel: 'Gọn gàng' },
  { key: 'natural', fallbackLabel: 'Tự nhiên' },
  { key: 'originalIdea', fallbackLabel: 'Giữ ý gốc' }
];

function getBandBadgeTone(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) {
    return 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200';
  }
  if (n >= 6.5) return 'bg-emerald-500 text-white';
  if (n >= 5.5) return 'bg-amber-400 text-slate-950';
  return 'bg-rose-500 text-white';
}

function getOverallCircleTone(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) {
    return 'bg-slate-400 dark:bg-zinc-600 text-white';
  }
  if (n >= 6.5) return 'bg-emerald-500 text-white shadow-emerald-500/25';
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
          className="font-extrabold text-[#0F172A] dark:text-white bg-sky-50/90 dark:bg-sky-500/15 px-1 rounded"
        >
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function loadSavedVocabLocal() {
  try {
    const raw = localStorage.getItem(SAVED_VOCAB_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedVocabLocal(list) {
  try {
    localStorage.setItem(SAVED_VOCAB_STORAGE_KEY, JSON.stringify((list || []).slice(0, 120)));
  } catch {}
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
  const [highlightRightCol, setHighlightRightCol] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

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
    setHighlightRightCol(true);
    rightColRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setTimeout(() => setHighlightRightCol(false), 1600);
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

  return (
    <div className="space-y-4">
      {/* Question Switcher when multiple Speaking questions exist */}
      {views.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {views.map((v, idx) => {
            const isSel = idx === safeIdx;
            return (
              <button
                key={v.questionId || idx}
                type="button"
                onClick={() => handleSelectQuestion(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  isSel
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-zinc-300 border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                }`}
              >
                <span>Part {v.part || 1} · Câu {idx + 1}</span>
                {canShowApprovedScores && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-extrabold ${isSel ? 'bg-white/20 text-white' : getBandBadgeTone(v.overallBand)}`}>
                    {Number(v.overallBand || 0).toFixed(1)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Active Question Prompt Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8]">
            <span>Part {currentView.part || 1}</span>
            <span>•</span>
            <span>{engineLabel}</span>
          </span>
          <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-0.5 break-words">
            {currentView.prompt}
          </h3>
        </div>
      </div>

      {/* Main 2-Column Responsive Grid */}
      <div className={`grid grid-cols-1 ${compact ? 'xl:grid-cols-12' : 'lg:grid-cols-12'} gap-4 items-start`}>
        {/* LEFT COLUMN — 4-Criteria Transcript & Audio Analysis */}
        <div className={`${compact ? 'xl:col-span-7' : 'lg:col-span-7'} rounded-2xl border border-[#C7D2FE]/70 dark:border-indigo-500/25 bg-gradient-to-b from-[#EEF2FF]/90 via-[#F5F7FF] to-[#EEF2FF]/75 dark:from-[#161926] dark:via-[#141722] dark:to-[#11131D] p-4 sm:p-5 space-y-4 shadow-sm`}>
          {/* Top Audio Player Bar + Overall Band Badge */}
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
                    className="w-10 h-10 rounded-full bg-white dark:bg-[#1E2233] border border-[#0369A1]/30 dark:border-[#38BDF8]/40 text-[#0369A1] dark:text-[#38BDF8] flex items-center justify-center shrink-0 hover:scale-105 transition-transform shadow-sm"
                  >
                    {isPlayingAudio ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, audioDuration || currentView.durationSec || 1)}
                      step={0.1}
                      value={audioTime}
                      onChange={e => {
                        const t = Number(e.target.value) || 0;
                        setAudioTime(t);
                        if (audioElRef.current) audioElRef.current.currentTime = t;
                      }}
                      aria-label="Thanh tiến trình audio"
                      className="w-full h-1.5 accent-[#0369A1] dark:accent-[#38BDF8] cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                      <span>{fmtTime(audioTime)} / {fmtTime(audioDuration || currentView.durationSec)}</span>
                      <span className="truncate">{currentView.hasAudio ? 'Audio gốc đã lưu' : 'Audio dự phòng'}</span>
                    </div>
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
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-lg sm:text-xl font-black tabular-nums shrink-0 shadow-md ${getOverallCircleTone(currentView.overallBand)}`}
                title="Overall Speaking Band"
              >
                {Number(currentView.overallBand || 0).toFixed(1)}
              </div>
            )}
          </div>

          {/* 4 Criterion Pill Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-full bg-white/80 dark:bg-[#0F121B]/80 border border-[#E2E8F0] dark:border-zinc-800">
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
                      ? 'bg-white dark:bg-[#1E2233] text-[#0F172A] dark:text-white shadow-sm ring-1 ring-[#CBD5E1] dark:ring-zinc-700'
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

          {/* Verbatim Transcript Box with Context-Matched Inline Annotations */}
          <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 shadow-sm">
            {currentView.verbatimTranscript ? (
              <p className="text-[14px] sm:text-[15px] leading-[1.85] text-[#1E293B] dark:text-zinc-100 whitespace-pre-wrap break-words">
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
                        className={`inline mx-0.5 px-1 py-0.2 rounded font-semibold underline decoration-wavy decoration-[#6366F1] dark:decoration-[#818CF8] underline-offset-4 transition-colors ${
                          isOpened
                            ? 'bg-indigo-100 dark:bg-indigo-500/30 text-indigo-900 dark:text-indigo-200'
                            : 'bg-indigo-50/70 dark:bg-indigo-500/15 text-[#0F172A] dark:text-zinc-100 hover:bg-indigo-100 dark:hover:bg-indigo-500/25'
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
                        className={`inline mx-0.5 px-1.5 py-0.2 rounded font-medium border-b-2 border-amber-400 transition-colors ${
                          isOpened
                            ? 'bg-amber-200/80 dark:bg-amber-500/35 text-amber-950 dark:text-amber-100'
                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                        }`}
                        title={ann.explanation || 'Bấm xem nhận xét độ trôi chảy'}
                      >
                        {seg.text}
                      </button>
                    );
                  }

                  // 'delete' or 'replace'
                  return (
                    <span key={idx} className="inline-flex flex-wrap items-baseline gap-1 mx-0.5">
                      <button
                        type="button"
                        onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                        className={`px-1 py-0.2 rounded line-through decoration-rose-500/90 transition-colors ${
                          isOpened
                            ? 'bg-rose-200/90 dark:bg-rose-500/35 text-rose-950 dark:text-rose-100'
                            : 'bg-rose-100/80 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 hover:bg-rose-200/70'
                        }`}
                        title={ann.explanation || 'Bấm xem giải thích lỗi'}
                      >
                        {seg.text}
                      </button>
                      {ann.type === 'replace' && ann.correction && (
                        <button
                          type="button"
                          onClick={() => setActiveAnnotation(isOpened ? null : ann)}
                          className="px-1.5 py-0.2 rounded bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-200/80 transition-colors"
                        >
                          {ann.correction}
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

            {/* Inline Explanation Popover Card when user clicks a highlighted segment */}
            {activeAnnotation && (
              <div className="mt-3 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-zinc-700 text-xs space-y-1.5">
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
                      <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono font-semibold">
                        {activeAnnotation.ipa}
                      </span>
                    )}
                    {activeAnnotation.type === 'pronunciation' && (
                      <button
                        type="button"
                        onClick={() => speakText(activeAnnotation.correction || activeAnnotation.exactText, `ann_${activeAnnotation.id}`)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-500/20 text-[#0369A1] dark:text-[#38BDF8] font-semibold hover:opacity-85"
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
                  <p className="text-[#334155] dark:text-zinc-300 leading-relaxed">
                    {activeAnnotation.explanation}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Criterion Summary */}
          {activeCriterion.summary && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white/85 dark:bg-[#18181B]/90 border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#334155] dark:text-zinc-300 leading-relaxed">
              <Info className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
              <span>{activeCriterion.summary}</span>
            </div>
          )}

          {/* Action Footer: Cải thiện câu & Chia sẻ */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleFocusImproveSentence}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-[#1E2233] border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold text-[#0F172A] dark:text-white hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
              <span>Cải thiện câu</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShareSummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8] hover:bg-indigo-100/60 dark:hover:bg-indigo-500/15 transition-colors"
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
        </div>

        {/* RIGHT COLUMN — Improved Versions & Vocab Cards */}
        <div
          ref={rightColRef}
          className={`${compact ? 'xl:col-span-5' : 'lg:col-span-5'} space-y-4 transition-all ${
            highlightRightCol ? 'ring-2 ring-[#0369A1] dark:ring-[#38BDF8] rounded-2xl' : ''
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
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 ${
                  ttsActiveKey === `improved_${safeIdx}_${activeStyleKey}`
                    ? 'bg-[#0369A1] text-white border-[#0369A1]'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0369A1] dark:text-[#38BDF8] border-[#CBD5E1] dark:border-zinc-700 hover:border-[#0369A1]'
                }`}
              >
                {ttsActiveKey === `improved_${safeIdx}_${activeStyleKey}` ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <div className="flex flex-wrap items-center gap-1">
                {IMPROVED_STYLE_KEYS.map(st => {
                  const isActiveStyle = activeStyleKey === st.key;
                  const label = improvedObj?.[st.key]?.label || st.fallbackLabel;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => {
                        setActiveStyleKey(st.key);
                        setSelectionPopup(null);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                        isActiveStyle
                          ? 'text-[#4F46E5] dark:text-[#818CF8] border-b-2 border-[#4F46E5] dark:border-[#818CF8] bg-indigo-50/60 dark:bg-indigo-500/15'
                          : 'text-[#64748B] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              ref={improvedBoxRef}
              onMouseUp={handleImprovedTextSelection}
              onTouchEnd={handleImprovedTextSelection}
              className="text-[14px] leading-[1.8] text-[#1E293B] dark:text-zinc-200 select-text cursor-text"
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
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 text-xs">
                <span className="font-semibold text-[#0F172A] dark:text-zinc-100 truncate max-w-[210px]">
                  &ldquo;{selectionPopup.phrase}&rdquo;
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={translatingPhrase}
                    onClick={handleQuickTranslateAndSave}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0369A1] hover:bg-[#075985] text-white font-bold transition-colors disabled:opacity-60"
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

            <p className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-zinc-400 pt-1 border-t border-[#F1F5F9] dark:border-zinc-800">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Bôi đen cụm từ bất kỳ (1–6 từ) để dịch và lưu lại.</span>
            </p>
          </div>

          {/* Card 2: Vocab Cards Grid */}
          {mergedVocabCards.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {mergedVocabCards.map((card, cIdx) => {
                const ttsKey = `vocab_${cIdx}_${card.phrase}`;
                const isSpeakingThis = ttsActiveKey === ttsKey;
                return (
                  <div
                    key={`${card.phrase}_${cIdx}`}
                    className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-3 flex flex-col justify-between gap-2 hover:border-[#0369A1]/50 dark:hover:border-[#38BDF8]/50 transition-colors shadow-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => speakText(card.phrase, ttsKey)}
                            aria-label={`Nghe phát âm ${card.phrase}`}
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              isSpeakingThis
                                ? 'bg-[#0369A1] text-white'
                                : 'bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-[#38BDF8] hover:bg-sky-100'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-extrabold text-xs sm:text-[13px] text-[#0F172A] dark:text-[#FAFAFA] break-words">
                            {card.phrase}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSaveVocabCard(card)}
                          aria-label={card.isSaved ? 'Bỏ lưu cụm từ' : 'Lưu cụm từ'}
                          className={`p-1 rounded-full transition-colors shrink-0 ${
                            card.isSaved
                              ? 'text-rose-500'
                              : 'text-slate-400 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${card.isSaved ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      {card.ipa && (
                        <p className="text-[11px] font-mono text-[#64748B] dark:text-zinc-400 pl-7">
                          {card.ipa}
                        </p>
                      )}
                      {card.meaningVi && (
                        <p className="text-xs text-[#334155] dark:text-zinc-300 pl-7 leading-snug">
                          {card.meaningVi}
                        </p>
                      )}
                    </div>

                    <div className="pl-7 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeCard(card);
                          setRecognizedText('');
                          setPracticeError('');
                          setIsListeningMic(false);
                        }}
                        className="text-[11px] font-bold text-[#4F46E5] dark:text-[#818CF8] hover:underline inline-flex items-center gap-1"
                      >
                        <Mic className="w-3 h-3" />
                        <span>Luyện phát âm</span>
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
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            try {
              recognitionRef.current?.stop();
            } catch {}
            setIsListeningMic(false);
            setPracticeCard(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-2xl p-5 shadow-xl space-y-4"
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
