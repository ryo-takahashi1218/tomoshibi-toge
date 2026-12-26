import { TOWERS, STAGES, UPGRADES, BAL } from '../sim/data.js';
import { availableUpgrades, computeStats, isStageCleared, lastOpenStage } from '../sim/meta.js';
import { isPortrait, isSmallScreen, isTouch, onLayoutChange, tapWord } from './touch.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NODE_RADIUS = 16;
const CORE_RADIUS = 22;
const SIDE_OFFSET = 36;
const BRANCH_LABEL_DISTANCE = 56;
// 軸の上に置くと、1 つ目のノードの名前や費用と重なる
const BRANCH_LABEL_SIDE = 36;
const NAME_Y = NODE_RADIUS + 14;
const COST_Y = NAME_Y + 14;
// この順に 72° ずつ並ぶ。key は id の頭文字
const BRANCHES = [
  { key: 'c', name: 'かがり火' },
  { key: 's', name: TOWERS.spark.name },
  { key: 'm', name: TOWERS.mortar.name },
  { key: 'f', name: TOWERS.frost.name },
  { key: 't', name: TOWERS.thunder.name },
];
// 枝の中の番号ごとの、中心からの距離と軸からの左右のずれ
const NODE_PLACES = {
  1: [112, 0],
  2: [174, 0],
  3: [236, -SIDE_OFFSET],
  4: [236, SIDE_OFFSET],
  5: [298, -SIDE_OFFSET],
  6: [298, SIDE_OFFSET],
  7: [360, 0],
  8: [422, 0],
};
const ICONS = {
  c: [['path', { d: 'M0 -10 C6 -3 8 0 7 4 C6 9 -6 9 -7 4 C-8 0 -3 -2 -3 -5 C-1 -3 0 -2 1 -1 C2 -4 1 -7 0 -10 Z' }]],
  s: [['path', { d: 'M0 -10 L7 0 L0 10 L-7 0 Z' }]],
  m: [['circle', { r: 8 }], ['path', { class: 'cross', d: 'M-8 0 H8 M0 -8 V8' }]],
  f: [['path', { d: 'M0 -9 L8 -4.5 L8 4.5 L0 9 L-8 4.5 L-8 -4.5 Z' }]],
  t: [['path', { d: 'M2 -10 L-6 2 L-1 2 L-2 10 L6 -2 L1 -2 Z' }]],
};
const TOOLTIP_OFFSET = 14;
const ROUND_VIEWBOX = '-430 -445 860 840';
const NODES_PER_BRANCH = Object.keys(NODE_PLACES).length;
// 格子の寸法は viewBox の単位。縦 390×844・横 844×390 でほぼ 1 単位 = 1px になる
const GRID = {
  columns: { cellWidth: 72, cellHeight: 60, labelWidth: 0, labelHeight: 28 },
  rows: { cellWidth: 62, cellHeight: 72, labelWidth: 64, labelHeight: 0 },
};
const GRID_NODE_RADIUS = 13;
const GRID_NAME_Y = 26;
const GRID_COST_Y = 38;
// 円と名前をまとめて押せるようにする範囲
const GRID_HIT = { x: -30, y: -16, width: 60, height: 56 };
// 1 段飛ばしの線が、間のノードの円に重ならないように曲げる量
const LINK_BOW = 48;

const element = (id) => document.getElementById(id);

const branchIndex = (key) => BRANCHES.findIndex((b) => b.key === key);

function branchAngle(key) {
  return -Math.PI / 2 + (Math.PI * 2 * branchIndex(key)) / BRANCHES.length;
}

function branchPoint(key, along, side) {
  const angle = branchAngle(key);
  return {
    x: Math.cos(angle) * along - Math.sin(angle) * side,
    y: Math.sin(angle) * along + Math.cos(angle) * side,
  };
}

function layoutKind() {
  if (!isSmallScreen()) return 'round';
  return isPortrait() ? 'columns' : 'rows';
}

// 縦長は枝が列、横長は枝が行
function gridCell(layout, branch, step) {
  const { cellWidth, cellHeight, labelWidth, labelHeight } = GRID[layout];
  const [column, row] = layout === 'columns' ? [branch, step] : [step, branch];
  return { x: labelWidth + cellWidth * (column + 0.5), y: labelHeight + cellHeight * row - GRID_HIT.y };
}

function gridViewBox(layout) {
  const { cellWidth, cellHeight, labelWidth, labelHeight } = GRID[layout];
  const [columns, rows] = layout === 'columns' ? [BRANCHES.length, NODES_PER_BRANCH] : [NODES_PER_BRANCH, BRANCHES.length];
  return `0 0 ${labelWidth + cellWidth * columns} ${labelHeight + cellHeight * rows}`;
}

function nodePosition(layout, id) {
  const number = Number(id.slice(1));
  if (layout === 'round') return branchPoint(id[0], ...NODE_PLACES[number]);
  return gridCell(layout, branchIndex(id[0]), number - 1);
}

function svg(tag, attributes, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function html(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function nodeState(save, upgrade, available) {
  if (save.purchased.includes(upgrade.id)) return 'bought';
  if (!available.includes(upgrade)) return 'locked';
  return upgrade.cost <= save.embers ? 'affordable' : 'poor';
}

function stateText(save, upgrade, state) {
  if (state === 'bought') return '購入済み';
  if (state === 'affordable') return '買える';
  if (state === 'poor') return '火の粉が足りない';
  const missing = upgrade.requires
    .filter((id) => !save.purchased.includes(id))
    .map((id) => UPGRADES.find((u) => u.id === id).name);
  return `前提：${missing.join('・')}が必要`;
}

function upgradeLines(save, upgrade, state) {
  return [upgrade.name, upgrade.desc, `費用 ${upgrade.cost}`, stateText(save, upgrade, state)];
}

let selectedId = null;

export function clearSelection() {
  selectedId = null;
}

function drawDetail(save, onBuy) {
  const detail = element('node-detail');
  detail.hidden = !isTouch();
  const upgrade = UPGRADES.find((u) => u.id === selectedId);
  if (!upgrade) {
    detail.replaceChildren(html('div', '強化をタップすると、内容が出る'));
    return;
  }
  const state = nodeState(save, upgrade, availableUpgrades(save));
  const button = html('button', '買う');
  button.dataset.testid = 'node-buy';
  button.disabled = state !== 'affordable';
  button.addEventListener('click', () => onBuy(upgrade.id));
  const [name, desc, cost, status] = upgradeLines(save, upgrade, state);
  detail.replaceChildren(...[name, desc, `${cost} ・ ${status}`].map((line) => html('div', line)), button);
}

function showTooltip(event, lines) {
  const tooltip = element('tooltip');
  tooltip.replaceChildren(...lines.map((line) => html('div', line)));
  tooltip.hidden = false;
  // 右端と下端では内側へ寄せる
  const left = Math.min(event.clientX + TOOLTIP_OFFSET, window.innerWidth - tooltip.offsetWidth - 4);
  const top = Math.min(event.clientY + TOOLTIP_OFFSET, window.innerHeight - tooltip.offsetHeight - 4);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideTooltip() {
  element('tooltip').hidden = true;
}

function drawNode(layout, save, upgrade, state, onPick) {
  const { x, y } = nodePosition(layout, upgrade.id);
  const grid = layout !== 'round';
  const nameY = grid ? GRID_NAME_Y : NAME_Y;
  const costY = grid ? GRID_COST_Y : COST_Y;
  const node = svg('g', {
    class: 'node',
    transform: `translate(${x} ${y})`,
    'data-testid': `node-${upgrade.id}`,
    'data-state': state,
    'data-branch': upgrade.id[0],
  });
  const icon = svg('g', { class: 'icon' });
  icon.append(...ICONS[upgrade.id[0]].map(([tag, attributes]) => svg(tag, attributes)));
  if (grid || isTouch()) node.append(svg('rect', { class: 'hit', ...GRID_HIT }));
  node.append(svg('circle', { class: 'disc', r: grid ? GRID_NODE_RADIUS : NODE_RADIUS }), icon);
  if (state !== 'locked') node.append(svg('text', { y: nameY }, upgrade.name));
  if (state === 'affordable' || state === 'poor') {
    node.append(svg('text', { class: 'cost', y: costY }, `✦${upgrade.cost}`));
  }
  node.addEventListener('click', () => onPick(upgrade.id));
  // タップでもマウスのイベントが届くので、タッチではツールチップを付けない
  if (isTouch()) {
    if (upgrade.id === selectedId) node.setAttribute('data-selected', 'true');
    return node;
  }
  const lines = upgradeLines(save, upgrade, state);
  node.addEventListener('mousemove', (event) => showTooltip(event, lines));
  node.addEventListener('mouseleave', hideTooltip);
  return node;
}

function drawLink(layout, parentId, childId) {
  const from = parentId ? nodePosition(layout, parentId) : { x: 0, y: 0 };
  const to = nodePosition(layout, childId);
  if (layout === 'round') return svg('line', { class: 'link', x1: from.x, y1: from.y, x2: to.x, y2: to.y });
  const skips = Number(childId.slice(1)) - Number(parentId.slice(1)) > 1;
  const bow = skips ? LINK_BOW * (Number(childId.slice(1)) % 2 ? 1 : -1) : 0;
  const [bowX, bowY] = layout === 'columns' ? [bow, 0] : [0, bow];
  const control = `${(from.x + to.x) / 2 + bowX} ${(from.y + to.y) / 2 + bowY}`;
  return svg('path', { class: 'link', d: `M${from.x} ${from.y} Q${control} ${to.x} ${to.y}` });
}

function branchLabel(layout, { key, name }) {
  const attributes = { class: 'branch-name', 'data-branch': key };
  if (layout === 'round') {
    const { x, y } = branchPoint(key, BRANCH_LABEL_DISTANCE, BRANCH_LABEL_SIDE);
    return svg('text', { ...attributes, x, y: y + 5 }, name);
  }
  const { x, y } = gridCell(layout, branchIndex(key), 0);
  const { labelWidth, labelHeight } = GRID[layout];
  const place = layout === 'columns' ? { x, y: labelHeight - 10 } : { x: labelWidth / 2, y: y + 5 };
  return svg('text', { ...attributes, ...place }, name);
}

function drawNodes(layout, save, onPick) {
  const available = availableUpgrades(save);
  const links = [];
  const nodes = [];
  // 格子では中央のかがり火を省くので、前提の無い強化には線を引かない
  const rootParents = layout === 'round' ? [null] : [];
  for (const upgrade of UPGRADES) {
    for (const parent of upgrade.requires.length ? upgrade.requires : rootParents) {
      links.push(drawLink(layout, parent, upgrade.id));
    }
    nodes.push(drawNode(layout, save, upgrade, nodeState(save, upgrade, available), onPick));
  }
  const core = layout === 'round' ? [svg('circle', { class: 'core', r: CORE_RADIUS })] : [];
  const labels = BRANCHES.map((branch) => branchLabel(layout, branch));
  const tree = element('tree-svg');
  tree.setAttribute('viewBox', layout === 'round' ? ROUND_VIEWBOX : gridViewBox(layout));
  tree.replaceChildren(...links, ...core, ...labels, ...nodes);
}

// 小さい画面では、木と購入の操作を画面に収めるために、残りをメニューへ移す
function placeMenuItems(small) {
  const items = [element('stats'), element('howto-open-tree'), element('erase-save')];
  element('tree-menu-open').hidden = !small;
  if (small) {
    element('tree-menu-body').append(...items);
    return;
  }
  const [stats, ...buttons] = items;
  element('tree-menu').close();
  element('stages').before(stats);
  element('panel').append(...buttons);
}

const multiplier = (value) => `×${value.toFixed(2)}`;

function statRows(stats) {
  const towers = Object.keys(TOWERS)
    .filter((type) => stats.unlocked[type])
    .map((type) => {
      const { dmg, rate } = stats.tower[type];
      return [TOWERS[type].name, `威力 ${multiplier(dmg * stats.globalDmg)}・速度 ${multiplier(rate)}`];
    });
  return [
    ['拠点 HP', String(stats.baseHp)],
    ['開始時の薪', String(stats.startGold)],
    ['火の粉の倍率', multiplier(stats.emberGain)],
    ['薪の倍率', multiplier(stats.goldGain)],
    ...towers,
  ];
}

function drawStats(stats, previousStats) {
  const previous = previousStats && new Map(statRows(previousStats));
  const cells = statRows(stats).flatMap(([label, value]) => {
    const changed = previous !== null && previous.get(label) !== value;
    const before = changed ? previous.get(label) : undefined;
    const text = before === undefined ? value : `${before} → ${value}`;
    const className = changed ? 'changed' : '';
    return [html('dt', label, className), html('dd', text, className)];
  });
  element('stats').replaceChildren(...cells);
}

function stageRecord(save, index) {
  if (isStageCleared(save, index)) return 'クリア済み';
  return save.bestWave[index] > 0 ? `最高 波 ${save.bestWave[index]}/${BAL.WAVE_COUNT}` : '';
}

function drawStages(save, selectedStage, onSelectStage) {
  const buttons = STAGES.slice(0, lastOpenStage(save) + 1).map((stage, index) => {
    const button = document.createElement('button');
    button.dataset.testid = `stage-${index + 1}`;
    button.append(html('span', `${index + 1}. ${stage.name}`), html('small', stageRecord(save, index)));
    button.setAttribute('aria-pressed', String(index === selectedStage));
    button.addEventListener('click', () => onSelectStage(index));
    return button;
  });
  element('stages').replaceChildren(...buttons);
}

// タッチでは選んでから買うので、買える強化を選んだあとは「買う」を指す
export function buyGuide(save) {
  const selected = isTouch() && UPGRADES.find((u) => u.id === selectedId);
  if (selected && nodeState(save, selected, availableUpgrades(save)) === 'affordable') {
    return { text: '「買う」をタップして強化しよう', pointsAtBuy: true };
  }
  return { text: `光っている強化を${tapWord()}して${isTouch() ? '選ぼう' : '買おう'}`, pointsAtBuy: false };
}

function guideText(save) {
  const { text, pointsAtBuy } = buyGuide(save);
  if (pointsAtBuy) return text;
  const available = availableUpgrades(save);
  if (available.length > 0 && !available.some((u) => u.cost <= save.embers)) return '出撃して火の粉を集めよう';
  return save.purchased.length === 0 ? text : '『出撃』でもう一度';
}

let lastDraw = null;

export function drawTree(save, options) {
  const { selectedStage, previousStats = null, onBuy, onSelectStage } = options;
  lastDraw = [save, { ...options, previousStats: null }];
  const layout = layoutKind();
  hideTooltip();
  placeMenuItems(layout !== 'round');
  element('tree-embers').textContent = save.embers;
  element('tree-count').textContent = `購入 ${save.purchased.length}/${UPGRADES.length}`;
  element('tree-guide').textContent = guideText(save);
  const select = (id) => {
    selectedId = id;
    drawTree(...lastDraw);
  };
  drawNodes(layout, save, isTouch() ? select : onBuy);
  drawDetail(save, onBuy);
  drawStats(computeStats(save.purchased), previousStats);
  drawStages(save, selectedStage, onSelectStage);
}

function redraw() {
  if (lastDraw && !element('tree-screen').hidden) drawTree(...lastDraw);
}

onLayoutChange(redraw);
element('tree-menu-open').addEventListener('click', () => element('tree-menu').showModal());
// 開いたまま画面が切り替わると、ページ全体が操作できなくなる
element('erase-save').addEventListener('click', () => element('tree-menu').close());
// メニューの中の Enter が、出撃のキー操作にならないようにする
element('tree-menu').addEventListener('keydown', (event) => event.stopPropagation());
