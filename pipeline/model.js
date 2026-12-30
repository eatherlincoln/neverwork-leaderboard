// ═══ BRAND HEAT MODEL v2 (30 Dec 2026) ═════════════════════════
// Heat = likes 40% + comments 30% + Reel views 30%. That is the whole score.
//
// For each part:
//   1. take the account's typical number per post, as a share of its followers
//   2. divide by what is normal at that size (sizeNorm), so size stops mattering
//   3. divide by the middle of its group, so 1.0 = the middle account
//   4. turn it into 0-100 with partScore: 1.0 → 50, 2.0 → 71, 4.0 → 100
// No Reels, or no view count: likes and comments share the 30% in the same 4:3 split.
// Few posts: Heat is nudged towards 50 by posts ÷ (posts + 4).
//
// The rule every change must keep: more likes, comments or views can never lower Heat. pipeline/test-model.js checks it.
// v1 broke that rule: a quarter of it was comments PER like, so extra likes pulled it down (153 of 371 accounts, 30 Dec 2026).
const MICRO_THRESHOLD = 5000;  // under this many followers: tracked, not ranked
const MIN_POSTS = 5;           // fewer own posts in the window: tracked, not ranked
const EARLY_POSTS = 12;        // under this, rows carry an Early read tag
const SHRINK_K = 4;
const PART_CAP = 4;            // a part tops out at four times the middle, so one freak number can't carry a score
const PARTS = [
  { k: 'likes',    label: 'Likes',      w: 0.4, val: b => b.avgLikes },
  { k: 'comments', label: 'Comments',   w: 0.3, val: b => b.avgComments },
  { k: 'views',    label: 'Reel views', w: 0.3, val: b => b.avgReelViews > 0 ? b.avgReelViews : null }
];
const partScore = x => 50 * Math.sqrt(Math.min(Math.max(x, 0), PART_CAP));

function median(arr) {
  const s = [...arr].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const isRankable = b => !b.tracked && (b.followers || 0) >= MICRO_THRESHOLD && (b.own || 0) >= MIN_POSTS;
const tierName = f => f < 1e4 ? 'Nano' : f < 5e4 ? 'Micro' : f < 5e5 ? 'Mid' : f < 1e6 ? 'Macro' : 'Mega';

// ── what is normal at this size ───────────────────────────────
// Points are [log followers, rate, handle], one list per account type and part. Accounts closer in size count for more, the
// general size trend is taken out first, and only the middle half is averaged, so a few accounts joining or leaving barely moves it.
let NORM_PTS = {}, NORM_CACHE = {};
const NORM_SLOPE = new Map();
function setNorms(brands) {
  NORM_PTS = {}; NORM_CACHE = {}; NORM_SLOPE.clear();
  brands.filter(isRankable).forEach(b => PARTS.forEach(p => {
    const v = p.val(b); if (!(v > 0)) return;
    const t = NORM_PTS[b.btype] = NORM_PTS[b.btype] || {};
    (t[p.k] = t[p.k] || []).push([Math.log(b.followers), v / b.followers, b.handle]);
  }));
}
function normSlope(pts) {
  if (NORM_SLOPE.has(pts)) return NORM_SLOPE.get(pts);
  const n = pts.length, L = pts.map(p => Math.log(p[1])), mx = pts.reduce((s, p) => s + p[0], 0) / n, my = L.reduce((s, v) => s + v, 0) / n;
  let a = 0, b = 0; pts.forEach((p, i) => { a += (p[0] - mx) * (L[i] - my); b += (p[0] - mx) ** 2; });
  const m = b ? a / b : 0; NORM_SLOPE.set(pts, m); return m;
}
function sizeNorm(pts, b) {
  const x = Math.log(b.followers), m = normSlope(pts), P = pts.filter(p => p[2] !== b.handle);
  const gaps = P.map(p => Math.abs(p[0] - x)).sort((p, q) => p - q), width = Math.max(0.6, gaps[Math.min(21, gaps.length - 1)] / 1.5);
  const L = P.map(p => [Math.log(p[1]) + m * (x - p[0]), Math.exp(-0.5 * ((p[0] - x) / width) ** 2)]).sort((p, q) => p[0] - q[0]);
  const T = L.reduce((s, p) => s + p[1], 0);
  let c = 0, sum = 0, w = 0;
  L.forEach(([v, q]) => { const lo = Math.max(c, T * 0.25), hi = Math.min(c + q, T * 0.75); if (hi > lo) { sum += v * (hi - lo); w += hi - lo; } c += q; });
  return Math.exp(sum / w);
}
// Number per post that is normal for this size. null if there aren't enough accounts of that type to say.
function normFor(b, k) {
  const pts = NORM_PTS[b.btype] && NORM_PTS[b.btype][k]; if (!pts || pts.length < 12) return null;
  const ck = k + b.btype + b.followers + b.handle;
  return NORM_CACHE[ck] || (NORM_CACHE[ck] = sizeNorm(pts, b) * b.followers);
}

// ── the score ─────────────────────────────────────────────────
function heatFrom(xs, own) {   // xs: { likes, comments, views } against the middle of the group, null = no data
  const have = PARTS.filter(p => xs[p.k] != null), W = have.reduce((s, p) => s + p.w, 0);
  const pts = {}; have.forEach(p => { pts[p.k] = partScore(xs[p.k]) * p.w / W; });
  const raw = have.reduce((s, p) => s + pts[p.k], 0), heat = 50 + (raw - 50) * own / (own + SHRINK_K);
  return { pts, weights: Object.fromEntries(have.map(p => [p.k, p.w / W])), heatExact: heat, heatRaw: Math.round(raw), heatScore: Math.round(heat) };
}
function computeRanked(brands) {
  const rankable = brands.filter(isRankable), micro = brands.filter(b => !isRankable(b) && b.followers > 0);
  const rel = new Map(rankable.map(b => [b, Object.fromEntries(PARTS.map(p => { const v = p.val(b), n = normFor(b, p.k); return [p.k, v == null ? null : n ? v / n : 1]; }))]));
  const med = {}; PARTS.forEach(p => { const v = rankable.map(b => rel.get(b)[p.k]).filter(x => x != null); med[p.k] = v.length >= 3 ? median(v) || 1 : 1; });
  const base = b => ({ engDepthRate: b.followers > 0 ? (b.avgLikes + b.avgComments) / b.followers * 100 : 0, commentDepthRatio: b.avgLikes > 0 ? b.avgComments / b.avgLikes : 0,
    hasReels: b.avgReelViews > 0, tierName: tierName(b.followers) });
  const ranked = rankable.map(b => {
    const x = {}; PARTS.forEach(p => { const r = rel.get(b)[p.k]; x[p.k] = r == null ? null : r / med[p.k]; });
    return { ...b, ...base(b), x, ...heatFrom(x, b.own), isMicro: false };
  }).sort((a, b) => b.heatExact - a.heatExact);
  ranked.forEach((b, i) => { b.rank = i + 1; b.pn = ranked.length; });
  return ranked.concat(micro.map(b => ({ ...b, ...base(b), isMicro: true, heatScore: null,
    microReason: b.tracked ? b.tracked : b.followers < MICRO_THRESHOLD ? 'Under 5K followers' : `Only ${b.own} post${b.own === 1 ? '' : 's'} in ${LB.days} days` })));
}

