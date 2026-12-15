# NEURAL//FEED

A daily AI briefing app with a cyberpunk HUD, and **AGENT//SIM**, a small game that teaches when multi-agent work actually pays off.

Built by John Mawdsley together with Claude, as part of an AI-assisted building portfolio.

![tests](https://github.com/JMAWD/neural-feed/actions/workflows/tests.yml/badge.svg)

## Demo

[![Watch the 85 second demo](docs/demo-poster.jpg)](docs/demo.mp4)

[Watch the demo (MP4, 1440p, 85 s)](docs/demo.mp4). Real app footage of the 15 Dec 2026 edition: the feed, the rig check, local model fit, and AGENT//SIM solo vs team.

## What it does

- **Feed**: every morning a scheduled Claude agent researches new AI models, tools, practical tips and multi-agent techniques, writes a briefing, and stores it as a new edition. The app shows the newest edition as channels you open and close (Top 3, Models, Tools, Tips, Try this), each item with its sources.
- **Learn**: a seven-lesson path on multi-agent work (orchestrators and subagents, parallel agents in git worktrees, review and verification agents, skills and MCP, agents on a Jira backlog, scheduled agents, measuring cost and quality). A new lesson unlocks on Mondays and Thursdays. Progress is saved per person.
- **SIM**: AGENT//SIM, below.
- **Archive**: every past edition.

Phone and desktop layouts, keyboard accessible, and every animation turns off under `prefers-reduced-motion`.

## AGENT//SIM

You are the orchestrator. Write one program for a small liquid plant (valve, pipes, carts), then run it twice: with one **solo** agent doing every step, and with a **team** of specialist agents (valve, pipe, cart, dump, inspector). Compare time, tokens and mistakes.

The rules model real trade-offs:

| In the game | In real multi-agent work |
|---|---|
| Ring around a drone | The agent's context window. Past 14 actions it starts dropping steps. |
| Pink BRIEF packet between drones | A hand-off. Costs time and tokens every time. |
| Tokens per step grow for the solo agent | Re-reading a growing history on every step. |
| Inspector | A review agent with fresh eyes. |

| Mission | Real-world analogy | Winner | Lesson |
|---|---|---|---|
| Short job | Fixing one small bug | Solo | Don't split small, bounded tasks. |
| Long plant | A big multi-file refactor | Team | Split long jobs so no agent holds everything. |
| Twin lines | Two features in separate files | Team (faster) | Parallel agents pay off when work truly splits. |
| Hidden leak | A subtle bug in your own code | Team | A separate reviewer catches what the builder misses. |

## How it runs

The app is a single page published as a Claude artifact. It reads editions from the artifact's document database through `window.claude.use('db')`, and stores lesson progress in each viewer's private space. Outside Claude, the page shows a sign-in message; the tests replace the database with a mock.

```
index.html          app shell, feed, learn, archive, styles
game.js             AGENT//SIM, built from src/
src/a_head.js       levels and constants
src/b_engine.js     deterministic simulation (unit tested)
src/c_stage.js      canvas renderer: plant, liquid, drones
src/d_ui.js         mission panel, program builder, results
tests/              unit, browser, game and accessibility tests
```

After editing anything in `src/`, run `npm run build`. CI fails if `game.js` is out of date.

## Tests

```bash
npm run test:unit                      # engine rules (Node 20+)
pip install playwright && python -m playwright install chromium
python3 tests/e2e.py chromium          # app: feed, learn, archive, layouts, XSS, malformed data, offline
python3 tests/e2e_sim.py chromium      # game: missions, objectives, runs, focus, storage, performance
npm install --no-save axe-core@4 && python3 tests/a11y.py   # WCAG A/AA scan of every tab
```

GitHub Actions runs all of this on every push and pull request. Chromium is the required gate; Firefox and WebKit also run, as informational jobs.
