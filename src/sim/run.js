import { BAL, ENEMIES, STAGES, TICKS_PER_SEC, TOWERS } from './data.js';
import { createRng } from './rng.js';

const GOLD_PRECISION = 1e6;

export function createRun(stageIndex, stats, seed) {
  const stage = STAGES[stageIndex];
  return {
    tick: 0,
    time: 0,
    stageIndex,
    gold: stats.startGold,
    baseHp: stats.baseHp,
    baseHpMax: stats.baseHp,
    wave: 0,
    waveCount: stage.waves.length,
    enemies: [],
    towers: stage.slots.map(() => null),
    events: [],
    embers: 0,
    kills: 0,
    over: false,
    result: null,
    stats: structuredClone(stats),
    rng: createRng(seed),
    emberSum: 0,
    nextEnemyId: 1,
    spawns: [],
    // 波ごとの、倒されずに残っている（未出現を含む）敵の数。漏れた敵は減らさない
    waveRemaining: stage.waves.map((groups) => groups.reduce((sum, g) => sum + g.count, 0)),
    wavesCleared: 0,
  };
}

export function step(run) {
  if (run.over) return;
  run.events = [];
  run.tick += 1;
  run.time = run.tick / TICKS_PER_SEC;
  startWaveIfDue(run);
  spawnDueEnemies(run);
  moveEnemies(run);
  burnEnemies(run);
  fireTowers(run);
  checkEnd(run);
}

export function buildCost(run, towerType) {
  return Math.ceil(TOWERS[towerType].cost * run.stats.towerCost);
}

export function build(run, slotIndex, towerType) {
  if (run.over || !isSlot(run, slotIndex) || run.towers[slotIndex]) return false;
  if (!Object.hasOwn(TOWERS, towerType) || !run.stats.unlocked[towerType]) return false;
  const cost = buildCost(run, towerType);
  if (run.gold < cost) return false;
  run.gold -= cost;
  run.towers[slotIndex] = { type: towerType, level: 1, cooldown: 0 };
  return true;
}

export function levelUpCost(run, slotIndex) {
  const tower = isSlot(run, slotIndex) ? run.towers[slotIndex] : null;
  if (!tower || tower.level >= BAL.MAX_TOWER_LEVEL) return null;
  return buildCost(run, tower.type) * tower.level;
}

export function levelUp(run, slotIndex) {
  const cost = levelUpCost(run, slotIndex);
  if (run.over || cost === null || run.gold < cost) return false;
  run.gold -= cost;
  run.towers[slotIndex].level += 1;
  return true;
}

// 画面に出す値。ダメージには全ての塔にかかる倍率も含める
export function towerInfo(run, towerType, level) {
  const { dmg, rate, range } = towerPower(run, towerType, level);
  return { dmg: dmg * run.stats.globalDmg, rate, range };
}

// globalDmg は damageEnemy で掛けるので含めない
function towerPower(run, towerType, level) {
  const base = TOWERS[towerType];
  const mul = run.stats.tower[towerType];
  return {
    dmg: base.dmg * mul.dmg * BAL.LEVEL_DMG_MUL ** (level - 1),
    rate: base.rate * mul.rate,
    range: base.range * mul.range,
  };
}

function isSlot(run, slotIndex) {
  return Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < run.towers.length;
}

// 全部の波が出たあとは null
export function nextWaveSec(run) {
  if (run.wave >= run.waveCount) return null;
  return BAL.WAVE_FIRST_SEC + BAL.WAVE_INTERVAL_SEC * run.wave;
}

function startWaveIfDue(run) {
  const startSec = nextWaveSec(run);
  if (startSec === null || run.tick < startSec * TICKS_PER_SEC) return;
  const groups = STAGES[run.stageIndex].waves[run.wave];
  run.wave += 1;
  const queue = groups.flatMap((g) => new Array(g.count).fill(g.type));
  run.spawns.push({ wave: run.wave, queue, nextTick: run.tick });
  addEmbers(run, BAL.WAVE_BONUS * STAGES[run.stageIndex].emberMul);
  run.events.push({ t: 'wave', n: run.wave });
}

function spawnDueEnemies(run) {
  for (const spawn of run.spawns) {
    if (spawn.queue.length === 0 || run.tick < spawn.nextTick) continue;
    spawnEnemy(run, spawn.queue.shift(), spawn.wave);
    const jitter = 1 + BAL.SPAWN_JITTER * (run.rng() * 2 - 1);
    spawn.nextTick += BAL.SPAWN_GAP_SEC * TICKS_PER_SEC * jitter;
  }
  run.spawns = run.spawns.filter((spawn) => spawn.queue.length > 0);
}

function spawnEnemy(run, type, wave) {
  const stage = STAGES[run.stageIndex];
  const scale = stage.hpMul * BAL.WAVE_RAMP ** (wave - 1);
  const hp = ENEMIES[type].hp * scale;
  run.enemies.push({
    id: run.nextEnemyId++,
    type,
    wave,
    x: stage.path[0].x,
    y: stage.path[0].y,
    hp,
    hpMax: hp,
    armor: ENEMIES[type].armor * scale,
    slowUntil: 0,
    slowAmount: 0,
    burnUntil: 0,
    burnDps: 0,
    progress: 0,
  });
}

function moveEnemies(run) {
  const { path } = STAGES[run.stageIndex];
  run.enemies = run.enemies.filter((enemy) => {
    const speed = ENEMIES[enemy.type].speed * (isSlowed(run, enemy) ? 1 - enemy.slowAmount : 1);
    enemy.progress += speed / TICKS_PER_SEC;
    const point = pointOnPath(path, enemy.progress);
    if (point) {
      enemy.x = point.x;
      enemy.y = point.y;
      return true;
    }
    const { leak: typeLeak } = ENEMIES[enemy.type];
    const leak = typeLeak === 'defeat' ? Math.max(run.baseHp, 0) : typeLeak;
    run.baseHp -= leak;
    run.events.push({ t: 'leak', dmg: leak });
    return false;
  });
}

function pointOnPath(path, distance) {
  let rest = distance;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (rest < length) {
      const ratio = rest / length;
      return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
    }
    rest -= length;
  }
  return null;
}

// slowUntil と burnUntil は tick
export function isSlowed(run, enemy) {
  return run.tick <= enemy.slowUntil;
}

function burnEnemies(run) {
  for (const enemy of [...run.enemies]) {
    if (run.tick > enemy.burnUntil) continue;
    // 毎 tick の hit イベントはダメージ表示を埋め尽くすので出さない
    damageEnemy(run, enemy, enemy.burnDps / TICKS_PER_SEC, { ignoreArmor: true, silent: true });
  }
}

const ATTACKS = {
  single(run, slotIndex, tower, targets, damage) {
    const { multishot, critChance, critMul } = run.stats[tower.type];
    for (const enemy of targets.slice(0, multishot)) {
      const crit = critChance > 0 && run.rng() < critChance;
      run.events.push({ t: 'shot', from: slotIndex, to: { x: enemy.x, y: enemy.y }, tower: tower.type });
      damageEnemy(run, enemy, crit ? damage * critMul : damage, { crit });
    }
  },

  splash(run, slotIndex, tower, targets, damage) {
    const { splashRadius, burnSec } = TOWERS[tower.type];
    const { splash, burn } = run.stats[tower.type];
    const { x, y } = targets[0];
    const r = splashRadius * splash;
    run.events.push({ t: 'shot', from: slotIndex, to: { x, y }, tower: tower.type });
    run.events.push({ t: 'splash', x, y, r });
    for (const enemy of run.enemies.filter((e) => Math.hypot(e.x - x, e.y - y) <= r)) {
      if (burn > 0) {
        if (run.tick > enemy.burnUntil) enemy.burnDps = damage * burn;
        enemy.burnUntil = run.tick + burnSec * TICKS_PER_SEC;
      }
      damageEnemy(run, enemy, damage);
    }
  },

  pulse(run, slotIndex, tower, targets, damage) {
    const { slow, slowSec } = run.stats[tower.type];
    run.events.push({ t: 'pulse', slot: slotIndex, r: towerPower(run, tower.type, tower.level).range });
    for (const enemy of targets) {
      // この一撃には鈍足のダメージ倍率を乗せないので、ダメージが先
      damageEnemy(run, enemy, damage);
      enemy.slowAmount = slow * ENEMIES[enemy.type].slowScale;
      enemy.slowUntil = run.tick + Math.round(slowSec * TICKS_PER_SEC);
    }
  },

  chain(run, slotIndex, tower, targets, damage) {
    const { jumpRadius, jumpFalloff } = TOWERS[tower.type];
    const { chain, pierce } = run.stats[tower.type];
    const slot = STAGES[run.stageIndex].slots[slotIndex];
    const points = [{ x: slot.x, y: slot.y }];
    const struck = new Set();
    let enemy = targets[0];
    let dealt = damage;
    for (let jumps = 0; enemy && jumps <= chain; jumps++) {
      points.push({ x: enemy.x, y: enemy.y });
      struck.add(enemy);
      damageEnemy(run, enemy, dealt, { ignoreArmor: pierce });
      dealt *= jumpFalloff;
      enemy = nearestUnstruck(run, enemy, jumpRadius, struck);
    }
    run.events.push({ t: 'chain', points });
  },
};

// 同じ距離なら配列で先の敵
function nearestUnstruck(run, from, radius, struck) {
  let nearest = null;
  let best = radius;
  for (const enemy of run.enemies) {
    if (struck.has(enemy)) continue;
    const distance = Math.hypot(enemy.x - from.x, enemy.y - from.y);
    if (distance > radius || (nearest && distance >= best)) continue;
    nearest = enemy;
    best = distance;
  }
  return nearest;
}

function fireTowers(run) {
  run.towers.forEach((tower, slotIndex) => {
    if (!tower) return;
    tower.cooldown -= 1;
    if (tower.cooldown > 0) return;
    const targets = enemiesInRange(run, slotIndex, tower);
    if (targets.length === 0) {
      tower.cooldown = 0;
      return;
    }
    const { dmg, rate } = towerPower(run, tower.type, tower.level);
    ATTACKS[TOWERS[tower.type].attack](run, slotIndex, tower, targets, dmg);
    tower.cooldown += TICKS_PER_SEC / rate;
  });
}

// 先へ進んだ順。同じなら id が小さい順
function enemiesInRange(run, slotIndex, tower) {
  const slot = STAGES[run.stageIndex].slots[slotIndex];
  const { range } = towerPower(run, tower.type, tower.level);
  return run.enemies
    .filter((enemy) => Math.hypot(enemy.x - slot.x, enemy.y - slot.y) <= range)
    .sort((a, b) => b.progress - a.progress || a.id - b.id);
}

// 全ての塔のダメージはここを通す
function damageEnemy(run, enemy, damage, { crit = false, ignoreArmor = false, silent = false } = {}) {
  const raw = damage * run.stats.globalDmg;
  const armored = ignoreArmor ? raw : Math.max(raw * BAL.MIN_DMG_RATIO, raw - enemy.armor);
  const dealt = isSlowed(run, enemy) ? armored * run.stats.frost.vulnerable : armored;
  enemy.hp -= dealt;
  if (!silent) run.events.push({ t: 'hit', x: enemy.x, y: enemy.y, dmg: dealt, crit });
  if (enemy.hp <= 0) kill(run, enemy);
}

function kill(run, enemy) {
  const stage = STAGES[run.stageIndex];
  const gold = ENEMIES[enemy.type].gold * run.stats.goldGain;
  const embers = ENEMIES[enemy.type].ember * stage.emberMul;
  run.enemies = run.enemies.filter((other) => other !== enemy);
  // 倍率の小数の誤差がたまると、費用ちょうどの建設が失敗する
  run.gold = Math.round((run.gold + gold) * GOLD_PRECISION) / GOLD_PRECISION;
  run.kills += 1;
  addEmbers(run, embers);
  run.events.push({ t: 'kill', x: enemy.x, y: enemy.y, type: enemy.type, gold, embers });
  run.waveRemaining[enemy.wave - 1] -= 1;
  if (run.waveRemaining[enemy.wave - 1] === 0) {
    run.wavesCleared += 1;
  }
}

function addEmbers(run, amount) {
  run.emberSum += amount;
  run.embers = Math.ceil(run.emberSum);
}

function checkEnd(run) {
  const allGone = run.wave === run.waveCount && run.spawns.length === 0 && run.enemies.length === 0;
  let reason = null;
  if (run.baseHp <= 0) reason = 'defeat';
  else if (allGone) reason = 'victory';
  else if (run.tick >= BAL.TIMEOUT_SEC * TICKS_PER_SEC) reason = 'timeout';
  if (!reason) return;
  run.over = true;
  run.result = {
    stageIndex: run.stageIndex,
    victory: reason === 'victory',
    wavesCleared: run.wavesCleared,
    waveReached: run.wave,
    kills: run.kills,
    embers: run.embers,
    timeSec: run.time,
    reason,
  };
}
