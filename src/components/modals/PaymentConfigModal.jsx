import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
  Webhook,
  X
} from 'lucide-react';
import { ADMIN_PAYMENT_CONTACT } from '../../constants/brandInfo';
import {
  AIEO_VIP_PRICE_VND,
  CUSTOM_COVER_UNLOCK_PRICE_VND,
  DEFAULT_EXAM_PRICE_VND,
  FRIEND_ROOM_TICKET_PRICE_VND,
  PAID_SHOP_TITLES,
  PERIODIC_MOCK_PRICE_VND,
  REAL_EXAM_COMBO_3_PRICE_VND,
  REAL_EXAM_COMBO_5_PRICE_VND,
  REAL_EXAM_COMBO_8_PRICE_VND,
  REAL_EXAM_COMBO_10_PRICE_VND,
  VIETQR_BANK_OPTIONS,
  formatVndCurrency,
  normalizePaymentConfig,
  resolvePaymentGatewayMode
} from '../../constants/profileCustomization';
import { loadImageElement, readImageFileAsDataUrl } from '../../utils/examHelpers';
import CoverUnlockQrCard from '../common/CoverUnlockQrCard';

async function compressQrImagePreserveFullFrame(rawDataUrl) {
  const img = await loadImageElement(rawDataUrl);
  const maxDim = 720;
  const srcW = Math.max(1, img.naturalWidth || img.width || 720);
  const srcH = Math.max(1, img.naturalHeight || img.height || 720);
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(120, Math.round(srcW * scale));
  const targetH = Math.max(120, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  for (const q of [0.88, 0.78, 0.65, 0.5]) {
    const out = canvas.toDataURL('image/jpeg', q);
    if (out.length <= 420_000) return out;
  }
  return canvas.toDataURL('image/jpeg', 0.45);
}

/** Reusable field displaying either a saved locked secret badge or an editable paste input. */
function SecretKeySlot({
  label,
  subtitle = '',
  hasSaved = false,
  maskedHint = '',
  markedClear = false,
  isEditing = false,
  value = '',
  placeholder = '',
  showSecret = false,
  onToggleShow = null,
  onStartEdit,
  onCancelEdit,
  onMarkClear,
  onUndoClear,
  onChange
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
          <span>{label}</span>
          {subtitle && !hasSaved && (
            <span className="text-[#475569] dark:text-slate-400 font-normal">{subtitle}</span>
          )}
        </label>
        {(!hasSaved || isEditing) && onToggleShow && (
          <button
            type="button"
            onClick={onToggleShow}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white inline-flex items-center gap-0.5 shrink-0"
          >
            {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />} {showSecret ? 'Ẩn' : 'Hiện'}
          </button>
        )}
      </div>

      {hasSaved && !markedClear && !isEditing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-emerald-100/80 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40">
          <div className="flex items-center gap-1.5 min-w-0">
            <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
            <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-200 whitespace-nowrap">
              Đã lưu:
            </span>
            <code className="text-xs font-mono font-bold text-emerald-950 dark:text-white truncate">
              {maskedHint || '••••••••'}
            </code>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStartEdit}
              className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-500/40 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50"
            >
              Đổi khóa
            </button>
            <button
              type="button"
              onClick={onMarkClear}
              className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline"
            >
              Xóa
            </button>
          </div>
        </div>
      ) : markedClear ? (
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-amber-100/80 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-xs font-bold text-amber-900 dark:text-amber-200">
          <span>Sẽ xóa khóa này khi bấm Lưu</span>
          <button type="button" onClick={onUndoClear} className="text-[#007A7A] dark:text-[#1EE1D6] hover:underline">
            Hoàn tác
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <input
            type={showSecret ? 'text' : 'password'}
            autoComplete="new-password"
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            className="flex-1 min-w-0 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono placeholder:font-sans placeholder:text-slate-400"
          />
          {hasSaved && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="shrink-0 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Hủy
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const BANK_BRIDGE_SAMPLES = {
  MB: {
    label: 'Mẫu MB Bank',
    packageName: 'com.mbmobile',
    text: 'TK 0680123456789|GD: +50,000VND 16/12/26 07:30 |SD: 12,350,000VND|ND: MKN8F2A9C HOC VIEN CHUYEN KHOAN'
  },
  VCB: {
    label: 'Mẫu Vietcombank',
    packageName: 'com.VCB',
    text: 'Số dư TK VCB 1012345678 +50,000 VND lúc 16-12-2026 07:30:15. Số dư 5,450,000 VND. Ref MBVCB.7812345678.012345.MKN8F2A9C.CT tu NGUYEN VAN A'
  },
  STB: {
    label: 'Mẫu Sacombank',
    packageName: 'com.sacombank.pay',
    text: 'Sacombank: TK 060123456789 +50,000 VND luc 16/12/2026 07:30. So du kha dung: 3,200,000 VND. ND: MKN8F2A9C NGUYEN VAN A'
  }
};

function generateClientBridgeSecret() {
  const bytes = new Uint8Array(18);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `aieo_bk_${hex}`;
}

function buildSacombankAppsScriptSnippet(bridgeUrl, secretPlaceholder) {
  return `// Dán vào https://script.google.com (đăng nhập bằng Gmail nhận email Sacombank)
// Sau đó vào mục Triggers (Đồng hồ bên trái) -> Thêm Trigger chạy syncBankEmails mỗi 1 phút.
const BRIDGE_URL = ${JSON.stringify(bridgeUrl)};
const BRIDGE_SECRET = ${JSON.stringify(secretPlaceholder)};

function syncBankEmails() {
  const threads = GmailApp.search('from:(sacombank.com OR sacombank.com.vn OR mbbank.com.vn OR vietcombank.com.vn) is:unread newer_than:1d', 0, 10);
  for (const thread of threads) {
    for (const msg of thread.getMessages()) {
      if (!msg.isUnread()) continue;
      const res = UrlFetchApp.fetch(BRIDGE_URL, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + BRIDGE_SECRET },
        muteHttpExceptions: true,
        payload: JSON.stringify({
          source: 'gmail',
          from: msg.getFrom(),
          subject: msg.getSubject(),
          body: msg.getPlainBody() || msg.getBody(),
          messageId: msg.getId()
        })
      });
      if (res.getResponseCode() === 200) {
        msg.markRead();
      }
    }
  }
}`;
}

function bridgeLogStatusBadge(status = '') {
  switch (status) {
    case 'unlocked':
      return { label: 'Đã mở khóa', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' };
    case 'donate_matched':
      return { label: 'Ủng hộ tự động', cls: 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200' };
    case 'duplicate':
      return { label: 'Trùng lặp', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' };
    case 'insufficient_amount':
      return { label: 'Thiếu tiền', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' };
    case 'no_pending_order':
      return { label: 'Không khớp đơn', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200' };
    case 'outgoing_transfer':
      return { label: 'Bỏ qua (tiền ra)', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
    case 'untrusted_source':
      return { label: 'Chặn nguồn lạ', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200' };
    default:
      return { label: status || 'Bỏ qua', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' };
  }
}

export default function PaymentConfigModal({
  isOpen,
  paymentConfig = null,
  onClose,
  onSaved = null,
  showToast
}) {
  const [draft, setDraft] = useState(() => normalizePaymentConfig(paymentConfig || {}));
  const [payosClientId, setPayosClientId] = useState('');
  const [secretsForm, setSecretsForm] = useState({
    bankBridgeSecret: '',
    sepayApiKey: '',
    payosApiKey: '',
    payosChecksumKey: ''
  });
  const [clearSecrets, setClearSecrets] = useState({
    bankBridgeSecret: false,
    sepayApiKey: false,
    payosApiKey: false,
    payosChecksumKey: false
  });
  const [editingSecrets, setEditingSecrets] = useState({
    bankBridgeSecret: false,
    sepayApiKey: false,
    payosApiKey: false,
    payosChecksumKey: false
  });
  const [flags, setFlags] = useState({
    hasBankBridgeSecret: Boolean(paymentConfig?.hasBankBridgeSecret),
    bankBridgeSecretMasked: '',
    hasSepayApiKey: Boolean(paymentConfig?.hasSepayApiKey),
    sepayApiKeyMasked: '',
    hasPayosClientId: Boolean(paymentConfig?.hasPayosClientId),
    hasPayosApiKey: Boolean(paymentConfig?.hasPayosApiKey),
    payosApiKeyMasked: '',
    hasPayosChecksumKey: Boolean(paymentConfig?.hasPayosChecksumKey),
    payosChecksumKeyMasked: '',
    hasPayosFull: Boolean(paymentConfig?.hasPayosFull),
    autoVerifyEnabled: Boolean(paymentConfig?.autoVerifyEnabled)
  });
  const [showSecrets, setShowSecrets] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedFieldKey, setCopiedFieldKey] = useState('');
  const [showBridgeGuide, setShowBridgeGuide] = useState(false);
  const [bridgeGuideTab, setBridgeGuideTab] = useState('android');
  const [showBridgeTester, setShowBridgeTester] = useState(false);
  const [testAlertText, setTestAlertText] = useState(BANK_BRIDGE_SAMPLES.MB.text);
  const [testAlertPkg, setTestAlertPkg] = useState(BANK_BRIDGE_SAMPLES.MB.packageName);
  const [testingBridge, setTestingBridge] = useState(false);
  const [bridgeTestResult, setBridgeTestResult] = useState(null);
  const [bridgeLogs, setBridgeLogs] = useState([]);
  const [loadingBridgeLogs, setLoadingBridgeLogs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingPayos, setTestingPayos] = useState(false);
  const [payosTestResult, setPayosTestResult] = useState(null);
  const [error, setError] = useState('');

  const applyServerConfigToState = c => {
    if (!c) return;
    setDraft(normalizePaymentConfig(c));
    setPayosClientId(String(c.payosClientId || ''));
    setFlags({
      hasBankBridgeSecret: Boolean(c.hasBankBridgeSecret),
      bankBridgeSecretMasked: String(c.bankBridgeSecretMasked || ''),
      hasSepayApiKey: Boolean(c.hasSepayApiKey),
      sepayApiKeyMasked: String(c.sepayApiKeyMasked || ''),
      hasPayosClientId: Boolean(c.hasPayosClientId),
      hasPayosApiKey: Boolean(c.hasPayosApiKey),
      payosApiKeyMasked: String(c.payosApiKeyMasked || ''),
      hasPayosChecksumKey: Boolean(c.hasPayosChecksumKey),
      payosChecksumKeyMasked: String(c.payosChecksumKeyMasked || ''),
      hasPayosFull: Boolean(c.hasPayosFull),
      autoVerifyEnabled: Boolean(c.autoVerifyEnabled)
    });
    setSecretsForm({ bankBridgeSecret: '', sepayApiKey: '', payosApiKey: '', payosChecksumKey: '' });
    setClearSecrets({ bankBridgeSecret: false, sepayApiKey: false, payosApiKey: false, payosChecksumKey: false });
    setEditingSecrets({ bankBridgeSecret: false, sepayApiKey: false, payosApiKey: false, payosChecksumKey: false });
  };

  const fetchBridgeLogs = async () => {
    setLoadingBridgeLogs(true);
    try {
      const r = await fetch('/api/sync/payment/bank-bridge-logs', { cache: 'no-store' });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data?.ok && Array.isArray(data.logs)) {
        setBridgeLogs(data.logs);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingBridgeLogs(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    setPayosTestResult(null);
    setBridgeTestResult(null);
    fetch('/api/sync/payment/config', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (cancelled || !data?.ok || !data.config) return;
        applyServerConfigToState(data.config);
      })
      .catch(() => {});
    fetch('/api/sync/payment/bank-bridge-logs', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (cancelled || !data?.ok || !Array.isArray(data.logs)) return;
        setBridgeLogs(data.logs);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const originBase =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://luyenthiieltsnhatrang.up.railway.app';
  const webhookUrl = `${originBase}/api/sync/payment/webhook`;
  const bankBridgeUrl = `${originBase}/api/sync/payment/bank-bridge`;

  const copySnippet = (key, text, toastMsg) => {
    navigator.clipboard?.writeText(text);
    setCopiedFieldKey(key);
    showToast?.(toastMsg || 'Đã sao chép!');
    setTimeout(() => {
      setCopiedFieldKey(prev => (prev === key ? '' : prev));
    }, 1800);
  };

  const handleGenerateBridgeSecret = () => {
    const fresh = generateClientBridgeSecret();
    setShowSecrets(true);
    setClearSecrets(p => ({ ...p, bankBridgeSecret: false }));
    setEditingSecrets(p => ({ ...p, bankBridgeSecret: true }));
    setSecretsForm(p => ({ ...p, bankBridgeSecret: fresh }));
    copySnippet('bridge_secret_gen', fresh, 'Đã tạo & sao chép khóa Bank Bridge mới! Nhớ bấm Lưu ở cuối.');
  };

  const handleTestBankBridge = async () => {
    if (testingBridge) return;
    setTestingBridge(true);
    setBridgeTestResult(null);
    try {
      const res = await fetch('/api/sync/payment/test-bank-bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageName: testAlertPkg,
          text: testAlertText,
          source: 'manual_test'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setBridgeTestResult({ ok: false, error: data?.error || 'Kiểm tra thất bại.' });
      } else {
        setBridgeTestResult({ ok: true, parsed: data.parsed, matchPreview: data.matchPreview });
      }
    } catch (err) {
      setBridgeTestResult({ ok: false, error: err?.message || 'Lỗi kết nối máy chủ.' });
    } finally {
      setTestingBridge(false);
    }
  };

  const handleClearBridgeLogs = async () => {
    try {
      const r = await fetch('/api/sync/payment/bank-bridge-logs', { method: 'DELETE' });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data?.ok) {
        setBridgeLogs([]);
        showToast?.('Đã xóa nhật ký Bank Bridge.');
      }
    } catch {
      // ignore
    }
  };

  const handleBankChange = nextCode => {
    const found = VIETQR_BANK_OPTIONS.find(b => b.code === nextCode);
    setDraft(prev => ({
      ...prev,
      bankCode: nextCode,
      bankName: found ? found.name : prev.bankName
    }));
  };

  const handleUploadQrFile = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rawUrl = await readImageFileAsDataUrl(file);
      const compactUrl = await compressQrImagePreserveFullFrame(rawUrl);
      setDraft(prev => ({ ...prev, customQrUrl: compactUrl }));
      showToast?.('Đã nạp ảnh QR thành công! Nhớ bấm Lưu Cấu Hình QR.');
    } catch (err) {
      showToast?.(err?.message || 'Không thể đọc ảnh QR.', 'error');
    }
  };

  const persistConfigToServer = async () => {
    const normalized = normalizePaymentConfig(draft);
    const res = await fetch('/api/sync/payment/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentConfig: normalized,
        bankBridgeSecret: secretsForm.bankBridgeSecret.trim(),
        sepayApiKey: secretsForm.sepayApiKey.trim(),
        payosClientId: payosClientId.trim(),
        payosApiKey: secretsForm.payosApiKey.trim(),
        payosChecksumKey: secretsForm.payosChecksumKey.trim(),
        clearBankBridgeSecret: clearSecrets.bankBridgeSecret && !secretsForm.bankBridgeSecret.trim(),
        clearSepayApiKey: clearSecrets.sepayApiKey && !secretsForm.sepayApiKey.trim(),
        clearPayosClientId: !payosClientId.trim() && flags.hasPayosClientId,
        clearPayosApiKey: clearSecrets.payosApiKey && !secretsForm.payosApiKey.trim(),
        clearPayosChecksumKey: clearSecrets.payosChecksumKey && !secretsForm.payosChecksumKey.trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data?.error || 'Không thể lưu cấu hình thanh toán.');
    }
    applyServerConfigToState(data.config);
    onSaved?.(data.config);
    return data.config;
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (saving || testingPayos) return;
    setError('');
    setSaving(true);
    try {
      await persistConfigToServer();
      showToast?.('Đã lưu bảng giá, QR & cấu hình Webhook Quản Trị!');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Lỗi kết nối tới máy chủ.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestPayosConnection = async () => {
    if (saving || testingPayos) return;
    setError('');
    setPayosTestResult(null);
    setTestingPayos(true);
    try {
      await persistConfigToServer();
      const res = await fetch('/api/sync/payment/test-payos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setPayosTestResult({ ok: false, message: data?.error || 'Kiểm tra PayOS thất bại.' });
      } else {
        setPayosTestResult({ ok: true, message: data?.message || 'Kết nối PayOS & Webhook thành công!' });
        showToast?.('Đã lưu & kích hoạt Webhook PayOS thành công!');
      }
    } catch (err) {
      setPayosTestResult({ ok: false, message: err?.message || 'Không thể kiểm tra kết nối PayOS.' });
    } finally {
      setTestingPayos(false);
    }
  };

  const effectivePayosChecksum = Boolean(
    secretsForm.payosChecksumKey.trim() || (flags.hasPayosChecksumKey && !clearSecrets.payosChecksumKey)
  );
  const effectivePayosFull = Boolean(
    payosClientId.trim() &&
    (secretsForm.payosApiKey.trim() || (flags.hasPayosApiKey && !clearSecrets.payosApiKey)) &&
    effectivePayosChecksum
  );
  const payosPartiallyFilled = Boolean(
    (payosClientId.trim() || secretsForm.payosApiKey.trim() || secretsForm.payosChecksumKey.trim() || flags.hasPayosChecksumKey || flags.hasPayosApiKey) &&
    !effectivePayosFull
  );
  const effectiveBankBridgeActive = Boolean(
    secretsForm.bankBridgeSecret.trim() ||
    (flags.hasBankBridgeSecret && !clearSecrets.bankBridgeSecret)
  );
  const effectiveSepayActive = Boolean(
    secretsForm.sepayApiKey.trim() ||
    (flags.hasSepayApiKey && !clearSecrets.sepayApiKey)
  );
  const effectiveGateway = resolvePaymentGatewayMode(draft, {
    hasBankBridgeSecret: effectiveBankBridgeActive,
    hasSepayApiKey: effectiveSepayActive,
    hasPayosFull: effectivePayosFull,
    hasPayosChecksumKey: effectivePayosChecksum
  });
  const effectiveAutoVerify = effectiveGateway.autoVerifyEnabled;
  const activeGatewaySummaryText =
    effectiveGateway.activeGateway === 'direct_bridge'
      ? 'Cổng cá nhân trực tiếp (VietQR + Bank Bridge 0đ • không qua trung gian)'
      : effectiveGateway.activeGateway === 'direct_sepay'
      ? 'Cổng cá nhân trực tiếp (VietQR + SePay)'
      : effectiveGateway.activeGateway === 'direct_manual'
      ? 'VietQR tài khoản cá nhân trực tiếp (duyệt tay / chưa bật Bank Bridge)'
      : effectiveGateway.activeGateway === 'payos'
      ? 'Cổng trung gian PayOS'
      : 'Chưa cấu hình tài khoản nhận tiền';
  const activeBridgeSecretPreview = secretsForm.bankBridgeSecret.trim() || '<DAN_KHOA_BANK_BRIDGE_CUA_BAN>';
  const macrodroidJsonSnippet = JSON.stringify(
    {
      packageName: '{not_app_package}',
      title: '{not_title}',
      text: '{notification}',
      bigText: '{not_text_big}',
      source: 'android_ott'
    },
    null,
    2
  );
  const appsScriptSnippet = buildSacombankAppsScriptSnippet(bankBridgeUrl, activeBridgeSecretPreview);

  return (
    <div
      className="apple-backdrop-enter fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-config-title"
      onClick={onClose}
    >
      <div
        className="apple-modal-sheet bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#1EE1D6]" />
            <div>
              <h3 id="payment-config-title" className="text-sm sm:text-base font-extrabold">
                Quản Trị Giá Tiền, VietQR &amp; Tự Động Mở Khóa (VIP {formatVndCurrency(draft.aieoVipPrice ?? AIEO_VIP_PRICE_VND)})
              </h3>
              <p className="text-xs text-slate-300">
                Chỉ Quản Trị Hệ Thống mới có quyền sửa bảng giá, tài khoản nhận tiền &amp; hỗ trợ giao dịch (SĐT/Zalo: {ADMIN_PAYMENT_CONTACT.phoneRaw}).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ngân hàng (VietQR tự động)
                </label>
                <select
                  value={draft.bankCode}
                  onChange={e => handleBankChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold"
                >
                  <option value="">-- Chọn ngân hàng --</option>
                  {VIETQR_BANK_OPTIONS.map(bank => (
                    <option key={bank.code} value={bank.code}>
                      {bank.name} ({bank.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Số tài khoản nhận tiền
                  </label>
                  <input
                    type="text"
                    value={draft.accountNumber}
                    onChange={e => setDraft(prev => ({ ...prev, accountNumber: e.target.value.replace(/\s+/g, '') }))}
                    placeholder="vd: 0367073526"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tên chủ tài khoản
                  </label>
                  <input
                    type="text"
                    value={draft.accountName}
                    onChange={e => setDraft(prev => ({ ...prev, accountName: e.target.value }))}
                    placeholder="vd: NGUYEN HOANG TUAN"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs uppercase"
                  />
                </div>
              </div>

              {/* Editable Prices for 1-Month Memberships & VIP Paid Titles */}
              <div className="p-3.5 rounded-2xl bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-500/35 space-y-2.5">
                <p className="text-xs font-extrabold text-red-900 dark:text-red-200 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  Bảng Chi Phí Test, Combo Thực Chiến &amp; Gói IELTS VIP
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      📝 Chi Phí 1 Đề Thực Chiến
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.defaultExamPriceVnd ?? DEFAULT_EXAM_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        defaultExamPriceVnd: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      🎓 Mock Test Định Kỳ (3T)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.periodicMockPrice ?? PERIODIC_MOCK_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        periodicMockPrice: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      👑 Gói IELTS VIP (1 Tháng)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.aieoVipPrice ?? AIEO_VIP_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        aieoVipPrice: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      📦 Combo 3 Đề Thực Chiến
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.realExamCombo3Price ?? REAL_EXAM_COMBO_3_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        realExamCombo3Price: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      📦 Combo 5 Đề Thực Chiến
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.realExamCombo5Price ?? REAL_EXAM_COMBO_5_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        realExamCombo5Price: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      📦 Combo 8 Đề Thực Chiến
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.realExamCombo8Price ?? REAL_EXAM_COMBO_8_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        realExamCombo8Price: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      📦 Combo 10 Đề Thực Chiến
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.realExamCombo10Price ?? REAL_EXAM_COMBO_10_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        realExamCombo10Price: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      🎫 Vé Tạo 1 Phòng Đấu Riêng
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step={1000}
                      value={draft.friendRoomTicketPrice ?? FRIEND_ROOM_TICKET_PRICE_VND}
                      onChange={e => setDraft(prev => ({
                        ...prev,
                        friendRoomTicketPrice: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0)
                      }))}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 space-y-2.5">
                <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Bảng Giá Danh Hiệu VIP (VNĐ) - Gói 1 Tháng
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PAID_SHOP_TITLES.map(t => (
                    <div key={t.id}>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5 truncate">
                        {t.icon} {t.label}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000000}
                        step={1000}
                        value={draft.paidTitlePrices?.[t.id] ?? t.defaultPriceVnd}
                        onChange={e => {
                          const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0);
                          setDraft(prev => ({
                            ...prev,
                            paidTitlePrices: {
                              ...(prev.paidTitlePrices || {}),
                              [t.id]: val
                            }
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Hoặc tải sẵn ảnh QR Ngân hàng / MoMo (tùy chọn)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer hover:opacity-90 transition">
                    <Upload className="w-3.5 h-3.5" /> Chọn ảnh QR Thanh Toán
                    <input type="file" accept="image/*" className="hidden" onChange={handleUploadQrFile} />
                  </label>
                  {draft.customQrUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, customQrUrl: '' }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold"
                    >
                      <Trash2 className="w-3 h-3" /> Dùng VietQR tự động
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" /> Ảnh QR Ủng Hộ (Trang Cá Nhân Admin)
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const rawUrl = await readImageFileAsDataUrl(file);
                          const compactUrl = await compressQrImagePreserveFullFrame(rawUrl);
                          setDraft(prev => ({ ...prev, donateQrUrl: compactUrl }));
                          showToast?.('Đã nạp ảnh QR Ủng Hộ riêng cho trang cá nhân Admin!');
                        } catch (err) {
                          showToast?.(err?.message || 'Không thể đọc ảnh QR.', 'error');
                        }
                      }}
                    />
                  </label>
                  {draft.donateQrUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, donateQrUrl: '' }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold"
                    >
                      <Trash2 className="w-3 h-3" /> Gỡ QR Ủng Hộ riêng
                    </button>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Lời nhắn Donate hiển thị trên mã QR (tùy chọn)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    placeholder="Donate để ủng hộ Tuấn chi phí duy trì trang web & server..."
                    value={draft.donateMessage || ''}
                    onChange={e => setDraft(prev => ({ ...prev, donateMessage: e.target.value }))}
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
              </div>

              {/* Automatic Webhook Verification Section */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/35 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <Webhook className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Tự Động Duyệt Quét QR (Ưu Tiên Cổng Cá Nhân 0đ)
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                    effectiveAutoVerify
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
                  }`}>
                    {effectiveAutoVerify ? 'Đang bật Tự Động' : 'Duyệt Tay'}
                  </span>
                </div>

                {/* Gateway Priority Selector */}
                <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200/90 dark:border-slate-700 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                      Thứ tự ưu tiên cổng thanh toán cho học sinh
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 text-[11px] font-extrabold">
                      Đang chạy: {activeGatewaySummaryText}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, preferredGateway: 'direct' }))}
                      className={`px-2.5 py-2 rounded-lg border text-left transition ${
                        draft.preferredGateway !== 'payos'
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-900 dark:text-teal-100 ring-1 ring-teal-500/40'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center justify-between gap-1">
                        <span>1. Cổng cá nhân trực tiếp</span>
                        {draft.preferredGateway !== 'payos' && <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Mặc định • VietQR STK cá nhân + Bank Bridge 0đ (không qua PayOS).
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, preferredGateway: 'payos' }))}
                      className={`px-2.5 py-2 rounded-lg border text-left transition ${
                        draft.preferredGateway === 'payos'
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-100 ring-1 ring-amber-500/40'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center justify-between gap-1">
                        <span>2. Ưu tiên PayOS</span>
                        {draft.preferredGateway === 'payos' && <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Chỉ dùng khi muốn tạo QR động qua cổng trung gian PayOS.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Self-Hosted Bank Bridge Card (No SePay / No PayOS needed!) */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900/90 border-2 border-teal-400/80 dark:border-teal-500/50 space-y-2.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      1. Tự Động Trực Tiếp — Không Cần SePay (MB · VCB · Sacombank)
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 text-xs font-black">
                      {effectiveBankBridgeActive ? '✓ Đang bật • 0đ' : '0đ • Tự chủ'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Nhận trực tiếp biến động số dư từ app <b>MB Bank</b>, <b>Vietcombank</b> hoặc <b>Sacombank</b> rồi mở khóa đơn tự động trong 2–5 giây, không giới hạn số giao dịch và không qua bên trung gian.
                  </p>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Bridge Endpoint URL (POST)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={bankBridgeUrl}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => copySnippet('bridge_url', bankBridgeUrl, 'Đã sao chép Bridge URL!')}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        {copiedFieldKey === 'bridge_url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedFieldKey === 'bridge_url' ? 'Đã chép' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <SecretKeySlot
                      label="Bank Bridge Secret Key"
                      subtitle="(tự tạo khóa bí mật để điện thoại gửi tin lên)"
                      hasSaved={flags.hasBankBridgeSecret}
                      maskedHint={flags.bankBridgeSecretMasked}
                      markedClear={clearSecrets.bankBridgeSecret}
                      isEditing={editingSecrets.bankBridgeSecret}
                      value={secretsForm.bankBridgeSecret}
                      placeholder="Bấm 'Tạo khóa mới' hoặc tự nhập chuỗi bí mật (>= 16 ký tự)..."
                      showSecret={showSecrets}
                      onToggleShow={() => setShowSecrets(v => !v)}
                      onStartEdit={() => setEditingSecrets(p => ({ ...p, bankBridgeSecret: true }))}
                      onCancelEdit={() => {
                        setEditingSecrets(p => ({ ...p, bankBridgeSecret: false }));
                        setSecretsForm(p => ({ ...p, bankBridgeSecret: '' }));
                      }}
                      onMarkClear={() => setClearSecrets(p => ({ ...p, bankBridgeSecret: true }))}
                      onUndoClear={() => setClearSecrets(p => ({ ...p, bankBridgeSecret: false }))}
                      onChange={v => {
                        setSecretsForm(p => ({ ...p, bankBridgeSecret: v }));
                        if (v.trim()) setClearSecrets(p => ({ ...p, bankBridgeSecret: false }));
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGenerateBridgeSecret}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3 h-3" /> Tạo khóa ngẫu nhiên
                      </button>
                      {secretsForm.bankBridgeSecret.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            copySnippet(
                              'bridge_secret_cur',
                              secretsForm.bankBridgeSecret.trim(),
                              'Đã sao chép Bank Bridge Secret!'
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1"
                        >
                          {copiedFieldKey === 'bridge_secret_cur' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          Copy khóa vừa tạo
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Collapsible 2-minute setup guide */}
                  <div className="pt-1 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBridgeGuide(v => !v)}
                        className="text-xs font-extrabold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                      >
                        {showBridgeGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        Hướng dẫn cài đặt 2 phút (Android / iPhone / Email)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowBridgeTester(v => {
                            const next = !v;
                            if (next) fetchBridgeLogs();
                            return next;
                          });
                        }}
                        className="text-xs font-extrabold text-slate-700 dark:text-slate-300 hover:underline inline-flex items-center gap-1 ml-auto"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        Kiểm tra đọc tin &amp; Nhật ký ({bridgeLogs.length})
                      </button>
                    </div>

                    {showBridgeGuide && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { id: 'android', label: 'Android OTT (0đ • Khuyên dùng)' },
                            { id: 'iphone', label: 'iPhone Phím tắt SMS' },
                            { id: 'gmail', label: 'Email (Apps Script)' }
                          ].map(tab => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setBridgeGuideTab(tab.id)}
                              className={`px-2 py-1 rounded-lg text-xs font-bold transition ${
                                bridgeGuideTab === tab.id
                                  ? 'bg-teal-700 text-white'
                                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        {bridgeGuideTab === 'android' && (
                          <div className="space-y-1.5 leading-relaxed">
                            <p>
                              <b>Bước 1:</b> Bật thông báo biến động số dư OTT miễn phí trong app <b>MBBank</b> (<code>com.mbmobile</code>), <b>VCB Digibank</b> (<code>com.VCB</code>), hoặc <b>Sacombank Pay / mBanking</b> (<code>com.sacombank.pay</code> / <code>com.sacombank.mobilebanking</code>).
                            </p>
                            <p>
                              <b>Bước 2:</b> Cài <b>MacroDroid</b> trên CH Play → Tạo Macro mới:
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5">
                              <li><b>Trigger (Kích hoạt):</b> Thiết bị → <i>Thông báo đã nhận</i> → chọn đúng app ngân hàng (MB / VCB / Sacombank).</li>
                              <li><b>Action (Hành động):</b> Web → <i>HTTP Request</i> → Phương thức <b>POST</b> → dán <b>Bridge Endpoint URL</b>.</li>
                              <li>
                                <b>Header:</b> tên <code>Authorization</code>, giá trị <code>Bearer {activeBridgeSecretPreview}</code>{' '}
                                <button
                                  type="button"
                                  onClick={() =>
                                    copySnippet(
                                      'auth_hdr',
                                      `Bearer ${activeBridgeSecretPreview}`,
                                      'Đã sao chép giá trị Header Authorization!'
                                    )
                                  }
                                  className="text-teal-700 dark:text-teal-300 font-bold underline"
                                >
                                  Copy
                                </button>
                              </li>
                              <li><b>Body (Content-Type: application/json hoặc Form URL-encoded):</b></li>
                            </ul>
                            <div className="relative">
                              <pre className="p-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto">
                                {macrodroidJsonSnippet}
                              </pre>
                              <button
                                type="button"
                                onClick={() => copySnippet('md_json', macrodroidJsonSnippet, 'Đã sao chép JSON cho MacroDroid!')}
                                className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold"
                              >
                                {copiedFieldKey === 'md_json' ? 'Đã chép' : 'Copy JSON'}
                              </button>
                            </div>
                          </div>
                        )}

                        {bridgeGuideTab === 'iphone' && (
                          <div className="space-y-1.5 leading-relaxed">
                            <p>Dùng cho iPhone có bật SMS Banking của <b>MBBANK</b>, <b>VIETCOMBANK</b> hoặc <b>SACOMBANK</b>:</p>
                            <ol className="list-decimal pl-4 space-y-0.5">
                              <li>Mở app <b>Phím tắt (Shortcuts)</b> → tab <b>Tự động hóa</b> → dấu <b>+</b> → chọn <b>Tin nhắn</b>.</li>
                              <li>Mục <b>Người gửi</b>: chọn đầu số ngân hàng (<code>MBBANK</code> / <code>VIETCOMBANK</code> / <code>SACOMBANK</code>), bật <b>Chạy ngay lập tức</b>.</li>
                              <li>Thêm tác vụ <b>Lấy nội dung của URL</b> → dán <b>Bridge Endpoint URL</b> → Phương thức <b>POST</b>.</li>
                              <li>Thêm Header: <code>X-Bridge-Secret</code> = khóa bí mật ở trên.</li>
                              <li>Body JSON gồm 3 trường: <code>source</code> = <code>sms</code>, <code>sender</code> = <code>MBBANK</code> (hoặc <code>VIETCOMBANK</code> / <code>SACOMBANK</code>), <code>text</code> = biến <i>Nội dung tin nhắn</i>.</li>
                            </ol>
                          </div>
                        )}

                        {bridgeGuideTab === 'gmail' && (
                          <div className="space-y-1.5 leading-relaxed">
                            <p>Nếu bật thông báo biến động qua Email (như <b>Sacombank Alert</b>), không cần treo điện thoại — chạy trực tiếp trên Gmail bằng Google Apps Script miễn phí:</p>
                            <div className="relative">
                              <pre className="p-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-44">
                                {appsScriptSnippet}
                              </pre>
                              <button
                                type="button"
                                onClick={() => copySnippet('apps_script', appsScriptSnippet, 'Đã sao chép Google Apps Script!')}
                                className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold"
                              >
                                {copiedFieldKey === 'apps_script' ? 'Đã chép' : 'Copy Script'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {showBridgeTester && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {Object.entries(BANK_BRIDGE_SAMPLES).map(([code, sample]) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                setTestAlertPkg(sample.packageName);
                                setTestAlertText(sample.text);
                                setBridgeTestResult(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-200"
                            >
                              {sample.label}
                            </button>
                          ))}
                        </div>

                        <textarea
                          rows={3}
                          value={testAlertText}
                          onChange={e => setTestAlertText(e.target.value)}
                          placeholder="Dán 1 tin nhắn biến động số dư thật của MB / VCB / Sacombank để thử tách số tiền & mã đơn..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={testingBridge || !testAlertText.trim()}
                            onClick={handleTestBankBridge}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <RefreshCw className={`w-3 h-3 ${testingBridge ? 'animate-spin' : ''}`} />
                            {testingBridge ? 'Đang phân tích...' : 'Kiểm tra đọc tin (Dry-run)'}
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={loadingBridgeLogs}
                              onClick={fetchBridgeLogs}
                              className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                            >
                              <RefreshCw className={`w-3 h-3 ${loadingBridgeLogs ? 'animate-spin' : ''}`} />
                              Tải lại nhật ký
                            </button>
                            {bridgeLogs.length > 0 && (
                              <button
                                type="button"
                                onClick={handleClearBridgeLogs}
                                className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline"
                              >
                                Xóa log
                              </button>
                            )}
                          </div>
                        </div>

                        {bridgeTestResult && (
                          <div
                            className={`p-2 rounded-lg border text-xs ${
                              bridgeTestResult.ok && bridgeTestResult.parsed?.ok
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {!bridgeTestResult.ok ? (
                              <p className="font-bold">{bridgeTestResult.error}</p>
                            ) : bridgeTestResult.parsed?.ok ? (
                              <div className="space-y-0.5">
                                <p className="font-extrabold">
                                  ✓ Đọc thành công: {bridgeTestResult.parsed.bankName} · +{formatVndCurrency(bridgeTestResult.parsed.amount)}
                                </p>
                                <p>
                                  Mã đơn phát hiện: <b>{bridgeTestResult.parsed.orderCodes?.join(', ') || '(không có mã MKN)'}</b>
                                  {bridgeTestResult.parsed.accountNumber ? ` · TK: ${bridgeTestResult.parsed.accountNumber}` : ''}
                                </p>
                                {bridgeTestResult.matchPreview?.kind === 'order' && (
                                  <p className="font-bold text-emerald-700 dark:text-emerald-300">
                                    → Khớp đơn đang chờ {bridgeTestResult.matchPreview.orderCode} (@{bridgeTestResult.matchPreview.username})
                                    {bridgeTestResult.matchPreview.sufficient ? ' — ĐỦ TIỀN MỞ KHÓA!' : ' — CHƯA ĐỦ TIỀN!'}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className="font-bold">
                                Bỏ qua ({bridgeTestResult.parsed?.reason}): {bridgeTestResult.parsed?.detail}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Nhật ký nhận gần đây từ điện thoại / Email ({bridgeLogs.length})
                          </p>
                          {bridgeLogs.length === 0 ? (
                            <p className="text-slate-500 dark:text-slate-400 italic">
                              Chưa nhận tín hiệu nào. Sau khi cài MacroDroid / Phím tắt và chuyển thử 2.000đ, bản ghi sẽ hiện ngay tại đây.
                            </p>
                          ) : (
                            <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                              {bridgeLogs.slice(0, 10).map(log => {
                                const badge = bridgeLogStatusBadge(log.status);
                                return (
                                  <div
                                    key={log.id}
                                    className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-0.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${badge.cls}`}>
                                        {badge.label}
                                      </span>
                                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                        {log.bankName || log.bank || 'Bank'}
                                        {log.amount > 0 ? ` · +${formatVndCurrency(log.amount)}` : ''}
                                      </span>
                                      <span className="text-[11px] text-slate-400 ml-auto">
                                        {new Date(log.at).toLocaleTimeString('vi-VN')}
                                      </span>
                                    </div>
                                    {log.detail && (
                                      <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">{log.detail}</p>
                                    )}
                                    {log.rawPreview && (
                                      <p className="text-[11px] text-slate-400 font-mono truncate">{log.rawPreview}</p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Webhook URL (chỉ dùng nếu vẫn nối qua PayOS / SePay)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={webhookUrl}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(webhookUrl);
                        setCopiedWebhook(true);
                        showToast?.('Đã sao chép Webhook URL!');
                        setTimeout(() => setCopiedWebhook(false), 1800);
                      }}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedWebhook ? 'Đã chép' : 'Copy'}
                    </button>
                  </div>
                </div>

                {/* PayOS Card (requires all 3: Client ID + API Key + Checksum Key) */}
                <div className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-emerald-200/80 dark:border-slate-700 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                      2. Cổng PayOS dự phòng (dán đủ 3 mã từ Thông tin tích hợp)
                    </span>
                    {effectivePayosFull && (
                      <span className={`px-1.5 py-0.5 rounded text-xs font-black ${
                        effectiveGateway.usePayos
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>
                        {effectiveGateway.usePayos
                          ? '✓ Đang dùng PayOS'
                          : '✓ Đủ 3 mã (Dự phòng — Cổng cá nhân đang ưu tiên)'}
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      PayOS Client ID
                    </label>
                    <input
                      type="text"
                      value={payosClientId}
                      onChange={e => setPayosClientId(e.target.value)}
                      placeholder="vd: 0afb7d7c-2804-42ba-..."
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono placeholder:font-sans placeholder:text-slate-400"
                    />
                  </div>

                  <SecretKeySlot
                    label="PayOS Api Key"
                    hasSaved={flags.hasPayosApiKey}
                    maskedHint={flags.payosApiKeyMasked}
                    markedClear={clearSecrets.payosApiKey}
                    isEditing={editingSecrets.payosApiKey}
                    value={secretsForm.payosApiKey}
                    placeholder="Dán Api Key từ my.payos.vn..."
                    showSecret={showSecrets}
                    onToggleShow={() => setShowSecrets(v => !v)}
                    onStartEdit={() => setEditingSecrets(p => ({ ...p, payosApiKey: true }))}
                    onCancelEdit={() => {
                      setEditingSecrets(p => ({ ...p, payosApiKey: false }));
                      setSecretsForm(p => ({ ...p, payosApiKey: '' }));
                    }}
                    onMarkClear={() => setClearSecrets(p => ({ ...p, payosApiKey: true }))}
                    onUndoClear={() => setClearSecrets(p => ({ ...p, payosApiKey: false }))}
                    onChange={v => {
                      setSecretsForm(p => ({ ...p, payosApiKey: v }));
                      if (v.trim()) setClearSecrets(p => ({ ...p, payosApiKey: false }));
                    }}
                  />

                  <SecretKeySlot
                    label="PayOS Checksum Key"
                    hasSaved={flags.hasPayosChecksumKey}
                    maskedHint={flags.payosChecksumKeyMasked}
                    markedClear={clearSecrets.payosChecksumKey}
                    isEditing={editingSecrets.payosChecksumKey}
                    value={secretsForm.payosChecksumKey}
                    placeholder="Dán Checksum Key từ my.payos.vn..."
                    showSecret={showSecrets}
                    onToggleShow={() => setShowSecrets(v => !v)}
                    onStartEdit={() => setEditingSecrets(p => ({ ...p, payosChecksumKey: true }))}
                    onCancelEdit={() => {
                      setEditingSecrets(p => ({ ...p, payosChecksumKey: false }));
                      setSecretsForm(p => ({ ...p, payosChecksumKey: '' }));
                    }}
                    onMarkClear={() => setClearSecrets(p => ({ ...p, payosChecksumKey: true }))}
                    onUndoClear={() => setClearSecrets(p => ({ ...p, payosChecksumKey: false }))}
                    onChange={v => {
                      setSecretsForm(p => ({ ...p, payosChecksumKey: v }));
                      if (v.trim()) setClearSecrets(p => ({ ...p, payosChecksumKey: false }));
                    }}
                  />

                  {payosPartiallyFilled && (
                    <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-1.5 leading-relaxed">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        PayOS cần <b>đủ cả 3 mã</b> (Client ID + Api Key + Checksum Key) để web tạo QR động &amp; PayOS tự bắn Webhook khi học viên quét!
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={saving || testingPayos || !effectivePayosFull}
                      onClick={handleTestPayosConnection}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3 h-3 ${testingPayos ? 'animate-spin' : ''}`} />
                      {testingPayos ? 'Đang lưu & kiểm tra...' : 'Lưu & Kích hoạt Webhook PayOS'}
                    </button>
                    {payosTestResult && (
                      <span className={`text-xs font-bold ${payosTestResult.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                        {payosTestResult.message}
                      </span>
                    )}
                  </div>
                </div>

                {/* SePay Card */}
                <div className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                  <SecretKeySlot
                    label="3. Hoặc SePay API Key"
                    subtitle="(tùy chọn • miễn phí 50 GD/tháng)"
                    hasSaved={flags.hasSepayApiKey}
                    maskedHint={flags.sepayApiKeyMasked}
                    markedClear={clearSecrets.sepayApiKey}
                    isEditing={editingSecrets.sepayApiKey}
                    value={secretsForm.sepayApiKey}
                    placeholder="Dán API Key từ SePay (chọn chứng thực API Key)..."
                    showSecret={showSecrets}
                    onToggleShow={() => setShowSecrets(v => !v)}
                    onStartEdit={() => setEditingSecrets(p => ({ ...p, sepayApiKey: true }))}
                    onCancelEdit={() => {
                      setEditingSecrets(p => ({ ...p, sepayApiKey: false }));
                      setSecretsForm(p => ({ ...p, sepayApiKey: '' }));
                    }}
                    onMarkClear={() => setClearSecrets(p => ({ ...p, sepayApiKey: true }))}
                    onUndoClear={() => setClearSecrets(p => ({ ...p, sepayApiKey: false }))}
                    onChange={v => {
                      setSecretsForm(p => ({ ...p, sepayApiKey: v }));
                      if (v.trim()) setClearSecrets(p => ({ ...p, sepayApiKey: false }));
                    }}
                  />
                </div>

                <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed flex items-start gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>Khi chưa nhập khóa, học viên vẫn quét được QR và liên hệ SĐT/Zalo Quản trị {ADMIN_PAYMENT_CONTACT.phoneRaw} để duyệt nhanh.</span>
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                Xem trước popup thanh toán học viên thấy
              </p>
              <CoverUnlockQrCard
                username="hocsinh_01"
                orderCode="MKN8F2A9C"
                paymentConfig={{
                  ...draft,
                  hasBankBridgeSecret: effectiveBankBridgeActive,
                  hasSepayApiKey: effectiveSepayActive,
                  hasPayosFull: effectivePayosFull,
                  activeGateway: effectiveGateway.activeGateway,
                  useDirectPersonalGateway: effectiveGateway.useDirectPersonal,
                  usePayosGateway: effectiveGateway.usePayos,
                  autoVerifyEnabled: effectiveAutoVerify
                }}
                isPreview={true}
                showToast={showToast}
              />
              {effectiveAutoVerify && (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 px-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Chế độ tự động 24/7 đang hoạt động!
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#007A7A] hover:bg-[#065B5B] text-white text-xs font-extrabold transition shadow flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Lưu Bảng Giá & QR'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
