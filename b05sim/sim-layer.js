/* SIM v2.2 (B-06 v4.46 · 2026-12-28): 🔗・「未」 の 説明は title で なく data-tip (sim-find.js が 日付の 枠の 外に 出す)
   v2.1 (B-06 v4.45 · 2026-12-28): 🔗 に data-go = B-06 の Booking no. (クリック → B-06 で 選択 — sim-find.js)
   v2.0 (B-06 v4.44 · 2026-12-28): 日付の 見出しに 連結の 印 (✓ 9/9・未 2)・SIM.bkTrucks (同じ ブッキングの 台数 — sim-find.js の hover 用)
   v1.9 (B-06 v4.43 · 2026-12-28): ✓ の 行は 先に 連結・B-06 の 記入と 違えば 「⚠ B-06 と 違う」・番号 検索 (sim-find.js) 用の data-b
   v1.8 (B-06 v4.42 · 2026-12-28): 連結済の 予定は SIM · B-06 の 一覧に 出さない (畳む 行は やめた)・COMPASS の 行と 一覧の 判断を 揃えた (cpPairs)
   v1.7 (B-06 v4.41 · 2026-12-28): カレンダーの COMPASS ✓ の 行に 🔗 Booking no.・全部 連結済の 日の SIM · B-06 は 1 行に 畳む (表示 だけ)
   v1.5 (B-06 v4.32 · 2026-12-24): COMPASS 作業・ドレー と ✓ の 予定は その ブッキングと 自動 連結 表示 (保存しない)
   v1.4 (v4.31): ⚠ 要確認 (作業・ドレー の 渡し条件 ≠ ルール)
   v1.3 (v4.30): カレンダーの 未手配 も 港渡し (例外ルールの 後) は 出さない
   v1.2 (v4.27): 대상 TOKYO·YOKOHAMA 한정·지난 未手配 숨김 (v1.1: 요청은 SIM.net (sim-boot.js) 으로, 저장 확인·자동 회복) */
/* B-05 SIM(TEST) — 저장층 + B-06 연결 (sim-layer.js). B-05 본체 스크립트 뒤 (</body> 직전) 에서 읽는다.
   원본 B-05 코드는 거의 그대로 두고, 여기서 전역 함수를 바꿔 끼운다 (원본 갱신 때 이 파일만 다시 맞추면 됨).
   ② 쓰기: dvPost / dvPatch / dvDelete → SIM 저장소 (SharePoint B-06_MEMO/sim/b05/<YYYY-MM>.json · exc.json — 전원 공유, etag 충돌 처리).
      읽기 (dvGet) 는 원본 Dataverse 를 읽고, 그 위에 SIM 의 생성·변경·삭제를 덮어 보인다.
   ③ 一括登録·全件削除 = 숨김·막음. 確定メール = 원본 그대로 (stub).
   2차 (B-06 v4.10): 트럭 창의 부킹 후보 선택·未手配 패널·COMPASS 미리보기 = sim-plan.js (여기는 연결 저장 고리만).
   ⑤ B-06 연결: 수배 카드마다 B-06 부킹 (Booking no.·本船·CY Cut·搬入先). 1순위 Booking no. / 2순위 Packer略称+날짜+POL+本数 (B05CHECK 와 같은 규칙).
      B-06 에만 있는 건 = 그 날짜에 점선 카드 「未手配」. */
(function(){
  'use strict';
  const SIM = window.SIM;
  if(!SIM || typeof dvGet !== 'function') return;

  const SIMROOT = '古紙/-. AI 活用/B-06_MEMO/sim/b05';   /* B-06 メモ と 同じ 場所 (MEMO_ROOT) の 下 */
  const GR = 'https://graph.microsoft.com/v1.0/drives/';
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  const esc = v => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const str = v => v == null ? '' : String(v);
  const firstLine = s => str(s).split(/\r?\n/)[0].trim();
  const normBkg = s => firstLine(s).toUpperCase().replace(/\s+/g, '');   /* B-06 normBkg と 同じ */
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const nowIso = () => new Date().toISOString();
  const who = () => { const u = LEENAI.user || {}; return u.name || u.email || '?'; };
  const curYm = () => S.currentYear + '-' + String(S.currentMonth).padStart(2, '0');
  const fmtMD = d => { d = str(d).slice(0, 10); return d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : ''; };
  function monthRange(ym){ const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return [ym + '-01', ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0')]; }
  function monthsIn(a, b){ const out = []; let y = +a.slice(0, 4), m = +a.slice(5, 7); const ey = +b.slice(0, 4), em = +b.slice(5, 7);
    for(let i = 0; i < 36 && (y < ey || (y === ey && m <= em)); i++){ out.push(y + '-' + String(m).padStart(2, '0')); m++; if(m > 12){ m = 1; y++; } } return out; }

  /* ══ SIM 저장소 ══ */
  function e412(){ const e = new Error('412'); e.status = 412; return e; }
  const spItem = name => GR + LEENAI.SP.DRIVE_ID + '/root:/' + (SIMROOT + '/' + name).split('/').map(encodeURIComponent).join('/');
  const Store = {
    mem: new Map(), ver: 1,   /* デモ: この 画面の メモリ だけ */
    async get(name){
      if(SIM.demo){ const m = this.mem.get(name); return m ? {doc:clone(m.doc), etag:m.etag} : {doc:null, etag:null}; }
      const v = await SIM.net.peek(spItem(name), 'SIM ファイル'); if(!v) return {doc:null, etag:null};
      let doc; try{ doc = JSON.parse(v.text); }catch(e){ throw new Error('SIM ファイルの 形式が 正しくありません'); }
      return {doc:doc, etag:v.etag};
    },
    /* etag: 文字 = その版の 時だけ (If-Match)・null = 新しく 作る 時だけ (If-None-Match: * — B-06 v3.92 と 同じ) */
    async put(name, doc, etag){
      if(SIM.demo){
        const m = this.mem.get(name);
        if(etag ? (!m || m.etag !== etag) : (etag === null && m)) throw e412();
        const et = '"demo-' + (this.ver++) + '"'; this.mem.set(name, {doc:clone(doc), etag:et}); return et;
      }
      return SIM.net.put(spItem(name), JSON.stringify(doc), etag || null, 'SIM ');
    },
  };
  SIM.Store = Store;
  SIM.F = {};          /* name → {doc, etag} (最後に 読んだ・書いた 版) */
  SIM.orig = {};       /* id → 元の B-05 レコード (SIM を 重ねる 前) */
  SIM.dateOf = {};     /* id → 日付 */
  function blank(name){ return {v:1, file:name, src:SIM.src, sched:{add:{}, mod:{}, del:{}}, exc:{add:{}, mod:{}, del:{}}, links:{}, log:[]}; }
  function norm(doc, name){
    const d = doc && typeof doc === 'object' ? doc : blank(name);
    ['sched', 'exc'].forEach(k => { d[k] = d[k] || {}; ['add', 'mod', 'del'].forEach(x => { d[k][x] = d[k][x] || {}; }); });
    d.links = d.links || {}; d.log = d.log || []; return d;
  }
  async function loadFile(name){ const r = await Store.get(name); return (SIM.F[name] = {doc:norm(r.doc, name), etag:r.doc ? r.etag : null}); }
  const queue = {};
  /* 1 つの ファイルへの 書き込みは 順番に (同時 → 412 を 減らす)。412 = 読み直して もう一度 (最大 4 回) */
  let wseq = 0;   /* 保存の 回数 — 読み直しの 途中に 保存が あれば もう 一度 読む */
  function mutate(name, fn, logRec){
    wseq++;
    const run = async () => {
      let clash = false;
      for(let i = 0; i < 4; i++){
        const f = SIM.F[name] || await loadFile(name);
        const doc = clone(f.doc); fn(doc);
        if(logRec){ doc.log.unshift(Object.assign({at:nowIso(), by:who()}, logRec)); if(doc.log.length > 300) doc.log.length = 300; }
        doc.updated_at = nowIso(); doc.updated_by = who(); doc.src = SIM.src;
        try{ const et = await Store.put(name, doc, f.etag); SIM.F[name] = {doc:doc, etag:et}; if(clash) toast('他の人の SIM 変更と 重なったため 読み直して 保存しました（⟳ で 最新を 表示）', 'info'); return doc; }
        catch(e){ if(e.status !== 412) throw e; clash = true; await loadFile(name); }
      }
      throw new Error('SIM の 保存が 他の人と 何度も 重なりました。もう一度 試してください');
    };
    const p = (queue[name] || Promise.resolve()).then(run, run).finally(() => { wseq++; });
    queue[name] = p.catch(() => {});
    return p;
  }
  SIM.mutate = mutate; SIM.loadFile = loadFile;
  const loadNow = async name => { await (queue[name] || 0); return loadFile(name); };   /* 保存 中の ものが 終わって から */

  /* ── 保存できなかった 変更 (応答なし・混雑・ログイン確認の 応答なし だけ): 覚えて おき、つながったら ファイルを 読んで 確かめて から 保存する。
     base = 押した 時の その 予定の 状態・want = 保存した 後の 状態。読んだ 状態が want = もう 届いて いた / base = 保存する / どちらでも ない = 他の 人が 変えた → 上書き しない ── */
  const pend = new Map();
  SIM.unsaved = () => pend.size;
  const snap = (doc, kind, id) => { const K = doc[kind], l = doc.links[id]; return JSON.stringify([K.add[id] || null, K.mod[id] ? K.mod[id].set : null, K.del[id] ? 1 : 0, l ? l.key : '']); };
  async function save(kind, name, id, fn, log, lk){
    const key = name + '|' + kind + '|' + id, P = pend.get(key), all = doc => { if(P) P.fns.forEach(f => f(doc)); fn(doc); };
    const F = SIM.F[name], d0 = F ? clone(F.doc) : blank(name), base = P ? P.base : snap(d0, kind, id);
    try{ await mutate(name, all, log); pend.delete(key); }
    catch(e){
      if(e.sp){ all(d0); pend.set(key, {name:name, kind:kind, id:id, lk:lk || (P && P.lk) || '', fns:(P ? P.fns : []).concat(fn), base:base, want:snap(d0, kind, id), log:log, any:!!(P && P.any)}); SIM.net.need.save = 1; }
      throw e;
    }
  }
  async function flush(){
    for(const [key, p] of Array.from(pend)){
      const f = await loadNow(p.name), now = snap(f.doc, p.kind, p.id);
      if(pend.get(key) !== p) continue;
      if(now === p.want){ pend.delete(key); if(!p.any) toast('前の 変更は 保存 されて いました（SIM）', 'ok'); continue; }
      if(now !== p.base && !p.any){ pend.delete(key); toast('⚠ 保存できなかった 変更は 他の人が 先に 変えたため 保存しません — 最新を 表示します: ' + (p.log.s || ''), 'err'); continue; }
      await mutate(p.name, doc => p.fns.forEach(x => x(doc)), p.log);
      if(pend.get(key) === p){ pend.delete(key); toast('保存できて いなかった 変更を 保存しました（SIM）: ' + (p.log.s || ''), 'ok'); }
    }
  }

  /* ══ 読み取り: 元の Dataverse + SIM ══ */
  function parseRange(path){
    let p = path; try{ p = decodeURIComponent(path); }catch(e){}
    const m = p.match(/leenai_scheddate ge (\d{4}-\d{2}-\d{2})\S* and leenai_scheddate le (\d{4}-\d{2}-\d{2})/);
    return m ? [m[1], m[2]] : null;
  }
  const ENT = {
    leenai_b05_drayschedules: {pk:'leenai_b05_drayscheduleid', kind:'sched'},
    leenai_b05_ruleexceptions: {pk:'leenai_b05_ruleexceptionid', kind:'exc'},
  };
  function overlay(rows, K, pk, inRange){
    let out = rows.filter(r => !K.del[r[pk]]);
    out = out.map(r => { const md = K.mod[r[pk]]; return md ? Object.assign({}, r, clone(md.set)) : r; });
    Object.values(K.add).forEach(a => { if(!inRange || inRange(a)) out.push(clone(a)); });
    return out;
  }
  async function simOverlay(path, j){
    const ent = String(path).split('?')[0];
    if(!ENT[ent] || !j || !Array.isArray(j.value)) return j;
    const pk = ENT[ent].pk;
    j.value.forEach(r => { const id = r[pk]; if(id){ SIM.orig[id] = clone(r); if(r.leenai_scheddate) SIM.dateOf[id] = str(r.leenai_scheddate).slice(0, 10); } });
    if(ent === 'leenai_b05_ruleexceptions'){
      const f = await loadNow('exc.json');
      return Object.assign({}, j, {value:overlay(j.value, f.doc.exc, pk)});
    }
    const rg = parseRange(path); if(!rg) return j;
    let out = j.value;
    for(const ym of monthsIn(rg[0], rg[1])){
      const f = await loadNow(ym + '.json');
      out = overlay(out, f.doc.sched, pk, a => { const d = str(a.leenai_scheddate).slice(0, 10); return d >= rg[0] && d <= rg[1]; });
      Object.values(f.doc.sched.add).forEach(a => { SIM.dateOf[a[pk]] = str(a.leenai_scheddate).slice(0, 10); });
    }
    return Object.assign({}, j, {value:out});
  }
  /* 元の dvGet と 同じ 形 (エラー文も 同じ) — 時間切れ・やり直し だけ 足す */
  async function realGet(path){
    const r = await SIM.net.req('dataverse', CFG.DV_URL + '/api/data/v9.2/' + path, {headers:{'OData-MaxVersion':'4.0', 'Accept':'application/json'}});
    if(!r.ok){ const e = new Error(r.status + ': ' + await r.text()); if(r.status === 429 || r.status === 503) e.sp = true; throw e; }
    return r.json();
  }
  dvGet = async function(path){
    try{ return await simOverlay(path, SIM.demo ? await demoGet(path) : await realGet(path)); }
    catch(e){ if(e && e.sp) SIM.net.need[/^leenai_b05_drayschedules/.test(path) ? 'sched' : /^leenai_b05_/.test(path) ? 'rules' : 'compass'] = 1; throw e; }
  };

  /* ══ 書き込み: SIM へ (Dataverse には 送らない) ══ */
  function fileFor(kind, id, body){
    if(kind === 'exc') return 'exc.json';
    const d = (body && body.leenai_scheddate) || SIM.dateOf[id] || (curYm() + '-01');
    return str(d).slice(0, 7) + '.json';
  }
  function okResp(entity, id){ return new Response(null, {status:204, headers:{'OData-EntityId':CFG.DV_URL + '/api/data/v9.2/' + entity + '(' + id + ')'}}); }
  function refuse(op, entity){ const e = new Error('SIM(TEST): ' + entity + ' への ' + op + ' は できません'); console.warn('[B-05 SIM]', e.message); (window.__SIM_BLOCKED || []).push({at:nowIso(), kind:'dv', method:op, url:entity}); return e; }
  const sumRec = b => [str(b.leenai_scheddate).slice(0, 10), b.leenai_truck, b.leenai_packer, b.leenai_scheduletime, b.leenai_hon != null ? b.leenai_hon + '本' : '', b.leenai_bkgno, b.leenai_type].filter(Boolean).join(' ');
  dvPost = async function(entity, body){
    const E = ENT[entity]; if(!E) throw refuse('POST', entity);
    /* 同じ 予定 (画面の 中の id sc_…) を もう 一度 保存 = 同じ SIM id (返事が 無かった 保存と 二重に しない) */
    const lk = (str(body.leenai_name).match(/sc_\d+$/) || [E.kind === 'exc' ? 'exc:' + str(body.leenai_name) : ''])[0];
    const old = lk && Array.from(pend.values()).find(p => p.lk === lk);
    const id = old ? old.id : 'sim-' + uuid();
    const rec = Object.assign(clone(body), {[E.pk]:id});
    const PL = E.kind === 'sched' ? takeLink() : null;
    await save(E.kind, old ? old.name : fileFor(E.kind, id, body), id, doc => { doc[E.kind].add[id] = clone(rec); applyLink(doc, id, PL); }, {op:'新規', kind:E.kind, id:id, s:sumRec(body) + linkNote(PL)}, lk);
    if(body.leenai_scheddate) SIM.dateOf[id] = str(body.leenai_scheddate).slice(0, 10);
    afterWrite(); return okResp(entity, id);
  };
  dvPatch = async function(entity, id, body){
    const E = ENT[entity]; if(!E) throw refuse('PATCH', entity);
    const PL = E.kind === 'sched' ? takeLink() : null;
    await save(E.kind, fileFor(E.kind, id, body), id, doc => {
      const K = doc[E.kind];
      if(K.add[id]) Object.assign(K.add[id], clone(body));
      else { const p = K.mod[id] || {set:{}, orig:clone(SIM.orig[id] || null)}; Object.assign(p.set, clone(body)); K.mod[id] = p; }
      applyLink(doc, id, PL);
    }, {op:'変更', kind:E.kind, id:id, s:sumRec(Object.assign({}, SIM.orig[id] || {}, body)) + linkNote(PL)});
    afterWrite(); return okResp(entity, id);
  };
  dvDelete = async function(entity, id){
    const E = ENT[entity]; if(!E) throw refuse('DELETE', entity);
    await save(E.kind, fileFor(E.kind, id), id, doc => {
      const K = doc[E.kind];
      if(K.add[id]) delete K.add[id];
      else if(!/^sim-/.test(id)){ K.del[id] = {orig:clone((K.mod[id] && K.mod[id].orig) || SIM.orig[id] || null), at:nowIso(), by:who()}; delete K.mod[id]; }
    }, {op:'削除', kind:E.kind, id:id, s:sumRec(SIM.orig[id] || {})});
    afterWrite();
  };
  /* 2次: トラック 窓で 選んだ ブッキング (sim-plan.js が saveSchedule の 直前に SIM.pendingLink に 置く) を 同じ 保存で links へ。
     自動では 付けない — 人が 候補を 押した 時 だけ */
  function takeLink(){ const L = SIM.pendingLink; SIM.pendingLink = null; return L || null; }
  function applyLink(doc, id, L){
    if(!L) return;
    if(L.op === 'set' && L.slot) doc.links[id] = {key:L.slot.key, bookkey:L.slot.bookkey, bkg:L.slot.bkgRaw, at:nowIso(), by:who()};
    else if(L.op === 'clear') delete doc.links[id];
  }
  const linkNote = L => !L ? '' : L.op === 'set' && L.slot ? ' 🔗 ' + (L.slot.bkgRaw || L.slot.bookkey) : L.op === 'clear' ? ' 🔗 解除' : '';
  /* まだ 保存できて いない 新規を 画面で 消した → 届いて いた 時も 残さない */
  const _del = deleteSchedule;
  deleteSchedule = async function(id){
    const r = await _del.apply(this, arguments);
    if(!(S.schedules || []).some(s => s.id === id)) Array.from(pend).forEach(([k, p]) => { if(p.lk !== id) return;
      p.fns = [doc => { delete doc[p.kind].add[p.id]; delete doc.links[p.id]; }]; p.any = true; p.want = JSON.stringify([null, null, 0, '']); p.log = Object.assign({}, p.log, {op:'取消'}); });
    return r;
  };
  let awT = 0;
  function afterWrite(){ clearTimeout(awT); awT = setTimeout(() => { try{ render(); }catch(e){} }, 50); }   /* SIM の 印 を 付け直す */

  /* ③ 一括登録・全件削除 は SIM では 使わない */
  const noBulk = () => toast('SIM(TEST) では 一括登録・全件削除 は 使えません', 'err');
  openImportModal = noBulk; runBulkImport = async () => noBulk(); runBulkDelete = async () => noBulk();

  /* SIM の 状態 (この id は SIM で 新規・変更 か) */
  function stateOf(id){
    for(const k in SIM.F){ const K = SIM.F[k].doc.sched; if(K.add[id]) return 'add'; if(K.mod[id]) return 'mod'; }
    return null;
  }
  SIM.stateOf = stateOf;

  /* ══ B-06 連結 ══ */
  SIM.b6 = {ym:null, slots:[], err:null, loading:false};
  async function loadB6(ym){
    let api = null; try{ api = SIM.opener && !SIM.opener.closed ? SIM.opener.B6SIM : null; }catch(e){}
    if(!api){ SIM.b6 = {ym:ym, slots:[], err:'B-06 の タブが 閉じているため B-06 の ブッキングを 読めません', loading:false}; return; }
    const rg = monthRange(ym), sh = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    let raw; try{ raw = await SIM.net.cap(api.slots(sh(rg[0], -7), sh(rg[1], 7)), 60e3, 'B-06 の 応答が ありません'); }catch(e){ SIM.net.need.b6 = 1; throw e; }   /* 2次: 月の 前後 7 日 も (±2 日の 候補・月を またぐ ブッキング) */
    SIM.b6 = {ym:ym, slots:(clone(raw) || []).filter(x => SIM.portOk(x.port)), err:null, loading:false, undated:(api.undated ? clone(api.undated()) || [] : []).filter(x => SIM.portOk(x.port))};
  }
  const recId = s => s._dvId || s.id;
  const inR = (d, sl) => sl.d2 ? (d >= sl.d && d <= sl.d2) : d === sl.d;
  /* v4.32〜v4.43: COMPASS 作業・ドレー の 行 → 予定 (Map: 予定 id → [{guid,bkg,n}])。1 行 = 1本・予定の 本数 まで。同じ 日・同じ ドレーの 中で:
     ① 元 B-05 の ✓ の 行は 必ず 連結 (v4.43)。元 B-05 は 圧縮場を 見ない ので、同じ 時間の 予定が 複数 なら Booking no. → 圧縮場(工場) → 圧縮場 が 合う 方・なければ 元 B-05 の 順。
     ② 残り (❗) の 行は、本数が まだ ある 予定へ: 時間が 同じ もの → 決まらなければ 同じ 順の 手がかり。③ 時間の 合う 行が ない 予定が 1 件 だけ (✓ 済) なら その 予定の 残り 本数へ。
     それでも 決まらない ❗ の 行 = out.amb (行に「?」) */
  const cpTime = t => { t = str(t).trim(); return !t || t === 'フリー' ? '' : t; };
  const recTime = r => cpTime(r.leenai_scheduletime || r.time);
  const recHon = r => Math.max(1, +(r.leenai_hon || r.hon) || 1);
  const cpSort = C => C.slice().sort((a, b) => !a.time ? 1 : !b.time ? -1 : a.time < b.time ? -1 : 1);
  /* 元 B-05 の ✓ と 同じ 計算 (日付 + ドレー + 時間、時間が 違う 時は その ドレーの 残りが 1 件 だけ): Map 行 → 予定。C は cpSort 済 */
  function tickOf(C, R){
    const P = new Map(), ok = new Set();
    C.forEach(c => { const L = R.filter(x => !ok.has(x) && x.truck === c.drayShort), r = L.find(x => recTime(x) === cpTime(c.time)) || (L.length === 1 ? L[0] : null);
      if(r){ ok.add(r); P.set(c, r); } });
    return P;
  }
  function cpPairs(ym){
    const G = new Map(), out = new Map(), done = new Set(), amb = out.amb = new Set(), rem = new Map();
    (S.compassSchedules || []).forEach(c => { if(!c.drayShort || !str(c.date).startsWith(ym) || (str(c.pol).trim() && !SIM.portOk(c.pol))) return;
      const k = c.date + '|' + c.drayShort; if(!G.has(k)) G.set(k, {C:[], R:[]}); G.get(k).C.push(c); });
    if(!G.size) return out;
    (S.schedules || []).forEach(r => { const g = G.get(r.date + '|' + r.truck); if(g) g.R.push(r); });
    const bkOf = c => str(c.bkgGuid).toLowerCase() || normBkg(c.bkgNo);
    const one = cs => new Set(cs.map(bkOf)).size === 1;
    const pkR = r => getPackerShort(str(r.packer)), pkC = c => getPackerShort(str(c.packerCode));
    const LV = [[r => { const L = out.get(recId(r)); return L && L.length === 1 ? L[0].guid || normBkg(L[0].bkg) : ''; }, bkOf], [r => normBkg(r.leenai_bkgno || r.bkgno), c => normBkg(c.bkgNo)],
      [r => pkR(r) && pkR(r) + '|' + getPlantShort(str(r.packer)), c => pkC(c) && pkC(c) + '|' + getPlantShort((SIM.plantOf && SIM.plantOf(c.plant, c.packerCode)) || str(c.plant))], [pkR, pkC]];
    const give = (r, cs) => { const L = out.get(recId(r)) || [], t = cs.splice(0, rem.get(r)); rem.set(r, rem.get(r) - t.length);
      t.forEach(c => { done.add(c); const k = bkOf(c); if(!k) return; let e = L.find(x => (x.guid || normBkg(x.bkg)) === k); if(!e) L.push(e = {guid:str(c.bkgGuid).toLowerCase(), bkg:firstLine(c.bkgNo), pol:c.pol, n:0}); e.n++; });
      if(L.length && SIM.schedOk(r)) out.set(recId(r), L); };
    const sure = (rs, cs) => rs.length === 1 && (one(cs) || cs.length <= rem.get(rs[0]));
    const giveOne = (rs, cs) => {   /* ブッキングは 1 つ — 名前の 合う 予定から 順に */
      const rank = r => { const i = LV.findIndex(([a, b]) => a(r) && cs.some(c => b(c) === a(r))); return i < 0 ? LV.length : i; };
      rs.map(r => [rank(r), r]).sort((a, b) => a[0] - b[0]).forEach(([, r]) => { if(cs.length) give(r, cs); }); };
    /* 戻り値 = 余った 行 (決まらない 行は 入れない) */
    function solve(rs, cs){
      rs = rs.slice(); cs = cs.slice(); const spill = [];
      if(one(cs)){ giveOne(rs, cs); return cs; }
      if(sure(rs, cs)){ give(rs[0], cs); return cs; }
      LV.forEach(([a, b]) => { new Set(rs.map(a).filter(Boolean)).forEach(k => {
        const rk = rs.filter(r => a(r) === k), ck = cs.filter(c => b(c) === k); if(!ck.length) return;
        rs = rs.filter(r => rk.indexOf(r) < 0); cs = cs.filter(c => ck.indexOf(c) < 0);
        if(one(ck)){ giveOne(rk, ck); spill.push(...ck); } else if(sure(rk, ck)) give(rk[0], ck); }); });
      if(!rs.length) return spill.concat(cs);
      if(cs.length && sure(rs, cs)){ give(rs[0], cs); return spill.concat(cs); }
      return spill;
    }
    G.forEach(({C, R}) => {
      if(!R.length) return;
      R.forEach(r => rem.set(r, recHon(r)));
      C = cpSort(C);
      const P = tickOf(C, R), same = (c, r) => cpTime(c.time) === recTime(r), taken = new Set();
      P.forEach((r, c) => { if(!same(c, r)){ taken.add(r); give(r, [c]); } });
      const times = Array.from(new Set(C.map(c => cpTime(c.time))));
      times.forEach(t => {   /* ① */
        let cs = C.filter(c => P.has(c) && cpTime(c.time) === t && same(c, P.get(c))), rs = R.filter(r => recTime(r) === t && !taken.has(r));
        const put = (c, r) => { give(r, [c]); cs = cs.filter(x => x !== c); rs = rs.filter(x => x !== r); };
        LV.slice(1).forEach(([a, b]) => cs.slice().forEach(c => { const k = b(c), r = k && rs.find(x => a(x) === k); if(r) put(c, r); }));
        cs.slice().forEach(c => put(c, rs.indexOf(P.get(c)) >= 0 ? P.get(c) : rs[0])); });
      const left = r => rem.get(r) > 0, restC = [];
      times.forEach(t => { const cs = C.filter(c => !done.has(c) && cpTime(c.time) === t), rs = R.filter(r => recTime(r) === t && left(r)); if(!cs.length) return;   /* ② */
        restC.push(...(rs.length ? solve(rs, cs) : cs)); });
      const restR = R.filter(r => left(r) && times.indexOf(recTime(r)) < 0);
      if(restR.length === 1 && restC.length && out.has(recId(restR[0]))) solve(restR, restC);   /* ③ */
      if(R.some(r => left(r) && SIM.schedOk(r))) C.forEach(c => { if(!done.has(c)) amb.add(c); });
    });
    return out;
  }
  /* COMPASS の ブッキング → B-06: COMPASS の ID が 先。ID が 無い B-06 は Booking no. が 1 件 だけ の 時。ID が 違う 同じ 番号 は 別の ブッキング と みなす */
  function cpBook(e, slots){
    const g = e.guid && slots.find(x => x.cpid && x.cpid === e.guid); if(g) return g.bookkey;
    const b = normBkg(e.bkg), L = b ? Array.from(new Set(slots.filter(x => x.bkg === b).map(x => x.bookkey))) : [];
    return L.length === 1 && !slots.some(x => x.bookkey === L[0] && x.cpid && e.guid) ? L[0] : null;
  }
  /* v4.43: 連結した ブッキングの B-06 の 記入と B-05 の 予定が 合うか — 違う 点の 一覧。B-06 に ドレーは 無い・B-05 に 搬入先は 無い ので 比べない */
  function b6Diff(r, e, slots){
    const B = slots.filter(x => x.bookkey === e.bookkey), x0 = B[0], out = []; if(!x0) return out;
    const o = SIM.orig[recId(r)], raw = str(o ? o.leenai_pol : r.leenai_pol).trim().toUpperCase();   /* 空の POL は 画面では TOKYO に なる ので 元の 値を 見る */
    const pol = SIM.portOk(raw) ? raw : e.pol && SIM.portOk(e.pol) ? str(e.pol).trim().toUpperCase() : '';
    if(pol && pol !== x0.port) out.push('港 ' + pol + ' / B-06 ' + x0.port);
    /* 行 = その ブッキングの Packer 行 全部 (日付なし も)。無い 時は 日付の ある 行 だけ */
    const rows = x0.rows || B.map(x => ({packer:x.packer, short:x.short, ds:[x]})), P = str(r.packer);
    if(P && rows.length && SIM.pkHit){
      const L = rows.filter(x => SIM.pkHit(P, x));
      if(!L.length) out.push('圧縮場 ' + P + ' / B-06 ' + Array.from(new Set(rows.map(x => x.short || firstLine(x.packer) || '（空）'))).join('・'));
      else { const D = [].concat(...L.map(x => x.ds));
        if(!D.length) out.push('日付 ' + fmtMD(r.date) + ' / B-06 未定');
        else if(!D.some(x => inR(r.date, x))) out.push('日付 ' + fmtMD(r.date) + ' / B-06 ' + Array.from(new Set(D.map(x => fmtMD(x.d) + (x.d2 ? '〜' + fmtMD(x.d2) : '')))).join('・')); }
    }
    const cy = str(x0.cycut).slice(0, 10); if(/^\d{4}-\d{2}-\d{2}$/.test(cy) && r.date > cy) out.push('CY Cut ' + fmtMD(cy) + ' より 後');
    return out;
  }
  const cpTxt = (cp, hon) => cp.map(e => (e.bkg || '(BKG 未定)') + (cp.length > 1 || e.n !== +hon ? ' ' + e.n + '本' : '')).join('・');
  SIM.cpTxt = cpTxt;
  function computeMatch(){
    const ym = curYm();
    const slots = SIM.b6.ym === ym ? SIM.b6.slots : [];
    const recs = (S.schedules || []).filter(s => str(s.date).startsWith(ym) && SIM.schedOk(s));
    const f = SIM.F[ym + '.json']; const links = f ? f.doc.links : {};
    const res = new Map(), used = new Set();
    const near = (bk, d) => slots.filter(x => x.bookkey === bk).sort((a, b) => Math.abs(Date.parse(a.d) - Date.parse(d)) - Math.abs(Date.parse(b.d) - Date.parse(d)))[0];
    recs.forEach(r => { const L = links[recId(r)]; const sl = L && (slots.find(x => x.key === L.key) || (L.bookkey && near(L.bookkey, r.date)));   /* B-06 で 日付が 変わっても ブッキングで 追う */
      if(sl){ res.set(recId(r), {slot:sl, how:'選択'}); used.add(sl.key); } });
    /* COMPASS 連結 (v4.32) — 人の 連結が 先。cov = その 枠に COMPASS で 入った 本数 */
    const cp = cpPairs(ym), cov = new Map();
    cp.forEach(L => L.forEach(e => { e.bookkey = cpBook(e, slots); }));
    recs.forEach(r => { const id = recId(r), L = cp.get(id), m0 = res.get(id); if(!L) return;
      if(m0){ m0.cpNg = L.some(e => e.bookkey ? e.bookkey === m0.slot.bookkey : normBkg(e.bkg) && normBkg(e.bkg) === m0.slot.bkg) ? '' : cpTxt(L, recHon(r)); return; }
      L.forEach(e => { if(!e.bookkey) return;
        const c = slots.filter(x => x.bookkey === e.bookkey).sort((a, b) => (b.short === r.packer) - (a.short === r.packer) || inR(r.date, b) - inR(r.date, a) || Math.abs(Date.parse(a.d) - Date.parse(r.date)) - Math.abs(Date.parse(b.d) - Date.parse(r.date)));
        let left = e.n; e.slot = c.find(x => !used.has(x.key)) || c[0];
        c.forEach(x => { if(left <= 0 || used.has(x.key)) return; const h = cov.get(x.key) || 0, t = x.n == null ? left : Math.min(left, +x.n - h);
          cov.set(x.key, h + t); left -= t; if(x.n == null || h + t >= +x.n) used.add(x.key); }); });
      const s = L.find(e => e.slot); res.set(id, {slot:s ? s.slot : null, how:'COMPASS', cp:L, ng:Array.from(new Set([].concat(...L.filter(e => e.bookkey).map(e => b6Diff(r, e, slots)))))}); });
    recs.forEach(r => { if(res.has(recId(r))) return; const b = normBkg(r.leenai_bkgno || r.bkgno); if(!b) return;
      const sl = slots.find(x => x.bkg && x.bkg === b && inR(r.date, x)); if(sl){ res.set(recId(r), {slot:sl, how:'BKG'}); used.add(sl.key); } });
    recs.forEach(r => { if(res.has(recId(r))) return;
      const pol = str(r.pol).toUpperCase();
      let c = slots.filter(x => x.short && x.short === r.packer && x.port === pol && inR(r.date, x));
      const cu = c.filter(x => !used.has(x.key)); if(cu.length) c = cu;
      const ch = c.filter(x => x.n != null && +x.n === +(r.leenai_hon || r.hon)); if(ch.length) c = ch;
      if(c.length === 1){ res.set(recId(r), {slot:c[0], how:'候補一致'}); used.add(c[0].key); }
      else if(c.length > 1) res.set(recId(r), {cands:c});
    });
    const pend = new Set(); res.forEach(v => { if(v.cands) v.cands.forEach(x => pend.add(x.key)); });
    const [m0, m1] = monthRange(ym);
    const port = x => !x.chk && !!(x.inc && x.inc.length) && !x.inc.some(v => /店頭/.test(v));   /* 港渡し だけ と 分かって いる */
    const unarr = slots.filter(x => !port(x) && !used.has(x.key) && !pend.has(x.key) && (x.d2 || x.d) >= m0 && x.d <= m1);
    SIM.match = {ym:ym, res:res, unarr:unarr, slots:slots, cp:cp, left:x => x.n == null ? null : +x.n - (cov.get(x.key) || 0)};
    return SIM.match;
  }
  function slotInfo(sl){
    return '<b>' + esc(sl.bkgRaw || '—') + '</b>' + (sl.vessel ? ' · ' + esc(firstLine(sl.vessel)) : '') + (sl.cycut ? ' · CY ' + esc(fmtMD(sl.cycut)) : '')
      + (sl.delivery ? ' · 搬入 ' + esc(firstLine(sl.delivery)) : '') + (sl.chk ? ' · <span style="color:#f59f00;font-weight:700" title="' + esc(sl.chk) + '">⚠ 要確認</span>' : '');
  }
  function cellSection(ds, dayScheds){
    const M = SIM.match; if(!M) return '';
    let h = '';
    (dayScheds || []).forEach(s => {
      const id = recId(s), st = stateOf(id), m = M.res.get(id);
      const badge = st === 'add' ? '<span class="sim-bd add">SIM新規</span>' : st === 'mod' ? '<span class="sim-bd mod">SIM変更</span>' : '';
      let link;
      if(m && m.cp) link = '<span class="sim-lk sim-cp" data-go="' + esc(goBkgs(m.cp.map(e => (e.slot ? firstLine(e.slot.bkgRaw) : '') || e.bkg))) + '" title="" data-tip="COMPASS 作業・ドレー の 行と 一致（日付 + ドレー + 時間）' + (m.slot ? '' : ' — B-06 の この 月の 対象に この ブッキングは ありません') + '">🔗 <b>' + esc(cpTxt(m.cp, s.hon)) + '</b>（COMPASS）' + (m.slot && m.slot.chk ? ' <span style="color:#f59f00;font-weight:700" title="' + esc(m.slot.chk) + '">⚠ 要確認</span>' : '') + (m.ng.length ? ' <span class="sim-ng">⚠ B-06 と 違う: ' + esc(m.ng.join('、')) + '</span>' : '') + '</span>';
      else if(m && m.slot) link = '<span class="sim-lk" data-go="' + esc(goBkgs([firstLine(m.slot.bkgRaw)])) + '" title="" data-tip="B-06 と 連結 (' + esc(m.how) + ')">🔗 ' + slotInfo(m.slot) + (m.how === '選択' ? ' <span class="sim-cand" data-rec="' + esc(id) + '" title="選び直す">✎</span>' : '') + (m.cpNg ? ' <span style="color:#f59f00;font-weight:700" title="COMPASS: ' + esc(m.cpNg) + '">COMPASS と 違う ⚠</span>' : '') + '</span>';
      else if(m && m.cands) link = '<span class="sim-cand" data-rec="' + esc(id) + '">候補 ' + m.cands.length + '</span>';
      else link = M.slots.length || SIM.b6.ym === M.ym ? '<span class="sim-no">B-06 未連結</span>' : '';
      if(!badge && linkedOk(m)) return;   /* v4.42: 連結済 は 出さない — 見る ものだけ */
      if(!SIM.schedOk(s)) link = '';   /* 対象外の 港 — B-06 とは つながない */
      if(!badge && !link) return;
      h += '<div class="sim-ln' + (st ? ' ' + st : '') + '" data-b="' + esc(recBkgs(s, m)) + '">' + badge + '<span class="sim-who">' + esc(s.truck) + ' ' + esc(str(s.time || 'フリー').slice(0, 5)) + ' ' + esc(s.hon) + '本</span> ' + link + '</div>';
    });
    const f = SIM.F[M.ym + '.json'];
    if(f) Object.entries(f.doc.sched.del).forEach(([id, d]) => { const o = d.orig || {};
      if(str(o.leenai_scheddate).slice(0, 10) === ds) h += '<div class="sim-ln del" data-b="' + esc(firstLine(o.leenai_bkgno)) + '"><span class="sim-bd del">SIM削除</span><s>' + esc(o.leenai_truck) + ' ' + esc(o.leenai_packer) + ' ' + esc(o.leenai_scheduletime) + ' ' + esc(o.leenai_hon) + '本</s></div>'; });
    M.unarr.filter(x => x.d === ds && (SIM.showPast || !SIM.isPast(x.cycut))).forEach(x => {
      h += '<div class="sim-unarr" data-b="' + esc(firstLine(x.bkgRaw)) + '" data-slot="' + esc(x.key) + '" title="" data-tip="">未手配 ' + esc(x.short || x.packer) + ' ' + (x.n == null ? '?' : esc(M.left(x))) + '本' + (x.d2 ? ' (〜' + esc(fmtMD(x.d2)) + ')' : '') + '<br>' + slotInfo(x) + '</div>';
    });
    const chips = SIM.unregChips ? SIM.unregChips(ds) : '';
    return h || chips ? '<div class="sim-sec">' + (h ? '<div class="sim-lbl">🧪 SIM · B-06</div>' : '') + h + chips + '</div>' : '';
  }
  const goBkgs = a => Array.from(new Set(a.filter(Boolean))).join('\n');
  /* 番号 検索 (sim-find.js) 用: この 予定に つながる Booking no. (複数は 改行) */
  const recBkgs = (s, m) => (m && m.cp ? m.cp.map(e => e.bkg).concat(m.cp.map(e => e.slot ? firstLine(e.slot.bkgRaw) : '')) : m && m.slot ? [firstLine(m.slot.bkgRaw)] : [firstLine(s.leenai_bkgno || s.bkgno)]).filter(Boolean).join('\n');
  /* COMPASS (B-06 の ブッキングが 分かる もの だけ) か 人の 連結 で、⚠ が ない */
  function linkedOk(m){
    if(!m) return false;
    if(m.cp) return !m.ng.length && m.cp.every(e => e.slot && !e.slot.chk);
    return m.how === '選択' && !!m.slot && !m.slot.chk && !m.cpNg;
  }
  /* v4.41: COMPASS の 行に その 行の ブッキング。元の 表示と 同じ 並び (COMPASS は 時間順 → B-05 だけの 予定) で 1 行ずつ 対応・数が 合わなければ 何も しない。
     v4.43: ✓ = 🔗 番号・❗ は どの 予定か 決まらない もの だけ 🔗 番号 ? */
  function cpLineBkg(html, ds, dayScheds, compassDay){
    const M = SIM.match, day = compassDay || (S.compassByDate || {})[ds] || [], R = dayScheds || []; if(!M || !(day.length || R.length)) return html;
    const L = cpSort(day), tk = new Set(tickOf(L, R).values()), only = R.filter(r => !tk.has(r));
    const re = /<div class="sched-item (compass-ng|compass|sched-only)\b[^>]*>[\s\S]*?<\/div>/g; if((html.match(re) || []).length !== L.length + only.length) return html;
    const tag = (t, b) => b ? t.replace('<div ', '<div data-b="' + esc(b) + '" ') : t;
    let i = 0;
    return html.replace(re, (t, k) => {
      if(i >= L.length){ const r = only[i++ - L.length], m = M.res.get(recId(r)); return tag(t, m && m.cp ? '' : recBkgs(r, m)); }
      const c = L[i++], no = firstLine(c.bkgNo), q = k === 'compass-ng'; t = tag(t, no);
      if((q && !M.cp.amb.has(c)) || (str(c.pol).trim() && !SIM.portOk(c.pol))) return t;
      const bk = cpBook({guid:str(c.bkgGuid).toLowerCase(), bkg:no}, M.slots); if(!bk) return t;
      const x = M.slots.filter(y => y.bookkey === bk).sort((a, b) => inR(ds, b) - inR(ds, a) || Math.abs(Date.parse(a.d) - Date.parse(ds)) - Math.abs(Date.parse(b.d) - Date.parse(ds)))[0];
      const tip = '本船: ' + (firstLine(x.vessel) || '—') + '\nCY Cut: ' + (fmtMD(x.cycut) || '—') + '\n搬入先: ' + (firstLine(x.delivery) || '—') + (q ? '\n? = B-05 の どの 予定の 行か 決められません（同じ 日・ドレーに 似た 予定が 複数）' : '');
      return t.slice(0, -6) + '<span class="sim-cpb" data-go="' + esc(goBkgs([firstLine(x.bkgRaw) || no])) + '" title="" data-tip="' + esc(tip) + '">🔗 ' + esc(firstLine(x.bkgRaw) || no || '(BKG 未定)') + (q ? ' <b>?</b>' : '') + '</span></div>'; });
  }
  /* v4.44: その 日の 連結の 印。対象 = TOKYO・YOKOHAMA の 予定 (上の 絞り込みに 関係なく その 日 全部)。連結 = linkedOk (一覧から 消える もの と 同じ)。B-06 を 読めて いない 間は 出さない */
  function dayBadge(ds, sun){
    const M = SIM.match; if(!M || SIM.b6.ym !== M.ym || SIM.b6.err || SIM.b6.loading || !ds.startsWith(M.ym)) return '';
    const N = {}, add = k => { N[k] = (N[k] || 0) + 1; }; let all = 0, ok = 0;
    (S.schedules || []).forEach(r => { if(r.date !== ds || !SIM.schedOk(r)) return; all++;
      const m = M.res.get(recId(r));
      if(linkedOk(m)) ok++;
      else add(!m ? '未連結' : m.cands ? '候補' : m.cp ? (m.cp.some(e => !e.slot) ? 'B-06 に ブッキングなし' : '⚠') : m.how === '選択' ? '⚠' : 'COMPASS 未入力（B-06 と 自動一致）'); });
    M.unarr.forEach(x => { if(x.d === ds && (SIM.showPast || !SIM.isPast(x.cycut))) add('未手配'); });
    const left = Object.values(N).reduce((t, n) => t + n, 0); if(!all && !left) return '';
    const tip = left ? '残り ' + left + ' 件\n' + Object.keys(N).map(k => k + ' ' + N[k]).join('\n') + (all ? '\n連結済 ' + ok + '/' + all : '') : '予定 ' + all + ' 件 全部 連結済';
    return '<span class="cell-badge sim-db ' + (left ? 'ng' : 'ok') + (sun ? ' sun' : '') + '" title="" data-tip="' + esc(tip) + '">' + (left ? '未 ' + left : '✓ ' + ok + '/' + all) + '</span>';
  }
  /* 同じ ブッキングの この月の 台数と 日付: COMPASS の 行 (1 行 = 1 台) + まだ COMPASS に ない 分の 予定。same(番号) = 同じ ブッキングか */
  SIM.bkTrucks = function(same){
    const M = SIM.match, D = new Set(); let n = 0; if(!M) return {n:0, days:[]};
    const put = (d, k) => { if(k > 0){ n += k; D.add(d); } };
    (S.compassSchedules || []).forEach(c => { if(str(c.date).startsWith(M.ym) && (!str(c.pol).trim() || SIM.portOk(c.pol)) && same(firstLine(c.bkgNo))) put(c.date, 1); });
    (S.schedules || []).forEach(r => { if(!str(r.date).startsWith(M.ym) || !SIM.schedOk(r)) return;
      const L = M.cp.get(recId(r)), m = M.res.get(recId(r)), b = L ? L.map(e => e.bkg) : recBkgs(r, m).split('\n');
      if(b.some(same)) put(r.date, recHon(r) - (L ? L.reduce((t, e) => t + e.n, 0) : 0)); });
    return {n:n, days:Array.from(D).sort().map(fmtMD)};
  };
  const _bch = buildCellHTML;
  buildCellHTML = function(date, ds, slots, dayScheds, fulfillment, compassDay){
    let html = _bch.apply(this, arguments);
    try{ html = cpLineBkg(html, ds, dayScheds, compassDay); }catch(e){ console.warn('[B-05 SIM] 🔗BKG', e); }
    try{   /* 平日・土 = 元の 印の 左・日曜 = 列が 細い ので 見出しの 下 */
      const sun = date.getDay() === 0, b = dayBadge(ds, sun), at = '<span style="display:flex;gap:2px;">';
      if(b) html = sun ? html.replace(/(<div class="cell-header">[\s\S]*?<\/div>)/, (t) => t + b) : html.replace(at, () => '<span class="sim-hb" style="display:flex;gap:2px;">' + b);
    }catch(e){ console.warn('[B-05 SIM] 連結の 印', e); }
    const sec = cellSection(ds, dayScheds);
    if(sec){ const i = html.lastIndexOf('<div class="sched-section">'); html = i >= 0 ? html.slice(0, i) + sec + html.slice(i) : html + sec; }
    return html;
  };
  const _render = render;
  render = function(){
    const ym = curYm();
    if(SIM.fixDray) try{ SIM.fixDray(); }catch(e){ console.warn(e); }   /* v4.47: ドレー 略称 = マスターの B-05略称 が 先 */
    if(SIM.scanExtra) try{ SIM.scanExtra(); }catch(e){ console.warn(e); }
    computeMatch();
    _render.apply(this, arguments);
    paintInfo();
    if(SIM.paintBand) SIM.paintBand();
    if(SIM.b6.ym !== ym && !SIM.b6.loading){
      SIM.b6.loading = true;
      Promise.resolve(SIM.F[ym + '.json'] || loadFile(ym + '.json').catch(() => null))
        .then(() => loadB6(ym))
        .catch(e => { SIM.b6 = {ym:ym, slots:[], err:'B-06 の ブッキングを 読めません: ' + (e && e.message || e), loading:false}; })
        .then(() => { if(curYm() === ym) render(); });
    }
  };

  /* ══ 自動 回復 (B-06 v4.26): 失敗した 読み込み・スリープ復帰・online の 後に 読み直す。窓 (予定の 編集 など) を 開いて いる 間は 待つ ══ */
  let quiet = false;
  const _toast = toast, _sl = showLoading;
  toast = function(m){ if(quiet && /^データ読込/.test(str(m))) return; return _toast.apply(this, arguments); };
  showLoading = function(){ if(!quiet) return _sl.apply(this, arguments); };
  /* 全部の 読み込みに 失敗 → 元の コードは この PC の 前の 写しに 戻す。もう 読めて いた 時は 今の 表示を 残す */
  let loadedYm = '';
  const _lfd = loadFromDataverse;
  loadFromDataverse = async function(){
    const ym = curYm(), keep = [S.kariRules, S.kariExceptions, S.schedules], N = SIM.net.need;
    for(let i = 0; i < 3; i++){
      const w = wseq, y = curYm(); delete N.rules; delete N.sched;
      await _lfd.apply(this, arguments);
      if(N.rules || N.sched){ N.rules = 1; if(loadedYm === ym && curYm() === ym){ S.kariRules = keep[0]; S.kariExceptions = keep[1]; S.schedules = keep[2]; } return; }
      loadedYm = curYm();
      if(w === wseq && y === loadedYm) return;
    }
  };
  async function reloadMonth(){
    for(let i = 0; i < 3; i++){
      const w = wseq, cy = new Map((S.schedules || []).map(s => [s.id, s.cycut]));
      delete SIM.net.need.sched;
      await loadSchedulesForMonth(S.currentYear, S.currentMonth);   /* 失敗 = 今の 表示の まま */
      S.schedules.forEach(s => { if(!s.cycut && cy.get(s.id)) s.cycut = cy.get(s.id); });
      if(w === wseq) return;
    }
  }
  const winOpen = () => !!document.querySelector('.modal-overlay.open, #sim-pick');
  async function heal(){
    const N = SIM.net.need, again = !!N.again; delete N.again; delete N.save;
    quiet = true;
    try{
      if(pend.size){ try{ await flush(); }catch(e){ N.save = 1; if(again) N.again = 1; if(!e.sp) console.error(e); return; } finally{ if(pend.size) N.save = 1; } if(!N.save) N.sched = 1; }
      if(winOpen()){ N.sched = 1; return; }
      if(N.master && SIM.healMaster){ delete N.master; await SIM.healMaster(); }
      if(N.rules){ await loadFromDataverse(); render(); }
      else if(N.sched || again) await reloadMonth();
      if(N.b6 || again){
        const ym = curYm(), old = SIM.b6; delete N.b6;
        try{ await loadB6(ym); }catch(e){ SIM.b6 = {ym:ym, slots:old.ym === ym ? old.slots : [], err:'B-06 の ブッキングを 読めません: ' + (e && e.message || e), loading:false}; }
        if(SIM.b6.err && old.ym === ym && !SIM.b6.slots.length) SIM.b6.slots = old.slots;
        if(curYm() === SIM.b6.ym) render();
      }
    }finally{ quiet = false; }
    if(N.compass && !winOpen()){ delete N.compass; await refreshCompass(); }   /* 読み込み中の 幕を 出す (途中の 保存と 重ならない ように) */
  }
  let healing = false;
  SIM.healTick = function(){
    const N = SIM.net, n = Date.now();
    if(healing || !Object.keys(N.need).length || n < N.nextHeal || document.hidden || navigator.onLine === false || !loadedYm && !N.need.rules && !N.need.sched && !N.need.master) return;
    if(N.S.graph.out || N.S.dataverse.out) return;   /* まだ 読んで いる 途中 */
    if(!SIM.openerAlive() && !Object.values(SIM.tok).some(t => n - t.at < 45*60e3)) return;
    if(winOpen() && !pend.size) return;
    healing = true;
    heal().catch(e => console.error(e)).then(() => { healing = false;
      if(Object.keys(N.need).length){ N.healN++; N.nextHeal = Date.now() + Math.min(120e3, 15e3 * Math.pow(2, N.healN - 1)); }
      else { N.healN = 0; N.nextHeal = 0; Object.values(N.S).forEach(V => { V.fails = 0; }); } });
  };

  /* 予定の 窓: 登録済み一覧に SIM の 印 */
  const _osm = openSchedModal;
  openSchedModal = function(ds){
    const r = _osm.apply(this, arguments);
    const body = document.getElementById('schedModalBody'); if(!body) return r;
    const day = (S.schedules || []).filter(s => s.date === ds);
    body.querySelectorAll('.existing-item').forEach((el, i) => {
      const s = day[i]; if(!s) return; const st = stateOf(recId(s));
      if(st){ const b = document.createElement('span'); b.className = 'sim-bd ' + st; b.textContent = st === 'add' ? 'SIM新規' : 'SIM変更'; el.insertBefore(b, el.firstChild); }
    });
    if(!body.querySelector('.sim-note')){
      const n = document.createElement('div'); n.className = 'sim-note';
      n.textContent = '🧪 SIM(TEST) — 保存しても 実 B-05 は 変わりません（SIM 保存先: B-06_MEMO/sim/b05/' + ds.slice(0, 7) + '.json・全員で 共有）';
      body.insertBefore(n, body.firstChild);
    }
    return r;
  };

  /* クリック: 候補 / 未手配 (日付の セルの クリック より 先に 受ける) */
  document.addEventListener('click', ev => {
    const c = ev.target.closest && ev.target.closest('.sim-cand, .sim-unarr');
    if(!c) { if(!ev.target.closest || !ev.target.closest('.sim-pick')) closePick(); return; }
    ev.stopPropagation(); ev.preventDefault();
    if(c.classList.contains('sim-cand')) openPick(c, c.dataset.rec); else openUnarr(c.dataset.slot);
  }, true);
  function closePick(){ const p = document.getElementById('sim-pick'); if(p) p.remove(); }
  function openPick(anchor, rid){
    closePick();
    const M = SIM.match; if(!M) return;
    const rec = (S.schedules || []).find(s => recId(s) === rid); if(!rec) return;
    const pol = str(rec.pol).toUpperCase();
    const c = M.slots.filter(x => x.short && x.short === rec.packer && x.port === pol && inR(rec.date, x));
    const list = c.length ? c : M.slots.filter(x => inR(rec.date, x));
    const p = document.createElement('div'); p.id = 'sim-pick'; p.className = 'sim-pick';
    p.innerHTML = '<div class="sim-pick-h">B-06 の どの ブッキング？ <span class="muted">(' + esc(rec.truck) + ' ' + esc(rec.packer) + ' ' + esc(rec.hon) + '本)</span></div>'
      + list.map(x => '<button data-k="' + esc(x.key) + '">' + slotInfo(x) + ' <span class="muted">' + esc(x.short || x.packer) + ' ' + (x.n == null ? '?' : esc(x.n)) + '本</span></button>').join('')
      + '<button data-k="" class="muted">選択を 解除</button>';
    document.body.appendChild(p);
    const r = anchor.getBoundingClientRect();
    p.style.left = Math.min(window.innerWidth - 380, r.left) + 'px'; p.style.top = Math.min(window.innerHeight - 40, r.bottom + 4) + 'px';
    p.addEventListener('click', async ev => {
      const b = ev.target.closest('button'); if(!b) return; ev.stopPropagation();
      const k = b.dataset.k, sl = M.slots.find(x => x.key === k);
      closePick();
      try{
        await mutate(M.ym + '.json', doc => { if(sl) doc.links[rid] = {key:sl.key, bookkey:sl.bookkey, bkg:sl.bkgRaw, at:nowIso(), by:who()}; else delete doc.links[rid]; },
          {op:sl ? '連結' : '連結解除', kind:'link', id:rid, s:(rec.date || '') + ' ' + rec.truck + (sl ? ' → ' + (sl.bkgRaw || sl.key) : '')});
        render(); toast(sl ? 'B-06 の ブッキングと 連結しました (SIM)' : '連結を 解除しました (SIM)', 'ok');
      }catch(e){ toast('SIM 保存 失敗: ' + e.message, 'err'); }
    });
  }
  function openUnarr(key){
    const M = SIM.match; const x = M && M.slots.find(s => s.key === key); if(!x) return;
    openSchedModal(x.d, null, true);
    const set = (id, v) => { const el = document.getElementById(id); if(el && v != null && v !== '') el.value = v; return el; };
    const fp = document.getElementById('fPacker');
    if(fp && x.short){ const o = Array.from(fp.options).find(o => o.value === x.short) || Array.from(fp.options).find(o => o.value && (o.value.indexOf(x.short) >= 0 || x.short.indexOf(o.value) >= 0)); if(o) fp.value = o.value; }
    if(x.n != null) set('fHon', M.left(x) > 0 ? M.left(x) : x.n);
    set('fBkg', x.bkgRaw);
    if(x.cycut) set('fCycut', str(x.cycut).slice(0, 10));
    const ft = document.getElementById('fTime'); if(ft && x.t && Array.from(ft.options).some(o => o.value === x.t)) ft.value = x.t;
    set('fComment', ['B-06', x.vessel ? '本船 ' + firstLine(x.vessel) : '', x.delivery ? '搬入先 ' + firstLine(x.delivery) : ''].filter(Boolean).join(' / '));
    document.querySelectorAll('#schedModalBody .form-section-label').forEach(el => { if(el.textContent === '新規登録') el.textContent = '新規登録（B-06 未手配 から）'; });
    if(SIM.planSelect) SIM.planSelect(x);   /* 2次: その ブッキングを 選んだ 状態 (保存は 担当者が 押す) */
  }
  SIM.openUnarr = openUnarr;

  /* ══ ツールバー: SIM 変更一覧・初期化・状態 ══ */
  function toolbar(){
    const bar = document.getElementById('ctrlBar'); if(!bar || document.getElementById('sim-tools')) return;
    const imp = bar.querySelector('[onclick="openImportModal()"]'); if(imp) imp.style.display = 'none';
    const w = document.createElement('span'); w.id = 'sim-tools'; w.style.cssText = 'display:inline-flex;gap:6px;align-items:center;margin-left:6px';
    w.innerHTML = '<button class="btn btn-ghost btn-sm" id="sim-diff">📝 SIM 変更一覧</button><button class="btn btn-ghost btn-sm" id="sim-reset">↺ SIM 変更初期化（この月）</button><span id="sim-info" class="sim-info"></span>';
    bar.appendChild(w);
    document.getElementById('sim-diff').addEventListener('click', openDiff);
    document.getElementById('sim-reset').addEventListener('click', resetMonth);
  }
  function paintInfo(){
    toolbar();
    const el = document.getElementById('sim-info'); if(!el) return;
    const f = SIM.F[curYm() + '.json']; const K = f ? f.doc.sched : null;
    const n = K ? Object.keys(K.add).length + Object.keys(K.mod).length + Object.keys(K.del).length : 0;
    const M = SIM.match;
    el.innerHTML = 'SIM 変更 <b>' + n + '</b>' + (M ? ' · 未手配 <b>' + M.unarr.filter(x => SIM.showPast || !SIM.isPast(x.cycut)).length + '</b>' : '')
      + (SIM.b6.err ? ' · <span style="color:var(--warn)">' + esc(SIM.b6.err) + '</span>' : SIM.b6.loading ? ' · B-06 読込中…' : '');
  }
  const FIELD_JA = {leenai_truck:'ドレー', leenai_packer:'圧縮場', leenai_scheduletime:'時間', leenai_cttype:'品目/CT', leenai_hon:'本数', leenai_status:'状態', leenai_bkgno:'BKG', leenai_comment:'備考',
    cr0e2_color:'色', cr0e2_textcolor:'文字色', cr0e2_leenai_banyu:'搬入票', cr0e2_leenai_po:'PO', leenai_scheddate:'日付', leenai_pol:'POL'};
  const vNorm = v => (v == null || v === false || v === '') ? '' : String(v);   /* 空・false・無し は 同じ と みなす */
  async function openDiff(){
    const ym = curYm();
    let f; try{ f = await loadFile(ym + '.json'); }catch(e){ toast('SIM を 読めません: ' + e.message, 'err'); return; }
    const K = f.doc.sched; let rows = '';
    Object.values(K.add).forEach(a => { rows += '<tr><td><span class="sim-bd add">新規</span></td><td>' + esc(sumRec(a)) + '</td><td></td></tr>'; });
    Object.entries(K.mod).forEach(([id, m]) => { const o = m.orig || {};
      const ch = Object.keys(m.set).filter(k => vNorm(m.set[k]) !== vNorm(o[k])).map(k => esc(FIELD_JA[k] || k) + ': ' + esc(o[k] == null ? '' : o[k]) + ' → <b>' + esc(m.set[k]) + '</b>').join('<br>');
      rows += '<tr><td><span class="sim-bd mod">変更</span></td><td>' + esc(sumRec(o)) + '</td><td>' + (ch || '<span class="muted">(違い なし)</span>') + '</td></tr>'; });
    Object.values(K.del).forEach(d => { rows += '<tr><td><span class="sim-bd del">削除</span></td><td><s>' + esc(sumRec(d.orig || {})) + '</s></td><td></td></tr>'; });
    Object.entries(f.doc.links).forEach(([id, l]) => { const r = (S.schedules || []).find(s => recId(s) === id);
      rows += '<tr><td><span class="sim-bd">連結</span></td><td>' + esc(r ? r.date + ' ' + r.truck + ' ' + r.packer : id) + '</td><td>→ ' + esc(l.bkg || l.key) + '</td></tr>'; });
    const log = f.doc.log.slice(0, 30).map(l => '<div>' + esc(str(l.at).slice(5, 16).replace('T', ' ')) + ' ' + esc(l.by) + ' — ' + esc(l.op) + ' ' + esc(l.s) + '</div>').join('');
    let ov = document.getElementById('sim-diff-ov'); if(ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'sim-diff-ov'; ov.className = 'modal-overlay open';
    ov.innerHTML = '<div class="modal" style="width:760px"><div class="modal-header"><div><div class="modal-title">📝 SIM 変更一覧 — ' + esc(ym) + '</div><div class="modal-date">元 B-05 との 違い（SIM 保存: B-06_MEMO/sim/b05/' + esc(ym) + '.json'
      + (f.doc.updated_by ? ' · 最終 ' + esc(f.doc.updated_by) + ' ' + esc(str(f.doc.updated_at).slice(5, 16).replace('T', ' ')) : '') + '）</div></div><button class="modal-close" id="sim-diff-x">×</button></div>'
      + '<div class="modal-body">' + (rows ? '<table class="sc-table" style="width:100%"><thead><tr><th>種類</th><th>予定</th><th>違い</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<div class="muted">この月の SIM 変更は ありません</div>')
      + (log ? '<div class="form-section-label">履歴（新しい順 30 件）</div><div style="font-size:11px;color:var(--text2);line-height:1.7">' + log + '</div>' : '') + '</div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', ev => { if(ev.target === ov || ev.target.id === 'sim-diff-x') ov.remove(); });
  }
  async function resetMonth(){
    const ym = curYm();
    if(!confirm(ym + ' の SIM 変更（新規・変更・削除・連結）を すべて 消して、元の B-05 の 表示に 戻します。\n全員の SIM から 消えます。よろしいですか？')) return;
    try{
      const [a, b] = monthRange(ym);
      await mutate(ym + '.json', doc => { doc.sched = {add:{}, mod:{}, del:{}}; doc.links = {}; }, {op:'初期化', kind:'all', id:'', s:ym});
      const fx = SIM.F['exc.json'] || await loadFile('exc.json');
      const inM = x => { const d = str(x && x.leenai_exceptdate).slice(0, 10); return d >= a && d <= b; };
      const has = ['add', 'mod', 'del'].some(k => Object.entries(fx.doc.exc[k]).some(([id, v]) => inM(k === 'add' ? v : k === 'mod' ? Object.assign({}, v.orig, v.set) : v.orig)));
      if(has) await mutate('exc.json', doc => { ['add', 'mod', 'del'].forEach(k => Object.keys(doc.exc[k]).forEach(id => { const v = doc.exc[k][id];
        if(inM(k === 'add' ? v : k === 'mod' ? Object.assign({}, v.orig, v.set) : v.orig)) delete doc.exc[k][id]; })); }, {op:'初期化', kind:'exc', id:'', s:ym});
      await loadFromDataverse(); render();
      toast(ym + ' の SIM 変更を 初期化しました', 'ok');
    }catch(e){ toast('初期化 失敗: ' + e.message, 'err'); }
  }

  /* ══ 元 B-05 の 更新 検知 ══ */
  async function checkStale(){
    try{
      const tx = SIM.loadOrigText ? await SIM.loadOrigText() : null;
      if(!tx) return;
      const m = tx.match(/version:\s*'([\d.]+)'/);
      const el = document.getElementById('sim-stale');
      if(m && el && m[1] !== SIM.src.version){ el.textContent = '⚠ 元 B-05 が更新されました（v' + m[1] + '）— この SIM は v' + SIM.src.version + ' の 写し'; SIM.staleVersion = m[1]; }
    }catch(e){}
  }

  /* ══ デモ (B-06 ?demo=1 から 開いた 時): B-06 の 合成データ だけ。Dataverse は 読まない ══ */
  async function demoGet(path){
    const p = String(path);
    let api = null; try{ api = SIM.opener.B6SIM; }catch(e){}
    if(p.indexOf('leenai_b05_drayschedules') === 0){
      const rg = parseRange(path); if(!rg || !api) return {value:[]};
      const rows = clone(await api.b05rows(rg[0], rg[1])) || [];
      return {value:rows.map(r => ({leenai_b05_drayscheduleid:'demo-' + r.name, leenai_name:r.name, leenai_scheddate:r.rawdate || (r.date + 'T00:00:00Z'), leenai_truck:r.truck,
        leenai_packer:r.packer, leenai_scheduletime:r.time, leenai_cttype:r.cttype, leenai_hon:r.hon, leenai_status:r.status, leenai_pol:r.pol, leenai_bkgno:r.bkgno, leenai_comment:''}))};
    }
    if(p.indexOf('leenai_b05_drayrules') === 0) return {value:[{leenai_b05_drayruleid:'demo-rule-1', leenai_truck:'デモ運送A', leenai_rule:'weekday', leenai_timezone:null, leenai_hon:1, leenai_timerange:'06:00~08:30', leenai_pol:'TOKYO', leenai_active:true}]};
    return {value:[]};   /* 例外・COMPASS は 空 */
  }
  SIM.demoMaster = async function(name){
    if(name !== 'dray_packer') return [];
    let api = null; try{ api = SIM.opener.B6SIM; }catch(e){}
    const t = new Date(), ym = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
    const set = new Set();
    try{ for(const m of [-1, 0, 1]){ const d = new Date(t.getFullYear(), t.getMonth() + m, 1); const y = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); const rg = monthRange(y);
      (clone(await api.slots(rg[0], rg[1])) || []).forEach(x => { if(x.short) set.add(x.short); });
      (clone(await api.b05rows(rg[0], rg[1])) || []).forEach(x => { if(x.packer) set.add(x.packer); }); } }catch(e){}
    void ym;
    return Array.from(set).sort().map(s => ({kind:'圧縮場', name:s, short:s}));
  };

  SIM.beforeReady = async function(){
    if(SIM.masterInit) await SIM.masterInit();   /* 共通マスター → 定数 (sim-master.js) */
    checkStale();
  };

  /* 見た目 */
  const css = document.createElement('style');
  css.textContent = '.sim-sec{margin-top:3px;padding-top:3px;border-top:1px dashed var(--border)}.sim-lbl{font-size:9px;color:#e8590c;font-weight:700}'
    + '.sim-ln{font-size:10px;line-height:1.35;color:var(--text2);margin:1px 0}.sim-ln.add{color:var(--text)}.sim-ln.del{opacity:.7}.sim-who{color:var(--text)}'
    + '.sim-bd{display:inline-block;font-size:9px;font-weight:700;padding:0 3px;border-radius:3px;margin-right:3px;background:var(--surface2);border:1px solid var(--border)}'
    + '.sim-bd.add{background:#e8590c;color:#fff;border-color:#e8590c}.sim-bd.mod{background:#f59f00;color:#000;border-color:#f59f00}.sim-bd.del{background:#868e96;color:#fff;border-color:#868e96}'
    + '.sim-db{white-space:nowrap}.sim-db.ok{background:rgba(34,197,94,.2);color:var(--ok)}.sim-db.ng{background:#d6121f;color:#fff}.sim-db.sun{align-self:center;margin-top:3px;font-size:9px;line-height:1.25;padding:1px 3px;max-width:100%;white-space:normal;text-align:center}'
    + '.sim-hb{flex-wrap:wrap;justify-content:flex-end}.sim-hb .cell-badge{white-space:nowrap}'
    + '.sim-ng{color:#f59f00;font-weight:700}[data-theme="light"] .sim-ng{color:#b45309}'
    + '.sim-cpb{display:inline-block;font-size:9px;font-weight:400;color:#4dabf7;margin-left:4px;white-space:nowrap}[data-theme="light"] .sim-cpb{color:#1864ab}'
    + '.sim-lk{font-size:10px}.sim-cp{color:#4dabf7}[data-theme="light"] .sim-cp{color:#1864ab}.sim-no{font-size:9px;color:var(--text3)}'
    + '.sim-cand{cursor:pointer;font-size:10px;color:#e8590c;border:1px solid #e8590c;border-radius:3px;padding:0 3px;font-weight:700}.sim-cand:hover{background:#e8590c;color:#fff}'
    + '.sim-unarr{cursor:pointer;font-size:10px;line-height:1.35;border:1.5px dashed #e8590c;border-radius:5px;padding:2px 4px;margin:2px 0;color:var(--text2)}.sim-unarr:hover{background:rgba(232,89,12,.12)}'
    + '.sim-pick{position:fixed;z-index:9999;width:370px;max-height:320px;overflow:auto;background:var(--surface);border:1px solid #e8590c;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.4);padding:6px;display:flex;flex-direction:column;gap:3px}'
    + '.sim-pick-h{font-size:11px;font-weight:700;padding:2px 4px}.sim-pick button{text-align:left;font-size:11px;padding:5px 6px;border:1px solid var(--border);border-radius:5px;background:var(--surface2);color:var(--text);cursor:pointer;font-family:inherit}'
    + '.sim-pick button:hover{border-color:#e8590c}.sim-pick .muted,.sim-info .muted{color:var(--text3)}.sim-info{font-size:11px;color:var(--text2)}'
    + '.sim-note{font-size:11px;color:#e8590c;border:1px dashed #e8590c;border-radius:6px;padding:4px 8px}';
  document.head.appendChild(css);
})();
