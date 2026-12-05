#!/usr/bin/env node
/* 一站式体检：列高平衡 / 元素溢出 / 代码裁切 / 页码换行 / 导航高亮 / 结构完整性。
 * 用法：node check.js --project <项目目录> [p1 p2 ...] [--json] [--quiet]
 * 退出码：0 = 全部通过；1 = 有 ❌ 项。
 */
const fs = require('fs');
const path = require('path');
const { parseArgs, projectDir, loadProject, launch, buildHtml, writeTemp, fileUrl } = require('./lib');

const args = parseArgs(process.argv.slice(2));
const dir = projectDir(args);
const proj = loadProject(dir);
const ids = args._.length ? args._ : proj.pages.map(p => p.id);
const jsonOut = !!args.json;

(async () => {
  // ---- 结构检查（不需浏览器）----
  const structErr = [];
  for (const id of ids) {
    const f = path.join(dir, 'build', id + '.html');
    if (!fs.existsSync(f)) { structErr.push(`${id}: 文件缺失`); continue; }
    const s = fs.readFileSync(f, 'utf8');
    const o = (s.match(/<div\b/g) || []).length, c = (s.match(/<\/div>/g) || []).length;
    if (o !== c) structErr.push(`${id}: <div> 不配对（开 ${o} / 闭 ${c}）`);
    const cols = (s.match(/<div class="col">/g) || []).length;
    if (cols !== 3) structErr.push(`${id}: 应有 3 个 <div class="col">，实际 ${cols}`);
    const names = [...s.matchAll(/<!-- =+ (.*?) =+ -->/g)].map(m => m[1]);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    if (dup.length) structErr.push(`${id}: 卡片注释名重复（balance.js 需要唯一名）：${[...new Set(dup)].join(', ')}`);
    const cards = (s.match(/<div class="card /g) || []).length;
    if (cards !== names.length) structErr.push(`${id}: 卡片数 ${cards} 与注释标记数 ${names.length} 不一致`);
  }

  const html = buildHtml(dir, ids);
  const f = writeTemp(dir, html);
  const b = await launch(dir);
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
  await p.goto(fileUrl(f), { waitUntil: 'networkidle0' });

  const data = await p.evaluate((pageIds) => {
    const out = { pages: [], overflow: [], clip: [], tag: [], nav: [], sub: [] };
    const nameOf = k => {
      let n = k.previousSibling;
      while (n) {
        if (n.nodeType === 8) {
          const t = n.textContent.replace(/=+/g, '').trim();
          if (t) return t;
        }
        n = n.previousSibling;
      }
      return null;
    };
    pageIds.forEach((id, pi) => {
      const sec = document.getElementById(id);
      if (!sec) { out.pages.push({ id, missing: true }); return; }
      const body = sec.querySelector('.body');
      const cols = [...body.querySelectorAll(':scope > .col')].map(c => ({
        h: Math.round(c.getBoundingClientRect().height),
        cards: [...c.querySelectorAll(':scope > .card')].map(k => ({
          name: nameOf(k),
          title: k.querySelector('.card-h span').textContent,
          h: Math.round(k.getBoundingClientRect().height)
        }))
      }));
      const hs = cols.map(c => c.h);
      out.pages.push({
        id, cols,
        bodyH: Math.round(body.getBoundingClientRect().height),
        diff: hs.length ? Math.max(...hs) - Math.min(...hs) : 0
      });

      // 元素溢出卡片边框
      sec.querySelectorAll('.card').forEach(c => {
        const cb = c.getBoundingClientRect();
        const title = c.querySelector('.card-h span').textContent;
        c.querySelectorAll('pre.code, table, svg, .bits').forEach(e => {
          const r = e.getBoundingClientRect();
          if (r.right > cb.right - 4 || r.bottom > cb.bottom - 1) {
            out.overflow.push(`${id} / ${title} :: ${e.tagName}.${e.className} 超出 x${Math.round(r.right - cb.right)} y${Math.round(r.bottom - cb.bottom)}`);
          }
        });
      });

      // 代码块横向裁切（pre-wrap 后理论上不该出现）
      sec.querySelectorAll('pre.code').forEach(pre => {
        if (pre.scrollWidth > pre.clientWidth + 1) {
          const title = pre.closest('.card').querySelector('.card-h span').textContent;
          out.clip.push(`${id} / ${title} :: 超出 ${pre.scrollWidth - pre.clientWidth}px`);
        }
      });

      // 页码被挤成竖排
      const tag = sec.querySelector('.tag');
      if (tag) {
        const th = Math.round(tag.getBoundingClientRect().height);
        if (th > 40) out.tag.push(`${id}: 页码标签高 ${th}px（被副标题挤换行），请缩短 .sub`);
      }
      const sub = sec.querySelector('.sub');
      if (sub) {
        const sh = Math.round(sub.getBoundingClientRect().height);
        if (sh > 34) out.sub.push(`${id}: 副标题 ${sh}px（约 ${Math.round(sh / 20)} 行），建议压到一行`);
      }

      // 导航：标签数、当前高亮位置、页码文字
      const pills = [...sec.querySelectorAll('.nav .pill')];
      const onIdx = pills.findIndex(e => e.classList.contains('on'));
      const onCount = pills.filter(e => e.classList.contains('on')).length;
      out.nav.push({
        id, pills: pills.length, onIdx, onCount,
        onText: pills[onIdx] ? pills[onIdx].textContent : null,
        tagText: tag ? tag.textContent.trim() : null
      });
    });
    return out;
  }, ids);

  await b.close();

  // ---- 导航期望值 ----
  const navErr = [];
  data.nav.forEach(n => {
    const idx = ids.indexOf(n.id);
    const page = proj.pages.find(pg => pg.id === n.id);
    const expectIdx = proj.pages.findIndex(pg => pg.id === n.id);
    const expectTag = `${expectIdx + 1} / ${proj.pages.length}`;
    if (n.pills !== proj.pages.length) navErr.push(`${n.id}: 导航标签 ${n.pills} 个，应为 ${proj.pages.length} 个`);
    if (n.onCount !== 1) navErr.push(`${n.id}: 高亮标签 ${n.onCount} 个，应为 1 个`);
    else if (n.onIdx !== expectIdx) navErr.push(`${n.id}: 高亮在第 ${n.onIdx + 1} 位，应在第 ${expectIdx + 1} 位（${page ? page.nav : '?'}）`);
    if (n.tagText !== expectTag) navErr.push(`${n.id}: 页码 "${n.tagText}"，应为 "${expectTag}"`);
  });

  if (jsonOut) {
    console.log(JSON.stringify({ pages: data.pages }, null, 1));
    process.exit(0);
  }

  // ---- 报告 ----
  let bad = 0;
  const warn = [];
  data.pages.forEach(pg => {
    if (pg.missing) { console.log(`❌ ${pg.id}: 页面缺失`); bad++; return; }
    const hs = pg.cols.map(c => c.h);
    const ok = pg.diff <= 300;
    if (!ok) bad++;
    console.log(`${ok ? '✅' : '❌'} ${pg.id}  列高 ${hs.join(' / ')}  差 ${pg.diff}px${ok ? '' : '（>300px，建议跑 balance.js）'}`);
    if (!args.quiet) {
      pg.cols.forEach((c, i) => {
        console.log(`   col${i + 1} (${c.h}px)`);
        c.cards.forEach(k => console.log(`      ${String(k.h).padStart(5)}  ${k.title}`));
      });
    }
  });

  const groups = [
    ['结构', structErr],
    ['元素溢出', data.overflow],
    ['代码裁切', data.clip],
    ['页码换行', data.tag],
    ['导航高亮', navErr]
  ];
  groups.forEach(([label, list]) => {
    if (!list.length) { console.log(`✅ ${label}：无问题`); return; }
    bad += list.length;
    console.log(`❌ ${label}：${list.length} 处`);
    list.forEach(x => console.log('   ' + x));
  });
  if (data.sub.length) {
    console.log('⚠️ 副标题过长：');
    data.sub.forEach(x => console.log('   ' + x));
  }

  console.log(bad ? `\n共 ${bad} 处需要修复` : '\n全部检查通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
