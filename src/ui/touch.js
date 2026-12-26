export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
export const tapWord = () => (isTouch() ? 'タップ' : 'クリック');
