/**
 * Whether the side menu stands open. The page's head says it before the first paint
 * (index.html), styles.css reads it, a wide screen keeps it for the next visit.
 */
const wideScreen = () => matchMedia('(min-width: 1024px)');

export const menuFillsTheScreen = () => !wideScreen().matches;

export const menuIsOpen = () => document.documentElement.dataset.menu === 'open';

const say = (open: boolean) => {
  document.documentElement.dataset.menu = open ? 'open' : 'closed';
};

function keptOpen() {
  try {
    return localStorage.getItem('menu') === 'open';
  } catch {
    return false;
  }
}

export function setMenu(open: boolean) {
  say(open);
  if (menuFillsTheScreen()) return;
  try {
    localStorage.setItem('menu', open ? 'open' : 'closed');
  } catch {
    // a browser that stores nothing starts with a closed menu
  }
}

/** calls back whenever the menu opens or closes, whoever did it; answers how to stop */
export function watchMenu(changed: () => void): () => void {
  const screen = wideScreen();
  const fitTheScreen = () => {
    say(screen.matches && keptOpen());
    changed();
  };
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ['data-menu'] });
  screen.addEventListener('change', fitTheScreen);
  return () => {
    observer.disconnect();
    screen.removeEventListener('change', fitTheScreen);
  };
}
