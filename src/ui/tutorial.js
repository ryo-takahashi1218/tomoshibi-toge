export function tutorialStep({ active, screen, towerCount, leveledUp, canLevelUp, purchasedCount, canBuySomething }) {
  if (!active) return null;
  if (screen === 'run') {
    if (towerCount === 0) return 'build';
    if (towerCount === 1) return 'more';
    return !leveledUp && canLevelUp ? 'level' : null;
  }
  if (screen === 'result') return 'toTree';
  if (screen === 'tree') return purchasedCount === 0 && canBuySomething ? 'buy' : 'sortie';
  return null;
}
