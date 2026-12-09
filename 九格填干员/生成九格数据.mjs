import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const dir = dirname(fileURLToPath(import.meta.url));
const root = dirname(dir);

const CURATED_MECHANICS = [
  { factId: 'air:normal_attack', shortLabel: '普攻对空', label: '机制：普攻对空', group: 'mech_air' },
  { factId: 'air:solo_none', shortLabel: '无对空能力', label: '机制：无对空', group: 'mech_air' },
  { factId: 'attack:true_aoe', shortLabel: '真群攻', label: '机制：真群攻', group: 'mech_attack' },
  { factId: 'attack:speed_up', shortLabel: '攻速提升', label: '机制：攻速提升', group: 'mech_attack' },
  { factId: 'attack:all_blocked', shortLabel: '挡打全员', label: '机制：挡打全员', group: 'mech_attack' },
  { factId: 'damage:only:physical', shortLabel: '纯物理伤害', label: '机制：纯物理伤害', group: 'mech_damage' },
  { factId: 'damage:can:arts', shortLabel: '法术伤害', label: '机制：法术伤害', group: 'mech_damage' },
  { factId: 'damage:can:true', shortLabel: '真实伤害', label: '机制：真实伤害', group: 'mech_damage' },
  { factId: 'damage:can:elemental', shortLabel: '元素损伤', label: '机制：元素损伤', group: 'mech_damage' },
  { factId: 'damage:over_time', shortLabel: '持续伤害', label: '机制：持续伤害', group: 'mech_damage' },
  { factId: 'heal:direct_other', shortLabel: '治疗友方', label: '机制：治疗友方', group: 'mech_heal' },
  { factId: 'summon:has', shortLabel: '拥有召唤物', label: '机制：拥有召唤物', group: 'mech_summon' },
  { factId: 'control:can:stun', shortLabel: '施加晕眩', label: '机制：晕眩', group: 'mech_control' },
  { factId: 'control:can:slow', shortLabel: '施加停顿', label: '机制：停顿', group: 'mech_control' },
  { factId: 'control:can:root', shortLabel: '施加束缚', label: '机制：束缚', group: 'mech_control' },
  { factId: 'control:can:push', shortLabel: '推开位移', label: '机制：推开', group: 'mech_control' },
  { factId: 'control:can:pull', shortLabel: '拉拽位移', label: '机制：拉拽', group: 'mech_control' },
  { factId: 'control:can:silence', shortLabel: '施加沉默', label: '机制：沉默', group: 'mech_control' },
  { factId: 'ally:output:attack', shortLabel: '友方加攻', label: '机制：友方加攻', group: 'mech_ally' },
  { factId: 'ally:survival_nonheal', shortLabel: '友方生存增益', label: '机制：友方生存增益', group: 'mech_ally' },
];

const INVALID_VALUES = new Set(['', '未知', '未公开', '不明', '无', 'null', 'undefined']);

function parseNominalBlock(raw) {
  const parts = String(raw || '')
    .split('→')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const last = parts[parts.length - 1];
  return /^\d+$/.test(last) ? last : null;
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

const normalizeName = (s) => String(s || '').normalize('NFKC').trim();

export async function generateGridData() {
  const voiceOps = JSON.parse(
    await readFile(join(root, 'voice-guess-arknights', 'public', 'data', 'operators.json'), 'utf8'),
  );
  const voiceByName = new Map(voiceOps.map((op) => [normalizeName(op['干员']), op]));

  const ctx = { window: {} };
  vm.runInNewContext(await readFile(join(root, '猜干员网页游戏', '事实索引.js'), 'utf8'), ctx);
  const guessData = ctx.window.GUESS_DATA;
  if (!guessData || !Array.isArray(guessData.operators) || !Array.isArray(guessData.facts)) {
    throw new Error('无法读取 猜干员网页游戏/事实索引.js 中的 GUESS_DATA');
  }

  if (guessData.operators.length !== voiceOps.length) {
    throw new Error(
      `数据源干员数量不一致：事实索引 ${guessData.operators.length} vs operators.json ${voiceOps.length}`,
    );
  }

  const operators = guessData.operators.map((cluesOp) => {
    const voiceOp = voiceByName.get(normalizeName(cluesOp.name));
    if (!voiceOp) {
      throw new Error(`干员 ${cluesOp.name} 存在于事实索引但缺失于 operators.json`);
    }
    return {
      id: cluesOp.id,
      name: cluesOp.name,
      rarity: Number(cluesOp.rarity),
      profession: voiceOp['职业'] || cluesOp.profession,
      subProfession: voiceOp['子职业'] || '',
      archive: cluesOp.archive,
    };
  });

  const conditions = [];
  const addGroupConditions = (group, extractFn, buildMetaFn) => {
    const map = new Map();
    operators.forEach((op, idx) => {
      const rawOp = voiceByName.get(normalizeName(op.name));
      const values = extractFn(rawOp, op);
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
    (raw) => [raw['职业']],
    (val) => ({
      label: `职业：${val}`,
      shortLabel: val,
      note: `干员所属主职业为「${val}」。`,
    }),
  );

  // 2. 星级（单星筛选时引擎会自动剔除全集/空集条件）
  addGroupConditions(
    'rarity',
    (_raw, op) => [`${op.rarity}★`],
    (val) => ({
      label: `星级：${val}`,
      shortLabel: val,
      note: `干员初始稀有度为 ${val}。`,
    }),
  );

  // 3. 部署位
  addGroupConditions(
    'position',
    (raw) => [raw['位置']],
    (val) => ({
      label: val,
      shortLabel: val,
      note: `干员面板标注的基础可部署位置为「${val}」。`,
    }),
  );

  // 4. 名义阻挡数（精英 2 且无模组）
  addGroupConditions(
    'block',
    (raw) => {
      const b = parseNominalBlock(raw['阻挡数']);
      return b !== null ? [b] : [];
    },
    (val, members) => {
      const branchByProf = new Map();
      let hasRanged = false;
      for (const idx of members) {
        const raw = voiceByName.get(normalizeName(operators[idx].name));
        if (raw['位置'] === '远程位') {
          hasRanged = true;
          continue;
        }
        const prof = raw['职业'];
        const sub = raw['子职业'];
        if (!branchByProf.has(prof)) branchByProf.set(prof, new Set());
        if (sub) branchByProf.get(prof).add(sub);
      }
      const parts = [];
      if (hasRanged) parts.push('远程位干员');
      for (const [prof, subs] of branchByProf) {
        parts.push(`${prof}（${[...subs].sort((a, b) => a.localeCompare(b, 'zh-CN')).join('、')}）`);
      }
      return {
        label: `阻挡：${val}`,
        shortLabel: `阻挡 ${val}`,
        note: `指干员面板精英 2 且无模组时的名义阻挡数为 ${val}，不计实战中特性、天赋、技能或模组变化。涵盖分类：${parts.join('；')}。`,
      };
    },
  );

  // 5. 种族
  addGroupConditions(
    'race',
    (raw) => [raw['种族']],
    (val) => ({
      label: `种族：${val}`,
      shortLabel: val,
      note: `以干员档案记载的种族「${val}」为准（已排除未知/未公开条目）。`,
    }),
  );

  // 6. 档案势力（不含隐藏势力）
  addGroupConditions(
    'faction',
    (raw) => [raw['标志']],
    (val) => ({
      label: `势力：${val}`,
      shortLabel: val,
      note: `以干员档案势力标志「${val}」为准，不含隐藏势力或剧情归属。`,
    }),
  );

  // 7. 出身地
  addGroupConditions(
    'birthplace',
    (raw) => [raw['出身地']],
    (val) => ({
      label: `出身地：${val}`,
      shortLabel: `出身:${val}`,
      note: `以干员档案记载的出身地「${val}」为准（已排除未知/未公开条目）。`,
    }),
  );

  // 8. 性别
  addGroupConditions(
    'gender',
    (raw) => [raw['性别']],
    (val) => ({
      label: `性别：${val}`,
      shortLabel: `${val}性干员`,
      note: `以干员档案记载的性别「${val}」为准。`,
    }),
  );

  // 9. 感染状态
  addGroupConditions(
    'infection',
    (raw) => [raw['感染状态']],
    (val) => ({
      label: val,
      shortLabel: val,
      note: `以干员档案矿石病临床检测结果「${val}」为准（已排除未公开条目）。`,
    }),
  );

  // 10. 实装年份
  addGroupConditions(
    'year',
    (raw) => {
      const y = parseReleaseYear(raw['上线时间']);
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
    (raw) => parseObtainTags(raw['获得方式']),
    (val) => ({
      label: `获取：${val}`,
      shortLabel: val,
      note: obtainNotes[val] || `获取途径包含「${val}」。`,
    }),
  );

  // 12. 精选高频战斗机制（直接复用 事实索引.js 精校数据）
  const factById = new Map(guessData.facts.map((f) => [f.id, f]));
  for (const mech of CURATED_MECHANICS) {
    const fact = factById.get(mech.factId);
    if (!fact) {
      throw new Error(`事实索引中缺少精选机制 ID: ${mech.factId}`);
    }
    const members = [...new Set(fact.members)].sort((a, b) => a - b);
    if (members.length < 2) continue;
    conditions.push({
      id: `mech:${mech.factId}`,
      group: mech.group,
      label: mech.label,
      shortLabel: mech.shortLabel,
      note: `复用四线索精校机制口径：${fact.text}。`,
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
