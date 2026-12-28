import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);

function resolveArchiveHref(name, archiveFiles) {
  if (archiveFiles.has(`${name}.html`)) {
    return `/干员档案展示版/干员档案/${encodeURIComponent(name)}.html`;
  }
  const baseName = name.replace(/[（(][^）)]+[）)]$/, '').trim();
  if (baseName && archiveFiles.has(`${baseName}.html`)) {
    return `/干员档案展示版/干员档案/${encodeURIComponent(baseName)}.html`;
  }
  return '';
}

export async function generateArtData() {
  const rawOperators = JSON.parse(await readFile(join(root, 'operators.json'), 'utf8'));
  let archiveFiles = new Set();
  try {
    archiveFiles = new Set(await readdir(join(root, '干员档案展示版', '干员档案')));
  } catch {
    archiveFiles = new Set();
  }

  const operators = rawOperators
    .filter((op) => op && typeof op['干员'] === 'string' && op['干员'].trim())
    .map((op) => {
      const name = op['干员'].trim();
      const rawRarity = Number.parseInt(op['稀有度'], 10);
      const rarity = Number.isFinite(rawRarity) ? rawRarity + 1 : 1;
      const skins = [];
      for (let i = 1; i <= 10; i++) {
        const skinName = op[`皮肤${i}名称`];
        if (typeof skinName === 'string' && skinName.trim()) {
          skins.push({ index: i, name: skinName.trim() });
        }
      }
      return {
        name,
        rarity,
        profession: String(op['职业'] || '').trim(),
        gender: String(op['性别'] || '').trim(),
        race: String(op['种族'] || '').trim(),
        birthplace: String(op['出身地'] || '').trim(),
        skins,
        archive: resolveArchiveHref(name, archiveFiles),
      };
    });

  const payload = {
    generatedAt: new Date().toISOString().slice(0, 10),
    operators,
  };

  await mkdir(here, { recursive: true });
  const output = `// 由根目录 operators.json 自动生成；运行 node 立绘猜干员/生成立绘数据.mjs 更新。\nwindow.ART_GAME_DATA = ${JSON.stringify(payload)};\n`;
  await writeFile(join(here, '立绘数据.js'), output, 'utf8');
  console.log(`立绘猜干员数据已生成：${operators.length} 名干员，${operators.reduce((sum, op) => sum + op.skins.length, 0)} 套时装立绘。`);
  return payload;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await generateArtData();
}
