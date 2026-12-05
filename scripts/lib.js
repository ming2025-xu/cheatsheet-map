/* cheatsheet-map 公共库：项目配置、浏览器查找、页面拼装 */
const fs = require('fs');
const path = require('path');

const SKILL_DIR = path.join(__dirname, '..');

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true;
      else { out[k] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

/** 项目根目录：--project <dir>，否则取当前工作目录 */
function projectDir(args) {
  const d = args.project ? path.resolve(args.project) : process.cwd();
  if (!fs.existsSync(path.join(d, 'project.json'))) {
    throw new Error('找不到 project.json：' + d + '\n先运行：node <skill>/scripts/scaffold.js <项目目录>');
  }
  return d;
}

function loadProject(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
}

/** puppeteer-core 装在项目目录里（scaffold 会装） */
function puppeteer(dir) {
  const candidates = [
    path.join(dir, 'node_modules', 'puppeteer-core'),
    'puppeteer-core'
  ];
  for (const c of candidates) {
    try { return require(c); } catch (e) { /* 试下一个 */ }
  }
  throw new Error('未找到 puppeteer-core，请先运行：npm install puppeteer-core --no-audit --no-fund（在项目目录）');
}

/** 依次尝试 Edge / Chrome / 环境变量 CHROME_PATH */
function findBrowser() {
  const list = [];
  if (process.env.CHROME_PATH) list.push(process.env.CHROME_PATH);
  if (process.platform === 'win32') {
    list.push(
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
    );
  } else if (process.platform === 'darwin') {
    list.push(
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    list.push('/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  }
  for (const p of list) if (fs.existsSync(p)) return p;
  throw new Error('未找到 Edge/Chrome，可用环境变量 CHROME_PATH 指定浏览器路径');
}

async function launch(dir) {
  const pp = puppeteer(dir);
  return pp.launch({
    executablePath: findBrowser(),
    headless: 'new',
    args: ['--no-sandbox', '--font-render-hinting=none', '--force-color-profile=srgb']
  });
}

/** 把 template.html + 若干页拼成完整 HTML */
function buildHtml(dir, ids, opts) {
  opts = opts || {};
  const proj = loadProject(dir);
  const tpl = fs.readFileSync(path.join(dir, 'build', 'template.html'), 'utf8');
  const parts = ids.map(id => {
    const f = path.join(dir, 'build', id + '.html');
    if (!fs.existsSync(f)) throw new Error('缺少页面文件：' + f);
    return fs.readFileSync(f, 'utf8');
  });
  let html = tpl.replace('<!--POSTERS-->', parts.join('\n'));
  if (opts.linkNav) {
    // 把导航标签变成锚点，便于全套 HTML 内跳转
    const map = {};
    proj.pages.forEach(p => { map[p.nav] = p.id; });
    html = html.replace(/<span class="pill( on)?">([^<]+)<\/span>/g, (m, on, txt) => {
      const id = map[txt];
      return id ? `<a class="pill${on || ''}" href="#${id}">${txt}</a>` : m;
    });
  }
  return html;
}

function writeTemp(dir, html, name) {
  const f = path.join(dir, 'build', name || '_all.html');
  fs.writeFileSync(f, html, 'utf8');
  return f;
}

function fileUrl(f) {
  return 'file:///' + f.replace(/\\/g, '/');
}

module.exports = { SKILL_DIR, parseArgs, projectDir, loadProject, puppeteer, findBrowser, launch, buildHtml, writeTemp, fileUrl };
