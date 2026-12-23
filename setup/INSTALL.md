# 설치 안내

윈도우와 맥에서 같은 방법으로 설치해요. 명령은 윈도우면 PowerShell, 맥이면 "터미널" 앱에 한 줄씩 붙여 넣고 Enter를 눌러요.

## 1. 준비물

- 꼭 필요해요: [git](https://git-scm.com/downloads), [Node.js](https://nodejs.org) 22 이상
- 하나 이상 필요해요: [Claude Code](https://code.claude.com/docs), [Codex](https://developers.openai.com/codex). 없는 쪽 설정은 건너뛰어요.
- 있으면 더 써요: Orca(봇 8명), Python 3(`ui-ux-pro-max` 스킬의 검색 기능)

Claude Code와 Codex는 미리 한 번 켜서 로그인해 두세요. GitHub 로그인은 필요 없어요. 웹의 Claude Code와 일반 채팅에서는 아직 안 돼요.

## 2. 설치

```
git clone https://github.com/jaechi-factory/trevi-bots.git "$HOME/projects/trevi-bots"
node "$HOME/projects/trevi-bots/setup/install.mjs"
```

처음이면 트레비가 무엇인지, 이 컴퓨터에서 무엇이 바뀌는지 알려 주고 부를 이름을 물어요. 이름을 명령에 바로 넣으려면 뒤에 `--name 민지님`을 붙여요. 2분 동안 답이 없으면 "사용자님"으로 부르고 설치를 이어 가요. AI처럼 물어볼 수 없는 곳에서는 묻지 않고 이어 가요.

이름에는 글자, 숫자, 빈칸, 점, 밑줄, 붙임표만 쓸 수 있고 20자까지예요. 다른 기호는 빼고 저장해요.

## 3. 점검표 읽기

| 표시 | 뜻 | 할 일 |
|---|---|---|
| `OK` | 맞춰졌어요 | 없어요 |
| `SKIP …` | 이 컴퓨터에 없는 툴이라 건너뛰었어요 | 그 툴을 쓰고 싶으면 설치한 뒤 다시 실행해요 |
| `SKIP 봇 …` (이름이 같은 다른 봇) | 직접 만든 봇이라 건드리지 않았어요 | 트레비 봇을 쓰려면 원래 봇의 이름을 바꾸고 다시 실행해요 |
| `MISS 준비물 …` | 꼭 필요한 프로그램이 없어요 | 1번을 보고 설치한 뒤 다시 실행해요 |
| `MISS 저장소 …`, `MISS 받은 부품 …` | 내려받지 못했어요 | 인터넷 연결을 확인하고 다시 실행해요. 저장소 파일을 직접 고쳤다면 6번을 봐요 |
| `MISS … (앞서 끊긴 받기가 아직 돌고 있음)` | 끊긴 설치의 내려받기가 뒤에서 마저 돌고 있어요 | 1분쯤 뒤 다시 실행해요 |
| `MISS 저장소 … (받다가 끊긴 표시가 남음)` | 새 판을 받다가 끊겼어요 | git을 쓰는 다른 프로그램이 없는지 보고, 점검표에 나온 `index.lock` 파일을 지운 뒤 다시 실행해요 |
| `SKIP 검수 도장 …` (`core.hooksPath`가 있어 걸지 않음) | git 훅을 모아 두는 폴더를 따로 정해 두셨어요. 트레비 두 저장소에 올리기 전 검사만 걸리지 않고, 나머지는 그대로 돼요 | 없어요 |
| `MISS 검수 도장 …` (다른 훅이 이미 있어) | 그 저장소에 직접 넣은 `pre-push`가 있어 덮지 않았어요 | 그대로 써도 돼요. 트레비 검사를 쓰려면 그 파일을 옮기고 다시 실행해요 |
| `OK 검수 도장 …`인데 `git push`가 검수 도장이 없다며 막혀요 | 두 저장소를 내 계정으로 복사(fork)해 규칙 파일을 고치면 생겨요. 설치는 잘 된 거예요 | 안내대로 검수받고 올려요. 검사를 쓰지 않으려면 두 저장소 폴더에서 각각 `git config trevi.reviewGate off`를 실행해요 |
| `MISS 봇 …` (없음) | Orca에 그 봇이 아직 없어요 | 4번을 봐요 |
| `MISS apply.mjs (Orca 코덱스 규칙)` | Orca가 Codex를 한 번도 켜지 않았어요 | Judge 봇을 한 번 연 뒤 다시 실행해요 |

맨 아래 "Orca 항목을 뺀 ○개" 줄에서 `MISS`가 0이면 설치가 끝난 거예요.

### 자주 막히는 곳

| 이렇게 나와요 | 할 일 |
|---|---|
| `git`이나 `node`를 찾을 수 없다고 나와요 | 1번의 준비물을 설치하고 **터미널을 새로 열어요.** AI에게 맡겼다면 Claude Code나 Codex도 껐다가 켜요 |
| `already exists and is not an empty directory` (폴더가 이미 있음) | 전에 받은 트레비면 받기를 건너뛰고 `node …` 줄만 실행해요. 받다가 끊긴 폴더나 다른 것이 든 폴더면 이름을 바꾼 뒤 다시 받아요 |
| 로그인하라고 나와요 | `claude`나 `codex`를 한 번 실행해 로그인하고 다시 해요. GitHub 로그인 창이 뜨면 주소를 잘못 적은 거예요. 위 명령을 그대로 복사해요 |
| 받기에 실패해요 | 인터넷 연결을 확인하고 같은 명령을 다시 실행해요. 회사 인터넷이면 `github.com`이 막혀 있을 수 있어요 |
| "다른 설치나 되돌리기가 돌고 있어서"라고 나와요 | 돌고 있는 설치가 끝난 뒤 다시 해요. 돌고 있는 것이 없으면 함께 나온 `lock` 파일을 지워요 |

그래도 안 되면 [GitHub Issues](https://github.com/jaechi-factory/trevi-bots/issues)에 물어봐요. 점검표를 붙이면 빨라요. 누구나 볼 수 있는 곳이니 이름, 폴더 경로, 키는 지우고 올려요.

## 4. 봇 만들기 (Orca가 있을 때)

봇은 Orca에서 만들기 카드를 눌러야 생겨요. Orca에서 아무 봇 채팅이나 열고 아래 문장을 붙여 넣어요.

> `~/projects/trevi-bots/setup/INSTALL.md`의 "Orca 봇이 할 일"을 그대로 해 줘.

카드가 뜨면 **Create bot**을 눌러요.

### Orca 봇이 할 일
1. `node "$HOME/projects/trevi-bots/setup/install.mjs"`를 실행해요.
2. 출력 끝 "없는 봇 만들기" 아래 명령을 한 줄씩 그대로 실행해 만들기 카드를 띄워요. 하나도 없으면 4번으로 가요.
3. 사용자님이 카드를 모두 누르면 1번을 한 번 더 실행해요. 그래야 새 봇에 역할 글이 들어가요.
4. 점검표를 그대로 보여 드리고, `MISS`가 있으면 3번 표의 할 일을 알려 드려요.

## 5. 마지막 확인 (처음 한 번)

1. Codex를 켜고 `/hooks`를 입력해 새 자동 동작(포니테일, 삭제 확인)을 허용해요. 다시 켰을 때 또 물으면 한 번 더 해요.
2. Claude Code에 `echo rm -rf ~ | cat`을 실행해 달라고 해요. 글자만 찍는 명령이라 지워지는 것은 없어요. 확인 창이 뜨면 삭제 확인이 켜진 거예요.

## 6. 최신으로 맞추기

같은 명령을 다시 실행하면 새 판을 받아 맞춰요. 이름은 다시 묻지 않아요.

```
node "$HOME/projects/trevi-bots/setup/install.mjs"
```

저장소 파일을 직접 고쳤다면 "최신으로 받기 실패"가 나올 수 있어요. 내 소개와 취향은 저장소가 아니라 `~/.trevi/me.md`에 적어요. 규칙 자체를 바꿔 쓰고 싶으면 GitHub에서 두 저장소를 내 계정으로 복사(fork)해 쓰는 편이 좋아요. 이때 `git push`가 막히면 3번 표를 봐요.

## 되돌리기

설치가 덮어쓴 파일을 설치 전 것으로 돌려요. 봇이나 AI가 일하지 않을 때 해요.

1. 백업 목록을 봐요. 이 명령은 아무것도 바꾸지 않아요.
   ```
   node "$HOME/projects/trevi-bots/setup/install.mjs" --rollback
   ```
2. 첫 설치 전으로 돌려요. 여러 번 설치해 백업이 나뉘어 있어도 이 명령 하나면 돼요.
   ```
   node "$HOME/projects/trevi-bots/setup/install.mjs" --rollback first
   ```
   한 번의 설치만 되돌리려면 `first` 대신 목록에 나온 시각(`20260101T090000` 꼴)을 넣어요.

- 지금 것은 새 백업으로 먼저 옮겨 두고 그 시각을 알려 줘요. 그 시각으로 같은 명령을 쓰면 되돌리기를 취소해요.
- 설정 파일은 통째로 돌아가요. 설치한 뒤에 바꾼 설정도 함께 옛것이 되니, 필요하면 새 백업에서 꺼내요.
- 나눠서 되돌렸다면 취소 명령이 여러 개 나와요. 나온 차례대로 모두 실행해요.
- "실패"가 나오면 그 파일은 지금 것이 남아 있어요. 다른 프로그램이 쓰고 있었다면 닫고 같은 명령을 다시 실행해요.
- 삭제 확인이 옛것으로 돌아가거나 꺼질 수 있어요. 다시 켜려면 설치를 다시 실행하고, Codex는 `/hooks`에서 허용해요.
- 설치가 새로 만든 파일, 저장소, 플러그인은 되돌리지 않아요. 아래 "지우기"를 봐요.

## 지우기

트레비를 그만 쓸 때 해요. **차례를 지켜야 설치 전에 쓰던 내 파일을 잃지 않아요.** AI에게 맡기면 지울 것을 먼저 보여 주고 허락을 받은 뒤에 해요.

### ① 첫 설치 전으로 되돌리기

바로 위 "되돌리기"의 2번을 실행해요. 이름이 같아 바뀌었던 내 스킬·에이전트·명령, Claude Code와 Codex 설정(설치가 정한 모델 값 포함), Orca 봇의 역할 글이 돌아와요. "실패"가 있으면 풀고 다음으로 가요.

되돌린 뒤 다시 설치한 적이 있으면, 그 사이에 고친 내 스킬과 설정은 `~/.trevi/backup`의 최근 시각 폴더에 있어요. 거기서 최신 판을 확인해요.

### ② 목록에 있는 것만 지우기

`~/.trevi/created.txt`에 **트레비가 새로 만든 것**만 적혀 있어요. 스킬, 에이전트, 명령, `ecc`, `ko-guard`, `.local/bin`의 실행 파일, 플러그인 폴더, 새로 만든 설정 파일이 모두 여기에 나와요.

- 이 목록에 있는 것만 지워요. 이름이 익숙해도 목록에 없으면 내 것이에요.
- "비어 있을 때만"이라고 적힌 폴더는 다른 것을 다 지운 뒤 안이 비었을 때만 지워요.
- 설치한 뒤에 내가 고치거나 넣은 것이 있으면 먼저 옮겨요. 특히 `settings.json`, `config.toml`, `hooks.json`, `CLAUDE.md`, `AGENTS.md`는 설치 뒤에 바꾼 설정이 섞여 있을 수 있어요. 계속 쓰려면 파일을 지우지 말고 ③에서 트레비 부분만 빼요.

### ③ 남은 연결 정리하기

1. 플러그인: `created.txt`에 `~/.claude/plugins/cache/ponytail`이 있을 때만 앞의 두 줄을, `~/.codex/plugins/cache/ponytail`이 있을 때만 뒤의 두 줄을 실행해요. 이미 지워졌다고 나오면 넘어가요.
   ```
   claude plugin uninstall ponytail@ponytail
   claude plugin marketplace remove ponytail
   codex plugin remove ponytail@ponytail
   codex plugin marketplace remove ponytail
   ```
2. 아래 파일이 남아 있으면 열어서 트레비 부분이 없는지 봐요. 있으면 그 부분만 지워요.
   - `~/.claude/CLAUDE.md`: `@~/projects/trevi-rules/RULES.md`와 `@~/.trevi/me.md` 두 줄
   - `~/.codex/AGENTS.md`와 Orca용 Codex의 `AGENTS.md`: `<!-- trevi:start`부터 `<!-- trevi:end -->`까지. Orca용은 윈도우면 `%APPDATA%\orca\codex-runtime-home\home`, 맥이면 `~/Library/Application Support/orca/codex-runtime-home/home`에 있어요.
   - `~/.claude/settings.json`과 `~/.codex/hooks.json`: `ko-guard.js`, `delete-guard.js`, `plan-canvas-pending.js`가 든 항목. `settings.json`의 `ponytail`과, 내가 정한 적 없는 `model`·`effortLevel`
   - `~/.codex/config.toml`: `ponytail`이 든 칸, 내가 정한 적 없는 `model`·`model_reasoning_effort`
3. 봇: 만들기 카드로 만든 봇은 Orca에서 지워요. 봇이 쌓은 기억도 함께 사라지니 필요한 것은 먼저 옮겨요.
4. 저장소: `~/projects/trevi-bots`와 `~/projects/trevi-rules`. `trevi-bots`의 `work/`, `reviews/`, `DECISIONS.md`는 봇과 함께 만든 결과물이니 남길 것을 먼저 옮겨요.
5. `~/.trevi`에서 **`backup`만 남기고** 지워요. `me.md`에는 내 소개가, `typesafe-key`에는 jev 키가 있어요.

`~/.trevi/backup`은 설치 전 내 파일의 하나뿐인 사본일 수 있어서 남겨요. 며칠 써 보고 내 스킬과 설정이 모두 제자리에 있으면 그때 직접 지워도 돼요. `~/.claude`와 `~/.codex`에 남은 다른 파일은 Claude Code와 Codex가 스스로 만든 것이에요.

## 참고: 설치 시험

`node setup/selftest.mjs`는 빈 임시 홈 폴더와 가짜 Orca로 설치를 시험해요. 이 컴퓨터의 설정은 건드리지 않아요. 규칙 저장소가 옆 폴더(`../trevi-rules`)에 없으면 `--rules <경로>`를 붙여요. `.github/workflows/mac-install-test.yml`은 같은 시험을 GitHub의 맥에서 돌려요.
