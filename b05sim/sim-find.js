/* SIM v2.6 (B-06 v4.53 · 2026-12-28): 「📋 B-06 を 表示」 = 強調中の ブッキングも B-06 で 選ぶ・日付の 「B-06」 = B-06 で その 日付を 検索・古い B-06 は 再読み込みの 案内
   v2.5 (B-06 v4.52 · 2026-12-28): 「未手配」 の 項目にも 説明の 小窓 (文は sim-plan.js の SIM.unpTip)
   v2.4 (B-06 v4.51 · 2026-12-28): 🔗 を クリック → 同じ ブッキングの 強調を 残し (keep)、強調の 項目が なるべく 全部 見える 所まで 上下に スクロール (fit)・見えない 分は ▲▼ の 件数
   v2.3 (B-06 v4.48 · 2026-12-28): 🔗 の 小窓は 強調中の 同じ ブッキングの 項目も 隠さない 所に 出す (tipSpot)
   v2.2 (B-06 v4.46 · 2026-12-28): 🔗・「未」 の 説明 = 自前の 小窓 (#sim-tip)。その 日の 枠の 外の 横に 出して 予定の 行を 隠さない
   v2.1 (v4.45): 🔗 番号を クリック → B-06 の 窓で その ブッキングを 選択 (下の goB06 — 番号を 知らせる だけ)
   v2.0 (v4.44): 🔗 番号に マウスを のせると この月の 同じ ブッキングを 強調 (下の hover)
   v1.9 (v4.43): Booking 番号 検索 (見た目 だけ・書き込み なし)。
   カレンダーの 行 (sim-layer.js が 付けた data-b = その 行の Booking no.) の うち 合う もの = 赤い 太字・ほかは 薄く。
   比べ方は B-06 の 検索と 同じ cpNorm (全角・大小文字・記号・空白を 無視)・部分一致。ほかの 月は B-06 の QTY の 日付で 前後 3 か月を 調べる (読む だけ) */
(function(){
  'use strict';
  const SIM = window.SIM;
  if(!SIM || typeof renderCalendar !== 'function') return;
  const str = v => v == null ? '' : String(v);
  const cpNorm = s => str(s).normalize('NFKC').toUpperCase().replace(/[^A-Z0-9\u3040-\u30ff\u4e00-\u9fff]/g, '');
  const p2 = n => String(n).padStart(2, '0');
  const curYm = () => S.currentYear + '-' + p2(S.currentMonth);
  const shift = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
  const box = () => document.getElementById('sim-q');
  const q = () => cpNorm(box() ? box().value : '');
  const hit = (b, k) => str(b).split('\n').some(x => cpNorm(x).includes(k));
  let wide = null, seq = 0, timer = 0, others = '';   /* wide = {ym, at, p}: 前後 3 か月の B-06 スロット */

  function paint(){
    const grid = document.getElementById('calGrid'), k = q(); if(!grid) return;
    grid.classList.toggle('sim-find', !!k);
    let n = 0;
    grid.querySelectorAll('.sched-item, .sim-ln, .sim-unarr').forEach(e => { const on = !!k && hit(e.dataset.b, k); e.classList.toggle('sim-hit', on); if(on && !e.classList.contains('sim-ln')) n++; });
    const x = document.getElementById('sim-q-x'), r = document.getElementById('sim-q-r'); if(x) x.style.display = box() && box().value ? '' : 'none';
    if(r) r.innerHTML = k ? '<span>この月 <b>' + n + '</b>件</span>' + others : '';
  }
  async function far(){
    const k = q(), my = ++seq, ym = curYm(); if(!k){ others = ''; paint(); return; }
    let h = '';
    try{
      const api = SIM.opener && !SIM.opener.closed ? SIM.opener.B6SIM : null; if(!api) throw new Error('B-06');
      if(!wide || wide.ym !== ym || Date.now() - wide.at > 300e3){
        const a = shift(ym, -3), b = shift(ym, 3), last = new Date(+b.slice(0, 4), +b.slice(5, 7), 0).getDate();
        wide = {ym:ym, at:Date.now(), p:SIM.net.cap(api.slots(a + '-01', b + '-' + p2(last)), 60e3, 'B-06 の 応答が ありません')};
      }
      const L = await wide.p, C = new Map();
      if(my !== seq) return;
      L.forEach(x => { const m = str(x.d).slice(0, 7); if(m === ym || Math.abs((+m.slice(0, 4) - +ym.slice(0, 4)) * 12 + +m.slice(5) - +ym.slice(5)) > 3 || !SIM.portOk(x.port) || !hit(x.bkgRaw, k)) return; C.set(m, (C.get(m) || 0) + 1); });
      h = Array.from(C.keys()).sort().map(m => '<button type="button" class="sim-q-go" data-ym="' + m + '" title="押すと その 月へ（B-06 の QTY の 日付）">→ ' + (+m.slice(0, 4)) + '年' + (+m.slice(5)) + '月 ' + C.get(m) + '件</button>').join('');
    }catch(e){ if(my !== seq) return; wide = null; h = '<span title="B-06 の タブを 確かめて ください">ほかの 月は 調べられません</span>'; }
    others = h; paint();
  }
  const soon = ms => { clearTimeout(timer); seq++; others = ''; timer = setTimeout(far, ms); };
  function clear(){ const b = box(); if(!b) return; b.value = ''; soon(0); paint(); }
  function go(ym){ S.currentYear = +ym.slice(0, 4); S.currentMonth = +ym.slice(5) - 1; changeMonth(1); }   /* 元の 月移動 (読み込み も) を 使う */

  function setup(){
    const bar = document.getElementById('ctrlBar'), bk = document.getElementById('bkgFilter'); if(!bar || !bk || box()) return;
    const w = document.createElement('span'); w.id = 'sim-q-w';
    w.innerHTML = '<span class="sim-q-b"><input type="text" id="sim-q" name="simq' + Date.now() + '" autocomplete="off" spellcheck="false" placeholder="🔍 BKG 番号" title="Booking 番号の 一部で 検索（Esc = 消す）"><button type="button" id="sim-q-x" title="消す (Esc)" style="display:none">✕</button></span><span id="sim-q-r"></span>';
    bk.after(w);
    box().addEventListener('input', () => { soon(400); paint(); });
    document.getElementById('sim-q-x').addEventListener('click', () => { clear(); box().focus(); });
    w.addEventListener('click', ev => { const b = ev.target.closest('.sim-q-go'); if(b) go(b.dataset.ym); });
    document.addEventListener('keydown', ev => { if(ev.key === 'Escape' && keep && !document.querySelector('.modal-overlay.open, #sim-pick')){ keepOff(); return; }
      if(ev.key !== 'Escape' || ev.isComposing || !box().value || document.querySelector('.modal-overlay.open, #sim-pick')) return; ev.preventDefault(); clear(); });
  }

  /* 🔗 番号 (COMPASS の 行・SIM の 一覧) に マウス → 同じ 番号の 項目 = 枠 + 地の 色・ほかは 少し 薄く。検索中は 枠 だけ (検索の 見た目が 先) */
  let hov = null;
  const keysOf = el => { const it = el.closest('.sched-item, .sim-ln'); return new Set(str(it && it.dataset.b).split('\n').map(cpNorm).filter(Boolean)); };
  function mark(K){   /* K の 番号の 項目 だけ 強調 (空 = 消す) */
    const g = document.getElementById('calGrid'); if(!g) return; const on = !!K && K.size > 0, same = b => K.has(cpNorm(b));
    g.querySelectorAll('.sched-item, .sim-ln, .sim-unarr').forEach(e => e.classList.toggle('sim-hov', on && str(e.dataset.b).split('\n').some(same))); g.classList.toggle('sim-hovon', on);
  }
  function hoverOff(){ hov = null; mark(keep && keep.K); }   /* クリックで 残した 強調が あれば それに 戻す */
  function hoverOn(el){ hov = el; mark(keysOf(el)); }

  /* クリックした 強調を 残す: 次の クリック・Esc・何も ない 所の クリック まで。keep = {K} */
  let keep = null, still = null, edgeT = 0;   /* still = 自動の スクロールの 後 マウスが 本当に 動く まで 小窓を 出さない (その 場所) */
  const scroller = () => document.querySelector('.calendar-col');
  function keepOff(){ if(!keep) return; keep = null; if(!hov) mark(null); edges(); }
  /* 残した 強調の 項目 (入れ子は 外側 だけ) の 位置 = スクロールの 中身の 座標 */
  function spots(){
    const sc = scroller(), g = document.getElementById('calGrid'); if(!sc || !g || !keep) return []; const t0 = sc.getBoundingClientRect().top + sc.clientTop - sc.scrollTop;
    return Array.from(g.querySelectorAll('.sched-item, .sim-ln, .sim-unarr')).filter(e => str(e.dataset.b).split('\n').some(b => keep.K.has(cpNorm(b)))).filter((e, i, A) => !A.some(o => o !== e && o.contains(e)))
      .map(e => { const r = e.getBoundingClientRect(); return {e:e, t:r.top - t0, b:r.bottom - t0}; }).filter(x => x.b > x.t).sort((a, b) => a.t - b.t);
  }
  /* 本当に 見える 範囲: 枠の 下が 窓の 外に 出る 画面も ある。a = 枠の 上から の ずれ・h = 高さ・t = 画面の 上 */
  function view(sc){
    const R = sc.getBoundingClientRect(); let t = Math.max(0, R.top), b = Math.min(window.innerHeight, R.top + sc.clientHeight);
    for(let p = sc.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) if(/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowY)){ const r = p.getBoundingClientRect(); t = Math.max(t, r.top); b = Math.min(b, r.bottom); }
    return {a:t - R.top, h:Math.max(0, b - t), t:t, l:R.left};
  }
  const PAD = 26;   /* ▲▼ の 表示の 分の 余白 */
  function slide(sc, to){
    to = Math.round(Math.max(0, Math.min(to, sc.scrollHeight - sc.clientHeight))); if(Math.abs(to - sc.scrollTop) < 2) return;
    tipOff(); still = {x:ptr.x, y:ptr.y}; sc.scrollTo({top:to, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  }
  function fit(line){
    const sc = scroller(), L = spots(); if(!sc || !L.length) return; const v = view(sc), H = v.h, cur = sc.scrollTop, max = Math.max(0, sc.scrollHeight - sc.clientHeight), cl = y => Math.max(0, Math.min(y - v.a, max));
    const inn = (x, s) => x.t >= s + v.a - 1 && x.b <= s + v.a + H + 1, seen = s => L.filter(x => inn(x, s)).length;
    if(seen(cur) === L.length) return;
    const me = L.find(x => x.e === line || x.e.contains(line)) || L[0], C = [cur];
    L.forEach(x => C.push(cl(x.t - PAD), cl(x.b + PAD - H), cl(x.t - 2), cl(x.b + 2 - H)));
    let best = null;   /* 押した 行は 必ず 見える 所の うち いちばん 多く 入る → いちばん 動かない */
    C.forEach(s => { if(me.b - me.t < H && !inn(me, s)) return; const n = seen(s), d = Math.abs(s - cur); if(!best || n > best.n || (n === best.n && d < best.d)) best = {s:s, n:n, d:d}; });
    if(best) slide(sc, best.s);
  }
  /* 見えない 強調の 件数: 上の 端 「▲ n件」・下の 端 「▼ n件」。押すと その方へ */
  function edges(){
    const sc = scroller(); if(!sc) return; const L = spots(), v = view(sc), H = v.h, s = sc.scrollTop + v.a;
    [['up', '▲', L.filter(x => x.t < s - 1)], ['dn', '▼', L.filter(x => x.t >= s - 1 && x.b > s + H + 1)]].forEach(([k, m, A]) => {
      let b = document.getElementById('sim-edge-' + k); if(!A.length || H < 60){ if(b) b.style.display = 'none'; return; }
      if(!b){ b = document.createElement('button'); b.type = 'button'; b.id = 'sim-edge-' + k; b.className = 'sim-edge'; b.title = '同じ ブッキング — 押すと そこへ スクロール'; document.body.appendChild(b);
        b.addEventListener('click', () => { const S1 = scroller(), P = spots(), w = view(S1), h = w.h, c = S1.scrollTop + w.a;
          if(k === 'up'){ const o = P.filter(x => x.t < c - 1); if(o.length) slide(S1, Math.max(o[0].t - PAD, Math.max(...o.map(x => x.b)) + PAD - h) - w.a); }
          else { const o = P.filter(x => x.b > c + h + 1); if(o.length) slide(S1, Math.min(Math.max(...o.map(x => x.b)) + PAD - h, o[0].t - PAD) - w.a); } }); }
      b.textContent = m + ' ' + A.length + '件'; b.style.display = 'block'; b.style.left = Math.round(v.l + sc.clientWidth / 2 - b.offsetWidth / 2) + 'px';
      b.style.top = Math.round(k === 'up' ? v.t + 3 : v.t + H - b.offsetHeight - 3) + 'px';
    });
  }
  /* v4.54: 右の 列を たたむ・開く (sim-cal.js の foldCol) = カレンダーの 幅が 変わる → 小窓を 閉じ、見て いた 週を その まま・強調が あれば 合わせ直す。change = 幅を 変える 関数 */
  SIM.relayout = function(change){
    tipOff(); const sc = scroller(), g = document.getElementById('calGrid'); if(!sc || !g){ change(); return; }
    const t = () => sc.getBoundingClientRect().top + view(sc).a, y0 = t(), c = sc.scrollTop > 0 && Array.from(g.children).find(x => x.getBoundingClientRect().bottom > y0 + 4), r0 = c && c.getBoundingClientRect(), f = c ? (y0 - r0.top) / r0.height : 0;
    change();
    if(c){ const r = c.getBoundingClientRect(); sc.scrollTop += r.top + Math.max(0, f) * r.height - t() + (f < 0 ? f * r0.height : 0); }
    if(keep) fit(keep.line || g); edges();
  };
  const edgeSoon = () => { if(!edgeT) edgeT = requestAnimationFrame(() => { edgeT = 0; edges(); }); };
  const ptr = {x:-1, y:-1};
  document.addEventListener('scroll', edgeSoon, true); window.addEventListener('resize', edgeSoon);
  /* 説明の 小窓: 右 → 左 → 下 → 上 の 順に 入る 所。窓の 外には 出さない。マウスが 小窓へ 移る 間 (少し) は 消さない */
  let tipEl = null, tipT = 0;
  const tEsc = s => str(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  function tipText(el){
    const un = el.classList.contains('sim-unarr'), L = [un && SIM.unpTip ? SIM.unpTip(el.dataset.slot) : el.dataset.tip || ''];
    el.querySelectorAll('[title]').forEach(e => { if(!e.classList.contains('sim-cand') && e.title) L.push('⚠ ' + e.title); });
    if(!un && !el.classList.contains('sim-db')){
      const it = el.closest('.sched-item, .sim-ln'), K = new Set(str(it && it.dataset.b).split('\n').map(cpNorm).filter(Boolean));
      if(K.size){ const T = SIM.bkTrucks(b => K.has(cpNorm(b))); L.push('この月 ' + T.n + '台' + (T.days.length ? ' (' + T.days.slice(0, 8).join('·') + (T.days.length > 8 ? '…' : '') + ')' : '')); }
      if(el.dataset.go) L.push('クリック: B-06 で 選択');
    }
    return L.filter(Boolean).join('\n');
  }
  /* 🔗 の 小窓の 場所: 強調中の 項目 (画面に 見える 分)・マウスの 行・その 日の 行 を 1 つも 隠さない 最初の 所。
     順番 = 枠の 右 → 左 (高さは マウスの 行に 近い 順) → 下 → 上 → 枠の 中の 余白 (下・上) → 画面の 四隅。どこも だめ = 隠す 強調の 数が いちばん 少ない 所 (マウスの 行は 隠さない) */
  function tipSpot(el, c, e, w, h, W, H, G, M){
    const grid = document.getElementById('calGrid'), P = 3, cl = (v, hi) => Math.max(M, Math.min(v, hi));
    let V = {l:0, t:0, r:W, b:H};   /* 見える 範囲 = 窓 と スクロールする 枠 */
    for(let p = grid; p && p !== document.body && p !== document.documentElement; p = p.parentElement) if(/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflow)){ const r = p.getBoundingClientRect(); V = {l:Math.max(V.l, r.left), t:Math.max(V.t, r.top), r:Math.min(V.r, r.right), b:Math.min(V.b, r.bottom)}; }
    const line = el.closest('.sched-item, .sim-ln') || el, cell = el.closest('.cal-cell') || grid, K = new Map();
    const put = (x, k) => { const r = x.getBoundingClientRect(), o = {l:Math.max(r.left, V.l) - P, t:Math.max(r.top, V.t) - P, r:Math.min(r.right, V.r) + P, b:Math.min(r.bottom, V.b) + P, k:k}; if(o.r - o.l > 2*P && o.b - o.t > 2*P) K.set(x, o); };
    cell.querySelectorAll('.sched-item, .sim-ln, .sim-unarr').forEach(x => put(x, 1));
    grid.querySelectorAll('.sim-hov').forEach(x => put(x, 1000));
    put(line, 1e6);
    const B = Array.from(K.values()), cost = (x, y, q) => B.reduce((t, o) => t + (x < o.r - q && x + w > o.l + q && y < o.b - q && y + h > o.t + q ? o.k : 0), 0);   /* q = 余白 P を 引く 分 */
    const yM = H - h - M, xM = W - w - M, y0 = cl(e.top - 4, yM), L = [];
    const side = (x, s) => { if(x < M || x > xM) return;
      const ys = [y0]; B.forEach(o => { if(x < o.r && x + w > o.l) ys.push(o.b + 1, o.t - h - 1); });
      ys.filter(y => y >= M && y <= yM && y + h > c.top && y < c.bottom).sort((a, b) => Math.abs(a - y0) - Math.abs(b - y0)).forEach(y => L.push([x, y, s])); };
    side(c.right + G, 'right'); side(c.left - G - w, 'left');
    const xs = [cl(e.left, xM), cl(c.right - w, xM), cl(c.left, xM)];
    if(c.bottom + G + h <= H - M) xs.forEach(x => L.push([x, c.bottom + G, 'below']));
    if(c.top - G - h >= M) xs.forEach(x => L.push([x, c.top - G - h, 'above']));
    [c.bottom - h - 2, c.top + 2].forEach(y => { if(y >= M && y <= yM) xs.forEach(x => L.push([x, y, 'inside'])); });
    [[xM, M], [xM, yM], [M, M], [M, yM]].forEach(([x, y]) => L.push([cl(x, xM), cl(y, yM), 'corner']));
    const free = L.find(p => !cost(p[0], p[1], 0)); if(free) return free;
    let best = null, bc = Infinity;
    for(const p of L){ const k = cost(p[0], p[1], P); if(k < bc){ best = p; bc = k; if(!k) break; } }   /* 余白 なしで 本当に 重なる 数 */
    return best;
  }
  function tipShow(el){
    let d = document.getElementById('sim-tip'); if(!d){ d = document.createElement('div'); d.id = 'sim-tip'; d.setAttribute('role', 'tooltip'); document.body.appendChild(d); }
    d.innerHTML = tipText(el).split('\n').map(x => '<div>' + tEsc(x) + '</div>').join('');
    d.style.left = d.style.top = '0px'; d.style.display = 'block';
    const c = (el.closest('.cal-cell') || el).getBoundingClientRect(), e = el.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight, W = document.documentElement.clientWidth, H = window.innerHeight, G = 6, M = 4;
    const cl = (v, hi) => Math.max(M, Math.min(v, hi));
    let x, y, s;
    if(!el.classList.contains('sim-db')) [x, y, s] = tipSpot(el, c, e, w, h, W, H, G, M);
    else if(c.right + G + w <= W - M){ s = 'right'; x = c.right + G; } else if(c.left - G - w >= M){ s = 'left'; x = c.left - G - w; }
    if(y != null){}
    else if(s) y = cl(e.top - 4, H - h - M);
    else { x = cl(e.left, W - w - M); if(c.bottom + G + h <= H - M){ s = 'below'; y = c.bottom + G; } else { s = 'above'; y = cl(c.top - G - h, H - h - M); } }
    d.style.left = Math.round(x) + 'px'; d.style.top = Math.round(y) + 'px'; d.dataset.side = s;
  }
  function tipOff(){ clearTimeout(tipT); tipT = 0; tipEl = null; const d = document.getElementById('sim-tip'); if(d) d.style.display = 'none'; if(hov) hoverOff(); }
  const tipSoon = () => { if(tipEl && !tipT) tipT = setTimeout(tipOff, 220); };
  const tipOver = ev => { ptr.x = ev.clientX; ptr.y = ev.clientY; if(still){ if(Math.abs(ptr.x - still.x) < 3 && Math.abs(ptr.y - still.y) < 3) return; still = null; }
    const t = ev.target.closest ? ev.target : null; if(!t) return;
    if(t.closest('#sim-tip')){ clearTimeout(tipT); tipT = 0; return; }
    const el = t.closest('#calGrid .sim-cpb, #calGrid .sim-lk, #calGrid .sim-db, #calGrid .sim-unarr'); if(!el){ tipSoon(); return; }
    clearTimeout(tipT); tipT = 0; if(el === tipEl) return;
    if(hov) hoverOff(); tipEl = el; if(!el.matches('.sim-db, .sim-unarr')) hoverOn(el); tipShow(el); };
  document.addEventListener('mouseover', tipOver); document.addEventListener('mousemove', tipOver);   /* mousemove = スクロールで 消えた 後 同じ 行の 上で 動かした 時 */
  document.addEventListener('mouseleave', tipSoon);
  document.addEventListener('scroll', ev => { if(tipEl && !(ev.target.closest && ev.target.closest('#sim-tip'))) tipOff(); }, true);
  window.addEventListener('resize', tipOff); window.addEventListener('blur', tipSoon);

  /* 🔗 番号を クリック → この SIM を 開いた B-06 に 番号だけ 知らせる (postMessage)。B-06 の 窓は 前に 出さない・予定の 窓も 開かない。
     番号が 2 つ以上の 行は 押す たびに 次の 番号。B-06 は 結果を 返す (state) — 返事が なければ 古い 版 */
  let goId = 0, goT = 0, goLast = '', goIx = 0, want = null;
  const NEED = [4, 53], OLD = 'B-06 を 再読み込みしてください';   /* この SIM が 要る B-06 の 版 (古い 版 には ver が ない) */
  function live(){ const w = SIM.opener; try{ return !!w && !w.closed && w.B6SIM ? w : null; }catch(e){ return null; } }
  function oldB6(){ const w = live(); if(!w) return false; let v = []; try{ v = str(w.B6SIM.ver).split('.').map(Number); }catch(e){} return !(v[0] > NEED[0] || (v[0] === NEED[0] && v[1] >= NEED[1])); }
  function paintOld(){ const e = document.getElementById('sim-b6old'); if(e) e.style.display = oldB6() ? '' : 'none'; }
  setInterval(paintOld, 3000); window.addEventListener('focus', paintOld);
  /* B-06 へ 知らせる。ms = B-06 を 今 開いた 時 用: 読み終わる まで (その 間だけ) くり返す */
  function tell(msg, ms){ want = {msg:msg, end:Date.now() + (ms || 0)}; post(); }
  function post(){
    if(!want) return; const id = ++goId, more = Date.now() < want.end, w = live(); clearTimeout(goT);
    if(w) try{ w.postMessage(Object.assign({id:id}, want.msg), location.origin); }catch(e){ if(!more){ say('B-06 に 知らせられません', 'err'); return; } }
    goT = setTimeout(() => { if(id !== goId) return; if(more) post(); else say(oldB6() ? OLD : 'B-06 から 返事が ありません — ' + OLD); }, more ? 2e3 : 10e3);
  }
  /* 前に 出す + (あれば) 知らせる */
  async function show(msg){
    const r = await SIM.backToB06(); if(r === null) return; paintOld();
    if(r === false && oldB6()){ say(OLD, 'warn'); if(msg && msg.type !== 'b05sim-select') return; }
    if(msg) tell(msg, r ? 90e3 : live() ? 0 : 60e3);
  }
  SIM.showB06 = () => show(keep && keep.no ? {type:'b05sim-select', bkg:keep.no, stay:true} : null);
  const say = (m, t) => toast(m, t || 'info');
  function goB06(el){
    const L = str(el.dataset.go).split('\n').filter(Boolean); if(!L.length){ say('Booking 番号が まだ ないので B-06 で 選べません'); return; }
    goIx = goLast === el.dataset.go ? (goIx + 1) % L.length : 0; goLast = el.dataset.go;
    if(!live()) say('B-06 が 開いていません — 上の「📋 B-06 を 表示」で 開けます'); else tell({type:'b05sim-select', bkg:L[goIx]});
    return L[goIx];
  }
  SIM.goB06 = goB06; SIM.goYm = go;   /* 上の 「未手配」 の 一覧 (sim-plan.js) も 同じ 道を 使う */
  const GO_TX = {none:'B-06 に この 番号は ありません',
    editing:'B-06 で 入力中です — 入力を 終えてから もう一度', wait:'B-06 は 読み込み中です — 少し 待って もう一度', err:'B-06 で 探せませんでした — もう一度 押してください'};
  window.addEventListener('message', ev => {
    const d = ev.data; if(ev.origin !== location.origin || ev.source !== SIM.opener || !d || d.type !== 'b05sim-select-r' || d.id !== goId) return;
    clearTimeout(goT); if(d.state === 'wait' && want && Date.now() < want.end){ goT = setTimeout(post, 1500); return; }
    want = null; if(Object.prototype.hasOwnProperty.call(GO_TX, d.state)) say(GO_TX[d.state]);
  });
  document.addEventListener('click', ev => {
    const db = ev.target.closest && ev.target.closest('.sim-dayb'); if(db){ ev.stopPropagation(); ev.preventDefault(); show({type:'b05sim-date', d:db.dataset.d}); return; }
    const t = ev.target.closest ? ev.target : null, el = t && !t.closest('.sim-cand') && t.closest('#calGrid .sim-cpb, #calGrid .sim-lk'); 
    if(!el){ if(t && !t.closest('.sim-edge, #sim-tip, #sim-back, #sim-pc-x, #sim-pc-s')) keepOff(); return; }
    ev.stopPropagation(); ev.preventDefault(); ptr.x = ev.clientX; ptr.y = ev.clientY;
    const K = keysOf(el); keep = K.size ? {K:K, line:el.closest('.sched-item, .sim-ln') || el} : null; mark(keep && keep.K); fit(el.closest('.sched-item, .sim-ln') || el); edges(); const no = goB06(el); if(keep) keep.no = no;
  }, true);

  /* 日付の 見出しの 「B-06」 (マウスを のせた 時 だけ) */
  function dayBtns(){
    const C = document.getElementById('calGrid').children;
    getMonthDays(S.currentYear, S.currentMonth).forEach(({date}, i) => { const h = C[i] && C[i].querySelector('.cell-header'), d = h && h.querySelector('.cell-date'); if(!d || date.getMonth() + 1 !== S.currentMonth) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sim-dayb'; b.textContent = 'B-06'; b.dataset.d = date.getFullYear() + '-' + p2(date.getMonth() + 1) + '-' + p2(date.getDate()); b.title = 'B-06 で この 日付を 検索'; d.after(b); });
  }
  const _rc = renderCalendar;
  let ym0 = '';
  renderCalendar = function(){
    tipOff();
    const r = _rc.apply(this, arguments);
    try{ setup(); dayBtns(); paintOld(); const ym = curYm(); if(ym !== ym0){ ym0 = ym; if(q()) soon(0); } paint(); if(keep) mark(keep.K); edges(); }catch(e){ console.warn('[B-05 SIM] 検索', e); }
    return r;
  };

  const css = document.createElement('style');
  css.textContent = '#sim-q-w{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}.sim-q-b{position:relative;display:inline-block}'
    + '#sim-q{background:var(--surface2);border:1px solid var(--border);color:var(--text);padding:6px 24px 6px 10px;border-radius:8px;font-size:12px;width:150px;font-family:inherit}#sim-q:focus{outline:none;border-color:var(--accent)}'
    + '#sim-q-x{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--text3);cursor:pointer;font-size:12px;padding:2px 4px}'
    + '#sim-q-r{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--text2);flex-wrap:wrap}'
    + '.sim-q-go{border:1px solid var(--accent);background:none;color:var(--accent);border-radius:6px;font-size:11px;font-weight:700;padding:2px 7px;cursor:pointer;font-family:inherit}.sim-q-go:hover{background:var(--accent);color:#fff}'
    + '.sim-find .sched-item:not(.sim-hit),.sim-find .sim-ln:not(.sim-hit),.sim-find .sim-unarr:not(.sim-hit),.sim-find .kari-section,.sim-find .sim-unreg{opacity:.3;filter:grayscale(1)}'
    + '#sim-tip{position:fixed;display:none;z-index:900;box-sizing:border-box;width:max-content;max-width:280px;padding:7px 10px;border-radius:7px;background:#fff;color:#212529;border:1px solid #ced4da;box-shadow:0 4px 16px rgba(0,0,0,.35);font-size:12px;line-height:1.5;font-weight:400;overflow-wrap:anywhere}#sim-tip div+div{margin-top:1px}.sim-db{cursor:help}'
    + '.sim-cpb,.sim-lk{cursor:pointer}.sim-cpb:hover,.sim-lk:hover{text-decoration:underline}.sim-hov{outline:2px solid #f59f00;outline-offset:-1px;border-radius:3px}#calGrid.sim-hovon:not(.sim-find) .sim-hov{background:rgba(245,159,0,.28)!important}'
    + '#calGrid.sim-hovon:not(.sim-find) :is(.sched-item,.sim-ln,.sim-unarr):not(.sim-hov){opacity:.5}'
    + '.sim-dayb{display:none;flex:none;margin:0 auto 0 4px;border:1px solid #1c7ed6;background:#1c7ed6;color:#fff;border-radius:4px;font-size:9px;line-height:12px;font-weight:700;padding:0 4px;cursor:pointer;font-family:inherit}.cal-cell:hover .sim-dayb,.sim-dayb:focus-visible{display:block}.cal-cell.sun .sim-dayb{margin:0;padding:0 2px;font-size:8px}@media(max-width:1350px){.cell-header{position:relative}.sim-dayb{position:absolute;left:3px;top:100%;margin:1px 0 0;z-index:3}.cal-cell.sun .sim-dayb{left:1px;top:6px;margin:0}}'
    + '.sim-edge{position:fixed;display:none;z-index:120;border:1px solid #f59f00;background:#f59f00;color:#212529;border-radius:12px;padding:1px 10px;font-weight:700;font-size:12px;line-height:1.5;font-family:inherit;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35)}'
    + '.sim-hit,.sim-hit *:not(.sim-bd):not(.match-badge){color:#ff6b6b!important;font-weight:700!important}[data-theme]:not([data-theme="dark"]) .sim-hit,[data-theme]:not([data-theme="dark"]) .sim-hit *:not(.sim-bd):not(.match-badge){color:#d6121f!important}';
  document.head.appendChild(css);
})();
