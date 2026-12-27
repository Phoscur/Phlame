import { planetPictures, type PlanetPicture } from './planet.pictures';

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

/** FNV-1a, stirred at the end: without that, lists of related lengths would draw related places */
function placeOf(id: string) {
  let hash = 0x811c9dc5;
  for (const letter of id) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

interface Planet {
  id: string;
}

/**
 * The id of each planet draws one of the list, so it is the same in every place and after every start.
 * None is drawn twice as long as there are enough, and a planet that is founded later changes none.
 */
function drawnFor<T>(planets: readonly Planet[], list: readonly T[], use: string): T[] {
  const drawn: T[] = [];
  for (const { id } of planets) {
    const place = placeOf(id + use);
    const inTurn = list.map((_, step) => list[(place + step) % list.length]);
    drawn.push(inTurn.find((one) => !drawn.includes(one)) ?? inTurn[0]);
  }
  return drawn;
}

export interface GivenLook {
  /** what the planet is called until the player names it */
  name: string;
  picture: PlanetPicture;
}

/** how each planet of an empire looks, which nothing has to store */
export function givenLooks(planets: readonly Planet[]): GivenLook[] {
  const names = drawnFor(planets, planetNames, '');
  const pictures = drawnFor(planets, planetPictures, 'picture');
  return names.map((name, index) => ({ name, picture: pictures[index] }));
}

export const givenNames = (planets: readonly Planet[]) =>
  givenLooks(planets).map(({ name }) => name);
