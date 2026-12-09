'use strict';
// Small helpers for the search-engine page generator (no dependencies).
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const trunc = (s, n) => { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const plain = html => String(html || '').replace(/<(script|style|iframe|object|embed|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const httpsUrl = u => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };

// Article/listing text from the database: keep a small set of formatting tags, drop everything else.
const ALLOWED = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'br', 'blockquote', 'a']);
function safeHtml(input, max = 20000) {
    let s = String(input == null ? '' : input).slice(0, max);
    if (!/<\/?(p|h[1-6]|ul|ol|li|br|div)\b/i.test(s)) {
        // plain text: paragraphs from blank lines
        s = s.split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
        return s;
    }
    s = s.replace(/<(script|style|iframe|object|embed|svg|math|form|noscript)[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
    return s.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (m, name, attrs) => {
        name = name.toLowerCase();
        const closing = m[1] === '/';
        if (name === 'h1') name = 'h2';
        if (!ALLOWED.has(name)) return '';
        if (closing) return `</${name}>`;
        if (name === 'a') {
            const href = (attrs.match(/href\s*=\s*"([^"]*)"/i) || attrs.match(/href\s*=\s*'([^']*)'/i) || [])[1] || '';
            const url = httpsUrl(href.replace(/&amp;/g, '&'));
            return url ? `<a href="${esc(url)}" rel="nofollow noopener" target="_blank">` : '<a>';
        }
        return name === 'br' ? '<br>' : `<${name}>`;
    }).replace(/\bon\w+\s*=/gi, '');
}

const money = (n, cur) => {
    const v = Number(n);
    if (!(v > 0)) return '';
    const sym = { NGN: '₦', GHS: 'GH₵', KES: 'KSh', ZAR: 'R', USD: '$', GBP: '£', EUR: '€' }[cur || 'NGN'] || ((cur || 'NGN') + ' ');
    return sym + Math.round(v).toLocaleString('en-US');
};
const dateISO = ts => { const n = Number(ts); const d = n > 0 ? new Date(n) : new Date(String(ts || '')); return isNaN(d) ? '' : d.toISOString().slice(0, 10); };

module.exports = { esc, trunc, plain, httpsUrl, safeHtml, money, dateISO };
