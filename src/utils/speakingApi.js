import { cleanAudioMimeType, simulateAISpeakingGrading } from './speakingAiEngine.js';
import { simulateAIWritingGrading } from './geminiGrader.js';
import { MAX_AUDIO_UPLOAD_BYTES } from '../constants/profileCustomization.js';

export function pickSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg'
  ];
  return candidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
}

export async function uploadSpeakingRecording({
  blob,
  audioId,
  mimeType = '',
  attemptId = '',
  questionId = ''
}) {
  if (!blob) throw new Error('Không có dữ liệu file ghi âm.');
  if (Number(blob.size) > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error('File ghi âm vượt quá giới hạn 100MB.');
  }
  const cleanMime = cleanAudioMimeType(mimeType || blob?.type || 'audio/webm');
  const encodeHeader = value => encodeURIComponent(String(value || '').slice(0, 240));
  const res = await fetch('/api/sync/audio', {
    method: 'POST',
    headers: {
      'Content-Type': cleanMime,
      'X-Audio-Id': encodeHeader(audioId),
      'X-Attempt-Id': encodeHeader(attemptId),
      'X-Question-Id': encodeHeader(questionId)
    },
    body: blob
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Lỗi tải lên ghi âm (${res.status})`);
  }
  return res.json();
}

const IN_FLIGHT_GRADING_LOCKS = new Set();

const NO_FALLBACK_HTTP_STATUSES = new Set([401, 402, 403, 413, 429, 500, 502, 503, 504]);
const AI_GRADING_FETCH_TIMEOUT_MS = 240_000;

function createNoFallbackError(message, status) {
  const err = new Error(message);
  err.noFallback = true;
  err.status = status;
  return err;
}

export async function requestAiSpeakingGrading({
  testTitle = '',
  partMode = 'full',
  recordings = []
}) {
  const lockKey = `speaking:${testTitle}:${partMode}`;
  if (IN_FLIGHT_GRADING_LOCKS.has(lockKey)) {
    throw createNoFallbackError('Hệ thống đang chấm bài Speaking này. Vui lòng đợi hoàn tất.', 429);
  }
  IN_FLIGHT_GRADING_LOCKS.add(lockKey);
  let fallbackReason = '';
  try {
    const res = await fetch('/api/sync/grade-speaking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        testTitle,
        partMode,
        recordings
      }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(AI_GRADING_FETCH_TIMEOUT_MS) : undefined
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data?.evaluation) {
        return data.evaluation;
      }
    } else if (NO_FALLBACK_HTTP_STATUSES.has(res.status)) {
      const errData = await res.json().catch(() => ({}));
      const defaultMsg =
        res.status === 401 || res.status === 403
          ? 'Phiên đăng nhập đã hết hạn hoặc không có quyền chấm AI Speaking. Vui lòng đăng nhập lại.'
          : res.status === 413
          ? 'Dữ liệu ghi âm quá lớn vượt giới hạn máy chủ.'
          : res.status === 429
          ? 'Hệ thống đang bận hoặc giới hạn tốc độ AI. Vui lòng đợi ít phút rồi thử lại.'
          : `Máy chủ AI tạm gián đoạn (${res.status}). Vui lòng bấm "AI Chấm Lại Từ Ghi Âm" sau giây lát.`;
      throw createNoFallbackError(errData?.error || defaultMsg, res.status);
    }
  } catch (err) {
    if (err?.noFallback) {
      throw err;
    }
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw createNoFallbackError(
        'Quá thời gian chấm AI Speaking (timeout). Vui lòng bấm "AI Chấm Lại Từ Ghi Âm" để chấm lại — hệ thống không lưu điểm giả.',
        504
      );
    }
    fallbackReason = err?.message || 'Không kết nối được máy chủ AI';
    // Fall through cleanly to local fallback only on genuine network/offline failure
  } finally {
    IN_FLIGHT_GRADING_LOCKS.delete(lockKey);
  }

  const simulated = simulateAISpeakingGrading({
    testTitle,
    partMode,
    recordings
  });
  return fallbackReason ? { ...simulated, _fallbackReason: fallbackReason } : simulated;
}

export async function verifySpeakingRoomPassword({ testId, password = '' }) {
  const res = await fetch('/api/sync/speaking/verify-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      testId: String(testId || '').trim(),
      password: String(password || '').trim()
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Mật khẩu phòng thi không chính xác!');
  }
  return data;
}

export async function verifyExamRoomPassword({ testId, password = '' }) {
  const res = await fetch('/api/sync/exam/verify-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      testId: String(testId || '').trim(),
      password: String(password || '').trim()
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Mật khẩu đề thi thực chiến không chính xác!');
  }
  return data;
}

export async function requestAiWritingGrading({
  attemptId = '',
  writingTaskScope = 'both',
  task1Prompt = '',
  task1Text = '',
  task2Prompt = '',
  task2Text = ''
}) {
  const lockKey = `writing:${attemptId || `${task1Text.length}_${task2Text.length}`}`;
  if (IN_FLIGHT_GRADING_LOCKS.has(lockKey)) {
    throw createNoFallbackError('Hệ thống đang chấm bài Writing này. Vui lòng đợi hoàn tất.', 429);
  }
  IN_FLIGHT_GRADING_LOCKS.add(lockKey);
  let fallbackReason = '';
  try {
    const res = await fetch('/api/sync/grade-writing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attemptId,
        writingTaskScope,
        task1Prompt,
        task1Text,
        task2Prompt,
        task2Text
      }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(AI_GRADING_FETCH_TIMEOUT_MS) : undefined
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data?.evaluation) {
        return {
          evaluation: data.evaluation,
          attempt: data.attempt || null
        };
      }
    } else if (NO_FALLBACK_HTTP_STATUSES.has(res.status)) {
      const errData = await res.json().catch(() => ({}));
      const defaultMsg =
        res.status === 401 || res.status === 403
          ? 'Phiên đăng nhập đã hết hạn hoặc không có quyền chấm AI Writing. Vui lòng đăng nhập lại.'
          : res.status === 413
          ? 'Bài viết quá dài vượt giới hạn máy chủ.'
          : res.status === 429
          ? 'Hệ thống đang bận hoặc giới hạn tốc độ AI. Vui lòng đợi 1 phút rồi thử lại.'
          : `Máy chủ AI tạm gián đoạn (${res.status}). Vui lòng thử chấm lại sau giây lát.`;
      throw createNoFallbackError(errData?.error || defaultMsg, res.status);
    }
  } catch (err) {
    if (err?.noFallback) {
      throw err;
    }
    fallbackReason = err?.message || 'Không kết nối được máy chủ AI';
    // Fall back to deterministic examiner analyzer only when truly offline
  } finally {
    IN_FLIGHT_GRADING_LOCKS.delete(lockKey);
  }

  const simulated = simulateAIWritingGrading({
    _task1Prompt: task1Prompt,
    task1Text,
    _task2Prompt: task2Prompt,
    task2Text
  });
  return {
    evaluation: fallbackReason ? { ...simulated, _fallbackReason: fallbackReason } : simulated,
    attempt: null
  };
}
