/** drawn by tools/planets; styles.css says where each lies */
export const planetPictures = [
  'ocean',
  'jungle',
  'lava',
  'ice',
  'desert',
  'rust',
  'moon',
  'sulphur',
  'crystal',
  'amber',
  'ringed',
  'azure',
] as const;

export type PlanetPicture = (typeof planetPictures)[number];
