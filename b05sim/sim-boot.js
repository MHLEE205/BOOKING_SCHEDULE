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

  /* 2次: 「← B-06」 — 開いた B-06 の 窓を 前へ。無ければ 名前 (LEENAI_B06) の 窓、それも 無ければ 新しい タブで B-06 */
  function backToB06(){
    try{ if(SIM.opener && !SIM.opener.closed){ SIM.opener.focus(); return; } }catch(e){}
    var url = '../' + (SIM.demo ? '?demo=1' : '');
    var w = null; try{ w = window.open('', 'LEENAI_B06'); }catch(e){}
    if(!w){ window.open(url, '_blank'); return; }
    try{ if(w.location.href === 'about:blank') w.location.href = new URL(url, location.href).href; }catch(e){}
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
    if(!openerOk()){ stop('B-06 の「B-05連携確認」タブの <b>B-05 SIM(TEST)</b> から 開いてください。<br><span style="font-size:12px">（ログインは B-06 から 借ります — このページ だけでは 開けません）</span>'); return; }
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
        var r = await fetch(url, {headers:{Authorization:'Bearer ' + (await token('graph'))}, cache:'no-store'});
        if(!r.ok) throw new Error('master ' + r.status);
        var doc = await r.json();
        return (mc[name] = doc.items || []);
      }catch(e){
        var sv = null; try{ sv = JSON.parse(localStorage.getItem('leenai_master_' + name) || 'null'); }catch(e2){}   /* 読むだけ (共通の キャッシュ) */
        if(sv && sv.items) return (mc[name] = sv.items);
        throw e;
      }
    };
    try{ if(!SIM.demo) await token('dataverse'); }catch(e){}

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
    band.innerHTML = '🧪 シミュレーション(TEST) — 実データ（B-05）は変更されません' + (SIM.demo ? '　<span style="font-weight:400">[デモ — 合成データ・保存は この画面の メモリ だけ]</span>' : '')
      + '<span id="sim-stale" style="margin-left:14px;font-weight:400"></span>';
    app.insertBefore(band, app.firstChild);
    app.insertBefore(h, app.firstChild);
    var f = document.createElement('div'); f.className = 'ln-footer'; f.textContent = '✦ Powered by LEENAI Automation System — B-05 SIM(TEST)'; app.appendChild(f);
    document.getElementById('sim-theme').addEventListener('click', function(){ try{ LEENAI._toggleTheme(); }catch(e){} });
    document.getElementById('sim-back').addEventListener('click', backToB06);
    app.style.display = '';
    if(typeof SIM.beforeReady === 'function'){ try{ await SIM.beforeReady(); }catch(e){ console.error(e); } }
    if(typeof initOpts.onReady === 'function') initOpts.onReady();
  }
  document.addEventListener('DOMContentLoaded', function(){ boot().catch(function(e){ console.error(e); stop('起動に 失敗しました: ' + esc(e && e.message || e)); }); });
})();
