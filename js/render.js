/* 노션 스타일 마크다운 렌더러
 *  :::callout 💡  ... :::   → 콜아웃 박스 (첫 칸 이모지 = 아이콘)
 *  :::toggle 제목 ... :::     → 접기/펼치기
 *  :::note        ... :::     → 회색 메모 줄
 *  표 안의 "참석" / "불참" → 색 배지 (O, X, 납부, 미납도 지원)
 */
(function () {
  const BLOCK = /^:::(callout|toggle|note)\b\s*(.*)$/;
  marked.setOptions({ gfm: true, breaks: true });

  function container(kind, arg, inner) {
    if (kind === 'callout') {
      const icon = (arg || '💡').trim();
      return `<div class="callout"><div class="callout-icon">${escapeHtml(icon)}</div><div class="callout-body">${inner}</div></div>`;
    }
    if (kind === 'toggle') return `<details class="toggle"><summary>${marked.parseInline(arg || '더 보기')}</summary><div class="toggle-body">${inner}</div></details>`;
    return `<div class="note-bar">${inner}</div>`;
  }

  function blocks(md) {
    const lines = md.replace(/\r\n/g, '\n').split('\n');
    let out = '', buf = [];
    const flush = () => { if (buf.length) { out += marked.parse(buf.join('\n')); buf = []; } };
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].trim().match(BLOCK);
      if (!m) { buf.push(lines[i]); continue; }
      flush();
      let depth = 1, j = i + 1; const inner = [];
      for (; j < lines.length; j++) {
        const t = lines[j].trim();
        if (BLOCK.test(t)) depth++;
        else if (t === ':::') { depth--; if (depth === 0) break; }
        inner.push(lines[j]);
      }
      out += container(m[1], m[2], blocks(inner.join('\n')));
      i = j;
    }
    flush();
    return out;
  }

  const BADGE = {
    '참석': 'ok', 'O': 'ok', '납부': 'ok', '완료': 'ok', '찬성': 'ok', '대여가능': 'ok', '승인': 'ok',
    '불참': 'no', 'X': 'no', '미납': 'no', '반대': 'no', '종료': 'no', '대여불가': 'no',
    '대기': 'wait', '기권': 'wait', '대여중': 'wait',
    '진행중': 'info', '취합': 'info2', '개별': 'info', '상시': 'info3', '1개월': 'info3', '2개월': 'info3',
  };
  const num = (s) => { const t = String(s).replace(/[₩원,\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? +t : null; };

  // "금액" "수입" "지출" 이 들어간 열(잔액 제외)은 맨 아래에 합계 줄을 붙임
  function addTotals(table) {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    const rows = [...table.querySelectorAll('tbody tr')];
    const cols = heads.map((h, i) => (/금액|수입|지출/.test(h) && !/잔액/.test(h) ? i : -1)).filter((i) => i >= 0);
    if (!cols.length || rows.length < 2) return;
    const tr = document.createElement('tr'); tr.className = 'total';
    heads.forEach((h, i) => {
      const td = document.createElement('td');
      if (i === 0) td.textContent = '합계';
      if (cols.includes(i)) {
        let sum = 0, any = false;
        rows.forEach((r) => { const v = num(r.children[i] ? r.children[i].textContent : ''); if (v !== null) { sum += v; any = true; } });
        if (any) td.textContent = '₩' + sum.toLocaleString('ko-KR');
        td.style.textAlign = 'right';
      }
      tr.appendChild(td);
    });
    const tf = document.createElement('tfoot'); tf.appendChild(tr); table.appendChild(tf);
  }

  window.renderMarkdown = function (md) {
    const html = DOMPurify.sanitize(blocks(md || ''), { ADD_TAGS: ['details', 'summary'], ADD_ATTR: ['target', 'open'] });
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    wrap.querySelectorAll('td').forEach((td) => {
      const t = td.textContent.trim();
      if (BADGE[t] && td.children.length === 0) td.innerHTML = `<span class="tag tag-${BADGE[t]}">${t}</span>`;
    });
    wrap.querySelectorAll('a[href]').forEach((a) => {
      if (/^https?:/i.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener'; }
    });
    wrap.querySelectorAll('table').forEach(addTotals);
    wrap.querySelectorAll('table').forEach((t) => {
      const s = document.createElement('div'); s.className = 'table-wrap'; t.replaceWith(s); s.appendChild(t);
    });
    return wrap.innerHTML;
  };

  window.escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
})();
