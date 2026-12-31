// Tìm link tới thẳng nơi nhận deal (trang hãng hoặc cửa hàng) từ bài đăng. Không chắc thì trả về '' chứ không đoán.
// Link lấy từ bài người lạ đăng nên lọc kỹ: chỉ https, bỏ quảng cáo, mạng xã hội, link rút gọn, file tải trực tiếp và mã giới thiệu.
const DENY = /(^|\.)(facebook|fb|twitter|x|instagram|youtube|youtu|linkedin|tiktok|pinterest|reddit|redd|t|telegram|whatsapp|wa|bsky|threads|discord|vk|weibo|qq|douban|yinxiang|zhihu|bilibili|imgur|boltp|imgbb|postimg|giphy|gravatar|wordpress|w|akismet|blogger|medium|patreon|ko-fi|paypal|buymeacoffee|amzn|bit|tinyurl|goo|g|ow|is|cutt|rebrand|shorturl|rb|lnkd|es2g|tickcoupon|steamgifts|eneba|replicaro|azadinetwork|serververify|wnyitservices|reimsrvcm|doubleclick|googlesyndication|googleadservices|googletagmanager|google-analytics|awin1|shareasale|sjv|pxf|anrdoezrs|jdoqocy|tkqlhce|dpbolvw|kqzyfj|linksynergy|clickbank|viglink|skimresources|redirectingat|prf|partnerize|impact|admitad|tradedoubler|lowendbox|cheapies|couponese|drive|docs|mega|mediafire|jotform|forms|typeform)\.[a-z.]+$/i;
const STORE = /(^|\.)(store\.steampowered\.com|store\.epicgames\.com|gog\.com|itch\.io|indiegala\.com|store\.ubisoft\.com|xbox\.com|playstation\.com|nintendo\.com|apps\.apple\.com|play\.google\.com|apps\.microsoft\.com|humblebundle\.com|fanatical\.com|lenovo\.com|deals\.sharewareonsale\.com)$/i;
const ENT = s => String(s || '').replace(/&#0?38;|&amp;/g, '&').replace(/&#x2f;/gi, '/').trim();

function safe(raw, own = '') {
  let x; try { x = new URL(ENT(raw)); } catch { return ''; }
  const h = x.hostname.replace(/^www\./, '');
  if (x.protocol !== 'https:' || x.port || x.username || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(h) || /(^|\.)xn--/.test(h) || DENY.test(h)) return '';
  if (own && (h === own || (h.endsWith('.' + own) && !STORE.test(h)))) return '';
  if (/\.(exe|msi|dmg|pkg|zip|rar|7z|apk|iso|png|jpe?g|gif|webp|svg|mp4)$/i.test(x.pathname) || /\/(ref|refer|referral|invite|aff|affiliate|r)\/[^/]+/i.test(x.pathname)) return '';
  // bỏ mã theo dõi và mã giới thiệu của người đăng, giữ lại mã giảm giá
  for (const k of [...x.searchParams.keys()]) if (/^(utm_.*|aff.*|af_.*|ref.*|a|via|partner.*|kwd|invite.*|inviter|referr.*|irclickid|gclid|fbclid|msclkid|mc_[ce]id|cmpid|source|src|tag|tap_[as]|fpr|rfsn|itsct|itscg)$/i.test(k) || (/apple\.com$/.test(h) && /^(at|ct|pt|mt)$/.test(k))) x.searchParams.delete(k);
  if ([...x.searchParams.values()].some(v => /^https?:/i.test(v))) return ''; // link chuyển hướng
  return x.href.length > 400 ? '' : x.href;
}
const plain = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const anchors = html => [...String(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(m => ({
  u: (m[1].match(/href\s*=\s*["']([^"']+)/i) || [])[1] || '', t: plain(m[2]).slice(0, 120), ad: /sponsored/i.test(m[1]) }));

const COMMON = new Set('free full version license licence giveaway giveaways month months year years lifetime with from your this that game games store epic steam deal deals subscription sale premium christmas special personal android windows software photo video music online limited time keep grab copy plan offer offers'.split(' '));
const toks = s => [...new Set(s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').match(/[a-z0-9]{3,}/g) || [])].filter(w => !COMMON.has(w));

// Chọn link hợp với tên deal nhất. solo = nguồn chỉ đặt link của deal trong bài, nên khi cả bài có đúng một link thì tin được
function pick(title, list, { own = '', solo = false } = {}) {
  const T = toks(title), seen = new Map();
  list.forEach((a, i) => {
    const u = a.ad ? '' : safe(a.u, own); if (!u || seen.has(u)) return;
    const x = new URL(u), h = x.hostname.replace(/^www\./, ''), lab = h.split('.').slice(0, -1).join(''), root = x.pathname.length < 2 && !x.search && !/giveaway/.test(x.hash);
    const path = decodeURIComponent(x.pathname + x.search).toLowerCase(), hit = T.filter(w => path.replace(/[^a-z0-9]/g, '').includes(w)).length, brand = T.some(w => w.length > 3 && lab.replace(/-/g, '').includes(w)) || (lab.length > 5 && title.toLowerCase().replace(/[^a-z0-9]/g, '').includes(lab.replace(/[.-]/g, '')));
    let s = (brand ? 3 : 0) + (STORE.test(h) ? 1 : 0) + (STORE.test(h) && !root && hit ? 2 : 0) + Math.min(hit, 2) + (!root ? 1 : 0) + (/\b(get|claim|redeem|order|buy|activate|giveaway)\b|领取|领|nhận/i.test(a.t) ? 1 : 0);
    if (brand && root) s++; // trang chủ của đúng hãng có tên trong tiêu đề
    if (STORE.test(h) && root) s = 0; // trang chủ cửa hàng không phải trang deal
    if (STORE.test(h) && /giveaway/.test(x.hash + x.pathname)) s += 3;
    if (/privacy|terms|\/blog|\/login|looking-?glass|\/lg\/|knowledgebase|\/about|redirect/.test(path) || /^api\./.test(h)) s -= 5;
    seen.set(u, { u, h, s, i, brand: brand || STORE.test(h) });
  });
  const all = [...seen.values()], L = all.filter(x => x.brand || !all.some(y => y.brand)).filter(x => x.s >= 0).sort((a, b) => b.s - a.s || a.i - b.i); if (!L.length) return '';
  if (L[0].s >= 4) return L[0].u;
  return solo && L.length === 1 ? L[0].u : '';
}
// Đường dẫn cửa hàng có thêm chữ lạ so với tên game thì có thể là DLC hay gói khác, không mượn link đó
const exact = (title, u) => { const T = new Set(title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').match(/[a-z0-9]+/g) || []); return (decodeURIComponent(new URL(u).pathname).toLowerCase().split('/').filter(Boolean).pop() || '').replace(/-[0-9a-f]{6}$/, '').split(/[^a-z0-9]+/).filter(x => x && !/^(the|a|of|giveaway|free|epic|games|steam|gog|itch|io|store|pc|\d{5,})$/.test(x)).every(x => T.has(x)); };
module.exports = { exact, safe, pick, anchors, STORE };
