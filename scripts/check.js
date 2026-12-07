#!/usr/bin/env node
/* 一站式体检：列高平衡 / 卡片位置 / 元素溢出 / 代码裁切 / 高亮结构 / 页码换行 / 导航高亮 / 结构完整性。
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
  const scopeErr = [];   // 卡片必须落在 .body > .col 内（pitfalls 第 1、2 条）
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

    // 代码块内不得出现真实标签。模板高亮走 el.textContent，会把真标签静默剥掉，
    // 渲染后内容缺失却查不出。要写 <div> 请用实体 &lt;div&gt;。
    const codeRe = /<pre class="code[^"]*">([\s\S]*?)<\/pre>/g;
    let cm;
    while ((cm = codeRe.exec(s))) {
      const inner = cm[1];
      const tag = inner.match(/<(?!\/?(?:span|br)\b)[a-zA-Z][^>]*>/);
      if (tag) {
        // 往前找最近的一张卡片注释作为定位信息
        const before = s.slice(0, cm.index);
        const allNames = [...before.matchAll(/<!-- =+ (.*?) =+ -->/g)];
        const cardName = allNames.length ? allNames[allNames.length - 1][1] : '(未找到卡片注释)';
        structErr.push(`${id} / ${cardName}: 代码块内出现真实标签 ${tag[0]}，高亮会把它静默剥掉——请改用实体 &lt;...&gt;`);
      }
    }

    // 卡片必须全部位于 .col 容器内。用深度扫描定位 .body 的直接子元素，
    // 任何 .card 出现在 .col 之外都是「手挪卡片」留下的结构性错误——
    // 这类错误 <div> 计数照样相等，旧版 check 完全查不出。
    const bodyStart = s.indexOf('<div class="body">');
    const footStart = s.indexOf('<div class="foot">');
    if (bodyStart < 0 || footStart < 0) {
      scopeErr.push(`${id}: 找不到 .body / .foot 容器`);
    } else {
      const bodyInner = s.slice(bodyStart + '<div class="body">'.length, footStart);
      // 扫描 .body 的直接子元素
      const re = /<div\b[^>]*>|<\/div>/g;
      let depth = 0, m, stray = 0, colCount = 0;
      while ((m = re.exec(bodyInner))) {
        const tag = m[0];
        if (tag.startsWith('</')) { depth--; continue; }
        if (depth === 0) {
          // .body 的直接子元素：只允许 <div class="col">
          if (/^<div\s+class="col"/.test(tag)) colCount++;
          else if (/^<div\s+class="card/.test(tag)) stray++;
          else stray++;   // 任何其它直接子元素也不该有
        }
        depth++;
      }
      if (colCount !== 3) scopeErr.push(`${id}: .body 直接子元素中 .col 为 ${colCount} 个，应为 3 个`);
      if (stray) scopeErr.push(`${id}: 有 ${stray} 个元素直接挂在 .body 下（不在任何 .col 内）——卡片被挪出了列容器，请用 balance.js 重排，不要手挪`);
    }
  }

  const html = buildHtml(dir, ids);
  const f = writeTemp(dir, html);
  const b = await launch(dir);
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
  await p.goto(fileUrl(f), { waitUntil: 'networkidle0' });

  const data = await p.evaluate((pageIds) => {
    const out = { pages: [], overflow: [], clip: [], tag: [], nav: [], sub: [], hl: [] };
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

      // 语法高亮是否吃掉了内容。
      // 模板用 hl(el.textContent) 重写 innerHTML：textContent 会剥掉代码块里的真实标签，
      // 所以源码里 <pre class="code"> 内只应出现转义实体（&lt; &gt;），
      // 一旦写了真标签，内容会被静默吞掉——渲染后只剩纯文本，check 查不出。
      sec.querySelectorAll('pre.code').forEach(el => {
        const inCard = el.closest('.card');
        const title = inCard ? inCard.querySelector('.card-h span').textContent : '(页眉/页脚)';
        const bad = [...el.querySelectorAll('*')].filter(e => e.tagName !== 'SPAN');
        if (bad.length) {
          out.hl.push(`${id} / ${title} :: 代码块内出现非 span 标签 <${bad[0].tagName.toLowerCase()}>，高亮可能破坏了结构`);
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
    ['卡片位置', scopeErr],
    ['元素溢出', data.overflow],
    ['代码裁切', data.clip],
    ['高亮结构', data.hl],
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
