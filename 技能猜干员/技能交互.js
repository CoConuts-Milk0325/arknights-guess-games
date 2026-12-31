(() => {
  'use strict';

  const data = window.SKILL_GAME_DATA;
  const engine = window.SkillEngine;
  const $ = (id) => document.getElementById(id);

  const ui = Object.fromEntries([
    'data-status', 'rules-button', 'settings-panel', 'settings-summary', 'pool-count',
    'rarity-filter', 'preset-all', 'preset-five-plus', 'preset-six',
    'max-guesses-range', 'max-guesses-value', 'hint-interval-range', 'hint-interval-value',
    'attempts-text', 'eligible-text', 'next-round-button', 'give-up-button', 'notice-banner',
    'skill-slot-badge', 'icon-stage', 'skill-icon-image', 'skill-reveal', 'skill-reveal-slot',
    'skill-reveal-name', 'stage-loading', 'stage-error', 'error-text', 'retry-image-button',
    'skip-image-button', 'result-card', 'result-badge', 'result-step', 'result-avatar',
    'result-name', 'result-meta', 'result-skill-label', 'archive-link', 'play-again-button',
    'answer-card', 'operator-search', 'suggestions', 'feedback', 'hints-count',
    'hints-placeholder', 'hints-grid', 'guesses-count', 'guesses-empty', 'guess-list',
    'recent-empty', 'recent-list', 'record-summary', 'clear-record-button', 'rules-modal',
  ].map((id) => [id, $(id)]));

  if (!data || !engine || !Array.isArray(data.operators) || !data.operators.length) {
    ui['data-status'].textContent = '技能数据未加载';
    ui['notice-banner'].textContent = '未能加载技能猜干员数据，请重新运行构建后刷新页面。';
    ui['notice-banner'].hidden = false;
    return;
  }

  const SETTINGS_KEY = 'skill-guess-settings-v1';
  const RECORD_KEY = 'skill-guess-record-v1';
  const ALL_RARITIES = [1, 2, 3, 4, 5, 6];
  const PREFETCH_QUEUE_SIZE = 2;
  const AVATAR_PRELOAD_CACHE_LIMIT = 16;
  const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const preloadedAvatarCache = new Map();

  const allOperators = data.operators;
  const allSkillOperators = allOperators.filter((op) => Array.isArray(op.skills) && op.skills.length > 0);
  const totalSkillCount = allSkillOperators.reduce((sum, op) => sum + op.skills.length, 0);
  const allSearchIndex = engine.buildSearchIndex(allOperators, window.OPERATOR_SEARCH_INDEX);

  const urlTargetParam = new URLSearchParams(window.location.search).get('target') || '';
  const forcedTarget = urlTargetParam ? engine.findTargetByQuery(allOperators, allSearchIndex, urlTargetParam) : null;

  function readSettings() {
    const defaults = {
      rarities: [...ALL_RARITIES],
      maxGuesses: 6,
      hintInterval: 3,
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
  let record = readRecord();

  let eligiblePool = engine.getEligibleOperators(allOperators, selectedRarities);
  let searchPool = eligiblePool;
  let searchPoolIndex = engine.buildSearchIndex(searchPool, window.OPERATOR_SEARCH_INDEX);

  let targetOperator = null;
  let targetSkill = null;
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

  function rebuildSearchPool() {
    const map = new Map(eligiblePool.map((op) => [op.name, op]));
    if (targetOperator && !map.has(targetOperator.name)) {
      map.set(targetOperator.name, targetOperator);
    }
    searchPool = [...map.values()];
    searchPoolIndex = engine.buildSearchIndex(searchPool, window.OPERATOR_SEARCH_INDEX);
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

    const rarityLabel = isAll
      ? '全部星级'
      : [...selectedRarities].sort((a, b) => b - a).map((r) => `${r}★`).join('、');
    ui['settings-summary'].textContent = `${rarityLabel} · ${maxGuesses} 次机会`;
    ui['pool-count'].textContent = `${eligiblePool.length} 名可出题`;
    ui['data-status'].textContent = `${allSkillOperators.length} 名干员 · ${totalSkillCount} 技能`;
  }

  function getPoolSignature() {
    return [...selectedRarities].sort((a, b) => a - b).join(',');
  }

  function clearPrefetchedRounds() {
    prefetchEpoch += 1;
    prefetchQueue = [];
    prefetchChain = Promise.resolve();
  }

  function onPoolSettingsChanged() {
    eligiblePool = engine.getEligibleOperators(allOperators, selectedRarities);
    clearPrefetchedRounds();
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
      meta.textContent = `${item.skillLabel || '技能'} · ${item.guesses}/${item.maxGuesses} 次`;
      li.append(left, meta);
      return li;
    }));
  }

  function renderStatusBar() {
    const finished = isFinished();
    ui['attempts-text'].textContent = `${guesses.length} / ${maxGuesses}`;
    ui['eligible-text'].textContent = `${eligiblePool.length} 名`;
    ui['give-up-button'].disabled = !targetOperator || finished;

    if (finished && targetSkill) {
      const slot = engine.formatSkillSlot(targetSkill.index);
      ui['skill-slot-badge'].textContent = slot;
      ui['skill-slot-badge'].hidden = false;
      ui['skill-reveal-slot'].textContent = slot;
      ui['skill-reveal-name'].textContent = targetSkill.name;
      ui['skill-reveal'].hidden = false;
    } else {
      ui['skill-slot-badge'].hidden = true;
      ui['skill-reveal'].hidden = true;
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
    ui['answer-card'].hidden = finished || !targetOperator;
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
    ui['result-skill-label'].textContent = targetSkill
      ? `${engine.formatSkillSlot(targetSkill.index)} · ${targetSkill.name}`
      : '';

    if (targetOperator.archive) {
      ui['archive-link'].href = targetOperator.archive;
      ui['archive-link'].hidden = false;
    } else {
      ui['archive-link'].hidden = true;
    }
  }

  function loadSkillImageUrl(url, withCors = false) {
    return new Promise((resolve, reject) => {
      if (!url) {
        reject(new Error('Empty skill icon URL'));
        return;
      }
      const img = new Image();
      if (withCors) img.crossOrigin = 'anonymous';
      img.onload = () => resolve({ url, cors: withCors });
      img.onerror = () => reject(new Error('Skill icon load failed'));
      img.src = url;
    });
  }

  async function loadSkillIconWithFallback(skillName) {
    const sources = engine.getSkillIconSources(skillName);
    if (sources.primary) {
      try {
        return await loadSkillImageUrl(sources.primary, true);
      } catch {}
    }
    if (sources.fallback) {
      return await loadSkillImageUrl(sources.fallback, false);
    }
    throw new Error('All skill icon sources failed');
  }

  function pickRandomNextSkillRound(excludedNames) {
    if (!eligiblePool.length) return null;
    const candidates = excludedNames && excludedNames.size
      ? eligiblePool.filter((op) => !excludedNames.has(op.name))
      : eligiblePool;
    const pool = candidates.length ? candidates : eligiblePool;
    return engine.selectRandomRound(pool);
  }

  function schedulePrefetchNextRounds() {
    if (!eligiblePool.length) {
      clearPrefetchedRounds();
      return;
    }
    const poolSignature = getPoolSignature();
    prefetchQueue = prefetchQueue.filter((item) => item.poolSignature === poolSignature);

    while (prefetchQueue.length < PREFETCH_QUEUE_SIZE) {
      const excluded = new Set(
        [targetOperator ? targetOperator.name : '', ...prefetchQueue.map((item) => item.operator.name)].filter(Boolean),
      );
      const picked = pickRandomNextSkillRound(excluded);
      if (!picked) break;

      const epoch = prefetchEpoch;
      let resolveItem;
      const promise = new Promise((resolve) => {
        resolveItem = resolve;
      });
      const entry = {
        poolSignature,
        operator: picked.operator,
        skill: picked.skill,
        promise,
      };
      prefetchQueue.push(entry);
      prefetchChain = prefetchChain.then(async () => {
        if (epoch !== prefetchEpoch) {
          resolveItem(null);
          return;
        }
        const loaded = await loadSkillIconWithFallback(picked.skill.name).catch(() => null);
        if (epoch === prefetchEpoch) preloadOperatorAvatar(picked.operator);
        resolveItem(loaded);
      });
    }
  }

  async function loadCurrentSkillIcon(prefetchedPromise = null) {
    const seq = ++loadSeq;
    ui['stage-error'].hidden = true;
    ui['stage-loading'].hidden = false;
    ui['skill-icon-image'].hidden = true;
    clearImageElement(ui['skill-icon-image']);

    if (!targetSkill) {
      ui['stage-loading'].hidden = true;
      return;
    }

    preloadOperatorAvatar(targetOperator);

    let resolved = null;
    if (prefetchedPromise) {
      try {
        resolved = await prefetchedPromise;
      } catch {
        resolved = null;
      }
    }
    if (seq !== loadSeq) return;

    if (!resolved) {
      try {
        resolved = await loadSkillIconWithFallback(targetSkill.name);
      } catch {
        if (seq !== loadSeq) return;
        ui['skill-icon-image'].hidden = true;
        ui['stage-loading'].hidden = true;
        ui['stage-error'].hidden = false;
        ui['error-text'].textContent = `技能图标加载失败（技能_${targetSkill.name}.png），可重试或换一题。`;
        return;
      }
    }

    if (seq !== loadSeq) return;
    const img = ui['skill-icon-image'];
    img.onload = () => {
      if (seq !== loadSeq) return;
      img.hidden = false;
      ui['stage-loading'].hidden = true;
      schedulePrefetchNextRounds();
    };
    img.onerror = () => {
      if (seq !== loadSeq) return;
      img.hidden = true;
      ui['stage-loading'].hidden = true;
      ui['stage-error'].hidden = false;
      ui['error-text'].textContent = `技能图标加载失败（技能_${targetSkill.name}.png），可重试或换一题。`;
    };
    if (resolved.cors) {
      img.crossOrigin = 'anonymous';
    } else {
      img.crossOrigin = null;
      img.removeAttribute('crossorigin');
    }
    img.alt = '待猜干员的技能图标';
    img.src = resolved.url;
  }

  // ---------- 局生命周期与作答 ----------
  function finishRound(won, gaveUp = false) {
    if (isFinished() || !targetOperator) return;
    gameWon = won;
    userGaveUp = gaveUp;
    gameOver = !won;

    const skillLabel = targetSkill
      ? `${engine.formatSkillSlot(targetSkill.index)} · ${targetSkill.name}`
      : '';

    record.played += 1;
    if (won) record.won += 1;
    record.recent = [
      ...(record.recent || []),
      {
        name: targetOperator.name,
        skillLabel,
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
    const outcome = engine.evaluateGuess(op, targetOperator, guesses, maxGuesses);
    guesses.push(op);
    ui['operator-search'].value = '';
    closeSuggestions();

    if (outcome.gameWon) {
      finishRound(true, false);
      return;
    }

    if (outcome.gameOver) {
      finishRound(false, false);
      return;
    }

    renderStatusBar();
    renderHints();
    renderGuesses();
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

    let prefetchedPromise = null;
    const poolSignature = getPoolSignature();
    prefetchQueue = prefetchQueue.filter((item) => item.poolSignature === poolSignature);

    if (forcedTarget && !usedForcedTargetOnce) {
      usedForcedTargetOnce = true;
      if (forcedTarget.skills && forcedTarget.skills.length) {
        targetOperator = forcedTarget;
        targetSkill = engine.pickSkillForOperator(forcedTarget);
        setNotice(`已通过链接参数定向至干员：${forcedTarget.name}`);
      } else {
        setNotice(`链接指定的干员「${forcedTarget.name}」没有专属技能图标，已改为随机出题。`);
        const picked = engine.selectRandomRound(eligiblePool);
        targetOperator = picked ? picked.operator : null;
        targetSkill = picked ? picked.skill : null;
      }
    } else if (!urlTargetParam || usedForcedTargetOnce || forcedTarget) {
      if (prefetchQueue.length > 0) {
        const nextRound = prefetchQueue.shift();
        targetOperator = nextRound.operator;
        targetSkill = nextRound.skill;
        prefetchedPromise = nextRound.promise;
      } else {
        const excluded = targetOperator ? new Set([targetOperator.name]) : null;
        const picked = pickRandomNextSkillRound(excluded);
        targetOperator = picked ? picked.operator : null;
        targetSkill = picked ? picked.skill : null;
      }
    } else {
      usedForcedTargetOnce = true;
      setNotice(`未找到链接指定的干员「${urlTargetParam}」，已随机出题。`);
      const picked = engine.selectRandomRound(eligiblePool);
      targetOperator = picked ? picked.operator : null;
      targetSkill = picked ? picked.skill : null;
    }

    if (!targetOperator || !targetSkill) {
      setNotice('当前勾选的星级中没有含专属技能图标的干员（1★/2★ 干员无主动技能，部分 3★ 仅为通用技能），请增加 3★~6★ 范围。');
      ui['stage-loading'].hidden = true;
      ui['stage-error'].hidden = true;
      ui['skill-icon-image'].hidden = true;
      rebuildSearchPool();
      renderStatusBar();
      renderHints();
      renderGuesses();
      renderResultCard();
      return;
    }

    rebuildSearchPool();
    renderStatusBar();
    renderHints();
    renderGuesses();
    renderResultCard();
    loadCurrentSkillIcon(prefetchedPromise);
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
    if (!query.trim() || isFinished() || !targetOperator) {
      closeSuggestions();
      return;
    }
    const matches = engine.searchOperators(searchPool, searchPoolIndex, query, 10);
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

  ui['next-round-button'].addEventListener('click', () => startNewRound());
  ui['play-again-button'].addEventListener('click', () => startNewRound());
  ui['give-up-button'].addEventListener('click', () => finishRound(false, true));
  ui['retry-image-button'].addEventListener('click', () => loadCurrentSkillIcon());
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
        submitOperator(currentSuggestions[highlightedIndex].operator);
      } else {
        const direct = engine.findTargetByQuery(searchPool, searchPoolIndex, ui['operator-search'].value);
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

  ui['rules-button'].addEventListener('click', () => { ui['rules-modal'].hidden = false; });
  ui['rules-modal'].addEventListener('click', (event) => {
    if (event.target === ui['rules-modal'] || event.target.closest('[data-close-modal]')) {
      ui['rules-modal'].hidden = true;
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !ui['rules-modal'].hidden) {
      ui['rules-modal'].hidden = true;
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

  renderSettingsUI();
  renderRecord();
  startNewRound();
})();
