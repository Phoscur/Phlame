/**
 * Whether the page also shows the buildings that are far off yet. A setting of this browser, not of the
 * save. The page's head says it before the first paint (index.html), styles.css reads it.
 */
export const farBuildingsShow = () => document.documentElement.dataset.farBuildings === 'on';

export function showFarBuildings(show: boolean) {
  const value = show ? 'on' : 'off';
  document.documentElement.dataset.farBuildings = value;
  try {
    localStorage.setItem('far-buildings', value);
  } catch {
    // a browser that stores nothing keeps the choice until the page is left
  }
}
