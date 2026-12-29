// ═══ INSIGHTS ══════════════════════════════════════════════════
// Rivals, month-on-month change and what an account's own posts show. Used by the account panel, the cards and the report.
// Rule: every line comes from this account's or its rivals' own numbers. If nothing is worth saying, say nothing.
// Loaded before app.js, so nothing here may run app.js code at load time.

// ── rivals ────────────────────────────────────────────────────
// Hand-picked sets, in order of who gets asked about first. A brand's default rivals are the other names in its set.
// Anyone not listed gets the closest accounts by size in the same group. Visitors can change theirs (saved in their browser).
const RIVAL_SETS = [
  ['billabong', 'ripcurl', 'quiksilver', 'volcom', 'hurley', 'roxy', 'rvca', 'oneillusa'],
  ['florence_marine_x', 'former', 'themadhueys', 'outerknown', 'visslasurf', 'rhythm', 'salty_crew', 'roark', 'katinusa'],
  ['fcs_surf', 'futuresfins', 'creaturesofleisure', 'ocean_earth79'],
  ['cisurfboards', 'jsindustries99', 'dhdsurf', 'lostsurfboards', 'firewiresurfboards', 'pyzelsurfboards', 'sharpeyesurfboards_au', 'chilli_surfboards'],
  ['nikesb', 'vansskate', 'dc_skateboarding', 'etnies', 'nbnumeric', 'converse_cons'],
  ['santacruzskateboards', 'primitiveskate', 'girlskateboards', 'realskateboards', 'deathwishskateboards', 'zeroskateboards', 'toymachine', 'krooked'],
  ['burton', 'jonessnowboards', 'capitasupercorp', 'libtechnologies', 'ridesnowboards', 'salomonsnowboards', 'romesnowboards', 'bataleonsnowboards'],
  ['thenorthface', 'patagonia', 'arcteryx', 'columbia1938', 'mammut', 'mountainhardwear', 'outdoorresearch'],
  ['hoka', 'on', 'salomon', 'altrarunning', 'lasportivagram']
];
const MAX_RIVALS = 5;
let rivalEdits = {};
try { rivalEdits = JSON.parse(localStorage.getItem('nw-rivals') || '{}') || {}; } catch (e) { rivalEdits = {}; }
const canRival = (h, b) => h !== b.hd && ALLBY[h] && !ALLBY[h].isMicro && ALLBY[h].btype === b.btype;
function defaultRivals(b) {
  const set = RIVAL_SETS.find(s => s.includes(b.hd)) || [];
  const out = set.filter(h => canRival(h, b)).slice(0, MAX_RIVALS);
  if (out.length < 3) {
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
  const p = prevAcc(b.hd); if (!p) return { likes: null, followers: null };
  const ok = p.own >= CHANGE_MIN_POSTS && b.own >= CHANGE_MIN_POSTS && Math.max(p.own, b.own) / Math.min(p.own, b.own) <= 2 && p.avgLikes > 0 && !p.tracked;
  return { likes: ok ? (b.avgLikes / p.avgLikes - 1) * 100 : null, wasLikes: ok ? p.avgLikes : null, followers: p.followers > 0 ? (b.followers / p.followers - 1) * 100 : null };
}
const moveTxt = (v, dp) => v == null ? 'n/a' : Math.abs(v) < (dp ? 0.05 : 0.5) ? 'flat' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(dp || 0) + '%';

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
// Conversation judged for size, the same way the score does it, so the number and the score bar can't disagree.
const convX = b => b.med && b.med.tierAdjCDR > 0 ? b.tierAdjCDR / b.med.tierAdjCDR : 1;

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
  const out = [], you = b.btype === 'creator' ? 'Your' : 'Your', ch = change(b), riv = rivalsFor(b), mine = b.top && b.top[0];
  if (ch.likes != null && Math.abs(ch.likes) >= 10) {
    const others = riv.map(r => [r, change(r).likes]).filter(x => x[1] != null);
    const same = others.filter(x => Math.sign(x[1]) === Math.sign(ch.likes) && Math.abs(x[1]) >= 3).length;
    out.push({ k: ch.likes > 0 ? 'win' : 'gap', t: `${you} typical post earns ${fmtN(b.avgLikes)} likes, ${ch.likes > 0 ? 'up' : 'down'} ${Math.abs(ch.likes).toFixed(0)}% from ${fmtN(ch.wasLikes)} at the ${prevDate()} scan.${others.length >= 2 ? ` ${same === 0 ? 'None' : same === others.length ? 'All' : same} of the ${others.length} rivals we can compare ${same === 1 ? 'is' : 'are'} also ${ch.likes > 0 ? 'up' : 'down'}.` : ''}` });
  }
  const th = theme(b);
  if (mine && b.avgLikes > 0 && mine.l / b.avgLikes >= 2) {
    out.push({ k: 'win', t: `${you} best post got ${fmtK(mine.l)} likes, ${ratioTxt(mine.l / b.avgLikes)} your usual.${th ? ` ${th.n === 3 ? 'All three' : 'Two'} of your top three posts mention “${esc(th.w)}”.` : ''}` });
  }
  const f = formatFinding(b);
  if (f && !f.even) {
    const lo = f.hi === 'reel' ? 'carousel' : 'reel', share = f.hi === 'reel' ? f.reels : f.carousels;
    out.push({ k: 'fact', t: `${you} ${postsWord(f.hi)} earn ${ratioTxt(f.x)} what your ${postsWord(lo)} do. You posted ${share} ${postsWord(f.hi)} and ${f.hi === 'reel' ? f.carousels : f.reels} ${postsWord(lo)}.` });
  } else if (f && f.level && b.heatScore < 60) out.push({ k: 'fact', t: `${you} Reels and carousels earn about the same, so format isn’t what’s holding you back.` });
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
  const mv = (v, dp) => `<span class="${v == null || Math.abs(v) < (dp ? 0.05 : 0.5) ? '' : v > 0 ? 'up' : 'dn'}">${moveTxt(v, dp)}</span>`;
  const opts = Object.values(ALLBY).filter(a => canRival(a.hd, b) && !riv.includes(a)).sort((p, q) => p.name.localeCompare(q.name));
  return `<div class="dsec rvs"><h3>You against your rivals</h3>
    ${riv.length ? `<div class="ct"><table><thead><tr><th>Account</th><th>Likes per post</th>${hasPrev() ? `<th>Since ${prevDate()}</th>` : ''}<th>For its size</th><th>Followers</th>${hasPrev() ? `<th>Since ${prevDate()}</th>` : ''}<th></th></tr></thead><tbody>
      ${L.map(a => { const c = change(a), me = a === b; return `<tr class="${me ? 'me' : ''}"><td>${me ? `<b>${esc(a.name)}</b>` : `<button class="lk" data-open="${a.hd}">${esc(a.name)}</button>`}</td><td><b>${fmtN(a.avgLikes)}</b></td>${hasPrev() ? `<td>${mv(c.likes)}</td>` : ''}<td>${ratioTxt(vsSize(a))}</td><td>${fmtK(a.followers)}</td>${hasPrev() ? `<td>${mv(c.followers, 1)}</td>` : ''}<td>${me ? '' : `<button class="rx" data-rvrm="${a.hd}" aria-label="Remove ${esc(a.name)} from your rivals">×</button>`}</td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="note">No rivals picked yet.</p>'}
    <div class="rvadd">${riv.length < MAX_RIVALS ? `<select data-rvadd aria-label="Add a rival"><option value="">+ Add a rival</option>${opts.map(a => `<option value="${a.hd}">${esc(a.name)} (${esc(a.handle)})</option>`).join('')}</select>` : '<span class="note" style="margin:0">Five is the limit. Remove one to swap.</span>'}${rivalEdits[b.hd] ? '<button class="linkbtn" data-act="rvreset">Back to our picks</button>' : ''}</div>
    <p class="note">Likes per post is a typical post, with viral outliers trimmed. For its size: 1.0× is normal for that follower count.${hasPrev() ? ` The two 90-day windows overlap, so read changes as a signal. n/a means one scan saw too few posts to compare.` : ''}</p></div>`;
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
