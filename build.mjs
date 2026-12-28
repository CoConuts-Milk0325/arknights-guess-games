import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateRulePage } from './猜干员网页游戏/生成规则页.mjs';
import { generateOperatorSearchIndex } from './生成干员搜索索引.mjs';
import { generateGridData } from './九格填干员/生成九格数据.mjs';
import { generateArtData } from './立绘猜干员/生成立绘数据.mjs';
import { generateSkillData } from './技能猜干员/生成技能数据.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const output = join(root, 'dist');
const game = join(root, '猜干员网页游戏');
const grid = join(root, '九格填干员');
const art = join(root, '立绘猜干员');
const skill = join(root, '技能猜干员');
const voice = join(root, 'voice-guess-arknights');
const archive = join(root, '干员档案展示版');

try {
  await readFile(join(voice, 'package.json'));
} catch {
  throw new Error('语音游戏源码缺失，请检查 voice-guess-arknights/package.json；本项目不再使用 Git 子模块');
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
execFileSync(npm, ['ci'], { cwd: voice, stdio: 'inherit', shell: process.platform === 'win32' });
await generateOperatorSearchIndex();
await generateGridData();
await generateArtData();
await generateSkillData();
execFileSync(npm, ['run', 'build', '--', '--base=/voice/'], { cwd: voice, stdio: 'inherit', shell: process.platform === 'win32' });

await rm(output, { recursive: true, force: true });
await mkdir(join(output, 'clues'), { recursive: true });
await mkdir(join(output, 'grid'), { recursive: true });
await mkdir(join(output, 'art'), { recursive: true });
await mkdir(join(output, 'skill'), { recursive: true });
await mkdir(join(output, 'shared'), { recursive: true });
await mkdir(join(output, '干员档案展示版'), { recursive: true });

await cp(join(root, 'shared'), join(output, 'shared'), { recursive: true });
await cp(join(root, 'portal', 'index.html'), join(output, 'index.html'));
await cp(join(root, 'portal', 'style.css'), join(output, 'style.css'));
await cp(join(root, 'portal', 'assets'), join(output, 'assets'), { recursive: true });

await generateRulePage(game);
for (const name of ['游戏样式.css', '游戏逻辑.js', '事实索引.js', '干员搜索索引.js', '规则说明.css', '规则说明.html', '机制核对记录.md', '事实索引与游戏数据修改报告.md']) {
  await cp(join(game, name), join(output, 'clues', name));
}
const clueHtml = (await readFile(join(game, '首页.html'), 'utf8'))
  .replace('<head>', '<head>\n  <base href="/clues/">');
await writeFile(join(output, 'clues', 'index.html'), clueHtml);
await writeFile(join(output, 'clues', '首页.html'), clueHtml);

for (const name of ['九格样式.css', '九格引擎.js', '九格交互.js', '九格数据.js', '干员搜索索引.js']) {
  await cp(join(grid, name), join(output, 'grid', name));
}
const gridHtml = (await readFile(join(grid, '首页.html'), 'utf8'))
  .replace('<head>', '<head>\n  <base href="/grid/">');
await writeFile(join(output, 'grid', 'index.html'), gridHtml);
await writeFile(join(output, 'grid', '首页.html'), gridHtml);

for (const name of ['立绘样式.css', '立绘引擎.js', '立绘交互.js', '立绘数据.js', '干员搜索索引.js']) {
  await cp(join(art, name), join(output, 'art', name));
}
const artHtml = (await readFile(join(art, '首页.html'), 'utf8'))
  .replace('<head>', '<head>\n  <base href="/art/">');
await writeFile(join(output, 'art', 'index.html'), artHtml);
await writeFile(join(output, 'art', '首页.html'), artHtml);

for (const name of ['技能样式.css', '技能引擎.js', '技能交互.js', '技能数据.js', '干员搜索索引.js']) {
  await cp(join(skill, name), join(output, 'skill', name));
}
const skillHtml = (await readFile(join(skill, '首页.html'), 'utf8'))
  .replace('<head>', '<head>\n  <base href="/skill/">');
await writeFile(join(output, 'skill', 'index.html'), skillHtml);
await writeFile(join(output, 'skill', '首页.html'), skillHtml);

await cp(join(voice, 'dist'), join(output, 'voice'), { recursive: true });
const voiceIndex = join(output, 'voice', 'index.html');
await writeFile(voiceIndex, (await readFile(voiceIndex, 'utf8'))
  .replace('<head>', '<head>\n  <base href="/voice/">'));

const archiveOutput = join(output, '干员档案展示版');
for (const name of ['首页.html', '档案样式.css', '档案主题.js', '检索索引.js', '检索功能.js', '使用说明.md']) {
  await cp(join(archive, name), join(archiveOutput, name));
}
for (const name of ['干员档案', '非干员档案']) {
  await cp(join(archive, name), join(archiveOutput, name), { recursive: true });
}

await writeFile(join(output, '首页.html'), '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/clues/"><title>正在前往猜干员</title></head><body><a href="/clues/">前往猜干员</a></body></html>');
console.log('五玩法站点已生成至 dist/');
