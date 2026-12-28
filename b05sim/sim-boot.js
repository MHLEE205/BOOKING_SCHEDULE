/* SIM v1.2 (B-06 v4.27 · 2026-12-24): 대상 TOKYO·YOKOHAMA 한정 (v1.1: 요청 타임아웃·자동 회복 SIM.net) */
/* B-05 SIM(TEST) — 로그인 빌리기 (sim-boot.js). LEENAI_COMMON 바로 뒤, B-05 본체보다 먼저 읽는다.
   B-06 에서 「B-05 SIM(TEST)」 로 연 창 (window.opener = B-06, 같은 출처) 의 로그인을 빌린다 — PC 위젯 전용 창 (startBorrowed) 과 같은 방식.
   Azure 의 redirect URI 를 늘리지 않는다 (이 페이지는 로그인 화면으로 가지 않음). 빌리지 못하면 「B-06 から 開いてください」.
   B-05 본체의 LEENAI.init(...) 은 여기서 바꿔 끼운 init 이 받아 두었다가, 모든 스크립트 (sim-layer.js 포함) 가 읽힌 뒤 시작한다. */
(function(){
  'use strict';
  var SIM = window.SIM = {
    src: {repo:'MHLEE205/DRAY_SCHEDULE', commit:'f95d538', version:'6.3', date:'2026-12-01'},   /* 복사한 원본 — index.html 머리와 같게 */
    sys: 'B-05SIM', name: 'DRAYスケジュール管理(TEST)',
    demo: false, opener: null, user: null, st: null, tok: {},
  };
  if(!window.LEENAI) return;

  function openerOk(){
    try{ var o = window.opener; return !!o && !o.closed && o.location.origin === location.origin && !!o.LEENAI; }catch(e){ return false; }
  }
  function liveOk(){ try{ return !!(SIM.opener && !SIM.opener.closed && SIM.opener.LEENAI && SIM.opener.LEENAI.auth); }catch(e){ return false; } }
  SIM.openerAlive = liveOk;

  async function token(k){
    if(SIM.demo) return 'DEMO';
    if(liveOk()){
      try{ var t = await SIM.opener.LEENAI.auth.token(k); if(t) SIM.tok[k] = {t:String(t), at:Date.now()}; return t ? String(t) : t; }
      catch(e){ if(liveOk()) throw e; }
    }
    var c = SIM.tok[k]; if(c && Date.now() - c.at < 45*60e3) return c.t;
    needLogin(); throw new Error('ログインが 必要です（B-06 から もう一度 開いてください）');
  }
  function needLogin(){
    if(document.getElementById('sim-relogin')) return;
    var d = document.createElement('div'); d.id = 'sim-relogin';
    d.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:99999;background:var(--surface,#222);border:1px solid var(--warn,#f59f00);border-radius:8px;padding:10px 16px;color:var(--text,#ddd)';
    d.textContent = 'B-06 の タブが 閉じたため ログインが 切れました — B-06 の「B-05 SIM(TEST)」から もう一度 開いてください';
    document.body.appendChild(d);
  }


  /* ══ 通信の 決まり (B-06 v4.26 — B-06 v4.21 の SpMemo と 同じ 考え方) — SharePoint/Graph・Dataverse・元 B-05 ページ の 読み書きは 全部 ここを 通す
     ・読み (GET): 20 秒で 切る (返事が 来たら 本文に もう 20 秒)・自動で 2 回 やり直す
     ・書き (PUT): 30 秒で 切る・そのまま やり直す ことは しない → e.amb (届いたか 不明) → N.put が 読んで 確かめる (中身 同じ = 保存 済み・版が そのまま = 条件つきで もう 一度・ほか = 412)
     ・429/503: 順番を 返して その 相手 全部を Retry-After まで 休む (上限 120 秒)・401: B-06 から トークンを 借り直して 1 回だけ
     ・スリープ復帰・online・また 見えた 時: 止まった 要求を 捨てて やり直し → SIM.heal (sim-layer.js) が 読み直す
     ・送るのは window.fetch (= sim-guard の 門を 通る)。MASTER の PUT だけ send = __simMasterFetch (鍵 + 管理者) */
  var N = SIM.net = {
    S: {graph:mkSvc('SharePoint', 3), dataverse:mkSvc('COMPASS (Dataverse)', 8), web:mkSvc('元 B-05', 2)},
    need: {}, nextHeal: 0, healN: 0,
  };
  function mkSvc(name, max){ return {name:name, max:max, run:0, q:[], live:new Set(), pause:0, pauseLen:0, out:0, prog:0, fails:0, tm:0}; }
  var offUntil = 0;
  function nErr(msg, amb){ var e = new Error(msg); e.sp = true; e.amb = !!amb; return e; }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  N.cap = function(p, ms, msg){ var t; return Promise.race([Promise.resolve(p), new Promise(function(_, no){ t = setTimeout(function(){ no(nErr(msg)); }, ms); })]).finally(function(){ clearTimeout(t); }); };
  function next(V){
    var w = Math.max(V.pause, offUntil) - Date.now();
    if(w > 0){ clearTimeout(V.tm); V.tm = setTimeout(function(){ next(V); }, Math.min(w + 20 + Math.random()*300, 15e3)); return; }
    while(V.run < V.max && V.q.length){ V.run++; V.q.shift()(); }
  }
  async function one(V, url, opt, tok, ms, send, L){
    var ac = new AbortController(), o = Object.assign({}, opt, {signal:ac.signal, headers:Object.assign({}, tok ? {Authorization:'Bearer ' + tok} : {}, opt.headers || {})});
    var stop, cut = new Promise(function(_, no){ stop = no; }), tm;
    L.t = Date.now(); L.why = ''; L.cut = function(why){ if(L.why) return; L.why = why; stop(new Error(why)); try{ ac.abort(); }catch(e){} };
    var arm = function(){ clearTimeout(tm); tm = setTimeout(function(){ L.cut('timeout'); }, ms); };
    arm(); V.live.add(L);
    try{
      var run = (async function(){ var r = await (send ? send(url, o) : window.fetch(url, o)); arm(); return {status:r.status, headers:r.headers, body:await r.blob()}; })();
      run.catch(function(){});
      return await Promise.race([run, cut]);
    }catch(e){ if(e && e.simBlocked) throw e; if(!L.why) L.why = 'net'; return null; }
    finally{ clearTimeout(tm); V.live.delete(L); }
  }
  /* 401: B-06 の 共通ファイルは SharePoint の 一覧 読みが 401 の 時に トークンを 捨てて 取り直す → それを 1 回 借りる (読み取り だけ・共通ファイルは 変えない)。
     Dataverse は 捨てる 窓口が 無い → B-06 に もう 一度 聞く だけ (期限切れ なら B-06 が 更新して 渡す) */
  function fresh(k){
    delete SIM.tok[k];
    if(k !== 'graph' || !liveOk()) return Promise.resolve();
    if(!N._p401) N._p401 = N.cap(Promise.resolve().then(function(){ return SIM.opener.LEENAI.sp.list('古紙/-. AI 活用/B-06_MEMO/presence'); }), 15e3, '401').catch(function(){}).finally(function(){ N._p401 = null; });
    return N._p401;
  }
  /* k = graph / dataverse / web。返す = Response (本文は もう 読み終わって いる)。o: {ms, tries, send, st} */
  N.req = async function(k, url, opt, o){
    opt = opt || {}; o = o || {};
    var V = N.S[k], get = !opt.method || String(opt.method).toUpperCase() === 'GET', ms = o.ms || (get ? 20e3 : 30e3), tries = o.tries == null ? 2 : o.tries;
    var n429 = 0, nBad = 0, n401 = 0, nRec = 0, noRes = V.name + ' の 応答が ありません';
    var bad = function(e){ V.fails++; throw e; };
    if(!V.out++) V.prog = Date.now();
    try{
      for(;;){
        var tok = null;
        if(k !== 'web'){
          try{ tok = await N.cap(LEENAI.auth.token(k), 15e3, 'B-06 から ログインを 借りられません（応答なし）'); }   /* 送る 前 = 書きも やり直して よい */
          catch(e){ if(!e.sp || ++nBad > tries) bad(e); V.fails++; await sleep(1500); continue; }
          if(!tok) bad(nErr(V.name + ' の ログインが 切れました（B-06 を 読み直して もう一度 開いてください）'));
        }
        await new Promise(function(r){ V.q.push(r); next(V); });
        var L = {get:get}, r = null;
        try{ r = await one(V, url, opt, tok, ms, o.send, L); }
        finally{ V.run--; next(V); }
        if(!r){
          var off = L.why === 'net' && navigator.onLine === false;
          if(off) offUntil = Date.now() + 15e3;
          if(!get) bad(nErr(noRes + '（保存できたか 不明）', true));
          if(off) continue;
          if(L.why === 'recover' && ++nRec <= 5) continue;
          if(++nBad > tries) bad(nErr(noRes));
          V.fails++; await sleep(nBad > 1 ? 4000 : 1500); continue;
        }
        V.prog = Date.now();
        if(r.status === 401 && k !== 'web' && !n401++){ await fresh(k); continue; }
        if(r.status === 429 || r.status === 503){
          if(r.status === 503 && o.st) o.st.re = true;   /* 503 = 届いた かも しれない */
          if(n429++ < 5){
            var ra = parseFloat(r.headers.get('Retry-After')), sec = Math.max(1, Math.min(120, isNaN(ra) ? 2*n429 : ra));
            if(Date.now() + sec*1000 > V.pause){ V.pause = Date.now() + sec*1000; V.pauseLen = sec; }
            continue;
          }
          V.fails++;
        } else V.fails = 0;
        return new Response([101, 204, 205, 304].indexOf(r.status) >= 0 ? null : r.body, {status:r.status, headers:r.headers});
      }
    }finally{ V.out--; }
  };
  N.fail = function(msg, code){ var e = new Error(msg + ' (' + code + ')'); e.code = code; if(code === 429 || code === 503) e.sp = true; return e; };
  function e412(){ var e = new Error('412'); e.status = 412; return e; }
  /* SharePoint の 1 ファイル: {etag, text} (無い = null)。base = …/root:/<場所> */
  N.peek = async function(base, what){
    var r = await N.req('graph', base, {cache:'no-store'}); if(r.status === 404) return null;
    if(!r.ok) throw N.fail(what + 'を 読めません', r.status);
    var m = await r.json(), c = await N.req('graph', base + ':/content', {cache:'no-store'}); if(c.status === 404) return null;
    if(!c.ok) throw N.fail(what + 'の 本文を 読めません', c.status);
    return {etag:m.eTag, text:await c.text()};
  };
  /* 書く: etag = その 版の 時だけ・null = 無い 時だけ (上書き しない)。返す = 新しい etag。412 = ほかの 人が 先 */
  N.put = async function(base, body, etag, what, send){
    var amb = false, last = null;
    for(var i = 0; i < 3; i++){
      var h = {'Content-Type':'application/json'}, st = {}, r = null; if(etag) h['If-Match'] = etag; else h['If-None-Match'] = '*';
      try{ r = await N.req('graph', base + ':/content', {method:'PUT', headers:h, body:body}, {send:send, st:st}); }
      catch(e){ if(!e.amb) throw e; amb = true; last = e; }
      if(st.re) amb = true;
      if(r && r.ok) return (await r.json()).eTag;
      var conf = r && (r.status === 412 || (!etag && r.status === 409));
      if(r && !conf) throw N.fail(what + 'の 保存に 失敗', r.status);
      if(conf && !amb) throw e412();
      var v = await N.peek(base, what);
      if(v && v.text === body) return v.etag;   /* 返事が 無かった だけで 届いて いた */
      if(conf || (v ? v.etag !== etag : !!etag)) throw e412();
    }
    throw last || nErr('SharePoint の 応答が ありません', true);
  };
  /* 帯の 表示 */
  N.text = function(){
    var n = Date.now(), out = [];
    ['graph', 'dataverse'].forEach(function(k){ var V = N.S[k];
      if(V.out && V.pause > n){ if(V.pauseLen >= 3) out.push((k === 'graph' ? '' : V.name + ' ') + '混雑のため 待機中（あと ' + Math.ceil((V.pause - n)/1000) + ' 秒）'); return; }
      var old = Array.from(V.live).some(function(L){ return n - L.t > 10e3; });
      if(old || (V.out && (offUntil > n || n - Math.max(V.prog, V.pause) > 10e3)) || V.fails >= 3 || (V.fails && Object.keys(N.need).length)) out.push(V.name + ' 応答なし — 再試行中'); });
    var p = SIM.unsaved ? SIM.unsaved() : 0; if(p) out.push('⚠ まだ 保存できていない 変更 ' + p + ' 件（つながったら 確かめて 保存します）');
    return out.join('　');
  };
  function paint(){ var el = document.getElementById('sim-net'); if(!el) return; var t = N.text(); if(el.textContent !== t) el.textContent = t; el.style.display = t ? '' : 'none'; }
  N.recover = function(strong){
    var n = Date.now(); if(strong){ if(n - (N._rt || 0) < 3000) return; N._rt = n; }
    offUntil = 0;
    Object.keys(N.S).forEach(function(k){ var V = N.S[k]; Array.from(V.live).forEach(function(L){ var a = n - L.t; if(L.get ? a > (strong ? 1000 : 8000) : strong && a > 10e3) L.cut('recover'); }); next(V); });
    if(strong) N.need.again = 1;
    if(strong || Object.keys(N.need).length){ N.nextHeal = 0; N.healN = 0; }
  };
  N.start = function(){
    if(N._on || SIM.demo) return; N._on = true;
    var t = Date.now(), hid = document.hidden;
    setInterval(function(){ var n = Date.now(), gap = n - t, h = hid || document.hidden; t = n; hid = document.hidden;
      if(gap > (h ? 100e3 : 30e3)) N.recover(true);
      paint(); if(SIM.healTick) SIM.healTick(); }, 1000);
    addEventListener('online', function(){ N.recover(true); });
    document.addEventListener('resume', function(){ N.recover(true); });
    document.addEventListener('visibilitychange', function(){ if(!document.hidden) N.recover(false); });
    addEventListener('beforeunload', function(ev){ if(SIM.unsaved && SIM.unsaved()){ ev.preventDefault(); ev.returnValue = ''; } });
  };

  /* 2次: 「← B-06」 — 開いた B-06 の 窓を 前へ。無ければ 名前 (LEENAI_B06) の 窓、それも 無ければ 新しい タブで B-06 */
  function backToB06(){
    try{ if(SIM.opener && !SIM.opener.closed){ SIM.opener.focus(); return; } }catch(e){}
    var url = '../' + (SIM.demo ? '?demo=1' : '');
    var w = null; try{ w = window.open('', 'LEENAI_B06'); }catch(e){}
    if(!w){ window.open(url, '_blank'); return; }
    try{ if(w.location.href === 'about:blank') w.location.href = new URL(url, location.href).href; SIM.opener = w; }catch(e){}   /* v4.45: 開き直した B-06 と つなぐ (🔗 クリック・ログイン) */
    try{ w.focus(); }catch(e){}
  }
  SIM.backToB06 = backToB06;
  /* B-05 本体の LEENAI.init を 受け取って おく */
  var initOpts = null;
  LEENAI.init = function(o){
    initOpts = Object.assign({}, o, {sys:SIM.sys, name:SIM.name});
    document.title = 'LEENAI ' + SIM.sys + ' ' + SIM.name + ' v' + (o && o.version || '');
  };
  /* 共通の ⚙ マスター設定 (MASTER への 保存) は SIM では 使わない */
  var noMaster = function(){ try{ LEENAI.toast('SIM(TEST) では マスター設定は 使えません', 'warn'); }catch(e){} };
  LEENAI._openMasterPanel = noMaster; LEENAI._masterSave = noMaster;
  if(LEENAI.master) LEENAI.master.upsert = async function(){ throw new Error('SIM(TEST): マスターへの 保存は できません'); };

  /* 対象 = TOKYO・YOKOHAMA だけ (ユーザー 2026-12-24)。SIM が 足した 機能 (未登録・マスター登録・候補・未手配・プレビュー) は 全部 これで 絞る — 元 B-05 の カレンダーは そのまま。
     portOk: COMPASS の 行 = つながる ブッキングの POL (空・分からない = 対象外) / schedOk: B-05 の 予定 = POL 空は 元 B-05 と 同じく TOKYO と みなす */
  SIM.PORTS = ['TOKYO', 'YOKOHAMA'];
  SIM.portOk = function(p){ return SIM.PORTS.indexOf(String(p == null ? '' : p).trim().toUpperCase()) >= 0; };
  SIM.schedOk = function(s){ var p = String((s && (s.leenai_pol || s.pol)) || '').trim(); return !p || SIM.portOk(p); };
  /* 未手配: CY Cut が 今日より 前 は ふだん 隠す (「過去も表示」 — 覚えない) */
  SIM.showPast = false;
  SIM.today = function(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  SIM.isPast = function(cy){ cy = String(cy || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(cy) && cy < SIM.today(); };

  function esc(v){ return String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function stop(msg){
    document.title = 'LEENAI ' + SIM.sys + ' ' + SIM.name;
    var th = 'dark'; try{ th = localStorage.getItem('leenai_theme') || 'dark'; }catch(e){}
    document.documentElement.setAttribute('data-theme', th);
    document.body.innerHTML = '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;gap:14px;font-family:sans-serif;background:var(--bg,#14161d);color:var(--text,#ddd)">'
      + '<div style="font-size:18px;font-weight:700">' + esc(SIM.name) + '</div><div style="color:var(--text2,#aaa);text-align:center;line-height:1.8">' + msg + '</div></div>';
  }

  async function boot(){
    if(!initOpts){ stop('B-05 本体を 読み込めませんでした。'); return; }
    if(!openerOk()){ stop('B-06 の 上の <b>🧪 B-05 SIM(TEST)</b> タブから 開いてください。<br><span style="font-size:12px">（ログインは B-06 から 借ります — このページ だけでは 開けません）</span>'); return; }
    SIM.opener = window.opener;
    var b6 = null; try{ b6 = SIM.opener.B6SIM || null; }catch(e){}
    SIM.demo = !!(b6 && b6.demo);
    if(SIM.demo){
      SIM.user = {name:'デモユーザー', email:'demo@example.invalid', initials:'DE'};
      SIM.st = {dataverse:'ok', graph:'ok'};
    } else {
      var u = null; try{ u = SIM.opener.LEENAI.user; }catch(e){}
      if(!u || !u.email){ stop('B-06 で ログインしてから 開いてください。'); return; }
      SIM.user = JSON.parse(JSON.stringify(u));
      SIM.st = JSON.parse(JSON.stringify(SIM.opener.LEENAI.auth.status || {}));
    }
    /* 共通ファイルの ログイン部分を 借り物に 差し替える */
    LEENAI.auth.token = token;
    Object.defineProperty(LEENAI.auth, 'status', {configurable:true, get:function(){ return Object.assign({}, SIM.st); }});
    Object.defineProperty(LEENAI, 'user', {configurable:true, get:function(){ return Object.assign({}, SIM.user); }});
    var mc = {};
    LEENAI.master.get = async function(name, opts){
      if(!(opts && opts.fresh) && mc[name]) return mc[name];
      if(SIM.demo && SIM.demoMaster) return (mc[name] = await SIM.demoMaster(name));
      var url = 'https://graph.microsoft.com/v1.0/drives/' + LEENAI.SP.DRIVE_ID + '/root:/'
        + String(LEENAI.SP.PATH.MASTER + '/master_' + name + '.json').split('/').map(encodeURIComponent).join('/') + ':/content';
      try{
        var r = await N.req('graph', url, {cache:'no-store'});
        if(!r.ok) throw N.fail('master', r.status);
        var doc = await r.json();
        return (mc[name] = doc.items || []);
      }catch(e){
        var sv = null; try{ sv = JSON.parse(localStorage.getItem('leenai_master_' + name) || 'null'); }catch(e2){}   /* 読むだけ (共通の キャッシュ) */
        if(e && e.sp) N.need.master = 1;   /* つながったら 読み直す */
        if(sv && sv.items) return e && e.sp ? sv.items : (mc[name] = sv.items);
        throw e;
      }
    };
    try{ if(!SIM.demo) await N.cap(token('dataverse'), 15e3, 'token'); }catch(e){}

    /* 見出し (共通ファイルの ログイン後と 同じ形) + SIM の 帯 */
    var th = 'dark'; try{ th = localStorage.getItem('leenai_theme') || 'dark'; }catch(e){}
    document.documentElement.setAttribute('data-theme', th);
    var app = document.getElementById('app'), u2 = SIM.user;
    var h = document.createElement('header'); h.className = 'ln-header'; h.id = 'ln-header';
    h.innerHTML = '<div class="ln-logo">LEEN<span>AI</span></div><span class="ln-sys">' + esc(SIM.sys) + '</span><div class="ln-hdr-sep"></div>'
      + '<span class="ln-hdr-name">' + esc(SIM.name) + '</span><span class="ln-hdr-ver">v' + esc(initOpts.version) + ' · ' + esc(initOpts.date) + ' (元 B-05 ' + esc(SIM.src.commit) + ')</span>'
      + '<div class="ln-hdr-right"><span class="ln-user"><span class="ln-avatar">' + esc(u2.initials || '??') + '</span><span>' + esc(u2.name || u2.email) + '</span></span>'
      + '<button class="ln-btn-ghost" id="sim-back" title="B-06 の 窓を 前に 出す（閉じていれば 開く）">← B-06</button><button class="ln-btn-ghost" id="sim-theme">テーマ</button></div>';
    var band = document.createElement('div'); band.id = 'sim-band';
    band.style.cssText = 'background:repeating-linear-gradient(45deg,#e8590c,#e8590c 12px,#d9480f 12px,#d9480f 24px);color:#fff;font-weight:700;text-align:center;padding:5px 10px;font-size:13px;letter-spacing:.5px';
    band.innerHTML = '🧪 シミュレーション(TEST) — 実データ（B-05）は変更されません <span id="sim-scope" style="font-weight:400;font-size:11px;margin-left:8px">対象: TOKYO・YOKOHAMA</span>' + (SIM.demo ? '　<span style="font-weight:400">[デモ — 合成データ・保存は この画面の メモリ だけ]</span>' : '')
      + '<span id="sim-stale" style="margin-left:14px;font-weight:400"></span>'
      + '<div id="sim-net" style="display:none;margin:3px auto 0;width:max-content;max-width:100%;background:#fff;color:#c92a2a;border-radius:5px;padding:1px 10px;font-size:12px"></div>';
    app.insertBefore(band, app.firstChild);
    app.insertBefore(h, app.firstChild);
    var f = document.createElement('div'); f.className = 'ln-footer'; f.textContent = '✦ Powered by LEENAI Automation System — B-05 SIM(TEST)'; app.appendChild(f);
    document.getElementById('sim-theme').addEventListener('click', function(){ try{ LEENAI._toggleTheme(); }catch(e){} });
    document.getElementById('sim-back').addEventListener('click', backToB06);
    app.style.display = '';
    N.start();
    if(typeof SIM.beforeReady === 'function'){ try{ await SIM.beforeReady(); }catch(e){ console.error(e); } }
    if(typeof initOpts.onReady === 'function') initOpts.onReady();
  }
  document.addEventListener('DOMContentLoaded', function(){ boot().catch(function(e){ console.error(e); stop('起動に 失敗しました: ' + esc(e && e.message || e)); }); });
})();
