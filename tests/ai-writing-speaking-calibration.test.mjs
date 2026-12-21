import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildEssayInlineDiffSegments,
  mapAiErrorTypeToTag,
  mapAiErrorsToInlineAnnotations,
  mergeAiErrorsForAttempt
} from '../src/utils/teacherGradingSnippets.js';
import { calculateWritingBand } from '../src/utils/examHelpers.js';
import {
  buildWritingGradingPrompt,
  normalizeWritingAnalysisPayload,
  simulateAIWritingGrading
} from '../src/utils/geminiGrader.js';
import {
  buildSpeakingExaminerPrompt,
  normalizeSpeakingEvaluation,
  roundSpeakingBand,
  roundSpeakingCriterionBand,
  simulateAISpeakingGrading
} from '../src/utils/speakingAiEngine.js';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

// =============================================================================
// HẠNG MỤC 1: Writing AI — Auto-underline errors directly onto student essay
// =============================================================================

test('HẠNG MỤC 1 — mapAiErrorsToInlineAnnotations anchors repeated words via contextSnippet & prevents mid-word slicing', () => {
  const essay =
    'It is widely acknowledged that schoold can help students. ' +
    'Many school buildings are old, yet every school should prefer helping students to havea propect career path inside the city. ' +
    'In addition, modern school programs matter.';

  const secondSchoolOffset = essay.indexOf('every school should') + 'every '.length;

  const aiErrors = [
    // Exact spelling error with contextSnippet
    {
      task: 'task2',
      wrong: 'schoold',
      fixed: 'schools',
      type: 'Chính tả',
      note: 'Sai chính tả từ schools.',
      contextSnippet: 'acknowledged that schoold can help students'
    },
    // Repeated word ("school") — MUST anchor to the 2nd occurrence inside contextSnippet, NOT the 1st ("Many school buildings")
    {
      task: 'task2',
      wrong: 'school',
      fixed: 'schools',
      type: 'Ngữ pháp',
      note: 'Danh từ số nhiều phù hợp ngữ cảnh.',
      contextSnippet: 'yet every school should prefer helping'
    },
    // Malformed mid-word fragment like the real bug "school sh | ould" — MUST NOT slice mid-word!
    {
      task: 'task2',
      wrong: 'school sh',
      fixed: 'schools should',
      type: 'Ngữ pháp',
      note: 'Mid-word fragment should be rejected.',
      contextSnippet: 'yet every school should prefer helping'
    },
    // Short preposition "in" only appears inside "inside" (and capitalized "In") — MUST NOT slice "in" inside "inside"
    {
      task: 'task2',
      wrong: 'side',
      fixed: 'within',
      type: 'Dùng từ',
      note: 'Must not slice inside.',
      contextSnippet: 'career path inside the city'
    },
    // Word choice error
    {
      task: 'task2',
      wrong: 'propect',
      fixed: 'prospective',
      type: 'Dùng từ',
      note: 'Sai từ loại/chính tả.',
      contextSnippet: 'to havea propect career path inside'
    },
    // Error explicitly scoped to Task 1 — MUST be ignored when mapping Task 2
    {
      task: 'task1',
      wrong: 'havea',
      fixed: 'have a',
      type: 'Chính tả',
      note: 'Belongs to task1 only.',
      contextSnippet: 'helping students to havea propect'
    }
  ];

  const mapped = mapAiErrorsToInlineAnnotations(essay, aiErrors, [], { taskKey: 'w2' });
  assert.equal(mapped.addedCount, 3, `Expected 3 clean annotations, got ${mapped.addedCount}`);

  const schooldAnn = mapped.added.find(a => a.quote === 'schoold');
  const schoolAnn = mapped.added.find(a => a.quote === 'school');
  const propectAnn = mapped.added.find(a => a.quote === 'propect');

  assert.ok(schooldAnn && schooldAnn.category === 'SP' && schooldAnn.source === 'ai');
  assert.ok(schoolAnn && schoolAnn.category === 'GR' && schoolAnn.startOffset === secondSchoolOffset);
  assert.ok(propectAnn && propectAnn.category === 'WC');
  assert.equal(mapped.added.some(a => a.quote === 'school sh'), false, 'Must NEVER slice mid-word "school sh"');
  assert.equal(mapped.added.some(a => a.quote === 'side'), false, 'Must NEVER slice "side" out of "inside"');
  assert.equal(mapped.added.some(a => a.quote === 'havea'), false, 'Must ignore errors tagged for task1');

  // Verify buildEssayInlineDiffSegments reconstructs the exact full essay text without losing or splitting characters
  const segments = buildEssayInlineDiffSegments(essay, mapped.annotations, 'w2');
  const reconstructed = segments.map(s => s.text).join('');
  assert.equal(reconstructed, essay);
  assert.equal(segments.filter(s => s.type === 'annotation').length, 3);
});

test('HẠNG MỤC 1 — Prevents overlapping spans, protects manual teacher annotations & supports legacy AI error schema', () => {
  const essay =
    'Young people can become success when they putted a easier plan into action with great effortness and never downnplay risks.';

  // Existing manual teacher annotation (legacy shape with no `source` field)
  const manualAnnotations = [
    {
      id: 'teacher_manual_1',
      task: 'w2',
      quote: 'become success',
      startOffset: essay.indexOf('become success'),
      category: 'GR',
      correction: 'become successful',
      note: 'Nhận xét thủ công của cô Như'
    }
  ];

  const aiErrors = [
    // Exact overlap with manual teacher note -> MUST skip, never overwrite
    {
      task: 'task2',
      wrong: 'become success',
      fixed: 'succeed',
      type: 'Ngữ pháp',
      note: 'AI note must not overwrite teacher note.'
    },
    // Partial overlap inside manual teacher note -> MUST skip
    {
      task: 'task2',
      wrong: 'success',
      fixed: 'successful',
      type: 'Dùng từ',
      note: 'Nested overlap must skip.'
    },
    // Two overlapping AI errors -> first wins, second MUST skip
    {
      task: 'task2',
      wrong: 'a easier plan',
      fixed: 'an easier plan',
      type: 'Ngữ pháp',
      note: 'Mạo từ an trước âm nguyên âm.',
      contextSnippet: 'when they putted a easier plan into action'
    },
    {
      task: 'task2',
      wrong: 'easier',
      fixed: 'simpler',
      type: 'Dùng từ',
      note: 'Should be skipped due to overlap with "a easier plan".',
      contextSnippet: 'putted a easier plan into action'
    },
    // Legacy error schema (original/correction/category/explanation, NO task/contextSnippet)
    {
      category: 'Chính tả',
      original: 'downnplay',
      correction: 'downplay',
      explanation: 'Dư chữ n trong downplay.'
    },
    {
      category: 'Dùng từ',
      original: 'effortness',
      correction: 'efforts',
      explanation: 'Từ không tồn tại.'
    },
    {
      category: 'Ngữ pháp',
      original: 'putted',
      correction: 'put',
      explanation: 'Quá khứ của put vẫn là put.'
    }
  ];

  const merged = mergeAiErrorsForAttempt({
    w1Text: '',
    w2Text: essay,
    aiErrors,
    existingAnnotations: [
      ...manualAnnotations,
      // Stale AI annotation from an older grading run -> should be replaced when replacePreviousAi: true
      {
        id: 'ai_ann_w2_old',
        task: 'w2',
        quote: 'great',
        startOffset: essay.indexOf('great'),
        category: 'WC',
        correction: 'considerable',
        note: 'Stale AI note',
        source: 'ai'
      }
    ],
    writingTaskScope: 'task2',
    replacePreviousAi: true
  });

  // Manual teacher annotation MUST be preserved intact
  const keptTeacher = merged.annotations.find(a => a.id === 'teacher_manual_1');
  assert.ok(keptTeacher, 'Manual teacher annotation must be preserved');
  assert.equal(keptTeacher.note, 'Nhận xét thủ công của cô Như');
  assert.equal(keptTeacher.correction, 'become successful');

  // Stale AI annotation replaced
  assert.equal(merged.annotations.some(a => a.id === 'ai_ann_w2_old'), false);

  // Overlapping AI errors skipped
  assert.equal(merged.annotations.filter(a => a.quote === 'become success').length, 1);
  assert.equal(merged.annotations.some(a => a.quote === 'success'), false);
  assert.equal(merged.annotations.some(a => a.quote === 'a easier plan'), true);
  assert.equal(merged.annotations.some(a => a.quote === 'easier'), false);

  // Legacy schema errors mapped with right tags
  assert.equal(merged.annotations.find(a => a.quote === 'downnplay')?.category, 'SP');
  assert.equal(merged.annotations.find(a => a.quote === 'effortness')?.category, 'WC');
  assert.equal(merged.annotations.find(a => a.quote === 'putted')?.category, 'GR');

  // Tag helper check
  assert.equal(mapAiErrorTypeToTag('Chính tả'), 'SP');
  assert.equal(mapAiErrorTypeToTag('Ngữ pháp'), 'GR');
  assert.equal(mapAiErrorTypeToTag('Dùng từ'), 'WC');

  // Diff segments must stay completely non-overlapping & lossless
  const segs = buildEssayInlineDiffSegments(essay, merged.annotations, 'w2');
  assert.equal(segs.map(s => s.text).join(''), essay);
});

test('HẠNG MỤC 1 — Server POST /api/sync/grade-writing auto-populates inlineAnnotations while preserving manual notes & draft privacy', async () => {
  const makeScryptHash = plain => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ielts-wr-inline-'));
  const dataFile = path.join(tmpDir, 'lexiprep-sync-state.json');

  const task2Essay =
    'In modern society, many people beleive that the goverment should spend alot of money on public parks becuase green spaces protect the enviroment. ' +
    'Although some citizens argue that healthcare and education are more urgent priorities, urban parks provide essential physical and mental health benefits for families and elderly residents. ' +
    'First of all, accessible green areas encourage daily exercise, lower stress levels, and reduce long-term medical costs for hospitals across crowded cities. ' +
    'Furthermore, trees and shaded walkways absorb carbon emissions, cool down concrete streets during summer months, and improve air quality for local communities. ' +
    'In addition, public parks create inclusive gathering spaces where children from different backgrounds can play safely and neighbours can build stronger social bonds. ' +
    'Beyond recreation, botanical trails and open lawns support urban wildlife, filter seasonal rainwater naturally, and soften traffic noise near residential apartments. ' +
    'Municipal planners consistently observe that neighbourhoods located within walking distance of green spaces experience higher community trust, lower crime rates, and stronger civic participation. ' +
    'Moreover, well-designed public gardens frequently attract cultural festivals, local markets, and small businesses that energize surrounding commercial districts throughout every season of the year. ' +
    'Nevertheless, funding for parks must be balanced carefully against essential services such as schools, clinics, and clean water infrastructure so that vulnerable groups are never neglected. ' +
    'Local authorities can achieve this balance through transparent urban budgets and partnerships with community organizations, volunteer groups, and responsible private sponsors. ' +
    'In conclusion, investing steadily in well-maintained parks is a practical and forward-looking policy that improves public well-being while supporting sustainable city development over the long term.';

  const manualQuote = 'urban parks provide';
  const initialState = {
    version: 1,
    catalogVersion: 1,
    liveVersion: 1,
    gameVersion: 1,
    users: {
      teacher_wr: {
        username: 'teacher_wr',
        name: 'Ms. Nhu',
        role: 'teacher',
        passwordHash: makeScryptHash('teach123')
      },
      student_wr: {
        username: 'student_wr',
        name: 'Hoc Vien WR',
        role: 'student',
        passwordHash: makeScryptHash('stu123')
      }
    },
    tests: [
      {
        id: 't_wr_single_2',
        title: 'Daily Writing Task 2 Practice',
        testMode: 'single_skill',
        focusSkill: 'writing',
        writingTaskScope: 'task2',
        writing: {
          task1: { prompt: '' },
          task2: { prompt: 'Some people think governments should spend more money on public parks. Do you agree or disagree?' }
        }
      }
    ],
    attempts: [
      {
        id: 'att_wr_auto_hl',
        studentId: 'student_wr',
        studentName: 'Hoc Vien WR',
        testId: 't_wr_single_2',
        testTitle: 'Daily Writing Task 2 Practice',
        testMode: 'single_skill',
        focusSkill: 'writing',
        writingTaskScope: 'task2',
        date: new Date().toISOString(),
        answers: { w1: '', w2: task2Essay },
        inlineAnnotations: [
          {
            id: 'manual_note_keep',
            task: 'w2',
            quote: manualQuote,
            startOffset: task2Essay.indexOf(manualQuote),
            category: 'LR',
            correction: 'municipal parks offer',
            note: 'Cô Như gợi ý từ vựng học thuật hơn'
          }
        ],
        scores: { writing: { task1Band: null, task2Band: 0, overallBand: 0 } },
        overallBand: 0,
        teacherGraded: false
      }
    ],
    rooms: {}
  };
  fs.writeFileSync(dataFile, JSON.stringify(initialState, null, 2));

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: dataFile,
    notifier: mockNotifier
  });

  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const apiCall = async (endpoint, { method = 'GET', body = null, cookie = '' } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const setCookie = res.headers.get('set-cookie') || '';
    const json = await res.json().catch(() => null);
    return { status: res.status, json, cookie: setCookie.split(';')[0] || '' };
  };

  try {
    const teacherLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'teacher_wr', password: 'teach123' }
    });
    const studentLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'student_wr', password: 'stu123' }
    });
    assert.equal(teacherLogin.status, 200);
    assert.equal(studentLogin.status, 200);

    const gradeRes = await apiCall('/api/sync/grade-writing', {
      method: 'POST',
      cookie: teacherLogin.cookie,
      body: {
        attemptId: 'att_wr_auto_hl',
        writingTaskScope: 'task2',
        task1Prompt: '',
        task1Text: '',
        task2Prompt: 'Some people think governments should spend more money on public parks. Do you agree or disagree?',
        task2Text: task2Essay
      }
    });
    assert.equal(gradeRes.status, 200);
    assert.equal(gradeRes.json.ok, true);

    const updatedAtt = gradeRes.json.attempt;
    assert.ok(Array.isArray(updatedAtt.inlineAnnotations), 'inlineAnnotations must be populated on server attempt');
    assert.ok(
      updatedAtt.inlineAnnotations.some(a => a.id === 'manual_note_keep'),
      'Manual teacher annotation must be kept after AI grading'
    );
    const aiAnns = updatedAtt.inlineAnnotations.filter(a => a.source === 'ai');
    assert.ok(aiAnns.length >= 3, `Expected >= 3 auto AI inline annotations from offline typos, got ${aiAnns.length}`);
    assert.ok(aiAnns.some(a => a.quote === 'beleive' && a.category === 'SP'));
    assert.ok(aiAnns.some(a => a.quote === 'goverment' && a.category === 'SP'));
    assert.ok(aiAnns.some(a => a.quote === 'enviroment' && a.category === 'SP'));

    // Overall band must equal 100% of Task 2 (never diluted by empty Task 1)
    assert.equal(updatedAtt.scores.writing.overallBand, updatedAtt.scores.writing.task2Band);
    assert.ok(updatedAtt.overallBand >= 4.0, `Expected realistic Task 2 single band, got ${updatedAtt.overallBand}`);

    // Draft privacy: student MUST NOT see inlineAnnotations before teacher approves
    const studentLiveBefore = await apiCall('/api/sync/state?scope=live', { cookie: studentLogin.cookie });
    const stuAttBefore = studentLiveBefore.json.attempts.find(a => a.id === 'att_wr_auto_hl');
    assert.equal(stuAttBefore.inlineAnnotations, undefined, 'Draft inlineAnnotations must stay hidden until teacher approves');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =============================================================================
// HẠNG MỤC 2: Writing AI — Single-task scoring & zero missing-task nagging
// =============================================================================

test('HẠNG MỤC 2 — Single-task Writing prompt omits empty task & forbids missing-task comments; Overall = 100% submitted task', () => {
  const fullTask2 =
    'Higher education has long been debated with regard to whether curricula should emphasize vocational competence or abstract scholarship. ' +
    'While employers understandably value graduates who can operate modern software, manage budgets, and solve workplace problems immediately, universities serve a broader intellectual mission that extends far beyond short-term training. ' +
    'First, applied courses give young adults tangible advantages when entering competitive labour markets. ' +
    'Internships, laboratory projects, and case studies enable learners to collaborate across teams, communicate clearly with clients, and adapt smoothly to professional standards after graduation. ' +
    'Without hands-on exposure, many talented students struggle to translate classroom concepts into reliable performance during their first years on the job. ' +
    'On the other hand, theoretical foundations remain indispensable for long-term innovation and critical judgement. ' +
    'Rapid technological change frequently renders specific tools obsolete within a single decade, whereas strong grounding in mathematics, scientific methodology, ethics, and economics equips citizens to learn unfamiliar disciplines independently. ' +
    'Historically, breakthroughs in medicine, renewable power, and computing emerged from foundational inquiry rather than narrow technical drills alone. ' +
    'Moreover, academic study trains undergraduates to evaluate conflicting evidence, question flawed assumptions, and participate responsibly in civic life. ' +
    'Therefore, the most effective university model integrates both dimensions instead of treating them as mutually exclusive priorities. ' +
    'Degrees should combine rigorous conceptual seminars with structured placements, capstone prototypes, and mentorship from industry practitioners. ' +
    'In conclusion, although practical capability is vital for employability, universities ought to preserve a balanced curriculum that pairs deep theoretical understanding with meaningful real-world application so graduates thrive throughout their careers.';

  const fullTask1 =
    'The bar chart compares the share of electricity generated from renewable sources across four nations between 2000 and 2020. ' +
    'Overall, renewable adoption rose substantially in every country over the twenty-year period, with Norway consistently recording the highest proportion and Japan maintaining the lowest figure throughout. ' +
    'In 2000, Norway already produced roughly sixty percent of its power from hydro and wind facilities, far exceeding Germany at fifteen percent, Spain at eighteen percent, and Japan at just nine percent. ' +
    'Over the following decade, European investment accelerated noticeably: German output nearly doubled to twenty-nine percent, while Spanish generation climbed steadily to thirty-four percent by 2010. ' +
    'By contrast, Japanese progress remained comparatively modest, edging up to fourteen percent during the same timeframe. ' +
    'Between 2010 and 2020, expansion continued across all four economies. ' +
    'Norway reached an impressive eighty-two percent, reinforcing its clear lead, whereas Spain and Germany converged near forty-eight and forty-five percent respectively. ' +
    'Meanwhile, Japan more than doubled its initial level, finishing at twenty-two percent in 2020.';

  // 1. Prompt with Task 2 ONLY (Task 1 empty)
  const promptTask2Only = buildWritingGradingPrompt({
    task1Prompt: 'The chart shows water usage in 2010.',
    task1Text: '   ',
    task2Prompt: 'Universities should focus on practical skills rather than theory. Do you agree?',
    task2Text: fullTask2
  });
  assert.ok(promptTask2Only.includes('<student_essay task="Task 2"'), 'Task 2 essay must be sent');
  assert.equal(promptTask2Only.includes('<student_essay task="Task 1"'), false, 'Empty Task 1 must NOT be sent in prompt');
  assert.equal(promptTask2Only.includes('<task1_prompt>'), false, 'Unused Task 1 prompt must NOT be sent');
  assert.match(promptTask2Only, /SINGLE-TASK PRACTICE RULE.*TASK 2 ONLY/i);
  assert.match(promptTask2Only, /TUYỆT ĐỐI KHÔNG nhắc đến/i);
  assert.match(promptTask2Only, /100% of task2Band/i);
  assert.match(promptTask2Only, /"contextSnippet"/);
  assert.match(promptTask2Only, /"task":/);

  // 2. Prompt with Task 1 ONLY (Task 2 empty)
  const promptTask1Only = buildWritingGradingPrompt({
    task1Prompt: 'The bar chart shows renewable energy share in four countries.',
    task1Text: fullTask1,
    task2Prompt: 'Unused task 2 prompt.',
    task2Text: ''
  });
  assert.ok(promptTask1Only.includes('<student_essay task="Task 1"'), 'Task 1 essay must be sent');
  assert.equal(promptTask1Only.includes('<student_essay task="Task 2"'), false, 'Empty Task 2 must NOT be sent in prompt');
  assert.equal(promptTask1Only.includes('<task2_prompt>'), false, 'Unused Task 2 prompt must NOT be sent');
  assert.match(promptTask1Only, /SINGLE-TASK PRACTICE RULE.*TASK 1 ONLY/i);
  assert.match(promptTask1Only, /100% of task1Band/i);

  // 3. calculateWritingBand helper: 100% single task vs weighted dual task
  assert.equal(calculateWritingBand(0, 6.5), 6.5);
  assert.equal(calculateWritingBand(6.0, 0), 6.0);
  assert.equal(calculateWritingBand(6.0, 7.0), 6.5); // (6 + 14)/3 = 6.666 -> floor 6.5

  // 4. normalizeWritingAnalysisPayload with Task 2 ONLY:
  //    - Overall Band MUST be 6.5 (100% Task 2, NOT diluted by Task 1 = 0 -> 4.0)
  //    - Stray missing-Task-1 complaints MUST be stripped
  const normT2Only = normalizeWritingAnalysisPayload(
    {
      task1Criteria: { ta: 0, cc: 0, lr: 0, gra: 0, comment: 'Thí sinh chưa hoàn thành Task 1.' },
      task2Criteria: {
        tr: 7,
        cc: 6,
        lr: 7,
        gra: 6,
        comment: 'Lập luận Task 2 rõ ràng, mạch lạc. Tuy nhiên thí sinh chưa làm Task 1.'
      },
      feedback:
        'Bài viết Task 2 triển khai lập luận chặt chẽ và sát đề. Thí sinh chưa hoàn thành Task 1 nên cần hoàn thành đủ cả 2 bài.',
      improvements: [
        'Cần hoàn thành đủ cả 2 bài Task 1 và Task 2 trong lần thi sau.',
        'Đa dạng hóa thêm cấu trúc câu phức ở đoạn thân bài 2.'
      ],
      taskLogicCritiques: [
        { task: 'Task 1', issue: 'Bài thi bị thiếu Task 1 (0 từ).', suggestion: 'Viết thêm Task 1.' },
        { task: 'Task 2', issue: 'Ví dụ ở thân bài 2 hơi chung chung.', suggestion: 'Thêm ví dụ cụ thể.' }
      ],
      spellingGrammarNotes: [
        {
          task: 'task2',
          original: 'hands-on exposure',
          correction: 'practical exposure',
          category: 'Dùng từ',
          explanation: 'Dùng từ học thuật trang trọng hơn.',
          contextSnippet: 'Without hands-on exposure, many talented students'
        }
      ]
    },
    {
      task1Text: '',
      task2Text: fullTask2,
      w1Count: 0,
      w2Count: 270
    }
  );
  assert.equal(normT2Only.task1Band, 0);
  assert.equal(normT2Only.task2Band, 6.5);
  assert.equal(normT2Only.overallBand, 6.5, 'Single-task Task 2 overallBand MUST equal 100% of Task 2 (6.5)');
  assert.equal(normT2Only.task1Criteria.comment, '', 'Empty Task 1 comment must stay blank');
  assert.doesNotMatch(normT2Only.feedback, /chưa hoàn thành\s+Task\s*1|hoàn thành đủ cả 2 bài|thiếu\s+Task\s*1/i);
  assert.doesNotMatch(normT2Only.task2Criteria.comment, /chưa làm\s+Task\s*1/i);
  assert.equal(normT2Only.improvements.some(s => /cả 2 bài|Task 1/i.test(s)), false);
  assert.equal(normT2Only.taskLogicCritiques.some(c => /Task 1/i.test(c.task || '')), false);
  assert.equal(normT2Only.spellingGrammarNotes[0].task, 'task2');
  assert.equal(normT2Only.spellingGrammarNotes[0].contextSnippet, 'Without hands-on exposure, many talented students');
  assert.equal(normT2Only.spellingGrammarNotes[0].wrong, 'hands-on exposure');
  assert.equal(normT2Only.spellingGrammarNotes[0].fixed, 'practical exposure');
  assert.equal(normT2Only.spellingGrammarNotes[0].type, 'Dùng từ');

  // 5. normalizeWritingAnalysisPayload with Task 1 ONLY -> 100% Task 1
  const normT1Only = normalizeWritingAnalysisPayload(
    {
      task1Criteria: { ta: 6, cc: 6, lr: 6, gra: 6, comment: 'Overview rõ ràng, so sánh số liệu hợp lý.' },
      task2Criteria: { tr: 0, cc: 0, lr: 0, gra: 0, comment: 'Chưa hoàn thành Task 2.' },
      feedback: 'Task 1 đáp ứng tốt yêu cầu. Bài thi bị thiếu Task 2.',
      improvements: ['Cần làm thêm Task 2.', 'Kiểm tra lại thì quá khứ đơn.']
    },
    {
      task1Text: fullTask1,
      task2Text: '',
      w1Count: 179,
      w2Count: 0
    }
  );
  assert.equal(normT1Only.task1Band, 6.0);
  assert.equal(normT1Only.task2Band, 0);
  assert.equal(normT1Only.overallBand, 6.0, 'Single-task Task 1 overallBand MUST equal 100% of Task 1 (6.0)');
  assert.equal(normT1Only.task2Criteria.comment, '');
  assert.doesNotMatch(normT1Only.feedback, /thiếu\s+Task\s*2/i);

  // 6. simulateAIWritingGrading with Task 2 ONLY does not mention Task 1 or 2*T2+T1 weighting
  const simT2Only = simulateAIWritingGrading({
    _task1Prompt: '',
    task1Text: '',
    _task2Prompt: 'Education question',
    task2Text: fullTask2
  });
  assert.equal(simT2Only.overallBand, simT2Only.task2Band);
  assert.doesNotMatch(simT2Only.feedback, /Task 1|Bài 1/i);
});

// =============================================================================
// HẠNG MỤC 3: Speaking AI — Realistic 4.0–8.0 calibration & integer criteria
// =============================================================================

test('HẠNG MỤC 3 — Speaking prompt enforces STT tolerance, 4.0-8.0 rubric & whole-integer criteria', () => {
  const prompt = buildSpeakingExaminerPrompt({
    testTitle: 'Speaking Calibration Check',
    partMode: 'part1',
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'What do you usually do on weekends?',
        durationSec: 25,
        hasAudioBinary: true,
        clientTranscript: 'um on weekends I usually hang out with my friends at a coffee shop and play badminton'
      }
    ]
  });

  assert.match(prompt, /4\.0\s*[–-]\s*8\.0/i);
  assert.match(prompt, /SPEECH-TO-TEXT \(STT\) TOLERANCE/i);
  assert.match(prompt, /punctuation/i);
  assert.match(prompt, /WHOLE INTEGER/i);
  assert.match(prompt, /NEVER output \.5 decimals/i);
  assert.match(prompt, /4\.5\s*[–-]\s*5\.5/);
  assert.match(prompt, /6\.0\s*[–-]\s*6\.5/);
  assert.match(prompt, /7\.0\s*[–-]\s*8\.0/);
});

test('HẠNG MỤC 3 — Speaking normalizer enforces whole-integer criteria (never 2.5), authentic IELTS .0/.5 rounding & 4.0 floor for valid answers', () => {
  // Criterion rounding unit assertions
  assert.equal(roundSpeakingCriterionBand(0), 0);
  assert.equal(roundSpeakingCriterionBand(2.5), 3);
  assert.equal(roundSpeakingCriterionBand(4.4), 4);
  assert.equal(roundSpeakingCriterionBand(5.5), 6);
  assert.equal(roundSpeakingCriterionBand(8.6), 9);

  // Overall IELTS rounding unit assertions (.25 -> .5, .75 -> +1.0)
  assert.equal(roundSpeakingBand(5.25), 5.5);
  assert.equal(roundSpeakingBand(5.75), 6.0);
  assert.equal(roundSpeakingBand(6.25), 6.5);
  assert.equal(roundSpeakingBand(6.75), 7.0);

  const validSttTranscript =
    'um on weekends I usually stay home in the morning to finish my homework and then in the afternoon I go to the park near my house with my friends to play badminton and talk about school because it helps me relax after a busy week';

  // 1. Harsh model tries to award 2.5 to a genuine substantive STT answer (no punctuation, light filler "um")
  //    -> MUST lift to whole-integer criteria >= 4 and overallBand >= 4.0 (NEVER 2.5!)
  const harshRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'What do you usually do on weekends?',
        durationSec: 28,
        hasAudioBinary: true,
        clientTranscript: validSttTranscript
      }
    ],
    parsed: {
      overallBand: 2.5,
      criteria: { fc: 2.5, lr: 2.5, gra: 2.5, pr: 2.5 },
      questionEvaluations: [
        {
          questionId: 'q1',
          transcript: validSttTranscript,
          band: 2.5,
          criteria: { fc: 2.5, lr: 2.5, gra: 2.5, pr: 2.5 }
        }
      ]
    }
  });

  for (const k of ['fc', 'lr', 'gra', 'pr']) {
    assert.equal(Number.isInteger(harshRes.criteria[k]), true, `Global ${k} must be an integer, got ${harshRes.criteria[k]}`);
    assert.ok(harshRes.criteria[k] >= 4, `Valid answer ${k} must not collapse below 4, got ${harshRes.criteria[k]}`);
    const qVal = harshRes.questionEvaluations[0].criteria[k];
    assert.equal(Number.isInteger(qVal), true, `Question ${k} must be an integer, got ${qVal}`);
    assert.ok(qVal >= 4, `Valid question ${k} must not collapse below 4, got ${qVal}`);
  }
  assert.ok(harshRes.overallBand >= 4.0, `Valid substantive answer must NEVER get 2.5; got ${harshRes.overallBand}`);

  // 2. Model returns fractional criteria on a Band 6 answer -> rounded cleanly to integers & IELTS nearest 0.5 overall
  //    (fc=6, lr=6, gra=5, pr=6 -> mean 5.75 -> 6.0)
  const midRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'What do you usually do on weekends?',
        durationSec: 32,
        hasAudioBinary: true,
        clientTranscript: validSttTranscript
      }
    ],
    parsed: {
      overallBand: 5.5,
      criteria: { fc: 6, lr: 6, gra: 5, pr: 6 },
      questionEvaluations: [
        {
          questionId: 'q1',
          transcript: validSttTranscript,
          band: 5.5,
          criteria: { fc: 6.4, lr: 5.6, gra: 5.2, pr: 6.1 }
        }
      ]
    }
  });
  assert.deepEqual(midRes.criteria, { fc: 6, lr: 6, gra: 5, pr: 6 });
  assert.equal(midRes.overallBand, 6.0);
  assert.deepEqual(midRes.questionEvaluations[0].criteria, { fc: 6, lr: 6, gra: 5, pr: 6 });
  assert.equal(midRes.questionEvaluations[0].band, 6.0);

  // 3. Mean 5.25 -> 5.5 (fc=5, lr=5, gra=6, pr=5)
  const res525 = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 30,
        hasAudioBinary: true,
        clientTranscript: validSttTranscript
      }
    ],
    parsed: {
      overallBand: 5.0,
      criteria: { fc: 5, lr: 5, gra: 6, pr: 5 },
      questionEvaluations: [{ questionId: 'q1', transcript: validSttTranscript, criteria: { fc: 5, lr: 5, gra: 6, pr: 5 } }]
    }
  });
  assert.equal(res525.overallBand, 5.5);

  // 4. Empty recording -> still 0.0
  const emptyRes = normalizeSpeakingEvaluation({
    recordings: [{ questionId: 'q1', part: 1, durationSec: 0, hasAudioBinary: false, clientTranscript: '' }],
    parsed: { overallBand: 5, criteria: { fc: 5, lr: 5, gra: 5, pr: 5 }, questionEvaluations: [] }
  });
  assert.equal(emptyRes.overallBand, 0);
  assert.deepEqual(emptyRes.criteria, { fc: 0, lr: 0, gra: 0, pr: 0 });

  // 5. Ultra-short (< 15 meaningful words) -> still capped <= 3.0 AND criteria remain whole integers (never 2.5!)
  const ultraShortRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 6,
        hasAudioBinary: true,
        clientTranscript: 'I like listening to pop music every night.'
      }
    ],
    parsed: {
      overallBand: 6.0,
      criteria: { fc: 6, lr: 6, gra: 6, pr: 6 },
      questionEvaluations: [
        {
          questionId: 'q1',
          transcript: 'I like listening to pop music every night.',
          criteria: { fc: 6, lr: 6, gra: 6, pr: 6 }
        }
      ]
    }
  });
  assert.ok(ultraShortRes.overallBand <= 3.0, `Ultra-short must stay <= 3.0, got ${ultraShortRes.overallBand}`);
  for (const k of ['fc', 'lr', 'gra', 'pr']) {
    assert.equal(Number.isInteger(ultraShortRes.criteria[k]), true, `Ultra-short ${k} must be whole integer, got ${ultraShortRes.criteria[k]}`);
    assert.ok(ultraShortRes.criteria[k] <= 3);
  }

  // 6. Offline fallback simulator also returns whole-integer criteria in realistic 4.0-8.0 range for genuine answers
  const simRes = simulateAISpeakingGrading({
    testTitle: 'Sim Speaking',
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 28,
        hasAudioBinary: true,
        clientTranscript: validSttTranscript
      }
    ]
  });
  for (const k of ['fc', 'lr', 'gra', 'pr']) {
    assert.equal(Number.isInteger(simRes.criteria[k]), true);
  }
  assert.ok(simRes.overallBand >= 4.0 && simRes.overallBand <= 8.0, `Expected 4.0-8.0, got ${simRes.overallBand}`);
});
