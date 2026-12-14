(() => {
  'use strict';

  const data = window.GRID_DATA;
  const engine = window.GridEngine;
  const $ = (id) => document.getElementById(id);

  const ui = Object.fromEntries([
    'data-status', 'rules-button', 'rarity-panel', 'rarity-summary', 'rarity-count',
    'rarity-filter', 'preset-all', 'preset-six', 'size-group', 'main-wrap',
    'progress-text', 'attempts-text', 'mistakes-text', 'new-board-button', 'reveal-button',
    'notice-banner', 'result-banner', 'result-badge', 'result-title', 'result-subtitle',
    'play-again-button', 'board-scroll', 'grid-board', 'board-tip', 'record-summary',
    'clear-record-button', 'picker-modal', 'picker-title', 'picker-conditions',
    'picker-search', 'picker-feedback', 'picker-list', 'picker-hint', 'picker-clear-button',
    'note-modal', 'note-title', 'note-content', 'solutions-modal', 'solutions-title',
    'solutions-sub', 'solutions-list', 'rules-modal',
  ].map((id) => [id, $(id)]));

  if (!data || !engine || !Array.isArray(data.operators) || !Array.isArray(data.conditions)) {
    ui['data-status'].textContent = '方格数据未加载';
    ui['notice-banner'].textContent = '未能加载方格填干员数据，请重新运行构建后刷新页面。';
    ui['notice-banner'].hidden = false;
    return;
  }

  const RARITY_KEY = 'grid-game-rarities-v1';
  const SIZE_KEY = 'grid-game-size-v1';
  const RECORD_KEY = 'grid-game-record-v1';
  const ALL_RARITIES = [1, 2, 3, 4, 5, 6];
  const SIZES = [2, 3, 4, 5, 6, 7, 8];

  function normalizeSearch(value) {
    return String(value || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[üǖǘǚǜ]/g, 'v')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]/gu, '');
  }

  const searchIndex = data.operators.map((op) => {
    const norm = normalizeSearch(op.name);
    const entry = (window.OPERATOR_SEARCH_INDEX || {})[norm] || {};
    return {
      name: norm,
      aliases: (entry.aliases || []).map(normalizeSearch),
      pinyin: entry.pinyinFull || [],
      initials: entry.pinyinInitials || [],
    };
  });

  function scoreSearch(entry, query) {
    const score = (values, exact, prefix, partial = 0) => Math.max(
      0,
      ...values.map((v) => (v === query ? exact : v.startsWith(query) ? prefix : v.includes(query) ? partial : 0)),
    );
    return Math.max(
      score([entry.name], 1000, 800, 600),
      score(entry.aliases, 900, 650, 450),
      score(entry.pinyin, 750, 550, 300),
      score(entry.initials, 500, 400),
    );
  }

  function readRarities() {
    try {
      const saved = JSON.parse(localStorage.getItem(RARITY_KEY) || 'null');
      if (Array.isArray(saved)) {
        const valid = saved.map(Number).filter((r) => ALL_RARITIES.includes(r));
        if (valid.length) return new Set(valid);
      }
    } catch (_) {}
    return new Set(ALL_RARITIES);
  }

  function readSize() {
    try {
      const saved = Number(localStorage.getItem(SIZE_KEY));
      if (SIZES.includes(saved)) return saved;
    } catch (_) {}
    return 3;
  }

  function readRecord() {
    try {
      const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          played: Number(saved.played) || 0,
          cleared: Number(saved.cleared) || 0,
        };
      }
    } catch (_) {}
    return { played: 0, cleared: 0 };
  }

  let selectedRarities = readRarities();
  let selectedSize = readSize();
  let record = readRecord();
  let maxFeasibleSize = 8;
  let currentPool = engine.getPoolByRarities(data, selectedRarities);
  let board = null;
  let placed = new Map(); // "r,c" -> opIndex
  let attempts = 0;
  let mistakes = 0;
  let finished = false;
  let cleared = false;
  let activeCell = null; // { row, col }
  let pickerOptions = [];
  let pickerHighlight = -1;
  let lastFocusedEl = null;

  function savePreferences() {
    try {
      localStorage.setItem(RARITY_KEY, JSON.stringify([...selectedRarities].sort((a, b) => a - b)));
      localStorage.setItem(SIZE_KEY, String(selectedSize));
    } catch (_) {}
  }

  function saveRecord() {
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(record));
    } catch (_) {}
  }

  function renderRecord() {
    ui['record-summary'].textContent = `已完成 ${record.played} 盘 · 满盘通关 ${record.cleared} 盘`;
  }

  function setNotice(text) {
    if (!text) {
      ui['notice-banner'].hidden = true;
      ui['notice-banner'].textContent = '';
      return;
    }
    ui['notice-banner'].textContent = text;
    ui['notice-banner'].hidden = false;
  }

  function renderRarityControls() {
    if (!ui['rarity-filter'].children.length) {
      ui['rarity-filter'].replaceChildren(...ALL_RARITIES.map((rarity) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rarity-button';
        btn.dataset.rarity = String(rarity);
        btn.textContent = `${rarity}★`;
        btn.addEventListener('click', () => {
          if (selectedRarities.has(rarity) && selectedRarities.size === 1) return;
          if (selectedRarities.has(rarity)) selectedRarities.delete(rarity);
          else selectedRarities.add(rarity);
          onFilterChanged();
        });
        return btn;
      }));
    }

    for (const btn of ui['rarity-filter'].children) {
      const r = Number(btn.dataset.rarity);
      btn.setAttribute('aria-pressed', String(selectedRarities.has(r)));
    }

    ui['rarity-summary'].textContent = selectedRarities.size === ALL_RARITIES.length
      ? '全部星级'
      : [...selectedRarities].sort((a, b) => b - a).map((r) => `${r}★`).join('、');
    ui['rarity-count'].textContent = `${currentPool.size} 名干员`;
    ui['data-status'].textContent = `${data.operators.length} 名干员 · ${data.conditions.length} 条件`;
  }

  function renderSizeControls() {
    if (!ui['size-group'].children.length) {
      ui['size-group'].replaceChildren(...SIZES.map((sz) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'size-button';
        btn.dataset.size = String(sz);
        btn.textContent = `${sz}×${sz}`;
        btn.addEventListener('click', () => {
          if (btn.disabled || sz === selectedSize) return;
          selectedSize = sz;
          savePreferences();
          renderSizeControls();
          startNewBoard();
        });
        return btn;
      }));
    }

    for (const btn of ui['size-group'].children) {
      const sz = Number(btn.dataset.size);
      const disabled = sz > maxFeasibleSize;
      btn.disabled = disabled;
      btn.setAttribute('aria-pressed', String(sz === selectedSize));
      btn.title = disabled
        ? `当前星级池共 ${currentPool.size} 名干员，最高支持 ${maxFeasibleSize ? `${maxFeasibleSize}×${maxFeasibleSize}` : '无可用规格'}`
        : `切换为 ${sz}×${sz} 棋盘`;
    }
  }

  function onFilterChanged() {
    currentPool = engine.getPoolByRarities(data, selectedRarities);
    maxFeasibleSize = engine.getMaxFeasibleSize(data, currentPool);
    let notice = '';
    if (maxFeasibleSize >= 2 && selectedSize > maxFeasibleSize) {
      selectedSize = maxFeasibleSize;
      notice = `当前星级池共 ${currentPool.size} 名干员，已自动调整为 ${selectedSize}×${selectedSize}。`;
    }
    savePreferences();
    renderRarityControls();
    renderSizeControls();
    startNewBoard(notice);
  }

  function updateMetrics() {
    const total = board ? board.size * board.size : selectedSize * selectedSize;
    ui['progress-text'].textContent = `${placed.size} / ${total}`;
    ui['attempts-text'].textContent = String(attempts);
    ui['mistakes-text'].textContent = String(mistakes);
    ui['reveal-button'].disabled = !board || finished;
  }

  function splitHeaderDisplay(cond, size) {
    // 大棋盘使用精简 shortLabel，常规尺寸（2x2~4x4）展示带前缀的清晰分类
    if (size >= 5) {
      const idx = cond.label.indexOf('：');
      if (idx > 0) {
        return { kind: cond.label.slice(0, idx), main: cond.label.slice(idx + 1) };
      }
      return { kind: '', main: cond.shortLabel };
    }
    const idx = cond.label.indexOf('：');
    if (idx > 0) {
      return { kind: cond.label.slice(0, idx), main: cond.label.slice(idx + 1) };
    }
    return { kind: '', main: cond.label };
  }

  function clearAxisHover() {
    for (const el of ui['grid-board'].querySelectorAll('.is-axis-hover')) {
      el.classList.remove('is-axis-hover');
    }
  }

  function highlightAxis(row, col) {
    clearAxisHover();
    const rowEl = ui['grid-board'].querySelector(`.row-header[data-row="${row}"]`);
    const colEl = ui['grid-board'].querySelector(`.col-header[data-col="${col}"]`);
    if (rowEl) rowEl.classList.add('is-axis-hover');
    if (colEl) colEl.classList.add('is-axis-hover');
  }

  function renderBoard() {
    const container = ui['grid-board'];
    if (!board) {
      container.replaceChildren();
      return;
    }

    const size = board.size;
    ui['main-wrap'].classList.toggle('is-wide', size >= 5);
    container.dataset.size = String(size);
    container.style.setProperty('--grid-size', String(size));

    const frag = document.createDocumentFragment();

    // 左上角格
    const corner = document.createElement('div');
    corner.className = 'grid-corner';
    corner.textContent = `${size}×${size}`;
    frag.append(corner);

    // 列标题
    for (let c = 0; c < size; c++) {
      const cond = board.cols[c];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'axis-header col-header';
      btn.dataset.col = String(c);
      btn.title = `${cond.label}（点击查看判定口径）`;
      const disp = splitHeaderDisplay(cond, size);
      if (disp.kind) {
        const k = document.createElement('span');
        k.className = 'axis-kind';
        k.textContent = disp.kind;
        btn.append(k);
      }
      const main = document.createElement('span');
      main.textContent = disp.main;
      btn.append(main);
      btn.addEventListener('click', () => openNoteModal(cond));
      frag.append(btn);
    }

    // 每行：行标题 + N 个单元格
    for (let r = 0; r < size; r++) {
      const rCond = board.rows[r];
      const rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'axis-header row-header';
      rBtn.dataset.row = String(r);
      rBtn.title = `${rCond.label}（点击查看判定口径）`;
      const rDisp = splitHeaderDisplay(rCond, size);
      if (rDisp.kind) {
        const k = document.createElement('span');
        k.className = 'axis-kind';
        k.textContent = rDisp.kind;
        rBtn.append(k);
      }
      const rMain = document.createElement('span');
      rMain.textContent = rDisp.main;
      rBtn.append(rMain);
      rBtn.addEventListener('click', () => openNoteModal(rCond));
      frag.append(rBtn);

      for (let c = 0; c < size; c++) {
        const key = `${r},${c}`;
        const opIndex = placed.has(key) ? placed.get(key) : null;
        const candidates = board.cells[r][c];
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'grid-cell';
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);

        if (opIndex !== null) {
          const op = data.operators[opIndex];
          cell.classList.add('is-filled');
          cell.setAttribute('aria-label', `第 ${r + 1} 行第 ${c + 1} 列，已填 ${op.name}`);

          const check = document.createElement('span');
          check.className = 'cell-check';
          check.setAttribute('aria-hidden', 'true');
          check.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

          const nameEl = document.createElement('span');
          nameEl.className = 'cell-name';
          nameEl.textContent = op.name;

          const metaEl = document.createElement('span');
          metaEl.className = 'cell-meta';
          metaEl.textContent = `${op.rarity}★ · ${op.profession}`;

          cell.append(check, nameEl, metaEl);
        } else if (finished) {
          // 结算未填格：展示一名参考完备解干员
          const refOp = data.operators[board.solution[r * size + c]];
          cell.classList.add('is-missed');
          cell.setAttribute('aria-label', `第 ${r + 1} 行第 ${c + 1} 列，未填，参考干员 ${refOp.name}，共 ${candidates.length} 解`);

          const nameEl = document.createElement('span');
          nameEl.className = 'cell-name';
          nameEl.textContent = refOp.name;

          const metaEl = document.createElement('span');
          metaEl.className = 'cell-meta';
          metaEl.textContent = '未填 · 参考';

          cell.append(nameEl, metaEl);
        } else {
          cell.setAttribute('aria-label', `第 ${r + 1} 行第 ${c + 1} 列，${rCond.label} 且 ${board.cols[c].label}，未填`);
          const plus = document.createElement('span');
          plus.className = 'cell-plus';
          plus.setAttribute('aria-hidden', 'true');
          plus.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
          cell.append(plus);
        }

        if (finished) {
          const rowBadges = document.createElement('div');
          rowBadges.className = 'cell-badge-row';
          const countTag = document.createElement('span');
          countTag.className = 'cell-count-tag';
          countTag.textContent = `共 ${candidates.length} 解`;
          rowBadges.append(countTag);
          if (opIndex !== null && candidates.length <= 2) {
            const rareTag = document.createElement('span');
            rareTag.className = 'cell-rare-tag';
            rareTag.textContent = '稀缺解';
            rowBadges.append(rareTag);
          }
          cell.append(rowBadges);
        }

        cell.addEventListener('mouseenter', () => highlightAxis(r, c));
        cell.addEventListener('mouseleave', clearAxisHover);
        cell.addEventListener('focus', () => highlightAxis(r, c));
        cell.addEventListener('blur', clearAxisHover);
        cell.addEventListener('click', () => {
          if (finished) openSolutionsModal(r, c);
          else openPickerModal(r, c);
        });

        frag.append(cell);
      }
    }

    container.replaceChildren(frag);
    ui['board-tip'].textContent = finished
      ? '点击棋盘任意格子可查看该格全部可行干员并直达档案；点击行/列标题可查判定口径。'
      : '点击空格填入同时满足行、列条件的干员；已填格可再次点击替换或清空；点击表头可查判定口径。';
  }

  function startNewBoard(notice = '') {
    closeAllModals();
    const res = engine.generateBoard(data, { rarities: selectedRarities, size: selectedSize });
    if (!res.ok) {
      board = null;
      placed = new Map();
      attempts = 0;
      mistakes = 0;
      finished = false;
      cleared = false;
      ui['result-banner'].hidden = true;
      renderBoard();
      updateMetrics();
      setNotice(`当前星级池仅有 ${res.poolCount} 名干员，无法组成 ${selectedSize}×${selectedSize} 棋盘，请勾选更多星级或缩小尺寸。`);
      return;
    }

    board = res;
    placed = new Map();
    attempts = 0;
    mistakes = 0;
    finished = false;
    cleared = false;
    ui['result-banner'].hidden = true;
    ui['result-banner'].classList.remove('is-clear');
    setNotice(notice);
    renderBoard();
    updateMetrics();
    ui['board-scroll'].scrollTo({ top: 0, left: 0 });
  }

  function finishGame(isClear) {
    if (!board || finished) return;
    finished = true;
    cleared = isClear;
    record.played += 1;
    if (isClear) record.cleared += 1;
    saveRecord();
    renderRecord();

    const total = board.size * board.size;
    const hitRate = attempts > 0 ? Math.round(((attempts - mistakes) / attempts) * 100) : 0;

    ui['result-banner'].classList.toggle('is-clear', isClear);
    ui['result-badge'].textContent = isClear ? '满盘通关' : '已交卷';
    ui['result-title'].textContent = isClear
      ? `已完成 ${board.size}×${board.size} 全部 ${total} 格`
      : `本局填对 ${placed.size} / ${total} 格`;
    ui['result-subtitle'].textContent = `共尝试 ${attempts} 次 · 失误 ${mistakes} 次 · 命中率 ${hitRate}%（点击任意格子可查看全部可行干员与档案）`;
    ui['result-banner'].hidden = false;

    renderBoard();
    updateMetrics();
  }

  /* ---------- 弹窗管理 ---------- */

  function openModal(modalId) {
    lastFocusedEl = document.activeElement;
    $(modalId).hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalId) {
    const modal = $(modalId);
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (modalId === 'picker-modal') {
      activeCell = null;
    }
    const anyOpen = ['picker-modal', 'note-modal', 'solutions-modal', 'rules-modal']
      .some((id) => !$(id).hidden);
    if (!anyOpen) {
      document.body.style.overflow = '';
      if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
        lastFocusedEl.focus();
      }
    }
  }

  function closeAllModals() {
    for (const id of ['picker-modal', 'note-modal', 'solutions-modal', 'rules-modal']) {
      $(id).hidden = true;
    }
    activeCell = null;
    document.body.style.overflow = '';
  }

  function openNoteModal(cond) {
    ui['note-title'].textContent = cond.label;
    ui['note-content'].textContent = cond.note;
    openModal('note-modal');
  }

  function openSolutionsModal(row, col) {
    if (!board) return;
    const rCond = board.rows[row];
    const cCond = board.cols[col];
    const candidates = board.cells[row][col];
    const pickedOp = placed.has(`${row},${col}`) ? placed.get(`${row},${col}`) : null;

    ui['solutions-title'].textContent = `第 ${row + 1} 行 · 第 ${col + 1} 列（共 ${candidates.length} 位）`;
    ui['solutions-sub'].textContent = `${rCond.label} × ${cCond.label}`;

    const sorted = candidates.slice().sort((a, b) => {
      if (a === pickedOp) return -1;
      if (b === pickedOp) return 1;
      return data.operators[b].rarity - data.operators[a].rarity
        || data.operators[a].name.localeCompare(data.operators[b].name, 'zh-CN');
    });

    const frag = document.createDocumentFragment();
    for (const opIdx of sorted) {
      const op = data.operators[opIdx];
      const link = document.createElement('a');
      link.className = `solution-link${opIdx === pickedOp ? ' is-picked' : ''}`;
      link.href = op.archive;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      const nameEl = document.createElement('span');
      nameEl.className = 'solution-name';
      nameEl.textContent = opIdx === pickedOp ? `${op.name}（已填）` : op.name;

      const metaEl = document.createElement('span');
      metaEl.className = 'solution-meta';
      metaEl.textContent = `${op.rarity}★ · ${op.profession}${op.subProfession ? ` / ${op.subProfession}` : ''}`;

      link.append(nameEl, metaEl);
      frag.append(link);
    }

    ui['solutions-list'].replaceChildren(frag);
    openModal('solutions-modal');
  }

  /* ---------- 选人填格弹窗 ---------- */

  function getUsedOpMap(excludeKey) {
    const map = new Map();
    for (const [key, opIdx] of placed.entries()) {
      if (key === excludeKey) continue;
      const [r, c] = key.split(',').map(Number);
      map.set(opIdx, { row: r, col: c });
    }
    return map;
  }

  function showPickerError(message) {
    const el = ui['picker-feedback'];
    el.textContent = message;
    el.hidden = false;
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
  }

  function renderPickerOptions() {
    if (!activeCell || !board) return;
    const query = normalizeSearch(ui['picker-search'].value);
    const currentKey = `${activeCell.row},${activeCell.col}`;
    const usedMap = getUsedOpMap(currentKey);
    const poolList = [...currentPool];

    let matched;
    if (!query) {
      matched = poolList.sort((a, b) => data.operators[b].rarity - data.operators[a].rarity
        || data.operators[a].name.localeCompare(data.operators[b].name, 'zh-CN'));
    } else {
      matched = poolList
        .map((idx) => ({ idx, score: scoreSearch(searchIndex[idx], query) }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score
          || data.operators[a.idx].name.length - data.operators[b.idx].name.length
          || data.operators[b.idx].rarity - data.operators[a.idx].rarity)
        .map((item) => item.idx);
    }

    const MAX_SHOW = 60;
    const totalMatched = matched.length;
    pickerOptions = matched.slice(0, MAX_SHOW);

    // 默认高亮第一个未占用的候选项
    pickerHighlight = pickerOptions.findIndex((idx) => !usedMap.has(idx));

    const frag = document.createDocumentFragment();
    if (!pickerOptions.length) {
      const empty = document.createElement('div');
      empty.className = 'picker-empty';
      empty.textContent = '当前星级范围内没有匹配的干员，试试改用外号或拼音。';
      frag.append(empty);
    } else {
      pickerOptions.forEach((opIdx, pos) => {
        const op = data.operators[opIdx];
        const usedAt = usedMap.get(opIdx);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `picker-option${usedAt ? ' is-used' : ''}${pos === pickerHighlight ? ' is-active' : ''}`;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(pos === pickerHighlight));
        btn.disabled = Boolean(usedAt);

        const nameEl = document.createElement('span');
        nameEl.className = 'picker-option-name';
        nameEl.textContent = op.name;

        const metaEl = document.createElement('span');
        metaEl.className = 'picker-option-meta';
        metaEl.textContent = usedAt
          ? `已填于 ${usedAt.row + 1}行${usedAt.col + 1}列`
          : `${op.rarity}★ · ${op.profession}`;

        btn.append(nameEl, metaEl);
        btn.addEventListener('click', () => submitPickerOption(opIdx));
        frag.append(btn);
      });
    }

    ui['picker-list'].replaceChildren(frag);
    ui['picker-hint'].textContent = totalMatched > MAX_SHOW
      ? `匹配 ${totalMatched} 人（显示前 ${MAX_SHOW} 项，输入文字继续筛选）`
      : `共 ${totalMatched} 名候选 · 方向键切换、回车填入`;
  }

  function updatePickerHighlight(nextPos) {
    const nodes = ui['picker-list'].querySelectorAll('.picker-option');
    if (!nodes.length) return;
    pickerHighlight = nextPos;
    nodes.forEach((node, idx) => {
      const active = idx === pickerHighlight;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-selected', String(active));
      if (active) node.scrollIntoView({ block: 'nearest' });
    });
  }

  function openPickerModal(row, col) {
    if (!board || finished) return;
    activeCell = { row, col };
    const key = `${row},${col}`;
    const existing = placed.has(key);
    const rCond = board.rows[row];
    const cCond = board.cols[col];

    ui['picker-title'].textContent = existing
      ? `替换或清空第 ${row + 1} 行第 ${col + 1} 列`
      : `填入第 ${row + 1} 行第 ${col + 1} 列`;

    const chipRow = document.createElement('span');
    chipRow.className = 'cond-chip';
    chipRow.textContent = rCond.label;
    const sep = document.createElement('span');
    sep.className = 'cond-sep';
    sep.textContent = '×';
    const chipCol = document.createElement('span');
    chipCol.className = 'cond-chip';
    chipCol.textContent = cCond.label;
    ui['picker-conditions'].replaceChildren(chipRow, sep, chipCol);

    ui['picker-search'].value = '';
    ui['picker-feedback'].hidden = true;
    ui['picker-clear-button'].hidden = !existing;

    renderPickerOptions();
    openModal('picker-modal');
    ui['picker-search'].focus();
  }

  function submitPickerOption(opIndex) {
    if (!activeCell || !board || finished) return;
    const { row, col } = activeCell;
    const key = `${row},${col}`;
    const op = data.operators[opIndex];

    // 重新点击同一格当前已填的同一名干员，直接关窗不重复计尝试
    if (placed.get(key) === opIndex) {
      closeModal('picker-modal');
      return;
    }

    const res = engine.evaluateGuess(board, row, col, opIndex, placed);
    if (res.reason === 'DUPLICATE') {
      showPickerError(`${op.name} 已填在第 ${res.duplicateCell.row + 1} 行第 ${res.duplicateCell.col + 1} 列，不能重复使用。`);
      return;
    }

    attempts += 1;
    if (!res.ok) {
      mistakes += 1;
      updateMetrics();
      const rLabel = board.rows[row].label;
      const cLabel = board.cols[col].label;
      if (res.reason === 'ROW_MISMATCH') {
        showPickerError(`${op.name} 不满足行条件「${rLabel}」`);
      } else if (res.reason === 'COL_MISMATCH') {
        showPickerError(`${op.name} 不满足列条件「${cLabel}」`);
      } else {
        showPickerError(`${op.name} 同时不满足「${rLabel}」与「${cLabel}」`);
      }
      ui['picker-search'].focus();
      ui['picker-search'].select();
      return;
    }

    placed.set(key, opIndex);
    closeModal('picker-modal');
    renderBoard();
    updateMetrics();

    if (placed.size === board.size * board.size) {
      finishGame(true);
    }
  }

  /* ---------- 事件绑定 ---------- */

  ui['preset-all'].addEventListener('click', () => {
    selectedRarities = new Set(ALL_RARITIES);
    onFilterChanged();
  });

  ui['preset-six'].addEventListener('click', () => {
    selectedRarities = new Set([6]);
    onFilterChanged();
  });

  ui['new-board-button'].addEventListener('click', () => startNewBoard());
  ui['play-again-button'].addEventListener('click', () => startNewBoard());
  ui['reveal-button'].addEventListener('click', () => finishGame(false));
  ui['rules-button'].addEventListener('click', () => openModal('rules-modal'));

  ui['clear-record-button'].addEventListener('click', () => {
    record = { played: 0, cleared: 0 };
    saveRecord();
    renderRecord();
  });

  ui['picker-clear-button'].addEventListener('click', () => {
    if (!activeCell) return;
    placed.delete(`${activeCell.row},${activeCell.col}`);
    closeModal('picker-modal');
    renderBoard();
    updateMetrics();
  });

  ui['picker-search'].addEventListener('input', () => {
    ui['picker-feedback'].hidden = true;
    renderPickerOptions();
  });

  ui['picker-search'].addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!pickerOptions.length) return;
      const nodes = ui['picker-list'].querySelectorAll('.picker-option');
      const step = e.key === 'ArrowDown' ? 1 : -1;
      let next = pickerHighlight;
      for (let i = 0; i < nodes.length; i++) {
        next = (next + step + nodes.length) % nodes.length;
        if (!nodes[next].disabled) {
          updatePickerHighlight(next);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (pickerHighlight >= 0 && pickerHighlight < pickerOptions.length) {
        const nodes = ui['picker-list'].querySelectorAll('.picker-option');
        if (nodes[pickerHighlight] && !nodes[pickerHighlight].disabled) {
          submitPickerOption(pickerOptions[pickerHighlight]);
        }
      }
    }
  });

  // 弹窗关闭按钮与遮罩点击
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  for (const id of ['picker-modal', 'note-modal', 'solutions-modal', 'rules-modal']) {
    $(id).addEventListener('click', (e) => {
      if (e.target === $(id)) closeModal(id);
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    for (const id of ['note-modal', 'solutions-modal', 'rules-modal', 'picker-modal']) {
      if (!$(id).hidden) {
        closeModal(id);
        break;
      }
    }
  });

  // 初始化
  maxFeasibleSize = engine.getMaxFeasibleSize(data, currentPool);
  if (maxFeasibleSize >= 2 && selectedSize > maxFeasibleSize) {
    selectedSize = maxFeasibleSize;
  }
  renderRecord();
  renderRarityControls();
  renderSizeControls();
  startNewBoard();
})();
