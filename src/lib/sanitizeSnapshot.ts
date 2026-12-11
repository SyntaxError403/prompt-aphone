const STRICT_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:;">';

export function sanitizeSnapshotHtml(rawHtml: string): string {
  let html = rawHtml ?? '';

  // 1. Strip existing <meta http-equiv=...> and <base ...> tags so injected metadata cannot override CSP or relative URLs
  html = html.replace(/<meta\b[^>]*\bhttp-equiv\s*=[^>]*>/gi, '');
  html = html.replace(/<base\b[^>]*>/gi, '');

  // 2. Strip external script tags (<script ... src=...>...</script> or self-closing)
  html = html.replace(
    /<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script>/gi,
    '',
  );
  html = html.replace(/<script\b[^>]*\bsrc\s*=[^>]*\/?>/gi, '');

  // 3. Strip external stylesheet links (<link ... href="http..."> or any external stylesheet link)
  html = html.replace(
    /<link\b[^>]*\bhref\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)[^>]*>/gi,
    '',
  );

  // 4. Strip embedded frames/objects/embeds
  html = html.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');
  html = html.replace(/<iframe\b[^>]*\/?>/gi, '');
  html = html.replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '');
  html = html.replace(/<object\b[^>]*\/?>/gi, '');
  html = html.replace(/<embed\b[^>]*>/gi, '');

  // 5. Strip javascript: URIs (including whitespace/control char obfuscation)
  html = html.replace(/j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/gi, 'blocked:');

  // 6. Neutralize network / parent-escape / storage exfiltration APIs inside inline scripts
  html = html.replace(/\bfetch\s*\(/gi, 'void(');
  html = html.replace(/\bXMLHttpRequest\b/gi, 'Object');
  html = html.replace(/\bnavigator\s*\.\s*sendBeacon\b/gi, '(() => false)');
  html = html.replace(/\bwindow\s*\.\s*top\b/gi, 'window');
  html = html.replace(/\bwindow\s*\.\s*parent\b/gi, 'window');
  html = html.replace(/\blocalStorage\b/gi, '({})');
  html = html.replace(/\bdocument\s*\.\s*cookie\b/gi, '""');

  // 7. Prepend strict CSP meta tag inside <head> if present, or at the start of the document
  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (match) => `${match}\n  ${STRICT_CSP_META}`);
  } else {
    html = `${STRICT_CSP_META}\n${html}`;
  }

  return html;
}
