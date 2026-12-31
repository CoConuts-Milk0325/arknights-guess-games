import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));

async function loadArtEnv() {
  const ctx = { window: {}, TextEncoder, Uint8Array, Uint32Array, DataView, Math, Set, Map, Array, Object, Number, String, Boolean, encodeURIComponent };
  vm.runInNewContext(await readFile(join(here, '立绘数据.js'), 'utf8'), ctx);
  vm.runInNewContext(await readFile(join(here, '立绘引擎.js'), 'utf8'), ctx);
  return { data: ctx.window.ART_GAME_DATA, engine: ctx.window.ArtEngine };
}

test('立绘数据覆盖全部干员且包含最新干员与档案链接', async () => {
  const { data } = await loadArtEnv();
  assert.ok(data.operators.length >= 443, `干员数应不少于 443，实际 ${data.operators.length}`);
  for (const name of ['莫菲丝', '初旬', '罗兰', '阿米娅(近卫)', '阿米娅(医疗)']) {
    const op = data.operators.find((item) => item.name === name);
    assert.ok(op, `应包含干员 ${name}`);
    assert.ok(op.archive.startsWith('/干员档案展示版/干员档案/'), `${name} 应有有效档案链接`);
  }
});

test('内置纯 JS MD5 与 Node crypto MD5 对中文及标点完全一致', async () => {
  const { engine } = await loadArtEnv();
  const samples = [
    '立绘_阿米娅_1.png',
    '立绘_阿米娅(近卫)_2.png',
    '立绘_银灰_skin1.png',
    '头像_能天使_2.png',
    '头像_克洛丝.png',
    '技能_“潮涌，潮枯”.png',
  ];
  for (const text of samples) {
    const expected = crypto.createHash('md5').update(text, 'utf8').digest('hex');
    assert.equal(engine.md5Hex(text), expected, `MD5 不一致: ${text}`);
    assert.ok(engine.getPrtsImageUrl(text).startsWith(`https://media.prts.wiki/${expected[0]}/${expected.slice(0, 2)}/`));
  }
});

test('R2 主地址与 PRTS 兜底地址构造正确（覆盖立绘与头像）', async () => {
  const { engine } = await loadArtEnv();
  const artFile = '立绘_阿米娅(近卫)_2.png';
  const artHash = crypto.createHash('md5').update(artFile, 'utf8').digest('hex');
  const artSources = engine.getArtImageSources(artFile);
  assert.equal(artSources.primary, `${engine.R2_MEDIA_ENDPOINT}/art/${artHash}.webp`);
  assert.equal(
    artSources.fallback,
    `https://media.prts.wiki/${artHash[0]}/${artHash.slice(0, 2)}/${encodeURIComponent(artFile)}`,
  );

  const highAvatarFile = '头像_能天使_2.png';
  const highHash = crypto.createHash('md5').update(highAvatarFile, 'utf8').digest('hex');
  const highSources = engine.getAvatarImageSources('能天使', 6);
  assert.equal(highSources.primary, `${engine.R2_MEDIA_ENDPOINT}/avatar/${highHash}.webp`);
  assert.equal(engine.getOperatorAvatarUrl('能天使', 6), highSources.primary);
  assert.equal(
    highSources.fallback,
    `https://media.prts.wiki/${highHash[0]}/${highHash.slice(0, 2)}/${encodeURIComponent(highAvatarFile)}`,
  );
  assert.equal(engine.getPrtsAvatarUrl('能天使', 6), highSources.fallback);

  const lowAvatarFile = '头像_克洛丝.png';
  const lowHash = crypto.createHash('md5').update(lowAvatarFile, 'utf8').digest('hex');
  const lowSources = engine.getAvatarImageSources('克洛丝', 3);
  assert.equal(lowSources.primary, `${engine.R2_MEDIA_ENDPOINT}/avatar/${lowHash}.webp`);
  assert.equal(
    lowSources.fallback,
    `https://media.prts.wiki/${lowHash[0]}/${lowHash.slice(0, 2)}/${encodeURIComponent(lowAvatarFile)}`,
  );

  // 验证立绘尝试顺序：R2(CORS) -> PRTS(CORS) -> PRTS(无 CORS)
  const attempts = engine.buildArtLoadAttempts(artFile);
  assert.equal(attempts.length, 3);
  assert.deepEqual(
    Array.from(attempts, (a) => ({ url: a.url, cors: a.cors })),
    [
      { url: artSources.primary, cors: true },
      { url: artSources.fallback, cors: true },
      { url: artSources.fallback, cors: false },
    ],
  );

  // 验证头像主源使用 anonymous CORS 复用连接池，onerror 回退 PRTS 时清除 crossOrigin 且二次失败不死循环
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
  engine.applyImageWithFallback(fakeImg, highSources);
  assert.equal(fakeImg.src, highSources.primary);
  assert.equal(fakeImg.crossOrigin, 'anonymous');
  fakeImg.onerror();
  assert.equal(fakeImg.src, highSources.fallback);
  assert.equal(fakeImg.crossOrigin, null);
  assert.equal(removedCrossOrigin, true);
  assert.equal(fakeImg.dataset.fallbackApplied, '1');
  fakeImg.onerror();
  assert.equal(fakeImg.onerror, null);
});

test('立绘列表正确排除三星精二与异格阿米娅精一，且支持时装开关', async () => {
  const { data, engine } = await loadArtEnv();
  const kroos = data.operators.find((op) => op.name === '克洛丝');
  const kroosNoSkin = engine.getAvailableArts(kroos, false);
  assert.deepEqual([...kroosNoSkin.map((a) => a.filename)], ['立绘_克洛丝_1.png']);

  const guardAmiya = data.operators.find((op) => op.name === '阿米娅(近卫)');
  const guardArts = engine.getAvailableArts(guardAmiya, true);
  assert.ok(!guardArts.some((a) => a.filename.endsWith('_1.png')), '阿米娅(近卫)不应含精一立绘');
  assert.ok(guardArts.some((a) => a.filename === '立绘_阿米娅(近卫)_2.png'));

  const silverAsh = data.operators.find((op) => op.name === '银灰');
  const saWithSkin = engine.getAvailableArts(silverAsh, true);
  const saWithoutSkin = engine.getAvailableArts(silverAsh, false);
  assert.ok(saWithSkin.length > saWithoutSkin.length, '银灰开启时装应多出皮肤立绘');
  assert.equal(saWithoutSkin.find((a) => a.kind === 'e1').weight, 1);
  assert.equal(saWithoutSkin.find((a) => a.kind === 'e2').weight, 3);
});

test('缩放步长遵循 8x -> 6x -> 4x -> 2x -> 1x 且提示按间隔解锁', async () => {
  const { data, engine } = await loadArtEnv();
  assert.equal(engine.calcZoom(0, false), 8);
  assert.equal(engine.calcZoom(1, false), 6);
  assert.equal(engine.calcZoom(2, false), 4);
  assert.equal(engine.calcZoom(3, false), 2);
  assert.equal(engine.calcZoom(4, false), 1);
  assert.equal(engine.calcZoom(10, false), 1);
  assert.equal(engine.calcZoom(0, true), 1);

  const op = data.operators.find((item) => item.name === '银灰');
  assert.equal(engine.getDisplayedHints(op, 2, 3).length, 0);
  assert.equal(engine.getDisplayedHints(op, 3, 3).length, 1);
  assert.equal(engine.getDisplayedHints(op, 6, 3).length, 2);
  assert.equal(engine.getDisplayedHints(op, 99, 3).length, 5);
});

test('非透明中心挑选可跳过透明点并容忍 CORS 读取异常', async () => {
  const { engine } = await loadArtEnv();
  let calls = 0;
  const picked = engine.pickOpaqueCenter(
    () => (++calls >= 4 ? 255 : 0),
    100,
    100,
    30,
    () => 0.42,
  );
  assert.equal(picked.detected, true);
  assert.equal(calls, 4);

  const fallback = engine.pickOpaqueCenter(
    () => { throw new Error('tainted canvas'); },
    100,
    100,
    30,
    () => 0.35,
  );
  assert.equal(fallback.detected, false);
  assert.equal(fallback.cx, 0.35);
});
