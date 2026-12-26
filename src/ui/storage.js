import { newSave, restoreSave } from '../sim/meta.js';

const SAVE_KEY = 'tomoshibi-save-v1';

export function loadSave() {
  try {
    const save = restoreSave(JSON.parse(localStorage.getItem(SAVE_KEY)));
    if (save) return { save, found: true };
  } catch {
    // 壊れたセーブは最初からにする
  }
  return { save: newSave(), found: false };
}

export function storeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // 保存の禁止や容量超過でも、描画ループを止めずに遊べるようにする
  }
}

export function eraseSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // 保存を禁止した環境でも、最初からにできるようにする
  }
}
