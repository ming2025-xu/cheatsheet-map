#!/usr/bin/env node
/* 成品校验：检查 out/ 里的全套 HTML——锚点无悬空、高亮与页码一致、真实点击能跳到对应页。
 * 用法：node verify.js --project <项目目录>
 */
const fs = require('fs');
const path = require('path');
const { parseArgs, projectDir, loadProject, launch, fileUrl } = require('./lib');

const args = parseArgs(process.argv.slice(2));
const dir = projectDir(args);
const proj = loadProject(dir);
const f = path.join(dir, 'out', `${proj.outPrefix}-全套.html`);
if (!fs.existsSync(f)) { console.error('未找到 ' + f + '，先运行 render.js'); process.exit(1); }

(async () => {
  const b = await launch(dir);
  const p = await b.newPage();
  await p.setViewport({ width: 1420, height: 900 });
  await p.goto(fileUrl(f), { waitUntil: 'networkidle0' });

  const r = await p.evaluate(() => {
    const sheets = [...document.querySelectorAll('.sheet')];
    const ids = new Set(sheets.map(s => s.id));
    const bad = [];
    const rows = sheets.map((s, i) => {
      const pills = [...s.querySelectorAll('.nav .pill')];
      const onIdx = pills.findIndex(e => e.classList.contains('on'));
      const on = pills.filter(e => e.classList.contains('on')).map(e => e.textContent);
      const links = [...s.querySelectorAll('.nav a.pill')].map(a => a.getAttribute('href'));
      const dangling = links.filter(h => !h || !ids.has(h.slice(1)));
      if (onIdx !== i || on.length !== 1 || dangling.length) bad.push(s.id);
      return {
        id: s.id, on: on[0] || null, tag: s.querySelector('.tag').textContent.trim(),
        links: links.length, dangling: dangling.length,
        h: Math.round(s.getBoundingClientRect().height)
      };
    });
    return { rows, bad };
  });

  r.rows.forEach(x => console.log(`${x.id}  高亮=${x.on}  页码=${x.tag}  链接=${x.links}  悬空=${x.dangling}  高=${x.h}px`));

  // 真实点击测试（去重，跳过首页）
  const first = proj.pages[0].id;
  let clickBad = 0;
  const targets = [...new Set([1, Math.floor(proj.pages.length / 2), proj.pages.length - 1])]
    .map(i => proj.pages[i]).filter(t => t && t.id !== first);
  for (const target of targets) {
    const idx = proj.pages.findIndex(q => q.id === target.id);
    await p.evaluate((a, n) => {
      document.querySelector('#' + a + ' .nav a.pill:nth-of-type(' + n + ')').click();
    }, first, idx + 1);
    await new Promise(res => setTimeout(res, 350));
    const x = await p.evaluate(() => {
      let cur = null;
      document.querySelectorAll('.sheet').forEach(s => {
        if (s.getBoundingClientRect().top < window.innerHeight * 0.6) cur = s;
      });
      return { id: cur ? cur.id : null, on: cur ? [...cur.querySelectorAll('.pill.on')].map(e => e.textContent)[0] : null };
    });
    const ok = x.id === target.id && x.on === target.nav;
    if (!ok) clickBad++;
    console.log(`${ok ? '✅' : '❌'} 点击 ${first} 导航第 ${idx + 1} 个 → 可见 ${x.id}，高亮 ${x.on}（期望 ${target.id} / ${target.nav}）`);
  }

  await b.close();
  const fail = r.bad.length + clickBad;
  console.log(fail ? `\n❌ 共 ${fail} 处问题` : '\n✅ 成品校验通过');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
