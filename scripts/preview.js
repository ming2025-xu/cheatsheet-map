#!/usr/bin/env node
/* 预览切片：把长图切成 N 段，便于用看图工具逐段目视检查排版。
 * 用法：node preview.js --project <项目目录> <p1> [段数=3]
 */
const fs = require('fs');
const path = require('path');
const { parseArgs, projectDir, launch, buildHtml, writeTemp, fileUrl } = require('./lib');

const args = parseArgs(process.argv.slice(2));
const dir = projectDir(args);
const id = args._[0];
if (!id) { console.error('用法：node preview.js --project <dir> <p1> [段数]'); process.exit(1); }
const n = parseInt(args._[1] || '3', 10);
const outDir = path.join(dir, 'preview');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const html = buildHtml(dir, [id]);
  const f = writeTemp(dir, html, '_one.html');
  const b = await launch(dir);
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
  await p.goto(fileUrl(f), { waitUntil: 'networkidle0' });
  const box = await (await p.$('#' + id)).boundingBox();
  const h = Math.ceil(box.height / n);
  for (let i = 0; i < n; i++) {
    const y = i * h, hh = Math.min(h, box.height - y);
    if (hh <= 0) break;
    const out = path.join(outDir, `${id}_${i + 1}.png`);
    await p.screenshot({ path: out, clip: { x: 0, y, width: 1400, height: hh }, captureBeyondViewport: true });
    console.log(out);
  }
  console.log(`共 ${n} 段，每段约 ${h}px`);
  await b.close();
})().catch(e => { console.error(e.message || e); process.exit(1); });
