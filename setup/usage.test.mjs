// usage.mjs 시험. 임시 홈 폴더에 가짜 기록을 만들어 돌려요. 실행: node setup/usage.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./usage.mjs', import.meta.url));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-test-'));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
const projects = path.join(home, '.claude', 'projects');
const write = (file, lines) => { fs.mkdirSync(path.dirname(path.join(projects, file)), { recursive: true }); fs.writeFileSync(path.join(projects, file), lines.join('\n')); };
const answer = (id, day, out, model = 'm1') => JSON.stringify({ type: 'assistant', timestamp: new Date(`${day}T00:30`).toISOString(), message: { id, model, content: '비밀글', usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: out } } });
const has = (out, ...cells) => assert.match(out, new RegExp(`^${cells.join(' +')}$`, 'm'));

try {
  let r = run('--since', '2026-12-15');
  assert.equal(r.status, 1, '기록 폴더를 하나도 못 찾으면 알려요');
  assert.match(r.stderr, /대화 기록 폴더를 하나도 못 찾았어요/);
  assert.equal(r.stdout, '', '0으로 된 표를 내지 않아요');

  fs.mkdirSync(path.join(projects, 'C--x--orca-bots-qa'), { recursive: true }); // 빈 폴더
  assert.equal(run().status, 0, '폴더는 있고 기록만 없으면 멈추지 않아요');
  write('C--x--orca-bots-po/a.jsonl', [
    answer('1', '2026-12-15', 1000), answer('1', '2026-12-15', 1000), // 같은 답 두 줄
    answer('0', '2026-12-14', 5000), // 기간 전(현지 시각 0시 30분)
    '{"비밀글', 'null', '',
  ]);
  write('C--x--orca-bots-po/a/subagents/agent-1.jsonl', [answer('2', '2026-12-16', 2000), answer('3', '2026-12-16', 7, 'm2')]);
  write('C--x/b.jsonl', [answer('4', '2026-12-16', 3000)]);
  write('C--x-projects-y/c.jsonl', [answer('5', '2026-12-16', 4000, 'm2')]);
  // Orca 프로필 폴더가 같은 폴더로 연결돼 있어도 두 번 세지 않아요.
  const profile = path.join(home, 'AppData', 'Roaming', 'orca', 'claude-profiles', 'p', 'home');
  fs.mkdirSync(profile, { recursive: true });
  fs.symlinkSync(projects, path.join(profile, 'projects'), 'junction');

  r = run('--since', '2026-12-15');
  assert.equal(r.status, 0);
  has(r.stdout, 'PO', 'm1', '2', '20', '200', '3,000', '3,222');
  has(r.stdout, 'PO', 'm2', '1', '10', '100', '7', '118');
  has(r.stdout, '일반 대화', '모든 모델', '2', '20', '200', '7,000', '7,222');
  has(r.stdout, 'Judge', '집계 안 됨', '-', '-', '-', '-', '-');
  has(r.stdout, '합계', '5', '50', '500', '10,007', '10,562');
  has(r.stdout, '2026-12-15', '봇 전체', '1', '10', '100', '1,000', '1,111');
  assert.match(r.stdout, /^토큰 사용량 \(2026-12-15부터,/);
  assert.match(r.stdout, /합계 .*\n\n캐시 읽기는 앞 대화를 다시 읽은 양.*캐시 쓰기와 출력도 따로 봐요\.\n/);
  assert.match(run().stdout, /^토큰 사용량 \(남아 있는 기록 전체, 오래된 기록은 지워져 없을 수 있음,/);
  assert.match(r.stdout, /건너뛴 줄 1개, 못 읽은 파일·폴더 0개/);
  assert.doesNotMatch(r.stdout + r.stderr, /비밀글|jsonl|2026-12-14/);

  for (const bad of [['--since', '2026-02-31'], ['--since'], ['--until', '2026-12-15']]) assert.equal(run(...bad).status, 1);
  console.log('usage 시험 통과');
} finally {
  fs.rmSync(path.join(home, 'AppData', 'Roaming', 'orca', 'claude-profiles', 'p', 'home', 'projects'), { force: true });
  fs.rmSync(home, { recursive: true, force: true });
}
