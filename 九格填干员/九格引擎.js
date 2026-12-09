(() => {
  'use strict';

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function getPoolByRarities(data, selectedRarities) {
    const allowed = selectedRarities instanceof Set
      ? selectedRarities
      : new Set((selectedRarities || []).map(Number));
    const pool = new Set();
    for (let i = 0; i < data.operators.length; i++) {
      if (allowed.has(Number(data.operators[i].rarity))) {
        pool.add(i);
      }
    }
    return pool;
  }

  function getActiveConditions(data, poolSet) {
    const poolSize = poolSet.size;
    if (poolSize < 2) return [];

    // 统计池中实际包含的不同星级数量，单星池不启用星级条件
    const distinctRarities = new Set();
    for (const idx of poolSet) {
      distinctRarities.add(Number(data.operators[idx].rarity));
    }

    const active = [];
    for (const cond of data.conditions) {
      if (cond.group === 'rarity' && distinctRarities.size <= 1) continue;
      const members = [];
      for (let i = 0; i < cond.members.length; i++) {
        const idx = cond.members[i];
        if (poolSet.has(idx)) members.push(idx);
      }
      if (members.length === 0 || members.length >= poolSize) continue;
      active.push({
        id: cond.id,
        group: cond.group,
        label: cond.label,
        shortLabel: cond.shortLabel,
        note: cond.note,
        members,
        memberSet: new Set(members),
      });
    }
    return active;
  }

  function hasPerfectMatching(cellCandidates) {
    const cellCount = cellCandidates.length;
    if (cellCount === 0) return [];
    for (let i = 0; i < cellCount; i++) {
      if (!cellCandidates[i] || cellCandidates[i].length === 0) return null;
    }

    // 按候选数升序排列格子，减少回溯深度并快速失败
    const order = Array.from({ length: cellCount }, (_, i) => i)
      .sort((a, b) => cellCandidates[a].length - cellCandidates[b].length);

    const matchOpToCell = new Map();
    const matchCellToOp = new Array(cellCount).fill(-1);

    for (let k = 0; k < order.length; k++) {
      const startCell = order[k];
      const visitedOps = new Set();

      const dfs = (cellIdx) => {
        const candidates = cellCandidates[cellIdx];
        for (let i = 0; i < candidates.length; i++) {
          const opIdx = candidates[i];
          if (visitedOps.has(opIdx)) continue;
          visitedOps.add(opIdx);
          const owner = matchOpToCell.get(opIdx);
          if (owner === undefined || dfs(owner)) {
            matchOpToCell.set(opIdx, cellIdx);
            matchCellToOp[cellIdx] = opIdx;
            return true;
          }
        }
        return false;
      };

      if (!dfs(startCell)) return null;
    }

    return matchCellToOp;
  }

  function intersectSorted(a, b) {
    const result = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        result.push(a[i]);
        i++;
        j++;
      } else if (a[i] < b[j]) {
        i++;
      } else {
        j++;
      }
    }
    return result;
  }

  function buildCompatGraph(active) {
    const n = active.length;
    const strictCompat = Array.from({ length: n }, () => new Uint8Array(n));
    const looseCompat = Array.from({ length: n }, () => new Uint8Array(n));
    const strictDegree = new Int32Array(n);
    const looseDegree = new Int32Array(n);
    const interMap = Array.from({ length: n }, () => new Array(n));

    for (let i = 0; i < n; i++) {
      const a = active[i];
      for (let j = i + 1; j < n; j++) {
        const b = active[j];
        const inter = intersectSorted(a.members, b.members);
        if (inter.length === 0) continue;

        looseCompat[i][j] = looseCompat[j][i] = 1;
        looseDegree[i]++;
        looseDegree[j]++;
        interMap[i][j] = interMap[j][i] = inter;

        // 严格模式：排除同集合等价或一侧完全包含另一侧（白送组合）
        if (inter.length < a.members.length && inter.length < b.members.length) {
          strictCompat[i][j] = strictCompat[j][i] = 1;
          strictDegree[i]++;
          strictDegree[j]++;
        }
      }
    }

    return { strictCompat, looseCompat, strictDegree, looseDegree, interMap };
  }

  function pickDiverseSubset(candidates, count, active, maxPerGroup, rng) {
    const shuffled = shuffleInPlace(candidates.slice(), rng);
    const picked = [];
    const groupCounts = new Map();

    for (let i = 0; i < shuffled.length && picked.length < count; i++) {
      const idx = shuffled[i];
      const grp = active[idx].group;
      const cur = groupCounts.get(grp) || 0;
      if (cur >= maxPerGroup) continue;
      groupCounts.set(grp, cur + 1);
      picked.push(idx);
    }

    // 若严格去重不足，再从剩余候选中补足
    if (picked.length < count) {
      const pickedSet = new Set(picked);
      for (let i = 0; i < shuffled.length && picked.length < count; i++) {
        if (!pickedSet.has(shuffled[i])) {
          picked.push(shuffled[i]);
        }
      }
    }
    return picked.length === count ? picked : null;
  }

  function trySampleBoard(active, graph, size, strict, rng, maxTrials) {
    const compat = strict ? graph.strictCompat : graph.looseCompat;
    const degree = strict ? graph.strictDegree : graph.looseDegree;
    const n = active.length;

    const minSize = strict && size >= 5 ? Math.max(4, Math.floor(size * 1.1)) : 1;
    const eligible = [];
    for (let i = 0; i < n; i++) {
      if (degree[i] >= size && active[i].members.length >= minSize) {
        eligible.push(i);
      }
    }
    if (eligible.length < size * 2) return null;

    // 预建可供「单轴同主题」使用的分组（适合 2x2~4x4）
    const themeGroups = [];
    if (strict && size <= 4) {
      const byGroup = new Map();
      for (const idx of eligible) {
        const g = active[idx].group;
        if (!['race', 'faction', 'profession', 'birthplace', 'year'].includes(g)) continue;
        if (!byGroup.has(g)) byGroup.set(g, []);
        byGroup.get(g).push(idx);
      }
      for (const list of byGroup.values()) {
        if (list.length >= size) themeGroups.push(list);
      }
    }

    // 大盘面优先高连通节点，构造前段高权池以毫秒级命中
    const byDegreeDesc = eligible.slice().sort((a, b) => degree[b] - degree[a] || active[b].members.length - active[a].members.length);
    const topBandCount = size >= 6
      ? Math.min(byDegreeDesc.length, Math.max(size * 4, 28))
      : size === 5
        ? Math.min(byDegreeDesc.length, Math.max(size * 5, 36))
        : byDegreeDesc.length;
    const rowPool = byDegreeDesc.slice(0, topBandCount);

    const maxPerGroup = size <= 3 ? 2 : size <= 5 ? 3 : 4;

    for (let trial = 0; trial < maxTrials; trial++) {
      let rowIdxs = null;

      // 小盘面 25% 概率触发经典「单轴同主题」（如三列皆为不同种族/势力）
      if (themeGroups.length > 0 && rng() < 0.25) {
        const chosenTheme = themeGroups[Math.floor(rng() * themeGroups.length)];
        rowIdxs = shuffleInPlace(chosenTheme.slice(), rng).slice(0, size);
      } else {
        // 贪心增量抽取行，保证共同兼容列数量始终 >= size
        const seedPool = shuffleInPlace(rowPool.slice(), rng);
        const picked = [];
        const pickedGroupCounts = new Map();
        let commonCols = null;

        for (let i = 0; i < seedPool.length && picked.length < size; i++) {
          const cand = seedPool[i];
          const grp = active[cand].group;
          if (picked.length > 0 && (pickedGroupCounts.get(grp) || 0) >= maxPerGroup) continue;

          if (commonCols === null) {
            const nextCols = [];
            for (let c = 0; c < n; c++) {
              if (c !== cand && compat[cand][c]) nextCols.push(c);
            }
            if (nextCols.length < size) continue;
            picked.push(cand);
            pickedGroupCounts.set(grp, (pickedGroupCounts.get(grp) || 0) + 1);
            commonCols = nextCols;
          } else {
            const nextCols = [];
            for (let k = 0; k < commonCols.length; k++) {
              const c = commonCols[k];
              if (c !== cand && compat[cand][c]) nextCols.push(c);
            }
            if (nextCols.length < size) continue;
            picked.push(cand);
            pickedGroupCounts.set(grp, (pickedGroupCounts.get(grp) || 0) + 1);
            commonCols = nextCols;
          }
        }
        if (picked.length === size) {
          rowIdxs = picked;
        }
      }

      if (!rowIdxs || rowIdxs.length < size) continue;

      const rowSet = new Set(rowIdxs);
      const validCols = [];
      for (let c = 0; c < n; c++) {
        if (rowSet.has(c)) continue;
        let ok = true;
        for (let r = 0; r < size; r++) {
          if (!compat[rowIdxs[r]][c]) {
            ok = false;
            break;
          }
        }
        if (ok) validCols.push(c);
      }
      if (validCols.length < size) continue;

      const colIdxs = pickDiverseSubset(validCols, size, active, maxPerGroup, rng);
      if (!colIdxs) continue;

      // 如果是单轴同主题，50% 概率放到列轴（视觉上更像原版「三列同种族」）
      const swapAxes = themeGroups.length > 0 && rng() < 0.5;
      const finalRows = swapAxes ? colIdxs : rowIdxs;
      const finalCols = swapAxes ? rowIdxs : colIdxs;

      const flatCandidates = [];
      const cells = [];
      for (let r = 0; r < size; r++) {
        const rowCells = [];
        for (let c = 0; c < size; c++) {
          const inter = graph.interMap[finalRows[r]][finalCols[c]];
          rowCells.push(inter);
          flatCandidates.push(inter);
        }
        cells.push(rowCells);
      }

      const solution = hasPerfectMatching(flatCandidates);
      if (solution) {
        return {
          ok: true,
          size,
          rows: finalRows.map((i) => ({
            id: active[i].id,
            group: active[i].group,
            label: active[i].label,
            shortLabel: active[i].shortLabel,
            note: active[i].note,
            members: active[i].members,
          })),
          cols: finalCols.map((i) => ({
            id: active[i].id,
            group: active[i].group,
            label: active[i].label,
            shortLabel: active[i].shortLabel,
            note: active[i].note,
            members: active[i].members,
          })),
          cells,
          solution,
        };
      }
    }

    return null;
  }

  function makeProbeRng(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function getMaxFeasibleSize(data, poolSet) {
    const pool = poolSet instanceof Set ? poolSet : new Set(poolSet);
    const theoreticalMax = Math.min(8, Math.floor(Math.sqrt(pool.size)));
    if (theoreticalMax < 2) return 0;

    const active = getActiveConditions(data, pool);
    if (active.length < 4) return 0;
    const graph = buildCompatGraph(active);

    for (let size = theoreticalMax; size >= 2; size--) {
      if (active.length < size * 2) continue;
      const rng = makeProbeRng(1337 + size * 97 + pool.size);
      const hit = trySampleBoard(active, graph, size, true, rng, 60)
        || trySampleBoard(active, graph, size, false, rng, 90);
      if (hit) return size;
    }
    return 0;
  }

  function generateBoard(data, options = {}) {
    const size = Math.max(2, Math.min(8, Number(options.size) || 3));
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    const rarities = options.rarities || [1, 2, 3, 4, 5, 6];
    const pool = getPoolByRarities(data, rarities);

    if (pool.size < size * size) {
      return {
        ok: false,
        error: 'INSUFFICIENT_POOL',
        maxSize: getMaxFeasibleSize(data, pool),
        poolCount: pool.size,
      };
    }

    const active = getActiveConditions(data, pool);
    if (active.length < size * 2) {
      return {
        ok: false,
        error: 'INSUFFICIENT_POOL',
        maxSize: getMaxFeasibleSize(data, pool),
        poolCount: pool.size,
      };
    }

    const graph = buildCompatGraph(active);
    const strictHit = trySampleBoard(active, graph, size, true, rng, 240);
    if (strictHit) return strictHit;

    const looseHit = trySampleBoard(active, graph, size, false, rng, 240);
    if (looseHit) return looseHit;

    return {
      ok: false,
      error: 'INSUFFICIENT_POOL',
      maxSize: getMaxFeasibleSize(data, pool),
      poolCount: pool.size,
    };
  }

  function evaluateGuess(board, row, col, opIndex, placedMap) {
    const currentKey = `${row},${col}`;
    if (placedMap && typeof placedMap.entries === 'function') {
      for (const [key, placedOp] of placedMap.entries()) {
        if (key !== currentKey && placedOp === opIndex) {
          const [dupRow, dupCol] = key.split(',').map(Number);
          return {
            ok: false,
            reason: 'DUPLICATE',
            duplicateCell: { row: dupRow, col: dupCol },
            matchRow: board.rows[row].members.includes(opIndex),
            matchCol: board.cols[col].members.includes(opIndex),
          };
        }
      }
    }

    const matchRow = board.rows[row].members.includes(opIndex);
    const matchCol = board.cols[col].members.includes(opIndex);

    if (matchRow && matchCol) {
      return { ok: true, reason: 'OK', matchRow: true, matchCol: true };
    }
    if (!matchRow && matchCol) {
      return { ok: false, reason: 'ROW_MISMATCH', matchRow: false, matchCol: true };
    }
    if (matchRow && !matchCol) {
      return { ok: false, reason: 'COL_MISMATCH', matchRow: true, matchCol: false };
    }
    return { ok: false, reason: 'BOTH_MISMATCH', matchRow: false, matchCol: false };
  }

  const GridEngine = {
    getPoolByRarities,
    getActiveConditions,
    hasPerfectMatching,
    getMaxFeasibleSize,
    generateBoard,
    evaluateGuess,
  };

  if (typeof window !== 'undefined') {
    window.GridEngine = GridEngine;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.GridEngine = GridEngine;
  }
})();
