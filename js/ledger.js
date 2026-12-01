/* 회계 출납부 엑셀(.xlsx) → 출납부 글 자동 작성
 * 엑셀 형식: 시트 안에 "월간 수입" / "월간 지출" 제목과 [날짜 | 항목 | 금액 (| 비고)] 머리글이 있는 표 2개
 * (위치·행 수가 달라도 머리글을 찾아서 읽음)
 */
(function () {
  const T = (v) => (v == null ? '' : String(v).trim());
  const pad = (n) => String(n).padStart(2, '0');

  function fmtDate(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = XLSX.SSF.parse_date_code(v);
      return `${d.y}/${pad(d.m)}/${pad(d.d)}`;
    }
    if (v instanceof Date) return `${v.getFullYear()}/${pad(v.getMonth() + 1)}/${pad(v.getDate())}`;
    const m = T(v).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return m ? `${m[1]}/${pad(m[2])}/${pad(m[3])}` : T(v);
  }
  function toNum(v) {
    if (typeof v === 'number') return v;
    const t = T(v).replace(/[₩원,\s]/g, '');
    return /^-?\d+(\.\d+)?$/.test(t) ? +t : null;
  }

  function parseSheet(ws, name) {
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
    const tables = [];
    rows.forEach((r, ri) => {
      const cells = r.map(T);
      const dc = cells.indexOf('날짜'), ic = cells.indexOf('항목'), ac = cells.indexOf('금액');
      if (dc < 0 || ic < 0 || ac < 0) return;
      const nc = cells.indexOf('비고');
      // 표 제목(수입/지출) 찾기: 머리글 위 5줄, 표의 열 범위 안
      let kind = null;
      for (let k = ri - 1; k >= Math.max(0, ri - 5) && !kind; k--) {
        const seg = (rows[k] || []).slice(Math.min(dc, ic, ac), Math.max(dc, ic, ac) + 1).map(T).join(' ');
        if (/수입/.test(seg)) kind = 'income'; else if (/지출/.test(seg)) kind = 'expense';
      }
      const items = [];
      for (let j = ri + 1; j < rows.length; j++) {
        const r2 = rows[j] || [];
        const item = T(r2[ic]), amt = toNum(r2[ac]);
        if (!item && amt == null) break;
        if (T(r2[dc]) === '날짜') break;
        items.push({ date: fmtDate(r2[dc]), item, amount: amt || 0, note: nc >= 0 ? T(r2[nc]) : '' });
      }
      tables.push({ kind, items });
    });
    if (!tables.length) return null;
    if (!tables.some((t) => t.kind === 'income')) { if (tables[0]) tables[0].kind = tables[0].kind || 'income'; }
    if (!tables.some((t) => t.kind === 'expense') && tables[1]) tables[1].kind = 'expense';
    const income = tables.filter((t) => t.kind === 'income').flatMap((t) => t.items);
    const expense = tables.filter((t) => t.kind === 'expense').flatMap((t) => t.items);

    // 연·월: 시트 이름 → 없으면 날짜에서 가장 많은 달
    let y, m;
    const nm = name.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/) || name.match(/(\d{4})[.\-/ ]?(\d{1,2})/);
    if (nm) { y = +nm[1]; m = +nm[2]; }
    else {
      const cnt = {};
      [...income, ...expense].forEach((e) => { const k = e.date.slice(0, 7); if (/^\d{4}\/\d{2}$/.test(k)) cnt[k] = (cnt[k] || 0) + 1; });
      const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      if (best) { y = +best[0].slice(0, 4); m = +best[0].slice(5, 7); }
    }
    const sum = (a) => a.reduce((s, e) => s + (e.amount || 0), 0);
    return { name, y, m, income, expense, totalIncome: sum(income), totalExpense: sum(expense) };
  }

  window.parseLedgerWorkbook = function (buf) {
    const wb = XLSX.read(buf, { type: 'array' });
    return wb.SheetNames.map((n) => parseSheet(wb.Sheets[n], n)).filter(Boolean);
  };

  const won = (n) => (n == null || isNaN(n) ? '' : (n < 0 ? '-₩' : '₩') + Math.abs(Math.round(n)).toLocaleString('ko-KR'));
  const cell = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  window.ledgerWon = won;

  window.ledgerTitle = (L) => `${L.y}년 ${L.m}월 회계 출납부`;

  window.ledgerMarkdown = function (L, opt) {
    const last = new Date(L.y, L.m, 0).getDate();
    const balance = opt.prevBalance == null ? null : opt.prevBalance + L.totalIncome - L.totalExpense;
    const note = opt.prevBalance == null ? '전월 잔액 미입력' : `전월 이월 ${won(opt.prevBalance)}`;
    return `:::callout 💡
**회계 운영기간** ${opt.period || ''}
:::

## 월간 출납내역

| 날짜 | 월간 수입 | 월간 지출 | 잔액 | 비고 |
|---|---:|---:|---:|---|
| ${L.y}/${pad(L.m)}/${pad(last)} | ${won(L.totalIncome)} | ${won(L.totalExpense)} | ${balance == null ? '' : won(balance)} | ${note} |

## 월간 수입

| 날짜 | 항목 | 금액 |
|---|---|---:|
${L.income.length ? L.income.map((e) => `| ${e.date} | ${cell(e.item)} | ${won(e.amount)} |`).join('\n') : '| | (수입 없음) | ₩0 |'}

## 월간 지출

| 날짜 | 항목 | 금액 | 비고 |
|---|---|---:|---|
${L.expense.length ? L.expense.map((e) => `| ${e.date} | ${cell(e.item)} | ${won(e.amount)} | ${cell(e.note)} |`).join('\n') : '| | (지출 없음) | ₩0 | |'}

:::note
**[관련 자료]** ${cell(opt.fileName || '월별 출납부 엑셀')} — 아래 첨부파일에서 원본 다운로드
:::
`;
  };

  // 기존 출납부 글에서 잔액 읽기 (월간 출납내역 표의 "잔액" 열)
  window.ledgerBalanceFrom = function (md) {
    const lines = (md || '').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!/^\|/.test(lines[i])) continue;
      const head = lines[i].split('|').map((s) => s.trim());
      const bi = head.indexOf('잔액');
      if (bi < 0) continue;
      for (let j = i + 2; j < lines.length && /^\|/.test(lines[j]); j++) {
        const v = toNum((lines[j].split('|')[bi] || ''));
        if (v != null) return v;
      }
    }
    return null;
  };
})();
