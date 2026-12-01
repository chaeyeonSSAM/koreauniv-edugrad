/* 고유(GO:You) 총학생회 사이트 — 화면 로직 */
(function () {
  const A = window.API;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = window.escapeHtml;
  const main = $('#main');
  let sections = [];

  /* ---------- 사이트 설정 (학생회 이름·배너·색) : 관리자 화면에서 변경, HTML 수정 불필요 ---------- */
  const DEFAULTS = {
    council_name: '고려대학교 교육대학원 제63대 총학생회',
    nickname: '고유',
    brand_mark: 'GO:You',
    slogan: 'Learn Boldly, Lead Meaningfully',
    banner_url: 'assets/banner.jpg',
    show_banner: true,
    beta: true,
    home_intro: '',
    footer_note: '',
    primary_color: '#6e1427',
    accent_color: '#c6a15b',
  };
  let S = { ...DEFAULTS };
  const shade = (hex, k) => '#' + hex.replace('#', '').match(/../g).map((h) => Math.round(parseInt(h, 16) * k).toString(16).padStart(2, '0')).join('');
  const tok = (s) => String(s || '').replace(/\{학생회\}/g, S.council_name).replace(/\{애칭\}/g, S.nickname || '');
  const homeTitle = () => S.council_name + (S.nickname ? ` “${S.nickname}”` : '');
  function applySettings() {
    $('#brandMark').textContent = S.brand_mark || S.nickname || '총학생회';
    let bt = $('#betaTag');
    if (S.beta && !bt) { bt = document.createElement('span'); bt.id = 'betaTag'; bt.className = 'beta-tag'; bt.textContent = 'BETA'; $('#brandMark').after(bt); }
    if (!S.beta && bt) bt.remove();
    const qs = sections.find((x) => x.kind === 'qna');
    $('#footNote').innerHTML = esc(S.footer_note || '') + (S.beta ? `<br>베타 운영 중입니다 · 오류·건의는 ${qs ? `<a href="#/s/${qs.slug}">${esc(qs.title)}</a>` : '총학생회'}에 남겨 주세요.` : '');
    $('#brandSub').textContent = S.council_name;
    $('#footText').textContent = [S.council_name, S.slogan].filter(Boolean).join(' · ');
    document.title = S.council_name + (S.nickname ? ` ${S.nickname}` : '') + (S.brand_mark ? `(${S.brand_mark})` : '');
    const r = document.documentElement.style;
    if (/^#[0-9a-f]{6}$/i.test(S.primary_color)) { r.setProperty('--crimson', S.primary_color); r.setProperty('--crimson-d', shade(S.primary_color, 0.68)); }
    if (/^#[0-9a-f]{6}$/i.test(S.accent_color)) r.setProperty('--gold', S.accent_color);
  }
  async function loadSettings() {
    try { S = { ...DEFAULTS, ...(await A.getSettings()) }; } catch (e) { S = { ...DEFAULTS }; }
    applySettings();
  }

  /* ---------- 공통 유틸 ---------- */
  const lvl = () => (A.me ? A.me.access_level : 0);
  const canEdit = () => !!(A.me && (A.me.can_edit || A.me.is_admin));
  const canManageSections = () => !!(A.me && (A.me.is_admin || (A.me.can_edit && A.me.access_level === 2)));
  const visBadge = (v, always) => (v > 0 || always) ? `<span class="vis vis-${v}" title="${A.VIS[v].hint || ''}">${A.VIS[v].icon} ${A.VIS[v].label}</span>` : '';
  const fmt = (d) => { if (!d) return ''; const t = new Date(d); return `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, '0')}.${String(t.getDate()).padStart(2, '0')}`; };
  const visOptions = (sel) => A.VIS.filter((o) => o.v <= lvl()).map((o) => `<option value="${o.v}" ${o.v === sel ? 'selected' : ''}>${o.icon} ${o.label}${o.hint ? ' (' + o.hint + ')' : ''}</option>`).join('');
  const sortPages = (ps) => ps.sort((a, b) => (b.pinned - a.pinned) || (a.sort - b.sort) || String(b.created_at).localeCompare(a.created_at));

  function toast(msg, bad) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
  }
  async function guard(fn) { try { return await fn(); } catch (e) { toast(e.message || String(e), true); console.error(e); } }

  /* ---------- 헤더 / 사용자 메뉴 ---------- */
  function renderUserBox() {
    const box = $('#userbox');
    if (!A.me) {
      box.innerHTML = `<button class="btn ghost" data-act="login">로그인</button><button class="btn primary" data-act="signup">회원가입</button>`;
    } else {
      const pending = !A.me.approved && A.me.requested_level > A.me.access_level;
      box.innerHTML = `
        <a class="chip" href="#/account" title="내 계정">
          <span class="chip-name">${esc(A.label(A.me))}</span>
          <span class="chip-lv lv-${A.me.access_level}">${A.LEVELS[A.me.access_level]}${A.me.can_edit || A.me.is_admin ? ' · 편집' : ''}${A.me.is_admin ? ' · 관리자' : ''}${pending ? ' · 승인대기' : ''}</span>
        </a>
        ${A.me.is_admin ? '<a class="btn ghost" href="#/admin">회원 관리</a><a class="btn ghost" href="#/settings">사이트 설정</a>' : ''}
        <button class="btn ghost" data-act="logout">로그아웃</button>`;
    }
    if (A.mode === 'demo') renderDemoBar();
  }

  function renderDemoBar() {
    let bar = $('#demobar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'demobar'; document.body.prepend(bar); }
    bar.innerHTML = `<b>미리보기 모드</b> · Supabase 연결 전이라 변경 내용은 저장되지 않습니다. 보기 권한:
      <select id="demouser"><option value="">손님(로그인 안 함)</option>${A.demoUsers.map((u) =>
        `<option value="${u.id}" ${A.me && A.me.id === u.id ? 'selected' : ''}>${esc(A.label(u))} — ${A.LEVELS[u.access_level]}${u.can_edit ? '/편집' : ''}${u.is_admin ? '/관리자' : ''}</option>`).join('')}</select>`;
    $('#demouser').onchange = async (e) => { A.switchUser(e.target.value); await refresh(); };
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'login') openLogin();
    if (act === 'signup') openSignup();
    if (act === 'logout') { await A.signOut(); await refresh(); location.hash = '#/'; toast('로그아웃되었습니다.'); }
    if (act === 'close') b.closest('dialog').close();
  });

  /* ---------- 로그인 / 회원가입 ---------- */
  function dialog(html) {
    const d = $('#dlg'); d.innerHTML = html; d.showModal(); return d;
  }
  function openLogin() {
    const d = dialog(`
      <form class="form" id="f-login">
        <h2>로그인</h2>
        <label>학번<input name="sid" required autocomplete="username" inputmode="numeric"></label>
        <label>비밀번호<input name="pw" type="password" required autocomplete="current-password"></label>
        <p class="err" id="lerr"></p>
        <div class="row end"><button type="button" class="btn ghost" data-act="close">취소</button><button class="btn primary">로그인</button></div>
        <p class="muted small">계정이 없나요? <a href="#" id="tosignup">회원가입</a> · 비밀번호를 잊었다면 회장·부회장에게 초기화를 요청하세요.</p>
      </form>`);
    $('#tosignup', d).onclick = (e) => { e.preventDefault(); openSignup(); };
    $('#f-login', d).onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      try { await A.signIn(f.get('sid'), f.get('pw')); d.close(); await refresh(); toast(`${A.label(A.me)}님 환영합니다.`); }
      catch (err) { $('#lerr', d).textContent = err.message; }
    };
  }
  function openSignup() {
    const y = new Date().getFullYear();
    const d = dialog(`
      <form class="form" id="f-sign">
        <h2>회원가입</h2>
        <label>학번 <small>(로그인 아이디 · 다른 사람에게 공개되지 않음)</small><input name="studentId" required pattern="[0-9A-Za-z]{4,20}" inputmode="numeric"></label>
        <label>이름<input name="name" required maxlength="20"></label>
        <div class="row">
          <label style="flex:0 0 110px">직책 연도<input name="year" type="number" min="2000" max="2100" value="${y}" required></label>
          <label style="flex:1">직책<input name="position" required maxlength="30" placeholder="예) 총무부장 / 컴퓨터교육 전공대표 / 학우" value="학우"></label>
        </div>
        <fieldset class="seg"><legend>가입 구분</legend>
          <label><input type="radio" name="requestedLevel" value="0" checked> 일반 학우</label>
          <label><input type="radio" name="requestedLevel" value="1"> 전공대표</label>
          <label><input type="radio" name="requestedLevel" value="2"> 총학생회</label>
        </fieldset>
        <label>비밀번호 <small>(6자 이상)</small><input name="password" type="password" minlength="6" required autocomplete="new-password"></label>
        <label>비밀번호 확인<input name="password2" type="password" minlength="6" required autocomplete="new-password"></label>
        <div class="preview-name">사이트에 표시되는 이름: <b id="pv">—</b></div>
        <p class="muted small">전공대표·총학생회 등급은 회장·부회장의 승인 후 적용됩니다. 승인 전에는 전체 공개 글만 볼 수 있습니다.</p>
        <p class="err" id="serr"></p>
        <div class="row end"><button type="button" class="btn ghost" data-act="close">취소</button><button class="btn primary">가입하기</button></div>
      </form>`);
    const form = $('#f-sign', d);
    const upd = () => { const f = new FormData(form); $('#pv', d).textContent = A.label({ position_year: +f.get('year') || y, position: f.get('position') || '학우', name: f.get('name') || '이름' }); };
    form.oninput = upd; upd();
    form.onsubmit = async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(form));
      if (f.password !== f.password2) { $('#serr', d).textContent = '비밀번호가 서로 다릅니다.'; return; }
      try {
        await A.signUp(f); d.close(); await refresh();
        toast(+f.requestedLevel > 0 ? '가입 완료! 등급 승인 요청이 회장·부회장에게 전달되었습니다.' : '가입이 완료되었습니다.');
      } catch (err) { $('#serr', d).textContent = err.message; }
    };
  }

  /* ---------- 라우터 ---------- */
  async function refresh() { await guard(async () => { sections = await A.listSections(); }); applySettings(); renderUserBox(); await route(); }
  window.addEventListener('hashchange', route);

  async function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [r, arg] = [h.split('/')[0], decodeURIComponent(h.split('/').slice(1).join('/'))];
    window.scrollTo(0, 0);
    await guard(async () => {
      if (!r) return viewHome();
      if (r === 's') return viewSection(arg);
      if (r === 'q') return viewPost(arg);
      if (r === 'qnew') return viewPostForm({ sectionSlug: arg });
      if (r === 'qedit') return viewPostForm({ id: arg });
      if (r === 'p') return viewPage(arg);
      if (r === 'edit') return viewEditor({ id: arg });
      if (r === 'new') return viewEditor({ sectionSlug: arg });
      if (r === 'tabs') return viewTabs();
      if (r === 'admin') return viewAdmin();
      if (r === 'account') return viewAccount();
      if (r === 'settings') return viewSettings();
      return viewHome();
    });
  }

  const crumbs = (...items) => `<nav class="crumbs"><a href="#/">홈</a>${items.map((i) => ` <span>/</span> ${i.href ? `<a href="${i.href}">${esc(i.t)}</a>` : esc(i.t)}`).join('')}</nav>`;
  const denied = (msg) => { main.innerHTML = `<div class="empty"><div class="big">🔒</div><p>${msg || '페이지가 없거나 열람 권한이 없습니다.'}</p>${A.me ? '' : '<button class="btn primary" data-act="login">로그인</button>'}</div>`; };

  /* ---------- 홈 ---------- */
  async function viewHome() {
    const groups = {};
    sections.forEach((s) => (groups[s.group_name] = groups[s.group_name] || []).push(s));
    main.innerHTML = `
      ${S.show_banner && S.banner_url ? `<section class="hero"><img src="${esc(S.banner_url)}" alt="${esc([S.slogan, S.council_name, S.brand_mark].filter(Boolean).join(' — '))}"></section>` : ''}
      <div class="page-head">
        <h1>${esc(homeTitle())}</h1>
        <div class="row">${A.me && A.me.is_admin ? '<a class="btn ghost" href="#/settings">🏷️ 사이트 설정</a>' : ''}${canManageSections() ? '<a class="btn ghost" href="#/tabs">⚙️ 탭 관리</a>' : ''}</div>
      </div>
      ${S.home_intro ? `<div class="md">${renderMarkdown(S.home_intro)}</div>` : ''}
      <div class="groups">
        ${Object.entries(groups).map(([g, list]) => `
          <div class="group">
            <h3 class="group-title">${esc(tok(g))}</h3>
            <ul>${list.map((s) => `<li><a href="#/s/${encodeURIComponent(s.slug)}"><span class="ico">${esc(s.icon)}</span><span class="t">${esc(s.title)}</span>${visBadge(s.visibility)}</a></li>`).join('')}</ul>
          </div>`).join('')}
      </div>
      ${!A.me ? '<p class="muted center small">학생회 구성원은 로그인하면 더 많은 자료를 볼 수 있습니다.</p>' : ''}`;
    if (isCouncil()) for (const s of sections.filter((x) => x.kind === 'apply' || x.kind === 'qna')) {
      const n = (await A.listPosts(s.id).catch(() => [])).filter((q) => q.status === '접수' || q.status === '답변대기').length;
      const a = $(`.group a[href="#/s/${encodeURIComponent(s.slug)}"]`);
      if (n && a) a.insertAdjacentHTML('beforeend', `<span class="pending" title="처리 대기">${n}</span>`);
    }
  }

  /* ---------- 탭(섹션) ---------- */
  async function viewSection(slug) {
    const s = sections.find((x) => x.slug === slug);
    if (!s) return denied();
    if (s.kind === 'apply' || s.kind === 'qna') return viewBoard(s);
    const pages = sortPages(await A.listPages(s.id));
    const isLedger = /출납|회계/.test(s.title) && window.XLSX;
    const newBtn = canEdit() ? `<div class="row wrap">${isLedger ? '<button class="btn ghost" id="xlsxBtn">📊 엑셀 출납부 올리기</button>' : ''}<a class="btn primary" href="#/new/${encodeURIComponent(s.slug)}">＋ 새 ${s.kind === 'page' && !pages.length ? '페이지' : '글'}</a></div>` : '';
    setTimeout(() => { const b = $('#xlsxBtn'); if (b) b.onclick = () => openLedgerImport(s); });
    if (s.kind === 'page' && pages.length) {
      const p = await A.getPage(String(pages[0].id));
      return renderPage(p, s, pages.slice(1));
    }
    main.innerHTML = `
      ${crumbs({ t: s.title })}
      <div class="page-head"><div><div class="page-icon">${esc(s.icon)}</div><h1>${esc(s.title)}</h1>${visBadge(s.visibility)}</div>${newBtn}</div>
      ${s.description ? `<div class="md">${renderMarkdown(':::callout 💡\n' + s.description + '\n:::')}</div>` : ''}
      ${pages.length ? `<ul class="list">${pages.map((p) => `
        <li><a href="#/p/${p.slug ? encodeURIComponent(p.slug) : p.id}">
          <span class="ico">${esc(p.icon)}</span>
          <span class="t">${p.pinned ? '<span class="pin">📌</span>' : ''}${esc(p.title)}</span>
          ${visBadge(p.visibility)}
          <span class="meta">${esc(p.author_label || '')} · ${fmt(p.created_at)}</span>
        </a>${canEdit() && p.visibility <= lvl() ? `<a class="row-edit" href="#/edit/${p.id}" title="편집">✏️</a>` : ''}</li>`).join('')}</ul>`
        : `<div class="empty"><p>아직 작성된 글이 없습니다.</p></div>`}`;
  }

  /* ---------- 글 보기 ---------- */
  async function viewPage(key) {
    const p = await A.getPage(key);
    if (!p) return denied();
    const s = sections.find((x) => x.id === p.section_id);
    renderPage(p, s, []);
  }
  function renderPage(p, s, others) {
    const eff = Math.max(p.visibility, s ? s.visibility : 0);
    main.innerHTML = `
      ${crumbs(...(s ? [{ t: s.title, href: s.kind === 'page' ? null : `#/s/${encodeURIComponent(s.slug)}` }] : []), ...(s && s.kind === 'page' ? [] : [{ t: p.title }]))}
      <article class="doc">
        <div class="page-icon">${esc(p.icon)}</div>
        <div class="page-head"><h1>${esc(p.title)}</h1>${canEdit() && p.visibility <= lvl() ? `<a class="btn ghost" href="#/edit/${p.id}">✏️ 편집</a>` : ''}</div>
        <div class="doc-meta">${visBadge(eff, true)}
          <span>작성 ${esc(p.author_label || '-')} · ${fmt(p.created_at)}</span>
          ${p.updated_label ? `<span>최종 수정 ${esc(p.updated_label)} · ${fmt(p.updated_at)}</span>` : ''}</div>
        <div class="md">${renderMarkdown(p.content)}</div>
        <div id="atts"></div>
      </article>
      ${others.length ? `<h3 class="sub">이 탭의 다른 페이지</h3><ul class="list">${others.map((o) => `<li><a href="#/p/${o.slug || o.id}"><span class="ico">${esc(o.icon)}</span><span class="t">${esc(o.title)}</span>${visBadge(o.visibility)}</a></li>`).join('')}</ul>` : ''}
      ${s && s.kind === 'page' && canEdit() ? `<p class="center"><a class="btn ghost small" href="#/new/${encodeURIComponent(s.slug)}">＋ 이 탭에 페이지 추가</a></p>` : ''}`;
    renderAttachments(p.id, $('#atts'), false);
    if (canEdit() && p.visibility <= lvl()) {
      $('.doc').insertAdjacentHTML('beforeend', `<div class="edit-bar"><span class="muted small">수정 권한이 있습니다 · 표의 <b>참석/불참</b>·<b>투표</b> 칸은 눌러서 바로 바꿀 수 있어요.</span><a class="btn primary small" href="#/edit/${p.id}">✏️ 이 글 편집</a></div>`);
      enableQuickEdit(p, $('.doc .md'));
    }
  }

  /* ---------- 표 칸 바로 수정 (참석 여부·투표) ---------- */
  const CYCLES = { vote: ['찬성', '반대', '기권', '불참', ''], att: ['참석', '불참', ''] };
  function mdTables(md) {
    const L = md.split('\n'), out = [];
    for (let i = 0; i < L.length - 1; i++) {
      if (/^\s*\|/.test(L[i]) && /^\s*\|?\s*:?-{2,}/.test(L[i + 1])) {
        let j = i + 2; while (j < L.length && /^\s*\|/.test(L[j])) j++;
        out.push({ head: i, first: i + 2, end: j }); i = j - 1;
      }
    }
    return out;
  }
  const splitRow = (line) => { const parts = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|'); return parts.map((c) => c.trim()); };
  function enableQuickEdit(p, box) {
    if (!box) return;
    const doms = [...box.querySelectorAll('table')];
    const tbls = mdTables(p.content);
    if (doms.length !== tbls.length) return; // 구조가 다르면 안전하게 사용 안 함
    let lines = p.content.split('\n'), timer = null;
    const save = () => { clearTimeout(timer); timer = setTimeout(() => guard(async () => {
      p.content = lines.join('\n');
      const saved = await A.savePage({ id: p.id, section_id: p.section_id, title: p.title, icon: p.icon, content: p.content, visibility: p.visibility, pinned: p.pinned, sort: p.sort || 0 });
      p.updated_label = saved.updated_label; toast('저장되었습니다.');
    }), 700); };
    doms.forEach((tb, ti) => {
      const heads = [...tb.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      heads.forEach((h, ci) => {
        const kind = /투표/.test(h) ? 'vote' : (/^\d+\s*차$/.test(h) || /참석/.test(h)) ? 'att' : null;
        if (!kind) return;
        [...tb.querySelectorAll('tbody tr')].forEach((tr, ri) => {
          const td = tr.children[ci]; if (!td) return;
          td.classList.add('cyc'); td.title = '클릭해서 변경 (' + CYCLES[kind].filter(Boolean).join('→') + '→빈칸)';
          td.onclick = () => {
            const li = tbls[ti].first + ri; const cells = splitRow(lines[li]);
            const cur = (cells[ci] || '').trim(), cyc = CYCLES[kind];
            const next = cyc[(cyc.indexOf(cur) + 1) % cyc.length];
            while (cells.length <= ci) cells.push('');
            cells[ci] = next; lines[li] = '| ' + cells.join(' | ') + ' |';
            td.innerHTML = next ? `<span class="tag tag-${next === '찬성' || next === '참석' ? 'ok' : next === '기권' ? 'wait' : 'no'}">${next}</span>` : '';
            save();
          };
        });
      });
    });
  }

  /* ---------- 신청 게시판 · Q&A 게시판 ---------- */
  const isCouncil = () => !!(A.me && (A.me.access_level === 2 || A.me.is_admin));
  const APPLY_FORMS = {
    '결혼 축하 화환': { guide: 'flowers', fields: ['예식 일시', '예식장 이름·주소', '연락처', '학생회비 납부'], note: '청첩장(사진·파일)을 첨부해 주세요. 학생회비를 납부한 재학생 본인에 한합니다.' },
    '근조 화환': { guide: 'flowers', fields: ['고인과의 관계', '장례식장 이름·주소', '발인 일시', '연락처', '학생회비 납부'], note: '학생회비를 납부한 재학생 본인의 부모에 한합니다. 부고장이 있으면 첨부해 주세요.' },
    '대여 물품': { guide: 'rental', fields: ['대여 물품', '대여일', '반납 예정일', '연락처', '학생회비 납부'], note: '우산은 휴게실에서 자율 대여입니다. 레이저포인터·삼각대는 총학생회실에서 받으세요.' },
    '임용고시 제휴 할인': { guide: 'exam-partner', fields: ['업체', '과목·강좌', '연락처', '학생회비 납부'], note: '업체별 신청 방식(개별/취합)은 제휴 혜택 페이지를 확인해 주세요.' },
    '복지 제휴': { guide: 'welfare', fields: ['업체', '희망 내용', '연락처'], note: '' },
    '기타': { guide: null, fields: ['연락처'], note: '' },
  };
  const QNA_CATS = ['학생회비', '지원사업', '휴게실', '회계', '학사·기타', '사이트 문의'];
  const FIELD_INPUT = (k, v) => {
    const val = esc(v || '');
    if (/일시$/.test(k)) return `<input name="f:${k}" type="datetime-local" value="${val}">`;
    if (/일$/.test(k)) return `<input name="f:${k}" type="date" value="${val}">`;
    if (k === '학생회비 납부') return `<select name="f:${k}">${['납부함', '미납(함께 납부 예정)', '모름'].map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    if (k === '대여 물품') return `<select name="f:${k}">${['우산', '레이저포인터', '삼각대', '기타'].map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    if (k === '업체') return `<input name="f:${k}" value="${val}" list="vendors"><datalist id="vendors">${['임용닷컴', 'KG에듀원 희소/쌤플러스', 'G스쿨', '박문각임용', '해커스임용', '윌비스임용', '강남스마일안과'].map((o) => `<option value="${o}">`).join('')}</datalist>`;
    if (k === '연락처') return `<input name="f:${k}" value="${val}" inputmode="tel" placeholder="010-0000-0000">`;
    return `<input name="f:${k}" value="${val}">`;
  };
  const STATUS = { apply: ['접수', '처리중', '완료', '반려'], qna: ['답변대기', '답변완료'] };
  const stTag = (s) => `<span class="tag tag-${{ 접수: 'wait', 답변대기: 'wait', 처리중: 'info', 완료: 'ok', 답변완료: 'ok', 반려: 'no' }[s] || 'info3'}">${esc(s)}</span>`;
  let boardFilter = {};

  async function viewBoard(s) {
    const apply = s.kind === 'apply';
    const list = await A.listPosts(s.id);
    const f = boardFilter[s.id] || '전체';
    const shown = f === '전체' ? list : list.filter((q) => q.status === f);
    const verb = apply ? '신청하기' : '질문하기';
    main.innerHTML = `
      ${crumbs({ t: s.title })}
      <div class="page-head"><div><div class="page-icon">${esc(s.icon)}</div><h1>${esc(s.title)}</h1></div>
        ${A.me ? `<a class="btn primary" href="#/qnew/${encodeURIComponent(s.slug)}">＋ ${verb}</a>` : `<button class="btn primary" data-act="login">로그인 후 ${verb}</button>`}</div>
      ${s.description ? `<div class="md">${renderMarkdown(':::callout 💡\n' + s.description + '\n:::')}</div>` : ''}
      ${apply && A.me && !isCouncil() ? '<p class="muted small">🔒 내가 쓴 신청만 표시됩니다.</p>' : ''}
      ${apply && !A.me ? '<p class="muted small">🔒 신청 내역은 로그인한 본인과 총학생회만 볼 수 있습니다.</p>' : ''}
      ${isCouncil() ? `<div class="tabs">${['전체', ...STATUS[s.kind]].map((st) => `<button class="${st === f ? 'on' : ''}" data-st="${st}">${st} <b>${st === '전체' ? list.length : list.filter((q) => q.status === st).length}</b></button>`).join('')}</div>` : ''}
      ${shown.length ? `<ul class="list">${shown.map((q) => `
        <li><a href="#/q/${q.id}">
          ${stTag(q.status)}
          <span class="cat">${esc(q.category)}</span>
          <span class="t">${q.is_secret && !apply ? '🔒 ' : ''}${esc(q.title)}</span>
          <span class="meta">${esc(q.author_label || '')} · ${fmt(q.created_at)}${q.answer_label ? ' · 💬 답변' : ''}</span>
        </a></li>`).join('')}</ul>` : `<div class="empty"><p>${A.me || !apply ? '아직 글이 없습니다.' : '로그인하면 내 신청 내역을 볼 수 있습니다.'}</p></div>`}`;
    $$('[data-st]', main).forEach((b) => (b.onclick = () => { boardFilter[s.id] = b.dataset.st; viewBoard(s); }));
  }

  async function viewPost(id) {
    const q = await A.getPost(id);
    if (!q) return denied('글이 없거나 볼 권한이 없습니다. (신청·비밀글은 본인과 총학생회만 볼 수 있어요)');
    const s = sections.find((x) => x.id === q.section_id);
    const mine = A.me && q.author_id === A.me.id;
    const editable = (mine && ['접수', '답변대기'].includes(q.status)) || isCouncil();
    const fields = Object.entries(q.fields || {}).filter(([, v]) => v);
    main.innerHTML = `
      ${crumbs(...(s ? [{ t: s.title, href: `#/s/${encodeURIComponent(s.slug)}` }] : []), { t: q.title })}
      <article class="doc">
        <div class="page-head"><h1>${q.is_secret && q.board === 'qna' ? '🔒 ' : ''}${esc(q.title)}</h1>
          <div class="row">${editable && (mine || isCouncil()) ? `<a class="btn ghost small" href="#/qedit/${q.id}">✏️ 수정</a>` : ''}${(mine && ['접수', '답변대기'].includes(q.status)) || isCouncil() ? '<button class="btn danger small" id="qdel">삭제</button>' : ''}</div></div>
        <div class="doc-meta">${stTag(q.status)}<span class="cat">${esc(q.category)}</span><span>${esc(q.author_label || '')} · ${fmt(q.created_at)}</span>
          ${q.author_sid && isCouncil() ? `<span>학번 <span class="mono">${esc(q.author_sid)}</span></span>` : ''}
          ${q.board === 'apply' ? '<span>🔒 본인·총학생회만 열람</span>' : q.is_secret ? '<span>🔒 비밀글</span>' : ''}</div>
        ${fields.length ? `<div class="table-wrap"><table class="kv">${fields.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(String(v).replace('T', ' '))}</td></tr>`).join('')}</table></div>` : ''}
        ${q.content ? `<div class="md">${renderMarkdown(q.content)}</div>` : ''}
        <div id="atts"></div>
        ${q.answer ? `<div class="answer"><div class="answer-head">💬 총학생회 답변 <span class="muted small">${esc(q.answer_label || '')} · ${fmt(q.answered_at)}</span></div><div class="md">${renderMarkdown(q.answer)}</div></div>` : ''}
        ${isCouncil() ? `
          <form class="handle" id="hf">
            <div class="answer-head">🛠️ 총학생회 처리 <span class="muted small">(총학생회 등급에게만 보임)</span></div>
            <label>처리 상태<select name="status">${STATUS[q.board].map((st) => `<option ${st === q.status ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
            <label>${q.board === 'qna' ? '답변' : '처리 메모 (신청자에게 보임)'}<textarea name="answer" rows="4" placeholder="${q.board === 'qna' ? '답변을 입력하면 상태가 자동으로 답변완료가 됩니다.' : '예) 12/19 12:00 예식장으로 화환 발송 예정입니다.'}">${esc(q.answer || '')}</textarea></label>
            <div class="row end"><button class="btn primary">저장</button></div>
          </form>` : ''}
      </article>`;
    renderAttachments('q' + q.id, $('#atts'), !!(mine && ['접수', '답변대기'].includes(q.status)) || isCouncil());
    const del = $('#qdel');
    if (del) del.onclick = () => guard(async () => {
      if (!confirm('이 글을 삭제할까요? 되돌릴 수 없습니다.')) return;
      await A.deletePost(q.id); toast('삭제했습니다.'); location.hash = s ? `#/s/${s.slug}` : '#/';
    });
    const hf = $('#hf');
    if (hf) hf.onsubmit = (e) => { e.preventDefault(); guard(async () => {
      await A.handlePost(q.id, hf.status.value, hf.answer.value.trim()); toast('처리 내용을 저장했습니다.'); viewPost(q.id);
    }); };
  }

  async function viewPostForm({ id, sectionSlug }) {
    if (!A.me) return denied('로그인이 필요합니다.');
    let q, s;
    if (id) { q = await A.getPost(id); if (!q) return denied(); s = sections.find((x) => x.id === q.section_id); }
    else { s = sections.find((x) => x.slug === sectionSlug); if (!s) return denied(); q = { section_id: s.id, board: s.kind, category: s.kind === 'apply' ? '결혼 축하 화환' : QNA_CATS[0], title: '', content: '', fields: {}, is_secret: false }; }
    const apply = q.board === 'apply';
    main.innerHTML = `
      ${crumbs({ t: s.title, href: `#/s/${encodeURIComponent(s.slug)}` }, { t: id ? '수정' : apply ? '신청하기' : '질문하기' })}
      <form class="editor form post-form" id="pf">
        <h2>${apply ? '📝 신청서' : '💬 질문하기'}</h2>
        <label>${apply ? '신청 종류' : '분류'}<select name="category">${(apply ? Object.keys(APPLY_FORMS) : QNA_CATS).map((c) => `<option ${c === q.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <div id="guide"></div>
        ${apply ? '<div id="fbox" class="grid2"></div>' : `<label>제목<input name="title" value="${esc(q.title)}" required maxlength="80"></label>`}
        <label>${apply ? '요청 사항 (선택)' : '내용'}<textarea name="content" rows="7" ${apply ? '' : 'required'} placeholder="${apply ? '추가로 전할 내용을 적어 주세요.' : '궁금한 점을 적어 주세요.'}">${esc(q.content)}</textarea></label>
        ${apply ? '<p class="muted small">🔒 신청서는 본인과 총학생회만 볼 수 있습니다. 학번은 처리 확인용으로 총학생회에만 보입니다.</p>' : `<label class="chk"><input type="checkbox" name="secret" ${q.is_secret ? 'checked' : ''}> 🔒 비밀글 (본인과 총학생회만 보기)</label>`}
        <label>첨부파일 ${apply ? '(청첩장·부고장 등)' : '(선택)'}<input type="file" name="files" multiple></label>
        <p class="err" id="perr"></p>
        <div class="row end"><a class="btn ghost" href="${id ? `#/q/${id}` : `#/s/${encodeURIComponent(s.slug)}`}">취소</a><button class="btn primary">${id ? '저장' : apply ? '신청하기' : '등록'}</button></div>
      </form>`;
    const f = $('#pf');
    const drawFields = () => {
      if (!apply) return;
      const form = APPLY_FORMS[f.category.value];
      $('#fbox').innerHTML = form.fields.map((k) => `<label>${esc(k)}${FIELD_INPUT(k, q.fields[k])}</label>`).join('');
      $('#guide').innerHTML = form.note || form.guide ? `<div class="callout"><div class="callout-icon">ℹ️</div><div class="callout-body">${esc(form.note)} ${form.guide && sections.some((x) => x.slug === form.guide) ? `<a href="#/s/${form.guide}" target="_blank">안내 보기</a>` : ''}</div></div>` : '';
    };
    f.category.onchange = drawFields; drawFields();
    f.onsubmit = (e) => { e.preventDefault(); guard(async () => {
      const fields = {};
      $$('[name^="f:"]', f).forEach((el) => { if (el.value.trim()) fields[el.name.slice(2)] = el.value.trim(); });
      if (apply && !fields['연락처']) { $('#perr').textContent = '연락처를 입력해 주세요.'; return; }
      const title = apply ? `[${f.category.value}] ${A.me.name}` : f.title.value.trim();
      const saved = await A.savePost({ id: q.id, section_id: q.section_id, board: q.board, category: f.category.value, title, content: f.content.value, fields, is_secret: apply ? true : f.secret.checked });
      for (const file of f.files.files) {
        if (file.size > 50 * 1048576) { toast(`${file.name}: 50MB를 넘습니다.`, true); continue; }
        await A.uploadAttachment('q' + saved.id, file);
      }
      toast(id ? '수정했습니다.' : apply ? '신청이 접수되었습니다.' : '질문을 등록했습니다.');
      location.hash = `#/q/${saved.id}`;
    }); };
  }

  /* ---------- 엑셀 출납부 → 글 자동 작성 ---------- */
  async function openLedgerImport(sec) {
    const d = dialog(`
      <form class="form wide" id="lf">
        <h2>📊 엑셀 출납부 올리기</h2>
        <p class="muted small">"월간 수입"·"월간 지출" 표(날짜 | 항목 | 금액)가 있는 회계 출납부 엑셀을 고르면 출납부 글을 자동으로 만들고, 원본 엑셀은 첨부파일로 함께 올립니다.</p>
        <label>엑셀 파일 (.xlsx)<input type="file" name="file" accept=".xlsx,.xls" required></label>
        <div id="lbody"></div>
        <p class="err" id="lerr"></p>
        <div class="row end"><button type="button" class="btn ghost" data-act="close">취소</button><button class="btn primary" id="lsave" disabled>출납부 글 만들기</button></div>
      </form>`);
    const f = $('#lf', d); let sheets = [], file = null;
    const pagesNow = (await A.listAllPages()).filter((p) => p.section_id === sec.id);
    const findPage = (title) => pagesNow.find((p) => p.title.replace(/\s+/g, '') === title.replace(/\s+/g, ''));

    async function prevBalanceFor(L) {
      const py = L.m === 1 ? L.y - 1 : L.y, pm = L.m === 1 ? 12 : L.m - 1;
      const prev = findPage(`${py}년 ${pm}월 회계 출납부`) || findPage(`${py}년 ${String(pm).padStart(2, '0')}월 회계 출납부`);
      if (!prev) return { v: null, from: null };
      const pg = await A.getPage(String(prev.id));
      return { v: ledgerBalanceFrom(pg && pg.content), from: prev.title };
    }
    async function draw(idx) {
      const L = sheets[idx];
      if (!L.y) { $('#lbody', d).innerHTML = `<p class="warn">시트 이름이나 날짜에서 연·월을 찾지 못했습니다.</p>`; return; }
      const pb = await prevBalanceFor(L);
      const title = ledgerTitle(L), exist = findPage(title);
      const last = new Date(L.y, L.m, 0).getDate();
      $('#lbody', d).innerHTML = `
        ${sheets.length > 1 ? `<label>시트 선택<select id="lsheet">${sheets.map((s, i) => `<option value="${i}" ${i === idx ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
        <div class="ledger-sum">
          <div><span>제목</span><b>${esc(title)}</b></div>
          <div><span>수입</span><b>${L.income.length}건 · ${ledgerWon(L.totalIncome)}</b></div>
          <div><span>지출</span><b>${L.expense.length}건 · ${ledgerWon(L.totalExpense)}</b></div>
        </div>
        <div class="row wrap">
          <label style="flex:1">전월 잔액 <small>${pb.from ? `(${esc(pb.from)}에서 자동)` : '(이전 달 출납부가 없어 직접 입력)'}</small><input name="prev" inputmode="numeric" value="${pb.v != null ? pb.v.toLocaleString('ko-KR') : ''}" placeholder="예) 11,247,410"></label>
          <label style="flex:1">이번 달 잔액<input id="lbal" disabled></label>
        </div>
        <label>회계 운영기간<input name="period" value="${L.y}년 ${L.m}월 1일 ~ ${L.m}월 ${last}일"></label>
        <label>공개 범위<select name="vis">${visOptions(sec.visibility)}</select></label>
        ${exist ? `<p class="warn small">⚠️ 이미 "${esc(exist.title)}" 글이 있습니다. 만들면 그 글의 내용을 새 엑셀 내용으로 <b>덮어씁니다</b>(첨부파일은 추가).</p>` : ''}
        <details><summary class="small">미리보기</summary><div class="md preview-box" id="lpv"></div></details>`;
      const upd = () => {
        const prev = ledgerNum(f.prev.value);
        $('#lbal', d).value = prev == null ? '전월 잔액을 넣으면 계산됩니다' : ledgerWon(prev + L.totalIncome - L.totalExpense);
        $('#lpv', d).innerHTML = renderMarkdown(ledgerMarkdown(L, { prevBalance: prev, period: f.period.value, fileName: file.name }));
      };
      f.prev.oninput = upd; f.period.oninput = upd; upd();
      const sel = $('#lsheet', d); if (sel) sel.onchange = () => draw(+sel.value);
      $('#lsave', d).disabled = false;
      $('#lsave', d).onclick = (e) => { e.preventDefault(); guard(async () => {
        const prev = ledgerNum(f.prev.value);
        if (prev == null && !confirm('전월 잔액이 비어 있어 이번 달 잔액이 표시되지 않습니다. 그대로 만들까요?')) return;
        $('#lsave', d).disabled = true; $('#lsave', d).textContent = '만드는 중…';
        const content = ledgerMarkdown(L, { prevBalance: prev, period: f.period.value, fileName: file.name });
        let base = { section_id: sec.id, title, icon: '🧾', content, visibility: +f.vis.value, pinned: false, sort: 0 };
        if (exist) base = { ...(await A.getPage(String(exist.id))), ...base, id: exist.id };
        const saved = await A.savePage(base);
        await A.uploadAttachment(saved.id, file);
        d.close(); toast(`${title}을(를) 만들었습니다.`); location.hash = `#/p/${saved.id}`;
      }); };
    }
    f.file.onchange = () => guard(async () => {
      $('#lerr', d).textContent = ''; $('#lsave', d).disabled = true;
      file = f.file.files[0]; if (!file) return;
      try { sheets = parseLedgerWorkbook(await file.arrayBuffer()); }
      catch (e) { sheets = []; }
      if (!sheets.length) { $('#lbody', d).innerHTML = ''; $('#lerr', d).textContent = '"날짜 | 항목 | 금액" 머리글이 있는 표를 찾지 못했습니다. 출납부 양식 엑셀인지 확인해 주세요.'; return; }
      draw(0);
    });
  }
  const ledgerNum = (s) => { const t = String(s || '').replace(/[₩원,\s]/g, ''); return /^-?\d+$/.test(t) ? +t : null; };

  /* ---------- 첨부파일 ---------- */
  const fsize = (n) => (n == null ? '' : n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
  const ficon = (n) => (/\.(xlsx?|csv)$/i.test(n) ? '📊' : /\.pdf$/i.test(n) ? '📕' : /\.(hwpx?|docx?)$/i.test(n) ? '📄' : /\.(pptx?)$/i.test(n) ? '📙' : /\.(png|jpe?g|gif|webp)$/i.test(n) ? '🖼️' : '📎');
  async function renderAttachments(pageId, box, editable) {
    if (!box) return;
    const list = await A.listAttachments(pageId).catch(() => []);
    if (!list.length && !editable) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <div class="atts">
        <div class="atts-head">📎 첨부파일 <span class="muted small">${list.length}개</span></div>
        ${list.map((a, i) => `<div class="att"><button type="button" class="att-dl" data-i="${i}">${ficon(a.name)} ${esc(a.name)}</button><span class="muted small">${fsize(a.size)}</span>${editable ? `<button type="button" class="btn danger small" data-rm="${i}">삭제</button>` : ''}</div>`).join('')}
        ${editable ? `<label class="btn ghost small upl">＋ 파일 올리기<input type="file" multiple hidden></label><span class="muted small"> 엑셀·PDF·한글 등 (50MB 이하) · 이 글을 볼 수 있는 사람만 내려받을 수 있습니다.</span>` : ''}
      </div>`;
    $$('[data-i]', box).forEach((b) => (b.onclick = () => guard(async () => {
      const url = await A.attachmentUrl(list[+b.dataset.i]);
      const a = document.createElement('a'); a.href = url; a.download = list[+b.dataset.i].name; a.target = '_blank'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
    })));
    $$('[data-rm]', box).forEach((b) => (b.onclick = () => guard(async () => {
      const f = list[+b.dataset.rm];
      if (!confirm(`"${f.name}" 파일을 삭제할까요?`)) return;
      await A.deleteAttachment(f.path); toast('삭제했습니다.'); renderAttachments(pageId, box, editable);
    })));
    const inp = $('input[type=file]', box);
    if (inp) inp.onchange = () => guard(async () => {
      for (const f of inp.files) {
        if (f.size > 50 * 1048576) { toast(`${f.name}: 50MB를 넘습니다.`, true); continue; }
        await A.uploadAttachment(pageId, f);
      }
      toast('업로드했습니다.'); renderAttachments(pageId, box, editable);
    });
  }

  /* ---------- 편집기 ---------- */
  const SNIP = {
    h2: ['## ', '제목'], h3: ['### ', '소제목'], b: ['**', '굵게', '**'], ul: ['- ', '항목'], ol: ['1. ', '항목'],
    callout: ['\n:::callout 💡\n', '강조할 내용', '\n:::\n'],
    toggle: ['\n:::toggle 펼쳐볼 제목\n', '숨겨둘 내용', '\n:::\n'],
    note: ['\n:::note\n', '**[관련 자료]** 내용', '\n:::\n'],
    table: ['\n| 항목 | 담당 | 비고 |\n|---|---|---|\n| ', '내용', ' | | |\n'],
    att: ['\n| 이름 | 전공 | 1차 |\n|---|---|---|\n| 홍길동 | 컴퓨터교육 | ', '참석', ' |\n'],
    hr: ['\n---\n', ''], link: ['[', '링크 글자', '](https://)'],
  };
  async function viewEditor({ id, sectionSlug }) {
    if (!canEdit()) return denied('글 작성·수정 권한이 없습니다. 회장·부회장에게 수정 권한을 요청하세요.');
    let p;
    if (id) { p = await A.getPage(id); if (!p) return denied(); }
    else {
      const s = sections.find((x) => x.slug === sectionSlug) || sections[0];
      p = { section_id: s.id, title: '', icon: '📄', content: '', visibility: s.visibility, pinned: false };
    }
    main.innerHTML = `
      ${crumbs({ t: id ? '글 편집' : '새 글' })}
      <form class="editor" id="ed">
        <div class="row">
          <input name="icon" class="icon-in" value="${esc(p.icon)}" maxlength="4" title="아이콘(이모지)">
          <input name="title" class="title-in" value="${esc(p.title)}" placeholder="제목" required>
        </div>
        <div class="row wrap">
          <label>탭<select name="section_id">${sections.filter((s) => s.visibility <= lvl()).map((s) => `<option value="${s.id}" ${s.id === p.section_id ? 'selected' : ''}>${esc(s.icon)} ${esc(s.title)}</option>`).join('')}</select></label>
          <label>공개 범위<select name="visibility">${visOptions(p.visibility)}</select></label>
          <label class="chk"><input type="checkbox" name="pinned" ${p.pinned ? 'checked' : ''}> 📌 상단 고정</label>
        </div>
        <p class="warn small" id="viswarn"></p>
        <div class="toolbar">${[['h2', '제목'], ['h3', '소제목'], ['b', '굵게'], ['ul', '• 목록'], ['ol', '1. 목록'], ['callout', '💡 콜아웃'], ['toggle', '▶ 토글'], ['note', '📎 메모'], ['table', '표'], ['att', '참석 표'], ['link', '링크'], ['hr', '구분선']]
          .map(([k, t]) => `<button type="button" data-snip="${k}">${t}</button>`).join('')}
          <label class="tb-btn">🖼 이미지<input type="file" accept="image/*" id="imgin" hidden></label>
          <select id="tpl"><option value="">📋 양식 넣기…</option>${Object.keys(TEMPLATES).map((k) => `<option>${k}</option>`).join('')}</select>
          <span class="spacer"></span><button type="button" id="tgl">미리보기 ⇄</button></div>
        <div class="split" id="split">
          <textarea name="content" spellcheck="false" placeholder="여기에 내용을 작성하세요. 노션에서 복사한 내용을 붙여넣어도 됩니다.">${esc(p.content)}</textarea>
          <div class="md preview" id="pv"></div>
        </div>
        <div class="row end">
          ${id ? '<button type="button" class="btn danger" id="del">삭제</button><span class="spacer"></span>' : ''}
          <a class="btn ghost" href="${id ? `#/p/${id}` : '#/'}">취소</a>
          <button class="btn primary">저장</button>
        </div>
      </form>
      ${id ? '<div id="eatts" class="editor"></div>' : '<p class="muted small center">📎 첨부파일(엑셀·PDF 등)은 글을 한 번 저장한 뒤 올릴 수 있습니다.</p>'}
      <details class="help"><summary>작성 도움말</summary><div class="md">${renderMarkdown(HELP)}</div></details>`;
    const f = $('#ed'), ta = f.content, pv = $('#pv');
    const draw = () => { pv.innerHTML = renderMarkdown(ta.value); };
    const warn = () => {
      const s = sections.find((x) => x.id === +f.section_id.value);
      $('#viswarn').textContent = s && s.visibility > +f.visibility.value ? `※ 이 탭이 "${A.VIS[s.visibility].label}"이라 실제로는 ${A.VIS[s.visibility].label}로 보입니다.` : '';
    };
    ta.oninput = draw; f.section_id.onchange = warn; f.visibility.onchange = warn; draw(); warn();
    $('#tgl').onclick = () => $('#split').classList.toggle('show-pv');
    $$('[data-snip]', f).forEach((b) => (b.onclick = () => {
      const [pre, mid, post = ''] = SNIP[b.dataset.snip];
      const a = ta.selectionStart, z = ta.selectionEnd, sel = ta.value.slice(a, z) || mid;
      ta.setRangeText(pre + sel + post, a, z, 'end'); ta.focus(); draw();
    }));
    const insert = (txt) => { ta.setRangeText(txt, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); draw(); };
    $('#imgin').onchange = (e) => guard(async () => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 10 * 1048576) return toast('이미지는 10MB 이하만 올릴 수 있습니다.', true);
      toast('이미지 올리는 중…');
      const url = await A.uploadImage(f);
      insert(`\n![${f.name.replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '')}](${url})\n`); e.target.value = '';
    });
    $('#tpl').onchange = (e) => guard(async () => {
      const k = e.target.value; e.target.value = ''; if (!k) return;
      if (ta.value.trim() && !confirm(`"${k}" 양식을 커서 위치에 넣을까요?`)) return;
      insert(await TEMPLATES[k]());
    });
    if (id) renderAttachments(p.id, $('#eatts'), true);
    f.onsubmit = (e) => { e.preventDefault(); guard(async () => {
      const saved = await A.savePage({ id: p.id, section_id: +f.section_id.value, title: f.title.value.trim(), icon: f.icon.value.trim() || '📄', content: ta.value, visibility: +f.visibility.value, pinned: f.pinned.checked, sort: p.sort || 0 });
      toast('저장되었습니다.'); location.hash = `#/p/${saved.id}`;
    }); };
    if (id) $('#del').onclick = () => guard(async () => {
      if (!confirm(`"${p.title}" 글을 삭제할까요? 되돌릴 수 없습니다.`)) return;
      const s = sections.find((x) => x.id === p.section_id);
      await A.deletePage(p.id); toast('삭제되었습니다.'); location.hash = s ? `#/s/${s.slug}` : '#/';
    });
  }
  const HELP = `
- **콜아웃**: \`:::callout 💡\` 줄 다음에 내용, 마지막 줄에 \`:::\`
- **토글**: \`:::toggle 제목\` … \`:::\` (안에 콜아웃·목록도 넣을 수 있음)
- **표**: \`| 이름 | 전공 |\` 형식. 칸에 **참석 / 불참 / 납부 / 미납 / O / X** 라고 쓰면 색 배지로 바뀝니다.
- **다른 페이지 링크**: \`[공지사항](#/s/notice)\` 처럼 주소창의 \`#/...\` 부분을 붙여넣으세요.
- **공개 범위**: 탭과 글 중 더 비공개인 쪽이 적용됩니다.`;

  /* ---------- 양식(템플릿) ---------- */
  // 가장 최근 "참석 여부" 글의 표에서 전공대표 명단을 가져와 투표·참석 표를 만듦
  async function repRows() {
    try {
      const all = (await A.listAllPages()).filter((p) => /참석\s*여부/.test(p.title)).sort((a, b) => String(b.created_at).localeCompare(a.created_at));
      if (!all.length) return [];
      const pg = await A.getPage(String(all[0].id));
      return pg.content.split('\n').filter((l) => /^\|/.test(l)).slice(2)
        .map((l) => l.split('|').map((c) => c.trim())).filter((c) => c[1]).map((c) => [c[1], c[2] || '']);
    } catch (e) { return []; }
  }
  const voteTable = (rows, col) => `| 이름 | 전공 | ${col} |\n|---|---|---|\n` + (rows.length ? rows : [['', ''], ['', '']]).map(([n, m]) => `| ${n} | ${m} | |`).join('\n') + '\n';
  const TEMPLATES = {
    '회의록 (전공대표협의회)': async () => `:::callout 💡
**핵심 요약**

1. 일시: 2026년 월 일() 22:00-
2. 장소: 온라인(Zoom)
3. 회의 순서: 성원보고 및 개회선언 ☞ 보고안건 ☞ 심의안건 ☞ 폐회 및 산회

**보고 안건**

| 안건 | 담당 | 비고 |
|---|---|---|
| 1.  | | |
| 2.  | | |

**심의 안건**

| 안건 | 담당 | 비고 |
|---|---|---|
| 1.  | | |

**기타 안건** — 없음
:::

---

:::callout 🧑‍💼
**총학생회장** 전공대표 명 중 명 참석, 총학임원 명 중 명 참석하였으므로 제회 전공대표협의회 개의를 선포합니다.
:::

---

## 보고 안건

### 1.

-

### 2.

-

---

## 심의 안건

### 1.

:::callout 🧑‍💼
**총학생회장** 첫 번째 안건으로  심의를 상정합니다.
:::

:::callout 🧑‍💼
**총학생회장**
:::

---

:::callout 🧑‍💼
**총학생회장** 이상 제회 전공대표협의회를 마치겠습니다. 늦은 시간 회의에 참석하여 적극적으로 임해주셔서 감사드립니다.
:::

:::callout ⏰
**폐회시간**
:::

:::callout ✍️
**기록자**
:::

---

## 결정 사항

### 1.

${voteTable(await repRows(), '투표')}
<p class="muted">투표 칸에 찬성 / 반대 / 기권 / 불참 을 입력하세요.</p>

### 참석 여부

- 참석 여부 표는 "참석 여부" 글에 회차 열을 채워 주세요.
`,
    '출납부 (월별)': async () => `:::callout 💡
**회계 운영기간**
:::

## 월간 출납내역

| 날짜 | 월간 수입 | 월간 지출 | 잔액 | 비고 |
|---|---:|---:|---:|---|
| | | | | |

## 월간 수입

| 날짜 | 항목 | 금액 |
|---|---|---:|
| | | |
| | | |

## 월간 지출

| 날짜 | 항목 | 금액 | 비고 |
|---|---|---:|---|
| | | | |
| | | | |

:::note
**[관련 자료]** 월별 출납부 엑셀 — 아래 첨부파일 참고
:::
`,
    '투표 표 (전공대표 명단)': async () => '\n' + voteTable(await repRows(), '투표'),
    '참석 여부 표 (전공대표 명단)': async () => '\n' + `| 이름 | 전공 | 1차 | 2차 | 3차 | 4차 | 5차 | 6차 |\n|---|---|---|---|---|---|---|---|\n` + ((await repRows()).length ? await repRows() : [['', '']]).map(([n, m]) => `| ${n} | ${m} | | | | | | |`).join('\n') + '\n',
    '제휴 혜택 표': async () => `
| 업체 | 담당자 | 속성 | 시작 일자 | 종료 일자 | 신청 방식 | 신청 주기 | 안내 링크 |
|---|---|---|---|---|---|---|---|
| | | 진행중 | | | 개별 | 상시 | |
`,
  };

  /* ---------- 사이트 설정 (관리자) ---------- */
  async function viewSettings(src) {
    if (!A.me || !A.me.is_admin) return denied('사이트 설정은 관리자(회장·부회장)만 바꿀 수 있습니다.');
    const v = { ...(src || S) };
    main.innerHTML = `
      ${crumbs({ t: '사이트 설정' })}
      <div class="page-head"><h1>🏷️ 사이트 설정</h1></div>
      <p class="muted">학생회 기수·이름이 바뀌면 여기서만 고치면 됩니다. 사이트 상단, 홈 제목, 브라우저 탭 이름, 하단 문구에 바로 반영됩니다. (탭 그룹 이름은 <a href="#/tabs">탭 관리</a>에서 바꿉니다.)</p>
      <form class="card form settings" id="fs">
        <div class="grid2">
          <label>학생회 정식 이름<input name="council_name" value="${esc(v.council_name)}" required placeholder="예) 고려대학교 교육대학원 제64대 총학생회"></label>
          <label>학생회 애칭(선본 이름)<input name="nickname" value="${esc(v.nickname)}" placeholder="예) 고유 (없으면 비워두기)"></label>
          <label>상단 로고 글자<input name="brand_mark" value="${esc(v.brand_mark)}" placeholder="예) GO:You"></label>
          <label>슬로건<input name="slogan" value="${esc(v.slogan)}" placeholder="예) Learn Boldly, Lead Meaningfully"></label>
          <label>대표 색<span class="row"><input type="color" name="primary_color" value="${esc(v.primary_color)}"><span class="muted small">상단 바·버튼</span></span></label>
          <label>포인트 색<span class="row"><input type="color" name="accent_color" value="${esc(v.accent_color)}"><span class="muted small">로고 글자·강조선</span></span></label>
        </div>
        <div class="field"><b>홈 배너 이미지</b>
          <div class="banner-box">${v.banner_url ? `<img id="bimg" src="${esc(v.banner_url)}" alt="">` : '<div class="muted small" id="bimg">배너 없음</div>'}</div>
          <span class="row wrap"><label class="btn ghost small upl">이미지 바꾸기<input type="file" accept="image/*" id="bfile" hidden></label>
          <button type="button" class="btn ghost small" id="bdef">기본 배너로</button>
          <label class="chk"><input type="checkbox" name="show_banner" ${v.show_banner ? 'checked' : ''}> 홈에 배너 표시</label></span>
          <span class="muted small">가로로 긴 이미지(약 2000×800px)를 권장합니다.</span>
        </div>
        <label>홈 안내 문구 <small>(선택 · 홈 제목 아래 표시, 편집기와 같은 문법)</small><textarea name="home_intro" rows="3" placeholder=":::callout 📢&#10;2학기 학생회비 납부 기간입니다.&#10;:::">${esc(v.home_intro)}</textarea></label>
        <label>하단 추가 문구 <small>(선택 · 예: 카카오톡 채널, 학생회실 위치)</small><input name="footer_note" value="${esc(v.footer_note)}"></label>
        <label class="chk"><input type="checkbox" name="beta" ${v.beta ? 'checked' : ''}> 상단에 <b>BETA</b> 표시 · 하단에 "오류·건의는 Q&A 게시판" 안내</label>
        <div class="preview-name">미리보기 — 상단: <b id="pv1"></b> · 홈 제목: <b id="pv2"></b></div>
        <div class="row end"><button type="button" class="btn ghost" id="reset">처음 값으로</button><button class="btn primary">저장</button></div>
      </form>
      <div class="card"><h3>💾 백업</h3><p class="muted small">무료 플랜은 자동 백업이 없습니다. 한 달에 한 번 전체 글·게시판·설정·회원 목록을 파일로 내려받아 보관하세요. (첨부파일은 포함되지 않음)</p>
        <button class="btn ghost" id="bkp">전체 백업 다운로드 (.json)</button></div>`;
    const f = $('#fs');
    const collect = () => ({
      council_name: f.council_name.value.trim(), nickname: f.nickname.value.trim(), brand_mark: f.brand_mark.value.trim(),
      slogan: f.slogan.value.trim(), primary_color: f.primary_color.value, accent_color: f.accent_color.value,
      banner_url: v.banner_url, show_banner: f.show_banner.checked, beta: f.beta.checked, home_intro: f.home_intro.value, footer_note: f.footer_note.value.trim(),
    });
    const pv = () => { const c = collect(); $('#pv1').textContent = `${c.brand_mark || c.nickname} ${c.council_name}`; $('#pv2').textContent = c.council_name + (c.nickname ? ` “${c.nickname}”` : ''); };
    f.oninput = pv; pv();
    const setBanner = (url) => { v.banner_url = url; $('.banner-box').innerHTML = url ? `<img src="${esc(url)}" alt="">` : '<div class="muted small">배너 없음</div>'; };
    $('#bfile').onchange = (e) => guard(async () => { const file = e.target.files[0]; if (!file) return; toast('배너 올리는 중…'); setBanner(await A.uploadImage(file)); toast('배너를 올렸습니다. 저장을 눌러 적용하세요.'); });
    $('#bdef').onclick = () => setBanner(DEFAULTS.banner_url);
    $('#bkp').onclick = () => guard(async () => {
      const data = await A.exportAll();
      const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `총학생회_백업_${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove();
      toast(`백업 완료 — 글 ${data.pages.length}개, 게시판 ${data.posts.length}개`);
    });
    $('#reset').onclick = () => { if (confirm('처음 값(제63대 고유)으로 되돌릴까요? 저장해야 적용됩니다.')) { viewSettings(DEFAULTS); } };
    f.onsubmit = (e) => { e.preventDefault(); guard(async () => {
      const data = collect(); await A.saveSettings(data);
      S = { ...DEFAULTS, ...data }; applySettings(); toast('사이트 설정을 저장했습니다.');
    }); };
  }

  /* ---------- 탭 관리 ---------- */
  async function viewTabs() {
    if (!canManageSections()) return denied('탭 관리는 관리자 또는 수정 권한이 있는 총학생회 회원만 할 수 있습니다.');
    const groups = [...new Set(sections.map((s) => s.group_name))];
    const row = (s) => `
      <tr data-id="${s.id || ''}">
        <td><input name="icon" value="${esc(s.icon)}" class="icon-in sm"></td>
        <td><input name="title" value="${esc(s.title)}" required></td>
        <td><input name="group_name" value="${esc(s.group_name)}" list="grp"></td>
        <td><select name="kind"><option value="board" ${s.kind === 'board' ? 'selected' : ''}>게시판</option><option value="page" ${s.kind === 'page' ? 'selected' : ''}>단일 페이지</option></select></td>
        <td><select name="visibility">${visOptions(s.visibility)}</select></td>
        <td><input name="sort" type="number" value="${s.sort}" class="num"></td>
        <td><input name="description" value="${esc(s.description || '')}" placeholder="탭 위 안내 문구(선택)"></td>
        <td class="nowrap"><button class="btn primary small" data-save>저장</button> ${s.id ? '<button class="btn danger small" data-del>삭제</button>' : ''}</td>
      </tr>`;
    main.innerHTML = `
      ${crumbs({ t: '탭 관리' })}
      <div class="page-head"><h1>⚙️ 탭 관리</h1></div>
      <p class="muted">탭마다 공개 범위를 정할 수 있습니다. <b>일부 공개</b> 탭은 전공대표 이상, <b>비공개</b> 탭은 총학생회에게만 보이며 그 외 사람에게는 탭 자체가 나타나지 않습니다. 그룹 이름이 같은 탭끼리 홈 화면에서 한 칸에 묶입니다. 그룹 이름에 <code>{학생회}</code>라고 쓰면 사이트 설정의 학생회 이름으로 자동으로 바뀝니다.</p>
      <datalist id="grp">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      <div class="table-wrap"><table class="grid"><thead><tr><th>아이콘</th><th>탭 이름</th><th>그룹</th><th>형태</th><th>공개 범위</th><th>순서</th><th>안내 문구</th><th></th></tr></thead>
      <tbody>${sections.map(row).join('')}${row({ icon: '📄', title: '', group_name: groups[0] || '', kind: 'board', visibility: 0, sort: (sections.at(-1)?.sort || 0) + 10 })}</tbody></table></div>
      <p class="muted small">마지막 줄에 입력하고 저장하면 새 탭이 만들어집니다. 탭을 삭제하면 그 안의 글도 모두 삭제됩니다.</p>`;
    $$('tr[data-id]', main).forEach((tr) => {
      const val = (n) => $(`[name=${n}]`, tr).value;
      $('[data-save]', tr).onclick = () => guard(async () => {
        if (!val('title').trim()) return toast('탭 이름을 입력하세요.', true);
        await A.saveSection({ id: +tr.dataset.id || undefined, slug: 't-' + Date.now().toString(36), icon: val('icon') || '📄', title: val('title').trim(), group_name: val('group_name').trim() || '기타', kind: val('kind'), visibility: +val('visibility'), sort: +val('sort'), description: val('description').trim() });
        toast('저장되었습니다.'); await refresh();
      });
      const del = $('[data-del]', tr);
      if (del) del.onclick = () => guard(async () => {
        if (!confirm(`"${val('title')}" 탭과 그 안의 모든 글을 삭제할까요? 되돌릴 수 없습니다.`)) return;
        await A.deleteSection(+tr.dataset.id); toast('삭제되었습니다.'); await refresh();
      });
    });
  }

  /* ---------- 회원 관리 (관리자) ---------- */
  let adminFilter = 'pending';
  async function viewAdmin() {
    if (!A.me || !A.me.is_admin) return denied('회원 관리는 관리자(회장·부회장)만 할 수 있습니다.');
    const all = await A.listMembers();
    const pend = all.filter((m) => !m.approved);
    const list = adminFilter === 'pending' ? pend : adminFilter === 'staff' ? all.filter((m) => m.access_level > 0) : all;
    main.innerHTML = `
      ${crumbs({ t: '회원 관리' })}
      <div class="page-head"><h1>👤 회원 관리</h1></div>
      <div class="callout"><div class="callout-icon">ℹ️</div><div class="callout-body">
        <b>열람 등급</b> 일반 학우 → 전체 공개 · 전공대표 → + 일부 공개 · 총학생회 → 비공개까지 전부<br>
        <b>수정 권한</b> 체크된 회원만 글을 작성·수정할 수 있습니다(자기 등급 이하 글만).<br>
        <b>관리자 승계</b> 새 회장·부회장을 <i>관리자 지정</i>한 뒤, 기존 관리자는 <i>관리자 해제</i>하세요. 관리자는 최소 1명 유지됩니다.<br>
        학번은 이 화면(관리자)에서만 보이며, 사이트에는 “연도 직책 이름”만 표시됩니다.</div></div>
      <div class="tabs">
        <button class="${adminFilter === 'pending' ? 'on' : ''}" data-f="pending">승인 대기 <b>${pend.length}</b></button>
        <button class="${adminFilter === 'staff' ? 'on' : ''}" data-f="staff">전공대표·총학생회</button>
        <button class="${adminFilter === 'all' ? 'on' : ''}" data-f="all">전체 ${all.length}</button>
      </div>
      ${list.length ? `<div class="table-wrap"><table class="grid members"><thead><tr><th>학번</th><th>이름</th><th>연도</th><th>직책</th><th>가입 신청</th><th>열람 등급</th><th>수정 권한</th><th>표시 이름</th><th></th></tr></thead><tbody>
      ${list.map((m) => `
        <tr data-id="${m.id}" class="${m.approved ? '' : 'pending'}">
          <td class="mono">${esc(m.student_id)}</td>
          <td><input name="name" value="${esc(m.name)}" class="w-name"></td>
          <td><input name="position_year" type="number" value="${m.position_year}" class="num"></td>
          <td><input name="position" value="${esc(m.position)}"></td>
          <td>${A.LEVELS[m.requested_level]}</td>
          <td><select name="access_level">${A.LEVELS.map((l, i) => `<option value="${i}" ${i === m.access_level ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
          <td class="center"><input type="checkbox" name="can_edit" ${m.can_edit || m.is_admin ? 'checked' : ''} ${m.is_admin ? 'disabled' : ''}></td>
          <td class="lbl">${esc(A.label(m))}${m.is_admin ? ' <span class="tag tag-admin">관리자</span>' : ''}</td>
          <td class="nowrap">
            <button class="btn primary small" data-save>${m.approved ? '저장' : '승인'}</button>
            ${m.is_admin ? `<button class="btn ghost small" data-unadmin>관리자 해제</button>` : `<button class="btn ghost small" data-admin>관리자 지정</button><button class="btn danger small" data-del>${m.approved ? '삭제' : '거절'}</button>`}
          </td>
        </tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p>해당하는 회원이 없습니다.</p></div>'}`;
    $$('[data-f]', main).forEach((b) => (b.onclick = () => { adminFilter = b.dataset.f; viewAdmin(); }));
    $$('tr[data-id]', main).forEach((tr) => {
      const id = tr.dataset.id, g = (n) => $(`[name=${n}]`, tr);
      const m = list.find((x) => String(x.id) === id);
      const upLbl = () => { $('.lbl', tr).firstChild.textContent = A.label({ position_year: +g('position_year').value, position: g('position').value, name: g('name').value }); };
      ['name', 'position_year', 'position'].forEach((n) => g(n).addEventListener('input', upLbl));
      $('[data-save]', tr).onclick = () => guard(async () => {
        await A.updateMember({ id: m.id, name: g('name').value.trim(), position_year: +g('position_year').value, position: g('position').value.trim(), access_level: +g('access_level').value, can_edit: g('can_edit').checked || m.is_admin });
        toast(`${g('name').value} 님 정보가 저장되었습니다.`); if (m.id === A.me.id) await A.loadMe(); await refresh();
      });
      const on = (sel, fn) => { const b = $(sel, tr); if (b) b.onclick = () => guard(fn); };
      on('[data-admin]', async () => { if (!confirm(`${A.label(m)} 님을 관리자로 지정할까요?\n(총학생회 등급 + 수정 권한이 함께 부여됩니다)`)) return; await A.setAdmin(m.id, true); toast('관리자로 지정했습니다.'); await refresh(); });
      on('[data-unadmin]', async () => { if (!confirm(`${A.label(m)} 님의 관리자 권한을 해제할까요?`)) return; await A.setAdmin(m.id, false); toast('관리자 권한을 해제했습니다.'); if (m.id === A.me.id) await A.loadMe(); await refresh(); });
      on('[data-del]', async () => { if (!confirm(`${A.label(m)} (${m.student_id}) 계정을 삭제할까요? 되돌릴 수 없습니다.`)) return; await A.deleteMember(m.id); toast('삭제했습니다.'); await refresh(); });
    });
  }

  /* ---------- 내 계정 ---------- */
  async function viewAccount() {
    if (!A.me) return denied('로그인이 필요합니다.');
    const m = A.me;
    main.innerHTML = `
      ${crumbs({ t: '내 계정' })}
      <div class="page-head"><h1>내 계정</h1></div>
      <div class="card">
        <p class="big-label">${esc(A.label(m))}</p>
        <p>학번 <span class="mono">${esc(m.student_id)}</span> <span class="muted small">(본인과 관리자만 볼 수 있음)</span></p>
        <p>열람 등급 <b>${A.LEVELS[m.access_level]}</b> · 수정 권한 <b>${m.can_edit || m.is_admin ? '있음' : '없음'}</b>${m.is_admin ? ' · <b>관리자</b>' : ''}</p>
        ${!m.approved && m.requested_level > m.access_level ? `<p class="warn">"${A.LEVELS[m.requested_level]}" 등급 승인을 기다리는 중입니다.</p>` : ''}
        <p class="muted small">직책·연도 변경은 회장·부회장에게 요청하세요.</p>
      </div>
      <form class="card form" id="fn"><h3>이름 변경</h3><div class="row"><input name="name" value="${esc(m.name)}" required><button class="btn primary">변경</button></div></form>
      <form class="card form" id="fp"><h3>비밀번호 변경</h3><div class="row"><input name="pw" type="password" minlength="6" placeholder="새 비밀번호(6자 이상)" required autocomplete="new-password"><button class="btn primary">변경</button></div></form>`;
    $('#fn').onsubmit = (e) => { e.preventDefault(); guard(async () => { await A.updateMyName(e.target.name.value.trim()); toast('이름을 변경했습니다.'); await refresh(); }); };
    $('#fp').onsubmit = (e) => { e.preventDefault(); guard(async () => { await A.changePassword(e.target.pw.value); e.target.reset(); toast('비밀번호를 변경했습니다.'); }); };
  }

  /* ---------- 시작 ---------- */
  (async () => { await guard(() => A.init()); await loadSettings(); await refresh(); })();
})();
