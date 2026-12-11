const STRICT_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; form-action \'none\'; base-uri \'none\';">';

const ATTR_CHARS = '(?:[^>"\']|"[^"]*"|\'[^\']*\')*';

function decodeHtmlEntities(input: string): string {
  let out = input;
  for (let pass = 0; pass < 2; pass += 1) {
    out = out
      .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
        const cp = Number.parseInt(hex, 16);
        return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#([0-9]+);?/g, (_, dec: string) => {
        const cp = Number.parseInt(dec, 10);
        return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&colon;/gi, ':')
      .replace(/&tab;/gi, '\t')
      .replace(/&newline;/gi, '\n')
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'")
      .replace(/&amp;/gi, '&');
  }
  return out;
}

function isDangerousUri(rawValue: string): boolean {
  const decoded = decodeHtmlEntities(rawValue);
  // eslint-disable-next-line no-control-regex
  const compact = decoded.replace(/[\u0000-\u0020\s]+/g, '').toLowerCase();
  return (
    compact.startsWith('javascript:') ||
    compact.startsWith('vbscript:') ||
    compact.startsWith('data:text/html')
  );
}

export function sanitizeSnapshotHtml(rawHtml: string): string {
  let html = rawHtml ?? '';

  // 1. Unconditionally strip <meta>, <base>, and <form> tags (quoted-attribute-aware, including unclosed)
  html = html.replace(new RegExp(`<meta\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');
  html = html.replace(new RegExp(`<base\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');
  html = html.replace(new RegExp(`<form\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');
  html = html.replace(new RegExp(`<\\/form\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');

  // 2. Strip external <script ... src=...> (self-closing, paired, or unclosed) while keeping safe inline scripts
  html = html.replace(
    new RegExp(`<script\\b(${ATTR_CHARS})\\/>`, 'gi'),
    (full: string, attrs: string) => (/\bsrc\s*=/i.test(attrs) ? '' : full),
  );
  html = html.replace(
    new RegExp(`<script\\b(${ATTR_CHARS})>([\\s\\S]*?)<\\/script\\s*>`, 'gi'),
    (full: string, attrs: string) => (/\bsrc\s*=/i.test(attrs) ? '' : full),
  );
  html = html.replace(
    new RegExp(`<script\\b(${ATTR_CHARS})(?:>|$)`, 'gi'),
    (full: string, attrs: string) => (/\bsrc\s*=/i.test(attrs) ? '' : full),
  );

  // 3. Strip external <link ...> tags
  html = html.replace(new RegExp(`<link\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');

  // 4. Strip embedded frames/objects/embeds (quoted-attribute-aware, self-closing, paired, or unclosed)
  html = html.replace(new RegExp(`<iframe\\b${ATTR_CHARS}\\/>`, 'gi'), '');
  html = html.replace(
    new RegExp(`<iframe\\b${ATTR_CHARS}>[\\s\\S]*?<\\/iframe\\s*>`, 'gi'),
    '',
  );
  html = html.replace(new RegExp(`<iframe\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');

  html = html.replace(new RegExp(`<object\\b${ATTR_CHARS}\\/>`, 'gi'), '');
  html = html.replace(
    new RegExp(`<object\\b${ATTR_CHARS}>[\\s\\S]*?<\\/object\\s*>`, 'gi'),
    '',
  );
  html = html.replace(new RegExp(`<object\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');

  html = html.replace(new RegExp(`<embed\\b${ATTR_CHARS}(?:>|$)`, 'gi'), '');

  // 5. Block HTML-entity-encoded and obfuscated javascript:, vbscript:, data:text/html URIs in URI attributes
  html = html.replace(
    /\b(href|xlink:href|src|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (full: string, attr: string, dq?: string, sq?: string, uq?: string) => {
      const val = dq ?? sq ?? uq ?? '';
      return isDangerousUri(val) ? `${attr}="blocked:"` : full;
    },
  );
  html = html.replace(/j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/gi, 'blocked:');
  html = html.replace(/v\s*b\s*s\s*c\s*r\s*i\s*p\s*t\s*:/gi, 'blocked:');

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
