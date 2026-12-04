// rooms.json 읽기 (hook.js·send.js 가 같이 쓴다).
//   rooms:   정해 둔 방 [{ no, name, paths }]. 세션 작업 폴더가 paths 아래면 그 방에 앉는다.
//   roots:   ["D:/AI"] 처럼 적으면 그 바로 아래 폴더마다 방이 하나씩 생긴다 (폴더 이름이 방 이름).
//            나중에 폴더를 새로 만들어도 다음 갱신 때 방이 저절로 생긴다.
//   exclude: roots 아래에서 방으로 만들지 않을 폴더 이름 ["영상"]
//   auto:    정한 방에 안 맞는 세션은 프로젝트 폴더(가장 바깥 git 저장소, 없으면 작업 폴더) 이름으로 방을 만든다.
// 정해 둔 방과 roots 방은 세션이 없어도 늘 보인다 (현황판이 빈 방에 '대기' 캐릭터를 앉힌다).

const fs = require('fs');
const path = require('path');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return fallback; }
}

function normPath(p) {
  return String(p || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

const SKIP = new Set(['node_modules', 'system volume information', '$recycle.bin']);

function subdirs(root) {
  try {
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[.$~]/.test(d.name) && !SKIP.has(d.name.toLowerCase()))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b, 'ko'));
  } catch (_) { return []; }
}

function loadRooms(file) {
  const cfg = readJson(file, null) || {};
  const rooms = (cfg.rooms || []).map((r) => ({
    no: r.no || '',
    name: r.name,
    paths: (Array.isArray(r.paths) ? r.paths : [r.paths]).filter(Boolean),
  })).filter((r) => r.name);
  const exclude = new Set([].concat(cfg.exclude || []).map((x) => String(x).toLowerCase()));
  const roots = [].concat(cfg.roots || []).filter(Boolean);
  for (const root of roots) {
    for (const name of subdirs(root)) {
      if (exclude.has(name.toLowerCase())) continue;
      const dir = path.join(root, name);
      const n = normPath(dir);
      // 정해 둔 방이 이미 이 폴더(또는 그 위 폴더)를 덮으면 그 방이 먼저다
      if (rooms.some((r) => r.paths.some((p) => { const q = normPath(p); return n === q || n.startsWith(q + '/'); }))) continue;
      let label = name;
      if (rooms.some((r) => r.name === label)) label = `${name} (${path.basename(path.resolve(root))})`;
      rooms.push({ no: '', name: label, paths: [dir], fromRoot: true });
    }
  }
  rooms.forEach((r, i) => { if (!r.no) r.no = String((i + 1) * 10); });
  const other = Object.assign({ no: '99', name: '기타' }, cfg.otherRoom || {});
  return { rooms, other, auto: !!cfg.auto, roots };
}

// Orca·git worktree(.git 이 파일이고 gitdir 이 <저장소>/.git/worktrees/<이름>) 안의 폴더를 원래 저장소 안의 같은 자리로 바꾼다.
// 예: C:\Users\me\orca\workspaces\AI-news\fiddler\workroom → D:\AI\AI-news\workroom (그래서 같은 방에 앉는다)
function canonicalCwd(cwd) {
  if (!cwd) return cwd;
  let dir = path.resolve(String(cwd));
  for (let i = 0; i < 15; i++) {
    const g = path.join(dir, '.git');
    let st = null;
    try { st = fs.statSync(g); } catch (_) {}
    if (st && st.isDirectory()) return cwd;
    if (st && st.isFile()) {
      const m = /^gitdir:\s*(.+?)\s*$/m.exec(readText(g));
      const wt = m && /^(.*)[\\/]\.git[\\/]worktrees[\\/][^\\/]+$/.exec(path.resolve(dir, m[1]));
      if (!wt) return cwd;
      return path.join(wt[1], path.relative(dir, path.resolve(String(cwd))));
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return cwd;
}

function readText(f) {
  try { return fs.readFileSync(f, 'utf8'); } catch (_) { return ''; }
}

module.exports = { loadRooms, canonicalCwd, normPath };
