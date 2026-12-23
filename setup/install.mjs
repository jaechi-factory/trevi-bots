#!/usr/bin/env node
// 트레비 봇 팀 세팅 설치·최신으로 맞추기 (윈도우·맥 공용). 사용법: node "$HOME/projects/trevi-bots/setup/install.mjs" [--name <부르는 이름>] [--no-pull] | --rollback [<시각>|first]
// 여러 번 돌려도 같은 결과가 되게 만든다. 저장소 파일은 바꾸지 않고, 홈 폴더 쪽만 저장소에 맞춘다.
// 부르는 이름과 소개는 저장소 밖 ~/.trevi/me.md에만 두고, 이름이 정해져 있으면 다시 묻지 않는다.
// 다른 내용으로 덮어쓰는 파일·폴더는 ~/.trevi/backup/<시각>/ 에 먼저 옮겨 둔다.
// 원래 없던 것을 새로 만들면 ~/.trevi/created.txt에 적는다. 지울 때 이 목록에 있는 것만 지우면 내 파일을 잃지 않는다.
// 되돌리기: --rollback은 백업 목록만 보여 주고, --rollback <시각>은 그 백업을, --rollback first는 첫 설치 전의 것을 제자리로 돌린다.
// 알려진 한계: 되돌리기가 일부 실패한 뒤 되돌려진 파일을 새로 고치고 다시 되돌렸다면, 모두 취소할 때 그 파일은 새로 고친 판이 아니라 더 옛 상태로 간다(새로 고친 판은 백업에 있다).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WIN = process.platform === 'win32';
const HOME = os.homedir();
const HOME_FWD = HOME.replace(/\\/g, '/');
const PROJECTS = path.join(HOME, 'projects');
const RULES_DIR = path.join(PROJECTS, 'trevi-rules');
const TEAM_DIR = path.join(PROJECTS, 'trevi-bots');
const CLAUDE = path.join(HOME, '.claude');
const CODEX = path.join(HOME, '.codex');
const ME = path.join(HOME, '.trevi', 'me.md');
const REPO_BASE = process.env.TREVI_REPO_BASE ?? 'https://github.com/jaechi-factory'; // 시험할 때만 바꾼다
// 로그인 없이 받는다. 주소가 틀려도 로그인 창을 띄우며 멈추지 않게 한다.
process.env.GIT_TERMINAL_PROMPT = '0';
process.env.GCM_INTERACTIVE = 'never';
const ARGS = process.argv.slice(2);
const NO_PULL = ARGS.includes('--no-pull');
const SELF = `node "${fileURLToPath(import.meta.url).replace(/\\/g, '/')}"`; // PowerShell은 ~를 풀지 않아 진짜 경로로 알려 준다
const stampOf = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
const BACKUPS = path.join(HOME, '.trevi', 'backup');
function freeStamp() { // 같은 초에 생긴 다른 백업과 섞이지 않게 비어 있는 시각을 고른다
  let ms = Date.now();
  while (fs.existsSync(path.join(BACKUPS, stampOf(ms)))) ms += 1000;
  return stampOf(ms);
}
const BACKUP = path.join(BACKUPS, freeStamp());
const SOURCES = path.join(HOME, '.trevi', 'sources');
// 받은 폴더의 .git이 망가지면 git은 바깥 폴더에서 저장소를 찾는다. 홈을 git으로 관리하는 사람의 파일을 덮지 않게 여기서 멈춘다.
process.env.GIT_CEILING_DIRECTORIES = [SOURCES, PROJECTS].join(path.delimiter);

// 밖에서 받아 쓰는 부품. 모두 공개 저장소이고, 시험해 본 커밋에 고정한다(ECC는 태그 v2.2.3과 plan-canvas 파일 위치가 달라 커밋을 쓴다).
const EXTERNAL = [
  { name: 'ecc', repo: 'https://github.com/affaan-m/ECC.git', ref: 'bbc68bd694440e4cb8e3e516587254d8b4f6db84', items: [
    ...['accessibility', 'benchmark-methodology', 'brand-discovery', 'competitive-platform-analysis', 'competitive-report-structure', 'council',
      'design-system', 'frontend-design-direction', 'intent-driven-development', 'investor-materials', 'make-interfaces-feel-better',
      'market-research', 'product-lens', 'search-first', 'verification-loop'].map(s => [`skills/${s}`, `skills/${s}`]),
    ...['architect', 'build-error-resolver', 'code-architect', 'code-explorer', 'code-reviewer', 'planner', 'security-reviewer'].map(a => [`agents/${a}.md`, `agents/${a}.md`]),
    ...['aside', 'build-fix', 'feature-dev', 'plan', 'plan-prd', 'prp-prd', 'resume-session', 'save-session'].map(c => [`commands/${c}.md`, `commands/${c}.md`]),
    // plan-canvas 프로그램 (스킬·명령은 공통 규칙 저장소의 고친 판을 쓴다)
    ['package.json', 'ecc/package.json'], ['scripts/plan-canvas.js', 'ecc/scripts/plan-canvas.js'],
    ['scripts/hooks/plan-canvas-pending.js', 'ecc/scripts/hooks/plan-canvas-pending.js'], ['scripts/hooks/plan-canvas-sessions.js', 'ecc/scripts/hooks/plan-canvas-sessions.js'],
    ['scripts/lib', 'ecc/scripts/lib'],
  ] },
  { name: 'anthropic-skills', repo: 'https://github.com/anthropics/skills.git', ref: 'c82f95bc9d46711013adb11f692bcd915f559ce0', items: [['skills/frontend-design', 'skills/frontend-design']] },
  { name: 'ui-ux-pro-max', repo: 'https://github.com/nextlevelbuilder/ui-ux-pro-max-skill.git', ref: '9086b9277b88b529978a22dc523e05596206442d', items: [
    ['.claude/skills/ui-ux-pro-max', 'skills/ui-ux-pro-max'], ['LICENSE', 'skills/ui-ux-pro-max/LICENSE']] },
  { name: 'ben-ux-feedback', repo: 'https://github.com/jaechi-factory/ben-ux-feedback.git', ref: 'd2c74c6b16b7dd81ccca724fd4b59203fbd1ac6a', items: [['skill/ben-ux-feedback', 'skills/ben-ux-feedback']] },
  { name: 'ben-ux-writing', repo: 'https://github.com/jaechi-factory/ben-ux-writing.git', ref: 'a0cc91e3d31b16c1eaec0446ac752872edba3cb1', items: [['plugin/skills/ben-ux-writing', 'skills/ben-ux-writing']] },
];
// 코덱스에서도 쓰는 스킬: ~/.agents/skills/<이름> → ~/.claude/skills/<이름> 연결
const CODEX_SKILLS = ['accessibility', 'ben-ux-feedback', 'ben-ux-writing', 'benchmark-methodology', 'brand-discovery', 'competitive-platform-analysis',
  'competitive-report-structure', 'council', 'design-system', 'frontend-design-direction', 'html-file-production', 'intent-driven-development',
  'investor-materials', 'make-interfaces-feel-better', 'market-research', 'product-lens', 'search-first', 'seed-design', 'ui-ux-pro-max', 'verification-loop'];

const rows = []; // 점검표: { status: OK|MISS|SKIP, item, group: 'orca'|'' , note }
const todo = []; // 끝에 알려 줄 사람 할 일
const check = (ok, item, note = '', group = '') => rows.push({ status: ok === null ? 'SKIP' : ok ? 'OK' : 'MISS', item, note, group });
const log = msg => console.log(`  · ${msg}`);

function run(cmd, args = [], opts = {}) {
  // 윈도우에서 .cmd 실행 파일(npm 전역 설치 등)을 찾으려면 셸을 거쳐야 한다. 인자는 직접 따옴표로 감싼다.
  const line = WIN ? [cmd, ...args].map(a => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ') : null;
  const r = WIN
    ? spawnSync(line, { shell: true, encoding: 'utf8', timeout: opts.timeout ?? 180000, cwd: opts.cwd, env: opts.env ?? process.env })
    : spawnSync(cmd, args, { encoding: 'utf8', timeout: opts.timeout ?? 180000, cwd: opts.cwd, env: opts.env ?? process.env });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim(), status: r.status };
}
const found = new Map();
const has = cmd => { if (!found.has(cmd)) found.set(cmd, (WIN ? run('where', [cmd]) : run('sh', ['-c', `command -v ${cmd}`])).ok); return found.get(cmd); };

// --- 같은지 비교·덮어쓰기 ---------------------------------------------------
const SKIP_NAME = /^(__pycache__|.*\.pyc)$/; // 스킬을 쓰면 생기는 파일이라 비교에서 뺀다
const listDir = d => fs.readdirSync(d).filter(n => !SKIP_NAME.test(n)).sort();
function same(a, b) {
  if (!fs.existsSync(b)) return false;
  const sa = fs.statSync(a), sb = fs.statSync(b);
  if (sa.isDirectory() !== sb.isDirectory()) return false;
  if (!sa.isDirectory()) return fs.readFileSync(a).equals(fs.readFileSync(b));
  const la = listDir(a), lb = listDir(b);
  return la.length === lb.length && la.every((n, i) => n === lb[i] && same(path.join(a, n), path.join(b, n)));
}
function moveAside(dest) {
  const rel = path.relative(HOME, dest);
  const to = path.join(BACKUP, rel.startsWith('..') ? path.basename(dest) : rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(dest, to);
  log(`예전 것을 옮겨 둠: ${to}`);
}
// --- 새로 만든 것 목록 ---------------------------------------------------------
// 첫 줄의 시각은 첫 설치의 백업 시각이다. 그보다 앞선 백업(지웠다가 다시 설치한 경우)은 보지 않는다. apply.mjs도 같은 목록에 적는다.
const CREATED = path.join(HOME, '.trevi', 'created.txt');
const createdText = () => (fs.existsSync(CREATED) ? fs.readFileSync(CREATED, 'utf8') : '');
const createdLines = () => createdText().split(/\r?\n/).filter(l => l.startsWith('- ')).map(l => l.slice(2));
const firstStamp = () => createdText().match(/\d{8}T\d{6}/)?.[0] ?? '';
const EMPTY_ONLY = '/  (비어 있을 때만)';
function startList() {
  if (exists(CREATED)) return;
  fs.writeFileSync(CREATED, `# 트레비가 새로 만든 것 (첫 설치 ${path.basename(BACKUP)})\n# 설치 전부터 있던 것은 적지 않아요. 쓰는 법은 ~/projects/trevi-bots/setup/INSTALL.md의 "지우기"에 있어요.\n`);
}
function noteCreated(dest) { // 만들기 바로 전에 부른다. 도중에 끊겨도 목록이 앞서 있어야 한다.
  if (exists(dest) || [PROJECTS, path.join(HOME, '.trevi')].some(d => inside(dest, d))) return;
  const add = [];
  for (let p = dest; !exists(p) && path.dirname(p) !== p; p = path.dirname(p)) {
    const rel = path.relative(HOME, p).replace(/\\/g, '/'), home = inside(p, HOME);
    // 앞선 설치가 내 파일을 백업으로 옮긴 뒤 끊겼으면, 지금 비어 있어도 원래 있던 자리다
    if (p === dest && home && stamps().some(s => s >= firstStamp() && exists(path.join(BACKUPS, s, rel)))) return;
    add.push((home ? `~/${rel}` : p) + (p === dest ? '' : EMPTY_ONLY));
  }
  const have = new Set(createdLines()), fresh = add.filter(l => !have.has(l));
  if (fresh.length) fs.appendFileSync(CREATED, fresh.map(l => `- ${l}\n`).join(''));
}
function put(src, dest) {
  if (!fs.existsSync(src)) return false;
  if (same(src, dest)) return true;
  if (exists(dest)) moveAside(dest); else noteCreated(dest);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  log(`맞춤: ${dest}`);
  return same(src, dest);
}
const readText = f => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); // 맨 앞의 숨은 표시(BOM)가 있으면 떼고 읽는다
const exists = p => { try { fs.lstatSync(p); return true; } catch { return false; } };
function backupCopy(file) { // 고치기 전 원본을 백업 폴더에 복사해 둔다. 이번 설치에서 이미 해 뒀으면 그 원본을 지킨다.
  const rel = path.relative(HOME, file), to = path.join(BACKUP, rel.startsWith('..') ? path.basename(file) : rel);
  if (!fs.existsSync(file) || fs.existsSync(to)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(file, to);
  log(`백업: ${to}`);
}
const writeIfChanged = (file, text) => {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return;
  if (exists(file)) backupCopy(file); else noteCreated(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  log(`맞춤: ${file}`);
};

// 편집기 안에서만 쓰면 명령은 없고 설정만 있을 수 있다. ~/.claude에는 우리도 스킬을 놓으므로 Claude Code가 만드는 것으로 알아본다.
let HAS_CLAUDE = false, HAS_CODEX = false;
function findTools() { // 설치할 때만 찾는다. 되돌리기는 바깥 프로그램을 부르지 않는다.
  HAS_CLAUDE = has('claude') || [path.join(HOME, '.claude.json'), path.join(CLAUDE, 'settings.json'), path.join(CLAUDE, 'projects')].some(exists);
  HAS_CODEX = has('codex') || exists(CODEX);
}

// --- 0. 설명과 부르는 이름 --------------------------------------------------------
// 설명은 README.md의 표시된 자리에서 읽어, 같은 글을 두 번 두지 않는다.
function fromReadme(name) {
  const text = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  return (text.match(new RegExp(`<!-- ${name} -->([\\s\\S]*?)<!-- /${name} -->`))?.[1] ?? '').replace(/[*`]/g, '').trim();
}
const DEFAULT_NAME = '사용자님';
// 이름은 AI가 읽는 글과 명령에 섞일 수 있어 글자·숫자·빈칸·점·밑줄·붙임표만, 20자까지 남긴다.
const cleanName = s => [...String(s).normalize('NFC').replace(/['"`’‘“”]/g, '').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[ ._-]+/, '')].slice(0, 20).join('').trim() || DEFAULT_NAME;
const NAME_LINE = /^- 부르는 이름:[^\S\r\n]*(.*?)[^\S\r\n]*$/m;
const savedName = () => (fs.existsSync(ME) ? fs.readFileSync(ME, 'utf8').match(NAME_LINE)?.[1] ?? '' : '');
function saveName(name) {
  const text = fs.existsSync(ME) ? fs.readFileSync(ME, 'utf8') : fs.readFileSync(new URL('../templates/ME.md', import.meta.url), 'utf8');
  const line = `- 부르는 이름:${name ? ` ${name}` : ''}`;
  writeIfChanged(ME, NAME_LINE.test(text) ? text.replace(NAME_LINE, () => line) : `${text}${text.endsWith('\n') ? '' : '\n'}${line}\n`);
}
// AI나 자동 시험이 돌리면 물어도 답할 사람이 없다. 사람이 보는 화면에서도 2분 동안 답이 없으면, 미리 알린 대로 이어 간다.
const NO_ONE = ['CI', 'AI_AGENT', 'CLAUDECODE', 'CODEX_THREAD_ID', 'CODEX_SANDBOX', 'CODEX_CI', 'CURSOR_AGENT', 'GEMINI_CLI'];
const canAsk = () => process.stdin.isTTY && process.stdout.isTTY && !NO_ONE.some(k => process.env[k]);
const WAIT = Number(process.env.TREVI_WAIT_MS) || 120000; // 시험할 때만 바꾼다
function ask(question) {
  return new Promise(done => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const timer = setTimeout(() => rl.close(), WAIT);
    let answer = null; // null이면 답을 받지 못한 것
    rl.on('SIGINT', () => { console.log('\n멈췄어요. 설정은 하나도 바꾸지 않았어요. 다시 하려면 같은 명령을 실행해요.'); process.exit(130); });
    rl.on('close', () => { clearTimeout(timer); done(answer); });
    rl.question(question, a => { answer = a; rl.close(); });
  });
}
async function introduce() {
  if (!savedName() && NAME_ARG === null) {
    console.log(`\n${fromReadme('intro')}\n\n이 컴퓨터에서 바뀌는 것\n${fromReadme('changes')}`);
    if (canAsk()) {
      const answer = await ask('\n뭐라고 불러 드릴까요? 적은 그대로 불러요. (예: 민지님)\n그냥 Enter를 누르거나 2분 동안 답이 없으면 "사용자님"으로 부르고 설치를 이어 가요. 그만두려면 Ctrl+C를 눌러요.\n> ');
      if (answer !== null) return cleanName(answer);
    }
    console.log(`\n이름을 받지 못해 "${DEFAULT_NAME}"으로 불러요. 정하려면: ${SELF} --name 민지님`);
    return '';
  }
  return NAME_ARG === null ? savedName() : cleanName(NAME_ARG);
}

// --- 1. 준비물 ---------------------------------------------------------------
function prerequisites() {
  for (const tool of ['git', 'node']) check(has(tool), `준비물 ${tool}`, has(tool) ? '' : '설치 필요');
  check(HAS_CLAUDE || null, '준비물 Claude Code', HAS_CLAUDE ? '' : '없어서 Claude Code 설정은 건너뜀');
  check(HAS_CODEX || null, '준비물 Codex', HAS_CODEX ? '' : '없어서 Codex 설정은 건너뜀');
  if (!HAS_CLAUDE && !HAS_CODEX) check(false, 'Claude Code나 Codex', '둘 중 하나를 설치하고 다시 실행');
  check(has('orca') || null, '준비물 Orca', has('orca') ? '' : '없어서 봇 단계는 건너뜀', 'orca');
  const py = ['python3', ...(WIN ? ['python', 'py'] : [])].find(has);
  check(!!py || null, '준비물 python3', py ? '' : '없어서 ui-ux-pro-max 스킬의 검색 기능만 못 씀');
}

// --- 2. 저장소 받기·최신으로 ---------------------------------------------------
// 같은 이름의 폴더에 다른 것이 들어 있으면 덮지 않는다. 남이 고쳐 쓰는 복사본(fork)도 되도록 주소가 아니라 내용으로 알아본다.
const REPOS = [[RULES_DIR, 'trevi-rules', ['RULES.md', 'jev.mjs', 'apply.mjs']], [TEAM_DIR, 'trevi-bots', ['TEAM.md', 'setup/bots.json', 'setup/install.mjs']]];
const isEmptyDir = dir => fs.statSync(dir).isDirectory() && fs.readdirSync(dir).length === 0;
const foreignRepo = ([dir, , marks]) => exists(dir) && !isEmptyDir(dir) && !(fs.existsSync(path.join(dir, '.git')) && marks.every(m => fs.existsSync(path.join(dir, m))));
const STILL = '앞서 끊긴 받기가 아직 돌고 있음: 1분쯤 뒤 다시 실행';
const clear = dir => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); return true; } catch { return false; } }; // 받다 만 임시 폴더 치우기
function syncRepo([dir, name]) {
  const label = `저장소 ${name}`;
  if (!fs.existsSync(path.join(dir, '.git'))) {
    // 옆에 다 받은 뒤 제자리로 옮긴다. 받다가 끊겨도 반쯤 받은 폴더가 제자리에 남지 않는다.
    const part = path.join(PROJECTS, `.${name}-part`);
    fs.mkdirSync(PROJECTS, { recursive: true });
    if (!clear(part)) return check(false, label, STILL);
    const r = run('git', ['clone', `${REPO_BASE}/${name}.git`, part]);
    if (r.ok) { if (exists(dir)) fs.rmdirSync(dir); fs.renameSync(part, dir); } else console.log(r.out);
    return check(r.ok, label, r.ok ? '' : '받기 실패: 인터넷 연결을 확인하고 다시 실행');
  }
  if (NO_PULL) return check(true, label);
  const r = run('git', ['-C', dir, 'pull', '--ff-only']);
  if (!r.ok) console.log(r.out);
  const lock = path.join(dir, '.git', 'index.lock'); // 내가 쓰는 저장소라 다른 git이 쓰는 중일 수 있어 스스로 지우지 않는다
  if (!r.ok && exists(lock)) return check(false, label, `받다가 끊긴 표시가 남음: git을 쓰는 다른 프로그램이 없으면 ${lock} 파일을 지우고 다시 실행`);
  check(r.ok, label, r.ok ? '' : '최신으로 받기 실패: 인터넷 연결이나, 이 컴퓨터에서 저장소 파일을 고친 것이 있는지 확인');
}

// --- 3. 공통 규칙 연결 ---------------------------------------------------------
function claudeMd() {
  if (!HAS_CLAUDE) return check(null, '공통 규칙 연결 ~/.claude/CLAUDE.md', 'Claude Code 없음');
  const file = path.join(CLAUDE, 'CLAUDE.md');
  const lines = ['@~/projects/trevi-rules/RULES.md', '@~/.trevi/me.md'];
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const have = new Set(text.split(/\r?\n/).map(l => l.trim()));
  const add = lines.filter(l => !have.has(l));
  if (add.length) writeIfChanged(file, `${text}${text && !text.endsWith('\n') ? '\n' : ''}${add.join('\n')}\n`);
  check(true, '공통 규칙 연결 ~/.claude/CLAUDE.md');
}

// --- 4. 직접 고친 부품 (공통 규칙 저장소 backup/) ---------------------------------
function ownParts() {
  const b = path.join(RULES_DIR, 'backup');
  const groups = [['skills', path.join(CLAUDE, 'skills')], ['hooks', path.join(CLAUDE, 'hooks')], ['commands', path.join(CLAUDE, 'commands')], ['bin', path.join(HOME, '.local', 'bin')]];
  for (const [sub, to] of groups) {
    let ok = true;
    for (const name of fs.readdirSync(path.join(b, sub))) {
      if (!WIN && name.endsWith('.cmd')) continue; // 윈도우 전용 실행 파일
      ok = put(path.join(b, sub, name), path.join(to, name)) && ok;
      if (sub === 'bin' && !WIN) fs.chmodSync(path.join(to, name), 0o755);
    }
    check(ok, `직접 고친 부품 ${sub}`);
  }
}

// --- 5. 밖에서 받는 부품 ---------------------------------------------------------
function fetchSource({ name, repo, ref }) {
  // 가지 이름·커밋 어느 쪽이든 받도록 init + fetch로 받는다. --no-pull이면 이미 받은 것을 그대로 쓴다.
  const dir = path.join(SOURCES, name);
  // 받다가 끊기면 git의 잠금 파일이나 망가진 .git이 남는다. 다른 설치가 없는 것은 takeLock이 확인했으니, 통째로 새로 받는다.
  const git = path.join(dir, '.git');
  const broken = () => fs.readdirSync(git).some(n => n.endsWith('.lock')) || !run('git', ['-C', dir, 'rev-parse', '--git-dir']).ok;
  if (exists(git) && broken() && !clear(dir)) return null;
  const fresh = !exists(git);
  if (!fresh && NO_PULL) return dir;
  if (fresh && !run('git', ['init', '--quiet', dir]).ok) return null;
  const ok = run('git', ['-C', dir, 'fetch', '--quiet', '--depth', '1', repo, ref]).ok && run('git', ['-C', dir, 'checkout', '--quiet', '--force', 'FETCH_HEAD']).ok;
  return ok ? dir : null;
}
function externalParts() {
  for (const src of EXTERNAL) {
    const dir = fetchSource(src);
    if (!dir) { check(false, `받은 부품 ${src.name}`, `${src.repo} 받기 실패: 인터넷 연결을 확인하고 1분쯤 뒤 다시 실행`); continue; }
    // 여러 항목이 한 폴더에 들어가는 경우(LICENSE 덧붙이기)를 위해 폴더 단위 비교 뒤 파일을 얹는다.
    let ok = true;
    for (const [from, to] of src.items) {
      const s = path.join(dir, from), d = path.join(CLAUDE, to);
      if (!fs.existsSync(s)) { ok = false; log(`원본에 없음: ${src.name}/${from}`); continue; }
      if (fs.statSync(s).isDirectory() && src.items.some(([, t]) => t !== to && t.startsWith(`${to}/`))) {
        // 폴더 + 그 안에 얹을 파일이 있으면, 얹은 뒤 모습과 비교해야 매번 바뀌지 않는다.
        const staged = path.join(SOURCES, '.stage', to);
        fs.rmSync(staged, { recursive: true, force: true });
        fs.cpSync(s, staged, { recursive: true });
        for (const [f2, t2] of src.items) if (t2.startsWith(`${to}/`)) fs.cpSync(path.join(dir, f2), path.join(SOURCES, '.stage', t2), { recursive: true });
        ok = put(staged, d) && ok;
        fs.rmSync(path.join(SOURCES, '.stage'), { recursive: true, force: true });
      } else if (!src.items.some(([, t]) => t !== to && to.startsWith(`${t}/`))) {
        ok = put(s, d) && ok;
      }
    }
    check(ok, `받은 부품 ${src.name}`);
  }
}

// --- 6. 코덱스 스킬 연결 ---------------------------------------------------------
function codexLinks() {
  if (!HAS_CODEX) return check(null, '코덱스 스킬 연결 ~/.agents/skills', 'Codex 없음');
  const dir = path.join(HOME, '.agents', 'skills');
  const norm = p => path.resolve(p.replace(/^\\\\\?\\/, '')).replace(/[\\/]+$/, '').toLowerCase();
  let ok = true;
  for (const name of CODEX_SKILLS) {
    const target = path.join(CLAUDE, 'skills', name), link = path.join(dir, name);
    let cur = null;
    try { cur = norm(path.resolve(dir, fs.readlinkSync(link))); } catch {}
    if (cur === norm(target)) continue;
    if (exists(link)) moveAside(link); else noteCreated(link);
    fs.mkdirSync(dir, { recursive: true });
    fs.symlinkSync(target, link, WIN ? 'junction' : 'dir'); // 윈도우는 관리자 권한 없이 되는 정션
    log(`연결: ${link}`);
    ok = ok && fs.existsSync(path.join(link, 'SKILL.md'));
  }
  check(ok, '코덱스 스킬 연결 ~/.agents/skills');
}

// --- 7. 설정 합치기 (있던 설정은 지우지 않음) ------------------------------------------
function claudeSettings() {
  if (!HAS_CLAUDE) return check(null, '클로드 설정 합치기 ~/.claude/settings.json', 'Claude Code 없음');
  const part = JSON.parse(fs.readFileSync(path.join(RULES_DIR, 'backup', 'claude-settings-part.json'), 'utf8'));
  const file = path.join(CLAUDE, 'settings.json');
  const settings = fs.existsSync(file) ? JSON.parse(readText(file)) : {};
  const expand = s => (typeof s === 'string' ? s.replaceAll('$HOME', HOME_FWD) : s);
  const key = s => String(s).replace(/\\/g, '/').toLowerCase();
  // 모델이나 추론 강도를 하나라도 정해 뒀으면 둘 다 그대로 둔다. 꺼 둔 플러그인도 다시 켜지 않는다.
  if (settings.model === undefined && settings.effortLevel === undefined) Object.assign(settings, { model: part.model, effortLevel: part.effortLevel });
  settings.enabledPlugins = { ...part.enabledPlugins, ...settings.enabledPlugins };
  settings.extraKnownMarketplaces = { ...part.extraKnownMarketplaces, ...settings.extraKnownMarketplaces };
  settings.hooks ??= {};
  for (const [event, groups] of Object.entries(part.hooks ?? {})) {
    const list = (settings.hooks[event] ??= []);
    for (const g of groups) for (const h of g.hooks) {
      const hook = { ...h, command: expand(h.command), ...(h.args ? { args: h.args.map(expand) } : {}) };
      if (list.some(x => (x.hooks || []).some(y => key(y.command) === key(hook.command)))) continue;
      list.push({ ...(g.matcher ? { matcher: g.matcher } : {}), hooks: [hook] });
    }
  }
  writeIfChanged(file, JSON.stringify(settings, null, 2) + '\n');
  check(true, '클로드 설정 합치기 ~/.claude/settings.json');
}
function codexConfig() {
  if (!HAS_CODEX) return check(null, '코덱스 기본 모델', 'Codex 없음');
  const file = path.join(CODEX, 'config.toml');
  const text = fs.existsSync(file) ? readText(file) : '';
  const want = { model: '"gpt-6.2-sol"', model_reasoning_effort: '"medium"' };
  const cut = text.search(/^\[/m) === -1 ? text.length : text.search(/^\[/m); // 표 머리 앞까지가 맨 위 칸
  const mine = /^\s*["']?(model|model_reasoning_effort|profile)["']?\s*=/m.test(text.slice(0, cut)); // 하나라도 정해 뒀으면 그대로 둔다
  if (!mine) writeIfChanged(file, Object.entries(want).map(([k, v]) => `${k} = ${v}\n`).join('') + text);
  check(true, '코덱스 기본 모델 ~/.codex/config.toml');
}

// --- 8. 포니테일 플러그인 ---------------------------------------------------------
function ponytail() {
  const claudeEnv = { ...process.env }; delete claudeEnv.CLAUDE_CONFIG_DIR; // Orca 안에서 돌려도 ~/.claude에 설치한다
  const claudeHas = () => { try { return fs.readFileSync(path.join(CLAUDE, 'plugins', 'installed_plugins.json'), 'utf8').includes('"ponytail@ponytail"'); } catch { return false; } };
  if (!has('claude')) check(null, '포니테일 (클로드)', HAS_CLAUDE ? 'claude 명령이 없어 건너뜀: Claude Code를 켜면 설정을 보고 설치를 물어봐요' : 'Claude Code 없음');
  else {
    if (!claudeHas()) {
      backupCopy(path.join(CLAUDE, 'settings.json')); // claude 명령이 설정 파일을 직접 고친다
      for (const d of ['cache', 'marketplaces']) noteCreated(path.join(CLAUDE, 'plugins', d, 'ponytail'));
      run('claude', ['plugin', 'marketplace', 'add', 'DietrichGebert/ponytail'], { env: claudeEnv });
      const r = run('claude', ['plugin', 'install', 'ponytail@ponytail'], { env: claudeEnv });
      if (!r.ok) console.log(r.out);
    }
    check(claudeHas(), '포니테일 (클로드)');
  }
  const codexEnv = { ...process.env, CODEX_HOME: CODEX };
  const codexHas = () => { try { return fs.readFileSync(path.join(CODEX, 'config.toml'), 'utf8').includes('[plugins."ponytail@ponytail"]'); } catch { return false; } };
  if (!has('codex')) return check(null, '포니테일 (코덱스)', HAS_CODEX ? 'codex 명령이 없어 건너뜀' : 'Codex 없음');
  if (!codexHas()) {
    // 설정을 되돌리면 등록 줄만 사라지고 받은 폴더가 남아 다시 넣기가 실패한다. 우리가 받은 폴더면 백업으로 옮기고 다시 받고, 다른 곳에서 넣은 마켓이면 손대지 않는다.
    const ours = src => /^(https:\/\/github\.com\/|git@github\.com:)?DietrichGebert\/ponytail(\.git)?$/i.test(src);
    const file = path.join(CODEX, 'config.toml'), left = path.join(CODEX, '.tmp', 'marketplaces', 'ponytail');
    const listed = (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '').match(/^\[marketplaces\."?ponytail"?\][^[]*?^source\s*=\s*["'](.*)["']/m)?.[1];
    let foreign = listed !== undefined && !ours(listed);
    if (listed === undefined && exists(left)) {
      if (ours(run('git', ['-C', left, 'remote', 'get-url', 'origin']).out)) moveAside(left);
      else foreign = true;
    }
    if (foreign) return check(false, '포니테일 (코덱스)', `이름이 같은 다른 마켓이 있어 그대로 둠: ${listed ?? left}`);
    backupCopy(file); // codex 명령이 설정 파일을 직접 고친다
    for (const d of [left, path.join(CODEX, 'plugins', 'cache', 'ponytail')]) noteCreated(d);
    run('codex', ['plugin', 'marketplace', 'add', 'DietrichGebert/ponytail'], { env: codexEnv });
    const add = () => run('codex', ['plugin', 'add', 'ponytail@ponytail'], { env: codexEnv });
    let r = add();
    if (!r.ok) r = add(); // 윈도우에서 막 받은 폴더를 다른 프로그램이 잡고 있으면 "액세스 거부"가 한 번 난다
    if (!r.ok) console.log(r.out);
  }
  check(codexHas(), '포니테일 (코덱스)');
}

// --- 9. apply.mjs (코덱스 규칙·허용 규칙·삭제 확인) ----------------------------------
function applyRules() {
  const r = run('node', [path.join(RULES_DIR, 'apply.mjs')], { env: { ...process.env, TREVI_BACKUP: BACKUP } });
  for (const line of r.out.split(/\r?\n/)) if (line) log(`apply: ${line}`);
  const orcaMiss = r.out.split(/\r?\n/).some(l => l.startsWith('MISS') && /orca/i.test(l));
  const codexMiss = r.out.split(/\r?\n/).some(l => l.startsWith('MISS') && !/orca/i.test(l));
  check(!r.ok ? false : !HAS_CODEX ? null : !codexMiss, 'apply.mjs (코덱스 규칙)', !HAS_CODEX ? 'Codex 없음' : codexMiss ? '코덱스를 한 번 켠 뒤 다시' : '');
  if (orcaMiss && has('orca') && HAS_CODEX) check(false, 'apply.mjs (Orca 코덱스 규칙)', 'Orca에서 코덱스 봇을 한 번 켠 뒤 다시', 'orca');
}

// --- 10. 검수 도장 (두 저장소의 올리기 직전 검사) -----------------------------------
function reviewGate() {
  const hook = run('node', [path.join(RULES_DIR, 'hooks', 'review-gate.mjs'), 'hook']);
  for (const dir of [RULES_DIR, TEAM_DIR]) {
    const label = `검수 도장 ${path.basename(dir)}`;
    const file = path.join(dir, '.git', 'hooks', 'pre-push');
    if (!hook.ok || !hook.out.startsWith('#!/bin/sh\n# trevi-review-gate:')) { check(false, label, '공통 규칙 저장소의 hooks/review-gate.mjs를 실행하지 못함'); continue; }
    if (run('git', ['-C', dir, 'config', '--get', 'core.hooksPath']).out) { check(null, label, 'git 설정 core.hooksPath가 있어 걸지 않음'); continue; }
    if (exists(file) && !fs.readFileSync(file, 'utf8').startsWith('#!/bin/sh\n# trevi-review-gate:')) { check(false, label, `다른 훅이 이미 있어 덮지 않음: ${file}`); continue; }
    writeIfChanged(file, `${hook.out}\n`);
    fs.chmodSync(file, 0o755);
    check(true, label);
  }
}

// --- 11. 봇 ----------------------------------------------------------------------
function bots() {
  const { bots: list } = JSON.parse(fs.readFileSync(path.join(TEAM_DIR, 'setup', 'bots.json'), 'utf8'));
  if (!has('orca')) return check(null, '봇 맞추기', 'Orca 없음', 'orca');
  const r = run('orca', ['bot', 'list', '--json']);
  let have = [];
  try { have = JSON.parse(r.out).result.bots.map(b => b.name); } catch { return check(false, '봇 목록 읽기', 'Orca가 켜져 있는지 확인', 'orca'); }
  const codex = has('codex');
  for (const bot of list) {
    if (bot.agent === 'codex' && !codex) { check(null, `봇 ${bot.name}`, 'Codex 없음', 'orca'); continue; }
    if (!have.includes(bot.name)) {
      todo.push(`orca bot create --offer --name ${bot.name} --purpose '${bot.purpose}' --agent ${bot.agent} --model ${bot.model} --effort ${bot.effort} --watches '${bot.watches}' --does '${bot.does}' --reports '${bot.reports}'`);
      check(false, `봇 ${bot.name}`, '없음: 아래 만들기 명령', 'orca');
      continue;
    }
    const home = path.join(HOME, '.orca', 'bots', bot.name.toLowerCase());
    if (!fs.existsSync(home)) { check(false, `봇 ${bot.name}`, `${home} 없음`, 'orca'); continue; }
    // 이름만 같은 사용자의 봇은 건드리지 않는다. 카드로 막 만든 봇은 SOUL.md에 한 줄 역할(purpose)이 들어 있다. 봇의 모델과 기억도 바꾸지 않는다.
    const soul = path.join(home, 'SOUL.md'), now = fs.existsSync(soul) ? fs.readFileSync(soul, 'utf8') : '';
    if (now.trim() && !now.includes(bot.purpose) && !/^# .*\r?\n+나는 제품 팀의 /.test(now)) { check(null, `봇 ${bot.name}`, '이름이 같은 다른 봇이 있어 그대로 둠', 'orca'); continue; }
    let ok = put(path.join(TEAM_DIR, 'souls', `${bot.name}.md`), soul);
    const skills = path.join(TEAM_DIR, 'setup', 'skills', bot.name);
    if (fs.existsSync(skills)) for (const s of fs.readdirSync(skills)) ok = put(path.join(skills, s), path.join(home, 'skills', s)) && ok;
    check(ok, `봇 ${bot.name}`, '', 'orca');
  }
}

// --- 되돌리기 (--rollback) -------------------------------------------------------
const linkOf = p => { try { return fs.readlinkSync(p); } catch { return null; } };
const isFile = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const PARTS = EXTERNAL.flatMap(s => s.items.map(([, to]) => `.claude/${to}`));
// 설치가 폴더째 옮겨 둔 자리인지. 그 밖의 폴더는 백업에 일부만 있어서 파일을 하나씩 돌린다.
const wholeDir = rel => PARTS.includes(rel) || rel === '.codex/.tmp/marketplaces/ponytail' || /(^|\/)skills\/[^/]+$/.test(rel);
const FIRST = 'first';
// 되돌릴 것 [자리, 백업 폴더]. first는 첫 설치부터 쌓인 백업에서 자리마다 가장 오래된 것, 곧 트레비가 손대기 전의 것을 고른다.
function picked(target) {
  if (target !== FIRST) return unitsIn(path.join(BACKUPS, target)).map(u => [u, path.join(BACKUPS, target)]);
  const made = createdLines(), within = (a, b) => a === b || a.startsWith(`${b}/`), out = [];
  for (const s of stamps()) {
    if (s < firstStamp() || noteOf(s)) continue;
    for (const u of unitsIn(path.join(BACKUPS, s))) {
      if (u.startsWith('.trevi/') || made.some(m => within(`~/${u}`, m)) || out.some(([v]) => within(u, v) || within(v, u))) continue; // 원래 없던 것이거나 더 오래된 것이 있다
      out.push([u, path.join(BACKUPS, s)]);
    }
  }
  return out;
}
// 백업에 든 것을 되돌릴 단위(파일, 연결, 통째로 옮긴 폴더)로 나눈다
function unitsIn(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel)).sort().flatMap(name => {
    const r = rel ? `${rel}/${name}` : name;
    return fs.lstatSync(path.join(dir, r)).isDirectory() && !wholeDir(r) ? unitsIn(dir, r) : [r];
  });
}
const countFiles = p => (fs.lstatSync(p).isDirectory() ? fs.readdirSync(p).reduce((n, x) => n + countFiles(path.join(p, x)), 0) : 1);
// 되돌리지 않는 자리와 그 이유
const skipWhy = rel => (!rel.includes('/') ? '홈 밖 파일이라 원래 자리를 몰라요'
  : rel.startsWith('projects/') ? '저장소의 검수 도장 검사라서 되돌리지 않아요' : '');
const inside = (p, dir) => { const r = path.relative(dir, p); return r === '' || (r.split(path.sep)[0] !== '..' && !path.isAbsolute(r)); };
// 연결을 거쳐 저장소 원본이나 홈 밖에 쓰게 되면 그 이유. through: 대상이 연결이면 그 너머에 쓰는지(아니면 연결 자체를 바꾼다)
function linkedAway(dest, through) {
  let at = through ? dest : path.dirname(dest);
  while (!exists(at)) at = path.dirname(at);
  const real = p => fs.realpathSync.native(p);
  if (inside(real(at), real(HOME)) && !(exists(PROJECTS) && inside(real(at), real(PROJECTS)))) return '';
  return `연결 너머의 저장소나 홈 밖 파일이라 쓰지 않았어요 (${real(at)})`;
}
// 되돌린 자리에 따라 알려 줄 것
const GUARD = /^\.claude\/(settings\.json$|hooks\/)|^\.codex\/(hooks\.json|config\.toml)$/; // config.toml에는 코덱스가 자동 동작을 믿는다는 표시가 있다
const GUARD_NOTE = '삭제 확인 장치가 옛것으로 돌아가거나 꺼질 수 있어요. 다시 켜려면 설치를 다시 실행하고, 코덱스는 /hooks에서 믿음 처리도 해요.';
function unchanged(from, dest) {
  try {
    if (linkOf(from) !== null) return linkOf(from) === linkOf(dest);
    if (linkOf(dest) !== null && !isFile(dest)) return false;
    return same(from, dest);
  } catch { return false; } // 끊긴 연결이 든 폴더는 비교할 수 없어 다른 것으로 본다
}
function copyTree(from, to) {
  // fs.cpSync는 윈도우에서 정션을 관리자 권한이 필요한 연결로 바꾼다
  const link = linkOf(from);
  if (link !== null) fs.symlinkSync(link, to, WIN && !isFile(from) ? 'junction' : null);
  else if (fs.statSync(from).isDirectory()) {
    fs.mkdirSync(to);
    for (const n of fs.readdirSync(from)) copyTree(path.join(from, n), path.join(to, n));
  } else fs.copyFileSync(from, to);
}
// 지금 것을 keep에 옮겨 두고 백업을 제자리에 놓는다. 실패하면 지금 것을 도로 놓고 이유를 돌려준다.
function restore(from, dest, keep) {
  const had = exists(dest);
  const inPlace = linkOf(from) === null && isFile(from) && isFile(dest); // 같은 파일 안을 다시 써야 Orca 코덱스 규칙의 하드링크가 유지된다
  let saved = false;
  try {
    const away = linkedAway(dest, inPlace);
    if (away) return away;
    if (had) {
      fs.mkdirSync(path.dirname(keep), { recursive: true });
      if (inPlace) fs.copyFileSync(dest, keep); else fs.renameSync(dest, keep);
      saved = true;
    }
    if (inPlace) {
      fs.writeFileSync(dest, fs.readFileSync(from));
      if (!WIN) fs.chmodSync(dest, fs.statSync(from).mode);
    } else {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      copyTree(from, dest);
    }
    return null;
  } catch (e) {
    try {
      if (inPlace) { if (saved && !same(keep, dest)) fs.writeFileSync(dest, fs.readFileSync(keep)); }
      else if (saved || !had) {
        fs.rmSync(dest, { recursive: true, force: true });
        if (saved) fs.renameSync(keep, dest);
      }
      fs.rmSync(keep, { recursive: true, force: true });
      return `${e.message} → 지금 것을 그대로 뒀어요`;
    } catch { return `${e.message} → 지금 것은 ${keep} 에 있어요`; }
  }
}
const noteFile = stamp => path.join(BACKUPS, `${stamp}.json`); // 되돌리기가 만든 백업에만 붙는 기록 { to: 되돌린 시각, undo: 취소할 때 쓸 시각들, done }
const noteOf = stamp => { try { return JSON.parse(fs.readFileSync(noteFile(stamp), 'utf8')); } catch { return null; } };
// 설치와 되돌리기는 한 번에 하나만 돈다.
// shortcut: 멈춘 것이 남긴 잠금을 둘이 동시에 치우면 겹칠 수 있음, 실제로 겹치면 잠금을 바꿔 보기
const LOCK = path.join(HOME, '.trevi', 'lock');
const BUSY = `다른 설치나 되돌리기가 돌고 있어서 아무것도 바꾸지 않았어요. 돌고 있는 것이 없는데도 나오면 이 파일을 지우고 다시 실행해요: ${LOCK}`;
function takeLock() {
  try {
    const pid = Number(fs.readFileSync(LOCK, 'utf8'));
    try { process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') fs.rmSync(LOCK, { force: true }); } // 그 프로그램이 이미 끝났다
  } catch {}
  try {
    fs.mkdirSync(path.dirname(LOCK), { recursive: true });
    fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' });
    return true;
  } catch (e) {
    console.log(e.code === 'EEXIST' ? BUSY : `시작하지 못해서 아무것도 바꾸지 않았어요: ${e.message}`);
    return false;
  }
}
function freeLock() {
  try {
    if (fs.readFileSync(LOCK, 'utf8') === String(process.pid)) fs.rmSync(LOCK); // 겹친 다른 것의 잠금은 지우지 않는다
  } catch (e) { if (e.code !== 'ENOENT') console.log(`잠금 파일을 지우지 못했어요. 다음에 실행할 때 저절로 치워요: ${LOCK}`); }
}
const stamps = () => (fs.existsSync(BACKUPS) ? fs.readdirSync(BACKUPS).filter(n => /^\d{8}T\d{6}$/.test(n)).sort() : []);

function listBackups() {
  const all = stamps();
  for (const s of all) {
    const dir = path.join(BACKUPS, s), units = unitsIn(dir);
    const at = new Date(s.replace(/^(....)(..)(..)T(..)(..)(..)$/, '$1-$2-$3T$4:$5:$6Z')).toLocaleString('ko-KR');
    const to = noteOf(s)?.to;
    console.log(`\n${s}  (이 컴퓨터 시각 ${at}, 파일 ${countFiles(dir)}개)${to ? ` — 되돌리기 전 상태: ${to === FIRST ? '첫 설치 전으로' : `${to} 백업으로`} 되돌린 것을 취소할 때 써요` : ''}`);
    const changes = units.filter(u => !skipWhy(u) && !unchanged(path.join(dir, u), path.join(HOME, u)));
    for (const u of units) console.log(`  - ${u.includes('/') ? '~/' : ''}${u}${skipWhy(u) ? ` (${skipWhy(u)})` : changes.includes(u) ? '' : ' (지금과 같음)'}`);
    if (changes.some(u => GUARD.test(u))) console.log(`  ! ${GUARD_NOTE}`);
  }
  if (!all.length) console.log(`백업이 없어요: ${BACKUPS}`);
  const last = all.findLast(s => !noteOf(s));
  if (last) console.log(`\n첫 설치 전으로 되돌리기: ${SELF} --rollback ${FIRST}`);
  if (last) console.log(`설치나 apply.mjs가 마지막으로 덮어쓰기 전으로 되돌리기: ${SELF} --rollback ${last}`);
  return 0;
}

function rollback(args) {
  if (!args.length) return listBackups();
  if (args.length > 1 || !(args[0] === FIRST ? stamps().length : stamps().includes(args[0]))) {
    console.log(`그런 백업이 없어서 아무것도 바꾸지 않았어요: ${args.join(' ')}\n--rollback만 쓰면 백업 목록이 나와요.`);
    return 1;
  }
  if (!takeLock()) return 1;
  try { return rollbackTo(args[0]); } finally { freeLock(); }
}

function rollbackTo(target) {
  const units = picked(target);
  const work = units.filter(([u, from]) => !skipWhy(u) && !unchanged(path.join(from, u), path.join(HOME, u)));
  const done = [], failed = [];
  if (work.length) {
    const before = noteOf(stamps().findLast(noteOf)); // 바로 앞 되돌리기
    const now = freeStamp(), keep = path.join(BACKUPS, now);
    try { fs.mkdirSync(keep); } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      console.log(BUSY); // 같은 순간에 시작한 다른 되돌리기가 먼저 만들었다
      return 1;
    }
    // 같은 시각으로 되돌리다 일부가 남아 다시 하는 것이면, 모두 취소할 때 앞의 것까지 차례로 써야 한다
    const note = { to: target, undo: [now, ...(before?.to === target && !before.done ? before.undo : [])], done: false };
    fs.writeFileSync(noteFile(now), JSON.stringify(note));
    console.log(`지금 것을 ~/.trevi/backup/${now}/ 에 옮겨 두면서 ${target === FIRST ? '첫 설치 전으로' : `${target} 백업으로`} 되돌려요.`);
    for (const [u, from] of work) {
      const why = restore(path.join(from, u), path.join(HOME, u), path.join(keep, u));
      (why ? failed : done).push(u);
      console.log(why ? `  실패   ~/${u}: ${why}` : `  되돌림 ~/${u}${exists(path.join(keep, u)) ? '' : ' (지금은 없던 자리)'}`);
    }
    console.log(`\n${work.length}개 중 ${done.length}개를 되돌렸고 ${failed.length}개는 실패했어요.`);
    if (failed.length) console.log('다른 프로그램이 쓰고 있어서 실패했다면 그 프로그램을 닫고 같은 명령을 다시 실행해요. 남은 것만 되돌려요.');
    if (unitsIn(keep).length) fs.writeFileSync(noteFile(now), JSON.stringify({ ...note, done: !failed.length }));
    else { // 옮겨 둔 것이 없으면 빈 백업을 남기지 않는다
      note.undo.shift();
      for (const p of [keep, noteFile(now)]) fs.rmSync(p, { recursive: true, force: true });
    }
    if (note.undo.length) console.log(`\n이 되돌리기를 취소하려면${note.undo.length > 1 ? ' 아래 명령을 위에서부터 차례로 모두 실행해요 (여러 번에 나눠 되돌렸어요)' : ''}:\n${note.undo.map(s => `  ${SELF} --rollback ${s}`).join('\n')}`);
  } else console.log('이 백업에서 되돌릴 것이 없어요. 되돌릴 수 있는 것은 모두 지금과 같아요.');
  if (done.some(u => GUARD.test(u))) console.log(`\n주의: ${GUARD_NOTE}\n  ${SELF}`);
  console.log('\n되돌리지 못하는 것');
  for (const [u, from] of units.filter(([u]) => skipWhy(u))) console.log(`  - ${path.join(from, u)}: ${skipWhy(u)}`);
  console.log('  - 설치나 apply.mjs가 새로 만든 파일(백업에 없어요), 저장소, 봇 모델, 내려받은 플러그인은 지금 그대로예요.');
  if (exists(CREATED)) console.log(`새로 만든 것의 목록: ${CREATED}`);
  return failed.length ? 1 : 0;
}

// --- 실행 --------------------------------------------------------------------
function step(name, fn) {
  console.log(`\n[${name}]`);
  try { fn(); } catch (e) { check(false, name, `오류: ${e.message}`); }
}

let NAME_ARG = null;
const rest = [];
for (let i = 0; i < ARGS.length; i++) {
  if (ARGS[i] === '--no-pull') continue;
  if (ARGS[i].startsWith('--name=')) NAME_ARG = ARGS[i].slice(7);
  else if (ARGS[i] === '--name' && i + 1 < ARGS.length && !ARGS[i + 1].startsWith('--')) NAME_ARG = ARGS[++i];
  else rest.push(ARGS[i]);
}
if (rest.length) {
  let code = 1;
  if (/^--rollback(=|$)/.test(rest[0])) code = rollback([...rest[0].split('=').slice(1), ...rest.slice(1)]);
  else console.log(`모르는 말이 있어서 아무것도 하지 않았어요: ${rest.join(' ')}\n설치·최신으로 맞추기: ${SELF}\n부르는 이름 정하기: ${SELF} --name 민지님\n백업 목록 보기: ${SELF} --rollback\n되돌리기: ${SELF} --rollback 20261222T054151 (시각은 목록에서 골라요)`);
  await new Promise(done => process.stdout.write('', done)); // 긴 목록이 잘리지 않게 다 쓴 뒤 끝낸다
  process.exit(code);
}

if (!NO_PULL && fs.existsSync(path.join(TEAM_DIR, '.git')) && path.resolve(fileURLToPath(import.meta.url)).startsWith(path.resolve(TEAM_DIR))) {
  // 이 스크립트가 든 저장소를 먼저 최신으로 받고, 바뀌었으면 새 판으로 다시 실행한다.
  const before = run('git', ['-C', TEAM_DIR, 'rev-parse', 'HEAD']).out;
  run('git', ['-C', TEAM_DIR, 'pull', '--ff-only']);
  if (run('git', ['-C', TEAM_DIR, 'rev-parse', 'HEAD']).out !== before) {
    console.log('팀 저장소가 새 판으로 바뀌어 다시 실행해요.');
    const again = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit' });
    process.exit(again.status ?? 1);
  }
}

const foreign = REPOS.filter(foreignRepo);
if (foreign.length) {
  console.log(`같은 이름의 폴더에 다른 것이 들어 있어서 아무것도 바꾸지 않았어요.\n${foreign.map(([dir]) => `  - ${dir}`).join('\n')}\n그 폴더의 이름을 바꾸거나 옮긴 뒤 다시 실행해 주세요.`);
  process.exit(1);
}
findTools();
const name = await introduce();
if (!takeLock()) process.exit(1);
process.on('exit', freeLock);
startList();
step('부르는 이름', () => { saveName(name); check(true, `부르는 이름: ${name || DEFAULT_NAME}`); });
step('준비물', prerequisites);
step('저장소', () => REPOS.forEach(syncRepo));
if (!fs.existsSync(path.join(RULES_DIR, 'RULES.md'))) {
  console.log('\n공통 규칙 저장소를 받지 못해 여기서 멈춰요. 인터넷 연결을 확인하고 다시 실행해 주세요.');
} else {
  step('공통 규칙 연결', claudeMd);
  step('직접 고친 부품', ownParts);
  step('받은 부품', externalParts);
  step('코덱스 스킬 연결', codexLinks);
  step('설정', () => { claudeSettings(); codexConfig(); });
  step('포니테일', ponytail);
  step('apply.mjs', applyRules);
  step('검수 도장', reviewGate);
  step('봇', bots);
}

console.log('\n== 점검표 ==');
for (const r of rows) console.log(`${r.status.padEnd(4)} ${r.item}${r.note ? `  (${r.note})` : ''}`);
const core = rows.filter(r => !r.group);
const bad = core.filter(r => r.status === 'MISS');
console.log(`\nOrca 항목을 뺀 ${core.length}개 중 OK ${core.filter(r => r.status === 'OK').length}, MISS ${bad.length}, SKIP ${core.filter(r => r.status === 'SKIP').length}`);
if (todo.length) console.log(`\n== 없는 봇 만들기 (Orca 봇 채팅에서 실행하면 만들기 카드가 떠요) ==\n${todo.join('\n')}`);
if (!bad.length) console.log(`\n설치가 끝났어요. ${HAS_CLAUDE && HAS_CODEX ? 'Claude Code와 Codex' : HAS_CLAUDE ? 'Claude Code' : 'Codex'}를 새로 켜고 이렇게 말해 보세요.\n  "이 폴더에 무엇이 있는지 쉽게 설명해 줘"${HAS_CODEX ? '\nCodex에서는 처음 한 번 /hooks를 입력하고 새 자동 동작을 허용해 주세요. 그래야 삭제 확인이 켜져요.' : ''}`);
process.exitCode = bad.length ? 1 : 0;
