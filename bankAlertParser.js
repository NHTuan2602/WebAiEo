/**
 * Self-hosted Bank Notification / SMS / Email Parser (SePay replacement).
 * Supports MB Bank (MB), Vietcombank (VCB), and Sacombank (STB).
 *
 * Security invariants:
 * - Only accepts incoming credit transactions (`direction === 'in'`).
 * - Extracts transaction sign & amount strictly BEFORE memo/content markers so
 *   attacker-controlled transfer memos can never spoof amounts or direction.
 * - Rejects untrusted Android package names, unverified SMS senders (e.g. random
 *   phone numbers), and non-bank email domains whenever source metadata is present.
 */
import crypto from 'node:crypto';

export const SUPPORTED_BRIDGE_BANKS = Object.freeze({
  MB: {
    code: 'MB',
    name: 'MB Bank',
    gateway: 'bank_bridge_mb',
    packages: [
      'com.mbmobile',
      'com.mbbank',
      'com.mbbankdigital',
      'vn.com.mbbank',
      'com.mb.mbmobile',
      'com.mbbank.biz'
    ],
    smsSenders: ['MBBANK', 'MB BANK', 'MB', 'MBB', '8136'],
    emailDomains: ['mbbank.com.vn'],
    sampleNotification:
      'TK 0680123456789|GD: +50,000VND 16/12/26 07:30 |SD: 12,350,000VND|ND: MKN8F2A9C HOC VIEN CHUYEN KHOAN'
  },
  VCB: {
    code: 'VCB',
    name: 'Vietcombank',
    gateway: 'bank_bridge_vcb',
    packages: [
      'com.vcb',
      'com.vietcombank',
      'vn.com.vietcombank',
      'com.vcb.digibank',
      'vn.com.vcb.digibank'
    ],
    smsSenders: ['VIETCOMBANK', 'VCB', 'VCB DIGIBANK', '6167'],
    emailDomains: ['vietcombank.com.vn', 'vcb.com.vn'],
    sampleNotification:
      'Số dư TK VCB 1012345678 +50,000 VND lúc 16-12-2026 07:30:15. Số dư 5,450,000 VND. Ref MBVCB.7812345678.012345.MKN8F2A9C.CT tu NGUYEN VAN A'
  },
  STB: {
    code: 'STB',
    name: 'Sacombank',
    gateway: 'bank_bridge_stb',
    packages: [
      'com.sacombank.pay',
      'com.sacombank.sacombankpay',
      'com.sacombank.ewallet',
      'com.sacombank.mobilebanking',
      'vn.com.sacombank.mbanking',
      'com.sacombank.mbanking',
      'com.stb.mbanking',
      'com.sacombank',
      'com.sacombank.mcard',
      'com.sacombank.smart'
    ],
    smsSenders: ['SACOMBANK', 'SACOMBANKPAY', 'STB', '8149'],
    emailDomains: ['sacombank.com', 'sacombank.com.vn'],
    sampleNotification:
      'Sacombank: TK 060123456789 +50,000 VND luc 16/12/2026 07:30. So du kha dung: 3,200,000 VND. ND: MKN8F2A9C NGUYEN VAN A'
  }
});

const ANDROID_SMS_APP_PACKAGES = new Set([
  'com.google.android.apps.messaging',
  'com.samsung.android.messaging',
  'com.android.mms',
  'com.miui.mms',
  'com.coloros.mms',
  'com.oplus.mms',
  'com.vivo.message',
  'com.huawei.message'
]);

const PACKAGE_TO_BANK = new Map();
const SMS_SENDER_TO_BANK = new Map();
const EMAIL_DOMAIN_TO_BANK = new Map();

for (const bank of Object.values(SUPPORTED_BRIDGE_BANKS)) {
  for (const pkg of bank.packages) {
    PACKAGE_TO_BANK.set(pkg.toLowerCase(), bank.code);
  }
  for (const sender of bank.smsSenders) {
    SMS_SENDER_TO_BANK.set(sender.replace(/[^A-Z0-9]/g, ''), bank.code);
  }
  for (const domain of bank.emailDomains) {
    EMAIL_DOMAIN_TO_BANK.set(domain.toLowerCase(), bank.code);
  }
}

export function stripVietnameseDiacritics(input = '') {
  return String(input || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function stripHtmlToText(input = '') {
  const raw = String(input || '');
  if (!/<[a-z][\s\S]*>/i.test(raw)) return raw;
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<td\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function normalizeSmsBrandname(raw = '') {
  return stripVietnameseDiacritics(String(raw || ''))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function extractEmailAddressDomain(raw = '') {
  const str = String(raw || '').trim();
  if (!str) return '';
  const angleMatch = /<([^<>@\s]+@([^<>@\s]+))>/.exec(str);
  if (angleMatch) return angleMatch[2].toLowerCase().trim();
  const plainMatch = /([^\s@<>]+@([a-z0-9.-]+\.[a-z]{2,}))/i.exec(str);
  return plainMatch ? plainMatch[2].toLowerCase().trim() : '';
}

function matchEmailDomainToBank(domain = '') {
  const clean = String(domain || '').toLowerCase().trim();
  if (!clean) return '';
  for (const [allowedDomain, bankCode] of EMAIL_DOMAIN_TO_BANK.entries()) {
    if (clean === allowedDomain || clean.endsWith(`.${allowedDomain}`)) {
      return bankCode;
    }
  }
  return '';
}

function normalizeBankHint(raw = '') {
  const clean = stripVietnameseDiacritics(String(raw || '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  if (clean === 'MB' || clean === 'MBBANK' || clean === 'MBB') return 'MB';
  if (clean === 'VCB' || clean === 'VIETCOMBANK') return 'VCB';
  if (clean === 'STB' || clean === 'SACOMBANK' || clean === 'SACOMBANKPAY') return 'STB';
  return '';
}

export function parseVndAmountString(raw = '') {
  const cleaned = String(raw || '').trim().replace(/\s+/g, '');
  if (!cleaned) return 0;

  let intDigits = '';
  if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(cleaned)) {
    // e.g. 50,000.00 -> 50000
    intDigits = cleaned.split('.')[0].replace(/,/g, '');
  } else if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(cleaned)) {
    // e.g. 50.000,00 -> 50000
    intDigits = cleaned.split(',')[0].replace(/\./g, '');
  } else if (/^\d{1,3}(?:[.,]\d{3})+$/.test(cleaned)) {
    // e.g. 50,000 or 50.000 or 1,250,000
    intDigits = cleaned.replace(/[.,]/g, '');
  } else if (/^\d{4,12}$/.test(cleaned)) {
    intDigits = cleaned;
  } else {
    return 0;
  }

  const num = Number(intDigits);
  if (!Number.isFinite(num) || num < 1000 || num > 500_000_000) return 0;
  return Math.round(num);
}

function inferBankFromText(normText = '') {
  const upper = String(normText || '').toUpperCase();
  if (
    /\bMBVCB\b/.test(upper) ||
    /\bTK\s+VCB\b/.test(upper) ||
    /\bVCB\s*(?:DIGIBANK|:|\bTK\b)/.test(upper) ||
    /\bVIETCOMBANK\b/.test(upper)
  ) {
    return 'VCB';
  }
  if (/\bSACOMBANK\b/.test(upper) || /\bSACOMBANK\s*PAY\b/.test(upper) || /\bSTB\s*[:-]\s*TK\b/.test(upper)) {
    return 'STB';
  }
  if (
    /\bMBBANK\b/.test(upper) ||
    /\bMB\s+BANK\b/.test(upper) ||
    /\bTK\s+[0-9X*]{4,20}\s*\|\s*GD\s*:/.test(upper)
  ) {
    return 'MB';
  }
  return '';
}

function splitHeaderAndMemo(rawClean = '') {
  const norm = stripVietnameseDiacritics(rawClean);
  // Find earliest memo/content delimiter so amount parsing never inspects user-controlled transfer memo.
  const memoPatterns = [
    /(?:\||\r?\n|\.\s+|\s)(?:noi\s*dung(?:\s*giao\s*dich|\s*chuyen\s*khoan|\s*ck)?|nd(?:\s*gd|\s*ck)?|dien\s*giai|chi\s*tiet\s*giao\s*dich)\s*[:-]\s*/i,
    /(?:\.\s*|\|\s*|\r?\n|\s)ref\s*[:\s]+(?=[a-z0-9])/i
  ];

  let splitIdx = -1;
  let contentStartIdx = -1;

  for (const re of memoPatterns) {
    const match = re.exec(norm);
    if (match && (splitIdx === -1 || match.index < splitIdx)) {
      splitIdx = match.index;
      contentStartIdx = match.index + match[0].length;
    }
  }

  if (splitIdx === -1) {
    return {
      headerNorm: norm,
      memoRaw: '',
      memoNorm: ''
    };
  }

  return {
    headerNorm: norm.slice(0, splitIdx),
    memoRaw: rawClean.slice(contentStartIdx).trim(),
    memoNorm: norm.slice(contentStartIdx).trim()
  };
}

function extractBalanceFromHeader(headerNorm = '') {
  // Match explicit balance segments (e.g. "SD: 12,350,000VND", "So du TK: 1,500,000 VND", "So du 5,450,000 VND")
  // while never misreading account numbers like "SD TK 0011001234567 +50,000VND".
  const balanceRe =
    /(?:so\s*du(?:\s*kha\s*dung|\s*hien\s*tai|\s*cuoi|\s*sau\s*gd|\s*tai\s*khoan|\s*tk)?|(?<![a-z0-9])sd(?:\s*tk)?)\s*[:=]?\s*([+-]?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,12})\s*(?:vnd|d(?![a-z0-9]))/gi;
  let match;
  let lastBalance = 0;
  let balanceSpan = null;
  while ((match = balanceRe.exec(headerNorm)) !== null) {
    const val = parseVndAmountString(String(match[1] || '').replace(/^[+-]/, ''));
    if (val > 0) {
      lastBalance = val;
      balanceSpan = [match.index, match.index + match[0].length];
    }
  }
  return { balance: lastBalance, balanceSpan };
}

function extractTxAmountAndDirection(headerNorm = '', balanceSpan = null) {
  // Mask out the balance segment so balance numbers can never be mistaken for the transfer amount.
  let scanText = headerNorm;
  if (balanceSpan) {
    scanText =
      headerNorm.slice(0, balanceSpan[0]) +
      ' '.repeat(Math.max(1, balanceSpan[1] - balanceSpan[0])) +
      headerNorm.slice(balanceSpan[1]);
  }

  // 1. Highest-precision pass: explicit signed amount (+50,000 VND / -50,000VND / +50.000đ)
  const signedRe =
    /([+-])\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,12})\s*(?:vnd|d(?![a-z0-9]))/gi;
  let signedMatch;
  while ((signedMatch = signedRe.exec(scanText)) !== null) {
    const sign = signedMatch[1];
    const amount = parseVndAmountString(signedMatch[2]);
    if (amount <= 0) continue;
    return {
      direction: sign === '+' ? 'in' : 'out',
      amount,
      matchedBy: 'signed_currency'
    };
  }

  // 2. Verb-prefixed unsigned amount: "tang 50,000 VND", "nhan 50,000 VND", "giam 50,000 VND", "tru 50,000 VND"
  const verbRe =
    /\b(tang|nhan(?:\s+duoc|\s+tien)?|da\s+nhan|cong|ghi\s+co|tien\s+vao|giam|tru|ghi\s+no|rut(?:\s+tien)?|thanh\s+toan|chi\s+tieu)\s*[:\s]*([+-])?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,12})\s*(?:vnd|d(?![a-z0-9]))/gi;
  let verbMatch;
  while ((verbMatch = verbRe.exec(scanText)) !== null) {
    const verb = verbMatch[1].toLowerCase();
    const explicitSign = verbMatch[2] || '';
    const amount = parseVndAmountString(verbMatch[3]);
    if (amount <= 0) continue;
    const isOutVerb = /^(giam|tru|ghi\s+no|rut|thanh\s+toan|chi\s+tieu)/.test(verb);
    if (explicitSign === '-' || isOutVerb) {
      return { direction: 'out', amount, matchedBy: 'verb_out' };
    }
    return { direction: 'in', amount, matchedBy: 'verb_in' };
  }

  // 3. Labeled amount in structured emails ("So tien giao dich: 50,000 VND" with credit indicator)
  const labeledRe =
    /\b(?:so\s*tien(?:\s*giao\s*dich|\s*gd)?|gd)\s*[:=]\s*([+-])?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,12})\s*(?:vnd|d(?![a-z0-9]))/gi;
  const labeledMatch = labeledRe.exec(scanText);
  if (labeledMatch) {
    const sign = labeledMatch[1] || '';
    const amount = parseVndAmountString(labeledMatch[2]);
    if (amount > 0) {
      if (sign === '-') return { direction: 'out', amount, matchedBy: 'labeled_out' };
      if (sign === '+') return { direction: 'in', amount, matchedBy: 'labeled_in' };
      if (/\b(?:ghi\s*no|rut\s*tien|chuyen\s*di|thanh\s*toan|debit)\b/i.test(scanText)) {
        return { direction: 'out', amount, matchedBy: 'labeled_context_out' };
      }
      if (/\b(?:ghi\s*co|nhan\s*tien|chuyen\s*khoan\s*den|tien\s*vao|credit|tang)\b/i.test(scanText)) {
        return { direction: 'in', amount, matchedBy: 'labeled_context_in' };
      }
    }
  }

  // 4. Fallback: signed thousand-grouped amount without currency suffix when banking header context exists
  if (/\b(?:gd|giao\s*dich|tk|tai\s*khoan|so\s*du|sd)\b/i.test(headerNorm)) {
    const fallbackSigned = /([+-])\s*(\d{1,3}(?:[.,]\d{3})+)(?![\d.,])/g.exec(scanText);
    if (fallbackSigned) {
      const amount = parseVndAmountString(fallbackSigned[2]);
      if (amount > 0) {
        return {
          direction: fallbackSigned[1] === '+' ? 'in' : 'out',
          amount,
          matchedBy: 'signed_grouped_fallback'
        };
      }
    }
  }

  return { direction: 'unknown', amount: 0, matchedBy: '' };
}

function extractAccountNumber(headerNorm = '') {
  const m =
    /\b(?:so\s*tai\s*khoan|tai\s*khoan(?:\s*thanh\s*toan)?|so\s*tk|tk(?:\s*vcb|\s*tt)?)\s*[:#]?\s*([0-9xX*]{4,22})/i.exec(
      headerNorm
    );
  return m ? m[1].toUpperCase() : '';
}

function extractTxTime(headerNorm = '') {
  const patterns = [
    /\b(\d{2}[/-]\d{2}[/-]\d{2,4}\s+\d{2}:\d{2}(?::\d{2})?)\b/,
    /\b(\d{2}:\d{2}(?::\d{2})?\s+\d{2}[/-]\d{2}[/-]\d{2,4})\b/,
    /\b(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2})?)\b/
  ];
  for (const re of patterns) {
    const m = re.exec(headerNorm);
    if (m) return m[1].trim();
  }
  return '';
}

function extractReferenceCode(fullNorm = '', explicitRef = '') {
  const cleanExplicit = String(explicitRef || '').trim();
  if (cleanExplicit && cleanExplicit.length >= 4 && cleanExplicit.length <= 80) {
    return cleanExplicit;
  }
  const mbvcb = /\b(MBVCB\.[A-Z0-9.]{6,45})\b/i.exec(fullNorm);
  if (mbvcb) return mbvcb[1].toUpperCase();

  const ftRef = /\b(FT\d{8,18})\b/i.exec(fullNorm);
  if (ftRef) return ftRef[1].toUpperCase();

  const labeledRef =
    /\b(?:ma\s*giao\s*dich|ma\s*gd|so\s*tham\s*chieu|ma\s*tham\s*chieu)\s*[:#]?\s*([A-Z0-9._-]{6,40})/i.exec(
      fullNorm
    );
  if (labeledRef) return labeledRef[1].toUpperCase();

  return '';
}

function looksLikeNonTransactionNoise(headerNorm = '') {
  const lower = headerNorm.toLowerCase();
  const hasNoiseKeyword =
    /\b(?:ma\s*otp|smart\s*otp|d-otp|ma\s*xac\s*thuc|otp\s*(?:la|:)|dang\s*nhap\s*thanh\s*cong|uu\s*dai|khuyen\s*mai|hoan\s*tien\s*(?:den|toi\s*da)|tang\s*ngay|mo\s*the)\b/.test(
      lower
    );
  if (!hasNoiseKeyword) return false;
  const hasBalanceWord = /\b(?:so\s*du|sd)\b/.test(lower);
  const hasExplicitSigned = /[+-]\s*\d{1,3}(?:[.,]\d{3})+\s*(?:vnd|d\b)/.test(lower);
  return !(hasBalanceWord && hasExplicitSigned);
}

function resolveSourceTrust(payload = {}) {
  const source = String(payload.source || '').trim().toLowerCase() || 'raw';
  const rawPackage = String(
    payload.packageName ?? payload.pkg ?? payload.appPackage ?? payload.app_package ?? ''
  ).trim();
  const rawSender = String(
    payload.sender ?? payload.from ?? payload.smsSender ?? payload.address ?? ''
  ).trim();
  const rawTitle = String(payload.title ?? payload.subject ?? '').trim();

  // Catch unexpanded MacroDroid / Tasker template variables like "{not_app_package}"
  if (/^\{[a-z0-9_]+\}$/i.test(rawPackage) || /^%[A-Z0-9_]+$/i.test(rawPackage)) {
    return {
      trusted: false,
      reason: 'unexpanded_placeholder',
      detail: `Biến packageName chưa được app điện thoại thay giá trị (${rawPackage}).`,
      bankCode: '',
      source
    };
  }

  let bankFromPackage = '';
  let isSmsAppPackage = false;
  if (rawPackage) {
    const pkgLower = rawPackage.toLowerCase();
    bankFromPackage = PACKAGE_TO_BANK.get(pkgLower) || '';
    isSmsAppPackage = ANDROID_SMS_APP_PACKAGES.has(pkgLower);
    if (!bankFromPackage && !isSmsAppPackage) {
      return {
        trusted: false,
        reason: 'untrusted_source',
        detail: `App "${rawPackage}" không thuộc danh sách ngân hàng hỗ trợ (MB Bank / Vietcombank / Sacombank).`,
        bankCode: '',
        source
      };
    }
  }

  let bankFromSender = '';
  if (rawSender) {
    if (rawSender.includes('@')) {
      const domain = extractEmailAddressDomain(rawSender);
      bankFromSender = matchEmailDomainToBank(domain);
      if (!bankFromSender) {
        return {
          trusted: false,
          reason: 'untrusted_source',
          detail: `Email người gửi "${rawSender}" không thuộc domain chính thức của MB Bank / Vietcombank / Sacombank.`,
          bankCode: '',
          source
        };
      }
    } else {
      const normSender = normalizeSmsBrandname(rawSender);
      bankFromSender = SMS_SENDER_TO_BANK.get(normSender) || '';
      if (!bankFromSender) {
        return {
          trusted: false,
          reason: 'untrusted_source',
          detail: `Đầu số/brandname SMS "${rawSender}" không phải ngân hàng chính thức (chặn số điện thoại cá nhân giả mạo).`,
          bankCode: '',
          source
        };
      }
    }
  } else if (isSmsAppPackage) {
    // SMS notification forwarded without separate sender field -> check title as SMS brandname
    const titleBrand = normalizeSmsBrandname(rawTitle);
    bankFromSender = SMS_SENDER_TO_BANK.get(titleBrand) || '';
    if (!bankFromSender) {
      return {
        trusted: false,
        reason: 'untrusted_source',
        detail: `Tin nhắn SMS từ "${rawTitle || 'không rõ người gửi'}" không phải brandname ngân hàng chính thức.`,
        bankCode: '',
        source
      };
    }
  }

  if (bankFromPackage && bankFromSender && bankFromPackage !== bankFromSender) {
    return {
      trusted: false,
      reason: 'untrusted_source',
      detail: `Nguồn app (${bankFromPackage}) và người gửi (${bankFromSender}) không khớp.`,
      bankCode: '',
      source
    };
  }

  return {
    trusted: true,
    reason: '',
    detail: '',
    bankCode: bankFromPackage || bankFromSender,
    source
  };
}

function isUnexpandedTemplateToken(val = '') {
  const s = String(val || '').trim();
  return /^\{[a-z0-9_]+\}$/i.test(s) || /^\[[a-z0-9_]+\]$/i.test(s) || /^%[A-Z0-9_]+$/i.test(s);
}

/**
 * Parse a raw bank alert payload (Android notification, SMS, Gmail email, or test text)
 * into a normalized transaction structure compatible with the order-matching engine.
 */
export function parseBankAlertPayload(payload = {}) {
  const input = typeof payload === 'string' ? { text: payload } : (payload && typeof payload === 'object' ? payload : {});

  const trust = resolveSourceTrust(input);
  if (!trust.trusted) {
    return {
      ok: false,
      reason: trust.reason,
      detail: trust.detail,
      source: trust.source,
      bank: '',
      bankName: '',
      gateway: 'bank_bridge',
      direction: 'unknown',
      amount: 0,
      balance: 0,
      accountNumber: '',
      referenceCode: '',
      txTime: '',
      content: '',
      descriptionUpper: '',
      orderCodes: [],
      txKey: '',
      rawPreview: String(input.text || input.body || input.message || '').slice(0, 180)
    };
  }

  const rawTitleVal = stripHtmlToText(input.title ?? input.subject ?? '').trim();
  const title = isUnexpandedTemplateToken(rawTitleVal) ? '' : rawTitleVal;

  const rawBodyCandidates = [
    input.bigText,
    input.big_text,
    input.text,
    input.body,
    input.message,
    input.content
  ]
    .map(v => stripHtmlToText(v ?? '').trim())
    .filter(Boolean);

  const unexpandedBodyTokens = rawBodyCandidates.filter(isUnexpandedTemplateToken);
  const validBodyCandidates = rawBodyCandidates.filter(v => !isUnexpandedTemplateToken(v));

  if (validBodyCandidates.length === 0 && unexpandedBodyTokens.length > 0) {
    const tokenPreview = unexpandedBodyTokens[0];
    return {
      ok: false,
      reason: 'unexpanded_placeholder',
      detail: `Biến nội dung thông báo chưa được MacroDroid thay giá trị (${tokenPreview}). Hãy đổi thành {notification} hoặc bấm nút "..." chọn Văn bản thông báo trong MacroDroid.`,
      source: trust.source,
      bank: trust.bankCode,
      bankName: SUPPORTED_BRIDGE_BANKS[trust.bankCode]?.name || '',
      gateway: SUPPORTED_BRIDGE_BANKS[trust.bankCode]?.gateway || 'bank_bridge',
      direction: 'unknown',
      amount: 0,
      balance: 0,
      accountNumber: '',
      referenceCode: '',
      txTime: '',
      content: '',
      descriptionUpper: '',
      orderCodes: [],
      txKey: '',
      rawPreview: [title, tokenPreview].filter(Boolean).join(' ').slice(0, 220)
    };
  }

  const primaryBody = validBodyCandidates[0] || '';
  const rawSecondary = stripHtmlToText(input.text ?? '').trim();
  const secondaryText = isUnexpandedTemplateToken(rawSecondary) ? '' : rawSecondary;
  const body =
    secondaryText && primaryBody && !primaryBody.includes(secondaryText)
      ? `${secondaryText}\n${primaryBody}`
      : primaryBody || secondaryText;

  const combinedRaw = [title, body].filter(Boolean).join('\n').trim();
  const rawPreview = combinedRaw.replace(/\s+/g, ' ').slice(0, 220);

  if (!combinedRaw || combinedRaw.length < 10) {
    return {
      ok: false,
      reason: 'empty_text',
      detail: 'Nội dung thông báo ngân hàng bị trống.',
      source: trust.source,
      bank: trust.bankCode,
      bankName: SUPPORTED_BRIDGE_BANKS[trust.bankCode]?.name || '',
      gateway: SUPPORTED_BRIDGE_BANKS[trust.bankCode]?.gateway || 'bank_bridge',
      direction: 'unknown',
      amount: 0,
      balance: 0,
      accountNumber: '',
      referenceCode: '',
      txTime: '',
      content: '',
      descriptionUpper: '',
      orderCodes: [],
      txKey: '',
      rawPreview
    };
  }

  const fullNorm = stripVietnameseDiacritics(combinedRaw);
  const bankCode =
    trust.bankCode || normalizeBankHint(input.bank || input.bankCode) || inferBankFromText(fullNorm);
  const bankMeta = SUPPORTED_BRIDGE_BANKS[bankCode] || null;
  const gateway = bankMeta ? bankMeta.gateway : 'bank_bridge';

  const { headerNorm, memoRaw, memoNorm } = splitHeaderAndMemo(combinedRaw);

  if (looksLikeNonTransactionNoise(headerNorm)) {
    return {
      ok: false,
      reason: 'non_transaction_alert',
      detail: 'Bỏ qua thông báo OTP / khuyến mãi / đăng nhập (không phải biến động số dư).',
      source: trust.source,
      bank: bankCode,
      bankName: bankMeta?.name || '',
      gateway,
      direction: 'unknown',
      amount: 0,
      balance: 0,
      accountNumber: '',
      referenceCode: '',
      txTime: '',
      content: '',
      descriptionUpper: '',
      orderCodes: [],
      txKey: '',
      rawPreview
    };
  }

  const { balance, balanceSpan } = extractBalanceFromHeader(headerNorm);
  const { direction, amount } = extractTxAmountAndDirection(headerNorm, balanceSpan);

  const accountNumber = extractAccountNumber(headerNorm);
  const txTime = extractTxTime(headerNorm);
  const referenceCode = extractReferenceCode(
    fullNorm,
    input.referenceCode || input.messageId || input.txId || input.id || ''
  );

  // Require at least minimal banking context when no trusted app/sender header was sent
  const hasBankContext = Boolean(
    bankCode ||
      accountNumber ||
      balance > 0 ||
      /\b(?:tk|tai\s*khoan|so\s*du|sd|gd|giao\s*dich|bien\s*dong|chuyen\s*khoan|ref)\b/i.test(headerNorm)
  );

  if (!hasBankContext) {
    return {
      ok: false,
      reason: 'not_bank_alert',
      detail: 'Không nhận diện được cấu trúc thông báo biến động số dư ngân hàng.',
      source: trust.source,
      bank: bankCode,
      bankName: bankMeta?.name || '',
      gateway,
      direction,
      amount: 0,
      balance,
      accountNumber,
      referenceCode,
      txTime,
      content: memoRaw,
      descriptionUpper: '',
      orderCodes: [],
      txKey: '',
      rawPreview
    };
  }

  if (direction === 'out') {
    return {
      ok: false,
      reason: 'outgoing_transfer',
      detail: 'Giao dịch trừ tiền / chuyển đi (chỉ xử lý tiền vào +).',
      source: trust.source,
      bank: bankCode,
      bankName: bankMeta?.name || '',
      gateway,
      direction: 'out',
      amount,
      balance,
      accountNumber,
      referenceCode,
      txTime,
      content: memoRaw,
      descriptionUpper: (memoNorm || fullNorm).toUpperCase(),
      orderCodes: [],
      txKey: '',
      rawPreview
    };
  }

  if (direction !== 'in' || amount <= 0) {
    return {
      ok: false,
      reason: 'amount_not_found',
      detail: 'Không đọc được số tiền cộng (+) hợp lệ trong thông báo.',
      source: trust.source,
      bank: bankCode,
      bankName: bankMeta?.name || '',
      gateway,
      direction: 'unknown',
      amount: 0,
      balance,
      accountNumber,
      referenceCode,
      txTime,
      content: memoRaw,
      descriptionUpper: (memoNorm || fullNorm).toUpperCase(),
      orderCodes: [],
      txKey: '',
      rawPreview
    };
  }

  const contentForMatch = (memoNorm || fullNorm).replace(/\s+/g, ' ').trim();
  const descriptionUpper = contentForMatch.toUpperCase();
  const orderCodes = Array.from(
    new Set(descriptionUpper.match(/(?<![A-Z0-9])MKN[A-Z0-9]{6}(?![A-Z0-9])/g) || [])
  );

  let txKey = '';
  if (referenceCode) {
    txKey = `${gateway}:${referenceCode}`;
  } else {
    const digest = crypto
      .createHash('sha256')
      .update(
        `${gateway}|${amount}|${balance}|${accountNumber}|${txTime}|${descriptionUpper.slice(0, 140)}`
      )
      .digest('hex')
      .slice(0, 24);
    txKey = `${gateway}:auto_${digest}`;
  }

  return {
    ok: true,
    reason: 'parsed',
    detail: '',
    source: trust.source,
    bank: bankCode || 'BANK',
    bankName: bankMeta?.name || 'Ngân hàng trực tiếp',
    gateway,
    direction: 'in',
    amount,
    balance,
    accountNumber,
    referenceCode,
    txTime,
    content: memoRaw || contentForMatch,
    descriptionUpper,
    orderCodes,
    txKey,
    rawPreview
  };
}
