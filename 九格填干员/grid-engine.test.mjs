import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const dir = dirname(fileURLToPath(import.meta.url));
const root = dirname(dir);

async function loadGridData() {
  const code = await readFile(join(dir, '九格数据.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  return ctx.window.GRID_DATA;
}

test('九格数据与全站干员数据源完全一致且字段合法', async () => {
  const data = await loadGridData();
  const voiceOps = JSON.parse(await readFile(join(root, 'voice-guess-arknights', 'public', 'data', 'operators.json'), 'utf8'));

  assert.equal(data.operators.length, 443);
  assert.equal(data.operators.length, voiceOps.length);

  const voiceNames = new Set(voiceOps.map((op) => op['干员'].normalize('NFKC')));
  const sixStarCount = data.operators.filter((op) => op.rarity === 6).length;
  assert.equal(sixStarCount, 142);

  for (const op of data.operators) {
    assert.ok(voiceNames.has(op.name.normalize('NFKC')), `干员 ${op.name} 未在 operators.json 中找到`);
    assert.ok(Number.isInteger(op.rarity) && op.rarity >= 1 && op.rarity <= 6, `干员 ${op.name} 星级异常`);
    assert.ok(typeof op.profession === 'string' && op.profession.length > 0);
    assert.ok(typeof op.archive === 'string' && op.archive.startsWith('../干员档案展示版/'));
    assert.ok(!/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(op.archive));
  }
});

test('九格条件池涵盖全部 12 类维度、无脏数据且均附口径说明', async () => {
  const data = await loadGridData();
  assert.ok(Array.isArray(data.conditions) && data.conditions.length >= 100);

  const seenIds = new Set();
  const groups = new Set();
  for (const cond of data.conditions) {
    assert.ok(!seenIds.has(cond.id), `重复条件 ID: ${cond.id}`);
    seenIds.add(cond.id);
    groups.add(cond.group);
    assert.ok(typeof cond.label === 'string' && cond.label.trim().length > 0);
    assert.ok(typeof cond.shortLabel === 'string' && cond.shortLabel.trim().length > 0);
    assert.ok(typeof cond.note === 'string' && cond.note.trim().length > 0, `条件 ${cond.id} 缺少口径说明`);
    assert.ok(Array.isArray(cond.members) && cond.members.length >= 2, `条件 ${cond.id} 人数不足 2`);
    for (let i = 0; i < cond.members.length; i++) {
      const idx = cond.members[i];
      assert.ok(Number.isInteger(idx) && idx >= 0 && idx < data.operators.length);
      if (i > 0) assert.ok(cond.members[i] > cond.members[i - 1], `条件 ${cond.id} 成员未去重升序`);
    }
    assert.ok(!/未知|未公开/.test(cond.label), `条件 ${cond.id} 不应包含未知/未公开标签`);
  }

  for (const required of [
    'profession', 'rarity', 'position', 'block', 'race', 'faction',
    'birthplace', 'gender', 'infection', 'year', 'obtain', 'tag',
  ]) {
    assert.ok(groups.has(required), `缺少条件类别: ${required}`);
  }
  const statGroups = [...groups].filter((g) => g.startsWith('stat_'));
  assert.equal(statGroups.length, 0, '九格条件池不应包含六维体检评价');
  const hasMech = [...groups].some((g) => g.startsWith('mech_'));
  assert.ok(hasMech, '缺少精选战斗机制条件');
});

test('所有战斗机制与近战常态阻挡和四线索事实索引 100% 逐人一致且零灰区', async () => {
  const data = await loadGridData();
  const cCtx = { window: {} };
  vm.runInNewContext(await readFile(join(root, '猜干员网页游戏', '事实索引.js'), 'utf8'), cCtx);
  const factById = new Map(cCtx.window.GUESS_DATA.facts.map((f) => [f.id, f]));

  const mechAndBlock = data.conditions.filter((c) => c.id.startsWith('mech:') || c.id.startsWith('block:'));
  assert.ok(mechAndBlock.length >= 24);

  for (const cond of mechAndBlock) {
    const factId = cond.id.startsWith('mech:')
      ? cond.id.slice(5)
      : `block:base:${cond.id.slice(6)}`;
    const fact = factById.get(factId);
    assert.ok(fact, `事实索引缺少 ${factId}`);

    const confirmed = new Set(fact.members);
    const extraPossible = (fact.possibleMembers || []).filter((idx) => !confirmed.has(idx));
    assert.equal(extraPossible.length, 0, `${factId} 存在灰区干员`);
    assert.deepEqual(
      [...cond.members],
      [...confirmed].sort((a, b) => a - b),
      `${cond.id} 与事实索引 ${factId} 成员不一致`,
    );
  }

  // 校验技能加攻速（mech:attack:speed_up）与真群攻（mech:attack:true_aoe）回归修复
  const aspdCond = data.conditions.find((c) => c.id === 'mech:attack:speed_up');
  assert.ok(aspdCond, '缺少 mech:attack:speed_up 条件');
  assert.equal(aspdCond.shortLabel, '技能加攻速');
  const aspdNames = new Set(aspdCond.members.map((idx) => data.operators[idx].name));
  for (const name of ['特克诺', '衡沙', '麦哲伦', '双月', '小满', '野鬃', '忍冬', '伊内丝', '薇薇安娜', '新约能天使', '黍', 'Mon3tr', '鞭刃']) {
    assert.ok(aspdNames.has(name), `mech:attack:speed_up 遗漏了 ${name}`);
  }
  assert.ok(!aspdNames.has('万顷'), '万顷二技能停止攻击不应归入技能加攻速');

  const concealCond = data.conditions.find((c) => c.id === 'mech:survival:conceal');
  assert.ok(concealCond && concealCond.shortLabel === '技能迷彩/隐匿');

  const aoeCond = data.conditions.find((c) => c.id === 'mech:attack:true_aoe');
  assert.ok(aoeCond, '缺少 mech:attack:true_aoe 条件');
  const aoeNames = new Set(aoeCond.members.map((idx) => data.operators[idx].name));
  for (const name of ['羽毛笔', '海沫', '休谟斯', '圣约送葬人', '号角', '灰毫', '火哨', '迷迭香', '泰拉大陆调查团', '卡涅利安', '天空盒', '行铃', '涤火杰西卡', '温蒂', '石棉', '特米米', '新约能天使']) {
    assert.ok(aoeNames.has(name), `mech:attack:true_aoe 遗漏了 ${name}`);
  }
});

test('根目录 operators.json 已补全至 443 人且九格档案标签全部以它为主', async () => {
  const data = await loadGridData();
  const rootOps = JSON.parse(await readFile(join(root, 'operators.json'), 'utf8'));
  assert.equal(rootOps.length, 443);

  const rootByName = new Map(rootOps.map((o) => [o['干员'].normalize('NFKC'), o]));
  for (const name of ['莫菲丝', '初旬', '罗兰']) {
    const ro = rootByName.get(name);
    assert.ok(ro, `根目录 operators.json 缺少 ${name}`);
    assert.equal(ro['阵营'], '维多利亚');
  }
  for (const name of ['虎狼丸', '岳羽由加莉', '埃癸斯', '结城理']) {
    const ro = rootByName.get(name);
    assert.ok(ro && ro['物理强度'] && ro['源石技艺适应性'], `${name} 缺失的六维字段未补全`);
  }

  // 校验根目录 国家 + 阵营 树状归属：阿同时归属 炎 与 鲤氏侦探事务所
  const aakIdx = data.operators.findIndex((o) => o.name === '阿');
  assert.ok(data.conditions.find((c) => c.id === 'faction:炎').members.includes(aakIdx));
  assert.ok(data.conditions.find((c) => c.id === 'faction:鲤氏侦探事务所').members.includes(aakIdx));

  // 校验根目录 获得方式：P3R 联动干员结城理归入 联动获取
  const makotoIdx = data.operators.findIndex((o) => o.name === '结城理');
  assert.ok(data.conditions.find((c) => c.id === 'obtain:联动获取').members.includes(makotoIdx));

  // 校验官方标签词条存在且准确：红 带有 快速复活
  const redIdx = data.operators.findIndex((o) => o.name === '红');
  assert.ok(data.conditions.find((c) => c.id === 'tag:快速复活').members.includes(redIdx));
});

async function loadGridEngine() {
  const code = await readFile(join(dir, '九格引擎.js'), 'utf8');
  const ctx = { window: {}, globalThis: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx);
  return ctx.window.GridEngine || ctx.GridEngine;
}

function makeSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('二分图完备匹配能区分可解与冲突棋盘', async () => {
  const engine = await loadGridEngine();
  const okMatch = engine.hasPerfectMatching([[1, 2], [2, 3], [1], [3, 4]]);
  assert.ok(Array.isArray(okMatch) && okMatch.length === 4);
  assert.equal(new Set(okMatch).size, 4);

  const conflict = engine.hasPerfectMatching([[1], [1], [2, 3], [3, 4]]);
  assert.equal(conflict, null);
});

test('全星级下 2x2 到 8x8 均可稳定生成存在不重复完备解的棋盘', async () => {
  const data = await loadGridData();
  const engine = await loadGridEngine();
  const allRarities = [1, 2, 3, 4, 5, 6];
  const rng = makeSeededRng(20261209);

  for (let size = 2; size <= 8; size++) {
    for (let trial = 0; trial < 5; trial++) {
      const board = engine.generateBoard(data, { rarities: allRarities, size, rng });
      assert.equal(board.ok, true, `全星级 ${size}x${size} 第 ${trial + 1} 盘生成失败`);
      assert.equal(board.rows.length, size);
      assert.equal(board.cols.length, size);

      const headerIds = new Set([...board.rows.map((r) => r.id), ...board.cols.map((c) => c.id)]);
      assert.equal(headerIds.size, size * 2, '行与列条件不得重复');

      assert.equal(board.solution.length, size * size);
      assert.equal(new Set(board.solution).size, size * size, '完备解中干员必须互不重复');

      for (let r = 0; r < size; r++) {
        const rSet = new Set(board.rows[r].members);
        for (let c = 0; c < size; c++) {
          const cSet = new Set(board.cols[c].members);
          const candidates = board.cells[r][c];
          assert.ok(candidates.length >= 1, `${size}x${size} 格子 (${r},${c}) 不能为空`);
          for (const opIdx of candidates) {
            assert.ok(rSet.has(opIdx) && cSet.has(opIdx), '候选干员必须同时满足行列条件');
          }
          const assigned = board.solution[r * size + c];
          assert.ok(candidates.includes(assigned), '完备解分配必须落在该格合法候选中');
        }
      }
    }
  }
});

test('纯六星下 2x2 到 8x8 均可稳定生成且不含无效星级条件', async () => {
  const data = await loadGridData();
  const engine = await loadGridEngine();
  const rng = makeSeededRng(666666);

  for (let size = 2; size <= 8; size++) {
    for (let trial = 0; trial < 5; trial++) {
      const board = engine.generateBoard(data, { rarities: [6], size, rng });
      assert.equal(board.ok, true, `纯6星 ${size}x${size} 第 ${trial + 1} 盘生成失败`);
      for (const h of [...board.rows, ...board.cols]) {
        assert.notEqual(h.group, 'rarity', '单星筛选不应出现星级条件');
      }
      for (const opIdx of board.solution) {
        assert.equal(data.operators[opIdx].rarity, 6);
      }
    }
  }
});

test('人数不足的星级池会安全限制最大规格并返回结构化错误', async () => {
  const data = await loadGridData();
  const engine = await loadGridEngine();
  const twoStarPool = engine.getPoolByRarities(data, [2]);
  assert.equal(twoStarPool.size, 5);

  const maxSize = engine.getMaxFeasibleSize(data, twoStarPool);
  assert.ok(maxSize <= 2);

  const res = engine.generateBoard(data, { rarities: [2], size: 4, rng: makeSeededRng(1) });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'INSUFFICIENT_POOL');
  assert.equal(res.poolCount, 5);
});

test('判题逻辑准确识别命中、行列失配、双失配、重复占用与同格覆盖', async () => {
  const data = await loadGridData();
  const engine = await loadGridEngine();
  const board = engine.generateBoard(data, { rarities: [1, 2, 3, 4, 5, 6], size: 3, rng: makeSeededRng(42) });
  assert.equal(board.ok, true);

  const row0Set = new Set(board.rows[0].members);
  const col0Set = new Set(board.cols[0].members);
  const validOp = board.solution[0];
  const otherCellOp = board.solution[1];

  const okRes = engine.evaluateGuess(board, 0, 0, validOp, new Map());
  assert.deepEqual({ ...okRes }, { ok: true, reason: 'OK', matchRow: true, matchCol: true });

  // 已被 (0, 1) 占用
  const placed = new Map([['0,1', validOp]]);
  const dupRes = engine.evaluateGuess(board, 0, 0, validOp, placed);
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.reason, 'DUPLICATE');
  assert.deepEqual({ ...dupRes.duplicateCell }, { row: 0, col: 1 });

  // 替换自己所在格允许
  const selfPlaced = new Map([['0,0', validOp]]);
  const selfRes = engine.evaluateGuess(board, 0, 0, validOp, selfPlaced);
  assert.equal(selfRes.ok, true);

  // 构造行不满足但列满足、行满足但列不满足、双不满足
  let onlyCol = null;
  let onlyRow = null;
  let neither = null;
  for (let i = 0; i < data.operators.length; i++) {
    const inR = row0Set.has(i);
    const inC = col0Set.has(i);
    if (!inR && inC && onlyCol === null) onlyCol = i;
    if (inR && !inC && onlyRow === null) onlyRow = i;
    if (!inR && !inC && neither === null) neither = i;
  }
  if (onlyCol !== null) {
    const r = engine.evaluateGuess(board, 0, 0, onlyCol, new Map());
    assert.deepEqual({ ...r }, { ok: false, reason: 'ROW_MISMATCH', matchRow: false, matchCol: true });
  }
  if (onlyRow !== null) {
    const r = engine.evaluateGuess(board, 0, 0, onlyRow, new Map());
    assert.deepEqual({ ...r }, { ok: false, reason: 'COL_MISMATCH', matchRow: true, matchCol: false });
  }
  if (neither !== null) {
    const r = engine.evaluateGuess(board, 0, 0, neither, new Map());
    assert.deepEqual({ ...r }, { ok: false, reason: 'BOTH_MISMATCH', matchRow: false, matchCol: false });
  }
  assert.ok(otherCellOp !== validOp);
});
