(() => {
  'use strict';

  const data = window.ART_GAME_DATA;
  const engine = window.ArtEngine;
  const $ = (id) => document.getElementById(id);

  const ui = Object.fromEntries([
    'data-status', 'rules-button', 'settings-panel', 'settings-summary', 'pool-count',
    'rarity-filter', 'preset-all', 'preset-five-plus', 'preset-six',
    'max-guesses-range', 'max-guesses-value', 'hint-interval-range', 'hint-interval-value',
    'skins-on', 'skins-off', 'attempts-text', 'zoom-text', 'next-round-button', 'give-up-button',
    'notice-banner', 'stage-title', 'art-source-badge', 'canvas-frame', 'art-canvas',
    'full-art-image', 'stage-loading', 'loading-text', 'loading-progress', 'stage-error',
    'error-text', 'retry-image-button', 'skip-image-button', 'result-card', 'result-badge',
    'result-step', 'result-avatar', 'result-name', 'result-meta', 'result-art-label',
    'archive-link', 'play-again-button', 'answer-card', 'operator-search', 'suggestions',
    'feedback', 'hints-count', 'hints-placeholder', 'hints-grid', 'guesses-count',
    'guesses-empty', 'guess-list', 'recent-empty', 'recent-list', 'record-summary',
    'clear-record-button', 'rules-modal',
  ].map((id) => [id, $(id)]));

  if (!data || !engine || !Array.isArray(data.operators) || !data.operators.length) {
    ui['data-status'].textContent = '立绘数据未加载';
    ui['notice-banner'].textContent = '未能加载立绘猜干员数据，请重新运行构建后刷新页面。';
    ui['notice-banner'].hidden = false;
    return;
  }

  const SETTINGS_KEY = 'art-guess-settings-v1';
  const RECORD_KEY = 'art-guess-record-v1';
  const ALL_RARITIES = [1, 2, 3, 4, 5, 6];
  const PREFETCH_QUEUE_SIZE = 2;
  const AVATAR_PRELOAD_CACHE_LIMIT = 16;
  const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const preloadedAvatarCache = new Map();

  const allOperators = data.operators;
  const allSearchIndex = engine.buildSearchIndex(allOperators, window.OPERATOR_SEARCH_INDEX);
  const urlTargetParam = new URLSearchParams(window.location.search).get('target') || '';
  const forcedTarget = urlTargetParam ? engine.findTargetByQuery(allOperators, allSearchIndex, urlTargetParam) : null;

  function readSettings() {
    const defaults = {
      rarities: [...ALL_RARITIES],
      maxGuesses: 6,
      hintInterval: 3,
      includeSkins: true,
    };
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return defaults;
      const validRarities = Array.isArray(saved.rarities)
        ? saved.rarities.map(Number).filter((r) => ALL_RARITIES.includes(r))
        : [];
      return {
        rarities: validRarities.length ? [...new Set(validRarities)].sort((a, b) => a - b) : defaults.rarities,
        maxGuesses: Math.min(15, Math.max(3, Number(saved.maxGuesses) || defaults.maxGuesses)),
        hintInterval: Math.min(5, Math.max(1, Number(saved.hintInterval) || defaults.hintInterval)),
        includeSkins: typeof saved.includeSkins === 'boolean' ? saved.includeSkins : defaults.includeSkins,
      };
    } catch (_) {
      return defaults;
    }
  }

  function readRecord() {
    try {
      const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          played: Number(saved.played) || 0,
          won: Number(saved.won) || 0,
          recent: Array.isArray(saved.recent) ? saved.recent.slice(-5) : [],
        };
      }
    } catch (_) {}
    return { played: 0, won: 0, recent: [] };
  }

  const settings = readSettings();
  let selectedRarities = new Set(settings.rarities);
  let maxGuesses = settings.maxGuesses;
  let hintInterval = settings.hintInterval;
  let includeSkins = settings.includeSkins;
  let record = readRecord();

  let currentPool = engine.getPoolByRarities(allOperators, selectedRarities);
  let searchPool = currentPool;
  let poolSearchIndex = engine.buildSearchIndex(searchPool, window.OPERATOR_SEARCH_INDEX);

  let targetOperator = null;
  let selectedArt = null;
  let loadedImage = null;
  let cropCenter = { cx: 0.5, cy: 0.5 };
  let guesses = [];
  let gameWon = false;
  let gameOver = false;
  let userGaveUp = false;
  let loadSeq = 0;
  let usedForcedTargetOnce = false;
  let prefetchQueue = [];
  let prefetchEpoch = 0;
  let prefetchChain = Promise.resolve();

  let currentSuggestions = [];
  let highlightedIndex = -1;

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        rarities: [...selectedRarities].sort((a, b) => a - b),
        maxGuesses,
        hintInterval,
        includeSkins,
      }));
    } catch (_) {}
  }

  function saveRecord() {
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(record));
    } catch (_) {}
  }

  function setNotice(message) {
    if (!message) {
      ui['notice-banner'].hidden = true;
      ui['notice-banner'].textContent = '';
      return;
    }
    ui['notice-banner'].textContent = message;
    ui['notice-banner'].hidden = false;
  }

  function setFeedback(message, isInfo = false) {
    if (!message) {
      ui['feedback'].hidden = true;
      ui['feedback'].textContent = '';
      return;
    }
    ui['feedback'].textContent = message;
    ui['feedback'].classList.toggle('is-info', isInfo);
    ui['feedback'].hidden = false;
  }

  function getWrongCount() {
    return Math.max(0, guesses.length - (gameWon ? 1 : 0));
  }

  function isFinished() {
    return gameWon || gameOver || userGaveUp;
  }

  function renderSettingsUI() {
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
          onPoolSettingsChanged();
        });
        return btn;
      }));
    }

    for (const btn of ui['rarity-filter'].children) {
      const r = Number(btn.dataset.rarity);
      btn.setAttribute('aria-pressed', String(selectedRarities.has(r)));
    }

    const sorted = [...selectedRarities].sort((a, b) => a - b);
    const isAll = sorted.length === 6;
    const isSix = sorted.length === 1 && sorted[0] === 6;
    const isFivePlus = sorted.length === 2 && sorted[0] === 5 && sorted[1] === 6;
    ui['preset-all'].classList.toggle('is-active', isAll);
    ui['preset-six'].classList.toggle('is-active', isSix);
    ui['preset-five-plus'].classList.toggle('is-active', isFivePlus);

    ui['max-guesses-range'].value = String(maxGuesses);
    ui['max-guesses-value'].textContent = `${maxGuesses} 次`;
    ui['hint-interval-range'].value = String(hintInterval);
    ui['hint-interval-value'].textContent = `每错 ${hintInterval} 次`;
    ui['skins-on'].setAttribute('aria-pressed', String(includeSkins));
    ui['skins-off'].setAttribute('aria-pressed', String(!includeSkins));

    const rarityLabel = isAll
      ? '全部星级'
      : [...selectedRarities].sort((a, b) => b - a).map((r) => `${r}★`).join('、');
    ui['settings-summary'].textContent = `${rarityLabel} · ${includeSkins ? '含时装' : '仅精一/精二'} · ${maxGuesses} 次机会`;
    ui['pool-count'].textContent = `${currentPool.length} 名干员`;
    ui['data-status'].textContent = `${allOperators.length} 名干员`;
  }

  function rebuildSearchPool() {
    const map = new Map(currentPool.map((op) => [op.name, op]));
    if (targetOperator && !map.has(targetOperator.name)) {
      map.set(targetOperator.name, targetOperator);
    }
    searchPool = [...map.values()];
    poolSearchIndex = engine.buildSearchIndex(searchPool, window.OPERATOR_SEARCH_INDEX);
  }

  function setImageWithFallback(imgEl, sources) {
    engine.applyImageWithFallback(imgEl, sources);
  }

  function preloadOperatorAvatar(operator) {
    if (!operator || !operator.name) return;
    const sources = engine.getAvatarImageSources(operator.name, operator.rarity);
    const cacheKey = sources.primary || sources.fallback;
    if (!cacheKey || preloadedAvatarCache.has(cacheKey)) return;
    const img = new Image();
    img.decoding = 'async';
    engine.applyImageWithFallback(img, sources);
    preloadedAvatarCache.set(cacheKey, img);
    if (preloadedAvatarCache.size > AVATAR_PRELOAD_CACHE_LIMIT) {
      const oldestKey = preloadedAvatarCache.keys().next().value;
      preloadedAvatarCache.delete(oldestKey);
    }
  }

  function getPoolSignature() {
    return `${[...selectedRarities].sort((a, b) => a - b).join(',')}|${includeSkins ? '1' : '0'}`;
  }

  function clearPrefetchedRound() {
    prefetchEpoch += 1;
    prefetchQueue = [];
    prefetchChain = Promise.resolve();
  }

  function onPoolSettingsChanged() {
    currentPool = engine.getPoolByRarities(allOperators, selectedRarities);
    clearPrefetchedRound();
    saveSettings();
    renderSettingsUI();
    startNewRound();
  }

  function renderRecord() {
    ui['record-summary'].textContent = `已完成 ${record.played} 局 · 猜中 ${record.won} 局`;
    const recent = record.recent || [];
    ui['recent-empty'].hidden = recent.length > 0;
    ui['recent-list'].hidden = recent.length === 0;
    ui['recent-list'].replaceChildren(...recent.slice().reverse().map((item) => {
      const li = document.createElement('li');
      li.className = 'recent-item';
      const left = document.createElement('div');
      left.className = 'recent-item-left';
      const tag = document.createElement('span');
      tag.className = `recent-tag ${item.won ? 'is-win' : 'is-lose'}`;
      tag.textContent = item.won ? '猜中' : (item.gaveUp ? '放弃' : '未中');
      const nameEl = document.createElement('strong');
      nameEl.textContent = item.name;
      left.append(tag, nameEl);

      const meta = document.createElement('span');
      meta.className = 'recent-item-meta';
      meta.textContent = `${item.artLabel || '立绘'} · ${item.guesses}/${item.maxGuesses} 次`;
      li.append(left, meta);
      return li;
    }));
  }

  function renderStatusBar() {
    const finished = isFinished();
    const zoom = engine.calcZoom(getWrongCount(), finished);
    ui['attempts-text'].textContent = `${guesses.length} / ${maxGuesses}`;
    ui['zoom-text'].textContent = finished ? '完整立绘' : `${zoom}× 局部`;
    ui['give-up-button'].disabled = !targetOperator || finished;

    if (finished && selectedArt) {
      ui['stage-title'].textContent = '完整立绘';
      ui['art-source-badge'].textContent = selectedArt.label;
      ui['art-source-badge'].hidden = false;
    } else {
      ui['stage-title'].textContent = '局部立绘';
      ui['art-source-badge'].hidden = true;
    }
  }

  function renderHints() {
    const wrongCount = getWrongCount();
    const displayed = targetOperator ? engine.getDisplayedHints(targetOperator, wrongCount, hintInterval) : [];
    const total = 5;
    ui['hints-count'].textContent = `${displayed.length} / ${total}`;

    if (!displayed.length) {
      const remain = Math.max(1, hintInterval - (wrongCount % hintInterval));
      ui['hints-placeholder'].textContent = isFinished()
        ? '本局未解锁额外提示。'
        : `再猜错 ${remain} 次解锁第一条档案线索（职业）。`;
      ui['hints-placeholder'].hidden = false;
      ui['hints-grid'].hidden = true;
      return;
    }

    ui['hints-placeholder'].hidden = true;
    ui['hints-grid'].hidden = false;
    ui['hints-grid'].replaceChildren(...displayed.map((hint) => {
      const card = document.createElement('div');
      card.className = 'hint-item';
      const label = document.createElement('div');
      label.className = 'hint-label';
      label.textContent = hint.label;
      const value = document.createElement('div');
      value.className = 'hint-value';
      value.textContent = hint.value;
      card.append(label, value);
      return card;
    }));
  }

  function renderGuesses() {
    ui['guesses-count'].textContent = String(guesses.length);
    ui['guesses-empty'].hidden = guesses.length > 0;
    ui['guess-list'].hidden = guesses.length === 0;
    ui['guess-list'].replaceChildren(...guesses.map((op) => {
      const isRight = targetOperator && op.name === targetOperator.name;
      const chip = document.createElement('div');
      chip.className = `guess-chip${isRight ? ' is-correct' : ''}`;
      const img = document.createElement('img');
      img.className = 'guess-avatar';
      setImageWithFallback(img, engine.getAvatarImageSources(op.name, op.rarity));
      img.alt = op.name;
      img.loading = 'lazy';
      const name = document.createElement('span');
      name.textContent = op.name;
      chip.append(img, name);
      return chip;
    }));
  }

  function clearImageElement(imgEl) {
    if (!imgEl) return;
    imgEl.onload = null;
    imgEl.onerror = null;
    delete imgEl.dataset.fallbackApplied;
    imgEl.src = TRANSPARENT_PIXEL;
    imgEl.alt = '';
  }

  function renderResultCard() {
    const finished = isFinished();
    ui['result-card'].hidden = !finished || !targetOperator;
    ui['answer-card'].hidden = finished;
    if (!finished || !targetOperator) {
      clearImageElement(ui['result-avatar']);
      return;
    }

    ui['result-badge'].textContent = gameWon ? '猜中了' : (userGaveUp ? '已放弃' : '次数用尽');
    ui['result-badge'].className = `result-badge ${gameWon ? 'is-win' : 'is-lose'}`;
    ui['result-step'].textContent = `用时 ${guesses.length} / ${maxGuesses} 次`;

    setImageWithFallback(ui['result-avatar'], engine.getAvatarImageSources(targetOperator.name, targetOperator.rarity));
    ui['result-avatar'].alt = targetOperator.name;
    ui['result-name'].textContent = targetOperator.name;
    ui['result-meta'].textContent = [
      `${targetOperator.rarity}★`,
      targetOperator.profession,
      targetOperator.race,
      targetOperator.birthplace,
    ].filter(Boolean).join(' · ');
    ui['result-art-label'].textContent = selectedArt ? `本局立绘：${selectedArt.label}` : '';

    if (targetOperator.archive) {
      ui['archive-link'].href = targetOperator.archive;
      ui['archive-link'].hidden = false;
    } else {
      ui['archive-link'].hidden = true;
    }
  }

  // ---------- Canvas 渲染与非透明中心检测 ----------
  function updateCanvasSize() {
    const frame = ui['canvas-frame'];
    const canvas = ui['art-canvas'];
    if (!frame || !canvas) return;
    const maxW = Math.min(Math.max(260, frame.clientWidth - 2), 600);
    let w = maxW;
    let h = maxW;
    if (loadedImage && loadedImage.naturalWidth > 0) {
      const ratio = loadedImage.naturalHeight / loadedImage.naturalWidth;
      w = maxW;
      h = Math.min(600, Math.max(260, Math.round(w * ratio)));
    }
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  function detectOpaqueCenter() {
    const canvas = ui['art-canvas'];
    if (!canvas || !loadedImage) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(loadedImage, 0, 0, cw, ch);
    const picked = engine.pickOpaqueCenter(
      (px, py) => ctx.getImageData(px, py, 1, 1).data[3],
      cw,
      ch,
      engine.MAX_ALPHA_RETRIES,
    );
    cropCenter = { cx: picked.cx, cy: picked.cy };
  }

  function renderCanvas() {
    const finished = isFinished();
    ui['art-canvas'].hidden = finished;
    ui['full-art-image'].hidden = !finished;
    if (finished || !loadedImage) return;

    const canvas = ui['art-canvas'];
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const zoom = engine.calcZoom(getWrongCount(), false);
    const { imgX, imgY, zoomW, zoomH } = engine.computeCropTransform({
      imgWidth: loadedImage.naturalWidth,
      imgHeight: loadedImage.naturalHeight,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      zoom,
      cx: cropCenter.cx,
      cy: cropCenter.cy,
    });

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(loadedImage, 0, 0, loadedImage.naturalWidth, loadedImage.naturalHeight, imgX, imgY, zoomW, zoomH);
  }

  function loadImageElement(url, withCors) {
    return new Promise((resolve, reject) => {
      if (!url) {
        reject(new Error('Empty image URL'));
        return;
      }
      const img = new Image();
      if (withCors) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
  }

  async function loadArtWithFallback(filename, onProgress) {
    const attempts = engine.buildArtLoadAttempts(filename);

    let lastError = null;
    for (const attempt of attempts) {
      if (onProgress) onProgress(attempt.progress);
      try {
        const img = await loadImageElement(attempt.url, attempt.cors);
        return { img, url: attempt.url, cors: attempt.cors };
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('All art sources failed');
  }

  function pickRandomNextOperator(excludeNames) {
    if (!currentPool.length) return null;
    if (currentPool.length === 1) return currentPool[0];
    const excluded = excludeNames instanceof Set
      ? excludeNames
      : new Set(excludeNames ? [excludeNames] : []);
    const candidates = excluded.size
      ? currentPool.filter((op) => !excluded.has(op.name))
      : currentPool;
    const pool = candidates.length ? candidates : currentPool;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function schedulePrefetchNextRound() {
    if (!currentPool.length) {
      clearPrefetchedRound();
      return;
    }
    const poolSignature = getPoolSignature();
    prefetchQueue = prefetchQueue.filter((item) => item.poolSignature === poolSignature);

    while (prefetchQueue.length < PREFETCH_QUEUE_SIZE) {
      const excluded = new Set(
        [targetOperator ? targetOperator.name : '', ...prefetchQueue.map((item) => item.operator.name)].filter(Boolean),
      );
      const nextOp = pickRandomNextOperator(excluded);
      if (!nextOp) break;
      const nextArt = engine.selectWeightedArt(nextOp, includeSkins);
      if (!nextArt) break;

      const epoch = prefetchEpoch;
      let resolveItem;
      const promise = new Promise((resolve) => {
        resolveItem = resolve;
      });
      const entry = {
        poolSignature,
        operator: nextOp,
        art: nextArt,
        promise,
      };
      prefetchQueue.push(entry);
      // 串行依次预加载队列中的下一题与再下一题，避免并发抢占带宽
      prefetchChain = prefetchChain.then(async () => {
        if (epoch !== prefetchEpoch) {
          resolveItem(null);
          return;
        }
        const result = await loadArtWithFallback(nextArt.filename).catch(() => null);
        if (epoch === prefetchEpoch) preloadOperatorAvatar(nextOp);
        resolveItem(result);
      });
    }
  }

  async function loadCurrentArt(prefetchedPromise = null) {
    const seq = ++loadSeq;
    loadedImage = null;
    ui['stage-error'].hidden = true;
    ui['stage-loading'].hidden = false;
    ui['loading-text'].textContent = '正在加载立绘…';
    ui['loading-progress'].style.width = '20%';
    ui['art-canvas'].hidden = false;
    ui['full-art-image'].hidden = true;
    clearImageElement(ui['full-art-image']);

    if (!targetOperator || !selectedArt) {
      ui['stage-loading'].hidden = true;
      return;
    }

    preloadOperatorAvatar(targetOperator);
    ui['full-art-image'].alt = `${targetOperator.name} ${selectedArt.label}`;

    let loaded = null;
    if (prefetchedPromise) {
      try {
        loaded = await prefetchedPromise;
      } catch {
        loaded = null;
      }
    }

    if (seq !== loadSeq) return;

    if (!loaded) {
      try {
        loaded = await loadArtWithFallback(selectedArt.filename, (pct) => {
          if (seq === loadSeq) ui['loading-progress'].style.width = pct;
        });
      } catch {
        if (seq !== loadSeq) return;
        ui['stage-loading'].hidden = true;
        ui['stage-error'].hidden = false;
        ui['error-text'].textContent = `立绘加载失败（${selectedArt.filename}），可重试或换一题。`;
        return;
      }
    }

    if (seq !== loadSeq) return;
    loadedImage = loaded.img;
    // 保持与 Canvas 加载一致的 CORS 模式，确保完整立绘 0ms 复用浏览器内存缓存，绝不二次下载
    if (loaded.cors) {
      ui['full-art-image'].crossOrigin = 'anonymous';
    } else {
      ui['full-art-image'].removeAttribute('crossorigin');
    }
    ui['full-art-image'].src = loaded.url;
    ui['loading-progress'].style.width = '82%';
    ui['loading-text'].textContent = '正在裁切局部视野…';

    updateCanvasSize();
    detectOpaqueCenter();
    renderCanvas();

    ui['loading-progress'].style.width = '100%';
    setTimeout(() => {
      if (seq === loadSeq) {
        ui['stage-loading'].hidden = true;
        schedulePrefetchNextRound();
      }
    }, 120);
  }

  // ---------- 局生命周期与作答 ----------
  function finishRound(won, gaveUp = false) {
    if (isFinished()) return;
    gameWon = won;
    userGaveUp = gaveUp;
    gameOver = !won;

    record.played += 1;
    if (won) record.won += 1;
    record.recent = [
      ...(record.recent || []),
      {
        name: targetOperator.name,
        artLabel: selectedArt ? selectedArt.label : '',
        won,
        gaveUp,
        guesses: guesses.length,
        maxGuesses,
      },
    ].slice(-5);
    saveRecord();
    renderRecord();
    renderStatusBar();
    renderHints();
    renderGuesses();
    renderResultCard();
    renderCanvas();
    closeSuggestions();
    if (!ui['result-card'].hidden) {
      ui['result-card'].focus({ preventScroll: true });
    }
  }

  function submitOperator(op) {
    if (!op || !targetOperator || isFinished()) return;
    if (guesses.some((item) => item.name === op.name)) {
      setFeedback(`已经猜过「${op.name}」了，请换一位干员。`, true);
      return;
    }

    setFeedback('');
    guesses.push(op);
    ui['operator-search'].value = '';
    closeSuggestions();

    if (op.name === targetOperator.name) {
      finishRound(true, false);
      return;
    }

    if (guesses.length >= maxGuesses) {
      finishRound(false, false);
      return;
    }

    renderStatusBar();
    renderHints();
    renderGuesses();
    renderCanvas();
  }

  function startNewRound() {
    guesses = [];
    gameWon = false;
    gameOver = false;
    userGaveUp = false;
    setFeedback('');
    setNotice('');
    ui['operator-search'].value = '';
    closeSuggestions();

    if (!currentPool.length) {
      targetOperator = null;
      selectedArt = null;
      setNotice('当前星级筛选下没有可用干员，请至少勾选一个星级。');
      renderStatusBar();
      renderHints();
      renderGuesses();
      renderResultCard();
      return;
    }

    let prefetchedPromise = null;
    const poolSignature = getPoolSignature();
    prefetchQueue = prefetchQueue.filter((item) => item.poolSignature === poolSignature);

    if (forcedTarget && !usedForcedTargetOnce) {
      usedForcedTargetOnce = true;
      targetOperator = forcedTarget;
      selectedArt = engine.selectWeightedArt(targetOperator, includeSkins);
      setNotice(`已通过链接参数定向至干员：${forcedTarget.name}`);
    } else if (urlTargetParam && !forcedTarget && !usedForcedTargetOnce) {
      usedForcedTargetOnce = true;
      setNotice(`未找到链接指定的干员「${urlTargetParam}」，已随机出题。`);
      targetOperator = pickRandomNextOperator('');
      selectedArt = engine.selectWeightedArt(targetOperator, includeSkins);
    } else if (prefetchQueue.length > 0) {
      const nextRound = prefetchQueue.shift();
      targetOperator = nextRound.operator;
      selectedArt = nextRound.art;
      prefetchedPromise = nextRound.promise;
    } else {
      clearPrefetchedRound();
      targetOperator = pickRandomNextOperator(targetOperator ? targetOperator.name : '');
      selectedArt = engine.selectWeightedArt(targetOperator, includeSkins);
    }

    rebuildSearchPool();
    renderStatusBar();
    renderHints();
    renderGuesses();
    renderResultCard();
    loadCurrentArt(prefetchedPromise);
  }

  // ---------- 搜索建议 ----------
  function closeSuggestions() {
    currentSuggestions = [];
    highlightedIndex = -1;
    ui['suggestions'].hidden = true;
    ui['suggestions'].replaceChildren();
    ui['operator-search'].setAttribute('aria-expanded', 'false');
  }

  function updateHighlight(nextIndex) {
    if (!currentSuggestions.length) {
      highlightedIndex = -1;
      return;
    }
    highlightedIndex = (nextIndex + currentSuggestions.length) % currentSuggestions.length;
    const buttons = ui['suggestions'].children;
    for (let i = 0; i < buttons.length; i++) {
      const active = i === highlightedIndex;
      buttons[i].setAttribute('aria-selected', String(active));
      if (active) buttons[i].scrollIntoView({ block: 'nearest' });
    }
  }

  function renderSuggestions() {
    const query = ui['operator-search'].value;
    if (!query.trim() || isFinished()) {
      closeSuggestions();
      return;
    }
    const matches = engine.searchOperators(searchPool, poolSearchIndex, query, 10);
    currentSuggestions = matches;
    highlightedIndex = matches.length ? 0 : -1;

    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'suggestion-item is-used';
      empty.textContent = '当前星级范围内未找到匹配干员';
      ui['suggestions'].replaceChildren(empty);
      ui['suggestions'].hidden = false;
      ui['operator-search'].setAttribute('aria-expanded', 'true');
      return;
    }

    const guessedNames = new Set(guesses.map((g) => g.name));
    ui['suggestions'].replaceChildren(...matches.map((item, idx) => {
      const op = item.operator;
      const used = guessedNames.has(op.name);
      const extEntry = (window.OPERATOR_SEARCH_INDEX || {})[engine.normalizeSearch(op.name)] || {};
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'option';
      btn.className = `suggestion-item${used ? ' is-used' : ''}`;
      btn.disabled = used;
      btn.setAttribute('aria-selected', String(idx === highlightedIndex));

      const main = document.createElement('span');
      main.className = 'suggestion-main';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'suggestion-name';
      nameSpan.textContent = op.name;
      main.append(nameSpan);
      if (extEntry.aliases && extEntry.aliases.length) {
        const aliasSpan = document.createElement('span');
        aliasSpan.className = 'suggestion-alias';
        aliasSpan.textContent = extEntry.aliases.slice(0, 2).join(' / ');
        main.append(aliasSpan);
      }

      const meta = document.createElement('span');
      meta.className = 'suggestion-meta';
      meta.textContent = used ? '已猜' : `${op.rarity}★ ${op.profession}`;
      btn.append(main, meta);

      btn.addEventListener('mousedown', (event) => {
        event.preventDefault();
        if (!used) submitOperator(op);
      });
      return btn;
    }));

    ui['suggestions'].hidden = false;
    ui['operator-search'].setAttribute('aria-expanded', 'true');
  }

  // ---------- 事件绑定 ----------
  ui['preset-all'].addEventListener('click', () => {
    selectedRarities = new Set(ALL_RARITIES);
    onPoolSettingsChanged();
  });
  ui['preset-five-plus'].addEventListener('click', () => {
    selectedRarities = new Set([5, 6]);
    onPoolSettingsChanged();
  });
  ui['preset-six'].addEventListener('click', () => {
    selectedRarities = new Set([6]);
    onPoolSettingsChanged();
  });

  ui['max-guesses-range'].addEventListener('input', (event) => {
    maxGuesses = Math.min(15, Math.max(3, Number(event.target.value) || 6));
    saveSettings();
    renderSettingsUI();
    if (!isFinished() && guesses.length >= maxGuesses) {
      finishRound(false, false);
    } else {
      renderStatusBar();
    }
  });

  ui['hint-interval-range'].addEventListener('input', (event) => {
    hintInterval = Math.min(5, Math.max(1, Number(event.target.value) || 3));
    saveSettings();
    renderSettingsUI();
    renderHints();
  });

  ui['skins-on'].addEventListener('click', () => {
    if (includeSkins) return;
    includeSkins = true;
    clearPrefetchedRound();
    saveSettings();
    renderSettingsUI();
    startNewRound();
  });
  ui['skins-off'].addEventListener('click', () => {
    if (!includeSkins) return;
    includeSkins = false;
    clearPrefetchedRound();
    saveSettings();
    renderSettingsUI();
    startNewRound();
  });

  ui['next-round-button'].addEventListener('click', () => startNewRound());
  ui['play-again-button'].addEventListener('click', () => startNewRound());
  ui['give-up-button'].addEventListener('click', () => finishRound(false, true));
  ui['retry-image-button'].addEventListener('click', () => loadCurrentArt());
  ui['skip-image-button'].addEventListener('click', () => startNewRound());

  ui['operator-search'].addEventListener('input', () => {
    setFeedback('');
    renderSuggestions();
  });

  ui['operator-search'].addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (ui['suggestions'].hidden) renderSuggestions();
      else updateHighlight(highlightedIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!ui['suggestions'].hidden) updateHighlight(highlightedIndex - 1);
    } else if (event.key === 'Escape') {
      closeSuggestions();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (currentSuggestions.length && highlightedIndex >= 0) {
        const picked = currentSuggestions[highlightedIndex].operator;
        submitOperator(picked);
      } else {
        const direct = engine.findTargetByQuery(searchPool, poolSearchIndex, ui['operator-search'].value);
        if (direct) submitOperator(direct);
        else if (ui['operator-search'].value.trim()) {
          setFeedback('当前星级范围内未找到该干员，请从候选中选择。');
        }
      }
    }
  });

  document.addEventListener('click', (event) => {
    if (!ui['operator-search'].contains(event.target) && !ui['suggestions'].contains(event.target)) {
      closeSuggestions();
    }
  });

  ui['clear-record-button'].addEventListener('click', () => {
    record = { played: 0, won: 0, recent: [] };
    saveRecord();
    renderRecord();
  });

  // 规则弹窗
  function openModal(modal) {
    modal.hidden = false;
  }
  function closeModal(modal) {
    modal.hidden = true;
  }
  ui['rules-button'].addEventListener('click', () => openModal(ui['rules-modal']));
  ui['rules-modal'].addEventListener('click', (event) => {
    if (event.target === ui['rules-modal'] || event.target.closest('[data-close-modal]')) {
      closeModal(ui['rules-modal']);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !ui['rules-modal'].hidden) {
      closeModal(ui['rules-modal']);
      return;
    }
    if (event.key !== 'Enter' || event.repeat || !isFinished()) return;
    if (!ui['rules-modal'].hidden) return;
    const target = event.target;
    if (target && typeof target.closest === 'function'
      && target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    startNewRound();
    ui['operator-search'].focus({ preventScroll: true });
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (loadedImage && !isFinished()) {
        updateCanvasSize();
        renderCanvas();
      }
    }, 100);
  });

  renderSettingsUI();
  renderRecord();
  startNewRound();
})();
