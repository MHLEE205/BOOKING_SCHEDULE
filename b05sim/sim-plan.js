/* SIM v1.6 (B-06 v4.52 · 2026-12-28): 右の 「未手配 店頭」 パネル → カレンダーへ (合計・ほかの 日付 = 項目の 小窓 unpTip・カレンダーに 出ない もの = 上の 1 行 paintLine)
   v1.5 (B-06 v4.32 · 2026-12-24): COMPASS 連結 の 本数も 手配に 数える・窓に 「COMPASS で 連結済」
   v1.4 (v4.31): 作業・ドレー の 渡し条件が ルールと 違う 時は ⚠ 要確認 (chk)
   v1.3 (v4.30): 渡し条件は B-06 の 例外ルールの 後の 扱い (B6SIM の inc・einc)・港渡し の 行は 対象外
   v1.2 (v4.27): 未手配 = CY Cut が 過ぎた 分は ふだん 隠す */
/* B-05 SIM(TEST) 2次 (B-06 v4.10) — sim-plan.js. sim-layer.js・sim-master.js の 後に 読む。
   ① トラック 登録・編集 窓に 「この トラックの ブッキング」 候補 (同じ 営業所・日付 ±2 日・店頭・残 本数 > 0 — 点数順 3 件 + 他を探す)。
      ★ 自動で 連結 しない: 候補が 1 つ でも 「推奨」 の 印 だけ。担当者が 押して 選び、保存で SIM (sim/b05) の links に 入る。
   ② 未手配 店頭: トラックが 足りない B-06 店頭 ブッキング。日付の 欄の 「未手配」 に 出ない もの だけ カレンダーの 上の 1 行に。
   ③ COMPASS プレビュー (書き込み なし): 連結した 予定ごとに、B-06 が 作った 作業・ドレー の 行の どれに ドレー会社・作業日・dray_schedule が 入るか。
   Dataverse・COMPASS への 書き込みは 無い (読み取りは B-06 の B6SIM.ci — 読み取り だけ)。 */
(function(){
  'use strict';
  const SIM = window.SIM;
  if(!SIM || !SIM.mutate || typeof saveSchedule !== 'function') return;

  const esc = v => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const str = v => v == null ? '' : String(v);
  const firstLine = s => str(s).split(/\r?\n/)[0].trim();
  const normBkg = s => firstLine(s).toUpperCase().replace(/\s+/g, '');
  const md = d => { d = str(d).slice(0, 10); return d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : ''; };
  const days = (a, b) => Math.round((Date.parse(str(a).slice(0, 10)) - Date.parse(str(b).slice(0, 10))) / 864e5);
  const curYm = () => S.currentYear + '-' + String(S.currentMonth).padStart(2, '0');
  const monthRange = ym => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return [ym + '-01', ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0')]; };
  const recId = s => s._dvId || s.id;
  const honOfRec = r => +(r.leenai_hon || r.hon) || 0;
  const cpN = s => str(s).replace(/[\s\u3000()（）・\-_.]/g, '').toLowerCase();
  const api = () => { try{ return SIM.opener && !SIM.opener.closed ? SIM.opener.B6SIM : null; }catch(e){ return null; } };
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));

  /* ══ ブッキング ごとの 数 (B-06 の スロット から) ══
     必要 = その ブッキングの 対象 Packer 行の 本数 の 合計 (行の 本数が 無い 時は 日付ごとの 本数)。
     手配 = この 月の B-05 予定 (SIM 込み) の うち その ブッキングに 連結・照合 された ものの 本数。
     店頭 = COMPASS 購買契約の 渡し条件に 店頭 が ある (true) / 港 だけ と 分かって いる (false — 除く) / 分からない (null — 含める) */
  function books(){
    const M = new Map();
    (SIM.b6.slots || []).forEach(x => {
      let B = M.get(x.bookkey);
      if(!B){ B = {bookkey:x.bookkey, bkgRaw:x.bkgRaw, bkg:x.bkg, vessel:x.vessel, cycut:x.cycut, port:x.port, rows:new Map(), slots:[], inc:new Set(), known:0, unknown:0}; M.set(x.bookkey, B); }
      B.slots.push(x);
      const rk = x.rowId || x.packer;
      if(!B.rows.has(rk)) B.rows.set(rk, {hon:+x.hon || 0, packer:x.packer, short:x.short, n:0});
      B.rows.get(rk).n += x.n == null ? 0 : +x.n || 0;
      if(x.inc && x.inc.length){ x.inc.forEach(v => B.inc.add(v)); B.known++; } else B.unknown++;
    });
    const arr = new Map(), cpN = new Map(), res = SIM.match ? SIM.match.res : new Map();
    (S.schedules || []).forEach(r => { const m = res.get(recId(r)); if(m && m.cp) m.cp.forEach(e => { if(e.bookkey){ arr.set(e.bookkey, (arr.get(e.bookkey) || 0) + e.n); cpN.set(e.bookkey, (cpN.get(e.bookkey) || 0) + e.n); } });   /* COMPASS の 1 行 = 1本 */
      else if(m && m.slot) arr.set(m.slot.bookkey, (arr.get(m.slot.bookkey) || 0) + honOfRec(r)); });
    M.forEach(B => {
      let need = 0; B.rows.forEach(r => { need += r.hon > 0 ? r.hon : r.n; });
      B.need = need; B.arranged = arr.get(B.bookkey) || 0; B.remain = need - B.arranged; B.cpN = cpN.get(B.bookkey) || 0;
      B.tento = Array.from(B.inc).some(v => /店頭/.test(v)) ? true : (B.known && !B.unknown ? false : null);
      const cx = B.slots.find(x => x.chk); B.chk = cx ? cx.chk : '';
      B.slots.sort((a, b) => a.d.localeCompare(b.d));
    });
    return M;
  }
  SIM.books = books;

  /* 営業所 (圧縮場) が 同じ か: B-05 の 圧縮場 (= B-06 の Packer 略称 — マスター 別名) / B-06 の Packer 名 (COMPASS 営業所) の 部分一致 */
  function pkHit(P, x){
    if(!P) return false;
    if(x.short && P === x.short) return true;
    let sh = ''; try{ sh = typeof getPackerShort === 'function' ? getPackerShort(P) : ''; }catch(e){}
    if(sh && x.short && sh === x.short) return true;
    const a = cpN(P), b = cpN(x.packer), c = cpN(x.short);
    if(a.length < 2) return false;
    return (b.length >= 2 && (b.includes(a) || a.includes(b))) || (c.length >= 2 && (a.includes(c) || c.includes(a)));
  }
  SIM.pkHit = pkHit;
  const dd = (ds, x) => x.d2 ? (ds >= x.d && ds <= x.d2 ? 0 : Math.min(Math.abs(days(ds, x.d)), Math.abs(days(ds, x.d2)))) : Math.abs(days(ds, x.d));

  /* 候補 — 点数: 日付 (同じ日 +40・1 日差 +15・2 日差 −10)・残 本数が この トラックの 本数 以上 +10・
     入力済みの BKG No. と 同じ +60・CY Cut が 近い (0〜7 日後 +8〜+1)・店頭 と 分かって いる +5 */
  const edN = (ed, bk) => ed && ed.by[bk] || 0;   /* 編集中の トラック 自身の 分 */
  function cands(ds, P, hon, bkgTyped, edit){
    const out = [];
    books().forEach(B => {
      if(B.tento === false && !B.chk) return;   /* 港渡し。⚠ は 要確認 として 出す */
      const hits = B.slots.filter(x => pkHit(P, x)).map(x => ({x:x, dd:dd(ds, x)})).filter(h => h.dd <= 2).sort((a, b) => a.dd - b.dd);
      if(!hits.length) return;
      const rem = B.remain + edN(edit, B.bookkey);
      if(rem <= 0) return;
      const h = hits[0];
      let sc = 100 + (h.dd === 0 ? 40 : h.dd === 1 ? 15 : -10) + (rem >= hon ? 10 : 0) + (bkgTyped && B.bkg && normBkg(bkgTyped) === B.bkg ? 60 : 0) + (B.tento === true ? 5 : 0);
      if(B.cycut){ const c = days(B.cycut, ds); if(c >= 0 && c <= 7) sc += 8 - c; }
      out.push({B:B, x:h.x, dd:h.dd, rem:rem, sc:sc});
    });
    return out.sort((a, b) => b.sc - a.sc || str(a.B.cycut).localeCompare(str(b.B.cycut)));
  }
  SIM.cands = cands;

  /* ══ トラック 窓の 候補 欄 ══ */
  const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  function editInfo(){
    const F = SIM.form; if(!F || !F.editId) return null;
    const r = (S.schedules || []).find(s => s.id === F.editId); if(!r) return null;
    const m = SIM.match && SIM.match.res.get(recId(r));
    if(!m || !(m.slot || m.cp)) return null;
    const by = {}; if(m.cp) m.cp.forEach(e => { if(e.bookkey) by[e.bookkey] = e.n; }); else by[m.slot.bookkey] = honOfRec(r);
    return {by:by, how:m.how};
  }
  function slotLine(B, x, rem){
    return '<b>' + esc(B.bkgRaw || '(BKG 未定)') + '</b>' + (B.vessel ? ' · ' + esc(firstLine(B.vessel)) : '') + (B.cycut ? ' · CY ' + esc(md(B.cycut)) : '')
      + ' · <span class="sim-rem' + (rem > 0 ? '' : ' z') + '">残 ' + esc(rem) + '本 / 必要 ' + esc(B.need) + '本</span>'
      + ' · QTY ' + esc(md(x.d)) + (x.d2 ? '〜' + esc(md(x.d2)) : '') + (x.n != null ? '(' + esc(x.n) + ')' : '')
      + ' <span class="muted">' + esc(x.short || x.packer) + (B.tento === null ? ' · 渡し?' : '') + (x.chk ? ' · <span class="sim-warn" title="' + esc(x.chk) + '">⚠ 要確認</span>' : '') + '</span>';
  }
  function paintCands(){
    const box = document.getElementById('sim-bkc'), F = SIM.form; if(!box || !F) return;
    const ds = S.modalDate || F.ds, P = val('fPacker'), hon = +val('fHon') || 1, ed = editInfo();
    /* 値が 変わって いない 時は 描き直さない (本数を 入れて すぐ 候補を 押すと、離れた 時の change で 描き直され クリックが 消えていた) */
    const sig = [ds, P, hon, val('fBkg'), F.q, F.sel && F.sel.key, F.orig && F.orig.key, F.editId, SIM.b6.slots && SIM.b6.slots.length].join('|');
    if(sig === F.sig && box.firstChild) return;
    F.sig = sig;
    const BM = books();
    const list = cands(ds, P, hon, val('fBkg'), ed);
    const top = list.slice(0, 3);
    const selB = F.sel && BM.get(F.sel.bookkey);
    let h = '<div class="sim-bkc-h">🔗 この トラックの ブッキング <span class="muted">（選ぶと SIM に 連結 — 実 B-05・COMPASS には 書きません）</span></div>';
    if(F.sel) h += '<div class="sim-bkc-sel">✔ 連結: ' + (selB ? slotLine(selB, F.sel, selB.remain + edN(ed, selB.bookkey)) : '<b>' + esc(F.sel.bkgRaw || F.sel.bookkey) + '</b>')
      + ' <button type="button" data-x="clear" title="連結を 外す（保存で 反映）">✕ 解除</button></div>';
    else if(F.orig) h += '<div class="sim-bkc-note">連結を 解除します（保存で 反映）</div>';
    else if(ed && ed.how !== '選択' && ed.how !== 'COMPASS') h += '<div class="sim-bkc-note">自動照合（' + esc(ed.how) + '）中 — 決める ときは 下から 選んでください</div>';
    /* COMPASS で 連結済 (v4.32): 編集 = この トラック / 追加 = 同じ 営業所・±2 日 の ブッキング */
    const eR = F.editId && (S.schedules || []).find(s => s.id === F.editId), cp = eR && SIM.match && SIM.match.cp.get(recId(eR));
    if(cp){ const ng = F.sel && !cp.some(e => e.bookkey ? e.bookkey === F.sel.bookkey : e.bkg && normBkg(e.bkg) === F.sel.bkg);
      h += '<div class="sim-bkc-note sim-cpn">COMPASS で 連結済: <b>' + esc(SIM.cpTxt(cp, honOfRec(eR))) + '</b>' + (ng ? ' <span class="sim-warn">COMPASS と 違う ⚠</span>' : '') + '</div>'; }
    else if(!F.editId && P){ const L = Array.from(BM.values()).filter(B => B.cpN > 0 && B.slots.some(x => pkHit(P, x) && dd(ds, x) <= 2));
      if(L.length) h += '<div class="sim-bkc-note sim-cpn">COMPASS で 連結済: ' + L.slice(0, 5).map(B => '<b>' + esc(B.bkgRaw || '(BKG 未定)') + '</b> ' + B.cpN + '本 / 必要 ' + esc(B.need) + '本').join('・') + (L.length > 5 ? ' ほか ' + (L.length - 5) + ' 件' : '') + '</div>'; }
    if(!P) h += '<div class="sim-bkc-none">圧縮場を 選ぶと 候補が 出ます</div>';
    else if(!top.length) h += '<div class="sim-bkc-none">候補なし（同じ 営業所・±2 日・残 本数 あり の 店頭 ブッキング が ありません）</div>';
    top.forEach((c, i) => {
      const on = F.sel && F.sel.bookkey === c.B.bookkey;
      h += '<button type="button" class="sim-bkc-c' + (on ? ' on' : '') + '" data-k="' + esc(c.x.key) + '">' + (i === 0 ? '<span class="sim-rec" title="点数が いちばん 高い 候補 — 自動では 連結 しません">推奨</span> ' : '')
        + slotLine(c.B, c.x, c.rem) + (c.dd ? ' <span class="muted">(' + (c.dd > 0 ? '±' : '') + esc(c.dd) + '日)</span>' : '') + '</button>';
    });
    h += '<div class="sim-bkc-s"><input type="text" id="sim-bkq" placeholder="他を探す（Booking no.）" value="' + esc(F.q || '') + '">' + searchHtml(F.q, BM, ed) + '</div>';
    box.innerHTML = h;
    const q = document.getElementById('sim-bkq');
    if(F.qFocus){ q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function searchHtml(q, BM, ed){
    const k = normBkg(q); if(!k) return '';
    const hit = Array.from(BM.values()).filter(B => B.bkg && B.bkg.includes(k)).slice(0, 8);
    if(!hit.length) return '<div class="sim-bkc-none">見つかりません（この 月 ±7 日の 関東 TOKYO・YOKOHAMA の B-06 ブッキング だけ）</div>';
    return hit.map(B => { const rem = B.remain + edN(ed, B.bookkey), x = B.slots[0];
      return '<button type="button" class="sim-bkc-c" data-k="' + esc(x.key) + '">' + slotLine(B, x, rem) + (B.tento === false ? ' <span class="sim-warn">港渡し</span>' : '') + '</button>'; }).join('');
  }
  function mountCands(){
    const body = document.getElementById('schedModalBody'), fb = document.getElementById('fBkg');
    if(!body || !fb || document.getElementById('sim-bkc')) return;
    const row = fb.closest('.form-row') || fb.parentNode;
    const box = document.createElement('div'); box.id = 'sim-bkc'; box.className = 'sim-bkc';
    row.parentNode.insertBefore(box, row.nextSibling);
    box.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if(!b) return; ev.preventDefault(); ev.stopPropagation();
      const F = SIM.form; if(!F) return;
      if(b.dataset.x === 'clear'){ F.sel = null; F.qFocus = false; paintCands(); return; }
      const x = (SIM.b6.slots || []).find(s => s.key === b.dataset.k); if(!x) return;
      F.sel = clone(x); F.qFocus = false; paintCands();
    });
    box.addEventListener('input', ev => { if(ev.target.id === 'sim-bkq'){ SIM.form.q = ev.target.value; SIM.form.qFocus = true; paintCands(); } });
    ['fPacker', 'fHon', 'fBkg'].forEach(id => { const el = document.getElementById(id); if(el){ el.addEventListener('change', () => { if(SIM.form) SIM.form.qFocus = false; paintCands(); }); el.addEventListener('input', () => { if(SIM.form) SIM.form.qFocus = false; paintCands(); }); } });
  }

  const _osm = openSchedModal;
  openSchedModal = function(ds){
    const r = _osm.apply(this, arguments);
    SIM.form = {ds:ds, editId:null, sel:null, orig:null, q:''};
    mountCands(); paintCands();
    return r;
  };
  const _edit = editSchedule;
  editSchedule = function(id){
    const r = _edit.apply(this, arguments);
    const F = SIM.form; if(!F) return r;
    F.editId = id; F.sel = null; F.orig = null;
    const s = (S.schedules || []).find(x => x.id === id), m = s && SIM.match && SIM.match.res.get(recId(s));
    if(m && m.slot && m.how === '選択'){ F.orig = clone(m.slot); F.sel = clone(m.slot); }
    paintCands();
    return r;
  };
  /* 未手配 から: その ブッキングを 選んだ 状態に する (保存は 担当者) */
  SIM.planSelect = x => { if(!SIM.form) return; SIM.form.sel = clone(x); paintCands(); };
  const _save = saveSchedule;
  saveSchedule = async function(){
    const F = SIM.form; SIM.pendingLink = null;
    if(F && document.getElementById('sim-bkc')){
      const o = F.orig ? F.orig.key : null, n = F.sel ? F.sel.key : null;
      if(n && n !== o) SIM.pendingLink = {op:'set', slot:clone(F.sel)};
      else if(!n && o) SIM.pendingLink = {op:'clear'};
    }
    SIM.form = null;
    try{ return await _save.apply(this, arguments); }
    finally{ SIM.pendingLink = null; }   /* DV に 送らない 経路 (ローカル だけ) でも 残さない */
  };

  /* ══ 未手配 店頭 (v4.52: 右の パネルは やめた) ══
     日付の 欄に 「未手配」 が 出て いる ブッキングは そこの 小窓 (unpTip)。出て いない もの だけ 上の 1 行に 分けて 出す:
     不足 = この月の 日付の 分が 足りない のに 欄に 出ない (候補の 中・本数 だけ 足りない) / 未定 = 日付の ない QTY / 他の月 = 残りは ほかの 月の 日付 */
  const sp = x => md(x.d) + (x.d2 ? '〜' + md(x.d2) : '') + (x.n != null ? '(' + x.n + ')' : '');
  const undOf = bk => (SIM.b6.undated || []).filter(u => u.bookkey === bk);
  /* その ブッキングの 日付 全部: 読んだ 枠 + (行の 日付 — 前後 7 日より 先の 月も) */
  function allDays(B){
    const L = B.slots.slice(); (B.slots[0].rows || []).forEach(w => w.ds.forEach(x => { if(!L.some(y => y.d === x.d && str(y.d2) === str(x.d2))) L.push(x); }));
    return L.sort((a, b) => a.d.localeCompare(b.d));
  }
  SIM.unpTip = function(key){
    const x = (SIM.b6.slots || []).find(s => s.key === key), B = x && books().get(x.bookkey); if(!B) return '';
    const D = allDays(B), U = undOf(B.bookkey), pk = Array.from(new Set(Array.from(B.rows.values()).map(r => r.short || r.packer))), cy = B.cycut ? days(B.cycut, SIM.today()) : null;
    return ['必要 ' + B.need + '本 / 手配 ' + B.arranged + '本', 'QTY: ' + D.map(sp).concat(U.map(u => '日付未定 ' + u.qty)).join('・'), pk.length > 1 ? '圧縮場: ' + pk.join('・') : '',
      cy != null && cy >= 0 && cy <= 3 ? 'CY Cut まで ' + (cy ? cy + '日' : '今日') : '', B.tento === null ? '渡し条件: 不明' : '', 'クリック: トラックを 追加'].filter(Boolean).join('\n');
  };
  function sortOut(){
    const ym = curYm(), [m0, m1] = monthRange(ym), out = {lack:[], und:[], oth:[], past:0}, M = SIM.match; if(SIM.b6.ym !== ym || !M) return out;
    const inM = x => (x.d2 || x.d) >= m0 && x.d <= m1, BM = books(), card = new Set(M.unarr.filter(x => x.d >= m0 && x.d <= m1).map(x => x.bookkey)), seen = new Set();
    const hide = cy => SIM.isPast(cy) && (out.past++, !SIM.showPast);
    BM.forEach(B => {
      if((B.tento === false && !B.chk) || !(B.remain > 0) || !B.slots.some(inM)) return;
      seen.add(B.bookkey); if(hide(B.cycut) || card.has(B.bookkey)) return;
      const D = allDays(B), far = D.filter(x => !inM(x)).concat(D.filter(x => inM(x) && x.d < m0)), here = B.slots.filter(x => x.d >= m0 && x.d <= m1).reduce((t, x) => t + (+x.n || 0), 0);
      const it = {bk:B.bookkey, no:B.bkgRaw, cycut:B.cycut, vessel:firstLine(B.vessel), pk:Array.from(new Set(Array.from(B.rows.values()).map(r => r.short || r.packer))).join('・'), need:B.need, arr:B.arranged, chk:B.chk, inc:B.tento, q:D.map(sp).concat(undOf(B.bookkey).map(u => '日付未定 ' + u.qty)).join(' ')};
      if(here > B.arranged) out.lack.push(it);
      else if(undOf(B.bookkey).length) out.und.push(it);
      else if(far.length){ const mid = Date.parse(ym + '-15'); it.ym = far.slice().sort((a, b) => Math.abs(Date.parse(a.d) - mid) - Math.abs(Date.parse(b.d) - mid))[0].d.slice(0, 7); out.oth.push(it); }
      else out.lack.push(it);
    });
    /* この月の 枠が ない・日付の ない QTY だけの ブッキング */
    const G = new Map(); (SIM.b6.undated || []).forEach(u => { if(seen.has(u.bookkey) || (BM.get(u.bookkey) && !(BM.get(u.bookkey).remain > 0))) return; (G.get(u.bookkey) || G.set(u.bookkey, []).get(u.bookkey)).push(u); });
    G.forEach((L, bk) => { const u = L[0], k = normBkg(u.bkgRaw), need = L.reduce((t, x) => t + (+x.hon || 0), 0), arr = k ? SIM.bkTrucks(b => normBkg(b) === k).n : 0;
      if((need && arr >= need) || hide(u.cycut)) return;
      out.und.push({bk:bk, no:u.bkgRaw, cycut:u.cycut, vessel:u.vessel, pk:Array.from(new Set(L.map(x => x.short).filter(Boolean))).join('・'), need:need || '?', arr:arr, chk:'', inc:true, q:L.map(x => '日付未定 ' + x.qty).join(' ')}); });
    const by = (a, b) => (a.cycut || '9999').localeCompare(b.cycut || '9999') || str(a.no).localeCompare(str(b.no)); [out.lack, out.und, out.oth].forEach(L => L.sort(by));
    return out;
  }
  let lineOpen = '';   /* 開いて いる 月 */
  function paintLine(){
    const col = document.querySelector('.calendar-col'); if(!col) return;
    let el = document.getElementById('sim-unp');
    if(!el){
      el = document.createElement('div'); el.id = 'sim-unp'; el.className = 'sim-unp'; col.insertBefore(el, col.firstChild);
      el.addEventListener('click', ev => {
        if(ev.target.closest('[data-tg]')){ lineOpen = lineOpen ? '' : curYm(); paintLine(); return; }
        const r = ev.target.closest('[data-bk]'); if(!r) return;
        if(r.dataset.k === 'oth'){ lineOpen = ''; SIM.goYm(r.dataset.ym); } else if(r.dataset.k === 'und') SIM.goB06(r); else { lineOpen = ''; paintLine(); fromPanel(r.dataset.bk); }
      });
      el.addEventListener('change', ev => { if(ev.target.id === 'sim-past'){ SIM.showPast = ev.target.checked; render(); } });
      document.addEventListener('click', ev => { if(lineOpen && !(ev.target.closest && ev.target.closest('#sim-unp'))){ lineOpen = ''; paintLine(); } }, true);
      document.addEventListener('keydown', ev => { if(ev.key === 'Escape' && lineOpen && !document.querySelector('.modal-overlay.open')){ lineOpen = ''; paintLine(); } });
    }
    const O = sortOut(), K = [['lack', '本数不足', O.lack, '押すと その 日付に トラックを 追加（保存は ご自分で）'], ['oth', '他の月', O.oth, '押すと その 月へ'], ['und', '日付未定', O.und, '押すと B-06 で 選択']].filter(k => k[2].length);
    if(lineOpen !== curYm() || !K.length) lineOpen = '';
    el.style.display = K.length || O.past || SIM.showPast ? '' : 'none';
    let h = '<div class="sim-unp-h">' + (K.length ? '<button type="button" data-tg="1" title="日付の 欄に 出ない 未手配 — 押すと 一覧">未手配: ' + K.map(k => k[1] + ' <b>' + k[2].length + '</b>件').join(' · ') + ' ' + (lineOpen ? '▾' : '▸') + '</button>' : '<span>未手配:</span>')
      + (O.past || SIM.showPast ? '<label class="muted" title="CY Cut が 今日より 前の ブッキング（日付の 欄の 未手配 も 一緒に — 開き直すと 隠れます）"><input type="checkbox" id="sim-past"' + (SIM.showPast ? ' checked' : '') + '> 過去も表示（CY Cut 済み ' + O.past + ' 件）</label>' : '') + '</div>';
    if(lineOpen) h += '<div class="sim-unp-l">' + K.map(k => '<div class="sim-unp-g">' + k[1] + ' <span class="muted">' + esc(k[3]) + '</span></div>' + k[2].map(B => { const cyN = B.cycut ? days(B.cycut, SIM.today()) : null;
      return '<div class="sim-unp-r' + (cyN != null && cyN >= 0 && cyN <= 3 ? ' hot' : '') + '" data-k="' + k[0] + '" data-bk="' + esc(B.bk) + '" data-go="' + esc(B.no) + '" data-ym="' + esc(B.ym || '') + '"><b>' + esc(B.no || '(BKG 未定)') + '</b>' + (B.cycut ? ' <span class="sim-cy">CY ' + esc(md(B.cycut)) + '</span>' : '')
        + (B.inc === null ? ' <span class="muted">渡し?</span>' : '') + (B.chk ? ' <span class="sim-warn" title="' + esc(B.chk) + '">⚠ 要確認</span>' : '') + ' <span class="muted">' + esc([B.vessel, B.pk].filter(Boolean).join(' · ')) + '</span><br>必要 <b>' + esc(B.need) + '本</b> / 手配 <b>' + esc(B.arr) + '本</b> <span class="muted">· QTY ' + esc(B.q) + '</span></div>'; }).join('')).join('') + '</div>';
    el.innerHTML = h;
  }
  function fromPanel(bk){
    const B = books().get(bk); if(!B) return;
    const ym = curYm(), [m0, m1] = monthRange(ym), M = SIM.match;
    const un = new Set(M ? M.unarr.map(x => x.key) : []);
    const inM = B.slots.filter(x => (x.d2 || x.d) >= m0 && x.d <= m1);
    const x = inM.find(s => un.has(s.key)) || inM[0] || B.slots[0]; if(!x) return;
    SIM.openUnarr(x.key);
  }

  /* ══ COMPASS プレビュー (書き込み なし) ══ */
  function drayGuidOf(truck){
    const t = str(truck).trim(); if(!t || t === '未定') return null;
    let hit = null;
    try{ Object.entries(DRAY_MASTER_BY_GUID).forEach(([g, d]) => { if(hit) return; const sh = typeof getDrayShort === 'function' ? getDrayShort(d.short) : d.short;
      if(d.short === t || sh === t || d.name === t) hit = {guid:g, name:d.name || d.short}; }); }catch(e){}
    return hit;
  }
  async function openPreview(){
    const M = SIM.match, A = api();
    if(!M){ toast('まだ 読み込み中です', 'info'); return; }
    if(!A || !A.ci){ toast('B-06 の タブが 閉じているため 作業・ドレー を 読めません', 'err'); return; }
    const items = (S.schedules || []).filter(r => str(r.date).startsWith(M.ym)).map(r => ({r:r, m:M.res.get(recId(r))})).filter(o => o.m && o.m.slot && !o.m.cp)   /* COMPASS 連結 = 入力済み なので 出さない */
      .sort((a, b) => a.r.date.localeCompare(b.r.date) || str(a.r.time).localeCompare(str(b.r.time)));
    const nCp = Array.from(M.res.values()).filter(m => m.cp).length;
    const byBk = new Map(); items.forEach(o => { const k = o.m.slot.bookkey; (byBk.get(k) || byBk.set(k, []).get(k)).push(o); });
    let ov = document.getElementById('sim-pv-ov'); if(ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'sim-pv-ov'; ov.className = 'modal-overlay open';
    ov.innerHTML = '<div class="modal" style="width:900px;max-width:96vw"><div class="modal-header"><div><div class="modal-title">🔎 COMPASS 作業・ドレー に 入る 内容（プレビュー）— ' + esc(M.ym) + '</div>'
      + '<div class="modal-date">連結・照合 した 予定 ' + items.length + ' 件' + (nCp ? '・COMPASS に 入力済み ' + nCp + ' 件は 除く' : '') + ' — COMPASS には 書きません（読み取り だけ）</div></div><button class="modal-close" id="sim-pv-x">×</button></div>'
      + '<div class="modal-body" id="sim-pv-b"><div class="muted">作業・ドレー の 行を 読んでいます…</div></div>'
      + '<div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;padding:10px 16px"><button class="btn btn-primary" id="sim-pv-go" disabled title="承認後に 有効に します — 今は 押せません">COMPASS に入力（承認後に有効）</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', ev => { if(ev.target === ov || ev.target.id === 'sim-pv-x') ov.remove(); });
    let h = '';
    if(!items.length) h = '<div class="muted">この 月に B-06 と 連結・照合 した 予定は ありません（トラック 窓で ブッキングを 選んでください）</div>';
    for(const [bk, list] of byBk){
      let ci; try{ ci = clone(await SIM.net.cap(A.ci(bk), 60e3, 'B-06 の 応答が ありません')) || {rows:[]}; }catch(e){ ci = {err:String(e && e.message || e), rows:[]}; }
      const sl = list[0].m.slot, made = (ci.rows || []).filter(r => r.made), ngInc = r => !!(r.einc && r.inc && !(r.inc.includes('店頭') ? /店頭/ : /港/).test(r.einc)), rows = made.filter(r => !/港/.test(r.einc || '') || ngInc(r)), nPort = made.length - rows.length, other = (ci.rows || []).length - made.length, used = new Set();
      h += '<div class="sim-pv-bk"><div class="sim-pv-bh">' + esc(sl.bkgRaw || '(BKG 未定)') + (sl.vessel ? ' · ' + esc(firstLine(sl.vessel)) : '') + (sl.cycut ? ' · CY ' + esc(md(sl.cycut)) : '')
        + ' <span class="muted">— 作業・ドレー ' + (ci.rows || []).length + ' 行（B-06 が 作った 行 ' + made.length + (nPort ? '・うち 港渡し ' + nPort + ' = 対象外' : '') + (other ? '・ほか ' + other : '') + '）</span></div>';
      if(ci.err) h += '<div class="sim-warn">⚠ 作業・ドレー を 読めません: ' + esc(ci.err) + '</div>';
      else if(!ci.cp) h += '<div class="sim-warn">⚠ COMPASS 未入力の ブッキング です — 作業・ドレー の 行は まだ ありません（B-06 で COMPASS 入力 → 🚚 作業・ドレー を 先に）</div>';
      else if(!rows.length && nPort) h += '<div class="sim-warn">⚠ この ブッキングの 行は 港渡し です — ドレーは 使いません</div>';
      else if(!rows.length) h += '<div class="sim-warn">⚠ 作業・ドレー の 行が ありません — B-06 の 🚚 作業・ドレー を 先に</div>';
      if(rows.some(ngInc)) h += '<div class="sim-warn">⚠ 要確認 — 作業・ドレー の 渡し条件が ルールと 違う 行が あります' + (rows.some(r => ngInc(r) && /港/.test(r.inc)) ? '（港 の まま だと 実 B-05 には 出ません）' : '') + '</div>';
      list.forEach(o => {
        const r = o.r, n = honOfRec(r), g = drayGuidOf(r.truck), id = recId(r);
        const take = [];
        rows.forEach(c => { if(take.length < n && !used.has(c.id) && g && c.dray === g.guid.toUpperCase() && c.work_date === r.date){ used.add(c.id); take.push({c:c, same:true}); } });
        rows.forEach(c => { if(take.length < n && !used.has(c.id) && !c.dray && !c.dray_sched){ used.add(c.id); take.push({c:c}); } });
        const ds = /^sim-/.test(id) ? '<span class="muted">（SIM 予定 — 実 B-05 に 登録後）</span>' : /^demo-/.test(id) ? '<span class="muted">（デモ 予定）</span>' : esc(id);
        h += '<div class="sim-pv-r"><div class="sim-pv-rh">' + esc(md(r.date)) + ' ' + esc(str(r.time || 'フリー').slice(0, 5)) + ' <b>' + esc(r.truck) + '</b> ' + esc(r.packer) + ' ' + esc(n) + '本'
          + ' <span class="sim-bd">' + esc(o.m.how) + '</span></div>';
        if(!g) h += '<div class="sim-warn">' + (str(r.truck).trim() === '未定' || !str(r.truck).trim() ? '⚠ ドレー 未定 — ドレー会社を 決めてから' : '⚠ ドレー会社「' + esc(r.truck) + '」の GUID が マスターに ありません') + '</div>';
        if(rows.length && take.length < n) h += '<div class="sim-warn">⚠ 作業・ドレー の 空き 行が 足りません（必要 ' + n + ' / 空き ' + take.length + '）— 本数を 確認</div>';
        if(take.length) h += '<table class="sc-table sim-pv-t"><thead><tr><th>行</th><th>明細</th><th>今</th><th>→ ドレー会社</th><th>→ 作業日</th><th>→ dray_schedule</th></tr></thead><tbody>'
          + take.map(t => '<tr><td title="' + esc(t.c.id) + '">…' + esc(t.c.id.slice(-6)) + '</td><td>' + esc(t.c.det || '—') + (ngInc(t.c) ? ' <span class="sim-warn" title="作業・ドレー: ' + esc(t.c.inc) + ' / ルール: ' + esc(t.c.einc) + '">⚠ 要確認</span>' : '') + '</td><td>' + (t.c.dray ? esc(t.c.dray_name || t.c.dray.slice(0, 8)) + ' ' + esc(md(t.c.work_date)) : '<span class="muted">空き</span>') + '</td>'
            + '<td>' + (g ? esc(g.name) + ' <span class="muted">' + esc(g.guid.slice(0, 8)) + '…</span>' : '—') + '</td><td>' + esc(r.date) + '</td><td>' + ds + '</td></tr>'
            + (t.same ? '' : '')).join('') + '</tbody></table>' + (take.some(t => t.same) ? '<div class="muted" style="font-size:11px">同じ ドレー・作業日 が 入って いる 行は そのまま（入力済み）</div>' : '');
        h += '</div>';
      });
      h += '</div>';
    }
    const b = document.getElementById('sim-pv-b'); if(b) b.innerHTML = h;
  }
  SIM.openPreview = openPreview;

  function toolbarBtn(){
    const w = document.getElementById('sim-tools'); if(!w || document.getElementById('sim-pv')) return;
    const b = document.createElement('button'); b.className = 'btn btn-ghost btn-sm'; b.id = 'sim-pv'; b.textContent = '🔎 COMPASS プレビュー';
    b.title = '連結した 予定が COMPASS 作業・ドレー の どの 行に 入るか（書き込み なし）';
    b.addEventListener('click', openPreview);
    const info = document.getElementById('sim-info'); w.insertBefore(b, info || null);
  }
  const _render = render;
  render = function(){ const r = _render.apply(this, arguments); try{ toolbarBtn(); paintLine(); }catch(e){ console.warn(e); } return r; };

  const css = document.createElement('style');
  css.textContent = '.sim-bkc{margin:6px 0 10px;padding:6px 8px;border:1px dashed #e8590c;border-radius:6px;display:flex;flex-direction:column;gap:4px}'
    + '.sim-bkc-h{font-size:12px;font-weight:700;color:#e8590c}.sim-bkc .muted,.sim-unp .muted,.sim-pv-bk .muted{color:var(--text3);font-weight:400}'
    + '.sim-bkc-c{text-align:left;font-size:11.5px;padding:5px 7px;border:1px solid var(--border);border-radius:5px;background:var(--surface2);color:var(--text);cursor:pointer;font-family:inherit;line-height:1.45}'
    + '.sim-bkc-c:hover{border-color:#e8590c}.sim-bkc-c.on{border-color:#e8590c;background:rgba(232,89,12,.14)}'
    + '.sim-rec{display:inline-block;font-size:10px;font-weight:700;padding:0 4px;border-radius:3px;border:1px solid #e8590c;color:#e8590c}'
    + '.sim-bkc-sel{font-size:11.5px;padding:5px 7px;border-radius:5px;background:rgba(34,197,94,.14);border:1px solid #22c55e}.sim-bkc-sel button{margin-left:6px;font-size:11px;cursor:pointer;border:1px solid var(--border);border-radius:4px;background:var(--surface2);color:var(--text)}'
    + '.sim-bkc-note,.sim-bkc-none{font-size:11px;color:var(--text2)}.sim-bkc-s{display:flex;flex-direction:column;gap:3px}.sim-bkc-s input{font-size:12px;padding:4px 6px;border:1px solid var(--border);border-radius:5px;background:var(--surface);color:var(--text)}'
    + '.sim-cpn{color:#4dabf7}[data-theme="light"] .sim-cpn{color:#1864ab}.sim-rem{font-weight:700}.sim-rem.z{color:var(--text3)}.sim-warn{font-size:11.5px;color:#f59f00;margin:2px 0}'
    + '.sim-unp{position:relative;margin:0 0 8px;font-size:12px}.sim-unp-h{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.sim-unp-h button{border:1px solid #e8590c;background:none;color:#e8590c;border-radius:6px;padding:2px 9px;font-size:12px;font-family:inherit;font-weight:700;cursor:pointer}.sim-unp-h label{display:inline-flex;align-items:center;gap:4px;font-size:11px;cursor:pointer}'
    + '.sim-unp-l{position:absolute;left:0;top:100%;z-index:90;margin-top:4px;width:min(520px,100%);max-height:320px;overflow:auto;box-sizing:border-box;padding:6px;border:1px solid #e8590c;border-radius:8px;background:var(--surface);box-shadow:0 6px 20px rgba(0,0,0,.35)}.sim-unp-g{font-weight:700;color:#e8590c;margin:4px 2px 3px}'
    + '.sim-unp-r{font-size:11px;line-height:1.5;padding:4px 6px;margin-bottom:3px;border:1px dashed var(--border);border-radius:5px;cursor:pointer}.sim-unp-r:hover{border-color:#e8590c;background:rgba(232,89,12,.08)}.sim-unp-r.hot .sim-cy{color:#f03e3e;font-weight:700}'
    + '.sim-pv-bk{border:1px solid var(--border);border-radius:6px;padding:6px 8px;margin-bottom:8px}.sim-pv-bh{font-size:12.5px;font-weight:700;margin-bottom:4px}'
    + '.sim-pv-r{margin:4px 0 6px 6px}.sim-pv-rh{font-size:12px}.sim-pv-t{width:100%;font-size:11px;margin-top:3px}';
  document.head.appendChild(css);
})();
