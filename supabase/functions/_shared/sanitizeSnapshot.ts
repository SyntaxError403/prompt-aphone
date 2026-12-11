const STRICT_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:;">';

export function sanitizeSnapshotHtml(rawHtml: string): string {
  let html = rawHtml ?? '';

  html = html.replace(/<meta\b[^>]*\bhttp-equiv\s*=[^>]*>/gi, '');
  html = html.replace(/<base\b[^>]*>/gi, '');
  html = html.replace(/<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<script\b[^>]*\bsrc\s*=[^>]*\/?>/gi, '');
  html = html.replace(
    /<link\b[^>]*\bhref\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)[^>]*>/gi,
    '',
  );
  html = html.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');
  html = html.replace(/<iframe\b[^>]*\/?>/gi, '');
  html = html.replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '');
  html = html.replace(/<object\b[^>]*\/?>/gi, '');
  html = html.replace(/<embed\b[^>]*>/gi, '');
  html = html.replace(/j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/gi, 'blocked:');
  html = html.replace(/\bfetch\s*\(/gi, 'void(');
  html = html.replace(/\bXMLHttpRequest\b/gi, 'Object');
  html = html.replace(/\bnavigator\s*\.\s*sendBeacon\b/gi, '(() => false)');
  html = html.replace(/\bwindow\s*\.\s*top\b/gi, 'window');
  html = html.replace(/\bwindow\s*\.\s*parent\b/gi, 'window');
  html = html.replace(/\blocalStorage\b/gi, '({})');
  html = html.replace(/\bdocument\s*\.\s*cookie\b/gi, '""');

  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (match) => `${match}\n  ${STRICT_CSP_META}`);
  } else {
    html = `${STRICT_CSP_META}\n${html}`;
  }

  return html;
}
