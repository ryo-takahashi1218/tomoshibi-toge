import { applyRunResult, availableUpgrades, buy, canBuy, computeStats, lastOpenStage, newSave } from './meta.js';
import { build, buildCost, createRun, levelUp, levelUpCost, step } from './run.js';

const TOWER_ORDER = ['spark', 'mortar', 'frost', 'thunder'];
const DEFAULT_MAX_RUNS = 200;
const RUN_SEED_STRIDE = 1000;
const MENU_SEC_PER_RUN = 20;

export function playTick(run, stats) {
  const types = TOWER_ORDER.filter((type) => stats.unlocked[type]);
  for (;;) {
    const empty = run.towers.indexOf(null);
    if (empty >= 0) {
      const built = run.towers.filter(Boolean).length;
      const type = types[built % types.length];
      if (run.gold < buildCost(run, type) || !build(run, empty, type)) return;
    } else {
      const slot = lowestLevelSlot(run);
      if (slot === null || !levelUp(run, slot)) return;
    }
  }
}

function lowestLevelSlot(run) {
  let lowest = null;
  run.towers.forEach((tower, i) => {
    if (levelUpCost(run, i) === null) return;
    if (lowest === null || tower.level < run.towers[lowest].level) lowest = i;
  });
  return lowest;
}

export function buyCheapest(save) {
  const bought = [];
  for (;;) {
    const next = availableUpgrades(save)
      .filter((u) => canBuy(save, u.id))
      .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id))[0];
    if (!next) return bought;
    buy(save, next.id);
    bought.push(next.id);
  }
}

export function playRun(stageIndex, stats, seed) {
  const run = createRun(stageIndex, stats, seed);
  while (!run.over) {
    playTick(run, stats);
    step(run);
  }
  return run.result;
}

export function playthrough(seed, { maxRuns = DEFAULT_MAX_RUNS, stopAfterStage, save = newSave(), firstRunIndex = 0 } = {}) {
  const runs = [];
  while (!save.cleared && runs.length < maxRuns) {
    const stage = lastOpenStage(save);
    const result = playRun(stage, computeStats(save.purchased), seed * RUN_SEED_STRIDE + firstRunIndex + runs.length);
    const { victory, wavesCleared, waveReached, timeSec } = result;
    const { gained, pity } = applyRunResult(save, result);
    const affordableAfterRun = availableUpgrades(save).filter((u) => canBuy(save, u.id)).length;
    const bought = buyCheapest(save);
    runs.push({ stage, victory, wavesCleared, waveReached, timeSec, gained, pity, bought, affordableAfterRun, embersLeft: save.embers });
    if (victory && stage === stopAfterStage) break;
  }
  const totalRunSec = runs.reduce((sum, r) => sum + r.timeSec, 0);
  return { cleared: save.cleared, runs, totalRunSec, totalSec: totalRunSec + MENU_SEC_PER_RUN * runs.length };
}
