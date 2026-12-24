/**
 * Night, day or what the system says: a setting of this browser, not of the save. The page's
 * head applies it before the first paint (index.html, catalog.html), styles.css reads it.
 */
export const appearances = ['night', 'day', 'system'] as const;
export type Appearance = (typeof appearances)[number];

const isAppearance = (value?: string): value is Appearance =>
  appearances.includes(value as Appearance);

export function currentAppearance(): Appearance {
  const { appearance } = document.documentElement.dataset;
  return isAppearance(appearance) ? appearance : 'night';
}

function markCurrent(root: ParentNode) {
  for (const button of root.querySelectorAll<HTMLElement>('button[data-appearance-choice]')) {
    const chosen = button.dataset.appearanceChoice === currentAppearance();
    button.setAttribute('aria-pressed', `${chosen}`);
  }
}

function choose(appearance: Appearance) {
  document.documentElement.dataset.appearance = appearance;
  markCurrent(document);
  try {
    localStorage.setItem('appearance', appearance);
  } catch {
    // a browser that stores nothing keeps the choice until the page is left
  }
}

export function connectAppearanceSelect(select: HTMLSelectElement) {
  select.value = currentAppearance();
  select.onchange = () => {
    if (isAppearance(select.value)) choose(select.value);
  };
}

export function connectAppearanceButtons(root: ParentNode) {
  for (const button of root.querySelectorAll<HTMLElement>('button[data-appearance-choice]')) {
    const choice = button.dataset.appearanceChoice;
    if (isAppearance(choice)) button.onclick = () => choose(choice);
  }
  markCurrent(root);
}
