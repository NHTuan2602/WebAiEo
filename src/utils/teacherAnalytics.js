import {
  evaluateTestSchedule,
  normalizeExamConfig
} from '../constants/seedData.js';
import {
  getObjectiveAnswerMaxScore,
  getObjectiveAnswerScore,
  getQuestionCorrectAnswers
} from './examHelpers.js';
import {
  dedupeCrossScopeGhostQuestions,
  getQuestionDisplayNumber
} from './examUiHelpers.js';

const toEpochMs = value => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value) return 0;
  const raw = String(value).trim();
  // Parse Vietnamese DD/MM/YYYY formats ("HH:mm DD/MM/YYYY", "DD/MM/YYYY, HH:mm:ss", "HH:mm:ss DD/MM/YYYY")
  const vnTimeFirst = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (vnTimeFirst) {
    const [, hh, mm, ss = '0', dd, mo, yyyy] = vnTimeFirst;
    const ms = Date.UTC(Number(yyyy), Number(mo) - 1, Number(dd), Number(hh) - 7, Number(mm), Number(ss));
    if (Number.isFinite(ms)) return ms;
  }
  const vnDateFirst = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (vnDateFirst) {
    const [, dd, mo, yyyy, hh = '0', mm = '0', ss = '0'] = vnDateFirst;
    const ms = Date.UTC(Number(yyyy), Number(mo) - 1, Number(dd), Number(hh) - 7, Number(mm), Number(ss));
    if (Number.isFinite(ms)) return ms;
  }
  const parsed = new Date(raw).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

const getAttemptEpochMs = att => {
  if (!att || typeof att !== 'object') return 0;
  if (typeof att.submittedAtMs === 'number' && Number.isFinite(att.submittedAtMs) && att.submittedAtMs > 0) {
    return att.submittedAtMs;
  }
  return toEpochMs(att.submittedAt);
};

/** Avoid duplicate "Lớp Lớp 246" prefix when a class name already begins with "Lớp". */
export function formatClassDisplayName(rawName = '') {
  const clean = String(rawName || '').trim();
  if (!clean) return 'Lớp học';
  return /^lớp\b/i.test(clean) ? clean : `Lớp ${clean}`;
}

/** Unified class member username list (reads canonical `studentUsernames`, with legacy `studentIds` fallback). */
export function getClassMemberUsernames(cls) {
  if (!cls || typeof cls !== 'object') return [];
  const raw = Array.isArray(cls.studentUsernames)
    ? cls.studentUsernames
    : Array.isArray(cls.studentIds)
    ? cls.studentIds
    : [];
  const seen = new Set();
  const out = [];
  for (const u of raw) {
    const clean = String(u || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/** Check whether a student account belongs to a given class record (checks both class.studentUsernames and user.classIds). */
export function isStudentInClass(student, cls) {
  if (!student || !cls) return false;
  const unameLower = String(student.username || '').trim().toLowerCase();
  if (!unameLower) return false;
  const members = getClassMemberUsernames(cls);
  if (members.some(m => m.toLowerCase() === unameLower)) return true;
  if (cls.id) {
    if (Array.isArray(student.classIds) && student.classIds.includes(cls.id)) return true;
    if (student.classId && student.classId === cls.id) return true;
  }
  return false;
}

/** Accurate count of official students belonging to a class (consistent across modals, dropdowns, and matrices). */
export function countClassOfficialStudents(cls, studentAccounts = []) {
  if (!cls || typeof cls !== 'object') return 0;
  const validStudents = (Array.isArray(studentAccounts) ? studentAccounts : []).filter(
    s => s && s.role !== 'teacher' && !s.isGuest && s.username
  );
  if (validStudents.length === 0) {
    return getClassMemberUsernames(cls).length;
  }
  return validStudents.filter(s => isStudentInClass(s, cls)).length;
}

/**
 * Thống kê Top câu Listening / Reading học sinh sai nhiều nhất theo lớp & đề.
 */
export function computeClassItemAnalysis({
  tests = [],
  attempts = [],
  classesDb = {},
  studentAccounts = [],
  selectedClassId = 'all',
  selectedTestId = 'all',
  skillFilter = 'all',
  limit = 10
}) {
  const activeClass = selectedClassId !== 'all' ? classesDb?.[selectedClassId] : null;
  const classStudentSet = activeClass
    ? new Set(getClassMemberUsernames(activeClass).map(u => u.toLowerCase()))
    : null;
  const knownStudentSet = new Set(
    (Array.isArray(studentAccounts) ? studentAccounts : [])
      .filter(s => s && s.role !== 'teacher' && !s.isGuest)
      .map(s => String(s.username || '').toLowerCase())
  );

  const testMap = new Map((Array.isArray(tests) ? tests : []).map(t => [t.id, t]));

  // Giữ 1 bài nộp mới nhất cho mỗi cặp (studentId, testId) để không bị lệch tỷ lệ sai khi làm lại nhiều lần
  const latestAttemptByStudentTest = new Map();
  for (const att of Array.isArray(attempts) ? attempts : []) {
    if (!att || !att.testId || !att.studentId) continue;
    if (selectedTestId !== 'all' && att.testId !== selectedTestId) continue;
    const stuLower = String(att.studentId || '').toLowerCase();
    if (classStudentSet && !classStudentSet.has(stuLower)) continue;
    if (!classStudentSet && knownStudentSet.size > 0 && !knownStudentSet.has(stuLower)) continue;

    const test = testMap.get(att.testId);
    if (!test) continue;

    const key = `${att.studentId}::${att.testId}`;
    const prev = latestAttemptByStudentTest.get(key);
    const attMs = getAttemptEpochMs(att);
    const prevMs = prev ? getAttemptEpochMs(prev) : -1;
    if (!prev || attMs > prevMs) {
      latestAttemptByStudentTest.set(key, att);
    }
  }

  const statMap = new Map();
  let analyzedAttemptCount = 0;

  for (const att of latestAttemptByStudentTest.values()) {
    const test = testMap.get(att.testId);
    if (!test) continue;
    const answers = att.answers || {};
    const skillsToCheck = [];
    if (att.testMode === 'single_skill') {
      if (att.focusSkill === 'listening' || att.focusSkill === 'reading') {
        skillsToCheck.push(att.focusSkill);
      }
    } else {
      skillsToCheck.push('listening', 'reading');
    }

    let touchedObjectiveSkill = false;
    for (const sk of skillsToCheck) {
      if (skillFilter !== 'all' && sk !== skillFilter) continue;
      const scopeField = sk === 'listening' ? 'trackIdx' : 'passageIdx';
      const rawQuestions = test?.[sk]?.questions || [];
      const dedupedQuestions = dedupeCrossScopeGhostQuestions(rawQuestions, scopeField);
      if (dedupedQuestions.length === 0) continue;
      touchedObjectiveSkill = true;

      dedupedQuestions.forEach((q, idx) => {
        if (!q || !q.id) return;
        const correctList = getQuestionCorrectAnswers(q);
        if (correctList.length === 0) return;
        const maxScore = getObjectiveAnswerMaxScore(q);
        if (maxScore <= 0) return;

        const userRaw = answers[q.id];
        const earned = getObjectiveAnswerScore(q, userRaw, answers);
        const itemKey = `${test.id}::${sk}::${q.id}`;
        if (!statMap.has(itemKey)) {
          statMap.set(itemKey, {
            key: itemKey,
            testId: test.id,
            testTitle: test.title || 'Đề thi',
            skill: sk,
            questionId: q.id,
            displayNum: getQuestionDisplayNumber(q, idx + 1),
            questionType: q.type || 'fill_blank',
            questionText: String(q.question || q.text || q.prompt || q.instruction || '').trim(),
            correctAnswer: correctList.join(' / '),
            totalAttempts: 0,
            wrongCount: 0,
            unansweredCount: 0,
            earnedSum: 0,
            maxSum: 0,
            wrongAnswerCounts: new Map(),
            wrongStudents: []
          });
        }
        const entry = statMap.get(itemKey);
        entry.totalAttempts += 1;
        entry.earnedSum += earned;
        entry.maxSum += maxScore;
        if (earned < maxScore) {
          entry.wrongCount += 1;
          const rawStr = Array.isArray(userRaw)
            ? userRaw.filter(Boolean).join(', ')
            : String(userRaw ?? '').trim();
          if (!rawStr) {
            entry.unansweredCount += 1;
            entry.wrongAnswerCounts.set('(Bỏ trống)', (entry.wrongAnswerCounts.get('(Bỏ trống)') || 0) + 1);
          } else {
            entry.wrongAnswerCounts.set(rawStr, (entry.wrongAnswerCounts.get(rawStr) || 0) + 1);
          }
          entry.wrongStudents.push({
            username: att.studentId,
            name: att.studentName || att.studentId,
            answer: rawStr || '(Bỏ trống)'
          });
        }
      });
    }
    if (touchedObjectiveSkill) {
      analyzedAttemptCount += 1;
    }
  }

  const allItems = Array.from(statMap.values())
    .filter(item => item.totalAttempts > 0 && item.wrongCount > 0)
    .map(item => {
      const wrongRate = item.maxSum > 0
        ? Math.round(((item.maxSum - item.earnedSum) / item.maxSum) * 100)
        : Math.round((item.wrongCount / item.totalAttempts) * 100);
      const commonWrongAnswers = Array.from(item.wrongAnswerCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([answer, count]) => ({ answer, count }));
      return {
        key: item.key,
        testId: item.testId,
        testTitle: item.testTitle,
        skill: item.skill,
        questionId: item.questionId,
        displayNum: item.displayNum,
        questionType: item.questionType,
        questionText: item.questionText,
        correctAnswer: item.correctAnswer,
        totalAttempts: item.totalAttempts,
        wrongCount: item.wrongCount,
        unansweredCount: item.unansweredCount,
        wrongRate,
        commonWrongAnswers,
        wrongStudents: item.wrongStudents
      };
    })
    .sort((a, b) => {
      if (b.wrongRate !== a.wrongRate) return b.wrongRate - a.wrongRate;
      if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
      return b.totalAttempts - a.totalAttempts;
    });

  return {
    analyzedAttemptCount,
    analyzedQuestionCount: statMap.size,
    totalWrongQuestionCount: allItems.length,
    items: limit > 0 ? allItems.slice(0, limit) : allItems
  };
}

/**
 * Ma trận Học viên × Bài được giao theo lớp (đã nộp / nộp trễ / chờ chấm / quá hạn / chưa làm).
 */
export function computeClassDeadlineMatrix({
  tests = [],
  attempts = [],
  classesDb = {},
  studentAccounts = [],
  selectedClassId = 'all',
  scopeFilter = 'all',
  searchQuery = '',
  onlyMissingStudents = false,
  nowMs = Date.now(),
  maxColumns = 16
}) {
  const activeClass = selectedClassId !== 'all' ? classesDb?.[selectedClassId] : null;

  const cleanStudents = (Array.isArray(studentAccounts) ? studentAccounts : [])
    .filter(s => {
      if (!s || s.role === 'teacher' || s.isGuest) return false;
      if (activeClass && !isStudentInClass(s, activeClass)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${s.name || ''} ${s.username || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.name || a.username || '').localeCompare(b.name || b.username || ''));

  const studentSet = new Set(cleanStudents.map(s => s.username));

  // Chọn các đề được giao cho lớp hoặc có hạn nộp / đang hiển thị
  const candidateColumns = (Array.isArray(tests) ? tests : [])
    .filter(t => {
      if (!t || !t.id) return false;
      const cfg = normalizeExamConfig(t);
      const assignedIds = Array.isArray(cfg.assignedClassIds) ? cfg.assignedClassIds : [];
      if (selectedClassId !== 'all' && !assignedIds.includes(selectedClassId)) {
        return false;
      }
      if (selectedClassId === 'all' && assignedIds.length === 0 && !cfg.dueAt && t.isHidden) {
        return false;
      }
      const isDaily = cfg.testMode === 'single_skill';
      if (scopeFilter === 'full_exam' && isDaily) return false;
      if (scopeFilter === 'daily_zone' && !isDaily) return false;
      if (scopeFilter === 'has_deadline' && !cfg.dueAt) return false;
      return true;
    })
    .map(t => {
      const cfg = normalizeExamConfig(t);
      const sched = evaluateTestSchedule(cfg, nowMs);
      return {
        test: t,
        cfg,
        sched,
        dueAt: sched.dueAt || 0,
        assignedClassIds: Array.isArray(cfg.assignedClassIds) ? cfg.assignedClassIds : []
      };
    })
    .sort((a, b) => {
      // Ưu tiên đề có hạn nộp gần nhất / mới nhất
      if (Boolean(a.dueAt) !== Boolean(b.dueAt)) return a.dueAt ? -1 : 1;
      if (a.dueAt && b.dueAt) return b.dueAt - a.dueAt;
      return toEpochMs(b.test.createdAt) - toEpochMs(a.test.createdAt);
    });

  const columns = maxColumns > 0 ? candidateColumns.slice(0, maxColumns) : candidateColumns;
  const colTestIds = new Set(columns.map(c => c.test.id));

  // Map (studentId::testId) -> latest attempt
  const latestAttemptMap = new Map();
  for (const att of Array.isArray(attempts) ? attempts : []) {
    if (!att || !att.studentId || !att.testId) continue;
    if (!studentSet.has(att.studentId) || !colTestIds.has(att.testId)) continue;
    const key = `${att.studentId}::${att.testId}`;
    const prev = latestAttemptMap.get(key);
    if (!prev || getAttemptEpochMs(att) > getAttemptEpochMs(prev)) {
      latestAttemptMap.set(key, att);
    }
  }

  const columnStats = new Map(
    columns.map(c => [
      c.test.id,
      {
        testId: c.test.id,
        submittedCount: 0,
        lateCount: 0,
        pendingCount: 0,
        overdueCount: 0,
        missingUsernames: []
      }
    ])
  );

  const rows = [];
  let totalDoneCells = 0;
  let totalOverdueCells = 0;
  let totalTodoCells = 0;
  let totalPendingCells = 0;
  const allMissingUsernames = new Set();

  for (const st of cleanStudents) {
    const cells = {};
    let doneCount = 0;
    let overdueCount = 0;
    let todoCount = 0;
    let lateCount = 0;
    let pendingCount = 0;
    const studentMissingTestIds = [];

    for (const col of columns) {
      const assignedIds = col.assignedClassIds;
      // Nếu xem "Tất cả lớp" mà đề chỉ giao cho lớp riêng và học viên không ở trong lớp đó -> N/A
      let isAssignedToStudent = true;
      if (selectedClassId === 'all' && assignedIds.length > 0) {
        isAssignedToStudent = assignedIds.some(cid => {
          const cls = classesDb?.[cid];
          return cls ? isStudentInClass(st, cls) : false;
        });
      }
      if (!isAssignedToStudent) {
        cells[col.test.id] = { status: 'not_assigned' };
        continue;
      }

      const att = latestAttemptMap.get(`${st.username}::${col.test.id}`);
      const cStat = columnStats.get(col.test.id);
      if (att) {
        const subMs = getAttemptEpochMs(att);
        const isLate = Boolean(
          att.timelinessStatus === 'late' || (col.sched.hasDue && col.sched.dueAt && subMs > col.sched.dueAt)
        );
        const needsGrading =
          !att.teacherGraded &&
          (att.overallBand == null ||
            att.focusSkill === 'writing' ||
            att.focusSkill === 'speaking' ||
            att.testMode !== 'single_skill');

        const status = isLate
          ? 'submitted_late'
          : needsGrading
          ? 'submitted_pending'
          : 'submitted';

        doneCount += 1;
        totalDoneCells += 1;
        cStat.submittedCount += 1;
        if (isLate) {
          lateCount += 1;
          cStat.lateCount += 1;
        }
        if (needsGrading) {
          pendingCount += 1;
          totalPendingCells += 1;
          cStat.pendingCount += 1;
        }
        cells[col.test.id] = {
          status,
          attempt: att,
          band: att.overallBand,
          submittedAtMs: subMs,
          isLate,
          needsGrading
        };
      } else if (col.sched.hasDue && col.sched.pastDue) {
        overdueCount += 1;
        totalOverdueCells += 1;
        cStat.overdueCount += 1;
        cStat.missingUsernames.push(st.username);
        studentMissingTestIds.push(col.test.id);
        allMissingUsernames.add(st.username);
        cells[col.test.id] = { status: 'overdue' };
      } else {
        todoCount += 1;
        totalTodoCells += 1;
        cStat.missingUsernames.push(st.username);
        studentMissingTestIds.push(col.test.id);
        allMissingUsernames.add(st.username);
        cells[col.test.id] = { status: 'todo' };
      }
    }

    if (onlyMissingStudents && overdueCount === 0 && todoCount === 0) {
      continue;
    }

    rows.push({
      student: st,
      cells,
      doneCount,
      lateCount,
      pendingCount,
      overdueCount,
      todoCount,
      missingCount: overdueCount + todoCount,
      missingTestIds: studentMissingTestIds
    });
  }

  return {
    columns,
    rows,
    columnStats: Object.fromEntries(columnStats),
    summary: {
      studentCount: cleanStudents.length,
      columnCount: columns.length,
      totalDoneCells,
      totalOverdueCells,
      totalTodoCells,
      totalPendingCells,
      missingStudentUsernames: Array.from(allMissingUsernames)
    }
  };
}
