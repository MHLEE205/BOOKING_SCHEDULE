/* SIM v1.3 (B-06 v4.47 · 2026-12-28): COMPASS 運送業者 の 略称 = master_dray の b05_short が 先 (前 2 文字に 切らない)・無ければ 今まで通り short の 前 2 文字。
     マスター登録 の ドレー(B-05略称) = 既存 会社に 付ける (b05_short の 空欄 だけ・short/name は 変えない)。同じ B-05略称 を 2 社に 付けない */
/* SIM v1.2 (B-06 v4.27 · 2026-12-24): 未登録・登録 一覧は TOKYO・YOKOHAMA だけ (v1.1: 要求は SIM.net (sim-boot.js) を 通す・保存は 返事が 無ければ 読んで 確かめる) */
/* B-05 SIM(TEST) — 共通マスター (sim-master.js). sim-layer.js の 後に 読む。
   写し (index.html) からは 実名・社内 ID の 定数を 消してある。中身は 共通マスター (SharePoint MASTER/) から 埋める:
     社員 → master_staff (code・name_ja・email) / ドレー 会社 → master_dray (guid・id・short・name + 足す 欄 b05_short・b05_color)
     圧縮場・港渡し・表示名 → master_dray_packer (kind・name・short + 足す 欄 guid。kind 圧縮場 = 絞り込み・港渡し = 港渡し 対象の 購買元・表示名 = 購買契約 カードの 名前 置き換え)
     品目 → master_hscode (item_code・item_ja + 足す 欄 b05_short)
   マスターに まだ 無い もの = 「⚠ マスター未整備」 を 帯に 出し、その 分 だけ 実 B-05 の ページ (同じ 出所 GET) から この 画面の メモリに 一時 補充 (保存しない)。
   マスター登録 (管理者 だけ — B-06 ⚙設定 と 同じ ハッシュ判定): 行の 追加 と 既存 行の 空欄 補充 だけ。書く 前に MASTER/_backup/ へ 写し・If-Match・unique 検査・history 1 件。
   LEENAI_COMMON は 変えない (同じ 形式で Graph に 直接 書く)。 */
(function(){
  'use strict';
  const SIM = window.SIM;
  if(!SIM || typeof dvGet !== 'function') return;
  const MKEY = window.__simTakeMasterKey ? window.__simTakeMasterKey() : null;   /* MASTER への PUT の 鍵 (この ファイル だけが 持つ) */
  const MASTER_PATH = () => (LEENAI.SP && LEENAI.SP.PATH && LEENAI.SP.PATH.MASTER) || '';
  const GR = 'https://graph.microsoft.com/v1.0/drives/';
  const str = v => v == null ? '' : String(v);
  const esc = v => str(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  const up = v => str(v).trim().toUpperCase();
  const empty = v => v == null || str(v).trim() === '';
  const jst = () => new Date().toLocaleString('sv', {timeZone:'Asia/Tokyo'}).replace(' ', 'T') + '+09:00';
  const who = () => { const u = LEENAI.user || {}; return u.name || u.email || '?'; };
  const LABEL = {b05_short:'B-05略称', b05_color:'B-05色', guid:'COMPASS GUID'};

  /* ══ 元 B-05 の ページ (1 回 だけ 読む — 古さの 確認 と 補充 に 使う。メモリ だけ) ══ */
  SIM.origText = null;
  SIM.loadOrigText = function(){
    if(!SIM._origP) SIM._origP = SIM.net.req('web', 'https://mhlee205.github.io/DRAY_SCHEDULE/index.html', {cache:'no-store'}, {ms:10e3, tries:1})
      .then(r => r.ok ? r.text() : null).catch(() => null).then(t => (SIM.origText = t));
    return SIM._origP;
  };
  /* 元 B-05 の 定数を 読む (形が 変わって 読めない 部分は null = 補充 しない) */
  function parseOrig(t){
    if(!t) return null;
    const O = {};
    const g = (re) => { const m = t.match(re); return m ? m[1] : null; };
    let b;
    if((b = g(/const TRUCK_LIST = \[([^\]]*)\]/))) O.trucks = Array.from(b.matchAll(/'([^']*)'/g)).map(m => m[1]).filter(Boolean);
    if((b = g(/const TRUCK_COLORS = \{([^}]*)\}/))){ O.colors = {}; Array.from(b.matchAll(/'([^']+)'\s*:\s*'(#[0-9a-fA-F]{3,8})'/g)).forEach(m => { O.colors[m[1]] = m[2]; }); }
    if((b = g(/const DRAY_MASTER_BY_GUID = \{([\s\S]*?)\n\};/))) O.drays = Array.from(b.matchAll(/'([0-9A-Fa-f-]{36})'\s*:\s*\{\s*id:'([^']*)',\s*short:'([^']*)',\s*name:'([^']*)'\s*\}/g)).map(m => ({guid:m[1].toUpperCase(), id:m[2], short:m[3], name:m[4]}));
    if((b = g(/const DEFAULT_STAFF = \[([\s\S]*?)\n\];/))) O.staff = Array.from(b.matchAll(/code:'([^']*)',\s*ja:'([^']*)',\s*email:'([^']*)'/g)).map(m => ({code:m[1], name_ja:m[2], email:m[3]}));
    if((b = g(/<select[^>]*id="packerFilter"[^>]*>([\s\S]*?)<\/select>/))) O.packerOpts = Array.from(b.matchAll(/<option value="([^"]+)">([^<]*)<\/option>/g)).map(m => ({value:m[1], label:m[2]}));
    if((b = g(/const MINATO_PACKER_GUIDS = new Set\(\[([\s\S]*?)\]\)/))) O.minato = Array.from(b.matchAll(/'([0-9a-fA-F-]{36})'\s*,?[ \t]*(?:\/\/[ \t]*([^\n]*))?/g)).map(m => ({guid:m[1].toLowerCase(), label:str(m[2]).trim()}));
    if((b = g(/const displayName = pkName([^;\n]*);/))) O.pkRename = Array.from(b.matchAll(/\.replace\('([^']+)','([^']+)'\)/g)).map(m => [m[1], m[2]]);
    return O;
  }

  /* ══ マスター 読み ══ */
  const NAMES = ['staff', 'dray', 'dray_packer', 'hscode'];
  SIM.M = {}; SIM.Merr = {};
  async function readMasters(fresh){
    for(const n of NAMES){
      try{ SIM.M[n] = (await LEENAI.master.get(n, fresh ? {fresh:true} : undefined)) || []; delete SIM.Merr[n]; }
      catch(e){ SIM.M[n] = []; SIM.Merr[n] = e && e.message || String(e); }
    }
  }
  /* デモ の マスター (合成 — 実名 なし) */
  const DEMO_DRAY = [['デモ運送A', '#4f8ef7'], ['デモ運送B', '#22c55e'], ['デモ運送C', '#a78bfa'], ['デモ運送D', '#f59e0b']];
  const _dm = SIM.demoMaster;
  SIM.demoMaster = async function(name){
    if(name === 'dray') return DEMO_DRAY.map(([s, c], i) => ({id:String(i + 1), short:s, name:s, guid:'00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), b05_short:s, b05_color:c}));
    if(name === 'dray_packer') return _dm ? _dm(name) : [];
    return [];
  };

  /* ══ マスター → 写しの 定数 (+ 足りない 分は 元 B-05 から 補充) ══ */
  function setSelect(id, firstLabel, opts){
    const el = document.getElementById(id); if(!el) return;
    const cur = el.value;
    el.innerHTML = '<option value="">' + esc(firstLabel) + '</option>' + opts.map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
    if(opts.some(o => o.value === cur)) el.value = cur;
  }
  /* B-05略称 (マスターの b05_short) は 切らずに そのまま — ほかは 元の 決まり (前 2 文字) */
  let b05Names = new Set();
  const _gds = getDrayShort;
  getDrayShort = function(s){ return b05Names.has(s) ? s : _gds(s); };
  /* 前に 読んだ COMPASS の 行 (過去 月の 控え・登録の 前) も 今の マスターの 略称に 揃える */
  SIM.fixDray = function(){
    let n = 0;
    (S.compassSchedules || []).forEach(c => { const d = c.drayGuid && DRAY_MASTER_BY_GUID[up(c.drayGuid)]; if(!d) return; const t = getDrayShort(d.short); if(c.drayShort !== t || c.isCyDirect){ c.drayShort = t; c.isCyDirect = false; n++; } });
    if(!n) return;
    S.compassByTruck = {}; Object.values(S.compassByDate || {}).forEach(L => L.forEach(c => { if(c.drayShort) S.compassByTruck[c.drayShort] = (S.compassByTruck[c.drayShort] || 0) + 1; }));
    try{ renderSummary(); }catch(e){ console.warn('[B-05 SIM] 集計', e); }
  };
  const getDrayShortSafe = s => { try{ return getDrayShort(s); }catch(e){ return s; } };
  function apply(){
    const O = SIM.demo ? null : SIM.orig0;
    const miss = []; SIM.sup = {};
    const dray = SIM.M.dray || [], dp = SIM.M.dray_packer || [], st = SIM.M.staff || [];
    /* ドレー GUID → 略称 */
    Object.keys(DRAY_MASTER_BY_GUID).forEach(k => delete DRAY_MASTER_BY_GUID[k]);
    Object.keys(DRAY_MASTER_BY_ID).forEach(k => delete DRAY_MASTER_BY_ID[k]);
    const putD = r => { const o = {id:str(r.id), short:str(r.b05_short).trim() || str(r.short), name:str(r.name)}; DRAY_MASTER_BY_GUID[up(r.guid)] = o; if(r.id) DRAY_MASTER_BY_ID[str(r.id)] = o; };
    b05Names = new Set(dray.map(r => str(r.b05_short).trim()).filter(Boolean));
    dray.forEach(r => { if(!empty(r.guid)) putD(r); });
    if(O && O.drays){ const m = O.drays.filter(d => !DRAY_MASTER_BY_GUID[d.guid]); m.forEach(putD); if(m.length) SIM.sup.drays = m.length; }   /* 帯の 数 は paintBand で 対象 (TOKYO・YOKOHAMA) だけ 数える */
    /* B-05 の ドレー 選択肢・色 */
    const mList = [], colors = {};
    dray.forEach(r => { const b = str(r.b05_short).trim(); if(b && mList.indexOf(b) < 0) mList.push(b); if(b && !empty(r.b05_color)) colors[b] = str(r.b05_color).trim(); });
    SIM.masterTrucks = mList.slice();
    let list = ['未定'].concat(mList.filter(t => t !== '未定'));
    if(O && O.trucks){
      const m = O.trucks.filter(t => t !== '未定' && mList.indexOf(t) < 0);
      if(m.length){ miss.push('ドレー(B-05略称) ' + m.length); SIM.sup.trucks = m.length; }
      list = O.trucks.filter(t => t === '未定' || mList.indexOf(t) >= 0 || m.indexOf(t) >= 0).concat(mList.filter(t => O.trucks.indexOf(t) < 0));
      if(list.indexOf('未定') < 0) list.unshift('未定');
    }
    if(O && O.colors){ let n = 0; Object.entries(O.colors).forEach(([k, v]) => { if(!colors[k]){ colors[k] = v; n++; } }); if(n){ miss.push('ドレー色 ' + n); SIM.sup.colors = n; } }
    TRUCK_LIST.length = 0; list.forEach(t => TRUCK_LIST.push(t));
    Object.keys(TRUCK_COLORS).forEach(k => delete TRUCK_COLORS[k]); Object.assign(TRUCK_COLORS, colors);
    setSelect('drayFilter', '全ドレー', TRUCK_LIST.filter(t => t !== '未定').map(t => ({value:t, label:t})));
    /* Packer 絞り込み (圧縮場 の 略称) */
    const pOpts = [];
    dp.forEach(r => { if(str(r.kind).trim() === '圧縮場' && !empty(r.short) && !pOpts.some(o => o.value === str(r.short).trim())) pOpts.push({value:str(r.short).trim(), label:str(r.name).trim() || str(r.short).trim()}); });
    SIM.masterPackerShorts = pOpts.map(o => o.value);
    if(O && O.packerOpts){ const m = O.packerOpts.filter(o => !pOpts.some(x => x.value === o.value)); m.forEach(o => pOpts.push(o)); if(m.length){ miss.push('圧縮場(絞り込み) ' + m.length); SIM.sup.packers = m.length; } }
    setSelect('packerFilter', '全Packer', pOpts);
    /* 港渡し 対象の 購買元 GUID */
    const mg = dp.filter(r => str(r.kind).trim() === '港渡し' && !empty(r.guid)).map(r => str(r.guid).trim().toLowerCase());
    let mgAll = mg.slice();
    if(O && O.minato){ const m = O.minato.filter(x => mg.indexOf(x.guid) < 0); mgAll = mgAll.concat(m.map(x => x.guid)); if(m.length){ miss.push('港渡し購買元 ' + m.length); SIM.sup.minato = m.length; } }
    window.SIM_MINATO_GUIDS = mgAll;
    /* 購買契約 カードの 名前 置き換え */
    const rn = dp.filter(r => str(r.kind).trim() === '表示名' && !empty(r.name) && !empty(r.short)).map(r => [str(r.name).trim(), str(r.short).trim()]);
    let rnAll = rn.slice();
    if(O && O.pkRename){ const m = O.pkRename.filter(([a]) => !rn.some(([x]) => x === a)); rnAll = rnAll.concat(m); if(m.length){ miss.push('表示名 ' + m.length); SIM.sup.rename = m.length; } }
    window.SIM_PK_RENAME = rnAll;
    /* 社員 (原本でも 未使用 — 揃えて おく だけ) */
    DEFAULT_STAFF.length = 0; st.filter(r => r.code).forEach(r => DEFAULT_STAFF.push({code:str(r.code), ja:str(r.name_ja), email:str(r.email)}));
    if(O && O.staff){ const m = O.staff.filter(x => !st.some(r => str(r.code) === x.code)); m.forEach(x => DEFAULT_STAFF.push({code:x.code, ja:x.name_ja, email:x.email})); if(m.length){ miss.push('社員 ' + m.length); SIM.sup.staff = m.length; } }
    Object.keys(SIM.Merr).forEach(n => miss.push('master_' + n + ' 読めず'));
    SIM.missing = miss;
    paintBand();
  }
  SIM.applyMasters = apply;
  /* つながった 後に マスターを 読み直す (失敗した 時 だけ) */
  SIM.healMaster = async function(){ await readMasters(true); if(!SIM.orig0){ SIM._origP = null; SIM.orig0 = parseOrig(await SIM.loadOrigText()); } apply(); await loadPackerMaster(); render(); };
  SIM.paintBand = () => paintBand();

  /* 帯: マスター未整備 */
  function paintBand(){
    const band = document.getElementById('sim-band'); if(!band) return;
    let el = document.getElementById('sim-mstat');
    if(!el){ el = document.createElement('div'); el.id = 'sim-mstat'; el.style.cssText = 'font-weight:400;font-size:12px;margin-top:2px'; band.appendChild(el); }
    const miss = (SIM.missing || []).slice(), nd = SIM.demo ? 0 : missDrays().length; if(nd) miss.unshift('ドレー会社(GUID) ' + nd);
    let h = '';
    if(miss.length) h = '⚠ マスター未整備: ' + esc(miss.join('・')) + (SIM.orig0 ? ' — 元 B-05 から この 画面に 一時 補充（保存しません）' : (SIM.demo ? '' : ' — 元 B-05 も 読めないため 補充 なし'));
    if(SIM.isAdmin) h += ' <button id="sim-mreg-b" style="margin-left:8px;font-size:11px;padding:1px 8px;border-radius:4px;border:1px solid #fff;background:rgba(0,0,0,.25);color:#fff;cursor:pointer">🗂 マスター登録 (' + needs().length + ')</button>';
    el.innerHTML = h; el.style.display = h ? '' : 'none';
    const b = document.getElementById('sim-mreg-b'); if(b) b.onclick = () => openReg();
  }

  /* 元 B-05 の ドレー 表は 全国 (地域の 欄 なし)。対象 = B-05 の ドレー 選択肢に ある 会社 か、今の 月の TOKYO・YOKOHAMA の COMPASS 行・予定に 出た 会社 だけ (分からない = 対象外) */
  function missDrays(){
    const O = SIM.orig0; if(!O || !O.drays) return [];
    const names = new Set(O.trucks || []), g = new Set();
    (S.compassSchedules || []).forEach(c => { if(c.drayGuid && SIM.portOk(c.pol)) g.add(up(c.drayGuid)); });
    (S.schedules || []).forEach(s => { if(s.truck && SIM.schedOk(s)) names.add(s.truck); });
    names.delete('未定');
    return O.drays.filter(d => !(SIM.M.dray || []).some(r => up(r.guid) === up(d.guid)) && (g.has(up(d.guid)) || names.has(d.short) || names.has(getDrayShortSafe(d.short))));
  }

  /* ══ 登録が 要る もの ══ */
  SIM.extra = new Map();   /* SIM の 画面で 見つけた マスターに 無い もの (id → need) */
  function needs(){
    if(!SIM.isAdmin) return [];
    const O = SIM.orig0 || {}, N = [], dray = SIM.M.dray || [], dp = SIM.M.dray_packer || [], st = SIM.M.staff || [];
    const hasGuid = g => dray.some(r => up(r.guid) === up(g));
    const pendDray = [];
    missDrays().forEach(d => { { const row = {id:d.id, short:d.short, name:d.name, guid:d.guid}; pendDray.push(row);
      N.push({id:'dray:' + d.guid, master:'dray', op:'add', kind:'ドレー会社', row:row, note:'元 B-05 の DRAY_MASTER'}); } });
    const trucks = (O.trucks || []).filter(t => t && t !== '未定');
    SIM.extra.forEach(x => { if(x.type === 'truck' && trucks.indexOf(x.val) < 0) trucks.push(x.val); });
    trucks.forEach(t => {
      if(dray.some(r => str(r.b05_short).trim() === t)) return;
      const color = (O.colors || {})[t] || '';
      const pd = pendDray.find(r => r.short === t || getDrayShortSafe(r.short) === t);
      if(pd){ pd.b05_short = t; if(color) pd.b05_color = color; return; }
      const cand = dray.find(r => empty(r.b05_short) && (str(r.short).trim() === t || getDrayShortSafe(str(r.short).trim()) === t));
      N.push({id:'truck:' + t, master:'dray', op:'attach', kind:'ドレー(B-05略称)', truck:t, pick:cand ? dray.indexOf(cand) : -1, set:{b05_short:t, b05_color:color}, row:{short:t, name:t, b05_short:t, b05_color:color},
        note:cand ? '名前が 合う 会社を 選んで あります — 違えば 選び直す' : 'マスターに 同じ 名前の 会社が ありません — どの 会社か 選んで ください'});
    });
    dray.forEach(r => { const b = str(r.b05_short).trim(); const c = (O.colors || {})[b]; if(b && c && empty(r.b05_color))
      N.push({id:'color:' + b, master:'dray', op:'fill', kind:'ドレー色', match:empty(r.guid) ? {short:str(r.short)} : {guid:str(r.guid)}, label:b, set:{b05_color:c}, note:'既存の 行の 空欄に'}); });
    (O.packerOpts || []).forEach(o => { if(!dp.some(r => str(r.kind).trim() === '圧縮場' && str(r.short).trim() === o.value))
      N.push({id:'packer:' + o.value, master:'dray_packer', op:'add', kind:'圧縮場', row:{kind:'圧縮場', name:o.label, short:o.value}, note:'B-05・B-06 の 圧縮場 一覧にも 出ます'}); });
    (O.minato || []).forEach(x => { if(!dp.some(r => str(r.kind).trim() === '港渡し' && str(r.guid).trim().toLowerCase() === x.guid))
      N.push({id:'minato:' + x.guid, master:'dray_packer', op:'add', kind:'港渡し購買元', row:{kind:'港渡し', name:x.label || x.guid.slice(0, 8), short:'', guid:x.guid}, note:'購買契約 残量の 港渡し 対象'}); });
    (O.pkRename || []).forEach(([a, b]) => { if(!dp.some(r => str(r.kind).trim() === '表示名' && str(r.name).trim() === a))
      N.push({id:'rename:' + a, master:'dray_packer', op:'add', kind:'表示名', row:{kind:'表示名', name:a, short:b}, note:'購買契約 カードの 名前'}); });
    (O.staff || []).forEach(x => { if(!st.some(r => str(r.code) === x.code))
      N.push({id:'staff:' + x.code, master:'staff', op:'add', kind:'社員', row:{code:x.code, name_ja:x.name_ja, email:x.email}, note:'元 B-05 の DEFAULT_STAFF'}); });
    SIM.extra.forEach((x, id) => {
      if(x.type === 'dray' && !hasGuid(x.val)) N.push({id:id, master:'dray', op:'add', kind:'ドレー会社', row:{id:'', short:'', name:'', guid:x.val}, note:'COMPASS に 出た ドレー — 名前を 入れて'});
      if(x.type === 'plant' && !dp.some(r => str(r.kind).trim() === '工場' && str(r.name).trim() === x.val)) N.push({id:id, master:'dray_packer', op:'add', kind:'営業所(工場)', row:{kind:'工場', name:x.val, short:''}, note:'COMPASS の 営業所 — 略称を 入れて'});
      if(x.type === 'item' && !(SIM.M.hscode || []).some(r => str(r.item_code).trim() === x.val)) N.push({id:id, master:'hscode', op:'add', kind:'品目', row:{item_code:x.val, item_ja:x.ja || '', b05_short:(typeof ITEM_CODE_SHORT !== 'undefined' && ITEM_CODE_SHORT[x.val]) || ''}, note:'COMPASS の 品目'});
    });
    return N;
  }
  SIM.needs = needs;

  /* SIM の 画面で マスターに 無い もの を 拾う (render の たび) */
  function plantKnown(p){ return PLANT_SHORT.some(([full]) => { const key = (full.match(/[(（]([^)）]+)[)）]/) || [null, full])[1]; return p === full || p.indexOf(key) >= 0; }); }
  SIM.scanExtra = function(){
    if(!SIM.isAdmin) return;
    SIM.extra.clear();
    const ym = S.currentYear + '-' + String(S.currentMonth).padStart(2, '0');
    (S.schedules || []).forEach(s => { if(str(s.date).startsWith(ym) && s.truck && s.truck !== '未定' && SIM.schedOk(s) && (SIM.masterTrucks || []).indexOf(s.truck) < 0) SIM.extra.set('truck:' + s.truck, {type:'truck', val:s.truck, d:s.date}); });
    (S.compassSchedules || []).forEach(c => {
      if(!SIM.portOk(c.pol)) return;   /* ほかの 港・POL 不明 = 対象外 */
      if(c.drayGuid && !DRAY_MASTER_BY_GUID[c.drayGuid]) SIM.extra.set('xdray:' + c.drayGuid, {type:'dray', val:c.drayGuid, d:c.date});
      if(c.plant && !plantKnown(c.plant)) SIM.extra.set('xplant:' + c.plant, {type:'plant', val:c.plant, d:c.date});
      if(c.itemCode && SIM.M.hscode && !SIM.M.hscode.some(r => str(r.item_code).trim() === c.itemCode)) SIM.extra.set('xitem:' + c.itemCode, {type:'item', val:c.itemCode, ja:c.itemJa, d:c.date});
    });
  };
  /* 日付の セルの 「未登録」 (管理者 だけ) */
  SIM.unregChips = function(ds){
    if(!SIM.isAdmin) return '';
    const ids = needs().map(n => n.id);
    let h = '';
    SIM.extra.forEach((x, id) => {
      if(x.d !== ds) return;
      const nid = x.type === 'truck' ? 'truck:' + x.val : id;
      if(ids.indexOf(nid) < 0) return;
      const lbl = x.type === 'truck' ? 'ドレー ' + x.val : x.type === 'dray' ? 'ドレー ' + x.val.slice(0, 8) + '…' : x.type === 'plant' ? '営業所 ' + x.val : '品目 ' + x.val;
      h += '<span class="sim-unreg" data-need="' + esc(nid) + '" title="マスターに ありません — 押すと 登録">未登録 ' + esc(lbl) + '</span> ';
    });
    return h;
  };

  /* ══ 登録 画面 ══ */
  function openReg(onlyId){
    const all = needs();
    const list = onlyId ? all.filter(n => n.id === onlyId) : all;
    let ov = document.getElementById('sim-reg-ov'); if(ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'sim-reg-ov'; ov.className = 'modal-overlay open';
    const fld = (n, k, v) => '<label class="sim-rf"><span>' + esc(LABEL[k] || k) + '</span><input data-k="' + esc(k) + '" value="' + esc(v) + '"></label>';
    /* 会社の 一覧: value = master_dray の 行の 番号 (SIM.M.dray) */
    const comps = SIM.M.dray || [], fold = v => str(v).normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const optsOf = (q, cur) => { const k = fold(q), L = comps.map((r, x) => [r, x]).filter(([r, x]) => x === cur || !k || fold(str(r.name) + '|' + str(r.short) + '|' + str(r.b05_short) + '|' + str(r.id)).includes(k)), n = k ? comps.filter(r => fold(str(r.name) + '|' + str(r.short) + '|' + str(r.b05_short) + '|' + str(r.id)).includes(k)).length : comps.length;
      return '<option value="-1">— 会社を 選ぶ（' + n + ' 社）—</option>' + L.map(([r, x]) => '<option value="' + x + '"' + (x === cur ? ' selected' : '') + '>' + esc(str(r.name) || '（名前なし）') + '　[' + esc(r.short) + ']' + (empty(r.b05_short) ? '' : '　※B-05略称 ' + esc(r.b05_short)) + '</option>').join(''); };
    const attachRow = (n, i) => '<tr data-i="' + i + '" data-at="1"><td><input type="checkbox" class="sim-rc"' + (n.pick >= 0 ? ' checked' : '') + '></td><td><b>' + esc(n.kind) + '</b><br><b style="font-size:14px">' + esc(n.truck) + '</b><br><span class="muted">master_dray</span></td>'
      + '<td><label class="sim-am"><input type="radio" name="sim-am' + i + '" value="fill" checked> 既存 会社に 付ける <span class="muted">（B-05略称 の 空欄 だけ。short・name は 変えません）</span></label>'
      + '<div class="sim-af"><input type="text" class="sim-aq" placeholder="🔍 会社名・short で 絞る"> <select class="sim-as">' + optsOf('', n.pick) + '</select>'
      + fld(n, 'b05_color', n.set.b05_color).replace('<input ', '<input class="sim-ac" ') + '</div>'
      + '<label class="sim-am"><input type="radio" name="sim-am' + i + '" value="add"> 新しい 会社として 追加</label><div class="sim-aa" style="display:none">' + Object.keys(n.row).map(k => fld(n, k, n.row[k])).join('') + '</div>'
      + '<div class="sim-aw"></div><div class="muted" style="font-size:10px">' + esc(n.note) + '</div></td><td><button class="btn btn-ghost btn-sm sim-r1">登録</button><div class="sim-rres"></div></td></tr>';
    const rows = list.map((n, i) => {
      if(n.op === 'attach') return attachRow(n, i);
      const obj = n.op === 'add' ? n.row : n.set;
      return '<tr data-i="' + i + '"><td><input type="checkbox" class="sim-rc" checked></td><td><b>' + esc(n.kind) + '</b><br><span class="muted">master_' + esc(n.master) + ' · ' + (n.op === 'add' ? '行を 追加' : '空欄 補充: ' + esc(n.label)) + '</span></td>'
        + '<td>' + Object.keys(obj).map(k => fld(n, k, obj[k])).join('') + '<div class="muted" style="font-size:10px">' + esc(n.note || '') + '</div></td>'
        + '<td><button class="btn btn-ghost btn-sm sim-r1">登録</button><div class="sim-rres"></div></td></tr>';
    }).join('');
    ov.innerHTML = '<div class="modal" style="width:900px"><div class="modal-header"><div><div class="modal-title">🗂 マスター登録 (管理者)</div>'
      + '<div class="modal-date">SharePoint MASTER/ に 書きます — 行の 追加 と 既存 行の 空欄 補充 だけ（既存の 値・行は 変えません）。書く 前に MASTER/_backup/ へ 写し・競合 確認 (If-Match)・重複 確認・履歴 1 件。保存 前に 値を 直せます。対象: TOKYO・YOKOHAMA だけ。</div></div>'
      + '<button class="modal-close" id="sim-reg-x">×</button></div><div class="modal-body">'
      + (list.length ? '<table class="sc-table sim-regt" style="width:100%"><thead><tr><th></th><th>種類</th><th>値（直せます）</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' : '<div class="muted">登録が 要る ものは ありません ✅</div>')
      + '<div id="sim-reg-msg" style="font-size:12px"></div></div>'
      + '<div class="modal-footer"><button class="btn btn-ghost" id="sim-reg-close">閉じる</button>' + (list.length ? '<button class="btn btn-primary" id="sim-reg-all">✓ 選んだ 行を 登録</button>' : '') + '</div></div>';
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.querySelector('#sim-reg-x').onclick = close; ov.querySelector('#sim-reg-close').onclick = close;
    const amode = tr => tr.querySelector('input[type=radio]:checked').value;
    /* その 行の まま 登録 できない 理由 ('' = できる) */
    const attachNg = tr => { const n = list[+tr.dataset.i];
      const V = {}; tr.querySelectorAll('.sim-aa input[data-k]').forEach(el => { V[el.dataset.k] = el.value.trim(); });
      const t = amode(tr) === 'add' ? V.b05_short : n.truck, x = +tr.querySelector('.sim-as').value, r = amode(tr) === 'add' ? null : comps[x];
      if(amode(tr) === 'fill'){ if(!r) return '会社を 選んで ください'; if(!empty(r.b05_short)) return 'この 会社には もう B-05略称 「' + str(r.b05_short) + '」 が あります — 上書き しません'; }
      const o = t && comps.find(c => c !== r && str(c.b05_short).trim() === t); return o ? 'B-05略称 「' + t + '」 は もう ' + str(o.name || o.short) + ' に あります — 2 社には 付けられません' : ''; };
    const paintA = tr => { const add = amode(tr) === 'add', ng = attachNg(tr), x = +tr.querySelector('.sim-as').value, r = !add && comps[x];
      tr.querySelector('.sim-af').style.display = add ? 'none' : ''; tr.querySelector('.sim-aa').style.display = add ? '' : 'none';
      tr.querySelector('.sim-r1').disabled = !!ng;
      tr.querySelector('.sim-aw').textContent = ng ? (add || r ? '⚠ ' + ng : '') : r && empty(r.guid) ? '⚠ この 会社は COMPASS GUID が 空 — 登録しても COMPASS の 行とは 合いません' : ''; };
    ov.querySelectorAll('tr[data-at]').forEach(tr => { const sel = tr.querySelector('.sim-as'), ck = tr.querySelector('.sim-rc');
      tr.querySelector('.sim-aq').addEventListener('input', ev => { sel.innerHTML = optsOf(ev.target.value, +sel.value); });
      tr.addEventListener('change', ev => { if(ev.target === sel || ev.target.type === 'radio') ck.checked = !attachNg(tr); paintA(tr); });
      tr.querySelector('.sim-aa').addEventListener('input', () => paintA(tr)); paintA(tr); });
    const collect = tr => { const n = clone(list[+tr.dataset.i]);
      if(n.op === 'attach'){
        const ng = attachNg(tr); if(ng) return {ng:n.truck + ': ' + ng};
        if(amode(tr) === 'add'){ const o = {}; tr.querySelectorAll('.sim-aa input[data-k]').forEach(el => { o[el.dataset.k] = el.value.trim(); }); return {id:n.id, master:'dray', op:'add', row:o}; }
        const r = comps[+tr.querySelector('.sim-as').value];
        return {id:n.id, master:'dray', op:'fill', match:empty(r.guid) ? {short:str(r.short)} : {guid:str(r.guid)}, same:{short:str(r.short), name:str(r.name)}, set:{b05_short:n.truck, b05_color:tr.querySelector('.sim-ac').value.trim()}};
      }
      const obj = {}; tr.querySelectorAll('input[data-k]').forEach(el => { obj[el.dataset.k] = el.value.trim(); });
      if(n.op === 'add') n.row = obj; else n.set = obj; return n; };
    const run = async (trs) => {
      const msg = ov.querySelector('#sim-reg-msg');
      const all1 = trs.map(collect), bad = all1.filter(n => n.ng).map(n => n.ng), items = all1.filter(n => !n.ng);
      if(!items.length){ msg.textContent = '⚠ ' + bad.join(' / '); return; }
      const by = {}; items.forEach(n => { (by[n.master] = by[n.master] || []).push(n); });
      ov.querySelectorAll('button').forEach(b => b.disabled = true);
      const out = bad.map(x => '⚠ 見送り ' + x); let warn = bad.length > 0;
      for(const name of Object.keys(by)){
        try{ const r = await masterWrite(name, by[name]); if(!r.added && !r.filled) warn = true; out.push('master_' + name + ': 追加 ' + r.added + '・空欄補充 ' + r.filled + (r.skipped.length ? '・見送り ' + r.skipped.length + ' (' + r.skipped.slice(0, 3).join(' / ') + ')' : '')); }
        catch(e){ out.push('master_' + name + ': ✖ ' + e.message); }
      }
      await readMasters(true); apply();
      try{ render(); }catch(e){}
      close(); openReg(onlyId && needs().some(n => n.id === onlyId) ? onlyId : null);
      const m2 = document.getElementById('sim-reg-msg'); if(m2) m2.innerHTML = out.map(esc).join('<br>');
      toast('マスター登録: ' + out.join(' / '), warn || out.some(s => s.indexOf('✖') >= 0) ? 'err' : 'ok');
    };
    ov.querySelectorAll('.sim-r1').forEach(b => b.onclick = () => run([b.closest('tr')]));
    const ab = ov.querySelector('#sim-reg-all'); if(ab) ab.onclick = () => { const trs = Array.from(ov.querySelectorAll('tr[data-i]')).filter(tr => tr.querySelector('.sim-rc').checked); if(trs.length) run(trs); };
  }
  SIM.openReg = openReg;
  document.addEventListener('click', ev => { const c = ev.target.closest && ev.target.closest('.sim-unreg'); if(!c) return; ev.stopPropagation(); ev.preventDefault(); if(SIM.isAdmin) openReg(c.dataset.need); }, true);

  /* ══ MASTER へ 書く (追加 と 空欄 補充 だけ) ══ */
  const enc = p => String(p).split('/').map(encodeURIComponent).join('/');
  const item = p => GR + LEENAI.SP.DRIVE_ID + '/root:/' + enc(p);
  async function mGet(p){
    const v = await SIM.net.peek(item(p), 'マスター');
    return v && {text:v.text, doc:JSON.parse(v.text), etag:v.etag};
  }
  /* etag = その 版の 時だけ・null = 無い 時だけ。返事が 無い 時は SIM.net.put が 読んで 確かめる。412 = 他の 人が 先 */
  async function mPut(p, body, etag){
    if(!MKEY) throw new Error('書き込みの 鍵が ありません');
    return SIM.net.put(item(p), body, etag, 'マスター', (url, init) => window.__simMasterFetch(MKEY, url, init));
  }
  function portalAdmin(){ const em = str(LEENAI.user && LEENAI.user.email).toLowerCase(); return (SIM.M.staff || []).some(r => str(r.email).toLowerCase() === em && r.portal_admin === true); }
  const OKMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  function applyOps(doc, ops, name){
    doc.fields = Array.isArray(doc.fields) ? doc.fields : []; doc.items = Array.isArray(doc.items) ? doc.items : [];
    const res = {added:0, filled:0, skipped:[], errors:[], names:[], filledKeys:new Map()};
    const keyOf = (row) => (doc.unique || []).map(u => str(row[u])).join('|');
    const used = new Set((doc.unique || []).length ? doc.items.map(keyOf) : []);
    /* 同じ B-05略称 を 2 つの 会社に 付けない (ドレー だけ — 品目の 略称は 同じで よい) */
    const dupB = (v, r) => name === 'dray' && !empty(v) ? doc.items.find(x => x !== r && str(x.b05_short).trim() === str(v).trim()) : null;
    const need = new Set();
    ops.forEach(op => Object.keys(op.op === 'add' ? op.row : op.set).forEach(k => need.add(k)));
    need.forEach(k => { if(!doc.fields.some(f => f.key === k)) doc.fields.push({key:k, label:LABEL[k] || k}); });   /* 新しい 欄 = fields の 最後に */
    ops.forEach(op => {
      if(op.op === 'add'){
        const row = {}; Object.entries(op.row).forEach(([k, v]) => { if(!empty(v)) row[k] = v; });
        if(!Object.keys(row).length){ res.skipped.push('空の 行'); return; }
        doc.fields.forEach(f => {
          const v = str(row[f.key]).trim();
          if(f.required && !v) res.errors.push(f.label + ': 必須項目です');
          if(v && f.type === 'email' && !OKMAIL.test(v)) res.errors.push(f.label + ': メール形式エラー (' + v + ')');
        });
        if(row.guid && doc.items.some(r => up(r.guid) === up(row.guid) && str(r.kind) === str(row.kind))){ res.skipped.push('GUID が 既に ある ' + str(row.name || row.guid)); return; }
        if((doc.unique || []).length){ const k = keyOf(row); if(used.has(k)){ res.skipped.push('キー重複 ' + k); return; } used.add(k); }
        { const o = dupB(row.b05_short); if(o){ res.skipped.push('B-05略称 ' + row.b05_short + ' は もう ' + str(o.name || o.short) + ' に あります'); return; } }
        doc.items.push(row); res.added++; res.names.push(str(row.name || row.short || row.code || row.item_code || row.guid));
      } else {
        const mk = Object.keys(op.match)[0], mv = op.match[mk];
        const idx = doc.items.findIndex(r => (mk === 'guid' ? up(r[mk]) === up(mv) : str(r[mk]).trim() === str(mv).trim()) && (!op.same || Object.keys(op.same).every(k => str(r[k]) === op.same[k])));
        if(idx < 0){ res.skipped.push('行が 見つからない ' + mv); return; }
        const r = doc.items[idx]; let n = 0;
        if(name === 'dray' && !empty(op.set.b05_short)){
          if(!empty(r.b05_short) && str(r.b05_short).trim() !== str(op.set.b05_short).trim()){ res.skipped.push('既に B-05略称 ' + r.b05_short + ' あり ' + str(r.name || r.short)); return; }   /* 色だけ 入れる ことも しない */
          const o = dupB(op.set.b05_short, r); if(o){ res.skipped.push('B-05略称 ' + op.set.b05_short + ' は もう ' + str(o.name || o.short) + ' に あります'); return; }
        }
        Object.entries(op.set).forEach(([k, v]) => { if(!empty(v) && empty(r[k])){ r[k] = v; n++; const s = res.filledKeys.get(idx) || new Set(); s.add(k); res.filledKeys.set(idx, s); } else if(!empty(v)) res.skipped.push('既に 値 あり ' + str(r.name || r.short) + '.' + k); });
        if(n){ res.filled++; res.names.push(str(r.name || r.short) + '(' + Object.keys(op.set).join('・') + ')'); }
      }
    });
    return res;
  }
  /* 既存の 行が 変わって いない こと (空欄 補充 した 欄 だけ 違う・行は 減らない・順番 そのまま) */
  function verifyAdditive(beforeItems, afterItems, filledKeys){
    if(afterItems.length < beforeItems.length) throw new Error('行が 減っています — 中止');
    beforeItems.forEach((b, i) => {
      const a = afterItems[i], fk = filledKeys.get(i) || new Set();
      const keys = new Set(Object.keys(b).concat(Object.keys(a)));
      keys.forEach(k => { if(fk.has(k)){ if(!empty(b[k])) throw new Error('値の ある 欄を 変えようと しました — 中止'); return; }
        if(JSON.stringify(b[k]) !== JSON.stringify(a[k])) throw new Error('既存の 行が 変わります — 中止 (' + k + ')'); });
    });
  }
  async function masterWrite(name, ops){
    if(!SIM.isAdmin || !(await window.__simAdminOk())) throw new Error('管理者 だけ 登録 できます');
    const p = MASTER_PATH() + '/master_' + name + '.json';
    for(let attempt = 0; attempt < 3; attempt++){
      let cur = await mGet(p);
      if(!cur){
        if(!confirm('master_' + name + '.json が ありません。新しい マスター ファイルを 作りますか？')) throw new Error('作成を 取り消しました');
        cur = {text:null, doc:{title:name, fields:[], unique:[], items:[], history:[]}, etag:null};
      }
      const doc = clone(cur.doc);
      if(doc.edit_admin === true && !portalAdmin()) throw new Error('この マスターは 管理者 (portal_admin) だけ 編集 できます');
      const before = clone(doc.items || []);
      const res = applyOps(doc, ops, name);
      if(res.errors.length) throw new Error(res.errors.slice(0, 3).join(' / '));
      if(!res.added && !res.filled) return res;
      verifyAdditive(before, doc.items, res.filledKeys);
      if((doc.unique || []).length){ const seen = {}; doc.items.forEach(r => { const k = doc.unique.map(u => str(r[u])).join('|'); if(seen[k]) throw new Error('キー重複: ' + k); seen[k] = true; }); }
      if(cur.text){   /* 書く 前の 写し */
        const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '_') + '_' + Math.random().toString(36).slice(2, 6);
        const bp = MASTER_PATH() + '/_backup/master_' + name + '_' + ts + '.json';
        try{ await mPut(bp, cur.text, null); }catch(e){ throw new Error('写し (_backup) を 作れません (' + (e && e.message || e) + ') — 中止'); }
      }
      doc.updated_at = jst(); doc.updated_by = who();
      if(!Array.isArray(doc.history)) doc.history = [];
      doc.history.unshift({at:doc.updated_at, by:doc.updated_by, summary:'B-05 SIM マスター登録: 追加 ' + res.added + '件・空欄補充 ' + res.filled + '件 (' + res.names.slice(0, 8).join(' / ') + (res.names.length > 8 ? ' …' : '') + ')'});
      if(doc.history.length > 50) doc.history = doc.history.slice(0, 50);
      try{ await mPut(p, JSON.stringify(doc, null, 2), cur.etag || null); }
      catch(e){ if(e.status === 412) continue;   /* 他の 人が 先に 保存 → 読み直して もう 一度 */
        throw e.amb ? new Error('保存できたか 確認できません — 少し 待って この 窓を 開き直し、まだ 残って いれば もう 一度（二重には 入りません）') : e; }
      try{ localStorage.setItem('leenai_master_' + name, JSON.stringify(doc)); }catch(e){}
      return res;
    }
    throw new Error('他の 人が 同時に 保存しました — 中止（この 回は 書いていません）');
  }
  SIM.masterWrite = masterWrite;

  /* ══ 起動: マスターを 読んで 埋めて から B-05 本体を 始める ══ */
  SIM.masterInit = async function(){
    SIM.isAdmin = !SIM.demo && MKEY && window.__simAdminOk ? await window.__simAdminOk() : false;
    const t = SIM.demo ? null : await SIM.loadOrigText();
    SIM.orig0 = SIM.demo ? null : parseOrig(t);
    await readMasters(false);
    apply();
  };

  const css = document.createElement('style');
  css.textContent = '.sim-unreg{cursor:pointer;display:inline-block;font-size:9px;font-weight:700;color:#c92a2a;border:1px dashed #c92a2a;border-radius:3px;padding:0 3px;margin:1px 0}.sim-unreg:hover{background:#c92a2a;color:#fff}'
    + '.sim-regt td{vertical-align:top}.sim-rf{display:inline-flex;flex-direction:column;margin:0 6px 4px 0;font-size:10px;color:var(--text2)}.sim-rf input{font-size:12px;padding:2px 4px;width:150px;background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:4px}'
    + '.sim-am{display:block;font-size:12px;margin:2px 0}.sim-af,.sim-aa{margin:2px 0 6px 20px}.sim-aq,.sim-as{font-size:12px;padding:3px 6px;background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:4px;margin:0 4px 4px 0}.sim-aq{width:170px}.sim-as{width:300px}.sim-aw{color:var(--danger);font-size:11px;font-weight:700}';
  document.head.appendChild(css);
})();
