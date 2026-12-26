// style.css の小さい画面のメディアクエリと同じ条件
const smallScreen = window.matchMedia('(max-width: 700px), (max-height: 500px)');
const coarsePointer = window.matchMedia('(pointer: coarse)');
const portrait = window.matchMedia('(orientation: portrait)');

export const isSmallScreen = () => smallScreen.matches;
export const isTouch = () => coarsePointer.matches;
export const isPortrait = () => portrait.matches;
export function onLayoutChange(callback) {
  for (const query of [smallScreen, coarsePointer, portrait]) query.addEventListener('change', callback);
}
export const tapWord = () => (isTouch() ? 'タップ' : 'クリック');
