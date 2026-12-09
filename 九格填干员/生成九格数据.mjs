import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const dir = dirname(fileURLToPath(import.meta.url));
const root = dirname(dir);

// 全部精选战斗机制均要求在 事实索引.js 中零灰区（possibleMembers 不得超出 members）
const CURATED_MECHANICS = [
  { factId: 'air:solo_none', shortLabel: '无对空能力', label: '机制：无对空', group: 'mech_air' },
  { factId: 'attack:true_aoe', shortLabel: '真群攻', label: '机制：真群攻', group: 'mech_attack' },
  { factId: 'attack:speed_up', shortLabel: '技能加攻速', label: '机制：技能加攻速', group: 'mech_attack' },
  { factId: 'attack:all_blocked', shortLabel: '挡打全员', label: '机制：挡打全员', group: 'mech_attack' },
  { factId: 'damage:can:arts', shortLabel: '法术伤害', label: '机制：法术伤害', group: 'mech_damage' },
  { factId: 'damage:can:true', shortLabel: '真实伤害', label: '机制：真实伤害', group: 'mech_damage' },
  { factId: 'damage:can:elemental', shortLabel: '元素损伤', label: '机制：元素损伤', group: 'mech_damage' },
  { factId: 'damage:over_time', shortLabel: '持续伤害', label: '机制：持续伤害', group: 'mech_damage' },
  { factId: 'heal:direct_other', shortLabel: '治疗友方', label: '机制：治疗友方', group: 'mech_heal' },
  { factId: 'heal:hunger', shortLabel: '缓回治疗', label: '机制：缓回治疗', group: 'mech_heal' },
  { factId: 'summon:has', shortLabel: '拥有召唤物', label: '机制：拥有召唤物', group: 'mech_summon' },
  { factId: 'control:can:stun', shortLabel: '施加晕眩', label: '机制：晕眩', group: 'mech_control' },
  { factId: 'control:can:slow', shortLabel: '施加停顿', label: '机制：停顿', group: 'mech_control' },
  { factId: 'control:can:root', shortLabel: '施加束缚', label: '机制：束缚', group: 'mech_control' },
  { factId: 'control:can:push', shortLabel: '推开位移', label: '机制：推开', group: 'mech_control' },
  { factId: 'control:can:pull', shortLabel: '拉拽位移', label: '机制：拉拽', group: 'mech_control' },
  { factId: 'control:can:silence', shortLabel: '施加沉默', label: '机制：沉默', group: 'mech_control' },
  { factId: 'control:can:sleep', shortLabel: '施加沉睡', label: '机制：沉睡', group: 'mech_control' },
  { factId: 'control:can:levitate', shortLabel: '施加浮空', label: '机制：浮空', group: 'mech_control' },
  { factId: 'control:can:cold', shortLabel: '施加寒冷', label: '机制：寒冷', group: 'mech_control' },
  { factId: 'debuff:fragile', shortLabel: '施加脆弱', label: '机制：脆弱', group: 'mech_debuff' },
  { factId: 'debuff:defense', shortLabel: '降低敌防', label: '机制：降防', group: 'mech_debuff' },
  { factId: 'survival:conceal', shortLabel: '技能迷彩/隐匿', label: '机制：技能迷彩/隐匿', group: 'mech_survival' },
];

const INVALID_VALUES = new Set(['', '未知', '未公开', '未录入', '不明', '无', '——', '-', 'null', 'undefined']);

const normalizeName = (s) => String(s || '').normalize('NFKC').trim();

function isValidValue(val) {
  if (val === null || val === undefined) return false;
  return !INVALID_VALUES.has(String(val).trim());
}

function readField(rootOp, field) {
  return rootOp && isValidValue(rootOp[field]) ? String(rootOp[field]).trim() : '';
}

function parseObtainTags(raw) {
  const text = String(raw || '');
  const tags = [];
  if (text.includes('标准寻访')) tags.push('标准寻访');
  if (text.includes('中坚寻访')) tags.push('中坚寻访');
  if (text.includes('公开招募')) tags.push('公开招募');
  if (text.includes('限定寻访')) tags.push('限定寻访');
  if (text.includes('活动获得') || text.includes('活动奖励') || text.includes('活动赠送')) tags.push('活动赠送');
  if (text.includes('联动') || text.includes('来自：')) tags.push('联动获取');
  return tags;
}

function parseReleaseYear(raw) {
  const match = String(raw || '').match(/(\d{4})年/);
  return match ? match[1] : null;
}

function assertZeroAmbiguity(fact) {
  const confirmed = new Set(fact.members);
  const extra = (fact.possibleMembers || []).filter((idx) => !confirmed.has(idx));
  if (extra.length > 0) {
    throw new Error(`事实 ${fact.id} 存在 ${extra.length} 名灰区干员（possibleMembers），不得纳入零争议九格条件池`);
  }
}

export async function generateGridData() {
  const rootOps = JSON.parse(await readFile(join(root, 'operators.json'), 'utf8'));
  const rootByName = new Map(rootOps.map((op) => [normalizeName(op['干员']), op]));

  const ctx = { window: {} };
  vm.runInNewContext(await readFile(join(root, '猜干员网页游戏', '事实索引.js'), 'utf8'), ctx);
  const guessData = ctx.window.GUESS_DATA;
  if (!guessData || !Array.isArray(guessData.operators) || !Array.isArray(guessData.facts)) {
    throw new Error('无法读取 猜干员网页游戏/事实索引.js 中的 GUESS_DATA');
  }

  if (guessData.operators.length !== rootOps.length) {
    throw new Error(
      `数据源干员数量不一致：事实索引 ${guessData.operators.length} vs 根目录 operators.json ${rootOps.length}`,
    );
  }

  const operators = guessData.operators.map((cluesOp) => {
    const key = normalizeName(cluesOp.name);
    const rootOp = rootByName.get(key);
    if (!rootOp) {
      throw new Error(`干员 ${cluesOp.name} 存在于事实索引但缺失于根目录 operators.json`);
    }
    return {
      id: cluesOp.id,
      name: cluesOp.name,
      rarity: Number(cluesOp.rarity),
      profession: readField(rootOp, '职业') || cluesOp.profession,
      subProfession: readField(rootOp, '子职业'),
      archive: cluesOp.archive,
    };
  });

  const conditions = [];
  const addGroupConditions = (group, extractFn, buildMetaFn) => {
    const map = new Map();
    operators.forEach((op, idx) => {
      const rootOp = rootByName.get(normalizeName(op.name));
      const values = extractFn(rootOp, op);
      for (const val of new Set(values)) {
        const clean = String(val || '').trim();
        if (INVALID_VALUES.has(clean)) continue;
        if (!map.has(clean)) map.set(clean, []);
        map.get(clean).push(idx);
      }
    });

    const entries = [...map.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'zh-CN'));
    for (const [val, members] of entries) {
      if (members.length < 2) continue;
      const meta = buildMetaFn(val, members);
      conditions.push({
        id: `${group}:${val}`,
        group,
        label: meta.label,
        shortLabel: meta.shortLabel,
        note: meta.note,
        members,
      });
    }
  };

  // 1. 职业
  addGroupConditions(
    'profession',
    (rootOp) => [readField(rootOp, '职业')],
    (val) => ({
      label: `职业：${val}`,
      shortLabel: val,
      note: `干员所属主职业为「${val}」。`,
    }),
  );

  // 2. 星级（单星筛选时引擎会自动剔除全集/空集条件）
  addGroupConditions(
    'rarity',
    (_rootOp, op) => [`${op.rarity}★`],
    (val) => ({
      label: `星级：${val}`,
      shortLabel: val,
      note: `干员初始稀有度为 ${val}。`,
    }),
  );

  // 3. 部署位
  addGroupConditions(
    'position',
    (rootOp) => [readField(rootOp, '位置')],
    (val) => ({
      label: val,
      shortLabel: val,
      note: `干员面板标注的基础可部署位置为「${val}」。`,
    }),
  );

  // 4. 近战位不开技能常态阻挡数（直接复用 事实索引.js 的 block:base:0..3，与四线索 100% 一致）
  const factById = new Map(guessData.facts.map((f) => [f.id, f]));
  for (const b of ['0', '1', '2', '3']) {
    const fact = factById.get(`block:base:${b}`);
    if (!fact) throw new Error(`事实索引中缺少阻挡事实 block:base:${b}`);
    assertZeroAmbiguity(fact);
    const members = [...new Set(fact.members)].sort((a, bIdx) => a - bIdx);
    const branchByProf = new Map();
    for (const idx of members) {
      const rootOp = rootByName.get(normalizeName(operators[idx].name));
      const prof = readField(rootOp, '职业');
      const sub = readField(rootOp, '子职业');
      if (!branchByProf.has(prof)) branchByProf.set(prof, new Set());
      if (sub) branchByProf.get(prof).add(sub);
    }
    const parts = [];
    for (const [prof, subs] of branchByProf) {
      parts.push(`${prof}（${[...subs].sort((a, s) => a.localeCompare(s, 'zh-CN')).join('、')}）`);
    }
    conditions.push({
      id: `block:${b}`,
      group: 'block',
      label: `近战常态阻挡：${b}`,
      shortLabel: `近战挡 ${b}`,
      note: `与四线索完全一致：${fact.text}（不含远程位与巡空者；解放者不开技能时归入 0 挡）。涵盖分支：${parts.join('；')}。`,
      members,
    });
  }

  // 5. 种族
  addGroupConditions(
    'race',
    (rootOp) => [readField(rootOp, '种族')],
    (val) => ({
      label: `种族：${val}`,
      shortLabel: val,
      note: `以干员档案记载的种族「${val}」为准（已排除未知/未公开条目）。`,
    }),
  );

  // 6. 档案势力/阵营（来自根目录 operators.json 的 国家 + 阵营/标志）
  addGroupConditions(
    'faction',
    (rootOp) => {
      const vals = [];
      const camp = readField(rootOp, '阵营') || readField(rootOp, '标志');
      const country = readField(rootOp, '国家');
      if (camp) vals.push(camp);
      if (country) vals.push(country);
      return vals;
    },
    (val) => ({
      label: `势力：${val}`,
      shortLabel: val,
      note: `以干员档案关系网所属势力/国家「${val}」为准（子势力干员同时计入其所属主势力，如莱茵生命同时计入哥伦比亚），不含隐藏势力。`,
    }),
  );

  // 7. 出身地
  addGroupConditions(
    'birthplace',
    (rootOp) => [readField(rootOp, '出身地')],
    (val) => ({
      label: `出身地：${val}`,
      shortLabel: `出身:${val}`,
      note: `以干员档案记载的出身地「${val}」为准（已排除未知/未公开条目）。`,
    }),
  );

  // 8. 性别
  addGroupConditions(
    'gender',
    (rootOp) => {
      const g = readField(rootOp, '性别');
      return g === '男' || g === '女' ? [g] : [];
    },
    (val) => ({
      label: `性别：${val}`,
      shortLabel: `${val}性干员`,
      note: `以干员档案记载的性别「${val}」为准。`,
    }),
  );

  // 9. 感染状态（保留，不纳入六维体检评定）
  addGroupConditions(
    'infection',
    (rootOp) => {
      const inf = readField(rootOp, '感染状态');
      return inf === '感染者' || inf === '非感染者' ? [inf] : [];
    },
    (val) => ({
      label: val,
      shortLabel: val,
      note: `以干员档案矿石病临床检测结果「${val}」为准（已排除未公开或特殊文本条目）。`,
    }),
  );

  // 10. 实装年份
  addGroupConditions(
    'year',
    (rootOp) => {
      const y = parseReleaseYear(readField(rootOp, '上线时间'));
      return y ? [`${y}年`] : [];
    },
    (val) => ({
      label: `实装：${val}`,
      shortLabel: `${val}实装`,
      note: `以中文服首次实装年份（${val}）为准。`,
    }),
  );

  // 11. 获取途径
  const obtainNotes = {
    标准寻访: '曾进入或常驻标准寻访卡池的干员（一名干员可能同时满足多种获取途径）。',
    中坚寻访: '已归入中坚寻访池的干员（一名干员可能同时满足多种获取途径）。',
    公开招募: '可通过公开招募获取的干员。',
    限定寻访: '通过各类限定寻访获取的干员。',
    活动赠送: '通过活动奖励、活动商店或活动任务免费获取的干员。',
    联动获取: '与其他作品联动活动或联动寻访实装的干员。',
  };
  addGroupConditions(
    'obtain',
    (rootOp) => parseObtainTags(readField(rootOp, '获得方式')),
    (val) => ({
      label: `获取：${val}`,
      shortLabel: val,
      note: obtainNotes[val] || `获取途径包含「${val}」。`,
    }),
  );

  // 12. 官方干员面板标签
  addGroupConditions(
    'tag',
    (rootOp) => {
      const raw = readField(rootOp, '标签');
      return raw ? raw.split(/\s+/).filter(Boolean) : [];
    },
    (val) => ({
      label: `标签：${val}`,
      shortLabel: `标签:${val}`,
      note: `以游戏内干员面板「标签」栏官方词条「${val}」为准（仅看干员面板是否带有该官方词条，不同于实战机制细则）。`,
    }),
  );

  // 13. 精选零灰区战斗机制（100% 复用 事实索引.js 精校数据，且强制校验零灰区）
  for (const mech of CURATED_MECHANICS) {
    const fact = factById.get(mech.factId);
    if (!fact) {
      throw new Error(`事实索引中缺少精选机制 ID: ${mech.factId}`);
    }
    assertZeroAmbiguity(fact);
    const members = [...new Set(fact.members)].sort((a, b) => a - b);
    if (members.length < 2) continue;
    conditions.push({
      id: `mech:${mech.factId}`,
      group: mech.group,
      label: mech.label,
      shortLabel: mech.shortLabel,
      note: `与四线索 100% 同源且零灰区：${fact.text}。`,
      members,
    });
  }

  const payload = {
    meta: {
      operatorCount: operators.length,
      conditionCount: conditions.length,
    },
    operators,
    conditions,
  };

  const outPath = join(dir, '九格数据.js');
  const content = `// 由 九格填干员/生成九格数据.mjs 自动生成，请勿手工修改。\nwindow.GRID_DATA = ${JSON.stringify(payload)};\n`;
  await writeFile(outPath, content, 'utf8');
  console.log(`九格数据已生成：${operators.length} 名干员，${conditions.length} 条条件。`);
  return payload;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await generateGridData();
}
