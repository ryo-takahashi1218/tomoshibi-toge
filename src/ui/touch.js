// style.css の小さい画面のメディアクエリと同じ条件
export const SMALL_SCREEN = '(max-width: 700px), (max-height: 500px)';
export const isSmallScreen = () => window.matchMedia(SMALL_SCREEN).matches;
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
export const tapWord = () => (isTouch() ? 'タップ' : 'クリック');
