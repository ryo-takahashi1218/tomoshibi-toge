import { STAGES } from '../sim/data.js';

const EMBER_COUNT_UP_SEC = 0.8;

const element = (id) => document.getElementById(id);
let countUp = null;

function drawWaveBar(reached, waveCount, previousBest) {
  const segments = Array.from({ length: waveCount }, (_, i) => {
    const segment = document.createElement('span');
    segment.className = i < reached ? 'segment reached' : 'segment';
    return segment;
  });
  const marks = [];
  if (previousBest > 0) {
    const mark = document.createElement('span');
    mark.className = 'best-mark';
    mark.textContent = '▲最高';
    mark.style.left = `${(previousBest / waveCount) * 100}%`;
    marks.push(mark);
  }
  element('result-bar').replaceChildren(...segments, ...marks);
}

export function drawResult({ result, waveCount, previousBest, outcome }) {
  const { gained, pity, newBest, firstClear } = outcome;
  const { victory, waveReached, kills, stageIndex } = result;
  const nextStage = firstClear ? STAGES[stageIndex + 1] : undefined;
  element('result-title').textContent = victory ? '夜が明けた' : 'かがり火が消えた…';
  element('result-wave').textContent = waveReached;
  element('result-wave-count').textContent = waveCount;
  drawWaveBar(waveReached, waveCount, previousBest);
  element('result-best').hidden = !newBest;
  element('result-kills').textContent = kills;
  element('result-embers').textContent = 0;
  element('result-pity').textContent = pity > 0 ? `残り火ボーナス +${pity}` : '';
  element('result-unlock').textContent = nextStage ? `次の峠『${nextStage.name}』が開いた` : '';
  countUp = { total: gained, elapsed: 0 };
}

export function advanceCountUp(seconds) {
  if (!countUp) return;
  countUp.elapsed += seconds;
  const ratio = Math.min(1, countUp.elapsed / EMBER_COUNT_UP_SEC);
  element('result-embers').textContent = Math.round(countUp.total * ratio);
  if (ratio === 1) countUp = null;
}
