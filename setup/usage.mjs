// 봇별·모델별 토큰 사용량 표. 대화 기록을 읽기만 하고, 숫자·날짜·모델 이름만 찍어요.
// 실행: node setup/usage.mjs --since 2026-12-15   (--since를 빼면 남아 있는 기록 전체)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const args = process.argv.slice(2);
const since = args[1] ?? '0000-00-00';
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
if (args.length && (args.length !== 2 || args[0] !== '--since' || !/^\d{4}-\d\d-\d\d$/.test(since) || localDay(new Date(`${since}T00:00`)) !== since)) {
  console.error('쓰는 법: node setup/usage.mjs --since 2026-12-15');
  process.exit(1);
}

const team = JSON.parse(fs.readFileSync(new URL('./bots.json', import.meta.url), 'utf8')).bots;
const GENERAL = '일반 대화';
function ownerOf(folder) {
  const bot = folder.match(/-orca-bots-(.+)$/)?.[1];
  if (!bot) return GENERAL;
  return team.find(({ name }) => `${bot}-`.startsWith(`${name.toLowerCase()}-`))?.name ?? bot;
}

let badLines = 0;
let badFiles = 0;

// 기록 폴더: 기본 폴더와 Orca 프로필 폴더(윈도우·맥). 서로 연결된 같은 폴더면 한 번만 읽어요.
const home = os.homedir();
const roots = new Set();
const addRoot = (dir) => { try { roots.add(fs.realpathSync.native(dir)); } catch { /* 없는 폴더 */ } };
addRoot(path.join(home, '.claude', 'projects'));
for (const base of ['AppData/Roaming', 'Library/Application Support']) {
  const profiles = path.join(home, base, 'orca', 'claude-profiles');
  let names = [];
  try { names = fs.readdirSync(profiles); } catch { /* 이 컴퓨터에는 없는 위치 */ }
  for (const name of names) addRoot(path.join(profiles, name, 'home', 'projects'));
}

if (!roots.size) {
  console.error('대화 기록 폴더를 하나도 못 찾았어요. 사용량이 0이라는 뜻이 아니에요.');
  process.exit(1);
}

const answers = new Map(); // 답 id → 사용량. 답 하나가 여러 줄로 나뉘어 같은 사용량이 되풀이돼요.
async function readFile(file, owner) {
  for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { badLines++; continue; }
    const usage = row?.message?.usage;
    if (row?.type !== 'assistant' || !usage) continue;
    const time = new Date(row.timestamp);
    if (!row.message.id || Number.isNaN(time.getTime())) { badLines++; continue; }
    const tokens = [usage.input_tokens, usage.cache_creation_input_tokens, usage.cache_read_input_tokens, usage.output_tokens].map((n) => Number(n) || 0);
    const seen = answers.get(row.message.id);
    if (!seen || tokens[3] > seen.tokens[3]) answers.set(row.message.id, { owner, model: String(row.message.model), day: localDay(time), tokens });
  }
}

const sinceTime = since === '0000-00-00' ? 0 : new Date(`${since}T00:00`).getTime();
for (const root of roots) {
  let files = [];
  try { files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.jsonl')); } catch { badFiles++; }
  for (const f of files) {
    const file = path.join(root, f);
    try {
      // 기간 전에 마지막으로 고친 파일에는 기간 안의 기록이 없어요.
      if (fs.statSync(file).mtimeMs >= sinceTime) await readFile(file, ownerOf(f.split(path.sep)[0]));
    } catch { badFiles++; }
  }
}

const byModel = new Map();
const byDay = new Map();
const total = [0, 0, 0, 0];
const addTo = (map, key, tokens) => {
  if (!map.has(key)) map.set(key, [0, 0, 0, 0]);
  tokens.forEach((n, i) => { map.get(key)[i] += n; });
};
const sum = (tokens) => tokens.reduce((a, b) => a + b, 0);
for (const { owner, model, day, tokens } of answers.values()) {
  if (day < since || !sum(tokens)) continue;
  addTo(byModel, `${owner}\t${owner === GENERAL ? '모든 모델' : model}`, tokens);
  addTo(byDay, `${day}\t${owner === GENERAL ? GENERAL : '봇 전체'}`, tokens);
  tokens.forEach((n, i) => { total[i] += n; });
}

const width = (s) => [...s].reduce((w, c) => w + (/[가-힣]/.test(c) ? 2 : 1), 0);
function print(head, rows) {
  const table = [[...head, '입력', '캐시 쓰기', '캐시 읽기', '출력', '합계'], ...rows];
  const widths = table[0].map((_, i) => Math.max(...table.map((r) => width(r[i]))));
  for (const r of table) console.log(r.map((c, i) => { const gap = ' '.repeat(widths[i] - width(c)); return i < 2 ? c + gap : gap + c; }).join('  ').trimEnd());
}
const cells = (tokens) => [...tokens, sum(tokens)].map((n) => n.toLocaleString('en-US'));
const toRows = (map) => [...map].map(([key, tokens]) => [...key.split('\t'), ...cells(tokens)]);

const order = (owner) => (owner === GENERAL ? 999 : (team.findIndex(({ name }) => name === owner) + 1 || 998));
const modelRows = toRows(new Map([...byModel].sort(([a, x], [b, y]) => order(a.split('\t')[0]) - order(b.split('\t')[0]) || sum(y) - sum(x))));
const notCounted = team.filter(({ agent }) => agent === 'codex').map(({ name }) => [name, '집계 안 됨', '-', '-', '-', '-', '-']);

console.log(`토큰 사용량 (${sinceTime ? `${since}부터` : '남아 있는 기록 전체, 오래된 기록은 지워져 없을 수 있음'}, 이 컴퓨터 시간대)\n`);
print(['봇', '모델'], [...modelRows, ...notCounted, ['합계', '', ...cells(total)]]);
console.log('\n캐시 읽기는 앞 대화를 다시 읽은 양이라 합계의 대부분을 차지해요. 사용량이 줄었는지는 캐시 쓰기와 출력도 따로 봐요.');
console.log('\n날짜별');
print(['날짜', '구분'], toRows(new Map([...byDay].sort(([a], [b]) => (a < b ? -1 : 1)))));
console.log(`\n건너뛴 줄 ${badLines}개, 못 읽은 파일·폴더 ${badFiles}개`);
