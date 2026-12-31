(() => {
  'use strict';

  const R2_MEDIA_ENDPOINT = 'https://assets.coconutsmilk.top';
  const MEDIA_ENDPOINT = 'https://media.prts.wiki';
  const SKILL_SLOT_LABELS = { 1: '一技能', 2: '二技能', 3: '三技能' };

  // ---------- 纯 JS UTF-8 标准 MD5（用于计算 PRTS Wiki CDN 路径） ----------
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str));
    }
    const encoded = unescape(encodeURIComponent(String(str)));
    const bytes = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) bytes[i] = encoded.charCodeAt(i);
    return bytes;
  }

  function md5Hex(input) {
    const src = toUtf8Bytes(input);
    const bitLen = src.length * 8;
    const paddedLen = (((src.length + 8) >> 6) + 1) << 6;
    const buf = new Uint8Array(paddedLen);
    buf.set(src);
    buf[src.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, bitLen >>> 0, true);
    view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;
    const M = new Uint32Array(16);

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let j = 0; j < 16; j++) {
        M[j] = view.getUint32(offset + j * 4, true);
      }
      let A = a0;
      let B = b0;
      let C = c0;
      let D = d0;

      for (let i = 0; i < 64; i++) {
        let F;
        let g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) & 15;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) & 15;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) & 15;
        }
        const sum = (A + F + K[i] + M[g]) >>> 0;
        const shift = S[i];
        const rot = ((sum << shift) | (sum >>> (32 - shift))) >>> 0;
        A = D;
        D = C;
        C = B;
        B = (B + rot) >>> 0;
      }

      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }

    const out = new Uint32Array([a0, b0, c0, d0]);
    let hex = '';
    for (let i = 0; i < 4; i++) {
      const n = out[i];
      for (let b = 0; b < 4; b++) {
        hex += ((n >>> (b * 8)) & 0xff).toString(16).padStart(2, '0');
      }
    }
    return hex;
  }

  function getR2ImageUrl(category, filename) {
    const cat = String(category || '').trim();
    const clean = String(filename || '').trim();
    if (!cat || !clean) return '';
    return `${R2_MEDIA_ENDPOINT}/${cat}/${md5Hex(clean)}.webp`;
  }

  function getPrtsImageUrl(filename) {
    const clean = String(filename || '').trim();
    if (!clean) return '';
    const hash = md5Hex(clean);
    return `${MEDIA_ENDPOINT}/${hash.slice(0, 1)}/${hash.slice(0, 2)}/${encodeURIComponent(clean)}`;
  }

  function getSkillIconFilename(skillName) {
    const clean = String(skillName || '').trim();
    if (!clean) return '';
    return `技能_${clean}.png`;
  }

  function getSkillIconSources(skillName) {
    const file = getSkillIconFilename(skillName);
    return {
      primary: getR2ImageUrl('skill', file),
      fallback: getPrtsImageUrl(file),
    };
  }

  function getPrtsSkillIconUrl(skillName) {
    return getSkillIconSources(skillName).fallback;
  }

  function getSkillIconUrl(skillName) {
    return getSkillIconSources(skillName).primary;
  }

  function getOperatorAvatarFilename(name, rarity) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return '';
    const r = Number(rarity) || 1;
    return r >= 4 ? `头像_${cleanName}_2.png` : `头像_${cleanName}.png`;
  }

  function getAvatarImageSources(name, rarity) {
    const file = getOperatorAvatarFilename(name, rarity);
    return {
      primary: getR2ImageUrl('avatar', file),
      fallback: getPrtsImageUrl(file),
    };
  }

  function getPrtsAvatarUrl(name, rarity) {
    return getAvatarImageSources(name, rarity).fallback;
  }

  function getOperatorAvatarUrl(name, rarity) {
    return getAvatarImageSources(name, rarity).primary;
  }

  function applyImageWithFallback(imgEl, sources) {
    if (!imgEl) return;
    const primary = sources && sources.primary ? sources.primary : '';
    const fallback = sources && sources.fallback ? sources.fallback : '';
    if (imgEl.dataset) delete imgEl.dataset.fallbackApplied;
    const clearCrossOrigin = () => {
      imgEl.crossOrigin = null;
      if (typeof imgEl.removeAttribute === 'function') {
        imgEl.removeAttribute('crossorigin');
      }
    };
    imgEl.onerror = () => {
      const alreadyApplied = imgEl.dataset && imgEl.dataset.fallbackApplied === '1';
      if (alreadyApplied || !fallback || imgEl.src === fallback) {
        imgEl.onerror = null;
        return;
      }
      if (imgEl.dataset) imgEl.dataset.fallbackApplied = '1';
      clearCrossOrigin();
      imgEl.src = fallback;
    };
    if (primary) {
      imgEl.crossOrigin = 'anonymous';
      imgEl.src = primary;
    } else {
      clearCrossOrigin();
      imgEl.src = fallback;
    }
  }

  function formatSkillSlot(index) {
    return SKILL_SLOT_LABELS[Number(index)] || `技能 ${index}`;
  }

  // ---------- 抽题、提示与判题 ----------
  function getEligibleOperators(operators, selectedRarities) {
    const raritySet = selectedRarities instanceof Set ? selectedRarities : new Set(selectedRarities || []);
    return (operators || []).filter(
      (op) => raritySet.has(Number(op.rarity)) && Array.isArray(op.skills) && op.skills.length > 0,
    );
  }

  function pickSkillForOperator(operator, rng = Math.random) {
    if (!operator || !Array.isArray(operator.skills) || !operator.skills.length) return null;
    const idx = Math.min(operator.skills.length - 1, Math.floor(rng() * operator.skills.length));
    return operator.skills[idx];
  }

  function selectRandomRound(eligibleOperators, rng = Math.random) {
    if (!Array.isArray(eligibleOperators) || !eligibleOperators.length) return null;
    const opIdx = Math.min(eligibleOperators.length - 1, Math.floor(rng() * eligibleOperators.length));
    const operator = eligibleOperators[opIdx];
    const skill = pickSkillForOperator(operator, rng);
    if (!skill) return null;
    return { operator, skill };
  }

  function getHints(operator) {
    if (!operator) return [];
    return [
      { label: '职业', value: operator.profession || '—' },
      { label: '星级', value: `${operator.rarity}星` },
      { label: '性别', value: operator.gender || '—' },
      { label: '种族', value: operator.race || '—' },
      { label: '出身地', value: operator.birthplace || '—' },
    ];
  }

  function getDisplayedHints(operator, wrongGuessCount, hintInterval = 3) {
    const hints = getHints(operator);
    const step = Math.max(1, Number(hintInterval) || 3);
    const count = Math.floor(Math.max(0, Number(wrongGuessCount) || 0) / step);
    return hints.slice(0, count);
  }

  // 严格按干员名判题（复刻源项目仅认干员名规则）
  function evaluateGuess(guessedOperator, targetOperator, existingGuesses, maxGuesses) {
    const correct = Boolean(guessedOperator && targetOperator && guessedOperator.name === targetOperator.name);
    const totalCount = (existingGuesses ? existingGuesses.length : 0) + 1;
    const gameWon = correct;
    const gameOver = !gameWon && totalCount >= maxGuesses;
    const wrongCount = gameWon ? totalCount - 1 : totalCount;
    return { correct, gameWon, gameOver, wrongCount, totalCount };
  }

  // ---------- 统一外号/拼音检索 ----------
  function normalizeSearch(value) {
    return String(value || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[üǖǘǚǜ]/g, 'v')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]/gu, '');
  }

  function buildSearchIndex(operators, externalIndex) {
    const ext = externalIndex || {};
    return (operators || []).map((op) => {
      const norm = normalizeSearch(op.name);
      const entry = ext[norm] || {};
      return {
        name: norm,
        aliases: (entry.aliases || []).map(normalizeSearch),
        pinyin: entry.pinyinFull || [],
        initials: entry.pinyinInitials || [],
      };
    });
  }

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

  function searchOperators(operators, searchIndex, rawQuery, limit = 12) {
    const query = normalizeSearch(rawQuery);
    if (!query) return [];
    const scored = [];
    for (let i = 0; i < operators.length; i++) {
      const s = scoreSearch(searchIndex[i], query);
      if (s > 0) scored.push({ operator: operators[i], index: i, score: s });
    }
    scored.sort((a, b) => b.score - a.score || b.operator.rarity - a.operator.rarity || a.operator.name.localeCompare(b.operator.name, 'zh-Hans-CN'));
    return scored.slice(0, limit);
  }

  function findTargetByQuery(operators, searchIndex, rawQuery) {
    const query = normalizeSearch(rawQuery);
    if (!query) return null;
    for (let i = 0; i < operators.length; i++) {
      if (searchIndex[i].name === query) return operators[i];
    }
    const matches = searchOperators(operators, searchIndex, rawQuery, 1);
    return matches.length ? matches[0].operator : null;
  }

  const SkillEngine = {
    R2_MEDIA_ENDPOINT,
    MEDIA_ENDPOINT,
    SKILL_SLOT_LABELS,
    md5Hex,
    getR2ImageUrl,
    getPrtsImageUrl,
    getSkillIconFilename,
    getSkillIconSources,
    getPrtsSkillIconUrl,
    getSkillIconUrl,
    getOperatorAvatarFilename,
    getAvatarImageSources,
    getPrtsAvatarUrl,
    getOperatorAvatarUrl,
    applyImageWithFallback,
    formatSkillSlot,
    getEligibleOperators,
    pickSkillForOperator,
    selectRandomRound,
    getHints,
    getDisplayedHints,
    evaluateGuess,
    normalizeSearch,
    buildSearchIndex,
    scoreSearch,
    searchOperators,
    findTargetByQuery,
  };

  if (typeof window !== 'undefined') {
    window.SkillEngine = SkillEngine;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SkillEngine;
  }
})();
