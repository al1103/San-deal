// Gom bài đăng công khai về deal từ các cộng đồng. Không cần API key. Chưa kiểm chứng.
const fs = require('fs'), { execFileSync } = require('child_process');
const { safe, pick, anchors } = require('./links.js');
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
  to: dec((b.match(/<ozb:meta[^>]*\surl="([^"]+)"/) || [])[1]), // OzBargain ghi sẵn link của cửa hàng
  html: ((b.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/) || b.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, ''),
}));
// Thêm nguồn mới: thêm một dòng vào tools/sources.json.
//   lay "het" = lấy mọi bài, "loc" = chỉ lấy bài có từ khoá deal (WANT). kieu: bỏ trống là RSS/Atom.
//   Không bắt buộc: bo = mẫu tiêu đề cần bỏ, them = từ khoá deal thêm cho riêng nguồn đó,
//   ngay = giữ bài trong bao nhiêu ngày (mặc định 7), max = giữ tối đa bao nhiêu bài (mặc định 25).
//   link: cách tìm link deal. "mot" = bài chỉ có link của deal, "tn" = key hoặc nút nhận nằm ngay trên trang nguồn, "khong" = trang nguồn không cho máy đọc link.
//   cho = số giây nghỉ giữa hai lần đọc trang (theo robots.txt), doc 0 = không cần đọc trang bài.
//   Các mục the, mac, g, han, vung dùng cho tools/cards.js, xem giải thích ở đầu file đó.
const SOURCES = JSON.parse(fs.readFileSync(__dirname + '/sources.json'));
// Nguồn không có RSS: dựng tiêu đề từ đường dẫn bài, bỏ mã bài ở cuối
const NAME = 'AI API VPS GB RAM TV PC iOS GitHub ChatGPT OpenAI ElevenLabs HeyGen DeepSeek GoPay ShopeeFood PixAI FreePi WhatsApp TikTok YouTube Gemini Google Claude Perplexity Notion Replit Discord Nitro Grok Mistral Altare Sumus Ghostdock Lightning Telkomsel Grab Dana Visa Xiaomi Avira Prime Pro Max Business Ultra Premium Team Mobile Legends Manus Cue Sakana Fugu Qwen NVIDIA Groq SeaBank QRIS Kiro Codex Midjourney Suno Cursor Windsurf Copilot Canva Adobe Figma Spotify Netflix Steam Epic McDonalds Shopee Yunamo Inferway NuboBot IDwebhost Vodafone GPT GLM MLAI Vibe'.split(' ');
const NAMES = new Map(NAME.map(w => [w.toLowerCase(), w]));
const slug = u => { const w = u.split('/').pop().replace(/-(?:m[v-z]|[mn](?=[a-z]*\d))[a-z0-9]{6,7}$/, '').split('-').map(x => NAMES.get(x) || x).join(' '); return w[0].toUpperCase() + w.slice(1); };
const PARSE = {
  rss: feed,
  v2ex: t => JSON.parse(t).map(x => ({ title: x.title, url: x.url, date: x.created * 1000, html: x.content_rendered })),
  gamerpower: t => JSON.parse(t).map(x => ({ title: x.title, url: x.gamerpower_url, to: x.open_giveaway_url, date: x.published_date.replace(' ', 'T') + 'Z', ...(/^\d{4}-/.test(x.end_date) ? { end: x.end_date.replace(' ', 'T') + 'Z' } : {}) })),
  sitemap: t => (t.match(/<url>[\s\S]*?<\/url>/g) || []).map(b => ({ url: tag(b, 'loc'), date: tag(b, 'lastmod') }))
    .filter(x => x.date && /\/@[^/]+\/[^/]+$/.test(x.url)).map(x => ({ ...x, title: slug(x.url) })),
  hn: t => JSON.parse(t).hits.map(x => ({ title: x.title, url: `https://news.ycombinator.com/item?id=${x.objectID}`, date: x.created_at })),
};
const PER_SOURCE = 25, TOTAL = 400; // mỗi nguồn giữ tối đa 25 bài, để nguồn đăng nhiều không lấn nguồn khác
const WANT = /(?<!-)\bfree\b|giveaway|\btrial\b|\bcredits?\b|coupon|promo code|voucher|\d+% off|\$0|免费|限免|赠|白嫖|优惠码|兑换码|领取|领鸡蛋|miễn phí|tặng|ưu đãi|giảm giá/i;
// bỏ bài chia sẻ key, tài khoản dùng chung, crack, trạm trung chuyển cá nhân
const BAD = /sk-[\w-]{12,}|api[ _-]?key.{0,12}(share|分享|送)|公益|中转|crack|破解|合租|拼车|shared account|expired|新号|养号/i;
const RULE = new Map(SOURCES.map(s => [s.ten, { all: s.lay === 'het', bo: s.bo && new RegExp(s.bo, 'i'), them: s.them && new RegExp(s.them, 'i'), age: (s.ngay || 7) * 864e5, max: s.max || PER_SOURCE }]));
const DEF = { all: true, age: 7 * 864e5, max: PER_SOURCE }, rule = name => RULE.get(name) || DEF;
const ok = (name, title) => { const r = rule(name); return !BAD.test(title) && !r.bo?.test(title) && (r.all || WANT.test(title) || r.them?.test(title)); };
const clean = u => { try { const x = new URL(u); if (x.protocol !== 'https:') return ''; for (const k of [...x.searchParams.keys()]) if (/^(utm_|aff|ref)/i.test(k)) x.searchParams.delete(k); return x.href; } catch { return ''; } };

let old = { items: [] };
try { old = JSON.parse(fs.readFileSync(OUT)); } catch {}
const now = Date.now(), seen = new Map(old.items.map(x => [x.url, x])), status = {};
let active = [];
for (const { ten: name, url, kieu = 'rss', link } of SOURCES) {
  try {
    let n = 0;
    const got = PARSE[kieu](get(url));
    if (!got.length) throw Error('không đọc được bài nào');
    for (const r of got.slice(0, kieu === 'sitemap' ? 1000 : 100)) {
      const u = clean(r.url), title = String(r.title || '').slice(0, 160), t = new Date(r.date || now);
      if (!u || !title || !ok(name, title)) continue;
      const o = seen.get(u) || { title, url: u, source: name, date: (isNaN(t) ? new Date(now) : t).toISOString() };
      if (r.end && !isNaN(Date.parse(r.end))) o.end = new Date(r.end).toISOString();
      // link tới thẳng nơi nhận deal, nếu nguồn có ghi ngay trong dữ liệu
      const own = new URL(u).hostname.replace(/^www\./, ''), to = kieu === 'gamerpower' ? clean(r.to) : safe(r.to, own) || (link !== 'bai' && r.html ? pick(title, anchors(r.html), { own, solo: link === 'mot' }) : '');
      if (to) o.link = to;
      seen.set(u, o);
      if (isNaN(t) || now - t < rule(name).age) n++; // chỉ đếm bài còn trong hạn giữ
    }
    status[name] = n;
    if (kieu === 'gamerpower') active = got.map(x => String(x.title)); // toàn bộ game đang phát, để biết game nào đã hết hạn
  } catch (e) { status[name] = 'lỗi'; console.log(name + ':', String(e.stderr || e.message).trim().split('\n').pop()); }
}
const count = {};
const items = [...seen.values()].filter(x => now - Date.parse(x.date) < rule(x.source).age && ok(x.source, x.title))
  .sort((a, b) => b.date.localeCompare(a.date))
  .filter(x => (count[x.source] = (count[x.source] || 0) + 1) <= rule(x.source).max).slice(0, TOTAL);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), status, active, items }, null, 1) + '\n');
console.log(items.length, status);
if (Object.values(status).every(v => v === 'lỗi')) { console.error('Mọi nguồn đều lỗi'); process.exit(1); }
