export const TICKS_PER_SEC = 30;

export const BAL = {
  WAVE_COUNT: 8,
  WAVE_FIRST_SEC: 4,
  WAVE_INTERVAL_SEC: 13,
  TIMEOUT_SEC: 175,
  SPAWN_GAP_SEC: 0.8,
  SPAWN_JITTER: 0.15,
  WAVE_RAMP: 1.15,
  MAX_TOWER_LEVEL: 3,
  LEVEL_DMG_MUL: 1.7,
  MIN_DMG_RATIO: 0.2,
  WAVE_BONUS: 4,
  CLEAR_BONUS: 10,
};

export const BASE_STATS = {
  baseHp: 20,
  startGold: 100,
  goldGain: 1,
  emberGain: 1,
  towerCost: 1,
  globalDmg: 1,
  unlocked: { spark: true, mortar: false, frost: false, thunder: false },
  tower: {
    spark: { dmg: 1, rate: 1, range: 1 },
    mortar: { dmg: 1, rate: 1, range: 1 },
    frost: { dmg: 1, rate: 1, range: 1 },
    thunder: { dmg: 1, rate: 1, range: 1 },
  },
  spark: { multishot: 1, critChance: 0, critMul: 3 },
  mortar: { splash: 1, burn: 0 },
  frost: { slow: 0.4, slowSec: 2, vulnerable: 1 },
  thunder: { chain: 0, pierce: false },
};

export const TOWERS = {
  spark: { name: '火花台', cost: 50, dmg: 5, rate: 2.0, range: 110, attack: 'single' },
  mortar: { name: '灯籠砲', cost: 70, dmg: 22, rate: 0.5, range: 140, attack: 'splash', splashRadius: 50, burnSec: 3 },
  frost: { name: '霜鈴', cost: 40, dmg: 7, rate: 0.67, range: 100, attack: 'pulse' },
  thunder: { name: '雷杭', cost: 120, dmg: 80, rate: 0.33, range: 220, attack: 'chain', jumpRadius: 80, jumpFalloff: 0.6 },
};

// leak が 'defeat' の敵は、終点に着いた時点で拠点の HP に関係なく負け
export const ENEMIES = {
  basic: { name: 'こかげ', hp: 20, speed: 55, armor: 0, leak: 1, gold: 7, ember: 1, slowScale: 1 },
  fast: { name: 'はやかげ', hp: 12, speed: 95, armor: 0, leak: 1, gold: 5, ember: 1, slowScale: 1 },
  tank: { name: 'おもかげ', hp: 90, speed: 38, armor: 0, leak: 3, gold: 16, ember: 3, slowScale: 1 },
  swarm: { name: 'むれかげ', hp: 6, speed: 70, armor: 0, leak: 1, gold: 3, ember: 0.5, slowScale: 1 },
  armored: { name: 'よろいかげ', hp: 50, speed: 45, armor: 2, leak: 2, gold: 13, ember: 3, slowScale: 1 },
  boss: { name: 'ぬし', hp: 60, speed: 32, armor: 0, leak: 'defeat', gold: 78, ember: 8, slowScale: 0.5 },
};

const group = (type, count) => ({ type, count });

export const STAGES = [
  {
    name: 'ふもとの道',
    hpMul: 1.76,
    emberMul: 0.41,
    path: [
      { x: 0, y: 170 },
      { x: 600, y: 170 },
      { x: 600, y: 370 },
      { x: 260, y: 370 },
    ],
    slots: [
      { x: 150, y: 225 },
      { x: 300, y: 115 },
      { x: 420, y: 225 },
      { x: 545, y: 225 },
      { x: 655, y: 270 },
      { x: 500, y: 315 },
      { x: 380, y: 315 },
      { x: 380, y: 425 },
      { x: 545, y: 425 },
    ],
    waves: [
      [group('basic', 5)],
      [group('basic', 6)],
      [group('basic', 7)],
      [group('basic', 13)],
      [group('basic', 9), group('fast', 9)],
      [group('basic', 15), group('tank', 3)],
      [group('fast', 12), group('tank', 4)],
      [group('boss', 1), group('basic', 4)],
    ],
  },
  {
    name: '霧の沢',
    hpMul: 4.83,
    emberMul: 0.55,
    path: [
      { x: 0, y: 438 },
      { x: 250, y: 438 },
      { x: 250, y: 158 },
      { x: 550, y: 158 },
      { x: 550, y: 378 },
      { x: 620, y: 378 },
    ],
    slots: [
      { x: 120, y: 383 },
      { x: 195, y: 318 },
      { x: 305, y: 318 },
      { x: 195, y: 208 },
      { x: 330, y: 213 },
      { x: 470, y: 213 },
      { x: 495, y: 318 },
      { x: 605, y: 268 },
      { x: 400, y: 103 },
    ],
    waves: [
      [group('basic', 5)],
      [group('basic', 6)],
      [group('basic', 7)],
      [group('basic', 13)],
      [group('basic', 9), group('fast', 9), group('swarm', 18)],
      [group('basic', 15), group('tank', 3), group('swarm', 18)],
      [group('fast', 12), group('tank', 4), group('swarm', 18)],
      [group('boss', 1), group('basic', 4), group('swarm', 12)],
    ],
  },
  {
    name: '岩の回廊',
    hpMul: 5.55,
    emberMul: 0.61,
    path: [
      { x: 0, y: 163 },
      { x: 800, y: 163 },
      { x: 800, y: 323 },
      { x: 620, y: 323 },
    ],
    slots: [
      { x: 150, y: 218 },
      { x: 300, y: 218 },
      { x: 450, y: 218 },
      { x: 600, y: 218 },
      { x: 745, y: 218 },
      { x: 855, y: 243 },
      { x: 680, y: 268 },
      { x: 700, y: 378 },
    ],
    waves: [
      [group('basic', 5)],
      [group('basic', 6)],
      [group('basic', 1), group('armored', 3)],
      [group('basic', 7), group('armored', 6)],
      [group('basic', 9), group('fast', 9), group('swarm', 18)],
      [group('basic', 9), group('tank', 3), group('armored', 6)],
      [group('fast', 12), group('tank', 4), group('swarm', 18)],
      [group('boss', 1), group('basic', 4), group('armored', 3)],
    ],
  },
  {
    name: '風の尾根',
    hpMul: 10.49,
    emberMul: 1.1,
    path: [
      { x: 960, y: 418 },
      { x: 560, y: 418 },
      { x: 560, y: 218 },
      { x: 300, y: 218 },
      { x: 300, y: 68 },
      { x: 200, y: 68 },
    ],
    slots: [
      { x: 800, y: 363 },
      { x: 660, y: 363 },
      { x: 615, y: 288 },
      { x: 505, y: 278 },
      { x: 480, y: 163 },
      { x: 355, y: 148 },
      { x: 245, y: 148 },
      { x: 400, y: 273 },
      { x: 760, y: 473 },
    ],
    waves: [
      [group('basic', 5)],
      [group('basic', 6)],
      [group('basic', 1), group('armored', 3)],
      [group('basic', 6), group('tank', 1), group('armored', 6)],
      [group('fast', 9), group('swarm', 18)],
      [group('basic', 9), group('tank', 4), group('armored', 6)],
      [group('fast', 12), group('tank', 4), group('swarm', 18)],
      [group('boss', 1), group('basic', 4), group('armored', 3), group('swarm', 12)],
    ],
  },
  {
    name: '峠の頂',
    hpMul: 17.51,
    emberMul: 1.65,
    path: [
      { x: 0, y: 270 },
      { x: 240, y: 270 },
      { x: 240, y: 100 },
      { x: 480, y: 100 },
      { x: 480, y: 440 },
      { x: 620, y: 440 },
    ],
    slots: [
      { x: 110, y: 215 },
      { x: 110, y: 325 },
      { x: 185, y: 160 },
      { x: 295, y: 215 },
      { x: 360, y: 155 },
      { x: 425, y: 215 },
      { x: 535, y: 200 },
      { x: 425, y: 360 },
      { x: 535, y: 340 },
      { x: 590, y: 385 },
    ],
    waves: [
      [group('basic', 5)],
      [group('basic', 6)],
      [group('basic', 1), group('armored', 3)],
      [group('basic', 6), group('tank', 3), group('armored', 6)],
      [group('fast', 12), group('swarm', 18)],
      [group('tank', 6), group('armored', 6), group('swarm', 18)],
      [group('fast', 15), group('tank', 6), group('swarm', 18)],
      [group('boss', 2), group('basic', 4), group('armored', 3)],
    ],
  },
];

const COSTS = [6, 14, 30, 30, 70, 70, 130, 220];
const REQUIRED_NUMBERS = [[], [1], [2], [2], [3], [4], [5, 6], [7]];
const UNLOCK_COSTS = { m1: 8, f1: 18, t1: 40 };

// 行は [name, desc, stat, op, value] で、並び順が枝の中の番号
function branchUpgrades(branch, rows) {
  const prefix = branch[0];
  return rows.map(([name, desc, stat, op, value], i) => {
    const id = `${prefix}${i + 1}`;
    const requires = REQUIRED_NUMBERS[i].map((n) => `${prefix}${n}`);
    return { id, branch, name, desc, cost: UNLOCK_COSTS[id] ?? COSTS[i], requires, effect: { stat, op, value } };
  });
}

export const UPGRADES = [
  ...branchUpgrades('core', [
    ['太い薪', '拠点 HP +5', 'baseHp', 'add', 5],
    ['たくわえ', '開始時の薪 +40', 'startGold', 'add', 40],
    ['火の粉集め', '火の粉 ×1.25', 'emberGain', 'mul', 1.25],
    ['目利き', '薪の獲得 ×1.2', 'goldGain', 'mul', 1.2],
    ['石囲い', '拠点 HP +10', 'baseHp', 'add', 10],
    ['熟練の手', '塔の費用 ×0.85', 'towerCost', 'mul', 0.85],
    ['大きな袋', '火の粉 ×1.4', 'emberGain', 'mul', 1.4],
    ['不滅の炎', '全ての塔のダメージ ×1.3', 'globalDmg', 'mul', 1.3],
  ]),
  ...branchUpgrades('spark', [
    ['乾いた火口', '火花台ダメージ ×1.3', 'tower.spark.dmg', 'mul', 1.3],
    ['早打ち', '火花台の攻撃速度 ×1.25', 'tower.spark.rate', 'mul', 1.25],
    ['遠火', '火花台の射程 ×1.15', 'tower.spark.range', 'mul', 1.15],
    ['赤熱', '火花台ダメージ ×1.35', 'tower.spark.dmg', 'mul', 1.35],
    ['二連火花', '火花台が同時に 2 体を撃つ', 'spark.multishot', 'set', 2],
    ['連打', '火花台の攻撃速度 ×1.3', 'tower.spark.rate', 'mul', 1.3],
    ['爆ぜ火', '20% で会心（×3）', 'spark.critChance', 'set', 0.2],
    ['白炎', '火花台ダメージ ×1.5', 'tower.spark.dmg', 'mul', 1.5],
  ]),
  ...branchUpgrades('mortar', [
    ['灯籠砲', '灯籠砲を解放', 'unlocked.mortar', 'set', true],
    ['重い灯籠', '灯籠砲ダメージ ×1.3', 'tower.mortar.dmg', 'mul', 1.3],
    ['広がる火', '範囲 ×1.3', 'mortar.splash', 'mul', 1.3],
    ['手早い装填', '灯籠砲の攻撃速度 ×1.25', 'tower.mortar.rate', 'mul', 1.25],
    ['油増し', '灯籠砲ダメージ ×1.35', 'tower.mortar.dmg', 'mul', 1.35],
    ['残り火', '着弾ダメージの 30% を毎秒、3 秒', 'mortar.burn', 'set', 0.3],
    ['高い櫓', '灯籠砲の射程 ×1.2', 'tower.mortar.range', 'mul', 1.2],
    ['大灯籠', '灯籠砲ダメージ ×1.5', 'tower.mortar.dmg', 'mul', 1.5],
  ]),
  ...branchUpgrades('frost', [
    ['霜鈴', '霜鈴を解放', 'unlocked.frost', 'set', true],
    ['凍える音', '鈍足 40% → 50%', 'frost.slow', 'set', 0.5],
    ['澄んだ響き', '霜鈴の射程 ×1.2', 'tower.frost.range', 'mul', 1.2],
    ['氷の刃', '霜鈴ダメージ ×2', 'tower.frost.dmg', 'mul', 2],
    ['速い拍子', '霜鈴の攻撃速度 ×1.25', 'tower.frost.rate', 'mul', 1.25],
    ['凍傷', '冷えた敵は全てのダメージを ×1.2 で受ける', 'frost.vulnerable', 'set', 1.2],
    ['長い余韻', '鈍足の時間 +1 秒', 'frost.slowSec', 'add', 1],
    ['吹雪', '霜鈴ダメージ ×2.5', 'tower.frost.dmg', 'mul', 2.5],
  ]),
  ...branchUpgrades('thunder', [
    ['雷杭', '雷杭を解放', 'unlocked.thunder', 'set', true],
    ['太い杭', '雷杭ダメージ ×1.3', 'tower.thunder.dmg', 'mul', 1.3],
    ['枝分かれ', '連鎖 +1', 'thunder.chain', 'add', 1],
    ['帯電', '雷杭の攻撃速度 ×1.25', 'tower.thunder.rate', 'mul', 1.25],
    ['貫く雷', 'armor を無視', 'thunder.pierce', 'set', true],
    ['轟き', '雷杭ダメージ ×1.4', 'tower.thunder.dmg', 'mul', 1.4],
    ['嵐', '連鎖 +2', 'thunder.chain', 'add', 2],
    ['天の槌', '雷杭ダメージ ×1.6', 'tower.thunder.dmg', 'mul', 1.6],
  ]),
];
