/* SIM v1.5 (B-06 v4.50 · 2026-12-28): 営業所の 名前は 記号・括弧・空白の 違いを 無視して 比べる (plantOf)。照合の 相手に master_packer_addr (PACKER_CODE・PLANT_NAME) も 読む — 読むだけ */
/* SIM v1.4 (B-06 v4.49 · 2026-12-28): TOKYO・YOKOHAMA の 担当・補助 (pol_staff) も「既存 会社の B-05略称 の 空欄」だけ 登録できる (ほかは 管理者 だけ — 担当は ✉ で 依頼)。
     保存の 直前に sim-guard.js が pol_staff・staff を 読み直し、中身も 比べて 確かめる。登録 画面 = 質問 1 行ずつ */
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
    plantIx = null;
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
  SIM.healMaster = async function(){ await readMasters(true); await loadRole(); await loadPlants(); if(!SIM.orig0){ SIM._origP = null; SIM.orig0 = parseOrig(await SIM.loadOrigText()); } apply(); await loadPackerMaster(); render(); };
  SIM.paintBand = () => paintBand();

  /* 帯: マスター未整備 */
  function paintBand(){
    const band = document.getElementById('sim-band'); if(!band) return;
    let el = document.getElementById('sim-mstat');
    if(!el){ el = document.createElement('div'); el.id = 'sim-mstat'; el.style.cssText = 'font-weight:400;font-size:12px;margin-top:2px'; band.appendChild(el); }
    const miss = (SIM.missing || []).slice(), nd = SIM.demo ? 0 : missDrays().length; if(nd) miss.unshift('ドレー会社(GUID) ' + nd);
    let h = '';
    if(miss.length) h = '⚠ マスター未整備: ' + esc(miss.join('・')) + (SIM.orig0 ? ' — 元 B-05 から この 画面に 一時 補充（保存しません）' : (SIM.demo ? '' : ' — 元 B-05 も 読めないため 補充 なし'));
    if(SIM.isAdmin || SIM.canFill) h += ' <button id="sim-mreg-b" style="margin-left:8px;font-size:11px;padding:1px 8px;border-radius:4px;border:1px solid #fff;background:rgba(0,0,0,.25);color:#fff;cursor:pointer">🗂 マスター登録 (' + needs().filter(mine).length + ')</button>';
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
    if(!SIM.isAdmin && !SIM.canFill) return [];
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

  /* ══ 営業所の 名前 合わせ (v4.50 — 表示・照合だけ、マスターには 書かない) ══
     ① 記号 (ハイフン類・括弧・空白・_) を 除いて 同じ (長音「ー」は 残す): 例 会社-工場 = 会社(工場)
     ② だめなら COMPASS 購買元コード = PACKER_CODE (記号 無視・大文字) の 中で、工場名を 含み 会社名も 合う (株式会社・商店・紙業 などの 違いは よい) 行が ちょうど 1 件 の 時だけ */
  const plantNorm = v => str(v).normalize('NFKC').toUpperCase().replace(/[-\u00AD\u2010-\u2015\u2043\u2212()\s_]/g, '');
  const coStem = v => { const a = plantNorm(str(v).normalize('NFKC').replace(/\(株\)|\(有\)|株式会社|有限会社|合資会社/g, '')), b = a.replace(/(商店|商会|商事|紙業|紙材|紙料|産業|資源)$/, ''); return b || a; };
  /* 名前 → {co: 会社の 所, pl: 工場の 所} */
  const plantParts = v => { const t = str(v).normalize('NFKC').trim(), m = t.match(/^([^(]*)\(([^)]+)\)/) || t.match(/^(.+?)[-\u2010-\u2015\u2212_]\s*(.+)$/); return m ? {co:coStem(m[1]), pl:plantNorm(m[2]).replace(/(営業所|工場)$/, '')} : {co:'', pl:plantNorm(t)}; };
  let plantIx = null;
  function plantIndex(){
    if(plantIx) return plantIx;
    const exact = new Map(), code = new Map(), put = n => { const k = plantNorm(n); if(k && !exact.has(k)) exact.set(k, str(n).trim()); };
    (SIM.M.dray_packer || []).forEach(r => { if(/^(工場|圧縮場)$/.test(str(r.kind).trim())) put(r.name); });
    (SIM.packerAddr || []).forEach(r => { put(r.plant); const c = plantNorm(r.packer_code); if(c && !empty(r.plant)){ if(!code.has(c)) code.set(c, []); code.get(c).push(str(r.plant).trim()); } });
    return (plantIx = {exact:exact, code:code, memo:new Map()});
  }
  /* 返す = マスターの 書き方の 名前 ('' = 見つからない・決まらない) */
  function plantOf(p, code){
    if(empty(p)) return '';
    const X = plantIndex(), k = str(p) + '|' + str(code); if(X.memo.has(k)) return X.memo.get(k);
    let out = X.exact.get(plantNorm(p)) || '';
    if(!out){ const a = plantParts(p), L = a.pl.length < 2 || a.pl === 'UC' ? [] : Array.from(new Set(X.code.get(plantNorm(code)) || [])).filter(n => { const b = plantParts(n); return plantNorm(n).includes(a.pl) && (!a.co || !b.co || a.co === b.co); });
      if(L.length === 1) out = L[0]; }
    X.memo.set(k, out); return out;
  }
  SIM.plantOf = plantOf;
  const _gps = getPlantShort, _fsl = formatScheduleLine;
  getPlantShort = function(p){ return _gps(plantOf(p) || p); };
  formatScheduleLine = function(packerName, plantName){ const a = Array.from(arguments); a[1] = plantOf(plantName, packerName) || plantName; return _fsl.apply(this, a); };
  async function loadPlants(){ plantIx = null; if(SIM.demo) return; try{ SIM.packerAddr = (await LEENAI.master.get('packer_addr')) || []; }catch(e){ SIM.packerAddr = SIM.packerAddr || []; console.warn('[B-05 SIM] master_packer_addr を 読めません', e); } }

  /* SIM の 画面で マスターに 無い もの を 拾う (render の たび) */
  function plantKnown(p, code){ return !!plantOf(p, code) || PLANT_SHORT.some(([full]) => { const key = (full.match(/[(（]([^)）]+)[)）]/) || [null, full])[1]; return p === full || p.indexOf(key) >= 0; }); }
  SIM.scanExtra = function(){
    if(!SIM.isAdmin && !SIM.canFill) return;
    SIM.extra.clear();
    const ym = S.currentYear + '-' + String(S.currentMonth).padStart(2, '0');
    (S.schedules || []).forEach(s => { if(str(s.date).startsWith(ym) && s.truck && s.truck !== '未定' && SIM.schedOk(s) && (SIM.masterTrucks || []).indexOf(s.truck) < 0) SIM.extra.set('truck:' + s.truck, {type:'truck', val:s.truck, d:s.date}); });
    (S.compassSchedules || []).forEach(c => {
      if(!SIM.portOk(c.pol)) return;   /* ほかの 港・POL 不明 = 対象外 */
      if(c.drayGuid && !DRAY_MASTER_BY_GUID[c.drayGuid]) SIM.extra.set('xdray:' + c.drayGuid, {type:'dray', val:c.drayGuid, d:c.date});
      if(c.plant && !plantKnown(c.plant, c.packerCode)) SIM.extra.set('xplant:' + c.plant, {type:'plant', val:c.plant, d:c.date});
      if(c.itemCode && SIM.M.hscode && !SIM.M.hscode.some(r => str(r.item_code).trim() === c.itemCode)) SIM.extra.set('xitem:' + c.itemCode, {type:'item', val:c.itemCode, ja:c.itemJa, d:c.date});
    });
  };
  /* 日付の セルの 「未登録」 (管理者 = 全部・担当 = ドレー だけ) */
  SIM.unregChips = function(ds){
    if(!SIM.isAdmin && !SIM.canFill) return '';
    const N = needs(), ids = N.map(n => n.id);
    let h = '';
    SIM.extra.forEach((x, id) => {
      if(x.d !== ds || (!SIM.isAdmin && x.type !== 'truck')) return;
      let nid = x.type === 'truck' ? 'truck:' + x.val : id;
      if(x.type === 'truck' && ids.indexOf(nid) < 0){ const n = N.find(n => n.op === 'add' && n.master === 'dray' && n.row.b05_short === x.val); if(n) nid = n.id; }   /* 会社ごと まだ 無い = その 会社の 行 */
      if(ids.indexOf(nid) < 0) return;
      const lbl = x.type === 'truck' ? 'ドレー ' + x.val : x.type === 'dray' ? 'ドレー ' + x.val.slice(0, 8) + '…' : x.type === 'plant' ? '営業所 ' + x.val : '品目 ' + x.val;
      h += '<span class="sim-unreg" data-need="' + esc(nid) + '" title="マスターに ありません — 押すと 登録">未登録 ' + esc(lbl) + '</span> ';
    });
    return h;
  };

  /* ══ 登録 画面 (v4.49 — 質問 1 行ずつ。細かい 欄は ⓘ の 中・管理者 だけ) ══ */
  let admCode = '';   /* 管理者の 社員コード (B-06 が 社員マスターから 探す — コードに 名前を 書かない) */
  const admName = () => admCode || '管理者';
  const GROUPS = [['会社を 選んでください', n => n.op === 'attach' && n.pick < 0], ['運送会社', n => n.master === 'dray'], ['営業所', n => /^営業所/.test(n.kind)], ['圧縮場', n => n.kind === '圧縮場'],
    ['港渡し 購買元', n => n.kind === '港渡し購買元'], ['表示名', n => n.kind === '表示名'], ['品目', n => n.kind === '品目'], ['社員', n => n.kind === '社員'], ['その他', () => true]];
  const mine = n => SIM.isAdmin || n.op === 'attach';   /* 自分で 登録 できる 行 (担当 = 既存 会社に B-05略称 を 付ける だけ) */
  function question(n, V){
    if(n.op === 'attach') return '';
    const nm = str(V.name || V.name_ja || V.item_ja), sh = str(V.b05_short || V.short);
    if(n.kind === 'ドレー会社') return nm ? 'B-05 の「' + (sh || nm) + '」= ' + nm + ' ですか？（マスターに 新しく 追加）' : 'COMPASS の 運送会社（番号 ' + str(V.guid).slice(0, 8) + '…）が 未登録です — 会社名は？';
    if(n.kind === 'ドレー色') return '「' + n.label + '」の 色を 元の B-05 と 同じに しますか？';
    if(n.kind === '表示名') return '「' + nm + '」を「' + sh + '」と 表示しますか？';
    if(n.kind === '品目') return '品目「' + str(V.item_code) + (nm ? ' ' + nm : '') + '」を 登録しますか？';
    if(n.kind === '社員') return '社員「' + str(V.code) + ' ' + nm + '」を 登録しますか？';
    return n.kind.replace(/\(.*\)$/, '') + '「' + nm + '」' + (sh && sh !== nm ? '（略称 ' + sh + '）' : '') + 'を 登録しますか？';
  }
  function openReg(onlyId){
    if(!SIM.isAdmin && !SIM.canFill) return;
    const all = needs(), list = onlyId ? all.filter(n => n.id === onlyId) : all;
    let ov = document.getElementById('sim-reg-ov'); if(ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'sim-reg-ov'; ov.className = 'modal-overlay open';
    let comps = SIM.M.dray || [], busy = false;
    const pickOf = list.map(n => n.op === 'attach' && n.pick >= 0 ? comps[n.pick] : null), done = new Set();
    const fold = v => str(v).normalize('NFKC').toLowerCase().replace(/\s+/g, ''), keyOf = r => fold(str(r.name) + '|' + str(r.short) + '|' + str(r.b05_short) + '|' + str(r.id));
    const fld = (k, v) => '<label class="sim-rf"><span>' + esc(LABEL[k] || k) + '</span><input data-k="' + esc(k) + '" value="' + esc(v) + '"></label>';
    const optsOf = (q, cur) => { const k = fold(q), hit = comps.filter(r => !k || keyOf(r).includes(k));
      return '<option value="-1">— 会社を 選ぶ（' + hit.length + ' 社）—</option>' + comps.map((r, x) => r !== cur && hit.indexOf(r) < 0 ? '' : '<option value="' + x + '"' + (r === cur ? ' selected' : '') + '>' + esc(str(r.name) || '（名前なし）') + '　[' + esc(r.short) + ']' + (empty(r.b05_short) ? '' : '　※登録済み ' + esc(r.b05_short)) + '</option>').join(''); };
    const info = (n, i) => {
      if(n.op !== 'attach') return '<div class="muted">master_' + esc(n.master) + ' · ' + (n.op === 'add' ? '行を 追加' : '空欄 補充: ' + esc(n.label)) + ' — ' + esc(n.note || '') + '</div>' + Object.entries(n.op === 'add' ? n.row : n.set).map(([k, v]) => fld(k, v)).join('');
      return '<div class="muted">選んだ 会社の「B-05略称」の 空欄に「' + esc(n.truck) + '」を 入れます。会社名・short など ほかの 値は 変えません。</div>'
        + (SIM.isAdmin ? '<label class="sim-am"><input type="radio" name="sim-am' + i + '" value="fill" checked> 既存 会社に 付ける</label><div class="sim-af">' + fld('b05_color', n.set.b05_color).replace('<input ', '<input class="sim-ac" ') + '</div>'
          + '<label class="sim-am"><input type="radio" name="sim-am' + i + '" value="add"> 新しい 会社として 追加</label><div class="sim-aa">' + Object.keys(n.row).map(k => fld(k, n.row[k])).join('') + '</div>' : ''); };
    const rowHtml = (n, i) => { const me = mine(n), at = n.op === 'attach', open = me && !at && (n.id.startsWith('xdray:') || n.id.startsWith('xplant:'));
      return '<div class="sim-rw' + (at && n.pick < 0 ? ' pick' : '') + '" data-i="' + i + '" data-need="' + esc(n.id) + '"' + (at ? ' data-at="1"' : '') + '><div class="sim-rq">' + (me ? '<input type="checkbox" class="sim-rc" title="まとめて 登録する 時に 選ぶ">' : '')
        + '<b class="sim-qt"></b><span class="sim-rb">' + (me ? '<button class="btn btn-primary btn-sm sim-r1">✓ はい、登録</button>' + (at ? '<button class="btn btn-ghost btn-sm sim-other">別の会社を選ぶ</button>' : '') + '<button class="btn btn-ghost btn-sm sim-i" title="くわしく">ⓘ</button>' : '<button class="btn btn-ghost btn-sm sim-ask">✉ ' + esc(admName()) + ' に 依頼</button>') + '</span></div>'
        + (at ? '<div class="sim-sel"' + (n.pick < 0 ? '' : ' hidden') + '><input type="text" class="sim-aq" placeholder="🔍 会社名で 絞る"> <select class="sim-as">' + optsOf('', pickOf[i]) + '</select>' + (SIM.isAdmin ? '' : '<button class="btn btn-ghost btn-sm sim-ask">この 中に ない → ' + esc(admName()) + ' に 依頼</button>') + '</div>' : '')
        + '<div class="sim-inf"' + (open ? '' : ' hidden') + '>' + (me ? info(n, i) : '') + '</div><div class="sim-aw"></div></div>'; };
    const rest = list.map((n, i) => i), grp = (idx) => { let h = ''; const left = new Set(idx); GROUPS.forEach(([t, f]) => { const L = Array.from(left).filter(i => f(list[i])); if(!L.length) return; L.forEach(i => left.delete(i)); h += '<div class="sim-rg">' + esc(t) + ' <span class="muted">' + L.length + '件</span></div>' + L.map(i => rowHtml(list[i], i)).join(''); }); return h; };
    const own = rest.filter(i => mine(list[i])), oth = rest.filter(i => !mine(list[i]));
    ov.innerHTML = '<div class="modal" style="width:820px"><div class="modal-header"><div><div class="modal-title">🗂 マスター登録 — <span id="sim-reg-n"></span></div>'
      + '<div class="modal-date">1 つずつ 確かめて「はい、登録」を 押してください（対象: TOKYO・YOKOHAMA）</div></div><button class="modal-close" id="sim-reg-x">×</button></div><div class="modal-body">'
      + (list.length ? '' : '<div class="muted">登録が 要る ものは ありません ✅</div>') + grp(own)
      + (oth.length ? '<details class="sim-oth"' + (own.length ? '' : ' open') + '><summary>' + esc(admName()) + ' だけが 登録できる もの ' + oth.length + '件</summary>' + grp(oth) + '</details>' : '')
      + '<div id="sim-reg-msg" style="font-size:12px"></div></div>'
      + '<div class="modal-footer"><button class="btn btn-ghost" id="sim-reg-close">閉じる</button>' + (own.length ? '<button class="btn btn-primary" id="sim-reg-all"></button>' : '') + '</div></div>';
    document.body.appendChild(ov);
    const close = () => ov.remove(), msg = ov.querySelector('#sim-reg-msg'), rowsEl = Array.from(ov.querySelectorAll('.sim-rw')), ab = ov.querySelector('#sim-reg-all');
    ov.querySelector('#sim-reg-x').onclick = close; ov.querySelector('#sim-reg-close').onclick = close;
    const amode = tr => { const r = tr.querySelector('input[type=radio]:checked'); return r ? r.value : 'fill'; };
    const vals = (tr, sel) => { const o = {}; tr.querySelectorAll((sel || '.sim-inf') + ' input[data-k]').forEach(el => { o[el.dataset.k] = el.value.trim(); }); return o; };
    /* その 行の まま 登録 できない 理由 ('' = できる) */
    const rowNg = tr => { const i = +tr.dataset.i, n = list[i];
      if(n.op !== 'attach') return n.kind === 'ドレー会社' && !vals(tr).name ? '会社名を 入れて ください' : '';
      const add = amode(tr) === 'add', t = add ? vals(tr, '.sim-aa').b05_short : n.truck, r = add ? null : pickOf[i];
      if(!add){ if(!r) return '会社を 選んで ください'; if(!empty(r.b05_short)) return 'この 会社には もう B-05略称「' + str(r.b05_short) + '」が あります — 上書き しません'; }
      const o = t && comps.find(c => c !== r && str(c.b05_short).trim() === t); return o ? 'B-05略称「' + t + '」は もう ' + str(o.name || o.short) + ' に あります — 2 社には 付けられません' : ''; };
    const paintAll = () => {
      const left = own.filter(i => !done.has(i)).length, ck = rowsEl.filter(tr => { const c = tr.querySelector('.sim-rc'); return c && c.checked; }).length;
      ov.querySelector('#sim-reg-n').textContent = '確認 ' + left + '件';
      if(ab){ ab.textContent = '選んだ ' + ck + '件を 登録'; ab.disabled = busy || !ck; } };
    const paint = tr => { const i = +tr.dataset.i, n = list[i], q = tr.querySelector('.sim-qt');
      if(done.has(i)) return;
      if(!mine(n)){ q.textContent = question(n, n.op === 'add' ? n.row : n.set); return; }
      const ng = rowNg(tr), c = tr.querySelector('.sim-rc'), r = pickOf[i], add = n.op === 'attach' && amode(tr) === 'add';
      if(n.op === 'attach'){ q.textContent = add ? '「' + n.truck + '」を 新しい 会社として 追加しますか？' : r ? 'B-05 の「' + n.truck + '」= ' + str(r.name || r.short) + ' ですか？' : 'B-05 の「' + n.truck + '」は どの 会社ですか？';
        const aa = tr.querySelector('.sim-aa'); if(aa){ aa.hidden = !add; tr.querySelector('.sim-af').hidden = add; } tr.querySelector('.sim-other').hidden = add || !tr.querySelector('.sim-sel').hidden; if(add) tr.querySelector('.sim-sel').hidden = true; else if(!r) tr.querySelector('.sim-sel').hidden = false; }
      else q.textContent = question(n, Object.assign({}, n.row, n.set, vals(tr)));
      tr.classList.toggle('pick', n.op === 'attach' && !add && !r);
      tr.querySelector('.sim-r1').disabled = busy || !!ng; c.disabled = busy || !!ng; if(ng) c.checked = false;
      tr.querySelector('.sim-aw').textContent = ng ? (n.op !== 'attach' || (!add && !r) ? '' : '⚠ ' + ng) : r && !add && empty(r.guid) ? '⚠ この 会社は COMPASS の 番号が 空 — 登録しても COMPASS の 行とは つながりません' : ''; };
    const collect = tr => { const i = +tr.dataset.i, n = clone(list[i]);
      if(n.op === 'attach'){
        if(SIM.isAdmin && amode(tr) === 'add') return {id:n.id, master:'dray', op:'add', row:vals(tr, '.sim-aa')};
        const r = pickOf[i], op = {id:n.id, master:'dray', op:'fill', match:empty(r.guid) ? {short:str(r.short)} : {guid:str(r.guid)}, same:{short:str(r.short), name:str(r.name)}, set:{b05_short:n.truck}};
        if(SIM.isAdmin) op.set.b05_color = tr.querySelector('.sim-ac').value.trim();   /* 色は 管理者 だけ */
        return op; }
      if(n.op === 'add') n.row = vals(tr); else n.set = vals(tr); return n; };
    const askTxt = tr => { const i = +tr.dataset.i, n = list[i], r = pickOf[i];
      const L = n.op === 'attach' ? (r ? 'B-05 の「' + n.truck + '」= ' + str(r.name || r.short) + ' （B-05略称 を 付ける）' : '運送会社「' + n.truck + '」— マスターに 合う 会社が 見つかりません') : question(n, n.op === 'add' ? n.row : n.set).replace(/ (ですか？|を? ?(追加|登録|表示)しますか？).*$/, '').replace(/ — 会社名は？$/, '') + '（' + n.kind + '）';
      return '【B-05 SIM マスター登録の お願い】\n' + L + '\n登録を お願いします。'; };
    const ask = async tr => { const t = askTxt(tr), aw = tr.querySelector('.sim-aw'); let st = 'none';
      try{ const b6 = SIM.opener && !SIM.opener.closed && SIM.opener.B6SIM; if(b6 && b6.ask) st = await b6.ask(t); }catch(e){ console.warn('[B-05 SIM] 依頼', e); }
      if(st === 'ok'){ aw.textContent = '✉ B-06 の 窓に 文を 用意しました — 確かめて「送る」を 押してください'; SIM.backToB06(); return; }
      aw.innerHTML = esc(st === 'off' ? '今 ' + admName() + ' は B-06 を 開いていません（✉ は 開いている 人に だけ 送れます）— 下の 文を コピーして 送ってください' : 'B-06 の ✉ を 開けません — 下の 文を コピーして 送ってください') + '<textarea class="sim-at" rows="3" readonly></textarea>';
      const a = aw.querySelector('textarea'); a.value = t; a.select(); };
    const askBtn = (tr, text) => { const aw = tr.querySelector('.sim-aw'); aw.textContent = text + ' '; if(SIM.isAdmin) return; const b = document.createElement('button'); b.className = 'btn btn-ghost btn-sm sim-ask'; b.textContent = '✉ ' + admName() + ' に 依頼'; aw.appendChild(b); };
    const run = async trs => {
      if(busy) return; trs = trs.filter(tr => !done.has(+tr.dataset.i) && mine(list[+tr.dataset.i]) && !rowNg(tr)); if(!trs.length) return;
      const items = trs.map(collect), by = {}, why = {}, deny = {}; items.forEach(n => { (by[n.master] = by[n.master] || []).push(n); });
      busy = true; rowsEl.forEach(tr => tr.querySelectorAll('button,input,select').forEach(b => b.disabled = true)); paintAll(); msg.textContent = '登録中…';
      for(const name of Object.keys(by)){
        try{ const r = await masterWrite(name, by[name]); Object.assign(why, r.why); }
        catch(e){ const no = e.code === 403; by[name].forEach(n => { why[n.id] = no ? 'MASTER フォルダの 書き込み権限が ありません' + (SIM.isAdmin ? '' : ' — ' + admName() + ' に 依頼') : e.message; if(no || e.simBlocked || e.deny) deny[n.id] = 1; }); }
      }
      await readMasters(true); apply();
      try{ render(); }catch(e){ console.warn(e); }
      busy = false;
      const now = new Set(needs().map(n => n.id)); let ok = 0, ng = 0;
      const old = pickOf.slice(); comps = SIM.M.dray || [];   /* ほかの 人の 登録も 入った 新しい 一覧で 選び直す */
      old.forEach((r, i) => { if(r) pickOf[i] = comps.find(c => empty(r.guid) ? empty(c.guid) && str(c.short) === str(r.short) && str(c.name) === str(r.name) : up(c.guid) === up(r.guid)) || null; });
      const sent = new Map(trs.map((tr, k) => [tr, items[k].id]));
      rowsEl.forEach(tr => { const i = +tr.dataset.i, id = sent.get(tr); if(done.has(i)) return;
        tr.querySelectorAll('button,input,select').forEach(b => b.disabled = false);
        const s = tr.querySelector('.sim-as'); if(s) s.innerHTML = optsOf(tr.querySelector('.sim-aq').value, pickOf[i]);
        if(id && !why[id] && !now.has(id)){ ok++; done.add(i); tr.classList.add('done'); tr.classList.remove('pick'); tr.querySelectorAll('.sim-sel,.sim-inf').forEach(x => x.hidden = true); tr.querySelector('.sim-rb').innerHTML = '<b class="sim-ok">✓ 登録済</b>'; tr.querySelector('.sim-rc').checked = false; tr.querySelector('.sim-rc').disabled = true; tr.querySelector('.sim-aw').textContent = ''; return; }
        paint(tr);
        if(id){ ng++; const w = '✖ ' + (why[id] || '登録を 確認 できません — もう 一度 開いて ください'); if(deny[id]) askBtn(tr, w); else tr.querySelector('.sim-aw').textContent = w; } });
      msg.textContent = ''; paintAll();
      toast('マスター登録: ' + ok + '件 登録' + (ng ? '・' + ng + '件 できませんでした' : ''), ng ? 'err' : 'ok');
    };
    ov.addEventListener('input', ev => { const tr = ev.target.closest('.sim-rw'); if(!tr) return; const i = +tr.dataset.i;
      if(ev.target.classList.contains('sim-aq')) tr.querySelector('.sim-as').innerHTML = optsOf(ev.target.value, pickOf[i]);
      else if(ev.target.dataset.k) paint(tr); paintAll(); });
    ov.addEventListener('change', ev => { const tr = ev.target.closest('.sim-rw'); if(!tr) return;
      if(ev.target.classList.contains('sim-as')) pickOf[+tr.dataset.i] = comps[+ev.target.value] || null;
      if(!ev.target.classList.contains('sim-rc')) paint(tr); paintAll(); });
    ov.addEventListener('click', ev => { const b = ev.target.closest('button'), tr = ev.target.closest('.sim-rw'); if(!b || busy) return;
      if(b === ab){ run(rowsEl.filter(x => { const c = x.querySelector('.sim-rc'); return c && c.checked; })); return; }
      if(!tr) return;
      if(b.classList.contains('sim-r1')) run([tr]);
      else if(b.classList.contains('sim-other')){ tr.querySelector('.sim-sel').hidden = false; b.hidden = true; tr.querySelector('.sim-aq').focus(); }
      else if(b.classList.contains('sim-i')) tr.querySelector('.sim-inf').hidden = !tr.querySelector('.sim-inf').hidden;
      else if(b.classList.contains('sim-ask')) ask(tr); });
    rowsEl.forEach(paint); paintAll();
  }
  SIM.openReg = openReg;
  document.addEventListener('click', ev => { const c = ev.target.closest && ev.target.closest('.sim-unreg'); if(!c) return; ev.stopPropagation(); ev.preventDefault(); openReg(c.dataset.need); }, true);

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
    const res = {added:0, filled:0, skipped:[], why:{}, errors:[], names:[], filledKeys:new Map()};
    const keyOf = (row) => (doc.unique || []).map(u => str(row[u])).join('|');
    const used = new Set((doc.unique || []).length ? doc.items.map(keyOf) : []);
    /* 同じ B-05略称 を 2 つの 会社に 付けない (ドレー だけ — 品目の 略称は 同じで よい) */
    const dupB = (v, r) => name === 'dray' && !empty(v) ? doc.items.find(x => x !== r && str(x.b05_short).trim() === str(v).trim()) : null;
    const need = new Set();
    ops.forEach(op => Object.keys(op.op === 'add' ? op.row : op.set).forEach(k => need.add(k)));
    need.forEach(k => { if(!doc.fields.some(f => f.key === k)) doc.fields.push({key:k, label:LABEL[k] || k}); });   /* 新しい 欄 = fields の 最後に */
    const skip = (op, w) => { res.skipped.push(w); if(op.id && !res.why[op.id]) res.why[op.id] = w; };
    ops.forEach(op => {
      if(op.op === 'add'){
        const row = {}; Object.entries(op.row).forEach(([k, v]) => { if(!empty(v)) row[k] = v; });
        if(!Object.keys(row).length){ skip(op, '空の 行'); return; }
        doc.fields.forEach(f => {
          const v = str(row[f.key]).trim();
          if(f.required && !v) res.errors.push(f.label + ': 必須項目です');
          if(v && f.type === 'email' && !OKMAIL.test(v)) res.errors.push(f.label + ': メール形式エラー (' + v + ')');
        });
        if(row.guid && doc.items.some(r => up(r.guid) === up(row.guid) && str(r.kind) === str(row.kind))){ skip(op, 'GUID が 既に ある ' + str(row.name || row.guid)); return; }
        if((doc.unique || []).length){ const k = keyOf(row); if(used.has(k)){ skip(op, 'キー重複 ' + k); return; } used.add(k); }
        { const o = dupB(row.b05_short); if(o){ skip(op, 'B-05略称 ' + row.b05_short + ' は もう ' + str(o.name || o.short) + ' に あります'); return; } }
        doc.items.push(row); res.added++; res.names.push(str(row.name || row.short || row.code || row.item_code || row.guid));
      } else {
        const mk = Object.keys(op.match)[0], mv = op.match[mk];
        const idx = doc.items.findIndex(r => (mk === 'guid' ? up(r[mk]) === up(mv) : str(r[mk]).trim() === str(mv).trim()) && (!op.same || Object.keys(op.same).every(k => str(r[k]) === op.same[k])));
        if(idx < 0){ skip(op, '行が 見つからない ' + mv); return; }
        const r = doc.items[idx]; let n = 0;
        if(name === 'dray' && !empty(op.set.b05_short)){
          if(!empty(r.b05_short) && str(r.b05_short).trim() !== str(op.set.b05_short).trim()){ skip(op, '既に B-05略称 ' + r.b05_short + ' あり ' + str(r.name || r.short)); return; }   /* 色だけ 入れる ことも しない */
          const o = dupB(op.set.b05_short, r); if(o){ skip(op, 'B-05略称 ' + op.set.b05_short + ' は もう ' + str(o.name || o.short) + ' に あります'); return; }
        }
        Object.entries(op.set).forEach(([k, v]) => { if(!empty(v) && empty(r[k])){ r[k] = v; n++; const s = res.filledKeys.get(idx) || new Set(); s.add(k); res.filledKeys.set(idx, s); } else if(!empty(v) && str(r[k]) !== str(v)) skip(k === 'b05_color' ? {} : op, '既に 値 あり ' + str(r.name || r.short) + '.' + k); });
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
  const denyErr = m => { const e = new Error(m); e.deny = true; return e; };
  async function masterWrite(name, ops){
    const adm = SIM.isAdmin && await window.__simAdminOk();
    if(!adm){   /* 担当・補助 = 既存 会社の B-05略称 の 空欄 だけ (sim-guard.js も 送る 直前に 同じ ことを 確かめる) */
      if(!SIM.canFill) throw denyErr('管理者 と TOKYO・YOKOHAMA の 担当 だけ 登録 できます');
      if(name !== 'dray' || !ops.length || !ops.every(o => o.op === 'fill' && Object.keys(o.set).join() === 'b05_short' && !empty(o.set.b05_short))) throw denyErr('これは 管理者 だけ 登録 できます');
    }
    const p = MASTER_PATH() + '/master_' + name + '.json';
    for(let attempt = 0; attempt < 3; attempt++){
      let cur = await mGet(p);
      if(!cur){
        if(!adm) throw denyErr('master_' + name + '.json が ありません');
        if(!confirm('master_' + name + '.json が ありません。新しい マスター ファイルを 作りますか？')) throw new Error('作成を 取り消しました');
        cur = {text:null, doc:{title:name, fields:[], unique:[], items:[], history:[]}, etag:null};
      }
      const doc = clone(cur.doc);
      if(doc.edit_admin === true && !portalAdmin()) throw denyErr('この マスターは 管理者 (portal_admin) だけ 編集 できます');
      const before = clone(doc.items || []);
      const res = applyOps(doc, ops, name);
      if(res.errors.length) throw new Error(res.errors.slice(0, 3).join(' / '));
      if(!res.added && !res.filled) return res;
      verifyAdditive(before, doc.items, res.filledKeys);
      if((doc.unique || []).length){ const seen = {}; doc.items.forEach(r => { const k = doc.unique.map(u => str(r[u])).join('|'); if(seen[k]) throw new Error('キー重複: ' + k); seen[k] = true; }); }
      if(cur.text){   /* 書く 前の 写し */
        const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '_') + '_' + Math.random().toString(36).slice(2, 6);
        const bp = MASTER_PATH() + '/_backup/master_' + name + '_' + ts + '.json';
        try{ await mPut(bp, cur.text, null); }catch(e){ const er = new Error('写し (_backup) を 作れません (' + (e && e.message || e) + ') — 中止'); er.code = e && e.code; er.simBlocked = e && e.simBlocked; throw er; }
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
    await loadRole();
    await loadPlants();
    apply();
  };
  /* 担当・補助 か (画面用 — cfg/cols の 権限と 同じ 根拠: 社員マスターの メール → 社員コード → pol_staff の 担当・補助。表に ない 港 = pol "*")。本当の 検査は sim-guard.js */
  async function loadRole(){
    SIM.canFill = false; if(SIM.demo || !MKEY) return;
    try{ if(SIM.opener.B6SIM.adminCode) admCode = str(await SIM.opener.B6SIM.adminCode()); }catch(e){}
    if(SIM.isAdmin) return;
    try{
      const em = str(LEENAI.user && LEENAI.user.email).trim().toLowerCase(), me = em && (SIM.M.staff || []).find(r => r.code && str(r.email).trim().toLowerCase() === em); if(!me) return;
      const P = (await LEENAI.master.get('pol_staff')) || [], of = p => P.find(r => up(r.pol) === p);
      SIM.canFill = SIM.PORTS.some(p => { const r = of(p) || of('*'); return !!r && [r.staff, r.assist].some(c => str(c).trim() === str(me.code).trim()); });
    }catch(e){ console.warn('[B-05 SIM] 担当を 読めません', e); }
  }

  const css = document.createElement('style');
  css.textContent = '.sim-unreg{cursor:pointer;display:inline-block;font-size:9px;font-weight:700;color:#c92a2a;border:1px dashed #c92a2a;border-radius:3px;padding:0 3px;margin:1px 0}.sim-unreg:hover{background:#c92a2a;color:#fff}'
    + '.sim-rf{display:inline-flex;flex-direction:column;margin:0 6px 4px 0;font-size:10px;color:var(--text2)}.sim-rf input{font-size:12px;padding:2px 4px;width:150px;background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:4px}'
    + '#sim-reg-ov [hidden]{display:none!important}.sim-rg{font-weight:700;font-size:13px;margin:12px 0 4px}.sim-rw{border:1px solid var(--border);border-radius:6px;padding:7px 10px;margin:0 0 5px}.sim-rw.pick{border-color:#f59f00;background:rgba(245,159,0,.16)}.sim-rw.done{opacity:.5;background:var(--surface2)}'
    + '.sim-rq{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sim-qt{flex:1 1 300px;font-size:13px;font-weight:600}.sim-rb{display:flex;gap:5px;align-items:center}.sim-rb button:disabled,#sim-reg-all:disabled{opacity:.4;cursor:not-allowed}.sim-ok{color:var(--success,#2b8a3e);font-size:12px}'
    + '.sim-sel,.sim-inf{margin:6px 0 2px 24px;font-size:11px}.sim-oth{margin-top:14px;font-size:12px}.sim-oth summary{cursor:pointer;color:var(--text2)}.sim-at{display:block;width:100%;margin-top:4px;font-size:12px;background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:4px}'
    + '.sim-am{display:block;font-size:12px;margin:2px 0}.sim-af,.sim-aa{margin:2px 0 6px 20px}.sim-aq,.sim-as{font-size:12px;padding:3px 6px;background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:4px;margin:0 4px 4px 0}.sim-aq{width:170px}.sim-as{width:300px}.sim-aw{color:var(--danger);font-size:11px;font-weight:700}';
  document.head.appendChild(css);
})();
