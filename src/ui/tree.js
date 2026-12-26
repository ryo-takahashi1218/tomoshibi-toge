import { TOWERS, STAGES, UPGRADES, BAL } from '../sim/data.js';
import { availableUpgrades, computeStats, isStageCleared, lastOpenStage } from '../sim/meta.js';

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

const element = (id) => document.getElementById(id);

function branchAngle(key) {
  return -Math.PI / 2 + (Math.PI * 2 * BRANCHES.findIndex((b) => b.key === key)) / BRANCHES.length;
}

function branchPoint(key, along, side) {
  const angle = branchAngle(key);
  return {
    x: Math.cos(angle) * along - Math.sin(angle) * side,
    y: Math.sin(angle) * along + Math.cos(angle) * side,
  };
}

function nodePosition(id) {
  return branchPoint(id[0], ...NODE_PLACES[Number(id.slice(1))]);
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

function drawNode(save, upgrade, state, onBuy) {
  const { x, y } = nodePosition(upgrade.id);
  const node = svg('g', {
    class: 'node',
    transform: `translate(${x} ${y})`,
    'data-testid': `node-${upgrade.id}`,
    'data-state': state,
    'data-branch': upgrade.id[0],
  });
  const icon = svg('g', { class: 'icon' });
  icon.append(...ICONS[upgrade.id[0]].map(([tag, attributes]) => svg(tag, attributes)));
  node.append(svg('circle', { class: 'disc', r: NODE_RADIUS }), icon);
  if (state !== 'locked') node.append(svg('text', { y: NAME_Y }, upgrade.name));
  if (state === 'affordable' || state === 'poor') {
    node.append(svg('text', { class: 'cost', y: COST_Y }, `✦${upgrade.cost}`));
  }
  const lines = [upgrade.name, upgrade.desc, `費用 ${upgrade.cost}`, stateText(save, upgrade, state)];
  node.addEventListener('mousemove', (event) => showTooltip(event, lines));
  node.addEventListener('mouseleave', hideTooltip);
  node.addEventListener('click', () => onBuy(upgrade.id));
  return node;
}

function drawNodes(save, onBuy) {
  const available = availableUpgrades(save);
  const links = [];
  const nodes = [];
  for (const upgrade of UPGRADES) {
    const { x, y } = nodePosition(upgrade.id);
    const parents = upgrade.requires.length ? upgrade.requires.map(nodePosition) : [{ x: 0, y: 0 }];
    for (const parent of parents) {
      links.push(svg('line', { class: 'link', x1: parent.x, y1: parent.y, x2: x, y2: y }));
    }
    nodes.push(drawNode(save, upgrade, nodeState(save, upgrade, available), onBuy));
  }
  const labels = BRANCHES.map(({ key, name }) => {
    const { x, y } = branchPoint(key, BRANCH_LABEL_DISTANCE, BRANCH_LABEL_SIDE);
    return svg('text', { class: 'branch-name', 'data-branch': key, x, y: y + 5 }, name);
  });
  element('tree-svg').replaceChildren(...links, svg('circle', { class: 'core', r: CORE_RADIUS }), ...labels, ...nodes);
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

function guideText(save) {
  const available = availableUpgrades(save);
  if (available.length > 0 && !available.some((u) => u.cost <= save.embers)) return '出撃して火の粉を集めよう';
  return save.purchased.length === 0 ? '光っている強化をクリックして買おう' : '『出撃』でもう一度';
}

export function drawTree(save, { selectedStage, previousStats = null, onBuy, onSelectStage }) {
  hideTooltip();
  element('tree-embers').textContent = save.embers;
  element('tree-count').textContent = `購入 ${save.purchased.length}/${UPGRADES.length}`;
  element('tree-guide').textContent = guideText(save);
  drawNodes(save, onBuy);
  drawStats(computeStats(save.purchased), previousStats);
  drawStages(save, selectedStage, onSelectStage);
}
