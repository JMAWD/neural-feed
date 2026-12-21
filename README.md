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
- **Runs on your PC**: open-weight models with their sizes. Each one gets a live badge for the computer you're on: fits fully on the GPU, runs with CPU offload, or too big.
- **Your rig**: shows what the browser can detect about this computer (GPU model, VRAM looked up from the model, CPU threads, OS) and lets you save named rigs, with sliders for system RAM (8 to 96 GB) and VRAM. Browsers hide exact RAM and VRAM, so the sliders fill the gap. The shared rig list also tells the daily briefing which machines to write local-model tips for.
- **Quick hits**: one-line items for everything that did not get a full write-up, so nothing is missed.
- **SIM**: AGENT//SIM, below.
- **Archive**: every past edition.

Phone and desktop layouts, keyboard accessible, and every animation turns off under `prefers-reduced-motion`.

## AGENT//SIM

You are the orchestrator. Five missions, each built around one reason to use (or not use) a team.

1. **Make your call.** Before running anything, pick one agent or a team, and the reason why. You score for the right setup and the right reason (YOUR CALLS x/10).
2. **Set up the team.** Four switches that mirror real agent setup: the brief says what just happened, the brief says when it's done, each agent sees only its own context, and a separate inspector checks the work. Turn one off and the team fails in the way real teams fail.
3. **Run it twice and compare.** Then the debrief shows **Do this for real**: the same pattern as a real setup (a subagent file, a reviewer, git worktrees, or one well-briefed agent), plus a rule of thumb for when a team pays off.

Mission 05, **Tangled line**, is the one where the team loses: every step depends on the last, so hand-offs only add cost and lose detail.

Under the hood: write one program for a small liquid plant (valve, pipes, carts), then run it twice: with one **solo** agent doing every step, and with a **team** of specialist agents (valve, pipe, cart, dump, inspector). Compare time, tokens and mistakes.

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
rig.js              hardware detection and model fit (unit tested)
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
npm run test:unit                      # engine rules, rig detection and fit (Node 20+)
pip install playwright && python -m playwright install chromium
python3 tests/e2e.py chromium          # app: feed, learn, archive, layouts, XSS, malformed data, offline
python3 tests/e2e_sim.py chromium      # game: missions, objectives, runs, focus, storage, performance
npm install --no-save axe-core@4 && python3 tests/a11y.py   # WCAG A/AA scan of every tab
```

GitHub Actions runs all of this on every push and pull request. Chromium is the required gate; Firefox and WebKit also run, as informational jobs.


## Skins

The gear button in the header opens Settings, where you pick a skin. The choice is saved on that device and TV mode follows it.

- **Neural** (default): the cyberpunk look, cyan and magenta on black.
- **BTH Campus**: light, like bth.se. White cards on warm white, petrol blue, gold links.
- **BTH Harbour**: petrol and gold everywhere. Calm on a big TV.

Every colour in the app is a named CSS variable (`--k<hex>`), so a skin is a colour map plus a small layer that turns off the cyberpunk effects. `bth-seal-white.svg` in this repo is a plain placeholder. The real BTH seal is BTH's trademark, so it is not included: replace the file with the official white seal once BTH has approved its use.

## TV mode

Press **▶ TV** in the header (or open the app with `#tv` at the end of the link) to turn it into a full-screen news wall for a big screen, like a corridor TV at a university.

- The channel picker moves into a slim rail on the left. Tick the channels you want on air; the choice is remembered on that screen.
- One story at a time fills the screen: headline, summary, key points, and a QR code to the source so people can read more on their phone.
- Stories rotate on a timer (AUTO scales with story length, or 10 s / 20 s), with a progress bar, an up-next list, a clock and a Quick hits ticker along the bottom.
- It always plays the newest edition and switches by itself when the next morning's edition lands.
- Keys: ← → to step, Space to pause, Esc to leave. FULL SCREEN hides the browser chrome.
