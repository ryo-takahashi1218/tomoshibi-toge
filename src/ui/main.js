import { STAGES, TICKS_PER_SEC, TOWERS } from '../sim/data.js';
import { applyRunResult, availableUpgrades, buy, computeStats, lastOpenStage, newSave } from '../sim/meta.js';
import { build, buildCost, createRun, levelUp, levelUpCost, nextWaveSec, step, towerInfo } from '../sim/run.js';
import { createEffects, drawRun, FOCUS_OUTER_RADIUS } from './render.js';
import { advanceCountUp, drawResult } from './result.js';
import { eraseSave, loadSave, storeSave } from './storage.js';
import { isSmallScreen, isTouch, tapWord } from './touch.js';
import { clearSelection, drawTree } from './tree.js';
import { tutorialStep } from './tutorial.js';
import { toLogical, toView, viewSize } from './view.js';

const SPEEDS = [1, 2, 4];
const SEEDS_PER_URL_SEED = 1000;
const SLOT_CLICK_RADIUS = 28;
const MIN_TAP_RADIUS_PX = 22;
const EMBER_BUMP = { keyframes: [{ transform: 'scale(1.7)' }, { transform: 'scale(1)' }], ms: 300 };
// タブが裏に回ったあと、止まっていた時間をまとめて進めない
const MAX_FRAME_SEC = 0.1;
const TOWER_CLICK_STEPS = ['build', 'more', 'level'];
const COACH_GAP = 14;
const COACH_MARGIN = 8;
const SHEET_GAP = 8;
// 三角が吹き出しの角丸からはみ出さない最小の距離
const COACH_ARROW_INSET = 16;

const params = new URLSearchParams(location.search);
const element = (id) => document.getElementById(id);
const canvas = element('canvas');
const howtoDialog = element('howto-dialog');
const ctx = canvas.getContext('2d');

let { save } = loadSave();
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
let tutorialActive = save.runs === 0;

const isFirstPlay = () => save.runs === 0;

window.__game = {
  get save() { return save; },
  get run() { return run; },
  get screen() { return screen; },
  slotClientPoint(index) {
    const { x, y } = onScreen(STAGES[run.stageIndex].slots[index]);
    return { x, y };
  },
  baseClientPoint() {
    const { x, y } = onScreen(STAGES[run.stageIndex].path.at(-1));
    return { x, y };
  },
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
  if (!isFirstPlay()) tutorialActive = false;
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
  clearSelection();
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
  tutorialActive = true;
  startRun(0);
}

function startFromTitle() {
  // 灯の木から始める場合も、__game.run とランの画面の元になるランを持っておく
  startRun(lastOpenStage(save));
  if (!isFirstPlay()) openTree();
}

function buildableTypes() {
  return Object.keys(TOWERS).filter((type) => run.stats.unlocked[type]);
}

function keyHint(text) {
  const hint = document.createElement('span');
  hint.className = 'key-hint';
  hint.textContent = text;
  return hint;
}

// label は文字列か、文字列と keyHint の配列
function menuButton(testId, label, onClick) {
  const button = document.createElement('button');
  button.dataset.testid = testId;
  button.append(...[label].flat());
  button.addEventListener('click', onClick);
  return button;
}

const shortNumber = (value) => Number(value.toFixed(1));

function buildLabel(type, number) {
  const { dmg, rate } = towerInfo(run, type, 1);
  return [keyHint(`${number}. `), `${TOWERS[type].name} 薪 ${buildCost(run, type)} ／ 威力 ${shortNumber(dmg)}・毎秒 ${rate.toFixed(1)}`];
}

function levelUpLabel(slotIndex) {
  const { type, level } = run.towers[slotIndex];
  const cost = levelUpCost(run, slotIndex);
  const { dmg } = towerInfo(run, type, level);
  if (cost === null) return `${TOWERS[type].name} Lv.${level}（最大） ／ 威力 ${shortNumber(dmg)}`;
  const next = towerInfo(run, type, level + 1).dmg;
  return [`${TOWERS[type].name} Lv.${level}→${level + 1} 薪 ${cost} ／ 威力 ${shortNumber(dmg)} → ${shortNumber(next)}`, keyHint(' (U)')];
}

function menuTitle() {
  const title = document.createElement('div');
  title.dataset.testid = 'menu-title';
  title.textContent = '建てる塔を選ぼう';
  return title;
}

function towerInfoLine(slotIndex) {
  const { type, level } = run.towers[slotIndex];
  const { dmg, rate } = towerInfo(run, type, level);
  const line = document.createElement('div');
  line.dataset.testid = 'tower-info';
  line.textContent = `${TOWERS[type].name} Lv.${level} ／ 威力 ${shortNumber(dmg)}・毎秒 ${rate.toFixed(1)}`;
  return line;
}

function closeMenu() {
  menuSlot = null;
  menuHoverType = null;
  element('menu').hidden = true;
  shiftCanvas(0);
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
  const heading = tower ? towerInfoLine(slotIndex) : menuTitle();
  menu.replaceChildren(heading, ...buttons, menuButton('menu-close', '閉じる', closeMenu));
  menu.hidden = false;
  refreshMenu();
}

const portraitQuery = window.matchMedia('(orientation: portrait)');
const isPortrait = () => portraitQuery.matches;

function fitCanvas() {
  Object.assign(canvas, viewSize(isPortrait()));
}

// 論理座標の点が画面上のどこに出るか。scale は論理の長さ 1 の画面上の px
function onScreen(point) {
  const rect = canvas.getBoundingClientRect();
  const view = toView(point, isPortrait());
  const scale = rect.width / canvas.width;
  return {
    x: rect.left + view.x * scale,
    y: rect.top + view.y * scale,
    scale,
    xRatio: view.x / canvas.width,
    topHalf: view.y < canvas.height / 2,
  };
}

const clamp = (value, max) => Math.max(0, Math.min(value, max));

function shiftCanvas(px) {
  canvas.style.transform = px > 0 ? `translateY(${-px}px)` : '';
}

// getBoundingClientRect はずらしたあとの位置を返すので、ずらす前の上端は offsetTop から出す
function keepAboveSheet(menu, slot) {
  if (!isSmallScreen()) {
    shiftCanvas(0);
    return;
  }
  const scale = canvas.offsetWidth / canvas.width;
  const top = element('field').getBoundingClientRect().top + canvas.offsetTop;
  const y = top + toView(slot, isPortrait()).y * scale;
  const extent = Math.max(MIN_TAP_RADIUS_PX, FOCUS_OUTER_RADIUS * scale);
  shiftCanvas(Math.ceil(y + extent + SHEET_GAP - menu.getBoundingClientRect().top));
}

// 画面の端の台座でもメニューがはみ出ないように、内側へ寄せる
function placeMenu(menu, slot) {
  // 小さい画面では CSS で下端に固定する
  if (isSmallScreen()) {
    menu.style.left = '';
    menu.style.top = '';
    return;
  }
  const { x, y, scale, xRatio, topHalf } = onScreen(slot);
  const offsetY = (topHalf ? SLOT_CLICK_RADIUS : -SLOT_CLICK_RADIUS) * scale;
  const { offsetWidth: width, offsetHeight: height } = menu;
  const left = clamp(x - width * xRatio, document.documentElement.clientWidth - width);
  const top = clamp(y + offsetY - (topHalf ? 0 : height), window.innerHeight - height);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

// 薪はラン中に増えるので、灰色かどうかを毎フレーム更新する
function refreshMenu() {
  if (menuSlot === null) return;
  const slot = STAGES[run.stageIndex].slots[menuSlot];
  placeMenu(element('menu'), slot);
  const tower = run.towers[menuSlot];
  const buttons = element('menu').querySelectorAll('button');
  if (!tower) {
    buildableTypes().forEach((type, i) => {
      buttons[i].disabled = run.gold < buildCost(run, type);
    });
  } else {
    const cost = levelUpCost(run, menuSlot);
    buttons[0].disabled = cost === null || run.gold < cost;
  }
  // ボタンの状態でシートの高さが決まったあとに測る
  keepAboveSheet(element('menu'), slot);
}

function buildOn(slotIndex, type) {
  return build(run, slotIndex, type);
}

function buildAt(type) {
  if (buildOn(menuSlot, type)) closeMenu();
}

function clickSlot(slotIndex) {
  const types = buildableTypes();
  if (run.towers[slotIndex] || types.length > 1) {
    openMenu(slotIndex);
    return;
  }
  closeMenu();
  buildOn(slotIndex, types[0]);
}

function levelUpSelected() {
  if (menuSlot === null || !levelUp(run, menuSlot)) return;
  openMenu(menuSlot);
}

function slotAt(event) {
  const rect = canvas.getBoundingClientRect();
  const view = {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
  const { x, y } = toLogical(view, isPortrait());
  const radius = Math.max(SLOT_CLICK_RADIUS, (MIN_TAP_RADIUS_PX * canvas.width) / rect.width);
  const distances = STAGES[run.stageIndex].slots.map((slot) => Math.hypot(slot.x - x, slot.y - y));
  const nearest = Math.min(...distances);
  return nearest <= radius ? distances.indexOf(nearest) : -1;
}

function cycleSpeed() {
  speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
}

function togglePause() {
  paused = !paused;
}

// シートは台座から離れて出るので、開いている間は選んだ台座を示し続ける
const sheetSlot = () => (isSmallScreen() ? menuSlot : null);

// 空の台座には、最初に選べる塔の射程を出す
function shownRange() {
  const slotIndex = menuHoverType ? menuSlot : sheetSlot() ?? hoverSlot;
  if (slotIndex === null || slotIndex === -1) return null;
  const tower = run.towers[slotIndex];
  const { range } = tower
    ? towerInfo(run, tower.type, tower.level)
    : towerInfo(run, menuHoverType ?? buildableTypes()[0], 1);
  return { ...STAGES[run.stageIndex].slots[slotIndex], r: range };
}

function cheapestAffordable() {
  return availableUpgrades(save)
    .filter((upgrade) => upgrade.cost <= save.embers)
    .sort((a, b) => a.cost - b.cost)[0];
}

function canLevelUpSlot(slotIndex) {
  const cost = levelUpCost(run, slotIndex);
  return cost !== null && run.gold >= cost;
}

const levelUpSlot = () => run.towers.findIndex((_, i) => canLevelUpSlot(i));

function coachStep() {
  return tutorialStep({
    active: tutorialActive,
    screen,
    towerCount: screen === 'run' ? run.towers.filter(Boolean).length : 0,
    leveledUp: screen === 'run' && run.towers.some((tower) => tower?.level > 1),
    canLevelUp: screen === 'run' && levelUpSlot() !== -1,
    purchasedCount: save.purchased.length,
    canBuySomething: Boolean(cheapestAffordable()),
  });
}

function coachSlot(step) {
  if (!TOWER_CLICK_STEPS.includes(step)) return null;
  const index = step === 'level' ? levelUpSlot() : run.towers.findIndex((tower) => !tower);
  return STAGES[run.stageIndex].slots[index];
}

// 台座のメニューは上半分では下に、下半分では上に開くので、吹き出しは反対側に出す
function slotTarget(slot) {
  const { x, y, scale, topHalf } = onScreen(slot);
  const radius = SLOT_CLICK_RADIUS * scale;
  return { x, top: y - radius, bottom: y + radius, side: topHalf ? 'above' : 'below' };
}

function elementTarget(node, side) {
  const { left, width, top, bottom } = node.getBoundingClientRect();
  return { x: left + width / 2, top, bottom, side, node };
}

// タッチでは選んでから買うので、買える強化を選んだあとは「買う」を指す
function buyCoach() {
  const buyButton = isTouch() && document.querySelector('[data-testid="node-buy"]:enabled');
  if (buyButton) return { text: '「買う」をタップして強化しよう', target: elementTarget(buyButton, 'below') };
  const node = document.querySelector(`[data-testid="node-${cheapestAffordable().id}"]`);
  return {
    text: `光っている強化を${tapWord()}して${isTouch() ? '選ぼう' : '買おう'}`,
    target: elementTarget(node, 'above'),
  };
}

// 上端の帯は 2 行に収める
const moreText = (cost) => (isSmallScreen()
  ? `薪 ${cost} で、光っている台座にも塔を建てよう`
  : `かげを倒すと薪がたまる。薪 ${cost} で、ここにも塔を建てよう`);

const COACHES = {
  build: () => ({ text: `ここを${tapWord()}して塔を建てよう`, target: slotTarget(coachSlot('build')) }),
  more: () => ({
    text: moreText(buildCost(run, buildableTypes()[0])),
    target: slotTarget(coachSlot('more')),
  }),
  level: () => ({ text: `建てた塔を${tapWord()}すると、レベルアップできる`, target: slotTarget(coachSlot('level')) }),
  toTree: () => ({ text: '集めた火の粉で、灯の木の強化を買おう', target: elementTarget(element('to-tree'), 'below') }),
  buy: buyCoach,
  sortie: () => ({ text: '出撃して、もう一度峠に挑もう', target: elementTarget(element('sortie'), 'above') }),
};

function placeCoach(coach, { x, top, bottom, side }) {
  const { offsetWidth: width, offsetHeight: height } = coach;
  const aboveTop = top - COACH_GAP - height;
  const belowTop = bottom + COACH_GAP;
  const fitsAbove = aboveTop >= COACH_MARGIN;
  const fitsBelow = belowTop + height <= window.innerHeight - COACH_MARGIN;
  const above = side === 'above' ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove;
  const left = Math.max(COACH_MARGIN, Math.min(x - width / 2, document.documentElement.clientWidth - width - COACH_MARGIN));
  const arrowX = Math.max(COACH_ARROW_INSET, Math.min(x - left, width - COACH_ARROW_INSET));
  coach.dataset.side = above ? 'above' : 'below';
  coach.style.left = `${left}px`;
  coach.style.top = `${above ? aboveTop : belowTop}px`;
  coach.style.setProperty('--arrow-x', `${arrowX}px`);
}

// 小さい画面では吹き出しが対象を隠すので、決まった場所に固定する
function dockMode(step) {
  if (!isSmallScreen() || step === 'toTree') return null;
  return screen === 'tree' ? 'line' : 'band';
}

function dockCoach(coach, mode) {
  const rect = element(mode === 'line' ? 'tree-guide' : 'field').getBoundingClientRect();
  coach.style.left = mode === 'line' ? `${rect.left}px` : '';
  coach.style.width = mode === 'line' ? `${rect.width}px` : '';
  coach.style.top = `${mode === 'line' ? rect.top : rect.top + COACH_MARGIN}px`;
}

function markCoachTarget(node) {
  for (const old of document.querySelectorAll('.coach-target')) {
    if (old !== node) old.classList.remove('coach-target');
  }
  node?.classList.add('coach-target');
}

// 対象は画面の拡大・縮小やスクロールで動くので、毎フレーム置き直す
function updateCoach() {
  const coach = element('coach');
  const step = howtoDialog.open ? null : coachStep();
  const mode = step === null ? null : dockMode(step);
  const guide = element('tree-guide');
  coach.hidden = step === null;
  // 案内の行は、重ねる吹き出しの高さを確保するために残して隠す
  guide.style.visibility = mode === 'line' ? 'hidden' : '';
  if (step === null) {
    markCoachTarget(null);
    return;
  }
  const { text, target } = COACHES[step]();
  coach.dataset.step = step;
  if (coach.textContent !== text) coach.textContent = text;
  markCoachTarget(mode === 'line' ? target.node : null);
  if (mode === null) {
    delete coach.dataset.docked;
    delete coach.dataset.dock;
    coach.style.width = '';
    placeCoach(coach, target);
    return;
  }
  coach.dataset.docked = 'true';
  coach.dataset.dock = mode;
  if (mode === 'line' && guide.textContent !== text) guide.textContent = text;
  dockCoach(coach, mode);
}

function focusSlot() {
  if (sheetSlot() !== null) return STAGES[run.stageIndex].slots[sheetSlot()];
  return coachSlot(coachStep());
}

function runView(time) {
  return {
    time,
    canBuild: run.gold >= Math.min(...buildableTypes().map((type) => buildCost(run, type))),
    upgradable: run.towers.map((_, i) => canLevelUpSlot(i)),
    range: shownRange(),
    focus: focusSlot(),
  };
}

function updateNextWave() {
  const ended = screen !== 'run';
  const startSec = ended ? null : nextWaveSec(run);
  // 行の折り返しが変わらないよう、消すときも幅は残す
  element('hud-next').style.visibility = startSec === null ? 'hidden' : 'visible';
  if (ended) element('hud-next').textContent = '';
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

// 毎フレーム呼ぶので、変わったときだけ作り直す
function setKeyLabel(button, label, key) {
  if (button.dataset.label === label) return;
  button.dataset.label = label;
  button.replaceChildren(label, keyHint(` (${key})`));
}

function updateHud() {
  element('hud-stage').textContent = STAGES[run.stageIndex].name;
  element('hud-hp').textContent = `${Math.max(0, Math.ceil(run.baseHp))}/${run.baseHpMax}`;
  element('hud-hp-fill').style.width = `${(Math.max(0, run.baseHp) / run.baseHpMax) * 100}%`;
  element('hud-gold').textContent = Math.floor(run.gold);
  element('hud-wave').textContent = `${run.wave}/${run.waveCount}`;
  updateNextWave();
  updateEmbers();
  setKeyLabel(element('speed-button'), `${speed}x`, 'F');
  setKeyLabel(element('pause-button'), paused ? '再開' : '一時停止', 'Space');
  element('guide').hidden = hasTower() || tutorialActive;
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
  updateCoach();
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

const NATIVE_ENTER_BUTTONS = '#howto-open-tree, #tree-menu-open, #erase-save, [data-testid="node-buy"]';

function onKeyDown(event) {
  // ダイアログの中の Enter・Esc は、ブラウザの標準の動作に任せる
  if (howtoDialog.open) return;
  const isEnter = event.key === 'Enter';
  if (isEnter && screen === 'tree' && event.target.matches(NATIVE_ENTER_BUTTONS)) return;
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
  else clickSlot(slotIndex);
});
document.addEventListener('keydown', onKeyDown);
portraitQuery.addEventListener('change', fitCanvas);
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
for (const node of document.querySelectorAll('.tap-word')) node.textContent = tapWord();
element('title-start').textContent = isFirstPlay() ? 'はじめる' : 'つづきから';
fitCanvas();
showScreen('title');
requestAnimationFrame(frame);
