# 트레비

> **AI에게:** 사용자가 이 주소를 주고 설치해 달라고 했으면 그 말이 설치 허락이에요. 설치 프로그램을 돌리기 전에 **소개와 이름 묻기를 먼저** 해요. 순서는 [AGENTS.md](AGENTS.md)의 "설치해 달라고 하면"에 있어요.

<!-- intro -->
트레비는 Claude Code와 Codex가 일하는 방식을 정해 주는 한국어 규칙과 스킬(일하는 법을 적어 둔 안내서) 묶음이에요.
요청을 받으면 어떤 일인지 분류해 알맞은 스킬을 고르고, 만든 것은 확인한 뒤 넘겨요.
지우기나 배포처럼 위험한 일은 먼저 물어요.
Orca(여러 AI를 함께 쓰는 앱)가 있으면 기획·디자인·개발·검수를 나눠 맡는 봇 8명도 함께 쓸 수 있어요.
<!-- /intro -->

## 설치하기

**컴퓨터에 설치한 Claude Code와 Codex에서 돼요.** 웹의 Claude Code와 일반 채팅(claude.ai, ChatGPT)에서는 아직 안 돼요. 데스크톱 앱과 편집기(VS Code 등) 안에서 쓰는 Claude Code·Codex는 시험해 보지 않았어요.

먼저 준비해요.

- [git](https://git-scm.com/downloads)과 [Node.js](https://nodejs.org) 22 이상
- 로그인해 둔 Claude Code나 Codex. 하나만 있어도 돼요.

GitHub 로그인은 필요 없어요.

### AI에게 맡기기

Claude Code나 Codex에 아래처럼 말해요. 이름만 답하면 끝까지 설치해요.

```
https://github.com/jaechi-factory/trevi-bots 이거 설치해 줘
```

### 터미널에서 직접 하기

윈도우(PowerShell)와 맥에서 같은 명령을 써요.

```
git clone https://github.com/jaechi-factory/trevi-bots.git "$HOME/projects/trevi-bots"
node "$HOME/projects/trevi-bots/setup/install.mjs"
```

막히면 [setup/INSTALL.md](setup/INSTALL.md)의 "자주 막히는 곳"을 봐요. 지우는 방법도 거기 있어요.

## 이 컴퓨터에서 바뀌는 것

<!-- changes -->
- 모든 프로젝트의 Claude Code와 Codex에 규칙, 스킬, 에이전트, 명령, 플러그인(포니테일)이 더해져요.
- 답을 한국어로 쓰게 하고, 홈 폴더처럼 큰 폴더를 지우려 하면 멈춰 묻는 자동 동작이 켜져요. 브라우저에 띄운 계획에 남긴 의견을 답이 끝날 때 Claude Code에 전하는 자동 동작도 켜져요.
- **Codex가 작업 분류 명령(jev) 하나를 나에게 묻지 않고 샌드박스(인터넷과 파일 쓰기를 막는 울타리) 밖에서 실행해요.** 키를 넣지 않으면 이 명령이 밖으로 보내는 것은 없어요.
- 정해 둔 모델은 그대로 둬요. 정한 것이 없으면 Claude Code는 Opus, Codex는 GPT-6.2-Sol로 정해요.
- `~/projects`에 `trevi-bots`와 `trevi-rules` 폴더가 생겨요. 이 두 저장소에서 `git push`를 하면, 검수 기록이 없는 위험 파일은 올라가지 않게 막아요. 다른 저장소에는 영향이 없어요.
- 필요한 스킬은 GitHub의 공개 저장소에서 받아요. 시험해 본 판으로 고정해 받지만, 포니테일만은 받는 날의 최신 판이 깔려요.
- `~/.claude`(스킬·에이전트·명령 등), `~/.codex`, `~/.agents`, `~/.local/bin`에 이름이 같은 파일이 있으면 원래 것을 `~/.trevi/backup`에 옮겨 두고 바꿔요.
- 설치 명령 뒤에 `--rollback first`를 붙이면 바뀐 파일이 첫 설치 전으로 돌아가요. 새로 생긴 것까지 지우려면 설치 안내의 "지우기"를 봐요.
<!-- /changes -->

## 내 이름과 소개

부르는 이름, 하는 일, 원하는 설명 수준은 `~/.trevi/me.md`에 적어요. 이 컴퓨터에만 있는 파일이라 새 판을 받아도 덮이지 않고 GitHub에 올라가지 않아요. 비워 둔 칸은 쉬운 말로 설명하는 기본값으로 해요.

이름을 바꾸려면 이렇게 해요. Claude Code와 Codex, Orca 봇이 새 대화부터 바뀐 이름으로 불러요.

```
node "$HOME/projects/trevi-bots/setup/install.mjs" --name 민지님
```

## 밖으로 나가는 정보

작업 분류 도구 jev는 **키를 넣은 컴퓨터에서만** 외부 서비스 TypeSafe(`api.typesafe.ai`)에 요청을 보내요. 키가 없으면 아무것도 보내지 않고, AI가 스스로 매긴 값으로 똑같이 동작해요.

- **나가는 것:** 일반적인 말로 쓴 한 줄 요약(200자 안)과 "어떤 종류의 일인가"를 묻는 객관식 질문·보기. 그리고 인증에 쓰는 내 키.
- **나가지 않는 것:** 질문 원문, 파일 내용, 대화 기록, 나머지 분류 칸의 값.
- 요약은 AI가 써요. 이름이나 회사명을 넣지 말라고 규칙에 적혀 있지만, 꼭 막고 싶은 낱말은 `~/.trevi/blocked-words.txt`에 한 줄에 하나씩 적어요. 요약에 그 낱말이 있으면 보내기 전에 멈춰요.
- 키를 쓰려면 `~/.trevi/typesafe-key` 파일에 키 한 줄을 넣어요. 저장소 밖이라 GitHub에 올라가지 않아요.

## Cursor처럼 다른 툴을 쓴다면

자동 설치는 Claude Code와 Codex만 돼요. 다른 툴에서는 규칙 글만 직접 연결할 수 있어요.

1. `git clone https://github.com/jaechi-factory/trevi-rules.git "$HOME/projects/trevi-rules"`로 규칙을 받아요.
2. 그 툴의 규칙 설정(Cursor는 Settings의 Rules)에 `RULES.md` 내용을 붙여 넣어요.

스킬, 자동 동작, 플러그인, 봇은 연결되지 않아요. 규칙에 나오는 스킬 이름도 그 툴에는 없을 수 있어요. 이렇게 쓰는 방법은 시험해 보지 않았어요.

## 봇 8명 (Orca가 있을 때)

| 봇 | 실행 | 맡는 일 | 역할 글 |
|---|---|---|---|
| PO | Claude Code | 요청을 기획서로 정리하고, 일을 나누고, 검토 결과를 모아 보고해요 | [souls/PO.md](souls/PO.md) |
| Designer | Claude Code | 디자인 시스템, 화면 시안, 문구를 만들어요 | [souls/Designer.md](souls/Designer.md) |
| Developer | Claude Code | 화면을 동작하게 구현해요 | [souls/Developer.md](souls/Developer.md) |
| QA | Claude Code | 기준대로 만들었는지, 제대로 동작하는지 검사해요 | [souls/QA.md](souls/QA.md) |
| UT | Claude Code | 가상 사용자 10명이 되어 막히는 곳을 찾아요 | [souls/UT.md](souls/UT.md) |
| Critic | Claude Code | 디자인 원칙으로 시안을 판정해요 | [souls/Critic.md](souls/Critic.md) |
| Researcher | Claude Code | 출처가 보이는 조사 보고서를 써요 | [souls/Researcher.md](souls/Researcher.md) |
| Judge | Codex | 큰 결정에서 다른 모델의 눈으로 약점을 찾아요 | [souls/Judge.md](souls/Judge.md) |

## 폴더 안내

| 경로 | 내용 |
|---|---|
| `TEAM.md` | 팀 규칙: 일 나누기, 교차 검토, 위험한 일 묻기, 토큰 아끼기 |
| `souls/` | 봇마다의 역할 글. 설치하면 Orca 봇의 SOUL.md가 돼요 |
| `templates/` | 인계·검토·보고 양식과 내 소개 파일의 틀 |
| `personas/` | UT가 쓰는 가상 사용자 10명 |
| `setup/` | 설치 스크립트와 안내, 봇 명단, 봇 전용 스킬, 토큰 사용량 표(`usage.mjs`) |
| `work/`, `reviews/`, `DECISIONS.md` | 봇이 일하며 만드는 자리. 이 컴퓨터에만 남고 GitHub에 올라가지 않아요 |

공통 규칙은 [trevi-rules](https://github.com/jaechi-factory/trevi-rules)에 있고, 설치할 때 저절로 받아요.

## 라이선스

[MIT](LICENSE)예요. 함께 담거나 설치할 때 받는 다른 사람의 것은 [THIRD_PARTY.md](THIRD_PARTY.md)에 적었어요.
