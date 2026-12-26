import { BAL, BASE_STATS, STAGES, TICKS_PER_SEC, UPGRADES } from './data.js';

export function newSave() {
  return {
    version: 1,
    embers: 0,
    purchased: [],
    unlockedStage: 0,
    bestWave: STAGES.map(() => 0),
    runs: 0,
    cleared: false,
    playTicks: 0,
  };
}

const COUNT_FIELDS = ['embers', 'runs', 'playTicks'];
const isCount = (value) => Number.isInteger(value) && value >= 0;

export function restoreSave(stored) {
  const save = newSave();
  if (stored?.version !== save.version) return null;

  for (const field of COUNT_FIELDS) {
    if (isCount(stored[field])) save[field] = stored[field];
  }
  if (Array.isArray(stored.purchased)) {
    save.purchased = [...new Set(stored.purchased)].filter((id) => UPGRADES.some((u) => u.id === id));
  }
  if (isCount(stored.unlockedStage) && stored.unlockedStage < STAGES.length) save.unlockedStage = stored.unlockedStage;
  const { bestWave } = stored;
  const isWave = (wave) => isCount(wave) && wave <= BAL.WAVE_COUNT;
  if (Array.isArray(bestWave) && bestWave.length === STAGES.length && bestWave.every(isWave)) save.bestWave = [...bestWave];
  // 先が開いていないのにクリア済みだと初回クリアにならず、次のステージが開かない
  if (typeof stored.cleared === 'boolean') save.cleared = stored.cleared && save.unlockedStage === STAGES.length - 1;
  return save;
}

const EFFECT_OPS = {
  add: (current, value) => current + value,
  mul: (current, value) => current * value,
  set: (_, value) => value,
};

export function lastOpenStage(save) {
  return Math.min(save.unlockedStage, STAGES.length - 1);
}

// 最後のステージは先が開かないので cleared で判定する
export function isStageCleared(save, index) {
  return index < save.unlockedStage || (save.cleared && index === STAGES.length - 1);
}

export function computeStats(purchased) {
  const stats = structuredClone(BASE_STATS);
  for (const upgrade of UPGRADES) {
    if (!purchased.includes(upgrade.id)) continue;
    const { stat, op, value } = upgrade.effect;
    const keys = stat.split('.');
    const last = keys.pop();
    const target = keys.reduce((node, key) => node[key], stats);
    target[last] = EFFECT_OPS[op](target[last], value);
  }
  return stats;
}

export function availableUpgrades(save) {
  return UPGRADES.filter(
    (u) => !save.purchased.includes(u.id) && u.requires.every((id) => save.purchased.includes(id)),
  );
}

export function canBuy(save, id) {
  return availableUpgrades(save).some((u) => u.id === id && u.cost <= save.embers);
}

export function buy(save, id) {
  if (!canBuy(save, id)) return false;
  save.embers -= UPGRADES.find((u) => u.id === id).cost;
  save.purchased.push(id);
  return true;
}

export function applyRunResult(save, result) {
  const { stageIndex, victory, waveReached, embers, timeSec } = result;
  const firstClear = victory && stageIndex === save.unlockedStage && !save.cleared;
  const clearBonus = firstClear ? BAL.CLEAR_BONUS * STAGES[stageIndex].emberMul : 0;
  const gained = Math.ceil((embers + clearBonus) * computeStats(save.purchased).emberGain);
  save.embers += gained;

  if (firstClear) {
    if (stageIndex === STAGES.length - 1) save.cleared = true;
    else save.unlockedStage += 1;
  }
  const newBest = waveReached > save.bestWave[stageIndex];
  if (newBest) save.bestWave[stageIndex] = waveReached;
  save.runs += 1;
  save.playTicks += Math.round(timeSec * TICKS_PER_SEC);

  let pity = 0;
  const available = availableUpgrades(save);
  if (available.length > 0 && !available.some((u) => u.cost <= save.embers)) {
    pity = Math.min(...available.map((u) => u.cost)) - save.embers;
    save.embers += pity;
  }
  return { gained, pity, firstClear, newBest };
}
