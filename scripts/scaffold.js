#!/usr/bin/env node
/* 脚手架：按 project.json 生成 build/template.html 与各页骨架，并安装依赖。
 * 用法：node scaffold.js <项目目录> [--force]
 * 项目目录里必须已有 project.json（可从 assets/project.example.json 复制修改）。
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { SKILL_DIR, parseArgs, loadProject } = require('./lib');

const args = parseArgs(process.argv.slice(2));
const dir = path.resolve(args._[0] || process.cwd());
const proj = loadProject(dir);
const force = !!args.force;

const buildDir = path.join(dir, 'build');
fs.mkdirSync(buildDir, { recursive: true });
fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
fs.mkdirSync(path.join(dir, 'preview'), { recursive: true });

// 1) 模板：注入标题与语法高亮配置
const langs = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'assets', 'lang.json'), 'utf8'));
const langKey = proj.lang || 'none';
if (!langs[langKey]) {
  throw new Error('未知 lang: ' + langKey + '，可选：' + Object.keys(langs).filter(k => k[0] !== '_').join(', '));
}
const cfg = {};
['cmt', 'str', 'num', 'dec', 'kw', 'bi'].forEach(k => { cfg[k] = langs[langKey][k] || '(?!)'; });
let tpl = fs.readFileSync(path.join(SKILL_DIR, 'assets', 'template.html'), 'utf8');
tpl = tpl.replace('__TITLE__', proj.title).replace('__LANG_CONFIG__', JSON.stringify(cfg));
fs.writeFileSync(path.join(buildDir, 'template.html'), tpl, 'utf8');

// 2) 页面骨架
const skeleton = fs.readFileSync(path.join(SKILL_DIR, 'assets', 'page-skeleton.html'), 'utf8');
const total = proj.pages.length;
proj.pages.forEach((p, i) => {
  const f = path.join(buildDir, p.id + '.html');
  if (fs.existsSync(f) && !force) {
    console.log('  跳过（已存在） ' + p.id + '.html');
    return;
  }
  const pills = proj.pages.map((q, j) =>
    `<span class="pill${j === i ? ' on' : ''}">${q.nav}</span>`).join('');
  const html = skeleton
    .replace(/__ID__/g, p.id)
    .replace(/__TITLE__/g, proj.title)
    .replace(/__PAGE_TITLE__/g, p.nav)
    .replace(/__SUB__/g, p.sub || '')
    .replace(/__NAV__/g, pills)
    .replace(/__TAG__/g, `${i + 1} / ${total}`)
    .replace(/__FOOT_L__/g, `${proj.title} · ${p.nav}`)
    .replace(/__FOOT_R__/g, p.foot || proj.foot || '');
  fs.writeFileSync(f, html, 'utf8');
  console.log('  生成 ' + p.id + '.html');
});

// 3) 依赖
const pkg = path.join(dir, 'package.json');
if (!fs.existsSync(pkg)) {
  fs.writeFileSync(pkg, JSON.stringify({ name: 'cheatsheet-map-project', version: '1.0.0', private: true }, null, 2), 'utf8');
}
if (!fs.existsSync(path.join(dir, 'node_modules', 'puppeteer-core'))) {
  console.log('  安装 puppeteer-core ...');
  execSync('npm install puppeteer-core --no-audit --no-fund', { cwd: dir, stdio: 'inherit' });
}

console.log('\n✅ 脚手架完成：' + dir);
console.log('   下一步：编辑 build/pN.html 填内容，然后 node check.js --project ' + dir);
