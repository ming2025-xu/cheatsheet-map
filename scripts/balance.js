#!/usr/bin/env node
/* 自动平衡三列：测量每张卡片高度，求解最优分列（优先保持阅读顺序，其次让三列等高），然后重写页面文件。
 * 用法：node balance.js --project <项目目录> <p1> [--maxdiff 300] [--pin "1:卡片名,2:卡片名"] [--dry]
 *   --pin     强制某张卡片落到指定列（1/2/3），卡片名 = 页面里 <!-- === 卡片名 === --> 的名字
 *   --maxdiff 允许的最大列高差（默认 300px）
 *   --dry     只打印方案，不写文件
 * 前提：页面内卡片注释名唯一（check.js 会校验）。
 */
const fs = require('fs');
const path = require('path');
const { parseArgs, projectDir, loadProject, launch, buildHtml, writeTemp, fileUrl } = require('./lib');

const args = parseArgs(process.argv.slice(2));
const dir = projectDir(args);
const proj = loadProject(dir);
const id = args._[0];
if (!id) { console.error('用法：node balance.js --project <dir> <p1> [--maxdiff 300] [--pin "1:名字"] [--dry]'); process.exit(1); }
const maxdiff = parseInt(args.maxdiff || '300', 10);
const dry = !!args.dry;
const GAP = 12;

const pageFile = path.join(dir, 'build', id + '.html');
const src = fs.readFileSync(pageFile, 'utf8');
const head = src.slice(0, src.indexOf('<div class="body">'));
const foot = src.slice(src.indexOf('<div class="foot">'));
const body = src.slice(src.indexOf('<div class="body">'), src.indexOf('<div class="foot">'));

// ---- 拆分卡片（按 <div> 配对扫描找平衡点，不能用正则删尾部 </div>）----
const parts = body.split(/(<!-- =+ .*? =+ -->)/);
const cards = {};
const order = [];
for (let i = 1; i < parts.length; i += 2) {
  const name = parts[i].match(/<!-- =+ (.*?) =+ -->/)[1].trim();
  const chunk = parts[i + 1];
  let depth = 0, end = null;
  const re = /<div\b|<\/div>/g;
  let m;
  while ((m = re.exec(chunk))) {
    depth += m[0] === '<div' ? 1 : -1;
    if (depth === 0) { end = m.index + m[0].length; break; }
  }
  if (end === null) throw new Error('卡片未闭合：' + name);
  cards[name] = parts[i] + '\n' + chunk.slice(0, end).replace(/\s+$/, '') + '\n\n';
  order.push(name);
}
if (!order.length) { console.error('未找到卡片'); process.exit(1); }
const dup = order.filter((n, i) => order.indexOf(n) !== i);
if (dup.length) { console.error('卡片注释名重复：' + [...new Set(dup)].join(', ')); process.exit(1); }

(async () => {
  // ---- 测量高度 ----
  const html = buildHtml(dir, [id]);
  const f = writeTemp(dir, html, '_one.html');
  const b = await launch(dir);
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
  await p.goto(fileUrl(f), { waitUntil: 'networkidle0' });
  const measured = await p.evaluate((pid) => {
    const sec = document.getElementById(pid) || document.querySelector('.sheet');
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
    const res = {};
    sec.querySelectorAll('.body > .col > .card').forEach(k => {
      const name = nameOf(k);
      if (name) res[name] = Math.round(k.getBoundingClientRect().height);
    });
    return res;
  }, id);
  await b.close();

  const h = order.map(n => {
    if (!(n in measured)) throw new Error('浏览器未测到卡片：' + n + '（检查注释是否紧贴在卡片上方）');
    return measured[n];
  });

  // ---- 解析 pin ----
  const pins = {};
  if (args.pin && typeof args.pin === 'string') {
    args.pin.split(',').forEach(s => {
      const mm = s.match(/^\s*([123])\s*[:=]\s*(.+?)\s*$/);
      if (!mm) { console.error('pin 格式应为 "1:卡片名"：' + s); process.exit(1); }
      if (!order.includes(mm[2])) { console.error('pin 指向不存在的卡片：' + mm[2] + '\n可选：' + order.join(' / ')); process.exit(1); }
      pins[order.indexOf(mm[2])] = parseInt(mm[1], 10) - 1;
    });
  }

  // ---- 求解 ----
  const n = order.length;
  const colH = bins => bins.map(bn => bn.reduce((s, i) => s + h[i], 0) + GAP * Math.max(0, bn.length - 1));
  const invOf = bins => {
    const seq = [].concat(...bins);
    let inv = 0;
    for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) if (seq[x] > seq[y]) inv++;
    return inv;
  };
  let best = null;
  const consider = bins => {
    for (const i in pins) if (!bins[pins[i]].includes(+i)) return;
    const hs = colH(bins);
    const d = Math.max(...hs) - Math.min(...hs);
    const inv = invOf(bins);
    const score = [d > maxdiff ? 1 : 0, inv, d];
    if (!best || lexLess(score, best.score)) best = { bins, hs, d, inv, score };
  };
  const lexLess = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };

  if (n <= 15) {
    const total = Math.pow(3, n);
    for (let mask = 0; mask < total; mask++) {
      const bins = [[], [], []];
      let x = mask;
      for (let i = 0; i < n; i++) { bins[x % 3].push(i); x = Math.floor(x / 3); }
      if (bins.some(bn => !bn.length)) continue;
      consider(bins);
    }
  } else {
    // 卡片太多（3^n 爆炸）：按高度降序贪心，再做跨列交换的爬山搜索
    const idx = [...Array(n).keys()].sort((a, b) => h[b] - h[a]);
    const bins = [[], [], []];
    idx.forEach(i => {
      let t = 0;
      for (let k = 1; k < 3; k++) if (colH(bins)[k] < colH(bins)[t]) t = k;
      bins[t].push(i);
    });
    bins.forEach(bn => bn.sort((a, b) => a - b));
    consider(bins);
    let improved = true, guard = 0;
    while (improved && guard++ < 200) {
      improved = false;
      for (let a = 0; a < 3; a++) for (let c = a + 1; c < 3; c++) {
        for (const i of bins[a]) for (const j of bins[c]) {
          const nb = bins.map(bn => bn.slice());
          nb[a] = nb[a].filter(v => v !== i).concat(j).sort((x, y) => x - y);
          nb[c] = nb[c].filter(v => v !== j).concat(i).sort((x, y) => x - y);
          if (nb.some(bn => !bn.length)) continue;
          const before = best;
          consider(nb);
          if (best !== before) { bins.forEach((bn, k) => { bn.length = 0; nb[k].forEach(v => bn.push(v)); }); improved = true; }
        }
      }
    }
  }

  if (!best) { console.error('没有满足 pin 约束的方案'); process.exit(1); }

  console.log(`=== ${id}  卡片 ${n} 张  最优列高差 ${best.d}px  阅读顺序逆序 ${best.inv}`);
  best.bins.forEach((bn, i) => {
    console.log(` col${i + 1} (${Math.round(best.hs[i])}px): ` + bn.map(k => order[k]).join(' | '));
  });
  if (best.d > maxdiff) console.log(`⚠️ 仍超过 maxdiff=${maxdiff}px，可考虑拆分最长卡片或增删内容`);

  if (dry) return;

  const out = [head, '<div class="body">\n'];
  best.bins.forEach(bn => {
    out.push('<div class="col">\n');
    bn.forEach(k => out.push(cards[order[k]]));
    out.push('</div>\n');
  });
  out.push('</div>\n');
  out.push(foot);
  fs.writeFileSync(pageFile, out.join(''), 'utf8');
  console.log('✅ 已重写 ' + pageFile);
})().catch(e => { console.error(e.message || e); process.exit(1); });
