import { ENEMIES, STAGES } from '../sim/data.js';
import { createRng } from '../sim/rng.js';
import { isSlowed } from '../sim/run.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './view.js';

const TAU = Math.PI * 2;
const ROAD_WIDTH = 34;
const ROAD_EDGE_WIDTH = 3;
const SLOT_RADIUS = 20;
const FOCUS_RING = { gap: 12, width: 4, color: '#ffd27a', blur: 16 };
export const FOCUS_OUTER_RADIUS = SLOT_RADIUS + FOCUS_RING.gap + FOCUS_RING.width / 2;
const TOWER_SIZE = 16;
const HP_BAR_HEIGHT = 4;
const BOSS_BAR = { width: 360, height: 10, top: 34, portraitMargin: 40 };
const STAR_SEED = 7;
const STAR_COUNT = 90;
const MIN_FLAME_SCALE = 0.45;
const MAX_EFFECTS = 500;
const MAX_DAMAGE_NUMBERS = 40;
const SPARKS_PER_KILL = 8;
const SPARK_SPEED = 80;
const DAMAGE_RISE_SPEED = 30;
const EFFECT_SEC = { shot: 0.1, splash: 0.35, pulse: 0.4, chain: 0.15, hit: 0.6, spark: 0.4, leak: 0.3, wave: 1 };

const TOWER_LOOKS = {
  spark: { shape: 'diamond', color: '#ff9a3c' },
  mortar: { shape: 'circle', color: '#e0483c', cross: true },
  frost: { shape: 'hexagon', color: '#7fd8ff' },
  thunder: { shape: 'triangle', color: '#ffe14a' },
};
const ENEMY_LOOKS = {
  basic: { shape: 'circle', size: 10, color: '#9b8ac4' },
  fast: { shape: 'triangle', size: 11, color: '#dcbcff' },
  tank: { shape: 'square', size: 13, color: '#6a52a3' },
  swarm: { shape: 'circle', size: 5, color: '#b8a8e0' },
  armored: { shape: 'hexagon', size: 13, color: '#7f68b0', edge: '#b9bfca' },
  boss: { shape: 'diamond', size: 24, color: '#c83c8c' },
};
const SLOWED_EDGE = '#7fd8ff';

const POLYGON_SIDES = { triangle: 3, diamond: 4, hexagon: 6 };

const starRng = createRng(STAR_SEED);
const STARS = Array.from({ length: STAR_COUNT }, () => ({
  x: starRng(), y: starRng(), radius: 0.5 + starRng(), alpha: 0.2 + starRng() * 0.5,
}));

// main.js が画面の向きに合わせて canvas の大きさを入れ替える
const isPortrait = (ctx) => ctx.canvas.height > ctx.canvas.width;

function applyView(ctx) {
  if (isPortrait(ctx)) ctx.setTransform(0, 1, -1, 0, LOGICAL_HEIGHT, 0);
  else ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function inScreenSpace(ctx, draw) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  draw();
  ctx.restore();
}

// 論理座標の位置に移り、回転を打ち消して、原点を中心に描く
function upright(ctx, x, y, draw) {
  ctx.save();
  ctx.translate(x, y);
  if (isPortrait(ctx)) ctx.rotate(-Math.PI / 2);
  draw();
  ctx.restore();
}

function traceShape(ctx, shape, x, y, size) {
  ctx.beginPath();
  if (shape === 'square') {
    ctx.rect(x - size, y - size, size * 2, size * 2);
  } else if (POLYGON_SIDES[shape]) {
    const sides = POLYGON_SIDES[shape];
    for (let i = 0; i < sides; i++) {
      const angle = -Math.PI / 2 + (TAU * i) / sides;
      ctx.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
    }
    ctx.closePath();
  } else {
    ctx.arc(x, y, size, 0, TAU);
  }
}

function fillShape(ctx, shape, x, y, size, color) {
  traceShape(ctx, shape, x, y, size);
  ctx.fillStyle = color;
  ctx.fill();
}

function withGlow(ctx, color, blur, draw) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  draw();
  ctx.shadowBlur = 0;
}

function strokeLine(ctx, points, color, width) {
  ctx.beginPath();
  for (const { x, y } of points) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function strokeRing(ctx, x, y, radius, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawSky(ctx) {
  const { width, height } = ctx.canvas;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#070a18');
  sky.addColorStop(1, '#161b36');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  for (const star of STARS) {
    fillShape(ctx, 'circle', star.x * width, star.y * height, star.radius, `rgba(232, 228, 218, ${star.alpha})`);
  }
}

function drawRoad(ctx, path) {
  ctx.lineJoin = 'round';
  strokeLine(ctx, path, '#55608c', ROAD_WIDTH + ROAD_EDGE_WIDTH * 2);
  strokeLine(ctx, path, '#262c4a', ROAD_WIDTH);
}

function drawBonfire(ctx, { x, y }, hpRatio, time) {
  const flicker = 1 + 0.07 * Math.sin(time * 9) + 0.05 * Math.sin(time * 23);
  const scale = (MIN_FLAME_SCALE + (1 - MIN_FLAME_SCALE) * hpRatio) * flicker;
  upright(ctx, x, y, () => withGlow(ctx, '#ff8a2c', 30 * scale, () => {
    fillShape(ctx, 'triangle', 0, -8 * scale, 26 * scale, '#e0602c');
    fillShape(ctx, 'triangle', 0, -2 * scale, 16 * scale, '#ffb347');
    fillShape(ctx, 'triangle', 0, 3 * scale, 8 * scale, '#fff1b0');
  }));
}

function drawSlot(ctx, slot, pulse) {
  strokeRing(ctx, slot.x, slot.y, SLOT_RADIUS, '#6a7298', 2);
  if (pulse === null) return;
  strokeRing(ctx, slot.x, slot.y, SLOT_RADIUS + 3 + pulse * 6, `rgba(255, 154, 60, ${1 - pulse * 0.6})`, 3);
}

function drawFocus(ctx, slot) {
  withGlow(ctx, FOCUS_RING.color, FOCUS_RING.blur, () => {
    strokeRing(ctx, slot.x, slot.y, SLOT_RADIUS + FOCUS_RING.gap, FOCUS_RING.color, FOCUS_RING.width);
  });
}

function drawTower(ctx, tower, canLevelUp) {
  const look = TOWER_LOOKS[tower.type];
  withGlow(ctx, look.color, 14, () => fillShape(ctx, look.shape, 0, 0, TOWER_SIZE, look.color));
  if (look.cross) {
    const arm = TOWER_SIZE * 0.6;
    strokeLine(ctx, [{ x: -arm, y: 0 }, { x: arm, y: 0 }], '#fff', 3);
    strokeLine(ctx, [{ x: 0, y: -arm }, { x: 0, y: arm }], '#fff', 3);
  }
  for (let i = 0; i < tower.level; i++) {
    fillShape(ctx, 'circle', (i - (tower.level - 1) / 2) * 8, SLOT_RADIUS + 6, 3, '#fff');
  }
  if (canLevelUp) fillShape(ctx, 'triangle', SLOT_RADIUS - 2, -SLOT_RADIUS + 2, 8, '#8dff8d');
}

function drawRange(ctx, { x, y, r }) {
  fillShape(ctx, 'circle', x, y, r, 'rgba(232, 228, 218, 0.07)');
  strokeRing(ctx, x, y, r, 'rgba(232, 228, 218, 0.35)', 1);
}

function drawEnemy(ctx, enemy, slowed) {
  const look = ENEMY_LOOKS[enemy.type];
  fillShape(ctx, look.shape, enemy.x, enemy.y, look.size, look.color);
  const edge = slowed ? SLOWED_EDGE : look.edge;
  if (edge) {
    traceShape(ctx, look.shape, enemy.x, enemy.y, look.size + 1);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const width = Math.max(look.size * 2, 16);
  const top = -look.size - HP_BAR_HEIGHT - 3;
  upright(ctx, enemy.x, enemy.y, () => {
    ctx.fillStyle = '#33202a';
    ctx.fillRect(-width / 2, top, width, HP_BAR_HEIGHT);
    ctx.fillStyle = '#7ee07e';
    ctx.fillRect(-width / 2, top, width * Math.max(0, enemy.hp / enemy.hpMax), HP_BAR_HEIGHT);
  });
}

const bossHpMaxByRun = new WeakMap();

function drawBossBar(ctx, run) {
  const bosses = run.enemies.filter((enemy) => enemy.type === 'boss');
  if (bosses.length === 0) return;
  const hp = bosses.reduce((sum, boss) => sum + Math.max(0, boss.hp), 0);
  // 生きている分だけを分母にすると、倒した瞬間にバーが増える
  const hpMax = Math.max(bossHpMaxByRun.get(run) ?? 0, bosses.reduce((sum, boss) => sum + boss.hpMax, 0));
  bossHpMaxByRun.set(run, hpMax);
  inScreenSpace(ctx, () => {
    const barWidth = isPortrait(ctx) ? ctx.canvas.width - BOSS_BAR.portraitMargin * 2 : BOSS_BAR.width;
    const left = (ctx.canvas.width - barWidth) / 2;
    ctx.fillStyle = '#33202a';
    ctx.fillRect(left, BOSS_BAR.top, barWidth, BOSS_BAR.height);
    ctx.fillStyle = ENEMY_LOOKS.boss.color;
    ctx.fillRect(left, BOSS_BAR.top, barWidth * (hp / hpMax), BOSS_BAR.height);
    ctx.fillStyle = '#ffd0e8';
    ctx.font = 'bold 18px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(ENEMIES.boss.name, ctx.canvas.width / 2, BOSS_BAR.top - 6);
  });
}

// view.range は { x, y, r } か null、view.upgradable は台座ごとの真偽値、view.focus は案内する台座の { x, y } か null
export function drawRun(ctx, run, { time, canBuild, upgradable, range, focus }) {
  const { path, slots } = STAGES[run.stageIndex];
  const pulse = canBuild ? (Math.sin(time * 5) + 1) / 2 : null;
  inScreenSpace(ctx, () => drawSky(ctx));
  applyView(ctx);
  drawRoad(ctx, path);
  if (range) drawRange(ctx, range);
  drawBonfire(ctx, path.at(-1), Math.max(0, run.baseHp) / run.baseHpMax, time);
  slots.forEach((slot, index) => {
    const tower = run.towers[index];
    drawSlot(ctx, slot, tower ? null : pulse);
    if (tower) upright(ctx, slot.x, slot.y, () => drawTower(ctx, tower, upgradable[index]));
  });
  if (focus) drawFocus(ctx, focus);
  for (const enemy of run.enemies) drawEnemy(ctx, enemy, isSlowed(run, enemy));
  drawBossBar(ctx, run);
}

// 第 2 引数の progress は 0（発生直後）から 1（消える直前）
const EFFECT_DRAWERS = {
  shot(ctx, { from, to, color }) {
    withGlow(ctx, color, 10, () => strokeLine(ctx, [from, to], color, 2));
  },
  splash(ctx, { x, y, r }, progress) {
    strokeRing(ctx, x, y, r * progress, '#ff9a3c', 3);
  },
  pulse(ctx, { x, y, r }, progress) {
    strokeRing(ctx, x, y, r * progress, '#7fd8ff', 3);
  },
  chain(ctx, { points }) {
    withGlow(ctx, '#ffe14a', 12, () => strokeLine(ctx, points, '#ffe14a', 3));
  },
  hit(ctx, { x, y, dmg, crit }, progress) {
    ctx.fillStyle = crit ? '#ffe14a' : '#fff';
    ctx.font = crit ? 'bold 22px system-ui' : '13px system-ui';
    ctx.textAlign = 'center';
    const rise = progress * EFFECT_SEC.hit * DAMAGE_RISE_SPEED;
    upright(ctx, x, y, () => ctx.fillText(String(Math.max(1, Math.round(dmg))), 0, -14 - rise));
  },
  spark(ctx, { x, y, angle }, progress) {
    const distance = progress * EFFECT_SEC.spark * SPARK_SPEED;
    fillShape(ctx, 'circle', x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 2, '#ffb347');
  },
  leak(ctx, _, progress) {
    inScreenSpace(ctx, () => {
      const { width, height } = ctx.canvas;
      const short = Math.min(width, height);
      const long = Math.max(width, height);
      const edge = ctx.createRadialGradient(width / 2, height / 2, short * 0.35, width / 2, height / 2, long * 0.6);
      edge.addColorStop(0, 'rgba(255, 40, 40, 0)');
      edge.addColorStop(1, 'rgba(255, 40, 40, 0.75)');
      ctx.globalAlpha = 1 - progress;
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, width, height);
    });
  },
  wave(ctx, { n }) {
    ctx.fillStyle = '#e8e4da';
    ctx.font = 'bold 48px system-ui';
    ctx.textAlign = 'center';
    upright(ctx, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2, () => ctx.fillText(`波 ${n}`, 0, 0));
  },
};

function effectsFromEvent(event, run) {
  const { slots } = STAGES[run.stageIndex];
  switch (event.t) {
    case 'shot': {
      const color = TOWER_LOOKS[event.tower].color;
      return [{ kind: 'shot', from: slots[event.from], to: event.to, color }];
    }
    case 'pulse':
      return [{ kind: 'pulse', ...slots[event.slot], r: event.r }];
    case 'kill':
      return Array.from({ length: SPARKS_PER_KILL }, (_, i) => ({
        kind: 'spark', x: event.x, y: event.y, angle: (TAU * i) / SPARKS_PER_KILL,
      }));
    default:
      return EFFECT_DRAWERS[event.t] ? [{ ...event, kind: event.t }] : [];
  }
}

function dropOldDamageNumbers(effects) {
  const numbers = effects.filter((effect) => effect.kind === 'hit');
  if (numbers.length <= MAX_DAMAGE_NUMBERS) return effects;
  const old = new Set(numbers.slice(0, numbers.length - MAX_DAMAGE_NUMBERS));
  return effects.filter((effect) => !old.has(effect));
}

export function createEffects() {
  let effects = [];
  return {
    addFrom(run) {
      for (const event of run.events) {
        for (const effect of effectsFromEvent(event, run)) effects.push({ ...effect, age: 0 });
      }
      effects = dropOldDamageNumbers(effects);
      // 高倍速で演出が積み上がって重くならないようにする
      if (effects.length > MAX_EFFECTS) effects = effects.slice(-MAX_EFFECTS);
    },
    advance(seconds) {
      for (const effect of effects) effect.age += seconds;
      effects = effects.filter((effect) => effect.age < EFFECT_SEC[effect.kind]);
    },
    draw(ctx) {
      applyView(ctx);
      for (const effect of effects) {
        const progress = effect.age / EFFECT_SEC[effect.kind];
        ctx.globalAlpha = 1 - progress * 0.7;
        EFFECT_DRAWERS[effect.kind](ctx, effect, progress);
      }
      ctx.globalAlpha = 1;
    },
  };
}
