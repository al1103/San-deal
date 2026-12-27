// Quét kho ưu đãi từ các bộ dữ liệu mở trên GitHub rồi gộp thành data/catalog.json
// Chạy: node tools/scrape.js [catalog cũ] [file ra]      (không cần cài thư viện)
// Lần sau truyền catalog cũ vào để biết mục nào MỚI. In ra danh sách mục mới và mục đã mất.
const fs = require('fs'), { execFileSync } = require('child_process');
const [old = 'data/catalog.json', out = 'data/catalog.json'] = process.argv.slice(2);
const today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10); // ngày theo giờ Việt Nam
const RAW = 'https://raw.githubusercontent.com/';
const get = p => execFileSync('curl', ['-fsSL', '--retry', '3', '-m', '90', RAW + p], { maxBuffer: 64e6 }).toString();
const day = s => String(s || '').slice(0, 10);
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…' };
const key = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const link = u => { try { const x = new URL(u); if (x.protocol !== 'https:') x.protocol = 'https:';
  for (const k of [...x.searchParams.keys()]) if (/^(utm_|ref$|via$|aff|partner)/i.test(k)) x.searchParams.delete(k); return x.href } catch { return '' } };
const money = n => n >= 1e6 ? '$' + n / 1e6 + 'M' : n >= 1e3 ? '$' + Math.round(n / 100) / 10 + 'K' : '$' + n;
const GONE = /^claude api new user/i; // nhiều nguồn tháng 12/2026 xác nhận đã dừng

const AGROUP = c => /^AI/.test(c) ? 'ai' : /VPN|Password|Secur|Secrets|Auth/.test(c) ? 'sec' : /Education/.test(c) ? 'edu'
  : /Payments/.test(c) ? 'biz' : /Design|Productivity|Collaboration|Project|Forms|Communication|Consumer|Cloud Storage|Video|Diagram|Workflow/.test(c) ? 'work' : 'dev';
const EVERYONE = /VPN|Password|Education|Consumer|Cloud Storage|^Design|Productivity|Diagram|AI \/ ML|Collaboration/;

const SOURCES = {
  agentdeals() { // MIT
    return JSON.parse(get('robhunter/agentdeals/HEAD/data/index.json')).offers
      .filter(o => !/retired|paid|legacy/i.test(o.tier || '')).map(o => {
        const k = /credit|discount|startup/i.test(o.tier) ? 'credit' : /trial/i.test(o.tier) ? 'trial' : 'free';
        return { n: o.vendor, p: o.category, d: cut(o.description, 190), u: link(o.url), g: AGROUP(o.category), k,
          a: k === 'credit' ? 's' : EVERYONE.test(o.category) ? 'pds' : 'ds', v: k === 'free' ? 'Miễn phí' : k === 'trial' ? 'Dùng thử' : 'Credit', c: day(o.verifiedDate) } });
  },
  aifree() {
    const rows = []; let sec = '';
    for (const l of get('aifree-dev/awesome-free-ai-credits/HEAD/README.md').split('\n')) {
      const h = l.match(/^## (.+)/); if (h) sec = h[1];
      const m = l.match(/^- \[([^\]]+)\]\((https[^)]+)\) - (.+?) _(.+?)_(?:.*\[official\]\((https[^)]+)\))?/); if (!m || GONE.test(m[1])) continue;
      const amt = m[3].match(/\$[\d,.]+[KM]?/), end = m[4].match(/ends (\d{4}-\d\d-\d\d)/), ver = m[4].match(/verified (\d{4}-\d\d)/);
      const k = /tier/i.test(sec) ? 'free' : /trial/i.test(sec) ? 'trial' : 'credit';
      rows.push({ n: m[1], p: /Student/.test(sec) ? 'Sinh viên' : 'AI', d: cut(m[3], 190), u: link(m[5] || m[2]), g: 'ai', k,
        a: /Startup/.test(sec) ? 's' : 'pds', v: k !== 'credit' ? (k === 'free' ? 'Miễn phí' : 'Dùng thử') : amt ? amt[0].replace(/[.,]$/, '') : 'Tặng credit',
        c: ver ? ver[1] : '', ...(end ? { e: end[1] } : {}), ...(/no card/.test(m[4]) ? { nc: 1 } : {}), ...(/Student/.test(sec) ? { st: 1 } : {}) });
    } return rows;
  },
  startupperks() { // CC BY 4.0
    const G = { 'ai-ml': 'ai', 'security-legal-hr': 'biz', 'banking-fintech': 'biz', 'finance-ops': 'biz', 'marketing-sales': 'work', 'productivity-saas': 'work' };
    return JSON.parse(get('yumaheymans/startupperks-open-dataset/HEAD/data/startupperks-dataset.json')).records
      .filter(r => r.confidence !== 'low' && !/closed|paused/.test(r.application_status)).map(r => {
        const k = { 'Free plan': 'free', Discount: 'sale' }[r.benefit_type] || 'credit', pc = String(r.value_text).match(/(\d+)%/);
        return { n: r.name, p: r.provider, d: cut(r.value_text + (r.other_requirements ? '. ' + r.other_requirements : ''), 190), u: link(r.apply_url || r.source_url),
          g: G[r.category] || (/AI|ML/.test(r.category_label) ? 'ai' : 'dev'), k, a: 's', v: k === 'free' ? 'Miễn phí' : r.value_usd ? money(r.value_usd) : pc ? '-' + pc[1] + '%' : k === 'sale' ? 'Giảm giá' : 'Credit',
          c: day(r.last_verified), ...(r.value_usd ? { usd: r.value_usd } : {}), ...(/No funding|Any startup/.test(r.eligibility) ? { nv: 1 } : {}) } });
  },
  perks() { // CC0
    return JSON.parse(get('Colorado-Startups/perks/HEAD/dist/perks.json')).map(r => ({ n: r.program, p: r.provider, d: cut(r.amount_note, 190), u: link(r.link), g: /ai|gpu/.test(r.category) ? 'ai' : 'dev', k: 'credit', a: 's',
      v: r.credit_max ? money(r.credit_max) : 'Credit', c: day(r.checked), ...(r.credit_max ? { usd: r.credit_max } : {}), ...(r.funding_rule === 'none' ? { nv: 1 } : {}) }));
  }
};

let prev = []; try { prev = JSON.parse(fs.readFileSync(old)) } catch {}
const seen = new Map(prev.map(r => [r.id, r])), rows = [], ids = new Set, urls = new Set, failed = [];
for (const [name, run] of Object.entries(SOURCES)) {
  let got; try { got = run(); if (!got.length) throw Error('0 dòng') }
  catch (e) { failed.push(name + ': ' + e.message.split('\n')[0]); got = prev.filter(r => r.s === name) } // nguồn lỗi: giữ dữ liệu cũ
  for (const r of got) {
    const id = r.id || key(r.n) + (r.k === 'free' ? '' : '-' + r.k), uk = r.u + r.k;
    if (!r.u || ids.has(id) || urls.has(uk) || (r.e && r.e < today)) continue;
    ids.add(id); urls.add(uk);
    rows.push({ id, ...r, s: name, t: prev.length ? seen.get(id)?.t ?? (seen.has(id) ? '' : today) : '' });
  }
}
if (rows.length < 500 || (prev.length && rows.length < prev.length * .6)) { console.error('DỪNG: chỉ còn', rows.length, 'mục, không ghi đè.', failed); process.exit(1) }
fs.writeFileSync(out, '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
const fresh = rows.filter(r => r.t === today);
console.log(JSON.stringify({ today, total: rows.length, bySource: rows.reduce((a, r) => (a[r.s] = (a[r.s] || 0) + 1, a), {}), failed,
  newCount: fresh.length, newAI: fresh.filter(r => r.g === 'ai').slice(0, 40).map(r => [r.n, r.v, r.u]), newOther: fresh.filter(r => r.g !== 'ai').slice(0, 25).map(r => [r.n, r.v]),
  goneCount: prev.filter(r => !ids.has(r.id)).length }, null, 1));
