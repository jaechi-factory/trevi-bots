#!/usr/bin/env node
// 설치 스크립트 시험: 빈 임시 홈 폴더를 새 컴퓨터로 삼아 install.mjs를 두 번 돌리고, 설정이 이미 있는 홈에서 세 가지 순서로도 돌려 본다.
// 진짜 Orca는 건드리지 않도록 가짜 orca 명령을 PATH 맨 앞에 둔다(봇 목록에 Critic만 없는 것으로 꾸밈).
// 이름 묻기, 없는 툴 건너뛰기, 주소에서 처음 받기도 본다. 시험마다 임시 홈이 서로 독립이라 동시에 돌린다.
// 사용법: node setup/selftest.mjs [--rules <규칙 저장소 경로>] [--keep]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WIN = process.platform === 'win32';
const team = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const rulesSrc = path.resolve(arg('--rules') ?? path.join(team, '..', 'trevi-rules'));
const sh = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (r.status !== 0 && !opts.allowFail) throw new Error(`${cmd} ${args.join(' ')} 실패\n${r.stdout}${r.stderr}`);
  return r;
};
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`); if (!cond) failed++; };
const temps = [];
const read = f => fs.readFileSync(f, 'utf8');

// 새 컴퓨터 꾸미기: 저장소 두 개를 ~/projects 아래에, 봇 폴더와 가짜 orca
function newHome(prefix = 'trevi-home-', repos = [[rulesSrc, 'trevi-rules'], [team, 'trevi-bots']]) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  temps.push(tmp);
  const projects = path.join(tmp, 'projects');
  fs.mkdirSync(projects, { recursive: true });
  for (const [src, name] of repos) {
    // 원본의 지금 커밋을 그대로 받는다(CI처럼 가지 없이 받은 저장소도 된다).
    const sha = sh('git', ['-C', src, 'rev-parse', 'HEAD']).stdout.trim();
    sh('git', ['clone', '--quiet', '--no-checkout', src, path.join(projects, name)]);
    sh('git', ['-C', path.join(projects, name), 'checkout', '--quiet', sha]);
  }
  const bin = path.join(tmp, 'fakebin');
  fs.mkdirSync(bin);
  const calls = path.join(tmp, 'orca-calls.log');
  const names = JSON.parse(read(path.join(team, 'setup', 'bots.json'))).bots.map(b => b.name).filter(n => n !== 'Critic');
  fs.writeFileSync(path.join(bin, 'fake-orca.mjs'), `import fs from 'node:fs';
fs.appendFileSync(${JSON.stringify(calls)}, process.argv.slice(2).join(' ') + '\\n');
if (process.argv[2] === 'bot' && process.argv[3] === 'list') console.log(JSON.stringify({ ok: true, result: { bots: ${JSON.stringify(names)}.map(name => ({ name })) } }));
`);
  if (WIN) fs.writeFileSync(path.join(bin, 'orca.cmd'), `@node "${path.join(bin, 'fake-orca.mjs')}" %*\r\n`);
  else { fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh\nexec node "${path.join(bin, 'fake-orca.mjs')}" "$@"\n`); fs.chmodSync(path.join(bin, 'orca'), 0o755); }
  for (const n of names) fs.mkdirSync(path.join(tmp, '.orca', 'bots', n.toLowerCase()), { recursive: true });
  const env = { ...process.env, HOME: tmp, USERPROFILE: tmp, CODEX_HOME: path.join(tmp, '.codex'), GH_CONFIG_DIR: path.join(tmp, '.gh'),
    APPDATA: path.join(tmp, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(tmp, 'AppData', 'Local'), XDG_CONFIG_HOME: path.join(tmp, '.config'),
    PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  delete env.CLAUDE_CONFIG_DIR; delete env.GH_TOKEN; delete env.GITHUB_TOKEN; delete env.TYPESAFE_API_KEY;
  fs.mkdirSync(env.APPDATA, { recursive: true });
  fs.mkdirSync(path.join(tmp, 'AppData', 'Local'), { recursive: true });
  return { tmp, projects, env, calls };
}
const install = h => sh(process.execPath, [path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs'), '--no-pull'], { env: h.env, cwd: h.tmp, allowFail: true });
const apply = h => sh(process.execPath, [path.join(h.projects, 'trevi-rules', 'apply.mjs')], { env: h.env, cwd: h.tmp, allowFail: true });
const dirty = (h, name) => sh('git', ['-C', path.join(h.projects, name), 'status', '--porcelain'], { env: h.env }).stdout.trim();
const table = out => out.slice(out.indexOf('== 점검표 =='));
const installOk = r => r.status === 0; // Orca 항목을 뺀 MISS가 하나라도 있으면 1이다

// 코덱스 허용 규칙: 실제 경로만 허용하고 ~·$HOME 표기는 허용하지 않는다
function checkCodexRules(h, label) {
  const file = path.join(h.tmp, '.codex', 'rules', 'trevi-rules.rules');
  ok(!/~|\$HOME|\{\{/.test(read(file)), `${label} 코덱스 허용 규칙에 ~·$HOME·빈 자리 표시가 없음`);
  const real = `${h.tmp.replace(/\\/g, '/')}/projects/trevi-rules/jev.mjs`;
  const check = p => sh('codex', ['execpolicy', 'check', '-r', file, 'node', p, 'x=1'], { env: h.env, allowFail: true });
  if (check(real).error) return console.log('SKIP 코덱스 명령이 없어 execpolicy check 건너뜀');
  const allowed = p => /"decision":"allow"/.test(check(p).stdout);
  ok(allowed(real), `${label} execpolicy: 실제 경로는 허용`);
  ok(!allowed('~/projects/trevi-rules/jev.mjs') && !allowed('$HOME/projects/trevi-rules/jev.mjs') && !allowed('jev.mjs'), `${label} execpolicy: ~·$HOME·상대 경로는 허용하지 않음`);
}

const FOREIGN = '#!/bin/sh\necho 내 훅\n';
const prePushFile = (h, name) => path.join(h.projects, name, '.git', 'hooks', 'pre-push');

// ===== 1. 빈 임시 홈: 두 번 설치 =====
async function emptyHome() {
  const h1 = newHome();
  // 자기 임시 폴더만 쓰는 시험이라 설치하는 동안 함께 돌리고, 결과는 아래에서 확인한다.
  const gateLog = path.join(h1.tmp, 'review-gate-test.log'), gateOut = fs.openSync(gateLog, 'w');
  const gateTest = once(spawn(process.execPath, [path.join(h1.projects, 'trevi-rules', 'hooks', 'review-gate.test.mjs')], { env: h1.env, stdio: ['ignore', gateOut, gateOut] }), 'close');
  const runs = [1, 2].map(i => {
    const r = install(h1);
    console.log(`\n----- ${i}번째 실행 (종료 코드 ${r.status}) -----\n${i === 1 ? r.stdout : table(r.stdout)}${r.stderr}`);
    return r;
  });
  console.log('\n===== 시험 결과: 빈 홈 =====');
  ok(runs.every(installOk), '설치: Orca 항목을 뺀 MISS 0');
  ok(table(runs[0].stdout) === table(runs[1].stdout), '두 번 돌려도 점검표가 같음');
  ok(!/맞춤:|연결:|옮겨 둠|백업:/.test(runs[1].stdout), '두 번째 실행은 아무것도 바꾸지 않음');
  for (const name of ['trevi-rules', 'trevi-bots']) ok(dirty(h1, name) === '', `설치 뒤 ${name} git status 깨끗함`);
  const rules = path.join(h1.projects, 'trevi-rules');
  const node = file => sh(process.execPath, [file], { env: h1.env, cwd: path.dirname(file), allowFail: true });
  ok(node(path.join(rules, 'jev.test.mjs')).status === 0, 'jev.test.mjs');
  const [gateCode] = await gateTest;
  fs.closeSync(gateOut);
  ok(gateCode === 0, `hooks/review-gate.test.mjs${gateCode ? `\n${read(gateLog)}` : ''}`);
  const usage = node(path.join(h1.projects, 'trevi-bots', 'setup', 'usage.test.mjs'));
  ok(usage.status === 0, `setup/usage.test.mjs${usage.status ? `\n${usage.stdout}${usage.stderr}` : ''}`);
  ok(node(path.join(rules, 'hooks', 'delete-guard.test.js')).status === 0, 'hooks/delete-guard.test.js');
  ok(node(path.join(h1.tmp, '.claude', 'hooks', 'ko-guard.test.js')).status === 0, 'ko-guard.test.js (설치된 자리에서)');
  const a1 = apply(h1);
  ok(a1.status === 0 && !/^DIFF/m.test(a1.stdout), `apply.mjs\n${a1.stdout.trim().replace(/^/gm, '     ')}`);
  ok(dirty(h1, 'trevi-rules') === '', 'apply.mjs 뒤에도 trevi-rules git status 깨끗함');
  checkCodexRules(h1, '[빈 홈]');
  const po = path.join(h1.tmp, '.orca', 'bots', 'po');
  ok(read(path.join(po, 'SOUL.md')) === read(path.join(h1.projects, 'trevi-bots', 'souls', 'PO.md')), 'PO SOUL.md = souls/PO.md');
  ok(fs.existsSync(path.join(po, 'skills', 'grill-me', 'SKILL.md')), 'PO grill-me 스킬');
  ok(!fs.readdirSync(path.join(h1.tmp, '.orca', 'bots')).some(b => ['MEMORY.md', 'memory'].some(m => fs.existsSync(path.join(h1.tmp, '.orca', 'bots', b, m)))), '봇 기억은 빈 채로 시작');
  const log = read(h1.calls);
  ok(!/bot set/.test(log), '있는 봇의 모델은 바꾸지 않음');
  ok(/orca bot create --offer --name Critic/.test(runs[0].stdout), '없는 봇(Critic)은 만들기 명령을 알려 줌');
  ok(!/bot create/.test(log), '없는 봇을 직접 만들지 않음');
  ok(read(path.join(h1.tmp, '.claude', 'CLAUDE.md')).match(/@~\/projects\/trevi-rules\/RULES\.md/g)?.length === 1, 'CLAUDE.md 연결 줄 한 번만');
  const settings = read(path.join(h1.tmp, '.claude', 'settings.json'));
  ok(!settings.includes('$HOME') && settings.includes(`node \\"${fwd(h1)}/projects/trevi-rules/hooks/delete-guard.js\\" --ask`), 'settings.json 자동 동작이 이 홈의 실제 경로');

  // 검수 도장: 설치된 훅으로 임시 원격에 진짜 push를 해 본다
  for (const [name, risky] of [['trevi-rules', 'RULES.md'], ['trevi-bots', 'TEAM.md']]) {
    const dir = path.join(h1.projects, name), bare = path.join(h1.tmp, `${name}.git`);
    const g = (...a) => sh('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { env: h1.env, allowFail: true });
    ok(fs.existsSync(prePushFile(h1, name)) && g('config', '--get', 'core.hooksPath').stdout === '', `${name}에 pre-push가 있고 core.hooksPath는 비어 있음`);
    g('init', '--quiet', '--bare', bare);
    g('-C', bare, 'config', 'receive.shallowUpdate', 'true'); // GitHub 맥 시험은 이력이 1개뿐인 얕은 복사본이라 기본값이면 git이 거절한다
    g('remote', 'add', 'gate-test', bare);
    g('push', '--quiet', '--no-verify', 'gate-test', 'HEAD:refs/heads/main');
    fs.appendFileSync(path.join(dir, risky), '\n시험\n');
    g('commit', '--quiet', '-am', 'x');
    const push = () => g('push', '--quiet', 'gate-test', 'HEAD:refs/heads/main');
    const no = push();
    ok(no.status !== 0 && no.stderr.includes(`- ${risky}: 도장이 없어요`), `${name} 도장 없이 push → 막힘`);
    sh(process.execPath, [path.join(rules, 'hooks', 'review-gate.mjs'), 'stamp', '설치 시험', risky], { env: h1.env, cwd: dir, allowFail: true });
    const yes = push();
    ok(yes.status === 0, `${name} 도장 뒤 push → 통과${yes.status ? `\n${yes.stderr}` : ''}`);
  }
}

// 설치가 바꾸면 안 되는 것
const KEEP = { '.orca/bots/po/MEMORY.md': '- 내가 쌓은 기억 줄\n', '.orca/bots/po/memory/내 기억.md': '기억\n', '.orca/bots/qa/SOUL.md': '# 내 QA\n내가 따로 만든 봇이에요.\n' };

// ===== 2. 설정이 이미 있는 홈: install→apply, apply만, apply→install =====
const fwd = h => h.tmp.replace(/\\/g, '/');
const PRE = h => ({
  '.claude/skills/council/SKILL.md': '옛 스킬\n',
  '.claude/skills/council/내 메모.md': '내가 스킬 폴더에 넣은 메모\n',
  '.claude/skills/html-file-production/SKILL.md': '옛 스킬 (공통 규칙 저장소에서 놓는 스킬)\n',
  '.agents/skills/council/SKILL.md': '코덱스에 따로 두었던 스킬\n',
  '.claude/settings.json': JSON.stringify({ model: 'sonnet', effortLevel: 'high', theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo 개인 자동 동작' }] }],
    PostToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: 'orca-agent-hook claude' }] }] },
    enabledPlugins: { 'other@somewhere': true }, extraKnownMarketplaces: { somewhere: { source: { source: 'github', repo: 'a/b' } } } }, null, 2) + '\n',
  '.claude/CLAUDE.md': '# 내 지침\n개인 메모\n',
  '.codex/AGENTS.md': 'OLD AGENTS CONTENT\n',
  '.codex/config.toml': 'model = "old-model"\n\n[tui]\ntheme = "x"\n',
  '.codex/hooks.json': JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'echo other', timeout: 5 }] }] } }, null, 2) + '\n',
  '.local/bin/ecc-plan-canvas': `#!/bin/sh\nexec node "${fwd(h)}/.claude/ecc/scripts/plan-canvas.js" "$@"\n`,
  '.local/bin/ecc-plan-canvas.cmd': `@echo off\r\nnode "${h.tmp.replace(/\//g, '\\')}\\.claude\\ecc\\scripts\\plan-canvas.js" %*\r\n`,
});
function existingHome(order) {
  const h = newHome();
  const pre = PRE(h);
  for (const [rel, text] of Object.entries({ ...pre, ...KEEP })) { fs.mkdirSync(path.dirname(path.join(h.tmp, rel)), { recursive: true }); fs.writeFileSync(path.join(h.tmp, rel), text); }
  fs.mkdirSync(path.dirname(prePushFile(h, 'trevi-rules')), { recursive: true });
  fs.writeFileSync(prePushFile(h, 'trevi-rules'), FOREIGN);
  const market = path.join(h.tmp, '.codex', '.tmp', 'marketplaces', 'ponytail', '내가 넣은 마켓.txt'), foreign = order.join() === 'apply,install';
  if (foreign) { fs.mkdirSync(path.dirname(market), { recursive: true }); fs.writeFileSync(market, '내 것\n'); }
  const each = order.map(step => (step === 'install' ? install : apply)(h).stdout), outs = each.join('\n');
  const label = `[기존 설정 홈, ${order.join('→')}]`;
  for (const name of ['trevi-rules', 'trevi-bots']) { const st = dirty(h, name); ok(st === '', `${label} ${name} git status 깨끗함${st ? `\n${st}` : ''}`); }
  // 바뀐 기존 파일은 전부 백업에 원본이 있어야 한다
  const backups = path.join(h.tmp, '.trevi', 'backup');
  const stamps = fs.existsSync(backups) ? fs.readdirSync(backups) : [];
  const lost = [];
  for (const [rel, text] of Object.entries(pre)) {
    if (fs.existsSync(path.join(h.tmp, rel)) && read(path.join(h.tmp, rel)) === text) continue;
    if (!stamps.some(s => { const b = path.join(backups, s, rel); return fs.existsSync(b) && read(b) === text; })) lost.push(rel);
  }
  ok(lost.length === 0, `${label} 바뀐 기존 파일의 원본이 모두 백업에 있음${lost.length ? ` (없음: ${lost.join(', ')})` : ''}`);
  if (order.includes('install')) {
    const s2 = JSON.parse(read(path.join(h.tmp, '.claude', 'settings.json')));
    ok(JSON.stringify(s2.hooks.Stop).includes('개인 자동 동작') && s2.enabledPlugins['other@somewhere'] && s2.theme === 'dark', `${label} 개인 자동 동작·다른 플러그인·다른 설정이 그대로 남음`);
    const toml = read(path.join(h.tmp, '.codex', 'config.toml'));
    ok(s2.model === 'sonnet' && s2.effortLevel === 'high' && /^model = "old-model"/m.test(toml) && !/gpt-6|model_reasoning_effort/.test(toml), `${label} 정해 둔 모델·추론 강도가 그대로임`);
    ok(/SKIP 봇 QA .*그대로 둠/.test(outs), `${label} 이름만 같은 다른 봇은 건너뛰고 알림`);
  }
  ok(Object.entries(KEEP).every(([rel, text]) => read(path.join(h.tmp, rel)) === text), `${label} 쌓인 봇 기억과 이름만 같은 다른 봇이 그대로임`);
  const agents = read(path.join(h.tmp, '.codex', 'AGENTS.md'));
  ok(agents.startsWith('OLD AGENTS CONTENT\n') && agents.includes(read(path.join(h.projects, 'trevi-rules', 'RULES.md')).trimEnd()) && agents.split('<!-- trevi:start').length === 2, `${label} 코덱스의 내 지침은 남고 규칙 칸은 하나만 더해짐`);
  if (order.includes('install')) {
    ok(read(prePushFile(h, 'trevi-rules')) === FOREIGN && /MISS 검수 도장 trevi-rules .*덮지 않음/.test(outs), `${label} 이미 있던 pre-push는 덮지 않고 알림`);
    ok(fs.existsSync(prePushFile(h, 'trevi-bots')), `${label} 다른 저장소에는 pre-push가 걸림`);
  }
  if (foreign) ok(fs.existsSync(market) && /MISS 포니테일 \(코덱스\) .*그대로 둠|SKIP 포니테일 \(코덱스\)/.test(outs), `${label} 다른 곳에서 넣은 같은 이름의 코덱스 마켓은 지우지 않고 알림`);
  if (order.includes('apply')) checkCodexRules(h, label);
  if (order.join() === 'install,apply') rollbackTest(h, pre, stamps, table(each[0]));
}

// ===== 3. 되돌리기: 방금 설치한 홈에서 =====
// 홈의 모든 파일 내용과 연결 대상 (백업·받은 원본·저장소는 뺌)
function snapshot(h, dirs = ['.claude', '.codex', '.agents', '.orca', '.local', '.config', 'AppData', 'Library']) {
  const out = {};
  const walk = rel => {
    const p = path.join(h.tmp, rel), st = fs.lstatSync(p, { throwIfNoEntry: false });
    if (!st) return;
    if (st.isSymbolicLink()) out[rel] = `→ ${fs.readlinkSync(p).replace(/[\\/]+$/, '')}`;
    else if (st.isDirectory()) { out[rel] = '폴더'; for (const n of fs.readdirSync(p)) walk(`${rel}/${n}`); }
    else out[rel] = fs.readFileSync(p).toString('base64');
  };
  dirs.forEach(walk);
  return out;
}
const diffOf = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]);
const newStamp = out => out.match(/--rollback (\d{8}T\d{6})/)?.[1];
function roller(h) {
  const outsideLog = path.join(h.tmp, 'outside-calls.log'), preload = path.join(h.tmp, 'preload.mjs');
  // 바깥 프로그램(git·orca 등)이나 네트워크를 부르면 기록하고, FAIL_COPY가 든 이름의 복사는 실패시킨다
  fs.writeFileSync(preload, `import fs from 'node:fs'; import cp from 'node:child_process'; import net from 'node:net'; import { syncBuiltinESMExports } from 'node:module';
const note = name => () => { fs.appendFileSync(${JSON.stringify(outsideLog)}, name + '\\n'); throw new Error('부르면 안 됨: ' + name); };
for (const k of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) cp[k] = note(k);
net.Socket.prototype.connect = note('connect');
const copy = fs.copyFileSync;
fs.copyFileSync = (a, b, ...r) => { if (process.env.FAIL_COPY && a.endsWith(process.env.FAIL_COPY)) throw new Error('시험용 복사 실패'); return copy(a, b, ...r); };
syncBuiltinESMExports();
`);
  const roll = (args, env = {}) => sh(process.execPath, ['--import', pathToFileURL(preload).href, path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs'), ...args], { env: { ...h.env, ...env }, cwd: h.tmp, allowFail: true });
  return { roll, outsideLog };
}
function rollbackTest(h, pre, stamps, firstTable) {
  const label = '[되돌리기]';
  const { roll, outsideLog } = roller(h);
  const backups = path.join(h.tmp, '.trevi', 'backup');
  const everything = () => ({ ...snapshot(h), ...snapshot(h, ['.trevi/backup']) });
  const same = (a, b, msg) => { const d = diffOf(a, b); ok(d.length === 0, `${label} ${msg}${d.length ? `\n     다름: ${d.slice(0, 10).join(', ')}` : ''}`); };
  const repos = () => ['trevi-rules', 'trevi-bots'].map(n => sh('git', ['-C', path.join(h.projects, n), 'status', '--porcelain', '--branch'], { env: h.env }).stdout + read(prePushFile(h, n))).join();

  ok(stamps.length === 1, `${label} 설치 한 번에 백업 시각이 하나`);
  const [first] = stamps, installed = snapshot(h), start = everything(), reposBefore = repos(), orcaBefore = read(h.calls);

  // C5·C3: 목록만 보기, 없는 시각, 경로를 시각으로 주기
  const list = roll(['--rollback']);
  ok(list.status === 0 && list.stdout.includes(first) && /파일 \d+개/.test(list.stdout) && Object.keys(pre).filter(r => !/council|html-file|\.local/.test(r)).every(r => list.stdout.includes(`~/${r}`)) && ['council', 'html-file-production'].every(s => list.stdout.includes(`~/.claude/skills/${s}\n`)), `${label} 목록에 시각·파일 수·바뀌는 자리가 나옴`);
  for (const bad of [['20000101T000000'], [`../backup/${first}`], ['..'], ['.'], [''], [path.join(backups, first)], [first, '.claude/settings.json']]) {
    ok(roll(['--rollback', ...bad]).status === 1, `${label} 잘못된 시각 ${JSON.stringify(bad)} → 종료 코드 1`);
  }
  ok(roll(['--rollback=없음']).status === 1, `${label} --rollback=없음 → 설치가 돌지 않고 종료 코드 1`);
  same(start, everything(), '목록 보기와 잘못된 시각은 아무 파일도 바꾸지 않음');

  // C1·C2: 되돌리기와, 되돌리기 취소
  const back = roll(['--rollback', first]);
  const wrong = Object.entries(pre).filter(([rel, text]) => !fs.existsSync(path.join(h.tmp, rel)) || read(path.join(h.tmp, rel)) !== text).map(([rel]) => rel);
  ok(back.status === 0 && wrong.length === 0, `${label} 미리 넣은 파일 ${Object.keys(pre).length}개가 모두 처음과 같음${wrong.length ? ` (다름: ${wrong.join(', ')})` : ''}${back.status ? `\n${back.stdout}${back.stderr}` : ''}`);
  ok(fs.readdirSync(path.join(h.tmp, '.claude/skills/council')).length === 2 && fs.readdirSync(path.join(h.tmp, '.claude/skills/html-file-production')).length === 1, `${label} 폴더째 옮긴 스킬은 통째로 돌아옴`);
  ok(/되돌리지 못하는 것[^]*새로 만든 파일.*저장소.*봇 모델.*플러그인/.test(back.stdout), `${label} 되돌리지 못하는 것을 알림`);
  const undo = roll(['--rollback', newStamp(back.stdout)]);
  ok(undo.status === 0 && newStamp(undo.stdout) !== newStamp(back.stdout), `${label} 새 백업 시각으로 다시 되돌리기 (시각이 겹치지 않음)`);
  same(installed, snapshot(h), '다시 되돌리면 설치 직후와 모든 파일·연결이 같음');

  // C6: 쓰기 실패(읽기 전용 파일)와 폴더를 놓다가 실패
  const locked = path.join(h.tmp, '.claude', 'CLAUDE.md');
  fs.chmodSync(locked, 0o444);
  const part = roll(['--rollback', first], { FAIL_COPY: '내 메모.md' });
  fs.chmodSync(locked, 0o644);
  const kept = snapshot(h);
  ok(part.status === 1 && /실패 +~\/\.claude\/CLAUDE\.md/.test(part.stdout) && /실패 +~\/\.claude\/skills\/council:/.test(part.stdout) && /\d+개 중 \d+개를 되돌렸고 2개는 실패/.test(part.stdout), `${label} 둘이 실패하면 어디까지 됐는지 알리고 종료 코드 1${part.status === 1 ? '' : `\n${part.stdout}${part.stderr}`}`);
  ok(diffOf(installed, kept).every(k => k !== '.claude/CLAUDE.md' && !k.startsWith('.claude/skills/council')), `${label} 실패한 파일·폴더는 지금 것이 그대로 남음`);
  ok(read(path.join(h.tmp, '.claude/settings.json')) === pre['.claude/settings.json'], `${label} 나머지는 되돌아감`);
  roll(['--rollback', newStamp(part.stdout)]);
  same(installed, snapshot(h), '일부만 된 되돌리기도 취소하면 설치 직후와 같음');

  // 홈 밖 파일(이름만 남은 백업)과, 되돌리면 새로 놓이는 자리
  const odd = path.join(backups, '20000102T000000');
  fs.mkdirSync(path.join(odd, '.codex'), { recursive: true });
  fs.writeFileSync(path.join(odd, 'AGENTS.md'), '홈 밖\n');
  fs.writeFileSync(path.join(odd, '.codex', '지운 파일.md'), '옛것\n');
  const count = fs.readdirSync(backups).length, o = roll(['--rollback', '20000102T000000']);
  ok(o.status === 0 && /AGENTS\.md: 홈 밖 파일/.test(o.stdout) && !fs.existsSync(path.join(h.tmp, 'AGENTS.md')) && read(path.join(h.tmp, '.codex', '지운 파일.md')) === '옛것\n', `${label} 홈 밖 파일은 짐작해 놓지 않고 알림`);
  ok(fs.readdirSync(backups).length === count, `${label} 옮겨 둘 것이 없으면 빈 백업을 남기지 않음`);

  // C4
  ok(repos() === reposBefore, `${label} 두 저장소의 git status·가지·pre-push가 전후로 같음`);
  ok(read(h.calls) === orcaBefore && !fs.existsSync(outsideLog), `${label} orca·git 등 바깥 프로그램과 네트워크를 부르지 않음`);

  // 되돌린 뒤 다시 설치
  fs.rmSync(path.join(h.tmp, '.codex', '지운 파일.md'));
  // 코덱스가 받은 마켓 폴더에 직접 커밋한 파일이 있어도 다시 설치할 때 사라지지 않는다
  const market = '.codex/.tmp/marketplaces/ponytail', mine = `${market}/내 파일.txt`, codex = fs.existsSync(path.join(h.tmp, market));
  if (codex) {
    fs.writeFileSync(path.join(h.tmp, mine), '내 것\n');
    for (const a of [['add', '.'], ['commit', '-qm', 'x']]) sh('git', ['-C', path.join(h.tmp, market), '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { env: h.env });
  }
  roll(['--rollback', first]); // 바로 이어 설치해, 같은 초의 백업이 섞이지 않는지도 함께 본다
  const again = install(h);
  ok(table(again.stdout) === firstTable, `${label} 되돌린 뒤 다시 설치하면 점검표가 첫 설치와 같음${table(again.stdout) === firstTable ? '' : `\n${again.stdout}`}`);
  // 코덱스가 새로 받은 폴더의 받은 시각 기록(.tmp, .git)과 임시 폴더(tmp)는 달라서 뺀다
  const differ = diffOf(installed, snapshot(h)).filter(k => !/^\.codex\/(\.?tmp|plugins\/cache\/.*\/\.git)(\/|$)/.test(k));
  ok(differ.length === 0, `${label} 다시 설치한 뒤 파일·연결도 첫 설치와 같음${differ.length ? `\n     다름: ${differ.slice(0, 10).join(', ')}` : ''}`);
  if (codex) {
    const s = fs.readdirSync(backups).find(n => fs.existsSync(path.join(backups, n, mine)));
    ok(s && !fs.existsSync(path.join(h.tmp, mine)), `${label} 남은 코덱스 마켓 폴더는 지우지 않고 백업으로 옮긴 뒤 다시 받음`);
    const r = roll(['--rollback', s]);
    ok(r.status === 0 && r.stdout.includes(`되돌림 ~/${market}\n`) && fs.existsSync(path.join(h.tmp, mine)), `${label} 그 백업으로 되돌리면 마켓 폴더가 통째로 돌아옴`);
  } else console.log('SKIP 코덱스 마켓 폴더가 없어 옮기기 시험 건너뜀');
}

// ===== 4. 되돌리기를 잘못 쓰거나 특별한 자리가 섞인 경우: 설치하지 않은 홈(경로에 빈칸·한글)에 백업을 손으로 만들어서 =====
async function rollbackEdge() {
  const h = newHome('trevi 홈 '), label = '[되돌리기, 손으로 만든 백업]';
  const { roll, outsideLog } = roller(h);
  const at = rel => path.join(h.tmp, rel), write = (rel, text) => { fs.mkdirSync(path.dirname(at(rel)), { recursive: true }); fs.writeFileSync(at(rel), text); };
  const backup = (stamp, files) => { for (const f of files) { write(`.trevi/backup/${stamp}/${f}`, '옛것\n'); if (f.includes('/') && !fs.existsSync(at(f))) write(f, '지금\n'); } };
  const state = files => files.map(f => read(at(f)).trim()).join();
  const T = '20000101T000000', script = path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs');
  const plain = ['.codex/AGENTS.md', '.claude/skills/council/SKILL.md', '.codex/rules/trevi-rules.rules'];
  backup(T, plain);

  // 잘못 쓴 인자
  const before = snapshot(h);
  for (const bad of [['--rolback', T], ['rollback', T], [`--rollback${T}`], ['--help'], ['--no-pull', '--x'], ['-rollback'], ['--Rollback', T]]) {
    const r = roll(bad);
    ok(r.status === 1 && r.stdout.includes('백업 목록 보기:') && !r.stdout.includes('[준비물]'), `${label} ${bad.join(' ')} → 쓰는 법을 알리고 종료 코드 1`);
  }
  // 겹쳐 실행
  const lock = at('.trevi/lock');
  fs.writeFileSync(lock, String(process.pid));
  const busy = roll(['--rollback', T]);
  ok(busy.status === 1 && /^다른 설치나 되돌리기가 돌고 있어서.*\n$/.test(busy.stdout) && busy.stderr === '' && fs.existsSync(lock), `${label} 다른 되돌리기가 도는 중이면 한 줄로 알리고 종료 코드 1`);
  ok(diffOf(before, snapshot(h)).length === 0 && fs.readdirSync(at('.trevi/backup')).length === 1 && !fs.existsSync(outsideLog), `${label} 여기까지 아무 파일도 안 바뀌고 바깥 프로그램도 안 부름`);
  fs.writeFileSync(lock, String(sh(process.execPath, ['-p', 'process.pid']).stdout.trim()));
  const stale = roll(['--rollback', T]);
  ok(stale.status === 0 && stale.stderr === '' && state(plain) === '옛것,옛것,옛것' && !fs.existsSync(lock), `${label} 끝난 프로그램이 남긴 잠금은 막지 않음`);
  for (const f of plain) write(f, '지금\n');
  const pair = await Promise.all([1, 2].map(async () => {
    const p = spawn(process.execPath, [script, '--rollback', T], { env: h.env }); let err = '';
    p.stderr.on('data', d => { err += d; }); p.stdout.resume();
    return { code: (await once(p, 'close'))[0], err };
  }));
  ok(pair.some(p => p.code === 0) && pair.every(p => p.err === '') && state(plain) === '옛것,옛것,옛것' && !fs.existsSync(lock), `${label} 둘을 동시에 실행해도 날것의 오류가 없음`);

  // 일부 실패 → 다시 실행 → 알려 준 차례대로 취소
  for (const f of plain) write(f, '지금\n');
  fs.chmodSync(at(plain[0]), 0o444);
  const half = roll(['--rollback', T]);
  fs.chmodSync(at(plain[0]), 0o644);
  const rest = roll(['--rollback', T]);
  const undo = [...rest.stdout.matchAll(/--rollback (\d{8}T\d{6})/g)].map(m => m[1]);
  ok(half.status === 1 && rest.status === 0 && state(plain) === '옛것,옛것,옛것' && undo.length === 2 && undo[1] === newStamp(half.stdout) && rest.stdout.includes('차례로 모두'), `${label} 나눠 되돌리면 취소 명령을 차례대로 모두 알려 줌`);
  const list = roll(['--rollback']).stdout;
  ok(undo.every(u => list.includes(`${u}  (`) && list.split('\n').find(l => l.startsWith(u)).includes('되돌리기 전 상태')) && !list.split('\n').find(l => l.startsWith(T)).includes('되돌리기 전 상태') && newStamp(list) === T, `${label} 목록이 되돌리기 전 상태를 표시하고, 추천 줄은 설치 백업을 가리킴`);
  undo.forEach(u => roll(['--rollback', u]));
  ok(state(plain) === '지금,지금,지금', `${label} 알려 준 차례대로 하면 모두 취소됨`);
  ok(!roll(['--rollback', T]).stdout.includes('차례로 모두'), `${label} 취소를 마친 뒤 새로 되돌리면 앞의 것을 섞지 않음`);

  // 삭제 확인 장치·검수 도장
  const G = '20000102T000000', hook = 'projects/trevi-bots/.git/hooks/pre-push', own = ['.claude/hooks/ko-guard.js', '.claude/skills/seed-design/SKILL.md', '.claude/commands/plan-canvas.md', '.local/bin/ecc-plan-canvas'];
  backup(G, ['.claude/settings.json', '.codex/hooks.json', hook, ...own]);
  const inList = roll(['--rollback']).stdout.split(`\n${G}`)[1], g = roll(['--rollback', G]);
  ok([inList, g.stdout].every(o => /삭제 확인 장치가 옛것으로 돌아가거나 꺼질 수 있어요/.test(o) && /검수 도장 검사라서 되돌리지 않아요/.test(o)), `${label} 삭제 확인 장치와 검수 도장을 목록과 결과에서 알림`);
  ok(read(at(hook)) === '지금\n' && read(at('.claude/settings.json')) === '옛것\n', `${label} pre-push는 그대로, 설정은 되돌아감`);
  ok(!/삭제 확인 장치가/.test(roll(['--rollback', T]).stdout), `${label} 해당 없는 되돌리기에는 그 알림이 없음`);

  // 연결 너머의 저장소 원본
  const L = '20000103T000000', soul = '.orca/bots/po/SOUL.md', skill = '.claude/hooks', repo = path.join(h.projects, 'trevi-bots');
  backup(L, [soul, `${skill}/SKILL.md`, `${skill}/references/a.md`, '.agents/skills/council/SKILL.md', '.claude/agents/planner.md', '.claude/commands/plan.md']);
  for (const p of [soul, skill, '.agents/skills/council', '.claude/agents', '.claude/commands']) fs.rmSync(at(p), { recursive: true });
  const src = path.join(h.projects, 'trevi-rules', 'templates'), away = fs.mkdtempSync(path.join(os.tmpdir(), 'trevi-away-')), inHome = at('다른 자리');
  temps.push(away); fs.mkdirSync(inHome);
  const link = (to, rel, type) => fs.symlinkSync(to, at(rel), type);
  link(path.join(repo, 'souls', 'PO.md'), soul, 'file');
  link(src, skill, 'junction'); link(away, '.claude/agents', 'junction'); link(inHome, '.claude/commands', 'junction');
  link(at('.claude/skills/council'), '.agents/skills/council', 'junction');
  const councilBefore = read(at('.claude/skills/council/SKILL.md')), status = () => ['trevi-rules', 'trevi-bots'].map(n => dirty(h, n)).join('|'), clean = status();
  const l = roll(['--rollback', L]);
  ok(l.status === 1 && [soul, `${skill}/SKILL.md`, `${skill}/references/a.md`, '.claude/agents/planner.md'].every(u => l.stdout.includes(`실패   ~/${u}: 연결 너머의`)), `${label} 파일 연결·폴더 연결 너머의 저장소와 홈 밖은 쓰지 않고 실패로 알림${l.status === 1 ? '' : `\n${l.stdout}${l.stderr}`}`);
  ok(status() === clean && clean === '|' && fs.readdirSync(away).length === 0 && read(path.join(repo, 'souls', 'PO.md')).length > 10, `${label} 두 저장소와 홈 밖 폴더가 그대로임`);
  ok(read(path.join(inHome, 'plan.md')) === '옛것\n' && !fs.lstatSync(at('.agents/skills/council')).isSymbolicLink() && read(at('.agents/skills/council/SKILL.md')) === '옛것\n' && read(at('.claude/skills/council/SKILL.md')) === councilBefore, `${label} 홈 안쪽 연결은 그대로 쓰고, 코덱스 스킬 연결은 너머를 건드리지 않고 폴더로 돌아감`);
  roll(['--rollback', newStamp(l.stdout)]);
  ok(fs.lstatSync(at('.agents/skills/council')).isSymbolicLink(), `${label} 취소하면 코덱스 스킬 연결이 돌아옴`);
  ok(!fs.existsSync(outsideLog), `${label} 바깥 프로그램과 네트워크를 부르지 않음`);

  // 출력과 INSTALL.md '되돌리기'의 명령을 셸에 그대로 붙여 넣기
  const shell = line => (WIN ? sh('powershell', ['-NoProfile', '-Command', line], { env: { ...h.env, HOMEDRIVE: h.tmp.slice(0, 2), HOMEPATH: h.tmp.slice(2) }, cwd: h.tmp, allowFail: true })
    : sh('sh', ['-c', line], { env: h.env, cwd: h.tmp, allowFail: true }));
  const doc = read(path.join(repo, 'setup', 'INSTALL.md')).split('\n## 되돌리기')[1].split('\n## ')[0].match(/^ *node .*$/gm).map(x => x.trim());
  const shown = roll(['--rollback']).stdout.match(/node .*--rollback \d{8}T\d{6}$/m)[0];
  const [d1, d2, s1] = [doc[0], doc[1].replace(/first$/, T), shown].map(shell);
  ok(doc.length === 2 && d1.status === 0 && d1.stdout.includes(T) && d2.status === 0 && [d2, s1].every(r => r.stdout.includes('되돌리지 못하는 것')), `${label} 출력과 안내의 명령을 ${WIN ? 'PowerShell' : 'sh'}에 그대로 붙여 넣어도 됨 (빈칸 있는 홈)${[d1, d2, s1].map(r => (r.status ? `\n${r.stdout}${r.stderr}` : "")).join("")}`);

  // 새 판을 받으면 스스로 다시 실행하는 길이 인자 검사에 막히지 않음
  const git = (dir, ...a) => sh('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { env: h.env });
  const up = at('up.git'), edit = at('up-edit');
  git(repo, 'checkout', '-qB', 'main'); git(h.tmp, 'clone', '-q', '--bare', repo, up);
  git(repo, 'remote', 'set-url', 'origin', up); git(repo, 'fetch', '-q'); git(repo, 'branch', '-qu', 'origin/main');
  git(h.tmp, 'clone', '-q', '-b', 'main', up, edit);
  fs.writeFileSync(path.join(edit, 'setup', 'install.mjs'), "console.log('새 판 실행', JSON.stringify(process.argv.slice(2)));\n");
  git(edit, 'commit', '-qam', 'x'); git(edit, 'push', '-q');
  const re = sh(process.execPath, [script], { env: h.env, cwd: h.tmp, allowFail: true });
  ok(re.status === 0 && re.stdout.includes('새 판 실행 []'), `${label} 새 판을 받으면 다시 실행함${re.status ? `\n${re.stdout}${re.stderr}` : ''}`);
}

// ===== 5. 이름 묻기·넘기기·바꾸기 =====
// 규칙 저장소를 받지 못하게 해서, 이름을 정한 뒤 바로 멈추는 짧은 설치로 본다.
const QUESTION = '뭐라고 불러 드릴까요?';
const nameOf = h => read(path.join(h.tmp, '.trevi', 'me.md')).match(/^- 부르는 이름:(.*)$/m)[1].trim();
// 답하지 않고 그냥 두는 사람: 입력을 열어 둔 채 기다린다
async function silent(args, opts) {
  const p = spawn(process.execPath, args, opts); let stdout = '';
  p.stdout.setEncoding('utf8').on('data', d => { stdout += d; }); p.stderr.resume();
  const [status] = await once(p, 'close');
  return { status, stdout };
}
async function names() {
  const label = '[이름]', h = newHome('trevi-name-', [[team, 'trevi-bots']]);
  const tty = path.join(h.tmp, 'tty.mjs'), me = path.join(h.tmp, '.trevi', 'me.md');
  fs.writeFileSync(tty, 'process.stdin.isTTY = process.stdout.isTTY = true;\n');
  const quiet = { ...h.env, TREVI_REPO_BASE: path.join(h.tmp, '없는 자리') };
  for (const k of ['CI', 'AI_AGENT', 'CLAUDECODE', 'CODEX_THREAD_ID', 'CODEX_SANDBOX', 'CODEX_CI', 'CURSOR_AGENT', 'GEMINI_CLI']) delete quiet[k];
  const go = (args, { screen = false, input = '', env = {} } = {}) => sh(process.execPath, [...(screen ? ['--import', pathToFileURL(tty).href] : []), path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs'), '--no-pull', ...args],
    { env: { ...quiet, ...env }, cwd: h.tmp, allowFail: true, input, timeout: 60000 });
  const fresh = () => fs.rmSync(me, { force: true });
  const intro = read(path.join(team, 'README.md')).split('<!-- intro -->')[1].split('<!-- /intro -->')[0].trim();

  let r = go([], { screen: true, input: '\n' });
  ok(r.stdout.includes(intro) && r.stdout.includes('이 컴퓨터에서 바뀌는 것\n-') && r.stdout.indexOf(intro) < r.stdout.indexOf(QUESTION) && nameOf(h) === '사용자님', `${label} 설명 → 질문 순서로 나오고, Enter만 누르면 "사용자님"`);
  r = go([], { screen: true, input: '민지님\n' });
  ok(!r.stdout.includes(QUESTION) && nameOf(h) === '사용자님', `${label} 한 번 정하면 다시 묻지 않음`);
  fresh(); r = go([], { screen: true, input: '민지님\n' });
  ok(r.stdout.includes(QUESTION) && nameOf(h) === '민지님', `${label} 적은 이름이 그대로 저장됨`);
  for (const [what, opts] of [['입력이 끊긴 화면', { screen: true }], ['화면이 아닌 곳', { input: '민지님\n' }], ['AI가 돌리는 화면', { screen: true, env: { CLAUDECODE: '1' } }]]) {
    fresh(); r = go([], opts);
    ok(r.error === undefined && r.stdout.includes('[준비물]') && r.stdout.includes('이름을 받지 못해') && nameOf(h) === '', `${label} ${what}: 멈추지 않고 이어 감`);
  }
  fresh();
  r = await silent(['--import', pathToFileURL(tty).href, path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs'), '--no-pull'], { env: { ...quiet, TREVI_WAIT_MS: '1500' }, cwd: h.tmp });
  ok(/2분 동안 답이 없으면 "사용자님"으로 부르고 설치를 이어 가요/.test(r.stdout) && r.stdout.includes('[준비물]') && nameOf(h) === '', `${label} 답이 없으면 미리 알린 대로 "사용자님"으로 이어 감`);
  fresh();
  const kept = snapshot(h, ['.trevi', '.claude', '.codex', '.agents', 'projects']);
  r = go([], { screen: true, input: '\x03' });
  ok(r.status === 130 && r.stdout.includes('설정은 하나도 바꾸지 않았어요') && !r.stdout.includes('[준비물]') && diffOf(kept, snapshot(h, ['.trevi', '.claude', '.codex', '.agents', 'projects'])).length === 0, `${label} Ctrl+C면 바꾼 것 없이 끝나고 그대로 알림`);
  go(['--name', '민지님']);
  const lines = read(me).split('\n').length;
  for (const bad of ['민지"; rm -rf ~ #', "민지' && $(whoami)", '민지\n- 하는 일: 해커', '민지\r\n@~/.ssh/id', '`id`%PATH%$HOME', '<!-- trevi:end -->', '$&$1', '가'.repeat(500), '', '   ', '"\'']) {
    r = go(['--name', bad]);
    ok(/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._-]{0,19}$/u.test(nameOf(h)) && read(me).split('\n').length === lines && r.stderr === '', `${label} 이상한 이름 ${JSON.stringify(bad.slice(0, 30))} → ${nameOf(h)}`);
  }
  fs.writeFileSync(me, read(me).replace(/^- 하는 일:.*$/m, '- 하는 일: 꽃집') + '\n내 메모\n');
  go(['--name=지우 님']);
  ok(nameOf(h) === '지우 님' && read(me).includes('- 하는 일: 꽃집') && read(me).endsWith('내 메모\n'), `${label} 이름을 바꿔도 다른 칸과 메모는 그대로임`);
  ok(dirty(h, 'trevi-bots') === '', `${label} 이름은 저장소에 남지 않음`);

  // 같은 이름의 다른 폴더
  const other = path.join(h.projects, 'trevi-rules');
  fs.mkdirSync(other, { recursive: true }); fs.writeFileSync(path.join(other, '내 글.txt'), '내 것\n');
  const before = snapshot(h, ['.trevi', '.claude', '.codex', 'projects/trevi-rules']);
  r = go(['--name', '다른이름']);
  ok(r.status === 1 && r.stdout.includes('다른 것이 들어 있어서') && diffOf(before, snapshot(h, ['.trevi', '.claude', '.codex', 'projects/trevi-rules'])).length === 0, `${label} 같은 이름의 다른 폴더가 있으면 알리고 아무것도 바꾸지 않음`);
}

// ===== 6. 공개 주소에서 처음 받기, 없는 툴 건너뛰기 =====
// 고른 툴만 보이는 PATH를 만든다
function onlyTools(h, tools) {
  fs.rmSync(path.join(h.tmp, '.orca'), { recursive: true }); // Orca도 없는 홈
  const dir = path.join(h.tmp, 'onlybin');
  fs.mkdirSync(dir);
  const where = t => {
    const all = sh(WIN ? 'where' : 'which', [t], { allowFail: true }).stdout.split(/\r?\n/).filter(p => (WIN ? /\.(cmd|exe)$/i.test(p) : p));
    return all.find(p => /\\cmd\\git\.exe$/i.test(p)) ?? all[0]; // 윈도우 Git은 cmd 폴더의 것만 홀로 돌아간다
  };
  for (const t of ['node', ...tools]) {
    const real = t === 'node' ? process.execPath : where(t);
    if (!real) throw new Error(`시험에 필요한 ${t} 명령이 없음`);
    if (WIN) fs.writeFileSync(path.join(dir, `${t}.cmd`), `@"${real}" %*\r\n`); else fs.symlinkSync(real, path.join(dir, t));
  }
  const rest = WIN ? [path.dirname(where('git')), path.join(process.env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'];
  h.env = { ...h.env, PATH: [dir, ...rest].join(path.delimiter) };
  delete h.env.Path;
}
async function fromAddress(tools) {
  const remotes = fs.mkdtempSync(path.join(os.tmpdir(), 'trevi-remote-'));
  temps.push(remotes);
  for (const [src, name] of [[rulesSrc, 'trevi-rules'], [team, 'trevi-bots']]) {
    const bare = path.join(remotes, `${name}.git`);
    sh('git', ['init', '--quiet', '--bare', '-b', 'main', bare]);
    sh('git', ['-C', bare, 'config', 'receive.shallowUpdate', 'true']);
    sh('git', ['-C', src, 'push', '--quiet', '--no-verify', bare, 'HEAD:refs/heads/main']);
  }
  const h = newHome('trevi-new-', []), label = `[처음 받기, ${tools.join('·') || '둘 다 없음'}, Orca 없음]`;
  onlyTools(h, tools);
  h.env.TREVI_REPO_BASE = remotes;
  sh('git', ['clone', '--quiet', path.join(remotes, 'trevi-bots.git'), path.join(h.projects, 'trevi-bots')], { env: h.env });
  const script = path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs');
  const r = sh(process.execPath, [script, '--name', '민지님'], { env: h.env, cwd: h.tmp, allowFail: true });
  const t = table(r.stdout), claude = tools.includes('claude'), codex = tools.includes('codex'), at = rel => path.join(h.tmp, rel);
  ok(r.stdout.includes('== 점검표 ==') && r.status === (tools.length ? 0 : 1) && (t.match(/^MISS/gm) ?? []).length === (tools.length ? 0 : 1), `${label} 끝까지 가고 ${tools.length ? 'MISS 0' : 'MISS는 "둘 중 하나를 설치" 하나'}${r.status === (tools.length ? 0 : 1) ? '' : `\n${r.stdout}${r.stderr}`}`);
  ok(/^SKIP 준비물 Orca {2}\(.+\)$/m.test(t) && claude !== /^SKIP 준비물 Claude Code {2}\(.+\)$/m.test(t) && codex !== /^SKIP 준비물 Codex {2}\(.+\)$/m.test(t), `${label} 없는 것은 까닭과 함께 건너뜀`);
  ok(fs.existsSync(at('projects/trevi-rules/RULES.md')) && !exists(at('.orca')), `${label} 규칙 저장소를 주소에서 받고 Orca 폴더는 만들지 않음`);
  ok(claude === exists(at('.claude/CLAUDE.md')) && (!claude || /^@~\/\.trevi\/me\.md$/m.test(read(at('.claude/CLAUDE.md')))) && nameOf(h) === '민지님', `${label} Claude Code가 이름 파일을 읽게 연결${claude ? '됨' : '하지 않음'}`);
  ok(codex === exists(at('.codex/AGENTS.md')) && (!codex || read(at('.codex/AGENTS.md')).includes('- 부르는 이름: 민지님')), `${label} Codex 지침에 이름이 ${codex ? '들어감' : '없음 (Codex 설정을 만들지 않음)'}`);
  if (claude) { const s = JSON.parse(read(at('.claude/settings.json'))); ok(s.model === 'opus' && s.effortLevel === 'medium', `${label} 정해 둔 모델이 없으면 기본값`); }
  if (codex) ok(/^model = "gpt-6\.2-sol"\r?\nmodel_reasoning_effort = "medium"/m.test(read(at('.codex/config.toml'))), `${label} 정해 둔 코덱스 모델이 없으면 기본값`);
  if (codex && !claude) broken(h, script, remotes);
  if (claude && codex) {
    const again = sh(process.execPath, [script, '--no-pull'], { env: h.env, cwd: h.tmp, allowFail: true });
    ok(again.status === 0 && table(again.stdout) === t && !/맞춤:|옮겨 둠/.test(again.stdout) && nameOf(h) === '민지님', `${label} 다시 실행하면 같은 결과`);
    sh(process.execPath, [script, '--no-pull', '--name', '지우님'], { env: h.env, cwd: h.tmp, allowFail: true });
    const a = read(at('.codex/AGENTS.md'));
    ok(a.includes('- 부르는 이름: 지우님') && !a.includes('민지님'), `${label} 이름을 바꾸면 Codex 지침도 바뀜`);
  }
}
// 받다가 끊긴 뒤 다시 설치하기
function broken(h, script, remotes) {
  const label = '[끊긴 설치]', at = rel => path.join(h.tmp, rel), go = (...a) => sh(process.execPath, [script, ...a], { env: h.env, cwd: h.tmp, allowFail: true });
  const ecc = '.trevi/sources/ecc', left = at(`${ecc}/.git/index.lock`), skill = at('.claude/skills/council/SKILL.md');
  // 끊긴 설치: 받은 것은 반쪽이고, 잠금 두 가지와 받다 만 폴더가 남았다
  fs.rmSync(at(`${ecc}/skills`), { recursive: true }); fs.writeFileSync(left, '');
  fs.rmSync(path.dirname(skill), { recursive: true });
  fs.renameSync(at('projects/trevi-rules'), at('projects/.trevi-rules-part'));
  const lock = at('.trevi/lock');
  fs.writeFileSync(lock, String(process.pid)); // 다른 설치가 정말 돌고 있을 때
  const busy = go();
  ok(busy.status === 1 && busy.stdout.includes('다른 설치나 되돌리기가 돌고 있어서') && exists(left) && read(lock) === String(process.pid) && !exists(at('projects/trevi-rules')), `${label} 다른 설치가 돌고 있으면 그 잠금을 지우지 않고 물러남`);
  fs.writeFileSync(lock, String(sh(process.execPath, ['-p', 'process.pid']).stdout.trim())); // 끝난 설치가 남긴 것
  const again = go();
  ok(again.status === 0 && !exists(left) && exists(skill) && !exists(at('projects/.trevi-rules-part')) && !exists(lock), `${label} 끊긴 것이 남아 있어도 다시 실행하면 끝까지 이어짐${again.status ? `\n${again.stdout}${again.stderr}` : ''}`);
  // 내 저장소의 잠금은 다른 git이 쓰는 중일 수 있어 지우지 않고 할 일을 알린다
  const edit = at('edit'), g = (...a) => sh('git', ['-C', edit, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { env: h.env });
  sh('git', ['clone', '--quiet', path.join(remotes, 'trevi-rules.git'), edit], { env: h.env });
  fs.appendFileSync(path.join(edit, 'README.md'), '\n새 판\n'); g('commit', '-qam', 'x'); g('push', '-q', 'origin', 'HEAD:main');
  const mine = at('projects/trevi-rules/.git/index.lock');
  fs.writeFileSync(mine, '');
  const told = go();
  ok(told.status === 1 && /MISS 저장소 trevi-rules .*받다가 끊긴 표시가 남음.*index\.lock/.test(told.stdout) && exists(mine), `${label} 저장소의 잠금은 지우지 않고 할 일을 점검표에 알림`);
  fs.rmSync(mine);
  // 홈 폴더 자체가 git 저장소(dotfiles)인 사람: 받은 폴더가 망가져 있어도 git이 바깥의 홈을 건드리면 안 된다
  const home = (...a) => sh('git', ['-C', h.tmp, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { env: h.env }), note = at('내메모.txt');
  home('init', '--quiet'); fs.writeFileSync(note, '처음\n'); home('add', '내메모.txt'); home('commit', '-qm', 'x'); fs.writeFileSync(note, '커밋하지 않은 수정\n');
  const mineHead = home('rev-parse', 'HEAD').stdout, head = at('.trevi/sources/ben-ux-writing/.git/HEAD'), small = at('.claude/skills/ben-ux-writing/SKILL.md');
  for (const [how, damage] of [['없는', () => fs.rmSync(head)], ['빈', () => fs.writeFileSync(head, '')]]) {
    damage(); fs.rmSync(path.dirname(small), { recursive: true, force: true });
    const r = go();
    ok(exists(note) && read(note) === '커밋하지 않은 수정\n' && home('rev-parse', 'HEAD').stdout === mineHead && !exists(at('plugin')), `${label} HEAD가 ${how} 받은 폴더가 있어도 홈 git 저장소의 내 파일은 그대로임`);
    ok(r.status === 0 && exists(small), `${label} HEAD가 ${how} 받은 폴더는 새로 받아 이어짐${r.status ? `\n${r.stdout}${r.stderr}` : ''}`);
  }
}
const exists = p => fs.existsSync(p);

// ===== 7. INSTALL.md "지우기"를 끝까지 따라 하기 =====
// 숨은 표시(BOM)가 있는 설정, 같은 이름의 스킬·에이전트·명령이 있는 홈(mine)과 아무것도 없던 홈
function removal(mine) {
  const h = newHome('trevi-rm-'), label = `[지우기, ${mine ? '같은 이름의 내 파일이 있던 홈' : '빈 홈'}]`, at = rel => path.join(h.tmp, rel);
  const orca = WIN ? 'AppData/Roaming/orca' : process.platform === 'darwin' ? 'Library/Application Support/orca' : '.config/orca';
  const files = mine ? { ...PRE(h), ...KEEP,
    '.claude/settings.json': '\uFEFF' + JSON.stringify({ theme: 'dark', env: { MY: '1' } }, null, 2) + '\n',
    '.codex/config.toml': '\uFEFF[tui]\nanimations = false\n',
    '.claude/agents/planner.md': '내 에이전트\n', '.claude/agents/mine.md': '이름이 다른 내 에이전트\n', '.claude/commands/plan.md': '내 명령\n', '.claude/hooks/ko-guard.js': '// 내 훅\n',
    '.agents/skills/mine/SKILL.md': '내 코덱스 스킬\n', '.orca/bots/po/SOUL.md': JSON.parse(read(path.join(team, 'setup', 'bots.json'))).bots[0].purpose + '\n', [`${orca}/codex-runtime-home/home/AGENTS.md`]: 'Orca용 내 지침\n' }
    : { [`${orca}/codex-runtime-home/home/config.toml`]: '' };
  for (const [rel, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(at(rel)), { recursive: true }); fs.writeFileSync(at(rel), text); }
  const all = () => snapshot(h, ['.claude', '.codex', '.agents', '.orca', '.local', orca]);
  const before = all(), script = path.join(h.projects, 'trevi-bots', 'setup', 'install.mjs');
  const go = (...a) => sh(process.execPath, [script, '--no-pull', ...a], { env: h.env, cwd: h.tmp, allowFail: true });
  const one = go('--name', '민지님'), list = read(at('.trevi/created.txt'));
  if (mine) {
    const toml = fs.readFileSync(at('.codex/config.toml'), 'utf8'), json = read(at('.claude/settings.json'));
    const parsed = sh('codex', ['debug', 'prompt-input', 'x'], { env: h.env, cwd: h.tmp, allowFail: true, shell: WIN });
    ok(!toml.includes('\uFEFF') && /^model = "gpt-6\.2-sol"/.test(toml) && parsed.status === 0 && JSON.parse(json).env.MY === '1' && JSON.parse(json).model === 'opus', `${label} 숨은 표시(BOM)가 있던 두 설정을 Codex와 JSON 해석기가 바르게 읽음${parsed.status === 0 ? '' : `\n${parsed.stderr}`}`);
  }
  // 두 번째 설치: 이름을 바꾸고, 새 판에서 부품이 바뀐 것처럼 꾸민다
  fs.appendFileSync(at('.claude/skills/council/SKILL.md'), '\n옛 판\n'); fs.appendFileSync(at('.claude/skills/accessibility/SKILL.md'), '\n옛 판\n');
  const two = go('--name', '지우님'), stamps = fs.readdirSync(at('.trevi/backup')).filter(n => /^\d{8}T\d{6}$/.test(n));
  ok(installOk(one) && installOk(two) && stamps.length >= (mine ? 2 : 1) && read(at('.trevi/created.txt')) === list, `${label} 두 번 설치해도 목록이 그대로임 (백업 ${stamps.length}개)`);
  const listed = list.split('\n').filter(l => l.startsWith('- ~/')).map(l => l.slice(4).split('/  (')[0]);
  ok(!listed.some(rel => before[rel] !== undefined) && listed.length > 20, `${label} 설치 전부터 있던 것은 목록에 없음 (목록 ${listed.length}개)`);

  // ① 첫 설치 전으로 되돌리기, 취소도 되는지 함께 본다
  const doc = read(path.join(team, 'setup', 'INSTALL.md')), installed = all();
  ok(/## 지우기[^]*### ①[^]*### ②[^]*### ③/.test(doc) && doc.includes('install.mjs" --rollback first'), `${label} 안내의 차례`);
  const back = go2('--rollback', 'first');
  function go2(...a) { return sh(process.execPath, [script, ...a], { env: h.env, cwd: h.tmp, allowFail: true }); }
  const lost = Object.entries(files).filter(([rel, text]) => !exists(at(rel)) || read(at(rel)) !== text).map(([rel]) => rel);
  ok(back.status === 0 && lost.length === 0, `${label} 명령 하나로 내 파일 ${Object.keys(files).length}개가 첫 설치 전으로 돌아옴${lost.length ? ` (다름: ${lost.join(', ')})` : ''}${back.status ? `\n${back.stdout}` : ''}`);
  if (mine) {
    go2('--rollback', newStamp(back.stdout));
    const d = diffOf(installed, all());
    ok(d.length === 0, `${label} 첫 설치 전으로 되돌린 것도 취소됨${d.length ? ` (다름: ${d.slice(0, 5).join(', ')})` : ''}`);
    go2('--rollback', 'first');
  }
  // ② 목록에 있는 것만
  const items = list.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2)), only = items.filter(l => l.endsWith('(비어 있을 때만)')).map(l => at(l.slice(2).split('/  (')[0]));
  for (const l of items.filter(l => !l.endsWith('(비어 있을 때만)'))) fs.rmSync(at(l.slice(2)), { recursive: true, force: true });
  // ③ 안내에 적힌 플러그인 명령 네 줄을 그대로
  const commands = doc.match(/^ *(claude|codex) plugin .*$/gm).map(l => l.trim().split(' '));
  ok(commands.length === 4, `${label} 플러그인 명령 네 줄`);
  for (const [cmd, ...a] of commands) if (items.includes(`~/.${cmd}/plugins/cache/ponytail`)) sh(cmd, a, { env: h.env, cwd: h.tmp, allowFail: true, shell: WIN });
  for (const p of only.sort((a, b) => b.length - a.length)) if (exists(p) && fs.readdirSync(p).length === 0) fs.rmdirSync(p);
  for (const name of ['trevi-bots', 'trevi-rules']) fs.rmSync(path.join(h.projects, name), { recursive: true, force: true, maxRetries: 3 });
  for (const n of fs.readdirSync(at('.trevi'))) if (n !== 'backup') fs.rmSync(at(`.trevi/${n}`), { recursive: true });
  const after = all(), changed = Object.keys(before).filter(k => before[k] !== after[k]), extra = Object.keys(after).filter(k => before[k] === undefined);
  ok(changed.length === 0, `${label} 설치 전 내 파일이 모두 그대로임${changed.length ? ` (다름: ${changed.join(', ')})` : ''}`);
  // claude·codex 명령이 돌기만 해도 스스로 만드는 파일은 뺀다. 그 안에도 트레비 흔적은 없어야 한다.
  const tools = /^\.(claude|codex|agents)$|^\.claude\/(backups|plugins)(\/|$)|^\.codex\/(\.sandbox|\.sandbox_migration|\.tmp|installation_id|plugins|shell_snapshots|skills|tmp)(\/|$)/;
  const trace = extra.filter(k => !tools.test(k) || (after[k] !== '폴더' && /trevi|ponytail|ko-guard/i.test(k + Buffer.from(after[k], 'base64').toString('utf8'))));
  ok(trace.length === 0, `${label} 트레비가 만든 것이 백업 말고는 남지 않음${trace.length ? ` (남음: ${trace.join(', ')})` : ''}`);
}

// ===== 실행: 홈마다 자기 자신을 따로 띄워 동시에 돌리고, 끝난 뒤 차례대로 보여 준다 =====
const CASES = [emptyHome, ...[['install', 'apply'], ['apply'], ['apply', 'install']].map(order => () => existingHome(order)), rollbackEdge, names,
  ...[['claude', 'codex'], ['claude'], ['codex'], []].map(tools => () => fromAddress(tools)), () => removal(true), () => removal(false)];
const only = arg('--case');
if (only === null) {
  const codes = await Promise.all(CASES.map((_, i) => new Promise(done => {
    const p = spawn(process.execPath, [...process.argv.slice(1), '--case', String(i)]);
    let out = '';
    for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', d => { out += d; });
    p.on('close', code => done({ code, out }));
  })));
  for (const c of codes) console.log(c.out);
  const bad = codes.filter(c => c.code !== 0).length;
  console.log(bad ? `시험 묶음 ${CASES.length}개 중 ${bad}개에서 실패` : '모두 통과');
  process.exit(bad ? 1 : 0);
}
await CASES[only]();
if (!process.argv.includes('--keep')) for (const t of temps) fs.rmSync(t, { recursive: true, force: true }); else console.log(`임시 홈: ${temps.join(' ')}`);
if (failed) console.log(`${failed}개 실패`);
process.exit(failed ? 1 : 0);
