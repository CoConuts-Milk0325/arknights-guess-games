import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));

async function loadSkillEnv() {
  const ctx = { window: {}, TextEncoder, Uint8Array, Uint32Array, DataView, Math, Set, Map, Array, Object, Number, String, Boolean, encodeURIComponent };
  vm.runInNewContext(await readFile(join(here, '技能数据.js'), 'utf8'), ctx);
  vm.runInNewContext(await readFile(join(here, '技能引擎.js'), 'utf8'), ctx);
  return { data: ctx.window.SKILL_GAME_DATA, engine: ctx.window.SkillEngine };
}

test('技能数据完整覆盖 412 名干员且包含莫菲丝、初旬、罗兰的专属技能', async () => {
  const { data } = await loadSkillEnv();
  const withSkills = data.operators.filter((op) => op.skills.length > 0);
  assert.ok(withSkills.length >= 412, `可出题干员应不少于 412，实际 ${withSkills.length}`);

  const morphs = data.operators.find((op) => op.name === '莫菲丝');
  assert.deepEqual([...morphs.skills.map((s) => s.name)], ['群星高高挂', '闹钟静悄悄', '美梦无尽时']);

  const renatu = data.operators.find((op) => op.name === '初旬');
  assert.deepEqual([...renatu.skills.map((s) => s.name)], ['无接触救助', '标志重捕法']);

  const roland = data.operators.find((op) => op.name === '罗兰');
  assert.deepEqual([...roland.skills.map((s) => s.name)], ['循心之所向', '行无涯之路']);
});

test('技能图标与头像的 R2 主地址及 PRTS 兜底 URL 计算准确（含带引号技能名）', async () => {
  const { data, engine } = await loadSkillEnv();
  const skadiAlter = data.operators.find((op) => op.name === '浊心斯卡蒂');
  const s3 = skadiAlter.skills.find((s) => s.index === 3);
  assert.equal(s3.name, '"潮涌，潮枯"');

  const filename = `技能_${s3.name}.png`;
  const expected = crypto.createHash('md5').update(filename, 'utf8').digest('hex');
  const sources = engine.getSkillIconSources(s3.name);
  assert.equal(sources.primary, `${engine.R2_MEDIA_ENDPOINT}/skill/${expected}.webp`);
  assert.equal(engine.getSkillIconUrl(s3.name), sources.primary);
  assert.equal(
    sources.fallback,
    `https://media.prts.wiki/${expected[0]}/${expected.slice(0, 2)}/${encodeURIComponent(filename)}`,
  );
  assert.equal(engine.getPrtsSkillIconUrl(s3.name), sources.fallback);

  const avatarFile = '头像_浊心斯卡蒂_2.png';
  const avatarHash = crypto.createHash('md5').update(avatarFile, 'utf8').digest('hex');
  const avatarSources = engine.getAvatarImageSources('浊心斯卡蒂', 6);
  assert.equal(avatarSources.primary, `${engine.R2_MEDIA_ENDPOINT}/avatar/${avatarHash}.webp`);
  assert.equal(engine.getOperatorAvatarUrl('浊心斯卡蒂', 6), avatarSources.primary);
  assert.equal(
    avatarSources.fallback,
    `https://media.prts.wiki/${avatarHash[0]}/${avatarHash.slice(0, 2)}/${encodeURIComponent(avatarFile)}`,
  );
  assert.equal(engine.getPrtsAvatarUrl('浊心斯卡蒂', 6), avatarSources.fallback);

  // 验证技能/头像主源使用 anonymous CORS，onerror 回退 PRTS 时清除 crossOrigin 且二次失败不死循环
  let removedCrossOrigin = false;
  const fakeImg = {
    src: '',
    crossOrigin: null,
    dataset: {},
    onerror: null,
    removeAttribute(attr) {
      if (attr === 'crossorigin') removedCrossOrigin = true;
    },
  };
  engine.applyImageWithFallback(fakeImg, sources);
  assert.equal(fakeImg.src, sources.primary);
  assert.equal(fakeImg.crossOrigin, 'anonymous');
  fakeImg.onerror();
  assert.equal(fakeImg.src, sources.fallback);
  assert.equal(fakeImg.crossOrigin, null);
  assert.equal(removedCrossOrigin, true);
  assert.equal(fakeImg.dataset.fallbackApplied, '1');
  fakeImg.onerror();
  assert.equal(fakeImg.onerror, null);
});

test('星级筛选仅返回含专属技能的干员，1星/2星池安全返回空列表', async () => {
  const { data, engine } = await loadSkillEnv();
  const lowPool = engine.getEligibleOperators(data.operators, new Set([1, 2]));
  assert.equal(lowPool.length, 0);
  assert.equal(engine.selectRandomRound(lowPool), null);

  const sixPool = engine.getEligibleOperators(data.operators, new Set([6]));
  assert.ok(sixPool.length > 100);
  const round = engine.selectRandomRound(sixPool, () => 0);
  assert.ok(round && round.operator && round.skill);
  assert.equal(round.operator.rarity, 6);
});

test('判题仅匹配干员本名并在次数用尽时结束对局', async () => {
  const { data, engine } = await loadSkillEnv();
  const target = data.operators.find((op) => op.name === '银灰');
  const wrong = data.operators.find((op) => op.name === '能天使');

  const r1 = engine.evaluateGuess(wrong, target, [], 3);
  assert.equal(r1.correct, false);
  assert.equal(r1.gameWon, false);
  assert.equal(r1.gameOver, false);

  const r3 = engine.evaluateGuess(wrong, target, [wrong, wrong], 3);
  assert.equal(r3.gameOver, true);
  assert.equal(r3.wrongCount, 3);

  const win = engine.evaluateGuess(target, target, [wrong], 3);
  assert.equal(win.correct, true);
  assert.equal(win.gameWon, true);
  assert.equal(win.gameOver, false);
  assert.equal(win.wrongCount, 1);
});
