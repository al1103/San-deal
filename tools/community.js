// Gom bài đăng công khai về deal từ các cộng đồng. Không cần API key. Chưa kiểm chứng.
const fs = require('fs'), { execFileSync } = require('child_process');
const OUT = 'data/community.json';
const UA = 'san-deal-bot/1.0 (+https://github.com/al1103/San-deal)';
const get = u => execFileSync('curl', ['-fsSL', '--retry', '2', '-m', '30', '-A', UA, u], { maxBuffer: 16e6, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const dec = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c <= 0x10ffff ? String.fromCodePoint(c) : m; })
  .replace(/&(amp|lt|gt|quot|apos);/g, (m, k) => ENT[k]).replace(/\s+/g, ' ').trim();
const tag = (b, n) => { const m = b.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`)); return m ? dec(m[1]) : ''; };
const feed = xml => (xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || []).map(b => ({
  title: tag(b, 'title'),
  url: tag(b, 'link') || dec((b.match(/<link[^>]*href="([^"]+)"/) || [])[1]),
  date: tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated'),
}));
// Thêm nguồn mới: thêm một dòng vào tools/sources.json.
//   lay "het" = lấy mọi bài, "loc" = chỉ lấy bài có từ khoá deal (WANT). kieu: bỏ trống là RSS/Atom.
//   bo (không bắt buộc) = mẫu tiêu đề cần bỏ ở riêng nguồn đó.
const SOURCES = JSON.parse(fs.readFileSync(__dirname + '/sources.json'));
const PARSE = {
  rss: feed,
  v2ex: t => JSON.parse(t).map(x => ({ title: x.title, url: x.url, date: x.created * 1000 })),
  gamerpower: t => JSON.parse(t).map(x => ({ title: x.title, url: x.gamerpower_url, date: x.published_date.replace(' ', 'T') + 'Z' })),
  hn: t => JSON.parse(t).hits.map(x => ({ title: x.title, url: `https://news.ycombinator.com/item?id=${x.objectID}`, date: x.created_at })),
};
const PER_SOURCE = 25, TOTAL = 400; // mỗi nguồn giữ tối đa 25 bài, để nguồn đăng nhiều không lấn nguồn khác
const WANT = /(?<!-)\bfree\b|giveaway|\btrial\b|\bcredits?\b|coupon|promo code|\d+% off|\$0|免费|限免|赠|白嫖|优惠码|兑换码|领取|领鸡蛋|miễn phí|tặng|ưu đãi|giảm giá/i;
// bỏ bài chia sẻ key, tài khoản dùng chung, crack, trạm trung chuyển cá nhân
const BAD = /sk-[\w-]{12,}|api[ _-]?key.{0,12}(share|分享|送)|公益|中转|crack|破解|合租|拼车|shared account|expired|新号|养号/i;
const RULE = new Map(SOURCES.map(s => [s.ten, { all: s.lay === 'het', bo: s.bo && new RegExp(s.bo, 'i') }]));
const WEEK = 7 * 864e5;
const ok = (name, title) => { const r = RULE.get(name) || { all: true }; return !BAD.test(title) && !r.bo?.test(title) && (r.all || WANT.test(title)); };
const clean = u => { try { const x = new URL(u); if (x.protocol !== 'https:') return ''; for (const k of [...x.searchParams.keys()]) if (/^(utm_|aff|ref)/i.test(k)) x.searchParams.delete(k); return x.href; } catch { return ''; } };

let old = { items: [] };
try { old = JSON.parse(fs.readFileSync(OUT)); } catch {}
const now = Date.now(), seen = new Map(old.items.map(x => [x.url, x])), status = {};
for (const { ten: name, url, kieu = 'rss' } of SOURCES) {
  try {
    let n = 0;
    const got = PARSE[kieu](get(url));
    if (!got.length) throw Error('không đọc được bài nào');
    for (const r of got.slice(0, 100)) {
      const u = clean(r.url), title = String(r.title || '').slice(0, 160), t = new Date(r.date || now);
      if (!u || !title || !ok(name, title)) continue;
      if (!seen.has(u)) seen.set(u, { title, url: u, source: name, date: (isNaN(t) ? new Date(now) : t).toISOString() });
      if (isNaN(t) || now - t < WEEK) n++; // chỉ đếm bài còn trong 7 ngày
    }
    status[name] = n;
  } catch (e) { status[name] = 'lỗi'; console.log(name + ':', String(e.stderr || e.message).trim().split('\n').pop()); }
}
const count = {};
const items = [...seen.values()].filter(x => now - Date.parse(x.date) < WEEK && ok(x.source, x.title))
  .sort((a, b) => b.date.localeCompare(a.date))
  .filter(x => (count[x.source] = (count[x.source] || 0) + 1) <= PER_SOURCE).slice(0, TOTAL);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), status, items }, null, 1) + '\n');
console.log(items.length, status);
