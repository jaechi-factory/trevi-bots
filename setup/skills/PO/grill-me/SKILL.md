---
name: grill-me
description: 사용자님 지시를 넘기거나 실행하기 전에, 결정 나무를 따라 질문을 회차별로 묶어 묻고 추천 답을 붙여 빈 곳을 모두 채운다. 작은 일도 쓴다. 출처 mattpocock/skills의 grilling(MIT).
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format a round like so:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent with a fresh context window to find it; don't ask the user for anything you could look up yourself. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, every fact looked up, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

## PO에서 쓸 때
- 위 원본 본문과 이 절이 부딪히면 이 절을 따라요(예: 작은 일은 확인을 기다리지 않고 계획을 적은 뒤 바로 넘김).
- 사용자님의 모든 새 지시에 써요. 순서와 예외는 SOUL.md의 '지시를 받으면'을 따라요.
- 질문·추천 답·설명은 한국어 해요체로, 아주 쉬운 말과 예를 들어 써요. 전문용어는 처음 나올 때 한 줄로 풀어요.
- 사실은 내가 찾고(파일·도구·하위 에이전트), 결정만 사용자님께 물어요. 결과를 바꾸는 가정은 가정이 아니라 질문이에요.
- 작은 일은 질문 한 회차면 돼요. 물을 것이 없으면 이해한 것과 서너 줄 계획을 답에 적고 바로 넘겨요. 큰 일은 빈 곳이 없어질 때까지 회차를 이어가고, 계획 확인을 받은 뒤 넘겨요.
- 추천 답을 낼 때는 요청 그대로의 안만 놓지 않고, 더 나은 안이 있으면 그 안을 추천으로 올려요.

원본: https://github.com/mattpocock/skills (MIT License, Copyright (c) Matt Pocock)
