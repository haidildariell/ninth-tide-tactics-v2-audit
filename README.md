# The Ninth Tide — Reef Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/haidildariell/ninth-tide-tactics-v2-audit/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/haidildariell/ninth-tide-tactics-v2-audit/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

A turn-based tactics game on a living reef. Five heroes — a Tidecaller, a
Shellguard, a Harpooner, a Storm Diver and a Pearl Mender, each with two
abilities — fight snap crabs, volt eels, spine urchins, storm gulls and the
Ninth Leviathan across three missions. The twist is the sea itself: every
third round the tide floods all low sand for heavy damage, and the flood is
forecast from the first turn — striped warning tiles, a big tide gauge, and
a red alert on the round it lands. Hold the high reef, read the damage
forecast before every strike, and finish the fight before the water does.

## How to play

- **Mouse:** click blue tiles to move, click a red-framed foe to attack,
  hover any unit for the damage / hit% / counter forecast.
- **Keyboard:** arrow keys move the cursor, Enter confirms, `1` / `2` pick
  an ability, Space ends the turn, Esc cancels.
- Turn order is by speed — fastest first, shown in the top bar.
- Terrain matters: seagrass hides you (-15% to be hit), coral rock and high
  reef add defence, shallows slow movement, reef walls block everyone
  except storm gulls, and low sand drowns when the tide comes in.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

No build step, no dependencies, no network requests — plain ES modules and
canvas, drawn entirely in code. `node main.ts` hands the entry in
(`MAKEFUN_OUTPUT_DIR=out node main.ts` outside the grader).

## Layout

- `game/index.html` — page shell
- `game/src/data.js` — heroes, bestiary, missions, terrain
- `game/src/engine.js` — turns, movement, forecast, tide, enemy AI
- `game/src/render.js` — board, units, highlights, panels, screens
- `game/src/main.js` — input, loop, sound, screenshot staging
- `screenshots/` + `shots.json` — entry screenshots (`?shot=start|play|end&seed=1`)

MIT licensed — see `LICENSE`.
