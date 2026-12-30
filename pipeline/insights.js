// ═══ INSIGHTS ══════════════════════════════════════════════════
// Rivals, month-on-month change and what an account's own posts show. Used by the account panel, the cards and the report.
// Rule: every line comes from this account's or its rivals' own numbers. If nothing is worth saying, say nothing.
// Loaded before app.js, so nothing here may run app.js code at load time.

const shortDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : '';

// ── rivals ────────────────────────────────────────────────────
// Lincoln's picks live in the Rivals tab of the directory Sheet and arrive here as RIVALS ({handle: [handles]}).
// Anyone without a row gets the closest accounts by size in the same group. Visitors can change theirs (saved in their browser).
const MAX_RIVALS = 5;
let rivalEdits = {};
try { rivalEdits = JSON.parse(localStorage.getItem('nw-rivals') || '{}') || {}; } catch (e) { rivalEdits = {}; }
const canRival = (h, b) => h !== b.hd && ALLBY[h] && !ALLBY[h].isMicro && ALLBY[h].btype === b.btype;
function defaultRivals(b) {
  const out = (RIVALS[b.hd] || []).filter(h => canRival(h, b)).slice(0, MAX_RIVALS);
  if (!out.length) {
    const d = a => Math.abs(Math.log(a.followers / b.followers));
    scored(b.ladder).filter(a => canRival(a.hd, b) && !out.includes(a.hd)).sort((p, q) => d(p) - d(q)).slice(0, MAX_RIVALS - out.length).forEach(a => out.push(a.hd));
  }
  return out;
}
const rivalsFor = b => (Array.isArray(rivalEdits[b.hd]) ? rivalEdits[b.hd].filter(h => canRival(h, b)).slice(0, MAX_RIVALS) : defaultRivals(b)).map(h => ALLBY[h]);
function setRivals(hd, list) {
  if (list) rivalEdits[hd] = list; else delete rivalEdits[hd];
  try { localStorage.setItem('nw-rivals', JSON.stringify(rivalEdits)); } catch (e) {}
}

// ── change since last scan ────────────────────────────────────
const hasPrev = () => typeof PREV_LB !== 'undefined' && !!PREV_LB;
const prevDate = () => new Date(PREV_LB.generatedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
let PREV_ACC = null;
function prevAcc(hd) {
  if (!hasPrev()) return null;
  if (!PREV_ACC) { PREV_ACC = {}; Object.values(buildGroups(PREV_LB.buckets)).forEach(g => g.brands.forEach(a => { PREV_ACC[a.handle.slice(1)] = a; })); }
  return PREV_ACC[hd] || null;
}
// Likes only compare when both scans saw a decent and similar number of posts. Billabong's November scan held 6 posts against
// 22 in December: the "change" would be the sample, not the brand.
const CHANGE_MIN_POSTS = 12;
function change(b) {
  const p = prevAcc(b.hd); if (!p) return { likes: null, followers: null, isNew: hasPrev() };
  // Busy accounts hit the scan cap, so two scans can cover two different few weeks (a WSL finals month against an off-season one).
  const full = !(b.seen >= 190) || b.cover >= LB.days * 0.9;
  const ok = full && p.own >= CHANGE_MIN_POSTS && b.own >= CHANGE_MIN_POSTS && Math.max(p.own, b.own) / Math.min(p.own, b.own) <= 2 && p.avgLikes > 0 && !p.tracked;
  return { likes: ok ? (b.avgLikes / p.avgLikes - 1) * 100 : null, wasLikes: ok ? p.avgLikes : null, followers: p.followers > 0 ? (b.followers / p.followers - 1) * 100 : null };
}
const moveTxt = (v, dp) => v == null ? 'n/a' : Math.abs(v) < (dp ? 0.05 : 0.5) ? 'flat' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(dp || 0) + '%';

// ── share of attention ────────────────────────────────────────
// Every like and Reel view the account and its rivals earned on their own posts in the window. An account's share is the average
// of its share of the likes and its share of the Reel views. It counts everything, viral posts and volume included, so the post
// count always sits beside it. Accounts we only partly saw are scaled up to the full window.
const totals = a => { const k = LB.days / (a.cover || LB.days); return { likes: a.meanLikes * a.own * k, views: a.avgReelViews * a.reelsPlays * k, posts: Math.round(a.own * k) }; };
function attention(L) {
  const T = L.map(totals), sum = f => T.reduce((s, t) => s + t[f], 0), l = sum('likes'), v = sum('views');
  return L.map((a, i) => { const pl = l ? T[i].likes / l * 100 : 0, pv = v ? T[i].views / v * 100 : 0; return { a, likes: pl, views: v ? pv : null, all: v ? (pl + pv) / 2 : pl, posts: T[i].posts }; });
}
const attentionFor = b => attention([b, ...rivalsFor(b)]).sort((p, q) => q.all - p.all);
// Change in points since the last scan. Only when both scans count Reel views the same way and every account in the set was in both.
function attentionMove(b) {
  if (!hasPrev() || (LB.views || '') !== (PREV_LB.views || '')) return null;
  const L = [b, ...rivalsFor(b)], P = L.map(a => prevAcc(a.hd)); if (L.length < 2 || P.some((p, i) => !p || p.tracked || change(L[i]).likes == null)) return null;
  return attention(L)[0].all - attention(P)[0].all;
}
// ── shares ────────────────────────────────────────────────────
// Shares per 1,000 views on a typical Reel (shares.js). Reels only, so it stays out of Heat. Needs 5 Reels.
const rateOf = b => SHARES[b.hd] && SHARES[b.hd].r != null ? SHARES[b.hd].r : null;
const rateTxt = r => r == null ? 'n/a' : r >= 9.95 ? Math.round(r).toLocaleString('en-AU') : r.toFixed(1);
function rateRank(b) {
  const L = scored(b.ladder).filter(a => rateOf(a) != null), r = rateOf(b); if (r == null || L.length < 5) return null;
  return { mid: median(L.map(rateOf)), n: L.length, pos: 1 + L.filter(a => rateOf(a) > r).length };
}
const bestShared = b => SHARES[b.hd] && SHARES[b.hd].best || null;
const mostShared = L => L.filter(bestShared).sort((p, q) => bestShared(q).s - bestShared(p).s)[0] || null;

// The four questions a brand has to answer, one number each.
function fourHtml(b) {
  const A = attentionFor(b), me = A.find(x => x.a === b), pos = A.indexOf(me) + 1, r = rateOf(b), R = rateRank(b), ch = change(b), mv = attentionMove(b);
  const t = (q, v, d, up) => `<div class="stat"><div class="q">${q}</div><div class="v">${v}</div><div class="d ${up ? 'up' : 'eq'}">${d}</div></div>`;
  const moves = [ch.likes != null && `Likes ${moveTxt(ch.likes)}`, ch.followers != null && `Followers ${moveTxt(ch.followers, 1)}`].filter(Boolean);
  return `<div class="stats four">
    ${t('Does your audience care?', `${b.heatScore}<small> Heat</small>`, `#${b.rank} of ${b.pn}. 50 is the middle`, b.heatScore >= 60)}
    ${A.length > 1 ? t('Are you winning against rivals?', `${Math.round(me.all)}%<small> of attention</small>`, `#${pos} of ${A.length} in your rival set${mv == null ? '' : `, ${mv >= 0 ? '+' : '−'}${Math.abs(mv).toFixed(1)} points since ${prevDate()}`}`, pos === 1) : t('Are you winning against rivals?', 'n/a', 'Add a rival below')}
    ${t('Is it worth passing on?', r == null ? 'n/a' : `${rateTxt(r)}<small> shares per 1K views</small>`, r == null ? 'Needs 5 recent Reels' : R ? `#${R.pos} of ${R.n}. The middle is ${rateTxt(R.mid)}` : 'On a typical Reel', R && r >= R.mid * 1.1)}
    ${t('Are you getting better?', ch.likes != null ? moveTxt(ch.likes) + '<small> likes per post</small>' : ch.followers != null ? moveTxt(ch.followers, 1) + '<small> followers</small>' : 'New', ch.likes <= -5 ? `Target: back to ${fmtN(ch.wasLikes)} likes a post` : moves.length ? `${ch.likes != null && ch.followers != null ? `Followers ${moveTxt(ch.followers, 1)}, since` : 'Since'} ${prevDate()}` : 'Trend starts at the next scan', (ch.likes != null ? ch.likes : ch.followers) > 0)}
  </div>`;
}
function attentionHtml(b) {
  const A = attentionFor(b); if (A.length < 2) return '';
  const mx = A[0].all || 1;
  return `<div class="dsec att"><h3>Share of attention</h3>${A.map(x => `<div class="ar${x.a === b ? ' me' : ''}"><span class="an">${esc(x.a.name)}</span><div class="tr"><i style="width:${(x.all / mx * 100).toFixed(1)}%"></i></div><b>${Math.round(x.all)}%</b><span class="ap">${x.posts} posts</span></div>`).join('')}
    <p class="note">Of all the likes and Reel views this set earned in ${LB.days} days, how much went to each. More posts means more chances, so read it with the post count.</p></div>`;
}
function sharedHtml(b) {
  const p = bestShared(b); if (!p) return '';
  return `<div class="dsec"><h3>Most shared Reel</h3><a class="post" href="${esc(p.url)}" target="_blank" rel="noopener"><div class="pm"><span><b>${fmtK(p.s)}</b> shares</span><span><b>${fmtK(p.v)}</b> views</span><span>${esc(shortDate(p.d))}</span></div><p>${esc(p.cap || 'No caption')}${p.cap && p.cap.length >= 140 ? '…' : ''}</p></a>
    <p class="note">From its latest ${SHARES[b.hd].n} Reels.</p></div>`;
}

// ── climbers ──────────────────────────────────────────────────
// Places gained on the accounts ranked in BOTH months. Without this, a brand "climbs" when someone above it drops off the list.
// No climb is shown if Heat fell, if this account's Reel views are missing, or if the two months used different Reel figures.
let CLIMB = null;
function climbed(b) {
  if (!hasPrev() || (LB.views || '') !== (PREV_LB.views || '')) return 0;
  if (!CLIMB) {
    CLIMB = {};
    Object.entries(rankGroups(buildGroups(PREV_LB.buckets))).forEach(([k, r]) => {
      if (!ALLRANKED[k]) return;
      const was = r.filter(a => !a.isMicro), now = scored(k);
      const inNow = new Set(now.map(a => a.handle)), inWas = {}; was.forEach(a => { inWas[a.handle] = a; });
      const w = was.filter(a => inNow.has(a.handle)), n = now.filter(a => inWas[a.handle]);
      n.forEach((a, i) => { const before = w.findIndex(x => x.handle === a.handle); CLIMB[a.hd] = a.heatScore >= inWas[a.handle].heatScore ? Math.max(0, before - i) : 0; });
    });
  }
  return missingViews(b) ? 0 : CLIMB[b.hd] || 0;
}
const missingViews = b => !!(b.fmt && b.fmt.reel && b.fmt.reel.n > 0 && !(b.avgReelViews > 0));

// ── what its own posts show ───────────────────────────────────
// Reels v carousels on this account only. The gap has to hold with AND without its single best post, so one hit can't decide it.
function formatFinding(b) {
  if (!b.fmt || b.hidden) return null;
  const t = b.top && b.top[0], v = f => b.fmt[f], ok = f => v(f) && v(f).n >= 8 && v(f).er > 0;
  if (!ok('reel') || !ok('carousel')) return null;
  const less = f => t && t.f === f ? (v(f).er * v(f).n - (t.l + t.c) / b.followers * 100) / (v(f).n - 1) : v(f).er;
  const all = v('reel').er / v('carousel').er, trim = less('reel') / less('carousel');
  const hi = all >= 1 ? 'reel' : 'carousel', flip = x => hi === 'reel' ? x : 1 / x, x = Math.min(flip(all), flip(trim));
  return { hi, x, reels: v('reel').n, carousels: v('carousel').n, even: !(x >= 1.25), level: Math.max(all, 1 / all) < 1.25 };
}
// A name, place or @tag that turns up in two or more of the top three captions.
const THEME_STOP = new Set(('about after again against all also always another around available back been before being best better between both check check-out click could comments coming down during each even every everyone ever featuring find first follow for from full game getting give going gone good great have having here highlights into join just keep know last latest let life like link little live long look looking made make making many more most much need never next only other our out over photo photos post read ready really right same season see shop should since some something special still such swipe take than thank thanks that the their them then there these they thing things this those through time today together tomorrow tune turn under until very video want watch week well were what when where which while who will with without world would year years you your youtube yours day days bio new now one two three team nothing release released collection mountains fifty cloud folks human original originals profile profiles stone vault national natural nature online official edition drop series project winter spring summer autumn north south east west').split(' '));
function theme(b) {
  const top = (b.top || []).slice(0, 3); if (top.length < 3) return null;
  const own = new Set((b.name + ' ' + b.hd).toLowerCase().split(/[^a-z0-9]+/)), seen = {};
  top.forEach(p => {
    const cap = cleanCap(String(p.cap || '').normalize('NFKC')), got = {};
    // @tags count for brands and media only: on an athlete's feed they are mostly sponsors
    if (b.btype !== 'creator') (cap.match(/@[\w.]+/g) || []).forEach(w => { w = w.replace(/[.]+$/, ''); got[w.toLowerCase()] = w; });
    // names and places: a capital in the middle of a sentence, straight after a lower-case word
    for (const m of cap.matchAll(/(?<=\p{Ll}[’']?\p{Ll}*,? )\p{Lu}\p{Ll}[\p{L}-]{3,}/gu)) { const w = m[0].replace(/-+$/, ''); got[w.toLowerCase()] = w; }
    Object.keys(got).forEach(k => {
      if (THEME_STOP.has(k) || (k[0] !== '@' && k.endsWith('ing')) || own.has(k.replace('@', '')) || k.replace('@', '').includes(b.hd.split(/[._]/)[0])) return;
      (seen[k] = seen[k] || { n: 0, w: got[k] }).n++;
    });
  });
  return Object.values(seen).filter(s => s.n >= 2).sort((p, q) => q.n - p.n || q.w.length - p.w.length)[0] || null;
}
const capLine = (p, n) => { let s = cleanCap(p.cap); if (s.length > n) s = s.slice(0, n).replace(/\s+\S*$/, '') + '…'; return s; };
function rivalHit(b, rivals) {
  const all = rivals.filter(r => r.top && r.top[0]).map(r => ({ r, p: r.top[0], x: r.avgLikes ? r.top[0].l / r.avgLikes : 0 })).sort((p, q) => q.p.l - p.p.l);
  return all[0] || null;
}
const postsWord = f => ({ reel: 'Reels', carousel: 'carousels', image: 'photos' }[f] || 'posts');

// Findings for the panel. At most three, best first.
function advice(b) {
  const out = [], you = 'Your', ch = change(b), riv = rivalsFor(b), mine = b.top && b.top[0];
  if (ch.likes >= 10) out.push({ k: 'win', t: `Your typical post earns ${fmtN(b.avgLikes)} likes, up ${ch.likes.toFixed(0)}% from ${fmtN(ch.wasLikes)} at the ${prevDate()} scan.` });
  const th = theme(b);
  if (mine && b.avgLikes > 0 && mine.l / b.avgLikes >= 2) {
    out.push({ k: 'win', t: `${you} best post got ${fmtK(mine.l)} likes, ${ratioTxt(mine.l / b.avgLikes)} your usual.${th ? ` ${th.n === 3 ? 'All three' : 'Two'} of your top three posts mention “${esc(th.w)}”.` : ''}` });
  }
  const f = formatFinding(b);
  if (f && !f.even) {
    const lo = f.hi === 'reel' ? 'carousel' : 'reel', share = f.hi === 'reel' ? f.reels : f.carousels;
    out.push({ k: 'fact', t: `${you} ${postsWord(f.hi)} earn ${ratioTxt(f.x)} what your ${postsWord(lo)} do. You posted ${share} ${postsWord(f.hi)} and ${f.hi === 'reel' ? f.carousels : f.reels} ${postsWord(lo)}.` });
  } else if (f && f.level && b.heatScore < 60) out.push({ k: 'fact', t: `${you} Reels and carousels earn about the same, so you can pick whichever suits the story.` });
  // Good news first, then the number to go after. The facts stay the same: a drop is stated as a drop, with a target beside it.
  const goal = b.avgLikes / b.x.likes;
  if (ch.likes <= -10) out.push({ k: 'gap', t: `Your typical post earned ${fmtN(ch.wasLikes)} likes at the ${prevDate()} scan and earns ${fmtN(b.avgLikes)} now. Getting back there is a ${((ch.wasLikes / b.avgLikes - 1) * 100).toFixed(0)}% lift.` });
  else if (b.x.likes < 0.9) out.push({ k: 'gap', t: `Normal for your size is about ${fmtN(goal)} likes a post. You get ${fmtN(b.avgLikes)}, so there’s room to grow.` });
  const h = rivalHit(b, riv);
  if (h && mine && h.p.l > mine.l * 1.5 && out.length < 3) out.push({ k: 'fact', t: `${esc(h.r.name)} had the biggest post among your rivals: ${fmtK(h.p.l)} likes on ${shortDate(h.p.d)}.${capLine(h.p, 80) ? ` “${esc(capLine(h.p, 80))}”` : ''}` });
  const main = out.slice(0, 3);
  if (b.own < EARLY_POSTS) main.push({ k: 'fact', t: `Early read: this is based on ${b.own} posts, so we nudge the score towards 50 until we have seen more. Raw score ${b.heatRaw}, shown ${b.heatScore}.` });
  return main;
}
const fmtN = n => n >= 1e4 ? fmtK(n) : Math.round(n).toLocaleString('en-AU');

// ── rivals block in the account panel ─────────────────────────
function rivalsHtml(b) {
  const riv = rivalsFor(b), L = [b, ...riv].sort((p, q) => q.avgLikes - p.avgLikes);
  const mv = (v, dp, k) => k && k.isNew ? '<span title="Added after the last scan. Changes show from the next one">New</span>' : `<span class="${v == null || Math.abs(v) < (dp ? 0.05 : 0.5) ? '' : v > 0 ? 'up' : ''}">${moveTxt(v, dp)}</span>`;
  const opts = Object.values(ALLBY).filter(a => canRival(a.hd, b) && !riv.includes(a)).sort((p, q) => p.name.localeCompare(q.name));
  return `<div class="dsec rvs"><h3>You against your rivals</h3>
    ${riv.length ? `<div class="ct"><table><thead><tr><th>Account</th><th>Likes per post</th>${hasPrev() ? `<th>Since ${prevDate()}</th>` : ''}<th>For its size</th><th>Shares per 1K views</th><th>Followers</th>${hasPrev() ? `<th>Since ${prevDate()}</th>` : ''}<th></th></tr></thead><tbody>
      ${L.map(a => { const c = change(a), me = a === b; return `<tr class="${me ? 'me' : ''}"><td>${me ? `<b>${esc(a.name)}</b>` : `<button class="lk" data-open="${a.hd}">${esc(a.name)}</button>`}</td><td><b>${fmtN(a.avgLikes)}</b></td>${hasPrev() ? `<td>${mv(c.likes, 0, c)}</td>` : ''}<td>${ratioTxt(vsSize(a))}</td><td>${rateTxt(rateOf(a))}</td><td>${fmtK(a.followers)}</td>${hasPrev() ? `<td>${mv(c.followers, 1, c)}</td>` : ''}<td>${me ? '' : `<button class="rx" data-rvrm="${a.hd}" aria-label="Remove ${esc(a.name)} from your rivals">×</button>`}</td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="note">No rivals picked yet.</p>'}
    <div class="rvadd">${riv.length < MAX_RIVALS ? `<select data-rvadd aria-label="Add a rival"><option value="">+ Add a rival</option>${opts.map(a => `<option value="${a.hd}">${esc(a.name)} (${esc(a.handle)})</option>`).join('')}</select>` : '<span class="note" style="margin:0">Five is the limit. Remove one to swap.</span>'}${rivalEdits[b.hd] ? '<button class="linkbtn" data-act="rvreset">Back to our picks</button>' : ''}</div>
    <p class="note">Likes per post is a typical post, with viral outliers trimmed. For its size: likes against accounts with similar followers, 1.0× is normal. Shares per 1K views is a typical Reel, from each account’s latest 30.${hasPrev() ? ` The two 90-day windows overlap, so read changes as a signal. New means it joined after the last scan. n/a means the two scans aren’t a fair match, usually too few posts in one.` : ''}${b.capped || b.seen >= 195 && b.cover == null ? ` ${esc(b.name)} posts so often that this covers its last ${b.own} posts, about ${Math.round(b.cover || b.own / b.posts30d * 30)} days.` : ''}</p></div>`;
}
document.addEventListener('click', e => {
  const x = e.target.closest('[data-rvrm]'), r = e.target.closest('[data-act="rvreset"]'); if ((!x && !r) || !st.you) return;
  const b = ALLBY[st.you];
  setRivals(b.hd, x ? rivalsFor(b).map(a => a.hd).filter(h => h !== x.dataset.rvrm) : null); render();
});
document.addEventListener('change', e => {
  if (!e.target.matches('[data-rvadd]') || !e.target.value || !st.you) return;
  const b = ALLBY[st.you]; setRivals(b.hd, [...rivalsFor(b).map(a => a.hd), e.target.value]); render();
});
