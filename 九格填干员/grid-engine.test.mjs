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

  for (const required of ['profession', 'rarity', 'position', 'block', 'race', 'faction', 'birthplace', 'gender', 'infection', 'year', 'obtain']) {
    assert.ok(groups.has(required), `缺少基础条件类别: ${required}`);
  }
  const hasMech = [...groups].some((g) => g.startsWith('mech_'));
  assert.ok(hasMech, '缺少精选战斗机制条件');
});
