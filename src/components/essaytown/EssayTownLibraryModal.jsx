import { useEffect, useState } from 'react';
import { Award, BookOpen, CheckCircle2, FileText, Loader2, Lock, PenLine, Sparkles, X } from 'lucide-react';

// ==========================================
// ESSAYTOWN v3 TOWN LIBRARY MODAL (100% ENGLISH UI)
// - Displays Writing Stats & complete Essay Archive
// - Side-by-side Full Assembled Student Essay vs Model Band 9 Essay
// - Polish Sentence button jumps straight back to Translation Dock for < 10/10 sentences
// Zero em-dash policy.
// ==========================================

export default function EssayTownLibraryModal({
  onClose = null,
  onPolishSentence = null
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/sync/essaytown/library', { credentials: 'include' });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok || !json?.ok) {
          setError(json?.error || 'Could not load Town Library.');
          setLoading(false);
          return;
        }
        setData(json);
        const firstActive = (json.essays || []).find(e => e.scoredCount > 0) || json.essays?.[0];
        if (firstActive) setSelectedId(firstActive.id);
        setLoading(false);
      } catch {
        if (!alive) return;
        setError('Network error loading Town Library.');
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const stats = data?.stats || {
    completedEssaysCount: 0,
    zone1CompletedCount: 0,
    totalTown1Essays: 15,
    translatedSentencesCount: 0,
    totalWordsWritten: 0,
    avgScore: 0,
    highBandCount: 0,
    commonErrors: []
  };
  const essays = data?.essays || [];
  const active = essays.find(e => e.id === selectedId) || essays[0] || null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
      onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-3xl border-[3px] border-[#4e342e] bg-[#fff9ec] shadow-[0_24px_60px_rgba(30,20,10,0.5)] overflow-hidden text-[#4e342e]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#fef0ca] border-b-2 border-[#4e342e]/20 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#b45309] border-2 border-[#4e342e] flex items-center justify-center text-white shadow-[0_2px_0_#4e342e]">
              <BookOpen className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold leading-tight">Town Library &amp; Writing Archive</h2>
              <p className="text-[11px] font-bold text-[#6d4c41]">Full essay stats, assembled drafts, and Band 9.0 references</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white hover:bg-rose-50 border-2 border-[#4e342e]/30 flex items-center justify-center"
            aria-label="Close Library"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-[#6d4c41]">
            <Loader2 className="w-7 h-7 animate-spin text-[#b45309]" />
            <p className="text-xs font-extrabold">Loading your essays...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm font-bold text-rose-700">{error}</div>
        ) : (
          <div className="flex-1 overflow-y-auto flex flex-col">
            {/* Writing Stats Strip */}
            <div className="p-4 border-b border-[#4e342e]/15 bg-[#fffdf7] grid grid-cols-2 sm:grid-cols-5 gap-2.5 shrink-0">
              <div className="p-2.5 rounded-2xl bg-[#fef3c7] border border-[#d97706]/35">
                <p className="text-[10px] font-extrabold uppercase text-[#92400e]">Town 1 Essays</p>
                <p className="text-lg font-extrabold tabular-nums">{stats.zone1CompletedCount}/{stats.totalTown1Essays}</p>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#e0f2fe] border border-[#0284c7]/35">
                <p className="text-[10px] font-extrabold uppercase text-[#075985]">Sentences Done</p>
                <p className="text-lg font-extrabold tabular-nums">{stats.translatedSentencesCount}</p>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#f3e8ff] border border-[#9333ea]/35">
                <p className="text-[10px] font-extrabold uppercase text-[#6b21a8]">Words Written</p>
                <p className="text-lg font-extrabold tabular-nums">{stats.totalWordsWritten}</p>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#dcfce7] border border-[#16a34a]/35">
                <p className="text-[10px] font-extrabold uppercase text-[#166534]">Avg Score</p>
                <p className="text-lg font-extrabold tabular-nums">{stats.avgScore}/10</p>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#ffe4e6] border border-[#f43f5e]/35 col-span-2 sm:col-span-1">
                <p className="text-[10px] font-extrabold uppercase text-[#9f1239]">9-10 Coins</p>
                <p className="text-lg font-extrabold tabular-nums flex items-center gap-1">
                  <Award className="w-4 h-4 text-[#e11d48]" /> {stats.highBandCount}
                </p>
              </div>
            </div>

            {stats.commonErrors?.length > 0 && (
              <div className="px-4 py-2 bg-[#fef6e4] border-b border-[#4e342e]/15 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="text-[#92400e] font-extrabold">Focus areas:</span>
                {stats.commonErrors.map(err => (
                  <span key={err.category} className="px-2 py-0.5 rounded-full bg-white border border-[#4e342e]/20">
                    {err.category} ({err.count})
                  </span>
                ))}
              </div>
            )}

            {/* Split Archive + Reader */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0">
              {/* Essay List */}
              <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#4e342e]/15 overflow-y-auto max-h-52 md:max-h-[56vh] p-2.5 space-y-1.5 bg-[#fffdf7]">
                {essays.map(e => {
                  const isSel = e.id === active?.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setSelectedId(e.id)}
                      className={`w-full text-left p-2.5 rounded-xl border-2 transition-colors flex items-center justify-between gap-2 ${
                        isSel
                          ? 'bg-[#fef08a] border-[#4e342e]'
                          : 'bg-white border-[#4e342e]/15 hover:bg-[#fef6e4]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{e.shortTitle || e.topic}</p>
                        <p className="text-[11px] font-semibold text-[#6d4c41] tabular-nums">
                          {e.scoredCount}/{e.totalSentences} · {e.avgScore > 0 ? `${e.avgScore}/10` : 'Not started'}
                        </p>
                      </div>
                      {e.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-[#a8a29e] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Full Essay Side-by-Side Reader */}
              <div className="md:col-span-8 overflow-y-auto max-h-[56vh] p-4 space-y-4">
                {active && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#4e342e]/15">
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold">{active.title}</h3>
                        <p className="text-xs font-semibold text-[#6d4c41]">
                          {active.scoredCount}/{active.totalSentences} sentences · {active.wordCount} words written
                        </p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                        active.completed ? 'bg-[#dcfce7] border-[#16a34a]/50 text-[#166534]' : 'bg-[#fef3c7] border-[#d97706]/50 text-[#92400e]'
                      }`}>
                        {active.completed ? 'Completed' : 'In Progress'}
                      </span>
                    </div>

                    {/* Side-by-Side Assembled Essay */}
                    {!active.unlocked ? (
                      <div className="p-6 rounded-2xl bg-[#fef3c7]/60 border-2 border-dashed border-[#d97706]/50 text-center space-y-2">
                        <Lock className="w-6 h-6 mx-auto text-[#92400e]" />
                        <p className="text-xs font-extrabold text-[#92400e]">Essay Locked</p>
                        <p className="text-xs text-[#6d4c41]">
                          Unlock this essay in EssayTown to view prompts and review your writing.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 rounded-2xl bg-white border-2 border-[#4e342e]/20 space-y-2">
                          <p className="text-xs font-extrabold text-[#075985] flex items-center gap-1">
                            <PenLine className="w-3.5 h-3.5" /> Your Assembled Essay
                          </p>
                          {active.paragraphs.map(p => (
                            <div key={p.section} className="space-y-0.5">
                              <p className="text-[10px] font-extrabold uppercase text-[#92400e]">{p.section}</p>
                              <p className="text-xs leading-relaxed text-[#4e342e]">
                                {p.studentText || <span className="italic text-[#a8a29e]">Not translated yet.</span>}
                              </p>
                            </div>
                          ))}
                        </div>
                        <div className="p-3 rounded-2xl bg-[#f0fdf4] border-2 border-[#16a34a]/30 space-y-2">
                          <p className="text-xs font-extrabold text-[#166534] flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" /> Model Band 9.0 Essay
                          </p>
                          {active.modelUnlockedCount === 0 ? (
                            <div className="p-3 rounded-xl bg-white/80 border border-dashed border-[#16a34a]/40 text-xs text-[#6d4c41] flex items-start gap-2">
                              <Lock className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
                              <span>Complete this essay (or score 7+/10 on a sentence) to unlock the Band 9.0 model reference.</span>
                            </div>
                          ) : (
                            active.paragraphs.map(p => (
                              <div key={p.section} className="space-y-0.5">
                                <p className="text-[10px] font-extrabold uppercase text-[#166534]">{p.section}</p>
                                {p.modelText ? (
                                  <>
                                    <p className="text-xs leading-relaxed text-[#14532d]">{p.modelText}</p>
                                    {p.modelUnlockedCount < p.totalCount && (
                                      <p className="text-[10px] italic text-[#6d4c41]">
                                        {p.totalCount - p.modelUnlockedCount} sentence(s) in this section still locked.
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <p className="text-xs italic text-[#6d4c41] inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3 shrink-0" /> Complete sentences (7+/10) to unlock model.
                                  </p>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* Per-Sentence Polish List */}
                    {active.unlocked && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#6d4c41]">Sentence Breakdown &amp; Polish</h4>
                        {active.sentences.map(s => (
                          <div
                            key={s.id}
                            className="p-2.5 rounded-xl bg-white border border-[#4e342e]/20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-[11px] font-bold text-[#6d4c41]">
                                #{s.order} ({s.section}) - {s.vi}
                              </p>
                              <p className="text-xs font-semibold text-[#4e342e] truncate">
                                {s.studentText || 'No submission yet'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold tabular-nums border ${
                                s.score >= 9 ? 'bg-[#dcfce7] border-[#16a34a]/40 text-[#166534]' :
                                s.score >= 6 ? 'bg-[#e0f2fe] border-[#0284c7]/40 text-[#075985]' :
                                s.score > 0 ? 'bg-[#fef3c7] border-[#d97706]/40 text-[#92400e]' :
                                'bg-stone-100 border-stone-300 text-stone-500'
                              }`}>
                                {s.score}/10
                              </span>
                              {s.canPolish && onPolishSentence && (
                                <button
                                  type="button"
                                  onClick={() => onPolishSentence(active.id, s.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white text-[11px] font-extrabold"
                                >
                                  Polish Sentence
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
