/**
 * Sanitizes AI-generated Cambridge IELTS HTML for safe preview & printing.
 * Removes executable/embedded vectors (<script>, <iframe>, <object>, <embed>,
 * <base>, meta refresh, inline on* handlers, javascript:/vbscript:/data:text/html URLs)
 * while preserving <style>, CSS classes, <table>, and A4 print layout.
 */

function stripDangerousTags(html) {
  let out = String(html || '');
  // Remove paired dangerous tags and their bodies (loop to prevent nested-tag reconstruction like <scr<script>ipt>)
  const pairedTagPattern = /<\s*(script|iframe|object|embed|applet|noframes|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
  let prev;
  do {
    prev = out;
    out = out.replace(pairedTagPattern, '');
  } while (out !== prev);

  // Remove dangling/self-closing dangerous tags
  out = out.replace(/<\s*\/?\s*(script|iframe|object|embed|applet|base|frame|frameset)\b[^>]*>/gi, '');

  // Remove <meta http-equiv="refresh" ...> or charset/redirect hijacks
  out = out.replace(/<\s*meta\b[^>]*http-equiv\s*=\s*(?:"[^"]*refresh[^"]*"|'[^']*refresh[^']*'|[^\s>]*refresh[^\s>]*)[^>]*>/gi, '');

  // Remove external <link> tags that could load remote scripts/imports (keep safe stylesheet links if https only? Better drop non-style links)
  out = out.replace(/<\s*link\b[^>]*rel\s*=\s*(?:"[^"]*import[^"]*"|'[^']*import[^']*'|[^\s>]*import[^\s>]*)[^>]*>/gi, '');

  return out;
}

function sanitizeTagAttributes(tagMarkup) {
  // Never rewrite closing tags or comments
  if (/^<\s*\/|^<!--/.test(tagMarkup)) return tagMarkup;

  let cleaned = tagMarkup;

  // Strip all inline event handlers: onclick=..., onload=..., onerror=..., etc.
  // Handles double-quoted, single-quoted, backtick-quoted, and unquoted attribute values
  cleaned = cleaned.replace(
    /\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|`[^`]*`|[^\s>]+)/gi,
    ''
  );
  // Strip bare boolean-style on* attributes if malformed
  cleaned = cleaned.replace(/\s+on[a-z0-9_-]+(?=\s|>|\/)/gi, '');

  // Sanitize dangerous URL schemes in href/src/action/formaction/xlink:href/poster/data attributes
  cleaned = cleaned.replace(
    /(\s+(?:href|src|action|formaction|xlink:href|poster|data|background)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_full, prefix, dq, sq, uq) => {
      const rawVal = dq ?? sq ?? uq ?? '';
      // Decode common numeric/whitespace obfuscations before checking protocol
      const decoded = rawVal
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16) || 32))
        .replace(/&#(\d+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10) || 32));
      let normalized = '';
      for (let i = 0; i < decoded.length; i += 1) {
        if (decoded.charCodeAt(i) > 32) normalized += decoded[i];
      }
      normalized = normalized.toLowerCase();

      if (
        normalized.startsWith('javascript:') ||
        normalized.startsWith('vbscript:') ||
        normalized.startsWith('data:text/html') ||
        normalized.startsWith('data:application/') ||
        normalized.startsWith('data:image/svg+xml')
      ) {
        return `${prefix}"#"`;
      }
      return _full;
    }
  );

  // Neutralize srcdoc attributes on any remaining element
  cleaned = cleaned.replace(/\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  return cleaned;
}

function sanitizeStyleBlocks(html) {
  return html.replace(/(<\s*style\b[^>]*>)([\s\S]*?)(<\s*\/\s*style\s*>)/gi, (_m, open, css, close) => {
    const safeCss = String(css || '')
      // Block legacy IE expression() and javascript: url() in CSS
      .replace(/expression\s*\(/gi, '/* blocked */(')
      .replace(/url\s*\(\s*(['"]?)\s*(?:javascript|vbscript|data\s*:\s*text\/html)/gi, 'url($1about:blank')
      .replace(/@import\b[^;]*;?/gi, '/* blocked-import */');
    return `${open}${safeCss}${close}`;
  });
}

export function sanitizeCambridgeHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  let out = stripDangerousTags(rawHtml);
  out = sanitizeStyleBlocks(out);
  // Process each HTML tag's attributes while leaving text nodes & <style> body intact
  out = out.replace(/<[a-z][^>]*>/gi, tag => sanitizeTagAttributes(tag));
  return out;
}
