// Biến bài quét được (data/community.json) thành thẻ deal trong data/auto.json. Chỉ dùng luật, không dùng AI.
// Bài nào luật không đọc ra ưu đãi hoặc không rõ nhóm thì để lại ở mục Cộng đồng, không đoán.
// Các mục dùng trong tools/sources.json:
//   the: "so" = chỉ lên thẻ khi tiêu đề có con số cụ thể, "giam" = chỉ khi có % giảm, "nhan" = chỉ khi là bài hướng dẫn nhận đồ miễn phí
// tools/bo-qua.json: bài không đưa lên thẻ, kèm lý do (đã hết hạn hoặc đã có thẻ viết tay).
//   link = cách tìm link deal, xem tools/community.js và tools/links.js
//   mac = loại mặc định khi cả nguồn là đồ miễn phí, g = nhóm mặc định, han = số giờ deal còn hiệu lực, vung = nước mà nguồn viết cho
const fs = require('fs'), { execFile } = require('child_process'), { exact, pick, anchors } = require('./links.js');
const wrong = (g, title, u) => g === 'game' && /store\.steampowered\.com|gog\.com|store\.epicgames\.com/.test(u || '') && !/giveaway/.test(u) && !exact(title, u); // link cửa hàng trỏ sang DLC hay gói khác
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f)); } catch { return d; } };
const OUT = 'data/auto.json', PER_SOURCE = 20, now = Date.now();
const vn = t => new Date(+new Date(t) + 7 * 36e5).toISOString().slice(0, 10), today = vn(now);

const NOT = /[?？]\s*$|吗|求|怎么|有没有|坏消息|nhờ|góp ý|hỏi |khảo sát|\bprintable\b|\breview\b(?!.*(free|off))|expired|hết hạn/i;
const FREE = /\bfree\b|giveaway|免费|限免|白嫖|miễn phí|tặng|0 đồng|\$0(?![.\d])|送/i;
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, six: 6, twelve: 12 };
const UNIT = { day: 'ngày', week: 'tuần', month: 'tháng', year: 'năm', yr: 'năm', '天': 'ngày', '月': 'tháng', '年': 'năm', 'ngày': 'ngày', 'tháng': 'tháng', 'năm': 'năm' };

function value(t) { // trả về {v, k, so} hoặc null; so = có con số cụ thể
  let m;
  if (m = t.match(/(\$\s?\d[\d.,]*[km]?|\b\d[\d.,]*\s?[km]?)\s+(?:(?!credit)[\w.-]+\s+){0,4}?credits?\b/i)) return { v: m[1].replace(/\s/g, '').toUpperCase() + ' credit', k: 'credit', so: 1 };
  if (m = t.match(/\b(\d[\d.,]*\s?[kmb]?)\s+(?:free\s+)?tokens?\b/i)) return { v: m[1].replace(/\s/g, '').toUpperCase() + ' token', k: 'free', so: 1, tk: 1 };
  if ((m = t.match(/(\d{1,3})(?:\.\d+)?\s?%\s*(?:off|discount|giảm)/i) || t.match(/giảm\s+(?:tới\s+)?(\d{1,3})\s?%/i)) && +m[1] < 100 && +m[1] > 0) return { v: '-' + m[1] + '%', k: 'sale', so: 1 };
  if ((m = t.match(/(\d(?:\.\d)?)\s?折/)) && +m[1] > 0) return { v: '-' + Math.round(100 - m[1] * 10) + '%', k: 'sale', so: 1 };
  const free = FREE.test(t), trial = /\btrial\b|试用|dùng thử/i.test(t);
  if (free || trial) {
    const lic = /licen[cs]e|\bkey\b|full version|giveaway/i.test(t);
    m = t.match(/\b(\d{1,2}|an?|one|two|three|six|twelve)[\s-]*(?:free\s+)?(day|week|month|year|yr)s?\b/i) || t.match(/(\d{1,2})\s*个?\s*(天|月|年)(?!\d*日)/) || t.match(/(\d{1,2})\s+(ngày|tháng|năm)(?![\p{L}])/iu);
    if (m) return { v: (NUM[m[1].toLowerCase()] || +m[1]) + ' ' + UNIT[m[2].toLowerCase()], k: lic ? 'gift' : 'trial', so: 1 };
    if (m = t.match(/\b(\d{2,4})[\s-]*hours?\b(?!\s*(only|left))/i)) if (+m[1] > 48) return { v: m[1] + ' giờ', k: 'free', so: 1 };
    if (trial && !free) return { v: 'Dùng thử', k: 'trial' };
    const was = t.match(/\bwas\s+([$£€]\d[\d.,]*)/i);
    return { v: 'Miễn phí', k: lic || was || /\bgame|epic|steam|gog\b/i.test(t) ? 'gift' : 'free', ...(was ? { was: was[1], so: 1 } : {}) };
  }
  return null;
}
const FOOD = /burger|breakfast|coffee|pizza|parsnip|carrot|sprout|drive-thru|muffin|restaurant|barista|sandwich|chicken/i;
const GROUP = [
  ['game', /\bgames?\b|\bepic\b|\bsteam\b|\bgog\b|itch\.?io|\bxbox\b|playstation|\bps[45]\b|nintendo|\bdlc\b|roguelike|simulator\b|mobile legends|twitch drops|游戏/i],
  ['work', /^\[(ios|android|wearos)|app store/i],
  ['edu', /\bcourses?\b|udemy|certif|\bexam\b|bootcamp|\bmba\b|\bsat\b|ebook|workout/i],
  ['sec', /\bvpn\b|antivirus|avira|password|privacy|encrypt|parental control/i],
  ['ai', /\bai\b|gpt|claude|gemini|\bllm\b|\btokens?\b|perplexity|copilot|midjourney|elevenlabs|heygen|qwen|deepseek|\bglm\b|mistral|\bgrok\b|replit|pixai|sumus|nubobot|mlai|\bmuse\b|fish audio|skydive|\bcue\b|fugu|生图|大模型/i],
  ['dev', /\bvps\b|hosting|\bserver\b|\bcloud\b|\bdomain\b|subdomain|\bapi\b|\bkvm\b|\bssh\b|\bdedicated\b|\bproxy\b|backlink|云主机|云服务器|域名|代理/i],
  ['music', /\bmusic\b|spotify|audiobook|audible|deezer|tidal/i],
  ['video', /free to stream|\bmovies?\b|netflix|disney|\bimax\b|apple tv/i],
  ['work', /\b(ios|iphone|android|wearos|windows|macos|mac|software|licen[cs]e|pdf|app|notion|canva|discord|office|google (play|vids))\b|app store|microsoft store|插件|软件/i],
];
const group = (t, d) => (GROUP.find(([, r]) => r.test(t)) || [d])[0];

const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
function name(t) {
  let s = t.replace(/^\[(new )?key[^\]]*\]\s*/i, '').replace(/^(20\d\d\s+)?giveaway(\s*#\d+)?\s*[–:-]\s*/i, '').replace(/^\d+% off\s*[–-]\s*/i, '')
    .replace(/^how to (get|claim|use|try|join)\s+/i, '').replace(/\s*[–-]\s*for windows.*$/i, '').replace(/\s+giveaway$/i, '')
    .replace(/\s*\(\d+% discount\)\s*$/i, '').replace(/:\s*(free\s+)?(1-year |lifetime )?licen[cs]e (key|code)\s*$/i, '');
  if (s.includes(' | ')) { const p = s.split(' | '); s = p[0].length < 28 && p[1] ? p[0] + ', ' + p[1] : p[0]; }
  s = s.replace(/^(a|an) /i, '').replace(/:\s*(free\s+)?(1-year |lifetime )?licen[cs]e (key|code)\s*$/i, '').trim();
  return cut(s[0].toUpperCase() + s.slice(1), 90);
}
// Bỏ trùng: so các từ chính của tên, không tính từ chung
const STOP = new Set('free giveaway giveaways the a an to on of for in at with is and or by get claim your new now pc mac ios android windows epic games game store steam gog itchio itch io indiegala mobile keep was off discount deal license licence key code full version lifetime year years month months day days week 24 hours hour pro plus how use try join mien phi cho android app google play apple us my edition personal professional download software from up grab copy drm limited drop'.split(' '));
const words = s => new Set(s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/['’]/g, '').match(/[a-z0-9]+|[\u4e00-\u9fff]{2,}/g)?.filter(w => !STOP.has(w)) || []);
const inside = (a, b) => a.size && [...a].every(x => b.has(x));
const tier = r => /^(free|gift|trial)$/.test(r.k) ? 0 : r.k === 'credit' ? 1 : 2;
const same = (a, b) => {
  if (a.g === 'game' !== (b.g === 'game')) return false;
  const [s, l] = a.w.size <= b.w.size ? [a.w, b.w] : [b.w, a.w];
  if (!inside(s, l)) { const n = [...s].filter(x => l.has(x)).length; return n >= 3 && n / (s.size + l.size - n) >= .6; }
  if (a.g !== 'game' && s.size === 1 && l.size > 2) return false;
  return a.g === 'game' ? s.size > 1 || [...s][0].length > 3 : s.size > 1 ? tier(a) === tier(b) || !b.hand : a.v === b.v && a.v !== 'Miễn phí' || s.size === l.size && tier(a) === tier(b);
};
const id = u => 'x-' + require('crypto').createHash('sha1').update(u).digest('hex').slice(0, 10);

function build({ items, active }, sources, hot, old, skip = {}) {
  const SRC = new Map(sources.map(s => [s.ten, s])), first = !old.items, seenAt = old.seen || {}, all = [];
  const handUrls = new Set(hot.flatMap(x => [x.u, x.su].filter(Boolean)));
  for (const x of items) {
    const s = SRC.get(x.source); if (!s || NOT.test(x.title) || handUrls.has(x.url) || skip[x.url] || (s.mac && FOOD.test(x.title))) continue;
    let r = value(x.title);
    if (s.the === 'nhan') { // bài hướng dẫn: phải là cách nhận hoặc dùng miễn phí, không phải mẹo dùng công cụ
      if (!/^(how to )?(get|claim|try|join|use)\b.*\b(free|trial|vouchers?|promo|offer|cashback|credits?|giveaway)\b|\b(gives|gets?|free)\b.*\bcredits?\b/i.test(x.title) || /\bwith free\b/i.test(x.title)) continue;
      if (!r) { const w = x.title.match(/cashback|voucher|promo codes?|giveaway|offer/i); r = w && { v: { c: 'Hoàn tiền', v: 'Voucher', p: 'Mã ưu đãi', g: 'Quà tặng', o: 'Ưu đãi' }[w[0][0].toLowerCase()], k: /^g/i.test(w[0]) ? 'gift' : 'sale' }; }
    }
    if (!r && s.mac && !/[$£€]\s?\d/.test(x.title)) r = { v: 'Miễn phí', k: s.mac };
    if (!r || (s.the === 'so' && !r.so) || (s.the === 'giam' && r.k !== 'sale')) continue;
    const g = s.the === 'nhan' && /mcdonald/i.test(x.title) ? s.g : group(x.title, s.g); if (!g) continue;
    const n = name(x.title), h = s.han || (/\b24 hours\b|24 小时/i.test(x.title) ? 24 : 0), e = x.end || (h && new Date(Date.parse(x.date) + h * 36e5).toISOString());
    const code = (x.title.match(/\b(?:[Cc]ode|CODE|[Pp]romo|PROMO|[Cc]oupon)\s*:?\s+([A-Z][A-Z0-9]{3,19})\b/) || [])[1];
    const lk = wrong(g, x.title, x.link) ? '' : x.link;
    const zh = /[\u4e00-\u9fff]{3}/.test(x.title), where = s.vung || (/telkomsel|gopay|\bdana\b|shopeefood|seabank|idwebhost|jago|shopee/i.test(x.title) ? 'Indonesia' : '');
    const d = [n.endsWith('…') ? cut(x.title, 160) + (/[.!]$/.test(x.title) ? '' : '.') : '', where ? `Dành cho người dùng ở ${where}.` : '', zh ? 'Bài tiếng Trung.' : '', 'Điều kiện và hạn xem trong bài gốc.'].filter(Boolean).join(' ');
    all.push({ id: id(x.url), n, v: r.v, ...(code ? { code } : {}), ...(r.was ? { was: r.was } : {}), d, u: lk || x.url, sn: x.source, su: x.url, g, k: code && r.k === 'sale' ? 'code' : r.k, a: g === 'dev' ? 'ds' : g === 'ai' ? 'pds' : 'p',
      ...(r.tk ? { tk: 1 } : {}), ...(e ? { e } : {}), auto: 1, xc: 1, t: seenAt[x.url] || (first ? vn(x.date) : today), c: today, p: vn(x.date), w: words(n), epic: /\bepic\b/i.test(x.title), at: Date.parse(x.date) });
  }
  // Game đã hết hạn: bài có hạn đã qua, thẻ viết tay hết hạn, hoặc game Epic không còn trong danh sách đang phát của GamerPower
  const over = x => x.e && Date.parse(x.e.length > 10 ? x.e : x.e + 'T23:59:59+07:00') < now, tag = x => ({ ...x, hand: 1, w: words(x.n) });
  const dead = all.filter(over).concat(hot.filter(over).map(tag)).filter(x => x.g === 'game'), giving = (active || []).map(n => ({ g: 'game', w: words(name(n)) }));
  const gone = r => over(r) || (r.g === 'game' && tier(r) === 0 && (dead.some(d => same(d, r)) || (r.epic && giving.length && now - r.at > 12 * 36e5 && !giving.some(o => same(o, r)))));
  all.sort((a, b) => tier(a) - tier(b) || b.p.localeCompare(a.p));
  const hand = hot.filter(x => !over(x)).map(tag), out = [], count = {};
  for (const r of all) {
    if (gone(r)) continue;
    const twin = out.concat(hand).find(o => same(r, o));
    if (twin) { // cùng một game miễn phí ở nguồn khác: mượn link cửa hàng của bài đó
      if (twin.auto && twin.u === twin.su && r.u !== r.su && r.g === 'game' && tier(r) === 0 && tier(twin) === 0 && r.w.size > 1 && exact(twin.n, r.u)) twin.u = r.u;
      continue;
    }
    if ((count[r.sn] = (count[r.sn] || 0) + 1) > (SRC.get(r.sn).max || PER_SOURCE)) continue;
    out.push(r);
  }
  const fresh = hot.filter(x => x.t === today).concat(out.filter(x => x.t === today)), pick = [];
  for (const x of [...fresh].sort((a, b) => tier(a) - tier(b) || (b.g === 'ai') - (a.g === 'ai'))) if (pick.length < 3 && !/[\u4e00-\u9fff]/.test(x.n) && x.n.length < 50 && !pick.some(p => p.g === x.g)) pick.push(x);
  const names = pick.map(x => x.n), note = fresh.length ? `Hôm nay có ${fresh.length} deal mới` + (names.length ? `, như ${names.length > 1 ? names.slice(0, -1).join(', ') + ' và ' + names.at(-1) : names[0]}.` : '.') : 'Hôm nay chưa có deal mới.';
  // nhớ ngày thấy lần đầu để bài cũ không bị tính là mới
  const seen = Object.fromEntries(items.map(x => [x.url, seenAt[x.url] || (first ? vn(x.date) : today)]));
  return { updated: today, at: new Date(now).toISOString(), note, items: out.map(({ w, p, epic, at, ...r }) => r), seen };
}

// Bài chưa có link deal: đọc trang bài đúng một lần, nhớ kết quả trong "links" để lần sau không đọc lại
const UA = 'san-deal-bot/1.0 (+https://github.com/al1103/San-deal)', MAX_READ = 150;
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const curl = (u, ...a) => new Promise((ok, no) => execFile('curl', ['-sSL', '--proto', '=https', '--proto-redir', '=https', '-m', '20', '-A', UA, ...a, u], { maxBuffer: 16e6 }, (e, out) => e ? no(e) : ok(String(out))));
// chỉ loại link khi trang báo không tồn tại hoặc tự ghi ưu đãi đã hết; nhiều cửa hàng chặn máy (403) nhưng người vẫn mở được
const OVER = /(giveaway|offer|promotion|campaign|deal|sale)\s+(has\s+|is\s+)?(been\s+|now\s+|already\s+)?(expired|ended|over|closed)\b|no longer available/i;
const gone = u => curl(u, '-w', '\n%{http_code}').then(o => /\n(404|410)$/.test(o) || OVER.test(o.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').slice(0, 60000)), e => e.code === 6 || e.code === 60);
async function link(cards, sources, old = {}) {
  const SRC = new Map(sources.map(s => [s.ten, s])), mem = {}, host = u => new URL(u).hostname.replace(/^www\./, ''), queue = {};
  let left = MAX_READ;
  async function one(c) {
    const s = SRC.get(c.sn), m = wrong(c.g, c.n, old[c.su]?.u) ? undefined : old[c.su];
    if (c.u !== c.su) { // link có sẵn trong nguồn: chỉ cần thử một lần. Link /open/ của GamerPower dành cho người bấm, máy không mở
      if ((m && m.u === c.u) || /gamerpower\.com\/open\//.test(c.u) || !await gone(c.u)) { mem[c.su] = { u: c.u }; return; }
      mem[c.su] = { u: '', n: 9 }; c.u = c.su; return;
    }
    if (m && (m.u || m.n >= 2)) { mem[c.su] = m; if (m.u) c.u = m.u; return; }
    if (s.link === 'khong' || s.doc === 0 || left-- <= 0) return;
    let u = '';
    try {
      await wait((s.cho || 1) * 1000);
      const h = (await curl(c.su, '-f')).replace(/<(script|style|nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ');
      u = pick(c.n + ' ' + (c.su.split('/').pop() || '').replace(/-/g, ' '), anchors(h), { own: host(c.su), solo: s.link === 'mot' });
      if (wrong(c.g, c.n, u)) u = '';
      if (u && await gone(u)) { console.log('Link không còn:', u.slice(0, 120)); u = ''; }
    } catch (e) { console.log('Không đọc được bài:', c.su.slice(0, 90), String(e.message).trim().split('\n').pop().slice(0, 120)); return; } // lỗi mạng thì lần sau đọc lại
    mem[c.su] = u ? { u } : { u: '', n: (m?.n || 0) + 1 };
    if (u) c.u = u;
  }
  // các trang khác nhau chạy song song, cùng một trang thì lần lượt để không làm phiền
  for (const c of cards) (queue[c.sn] ??= []).push(c);
  await Promise.all(Object.values(queue).map(async q => { for (const c of q) await one(c); }));
  // nguồn đăng luôn key hoặc nút nhận trong bài: trang bài chính là nơi nhận deal
  for (const c of cards) if (c.u === c.su && SRC.get(c.sn).link === 'tn') c.tn = 1;
  return mem;
}
module.exports = { link, value, group, name, words, same, build };

if (require.main === module) (async () => {
  const com = read('data/community.json', null), hot = read('data/hot.json', null);
  if (!com?.items || !hot?.items) { console.error('Thiếu dữ liệu, giữ thẻ cũ'); process.exit(1); }
  const r = build(com, read(__dirname + '/sources.json', []), hot.items, read(OUT, {}), read(__dirname + '/bo-qua.json', {}));
  const links = await link(r.items, read(__dirname + '/sources.json', []), read(OUT, {}).links);
  fs.writeFileSync(OUT, '{"updated":' + JSON.stringify(r.updated) + ',"at":' + JSON.stringify(r.at) + ',"note":' + JSON.stringify(r.note) + ',\n"items":[\n' + r.items.map(x => JSON.stringify(x)).join(',\n') + '\n],\n"seen":' + JSON.stringify(r.seen) + ',\n"links":' + JSON.stringify(links) + '}\n');
  console.log('Đi thẳng tới trang deal:', r.items.filter(x => x.u !== x.su).length, '| nhận tại trang nguồn:', r.items.filter(x => x.tn).length);
  console.log(r.note, r.items.length, 'thẻ', r.items.reduce((a, x) => (a[x.sn] = (a[x.sn] || 0) + 1, a), {}));
})();
