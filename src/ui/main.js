import { STAGES, TICKS_PER_SEC, TOWERS } from '../sim/data.js';
import { applyRunResult, buy, computeStats, lastOpenStage, newSave } from '../sim/meta.js';
import { build, buildCost, createRun, levelUp, levelUpCost, nextWaveSec, step, towerInfo } from '../sim/run.js';
import { createEffects, drawRun } from './render.js';
import { advanceCountUp, drawResult } from './result.js';
import { eraseSave, loadSave, storeSave } from './storage.js';
import { drawTree } from './tree.js';

const SPEEDS = [1, 2, 4];
const SEEDS_PER_URL_SEED = 1000;
const SLOT_CLICK_RADIUS = 28;
const EMBER_BUMP = { keyframes: [{ transform: 'scale(1.7)' }, { transform: 'scale(1)' }], ms: 300 };
// タブが裏に回ったあと、止まっていた時間をまとめて進めない
const MAX_FRAME_SEC = 0.1;

const params = new URLSearchParams(location.search);
const element = (id) => document.getElementById(id);
const canvas = element('canvas');
const howtoDialog = element('howto-dialog');
const ctx = canvas.getContext('2d');

let { save, found } = loadSave();
let run = null;
let screen = 'run';
let speed = Number(params.get('speed')) || SPEEDS[0];
let paused = false;
let selectedStage = 0;
let menuSlot = null;
let effects = createEffects();
let pendingSec = 0;
let lastFrameMs = null;
let hoverSlot = -1;
let menuHoverType = null;
let shownEmbers = 0;

window.__game = {
  get save() { return save; },
  get run() { return run; },
  get screen() { return screen; },
};

function showScreen(name) {
  screen = name;
  element('title-screen').hidden = name !== 'title';
  element('run-screen').hidden = name === 'tree' || name === 'title';
  element('tree-screen').hidden = name !== 'tree';
  element('result').hidden = name !== 'result';
  element('ending').hidden = name !== 'ending';
}

function startRun(stageIndex) {
  const urlSeed = params.get('seed');
  const seed = urlSeed === null ? Date.now() : Number(urlSeed) * SEEDS_PER_URL_SEED + save.runs;
  run = createRun(stageIndex, computeStats(save.purchased), seed);
  effects = createEffects();
  paused = false;
  pendingSec = 0;
  hoverSlot = -1;
  shownEmbers = 0;
  closeMenu();
  showScreen('run');
}

function hasTower() {
  return run.towers.some(Boolean);
}

function advanceRun(seconds) {
  if (paused || !hasTower()) return;
  pendingSec += seconds;
  const tickSec = 1 / TICKS_PER_SEC;
  while (pendingSec >= tickSec) {
    pendingSec -= tickSec;
    for (let i = 0; i < speed && !run.over; i++) {
      step(run);
      effects.addFrom(run);
    }
  }
}

function finishRun() {
  const previousBest = save.bestWave[run.result.stageIndex];
  const outcome = applyRunResult(save, run.result);
  storeSave(save);
  closeMenu();
  if (outcome.firstClear && run.result.stageIndex === STAGES.length - 1) showEnding();
  else {
    drawResult({ result: run.result, waveCount: run.waveCount, previousBest, outcome });
    showScreen('result');
  }
}

function showEnding() {
  const minutes = Math.round(save.playTicks / TICKS_PER_SEC / 60);
  element('ending-summary').textContent = `ラン数 ${save.runs} ／ 遊んだ時間 ${minutes} 分`;
  showScreen('ending');
}

function openTree() {
  selectedStage = lastOpenStage(save);
  showScreen('tree');
  refreshTree();
}

function refreshTree(previousStats) {
  drawTree(save, {
    selectedStage,
    previousStats,
    onBuy(id) {
      const statsBefore = computeStats(save.purchased);
      if (!buy(save, id)) return;
      storeSave(save);
      refreshTree(statsBefore);
    },
    onSelectStage(index) {
      selectedStage = index;
      refreshTree();
    },
  });
}

function eraseAndRestart() {
  if (!confirm('セーブを消して、最初からにしますか？')) return;
  eraseSave();
  save = newSave();
  startRun(0);
}

function startFromTitle() {
  if (found) {
    // 灯の木から始める場合も、__game.run とランの画面の元になるランを持っておく
    startRun(lastOpenStage(save));
    openTree();
  } else {
    startRun(0);
  }
}

function buildableTypes() {
  return Object.keys(TOWERS).filter((type) => run.stats.unlocked[type]);
}

function menuButton(testId, label, onClick) {
  const button = document.createElement('button');
  button.dataset.testid = testId;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

const shortNumber = (value) => Number(value.toFixed(1));

function buildLabel(type, number) {
  const { dmg, rate } = towerInfo(run, type, 1);
  return `${number}. ${TOWERS[type].name} 薪 ${buildCost(run, type)} ／ 威力 ${shortNumber(dmg)}・毎秒 ${rate.toFixed(1)}`;
}

function levelUpLabel(slotIndex) {
  const { type, level } = run.towers[slotIndex];
  const cost = levelUpCost(run, slotIndex);
  const { dmg } = towerInfo(run, type, level);
  if (cost === null) return `${TOWERS[type].name} Lv.${level}（最大） ／ 威力 ${shortNumber(dmg)}`;
  const next = towerInfo(run, type, level + 1).dmg;
  return `${TOWERS[type].name} Lv.${level}→${level + 1} 薪 ${cost} ／ 威力 ${shortNumber(dmg)} → ${shortNumber(next)} (U)`;
}

function closeMenu() {
  menuSlot = null;
  menuHoverType = null;
  element('menu').hidden = true;
}

function openMenu(slotIndex) {
  menuSlot = slotIndex;
  menuHoverType = null;
  const tower = run.towers[slotIndex];
  let buttons;
  if (!tower) {
    buttons = buildableTypes().map((type, i) => {
      const button = menuButton(`build-${type}`, buildLabel(type, i + 1), () => buildAt(type));
      button.addEventListener('mouseenter', () => { menuHoverType = type; });
      button.addEventListener('mouseleave', () => { menuHoverType = null; });
      return button;
    });
  } else {
    buttons = [menuButton('level-up', levelUpLabel(slotIndex), levelUpSelected)];
  }
  const menu = element('menu');
  menu.replaceChildren(...buttons);
  menu.hidden = false;
  placeMenu(menu, STAGES[run.stageIndex].slots[slotIndex]);
  refreshMenu();
}

// 画面の端の台座でもメニューがはみ出ないように、内側へ寄せる
function placeMenu(menu, slot) {
  const xRatio = slot.x / canvas.width;
  const below = slot.y < canvas.height / 2;
  const offsetY = below ? SLOT_CLICK_RADIUS : -SLOT_CLICK_RADIUS;
  menu.style.left = `${xRatio * 100}%`;
  menu.style.top = `${((slot.y + offsetY) / canvas.height) * 100}%`;
  menu.style.transform = `translate(${-xRatio * 100}%, ${below ? '0' : '-100%'})`;
}

// 薪はラン中に増えるので、灰色かどうかを毎フレーム更新する
function refreshMenu() {
  if (menuSlot === null) return;
  const tower = run.towers[menuSlot];
  const buttons = element('menu').children;
  if (!tower) {
    buildableTypes().forEach((type, i) => {
      buttons[i].disabled = run.gold < buildCost(run, type);
    });
  } else {
    const cost = levelUpCost(run, menuSlot);
    buttons[0].disabled = cost === null || run.gold < cost;
  }
}

function buildAt(type) {
  if (build(run, menuSlot, type)) closeMenu();
}

function levelUpSelected() {
  if (menuSlot === null || !levelUp(run, menuSlot)) return;
  openMenu(menuSlot);
}

function slotAt(event) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) * canvas.width) / rect.width;
  const y = ((event.clientY - rect.top) * canvas.height) / rect.height;
  return STAGES[run.stageIndex].slots.findIndex((slot) => Math.hypot(slot.x - x, slot.y - y) <= SLOT_CLICK_RADIUS);
}

function cycleSpeed() {
  speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
}

function togglePause() {
  paused = !paused;
}

// 空の台座には、最初に選べる塔の射程を出す
function shownRange() {
  const slotIndex = menuHoverType ? menuSlot : hoverSlot;
  if (slotIndex === null || slotIndex === -1) return null;
  const tower = run.towers[slotIndex];
  const { range } = tower
    ? towerInfo(run, tower.type, tower.level)
    : towerInfo(run, menuHoverType ?? buildableTypes()[0], 1);
  return { ...STAGES[run.stageIndex].slots[slotIndex], r: range };
}

function runView(time) {
  return {
    time,
    canBuild: run.gold >= Math.min(...buildableTypes().map((type) => buildCost(run, type))),
    upgradable: run.towers.map((_, i) => {
      const cost = levelUpCost(run, i);
      return cost !== null && run.gold >= cost;
    }),
    range: shownRange(),
  };
}

function updateNextWave() {
  const startSec = nextWaveSec(run);
  element('hud-next').hidden = startSec === null;
  if (startSec === null) return;
  element('hud-next').textContent = hasTower()
    ? `次の波まで ${Math.max(0, Math.ceil(startSec - run.time))} 秒`
    : '塔を建てると夜が始まる';
}

function updateEmbers() {
  const embers = element('hud-embers');
  embers.textContent = run.embers;
  if (run.embers > shownEmbers) embers.animate(EMBER_BUMP.keyframes, EMBER_BUMP.ms);
  shownEmbers = run.embers;
}

function updateHud() {
  element('hud-stage').textContent = STAGES[run.stageIndex].name;
  element('hud-hp').textContent = `${Math.max(0, Math.ceil(run.baseHp))}/${run.baseHpMax}`;
  element('hud-hp-fill').style.width = `${(Math.max(0, run.baseHp) / run.baseHpMax) * 100}%`;
  element('hud-gold').textContent = Math.floor(run.gold);
  element('hud-wave').textContent = `${run.wave}/${run.waveCount}`;
  updateNextWave();
  updateEmbers();
  element('speed-button').textContent = `${speed}x (F)`;
  element('pause-button').textContent = paused ? '再開 (Space)' : '一時停止 (Space)';
  element('guide').hidden = hasTower();
}

function frame(nowMs) {
  const seconds = lastFrameMs === null ? 0 : Math.min(MAX_FRAME_SEC, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;
  if (screen === 'run' && !howtoDialog.open) {
    advanceRun(seconds);
    if (run.over) finishRun();
  }
  if (screen !== 'tree' && screen !== 'title') {
    if (!paused) effects.advance(seconds);
    drawRun(ctx, run, runView(nowMs / 1000));
    effects.draw(ctx);
    updateHud();
    refreshMenu();
    advanceCountUp(seconds);
  }
  requestAnimationFrame(frame);
}

const RUN_KEYS = {
  Space: togglePause,
  KeyF: cycleSpeed,
  KeyU: levelUpSelected,
  Escape: closeMenu,
};
const ENTER_ACTIONS = {
  title: startFromTitle,
  result: openTree,
  tree: () => startRun(selectedStage),
  ending: openTree,
};

function onKeyDown(event) {
  // ダイアログの中の Enter・Esc は、ブラウザの標準の動作に任せる
  if (howtoDialog.open) return;
  const isEnter = event.key === 'Enter';
  const action = isEnter ? ENTER_ACTIONS[screen] : screen === 'run' && RUN_KEYS[event.code];
  if (action) {
    // フォーカス中のボタンが同じキーで二重に動かないようにする
    event.preventDefault();
    if (!event.repeat) action();
    return;
  }
  if (screen !== 'run' || menuSlot === null || run.towers[menuSlot]) return;
  const type = buildableTypes()[Number(event.key) - 1];
  if (type) buildAt(type);
}

canvas.addEventListener('mousemove', (event) => {
  hoverSlot = slotAt(event);
});
canvas.addEventListener('mouseleave', () => {
  hoverSlot = -1;
});
canvas.addEventListener('click', (event) => {
  if (screen !== 'run') return;
  const slotIndex = slotAt(event);
  if (slotIndex === -1) closeMenu();
  else openMenu(slotIndex);
});
document.addEventListener('keydown', onKeyDown);
element('speed-button').addEventListener('click', cycleSpeed);
element('pause-button').addEventListener('click', togglePause);
element('to-tree').addEventListener('click', openTree);
element('continue-button').addEventListener('click', openTree);
element('sortie').addEventListener('click', () => startRun(selectedStage));
element('erase-save').addEventListener('click', eraseAndRestart);
element('title-start').addEventListener('click', startFromTitle);
for (const id of ['howto-open', 'howto-open-tree']) {
  element(id).addEventListener('click', () => howtoDialog.showModal());
}

for (const id of ['title-howto', 'dialog-howto']) {
  element(id).append(element('howto-template').content.cloneNode(true));
}
element('title-start').textContent = save.runs === 0 ? 'はじめる' : 'つづきから';
showScreen('title');
requestAnimationFrame(frame);
