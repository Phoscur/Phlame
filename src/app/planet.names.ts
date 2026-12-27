/** of at most ten letters, so that each stands in the large type on one line of a phone */
export const planetNames = [
  'Acheron',
  'Alcyone',
  'Altara',
  'Amberfall',
  'Anvil',
  'Arcady',
  'Ashmere',
  'Basalt',
  'Boreas',
  'Brimstone',
  'Caldera',
  'Calypso',
  'Candela',
  'Carmine',
  'Cinder',
  'Cobalt',
  'Corona',
  'Cygnet',
  'Duskmere',
  'Ember',
  'Equinox',
  'Fathom',
  'Ferrum',
  'Galena',
  'Glimmer',
  'Halcyon',
  'Haven',
  'Helios',
  'Hyperion',
  'Ignis',
  'Indigo',
  'Kelvin',
  'Lantern',
  'Lumen',
  'Lyra',
  'Magma',
  'Meridian',
  'Mirage',
  'Moraine',
  'Nimbus',
  'Nocturne',
  'Obsidian',
  'Ochre',
  'Onyx',
  'Opal',
  'Perihelion',
  'Phaeton',
  'Phosphor',
  'Pumice',
  'Quartz',
  'Rhea',
  'Saffron',
  'Selene',
  'Sirocco',
  'Solace',
  'Solstice',
  'Tephra',
  'Thule',
  'Umbra',
  'Verdigris',
  'Vesper',
  'Wildfire',
  'Zenith',
  'Zephyr',
] as const;

/** FNV-1a: ids that differ in one letter lead to places far apart */
const placeOf = (id: string) =>
  [...id].reduce(
    (hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193),
    0x811c9dc5,
  ) >>> 0;

/**
 * What each planet of an empire is called until the player names it. The id draws the name, so it is
 * the same in every place and after every start, and a planet that is founded later changes none.
 */
export function givenNames(planets: readonly { id: string }[]): string[] {
  const given: string[] = [];
  for (const { id } of planets) {
    const place = placeOf(id);
    const inTurn = planetNames.map((_, step) => planetNames[(place + step) % planetNames.length]);
    given.push(inTurn.find((name) => !given.includes(name)) ?? inTurn[0]);
  }
  return given;
}
