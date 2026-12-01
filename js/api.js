/* 데이터 계층: Supabase 모드 / 미리보기(데모) 모드 */
(function () {
  const CFG = window.GOYOU_CONFIG || {};
  const LEVELS = ['일반 학우', '전공대표', '총학생회'];
  const VIS = [
    { v: 0, label: '전체 공개', icon: '🌐' },
    { v: 1, label: '일부 공개', icon: '👥', hint: '전공대표 이상' },
    { v: 2, label: '비공개', icon: '🔒', hint: '총학생회만' },
  ];
  const label = (p) => p ? `${String(p.position_year % 100).padStart(2, '0')} ${p.position} ${p.name}` : '';
  const toEmail = (sid) => `${String(sid).trim().toLowerCase()}@${CFG.EMAIL_DOMAIN || 'goyou.local'}`;
  const LIST_COLS = 'id,section_id,slug,title,icon,visibility,pinned,sort,author_label,updated_label,created_at,updated_at';

  function korErr(e) {
    const m = (e && (e.message || e.error_description)) || String(e);
    if (/Invalid login credentials/i.test(m)) return '학번 또는 비밀번호가 올바르지 않습니다.';
    if (/already registered|already exists/i.test(m)) return '이미 가입된 학번입니다.';
    if (/Password should be at least/i.test(m)) return '비밀번호는 6자 이상이어야 합니다.';
    if (/row-level security/i.test(m)) return '권한이 없습니다. (공개 범위 또는 수정 권한 확인)';
    if (/Email signups are disabled/i.test(m)) return 'Supabase에서 이메일 가입이 꺼져 있습니다. README의 설정을 확인하세요.';
    if (/Email not confirmed/i.test(m)) return 'Supabase에서 "Confirm email"을 꺼야 합니다. README 참고.';
    return m;
  }

  /* ---------------- Supabase 모드 ---------------- */
  function SupabaseAPI() {
    const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const api = { mode: 'supabase', me: null };
    const chk = ({ data, error }) => { if (error) throw new Error(korErr(error)); return data; };

    api.loadMe = async () => {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { api.me = null; return null; }
      const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      api.me = data || null; return api.me;
    };
    api.init = api.loadMe;
    api.signIn = async (sid, pw) => {
      chk(await sb.auth.signInWithPassword({ email: toEmail(sid), password: pw }));
      return api.loadMe();
    };
    api.signUp = async (f) => {
      const res = chk(await sb.auth.signUp({
        email: toEmail(f.studentId), password: f.password,
        options: { data: { student_id: f.studentId.trim(), name: f.name.trim(), position_year: +f.year, position: f.position.trim(), requested_level: +f.requestedLevel } },
      }));
      if (!res.session) throw new Error('가입은 되었지만 로그인 세션이 없습니다. Supabase에서 "Confirm email"을 꺼주세요 (README 참고).');
      return api.loadMe();
    };
    api.signOut = async () => { await sb.auth.signOut(); api.me = null; };
    api.changePassword = async (pw) => chk(await sb.auth.updateUser({ password: pw }));
    api.updateMyName = async (name) => { chk(await sb.rpc('update_my_name', { p_name: name })); return api.loadMe(); };

    api.listSections = async () => chk(await sb.from('sections').select('*').order('sort').order('id'));
    api.listPages = async (sectionId) => chk(await sb.from('pages').select(LIST_COLS).eq('section_id', sectionId));
    api.listAllPages = async () => chk(await sb.from('pages').select(LIST_COLS));
    api.getPage = async (key) => {
      const q = sb.from('pages').select('*');
      const r = /^\d+$/.test(key) ? q.eq('id', +key) : q.eq('slug', key);
      return chk(await r.maybeSingle());
    };
    api.savePage = async (p) => {
      const row = { section_id: p.section_id, title: p.title, icon: p.icon, content: p.content, visibility: p.visibility, pinned: p.pinned, sort: p.sort || 0 };
      if (p.id) return chk(await sb.from('pages').update(row).eq('id', p.id).select().single());
      return chk(await sb.from('pages').insert(row).select().single());
    };
    api.deletePage = async (id) => chk(await sb.from('pages').delete().eq('id', id));
    api.saveSection = async (s) => {
      const row = { title: s.title, icon: s.icon, group_name: s.group_name, kind: s.kind, visibility: s.visibility, sort: s.sort, description: s.description || '' };
      if (s.id) return chk(await sb.from('sections').update(row).eq('id', s.id).select().single());
      return chk(await sb.from('sections').insert({ ...row, slug: s.slug }).select().single());
    };
    api.deleteSection = async (id) => chk(await sb.from('sections').delete().eq('id', id));

    api.listMembers = async () => chk(await sb.from('profiles').select('*').order('approved').order('created_at', { ascending: false }));
    api.updateMember = async (m) => chk(await sb.rpc('admin_update_member', {
      target: m.id, p_access_level: m.access_level, p_can_edit: m.can_edit, p_position_year: m.position_year, p_position: m.position, p_name: m.name }));
    api.setAdmin = async (id, on) => chk(await sb.rpc('admin_set_admin', { target: id, make_admin: on }));
    api.deleteMember = async (id) => chk(await sb.rpc('admin_delete_member', { target: id }));

    /* 신청·Q&A 게시판 */
    const POST_LIST = 'id,section_id,board,category,title,is_secret,status,author_id,author_label,answer_label,answered_at,created_at,updated_at';
    api.listPosts = async (sectionId) => chk(await sb.from('posts').select(POST_LIST).eq('section_id', sectionId).order('created_at', { ascending: false }).limit(500));
    api.getPost = async (id) => chk(await sb.from('posts').select('*').eq('id', +id).maybeSingle());
    api.savePost = async (q) => {
      const row = { category: q.category, title: q.title, content: q.content, fields: q.fields || {}, is_secret: !!q.is_secret };
      if (q.id) return chk(await sb.from('posts').update(row).eq('id', q.id).select().single());
      return chk(await sb.from('posts').insert({ ...row, section_id: q.section_id, board: q.board }).select().single());
    };
    api.handlePost = async (id, status, answer) => chk(await sb.from('posts').update({ status, answer: answer || null }).eq('id', id).select().single());
    api.deletePost = async (id) => {
      const r = chk(await sb.from('posts').delete().eq('id', id).select());
      if (!r || !r.length) throw new Error('삭제할 수 없습니다. (처리 중인 글은 총학생회만 삭제 가능)');
    };
    api.exportAll = async () => ({
      exported_at: new Date().toISOString(),
      site_settings: await api.getSettings(),
      sections: await api.listSections(),
      pages: chk(await sb.from('pages').select('*')),
      posts: chk(await sb.from('posts').select('*')),
      members: api.me && api.me.is_admin ? chk(await sb.from('profiles').select('*')) : [],
    });

    /* 사이트 설정 */
    api.getSettings = async () => { const d = chk(await sb.from('site_settings').select('data').eq('id', 1).maybeSingle()); return (d && d.data) || {}; };
    api.saveSettings = async (data) => {
      const r = chk(await sb.from('site_settings').update({ data, updated_label: label(api.me), updated_at: new Date().toISOString() }).eq('id', 1).select());
      if (!r || !r.length) throw new Error('관리자만 사이트 설정을 바꿀 수 있습니다.');
    };

    /* 첨부파일 (글을 볼 수 있는 사람만 다운로드) */
    const BUCKET = sb.storage.from('attachments');
    api.listAttachments = async (pageId) => {
      const { data, error } = await BUCKET.list(String(pageId), { limit: 100, sortBy: { column: 'created_at', order: 'asc' } });
      if (error) return [];
      return (data || []).filter((f) => f.name && f.id).map((f) => ({ path: `${pageId}/${f.name}`, name: decodeName(f.name), size: f.metadata && f.metadata.size }));
    };
    api.uploadAttachment = async (pageId, file) => {
      const path = `${pageId}/${Date.now().toString(36)}_${encodeName(file.name)}`;
      chk(await BUCKET.upload(path, file, { contentType: file.type || 'application/octet-stream' }));
    };
    api.deleteAttachment = async (path) => chk(await BUCKET.remove([path]));
    api.attachmentUrl = async (a) => chk(await BUCKET.createSignedUrl(a.path, 600, { download: a.name })).signedUrl;

    /* 본문 이미지 (공개 버킷) */
    api.uploadImage = async (file) => {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
      chk(await sb.storage.from('images').upload(path, file, { contentType: file.type }));
      return sb.storage.from('images').getPublicUrl(path).data.publicUrl;
    };
    return api;
  }

  /* 한글 파일명 → 저장소에 쓸 수 있는 문자로 변환 (원래 이름은 다운로드할 때 복원) */
  function encodeName(name) {
    const b = new TextEncoder().encode(name); let s = '';
    b.forEach((c) => (s += String.fromCharCode(c)));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeName(key) {
    const enc = key.includes('_') ? key.slice(key.indexOf('_') + 1) : key;
    try {
      const s = atob(enc.replace(/-/g, '+').replace(/_/g, '/'));
      return new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0)));
    } catch (e) { return key; }
  }

  /* ---------------- 미리보기(데모) 모드 : DB 권한 규칙을 그대로 흉내 ---------------- */
  function DemoAPI() {
    const D = JSON.parse(JSON.stringify(window.DEMO_DATA || { sections: [], pages: [] }));
    const now = () => new Date().toISOString();
    const members = [
      { id: 'u1', student_id: 'demo01', name: '김채연', position_year: 2026, position: '총학생회장', requested_level: 2, access_level: 2, can_edit: true, is_admin: true, approved: true, created_at: '2026-08-01' },
      { id: 'u2', student_id: 'demo02', name: '박연우', position_year: 2026, position: '부총학생회장', requested_level: 2, access_level: 2, can_edit: true, is_admin: true, approved: true, created_at: '2026-08-01' },
      { id: 'u3', student_id: 'demo03', name: '황순범', position_year: 2026, position: '총무부장', requested_level: 2, access_level: 2, can_edit: true, is_admin: false, approved: true, created_at: '2026-08-02' },
      { id: 'u4', student_id: 'demo04', name: '박보람', position_year: 2026, position: '컴퓨터교육 전공대표', requested_level: 1, access_level: 1, can_edit: false, is_admin: false, approved: true, created_at: '2026-08-03' },
      { id: 'u5', student_id: 'demo05', name: '이학우', position_year: 2026, position: '학우', requested_level: 0, access_level: 0, can_edit: false, is_admin: false, approved: false, created_at: '2026-11-30' },
      { id: 'u6', student_id: 'demo06', name: '최윤영', position_year: 2026, position: '교육정보 전공대표', requested_level: 1, access_level: 0, can_edit: false, is_admin: false, approved: false, created_at: '2026-12-01' },
    ];
    const api = { mode: 'demo', me: null, demoUsers: members };
    const lvl = () => api.me ? api.me.access_level : 0;
    const canEdit = () => !!(api.me && (api.me.can_edit || api.me.is_admin));
    const canSec = () => !!(api.me && (api.me.is_admin || (api.me.can_edit && api.me.access_level === 2)));
    const secOK = (sid) => D.sections.some((s) => s.id === sid && s.visibility <= lvl());
    const deny = () => { throw new Error('권한이 없습니다. (공개 범위 또는 수정 권한 확인)'); };
    const adminOnly = () => { if (!api.me || !api.me.is_admin) throw new Error('관리자만 할 수 있습니다.'); };
    const strip = ({ content, ...rest }) => rest;
    let seq = 1000;

    api.init = async () => { if (window.DEMO_DEFAULT_USER) api.switchUser(window.DEMO_DEFAULT_USER); return api.me; };
    api.loadMe = async () => api.me;
    api.switchUser = (id) => { api.me = members.find((m) => m.id === id) || null; };
    api.signIn = async (sid) => { const m = members.find((x) => x.student_id === String(sid).trim()); if (!m) throw new Error('미리보기 모드: 아래 "보기 권한"에서 사용자를 고르세요.'); api.me = m; return m; };
    api.signUp = async (f) => {
      if (members.some((m) => m.student_id === f.studentId)) throw new Error('이미 가입된 학번입니다.');
      const m = { id: 'u' + (++seq), student_id: f.studentId, name: f.name, position_year: +f.year, position: f.position, requested_level: +f.requestedLevel, access_level: 0, can_edit: false, is_admin: false, approved: false, created_at: now() };
      members.push(m); api.me = m; return m;
    };
    api.signOut = async () => { api.me = null; };
    api.changePassword = async () => true;
    api.updateMyName = async (n) => { api.me.name = n; return api.me; };

    api.listSections = async () => D.sections.filter((s) => s.visibility <= lvl()).sort((a, b) => a.sort - b.sort || a.id - b.id);
    api.listAllPages = async () => D.pages.filter((p) => p.visibility <= lvl() && secOK(p.section_id)).map(strip);
    api.listPages = async (sid) => (await api.listAllPages()).filter((p) => p.section_id === sid);
    api.getPage = async (key) => D.pages.find((p) => (/^\d+$/.test(key) ? p.id === +key : p.slug === key) && p.visibility <= lvl() && secOK(p.section_id)) || null;
    api.savePage = async (p) => {
      if (!canEdit() || p.visibility > lvl() || !secOK(p.section_id)) deny();
      const stamp = { updated_label: label(api.me), updated_at: now() };
      if (p.id) {
        const cur = D.pages.find((x) => x.id === p.id);
        if (!cur || cur.visibility > lvl()) deny();
        Object.assign(cur, { section_id: p.section_id, title: p.title, icon: p.icon, content: p.content, visibility: p.visibility, pinned: p.pinned }, stamp);
        return cur;
      }
      const row = { ...p, id: ++seq, slug: null, sort: 0, author_label: label(api.me), created_at: now(), ...stamp };
      D.pages.push(row); return row;
    };
    api.deletePage = async (id) => { const i = D.pages.findIndex((x) => x.id === id); if (!canEdit() || i < 0 || D.pages[i].visibility > lvl()) deny(); D.pages.splice(i, 1); };
    api.saveSection = async (s) => {
      if (!canSec() || s.visibility > lvl()) deny();
      if (s.id) { const cur = D.sections.find((x) => x.id === s.id); Object.assign(cur, s); return cur; }
      const row = { ...s, id: ++seq }; D.sections.push(row); return row;
    };
    api.deleteSection = async (id) => { if (!canSec()) deny(); D.sections = D.sections.filter((x) => x.id !== id); D.pages = D.pages.filter((p) => p.section_id !== id); };

    api.listMembers = async () => { adminOnly(); return [...members].sort((a, b) => a.approved - b.approved || String(b.created_at).localeCompare(a.created_at)); };
    api.updateMember = async (m) => {
      adminOnly();
      if (m.id === api.me.id && m.access_level < 2) throw new Error('본인의 총학생회 등급은 낮출 수 없습니다. 다른 관리자에게 요청하세요.');
      Object.assign(members.find((x) => x.id === m.id), { access_level: m.access_level, can_edit: m.can_edit, position_year: m.position_year, position: m.position, name: m.name, approved: true });
    };
    api.setAdmin = async (id, on) => {
      adminOnly();
      const t = members.find((x) => x.id === id);
      if (on) Object.assign(t, { is_admin: true, access_level: 2, can_edit: true, approved: true });
      else { if (!members.some((x) => x.is_admin && x.id !== id)) throw new Error('관리자가 최소 1명은 있어야 합니다. 먼저 후임자를 관리자로 지정하세요.'); t.is_admin = false; }
    };
    api.deleteMember = async (id) => {
      adminOnly();
      const t = members.find((x) => x.id === id);
      if (id === api.me.id) throw new Error('본인 계정은 삭제할 수 없습니다.');
      if (t.is_admin) throw new Error('관리자 계정은 먼저 관리자 해제 후 삭제하세요.');
      members.splice(members.indexOf(t), 1);
    };

    /* 신청·Q&A (DB 규칙과 동일하게 흉내) */
    const council = () => !!(api.me && (api.me.access_level === 2 || api.me.is_admin));
    const secId = (slug) => (D.sections.find((s) => s.slug === slug) || {}).id;
    const posts = [
      { id: 1, section_id: secId('qna'), board: 'qna', category: '학생회비', title: '학생회비 추가 납부는 언제까지 가능한가요?', content: '이번 학기에 입학했는데 학생회비를 아직 못 냈습니다. 추가 납부 기간이 있나요?', fields: {}, is_secret: false, status: '답변완료', answer: '9월 2일(화) ~ 9월 7일(일) 추가 납부 기간을 운영했습니다. 그 이후에는 소속 전공대표에게 문의해 주세요.', answer_label: '26 총학생회장 김채연', answered_at: '2026-09-03T10:00:00+09:00', author_id: 'u5', author_label: '26 학우 이학우', created_at: '2026-09-01T21:10:00+09:00' },
      { id: 2, section_id: secId('qna'), board: 'qna', category: '휴게실', title: '휴게실 프린터 컬러 출력도 되나요?', content: '임용 자료를 컬러로 뽑고 싶습니다.', fields: {}, is_secret: false, status: '답변대기', author_id: 'u4', author_label: '26 컴퓨터교육 전공대표 박보람', created_at: '2026-11-28T19:30:00+09:00' },
      { id: 3, section_id: secId('qna'), board: 'qna', category: '기타', title: '장학 관련 개인 문의', content: '개인 사정이 있어 비밀글로 문의드립니다.', fields: {}, is_secret: true, status: '답변대기', author_id: 'u5', author_label: '26 학우 이학우', created_at: '2026-11-30T08:00:00+09:00' },
      { id: 4, section_id: secId('apply'), board: 'apply', category: '결혼 축하 화환', title: '[결혼 축하 화환] 이학우', content: '청첩장은 첨부했습니다. 감사합니다!', fields: { '예식 일시': '2026-12-19 12:30', '예식장 이름·주소': '서울 ○○웨딩홀 3층', '연락처': '010-0000-0000', '학생회비 납부': '납부함' }, is_secret: true, status: '처리중', author_id: 'u5', author_label: '26 학우 이학우', author_sid: 'demo05', created_at: '2026-11-29T13:00:00+09:00' },
      { id: 5, section_id: secId('apply'), board: 'apply', category: '대여 물품', title: '[대여 물품] 박보람', content: '', fields: { '대여 물품': '삼각대', '대여일': '2026-12-03', '반납 예정일': '2026-12-05', '연락처': '010-0000-0000', '학생회비 납부': '납부함' }, is_secret: true, status: '접수', author_id: 'u4', author_label: '26 컴퓨터교육 전공대표 박보람', author_sid: 'demo04', created_at: '2026-12-01T09:00:00+09:00' },
    ].filter((q) => q.section_id);
    posts.forEach((q) => (q.updated_at = q.created_at));
    const canSee = (q) => secOK(q.section_id) && ((q.board === 'qna' && !q.is_secret) || (api.me && q.author_id === api.me.id) || council());
    const strip2 = ({ content, fields, answer, ...r }) => r;
    api.listPosts = async (sid) => posts.filter((q) => q.section_id === sid && canSee(q)).sort((a, b) => String(b.created_at).localeCompare(a.created_at)).map(strip2);
    api.getPost = async (id) => { const q = posts.find((x) => x.id === +id); return q && canSee(q) ? { ...q } : null; };
    api.savePost = async (q) => {
      if (!api.me) throw new Error('로그인이 필요합니다.');
      if (q.id) {
        const cur = posts.find((x) => x.id === q.id);
        if (!cur || !(cur.author_id === api.me.id || council())) deny();
        if (!council() && !['접수', '답변대기'].includes(cur.status)) throw new Error('이미 처리 중인 글은 수정할 수 없습니다. 총학생회에 문의하세요.');
        Object.assign(cur, { category: q.category, title: q.title, content: q.content, fields: q.fields || {}, is_secret: cur.board === 'apply' ? true : !!q.is_secret, updated_at: now() });
        return { ...cur };
      }
      const row = { id: ++seq, section_id: q.section_id, board: q.board, category: q.category, title: q.title, content: q.content, fields: q.fields || {},
        is_secret: q.board === 'apply' ? true : !!q.is_secret, status: q.board === 'qna' ? '답변대기' : '접수', answer: null, author_id: api.me.id,
        author_label: label(api.me), author_sid: q.board === 'apply' ? api.me.student_id : null, created_at: now(), updated_at: now() };
      posts.push(row); return { ...row };
    };
    api.handlePost = async (id, status, answer) => {
      if (!council()) deny();
      const cur = posts.find((x) => x.id === +id);
      if ((answer || null) !== (cur.answer || null)) { cur.answer = answer || null; cur.answer_label = label(api.me); cur.answered_at = now(); if (cur.board === 'qna' && answer && status === '답변대기') status = '답변완료'; }
      cur.status = status; cur.updated_at = now(); return { ...cur };
    };
    api.deletePost = async (id) => {
      const i = posts.findIndex((x) => x.id === +id); const q = posts[i];
      if (!q || !(council() || (api.me && q.author_id === api.me.id && ['접수', '답변대기'].includes(q.status)))) throw new Error('삭제할 수 없습니다. (처리 중인 글은 총학생회만 삭제 가능)');
      posts.splice(i, 1);
    };
    api.exportAll = async () => ({ exported_at: now(), site_settings: settings, sections: D.sections, pages: D.pages, posts, members: api.me && api.me.is_admin ? members : [] });

    let settings = {};
    api.getSettings = async () => ({ ...settings });
    api.saveSettings = async (data) => { adminOnly(); settings = { ...data }; };

    const files = {}; // pageId → [{path,name,size,url}]
    const pageOK = (pid) => String(pid).startsWith('q')
      ? !!posts.find((q) => 'q' + q.id === String(pid) && canSee(q))
      : !!D.pages.find((p) => p.id === +pid && p.visibility <= lvl() && secOK(p.section_id));
    const postOwner = (pid) => String(pid).startsWith('q') && posts.some((q) => 'q' + q.id === String(pid) && api.me && q.author_id === api.me.id);
    api.listAttachments = async (pid) => (pageOK(pid) ? (files[pid] || []) : []);
    api.uploadAttachment = async (pid, file) => {
      if (!(canEdit() || postOwner(pid)) || !pageOK(pid)) deny();
      (files[pid] = files[pid] || []).push({ path: `${pid}/${Date.now()}`, name: file.name, size: file.size, url: URL.createObjectURL(file) });
    };
    api.deleteAttachment = async (path) => { if (!(canEdit() || postOwner(path.split('/')[0]))) deny(); const pid = path.split('/')[0]; files[pid] = (files[pid] || []).filter((f) => f.path !== path); };
    api.attachmentUrl = async (a) => a.url;
    api.uploadImage = async (file) => {
      if (!canEdit()) deny();
      return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
    };
    return api;
  }

  const useSupabase = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase;
  window.API = useSupabase ? SupabaseAPI() : DemoAPI();
  Object.assign(window.API, { LEVELS, VIS, label });
})();
