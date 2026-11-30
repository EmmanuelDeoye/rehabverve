// safe.js — tiny output-safety helpers shared by pages that render database
// or AI-generated content. Load BEFORE the page script.
//
//   RV.esc(value)            escape text for use inside HTML (text + attributes)
//   RV.safeUrl(url, fallback) allow only http(s) URLs (and relative paths)
//   RV.sanitizeHTML(html)    allow-list sanitizer for rich content (blog posts,
//                            AI output). Strips scripts, iframes, event
//                            handlers and javascript: URLs.
(function (global) {
    'use strict';

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // Returns the URL when it is http(s) or a relative path; otherwise the fallback.
    function safeUrl(url, fallback) {
        const value = String(url == null ? '' : url).trim();
        if (!value) return fallback || '';
        if (/^(https?:)?\/\//i.test(value)) return value;           // http://, https://, //host
        if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return fallback || ''; // any other scheme
        return value;                                                // relative path
    }

    const ALLOWED_TAGS = new Set([
        'a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'button', 'caption', 'code', 'dd', 'div', 'dl', 'dt',
        'em', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr',
        'i', 'img', 'input', 'label', 'legend', 'li', 'main', 'mark', 'nav', 'ol', 'optgroup', 'option', 'p', 'pre',
        'progress', 'section', 'select', 'small', 'span', 'strong', 'style', 'sub', 'summary', 'details', 'sup',
        'table', 'tbody', 'td', 'textarea', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul'
    ]);
    const DROP_WITH_CONTENT = new Set(['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'noscript', 'template', 'frame', 'frameset']);
    const ALLOWED_ATTRS = new Set([
        'alt', 'checked', 'class', 'cols', 'colspan', 'disabled', 'for', 'height', 'href', 'id', 'loading', 'max', 'maxlength',
        'min', 'name', 'open', 'placeholder', 'readonly', 'rel', 'required', 'role', 'rows', 'rowspan', 'selected', 'src',
        'step', 'style', 'target', 'title', 'type', 'value', 'width'
    ]);
    const URL_ATTRS = new Set(['href', 'src']);

    function cleanStyle(css) {
        return String(css)
            .replace(/@import[^;]*;?/gi, '')
            .replace(/url\s*\([^)]*\)/gi, '')
            .replace(/expression\s*\([^)]*\)/gi, '')
            .replace(/javascript:/gi, '')
            .replace(/behavior\s*:[^;]*;?/gi, '');
    }

    function sanitizeNode(node) {
        Array.from(node.childNodes).forEach(child => {
            if (child.nodeType === 8) { child.remove(); return; }          // comments
            if (child.nodeType !== 1) return;                               // text stays
            const tag = child.tagName.toLowerCase();
            if (DROP_WITH_CONTENT.has(tag)) { child.remove(); return; }
            if (!ALLOWED_TAGS.has(tag)) {                                   // unwrap unknown tags, keep text
                sanitizeNode(child);
                while (child.firstChild) node.insertBefore(child.firstChild, child);
                child.remove();
                return;
            }
            Array.from(child.attributes).forEach(attr => {
                const name = attr.name.toLowerCase();
                const ok = ALLOWED_ATTRS.has(name) || name.startsWith('aria-') || name.startsWith('data-');
                if (!ok || name.startsWith('on')) { child.removeAttribute(attr.name); return; }
                if (URL_ATTRS.has(name)) {
                    let value = attr.value.trim();
                    const isImgData = tag === 'img' && name === 'src' && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(value);
                    const isMail = tag === 'a' && name === 'href' && /^(mailto:|tel:|#)/i.test(value);
                    if (!isImgData && !isMail) value = safeUrl(value, '');
                    if (!value) child.removeAttribute(attr.name); else child.setAttribute(attr.name, value);
                }
                if (name === 'style') child.setAttribute('style', cleanStyle(attr.value));
            });
            if (tag === 'style') child.textContent = cleanStyle(child.textContent);
            if (tag === 'a' && child.getAttribute('target') === '_blank') child.setAttribute('rel', 'noopener noreferrer');
            sanitizeNode(child);
        });
    }

    function sanitizeHTML(html) {
        const doc = new DOMParser().parseFromString('<!doctype html><body>' + String(html == null ? '' : html), 'text/html');
        sanitizeNode(doc.body);
        return doc.body.innerHTML;
    }

    global.RV = Object.assign(global.RV || {}, { esc, safeUrl, sanitizeHTML });
})(window);
