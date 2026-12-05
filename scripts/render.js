#!/usr/bin/env node
/* 出图：每页一张 2 倍高清 PNG + 一份可连续滚动、导航可跳转的全套 HTML。
 * 用法：node render.js --project <项目目录> [p1 p2 ...] [--no-html]
 */
const fs = require('fs');
const path = require('path');
const { parseArgs, projectDir, loadProject, launch, buildHtml, writeTemp, fileUrl } = require('./lib');

const args = parseArgs(process.argv.slice(2));
const dir = projectDir(args);
const proj = loadProject(dir);
const ids = args._.length ? args._ : proj.pages.map(p => p.id);
const outDir = path.join(dir, 'out');
fs.mkdirSync(outDir, { recursive: true });

const fileName = p => `${proj.outPrefix}-${proj.pages.findIndex(q => q.id === p.id) + 1}-${p.file || p.nav.replace(/^.\s*/, '')}.png`;

(async () => {
  // 1) 单页 PNG
  const html = buildHtml(dir, ids);
  const f = writeTemp(dir, html);
  const b = await launch(dir);
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 2 });
  await p.goto(fileUrl(f), { waitUntil: 'networkidle0' });

  for (const id of ids) {
    const page = proj.pages.find(q => q.id === id);
    const el = await p.$('#' + id);
    if (!el) { console.error('❌ 缺少页面 ' + id); continue; }
    const box = await el.boundingBox();
    const name = fileName(page);
    await el.screenshot({ path: path.join(outDir, name) });
    console.log(`${id}  ${Math.round(box.width)}x${Math.round(box.height)}  ->  ${name}`);
  }
  await b.close();

  // 2) 全套 HTML
  if (!args['no-html']) {
    const allIds = proj.pages.map(q => q.id);
    let all = buildHtml(dir, allIds, { linkNav: true });
    all = all.replace('</style>', `
.sheet{margin:0 auto 26px;box-shadow:0 4px 22px rgba(0,0,0,.28)}
.nav .pill{cursor:pointer;text-decoration:none;display:inline-block}
body{padding:18px 0}
</style>`);
    const chain = proj.pages.map(q => q.nav).join(' → ');
    all = all.replace('<body>', `<body>
<div style="width:1400px;margin:0 auto 14px;display:flex;align-items:center;justify-content:space-between;
  font-family:'Microsoft YaHei',sans-serif;color:#fff">
  <div style="font-size:15px">${proj.title} · 全套 ${allIds.length} 张（点击右上角标签可跳转）</div>
  <div style="font-size:12px;opacity:.85">${chain}</div>
</div>`);
    const out = path.join(outDir, `${proj.outPrefix}-全套.html`);
    fs.writeFileSync(out, all, 'utf8');
    console.log('全套 HTML -> ' + path.basename(out));
  }
})().catch(e => { console.error(e.message || e); process.exit(1); });
