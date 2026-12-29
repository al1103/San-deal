// Gom bài đăng công khai về deal từ các cộng đồng. Không cần API key. Chưa kiểm chứng.
const fs = require('fs'), { execFileSync } = require('child_process');
const OUT = 'data/community.json';
const UA = 'san-deal-bot/1.0 (+https://github.com/al1103/San-deal)';
const get = u => execFileSync('curl', ['-fsSL', '--retry', '2', '-m', '30', '-A', UA, u], { maxBuffer: 16e6 }).toString();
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
const SOURCES = [
  ['OzBargain', 'https://www.ozbargain.com.au/freebies/feed', feed],
  ['Reddit FreeGameFindings', 'https://www.reddit.com/r/FreeGameFindings/new/.rss', feed],
  ['Reddit eFreebies', 'https://www.reddit.com/r/efreebies/new/.rss', feed],
  ['linux.do', 'https://linux.do/c/welfare/36.rss', feed],
  ['V2EX', 'https://www.v2ex.com/api/topics/latest.json', t => JSON.parse(t).map(x => ({ title: x.title, url: x.url, date: x.created * 1000 }))],
  ['Hacker News', 'https://hn.algolia.com/api/v1/search_by_date?tags=story&query=free%20credits', t => JSON.parse(t).hits.map(x => ({ title: x.title, url: `https://news.ycombinator.com/item?id=${x.objectID}`, date: x.created_at }))],
  ['Voz', 'https://voz.vn/f/chuong-trinh-khuyen-mai.56/index.rss', feed],
];
const WANT = /free|trial|credit|giveaway|\$0|免费|赠|送|领|白嫖|miễn phí|tặng|ưu đãi|giảm/i;
const WANT_ALL = new Set(['Voz', 'OzBargain', 'Reddit FreeGameFindings', 'Reddit eFreebies']);
// bỏ bài chia sẻ key, tài khoản dùng chung, crack, trạm trung chuyển cá nhân
const BAD = /sk-[\w-]{12,}|api[ _-]?key.{0,12}(share|分享|送)|公益|中转|crack|破解|合租|拼车|shared account|expired/i;
const clean = u => { try { const x = new URL(u); if (x.protocol !== 'https:') return ''; for (const k of [...x.searchParams.keys()]) if (/^(utm_|aff|ref)/i.test(k)) x.searchParams.delete(k); return x.href; } catch { return ''; } };

let old = { items: [] };
try { old = JSON.parse(fs.readFileSync(OUT)); } catch {}
const now = Date.now(), seen = new Map(old.items.map(x => [x.url, x])), status = {};
for (const [name, url, parse] of SOURCES) {
  try {
    let n = 0;
    for (const r of parse(get(url)).slice(0, 60)) {
      const u = clean(r.url), title = String(r.title || '').slice(0, 160);
      if (!u || !title || BAD.test(title) || (!WANT_ALL.has(name) && !WANT.test(title))) continue;
      if (!seen.has(u)) seen.set(u, { title, url: u, source: name, date: new Date(r.date || now).toISOString() });
      n++;
    }
    status[name] = n;
  } catch { status[name] = 'lỗi'; }
}
const items = [...seen.values()].filter(x => now - Date.parse(x.date) < 7 * 864e5).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 150);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), status, items }, null, 1) + '\n');
console.log(items.length, status);
