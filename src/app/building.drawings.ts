export const buildingStates = ['running', 'idle', 'building', 'halted'] as const;
/** what a level 0 shows, step by step */
export const siteStates = ['unbuilt', 'planned', 'building'] as const;
export type BuildingState = (typeof buildingStates)[number] | (typeof siteStates)[number];

const sceneWidth = 744;
const sceneHeight = 196;

type Pair = readonly [number, number];
/** where a part stands: x, y, width, height */
type Spot = readonly [number, number, number, number, 'below'?];
type Part = readonly [level: number, spot: Spot | null, art: string, lastLevel?: number];

export const partsAt = (parts: readonly Part[], level: number) =>
  parts.filter(([from, , , last = Infinity]) => from <= level && level <= last);

interface Drawing {
  /** what the land shows of its riches before anything is built */
  riches: string;
  site: string;
  parts: Part[];
  mast: Pair;
  /** the parts that move, each on a layer of its own above the still picture */
  moving: string;
}

const path = (kind: string, d: string) => `<path class="${kind}" d="${d}"/>`;
const disc = (kind: string, x: number, y: number, r: number) =>
  `<circle class="${kind}" cx="${x}" cy="${y}" r="${r}"/>`;
const oval = (kind: string, x: number, y: number, rx: number, ry: number) =>
  `<ellipse class="${kind}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const group = (kind: string, inner: string) => `<g class="${kind}">${inner}</g>`;
const beam = (d: string) => path('bm', d) + path('bi', d);
const times = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('');
const round = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

const grainNoise = (seed: number, i: number) => {
  let h = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const grain = (seed: number, n: number, [x0, x1]: Pair, [y0, y1]: Pair, slope: number) =>
  path(
    'f',
    times(n, (i) => {
      const x = Math.round(x0 + (x1 - x0) * grainNoise(seed, i));
      const y = Math.round(y0 + (y1 - y0) * grainNoise(seed + 7, i));
      const length = 5 + Math.round(9 * grainNoise(seed + 13, i));
      return `M${x} ${y}l${length} ${Math.round(length * slope)}`;
    }),
  );

interface Land {
  moon: readonly [x: number, y: number, r: number];
  far: string;
  folds: string;
  near: string;
  ground: string;
}

const SKY_LINES = Array.from({ length: 15 }, (_, i) => 8 + 7 * i);
const STARS =
  'M66 12h.1M105 48h.1M183 22h.1M248 14h.1M291 9h.1M438 9h.1M554 34h.1M604 16h.1M674 23h.1';

const landscape = ({ moon: [x, y, r], far, folds, near, ground }: Land) => {
  const [side, half, inner] = [round(x + r * 0.3), round(r * 0.954), round(r * 1.25)];
  return (
    path('sky', `M0 0H${sceneWidth}V${sceneHeight}H0z`) +
    path('sl', SKY_LINES.map((line) => `M0 ${line}H${sceneWidth}`).join('')) +
    path('star', STARS) +
    disc('sun', x, y, r) +
    path(
      'moon',
      `M${side} ${y - half}A${r} ${r} 0 0 1 ${side} ${y + half}A${inner} ${inner} 0 0 0 ${side} ${y - half}z`,
    ) +
    path('far', `${far}V${sceneHeight}H0z`) +
    path('f', folds) +
    path('near', `${near}V${sceneHeight}H0z`) +
    ground
  );
};
const soil = (edge: string) => path('soil', `${edge}V${sceneHeight}H0z`);

/** how the drawing of a building, 320 units wide, stands in the scene */
interface Frame {
  y: number;
  scaleY: number;
}
const FRAME_X = 217;
const SCALE_X = 0.97;
const inScene = ({ y, scaleY }: Frame, art: string) =>
  `<g transform="translate(${FRAME_X} ${y}) scale(${SCALE_X} ${scaleY})">${art}</g>`;

type Box = readonly [x: number, y: number, width: number, height: number];

const layer = (
  motion: string,
  part: string,
  [x, y, width, height]: Box,
  view: Box,
  art: string,
  style = '',
) =>
  `<svg class="phb-${motion}" data-moving="${part}" aria-hidden="true" viewBox="${view.join(' ')}" ` +
  `preserveAspectRatio="none" style="left:${round(x)}px;top:${round(y)}px;` +
  `width:${round(width)}px;height:${round(height)}px${style}">${art}</svg>`;

/** a piece of the drawing, lifted out of it onto its own layer */
const lifted = (motion: string, part: string, frame: Frame, box: Box, art: string) => {
  const [x, y, width, height] = box;
  const place: Box = [
    FRAME_X + x * SCALE_X,
    frame.y + y * frame.scaleY,
    width * SCALE_X,
    height * frame.scaleY,
  ];
  return layer(motion, part, place, box, art);
};

const windowPane = (state: BuildingState, x: number, y: number, w: number, h: number) =>
  state === 'halted'
    ? path('shut', `M${x} ${y}h${w}v${h}h${-w}zl${w} ${h}m0 ${-h}l${-w} ${h}`)
    : path('w', `M${x} ${y}h${w}v${h}h${-w}z`);

const lampPost = (x: number, y: number, h: number) =>
  path('o', `M${x} ${y}v${-h}h5`) +
  disc('w', x + 6, y - h + 2, 2.6) +
  disc('gl', x + 6, y - h + 2, 8);

const WHEEL_SCALE = 0.8;
const wheelAtOrigin = (r: number) => {
  const k = round(r * 0.7);
  return (
    disc('rim', 0, 0, r) +
    path(
      'd',
      `M${-r} 0h${2 * r}M0 ${-r}v${2 * r}M${-k} ${-k}l${2 * k} ${2 * k}m0 ${-2 * k}l${-2 * k} ${2 * k}`,
    ) +
    disc('e', 0, 0, 2.6)
  );
};
/** stays round in a drawing that is wider than high */
const stillWheel = ({ scaleY }: Frame, x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y}) scale(${round2(WHEEL_SCALE / SCALE_X)} ${round2(WHEEL_SCALE / scaleY)})">${wheelAtOrigin(r)}</g>`;
const turningWheel = (frame: Frame, x: number, y: number, r: number) => {
  const reach = r + 3;
  const half = reach * WHEEL_SCALE;
  const place: Box = [
    FRAME_X + x * SCALE_X - half,
    frame.y + y * frame.scaleY - half,
    2 * half,
    2 * half,
  ];
  return layer('turn', 'wheel', place, [-reach, -reach, 2 * reach, 2 * reach], wheelAtOrigin(r));
};

const PUFFS = 3;
const CLOUD = 'M7 21c-7-1-7-10 0-11c1-8 11-10 15-4c6-3 12 2 10 7c4 4 0 9-5 8z';
/** `x` and `y` are the mouth of the chimney */
const smoke = (frame: Frame, x: number, y: number, size: number) => {
  const [width, height] = [36 * size, 23 * size];
  const place: Box = [
    FRAME_X + x * SCALE_X - width / 2,
    frame.y + y * frame.scaleY - height * 0.8,
    width,
    height,
  ];
  return times(PUFFS, (i) =>
    layer(
      'smoke',
      'smoke',
      place,
      [0, 0, 36, 23],
      path('smoke', CLOUD),
      `;--share:${round2(i / PUFFS)}`,
    ),
  );
};

const signalMast = (state: BuildingState, x: number, y: number) => {
  const arms: Partial<Record<BuildingState, string>> = { running: 'l17-13', halted: 'l9 19' };
  const arm = arms[state] ?? 'h21';
  const top = y - 58;
  const lamp = state === 'halted' ? disc('b', x, top, 4.5) : disc('w', x, top, 4.5);
  const bolt =
    state === 'halted'
      ? path('sign', `M${x + 15} ${top - 5}l-7 11h6l-4 9l10-13h-6l4-7zM${x + 1} ${top + 13}l24-17`)
      : '';
  return group(
    'mast',
    path('t', `M${x} ${y}V${top + 5}M${x - 6} ${y}h12`) +
      path('d', `M${x - 3} ${y - 14}h6m-6-8h6m-6-8h6m-6-8h6`) +
      path('arm', `M${x} ${top + 12}${arm}`) +
      lamp +
      bolt,
  );
};

const survey = (x: number, y: number) =>
  path('o', `M${x} ${y - 30}l-10 30m10-30l10 30m-10-30v27`) +
  path('b', `M${x - 7} ${y - 38}h14v8h-14z`) +
  path('l', `M${x + 7} ${y - 34}h6`);

const litFacet = (x: number, y: number) => path('w', `M${x} ${y - 4}l4 3l-2 5l-5-1l-1-4z`);

const flagPeg = (x: number, y: number) =>
  path('o', `M${x} ${y}v-22`) + path('w', `M${x} ${y - 22}l12 4l-12 5z`);

const workLight = (x: number, y: number) =>
  disc('gl', x, y, 15) +
  disc('w', x, y, 4) +
  path('l', `M${x} ${y - 8}v-6M${x - 7} ${y - 4}l-5-4M${x + 7} ${y - 4}l5-4`);

const scaffold = ([x, y, w, h, place]: Spot) => {
  if (place === 'below') return workLight(x + w / 2, y + h / 2);
  const left = x - 5;
  const width = w + 10;
  const top = y - 6;
  const height = h + 6;
  const bays = Math.max(1, Math.round(width / 24));
  const lifts = Math.max(1, Math.round(height / 24));
  const bay = width / bays;
  const lift = height / lifts;
  const poles = times(bays + 1, (i) => `M${round(left + i * bay)} ${top + height}V${top - 5}`);
  const decks = times(lifts, (i) => `M${left - 4} ${round(top + i * lift)}h${width + 8}`);
  const braces = times(lifts, (i) => {
    const from = i % 2 ? left + width - bay : left;
    return `M${round(from)} ${round(top + (i + 1) * lift)}l${round(bay)} ${round(-lift)}`;
  });
  return (
    path('pole', poles) + path('deck', decks) + path('d', braces) + workLight(left + width, top - 9)
  );
};

type Draw = (level: number, state: BuildingState) => Drawing;
/** the middle and the upper edge of a small picture in the scene, and its scale */
export interface Focus {
  x: number;
  y: number;
  zoom: number;
}

interface Scene {
  frame: Frame;
  land: string;
  /** where a small picture looks at a level */
  focus: (level: number) => Focus;
  draw: Draw;
  /** the last level that looks different, when the drawing ends before the others */
  highest?: number;
}

const metalFrame: Frame = { y: 1.3, scaleY: 0.69 };
const metalLand = landscape({
  moon: [386, 26, 16],
  far: 'M0 85l44-26 35 13 54-41 48 32 43-12 38 24 48-37 40 33 55-20 62 26 61-30 45 12 48-35 77 40 46-19',
  folds:
    'M133 31l-23 32m23-32-8 36m185-15-17 23m17-23 10 26m311-41-16 30m16-30 18 24M44 59l-16 20m16-20 6 18',
  near: 'M0 94q68-24 137-9t118-1q64-23 142-4t138-1q65-19 122-6t87 1',
  ground:
    soil('M0 118l100-13 70 8 80-5 110 4 120-3 80 7 110-12 74 9') +
    path('f', 'M0 130q62-12 112-8m18 4 48-4m34-4 30 1m282 3 48 3m40-4 72-7m16 2 44-2') +
    grain(3, 34, [4, 736], [118, 190], 0.2),
});
const metalMine: Draw = (level, state) => {
  const running = state === 'running';
  const gallery = (from: number, to: number, y: number) => {
    const way = Math.sign(to - from);
    const props = Math.floor((Math.abs(to - from) - 6) / 14);
    return (
      path('tu', `M${from} ${y}H${to}q${4 * way} 5 0 11H${from}`) +
      path(
        'd',
        times(props, (i) => `M${from + way * (12 + i * 14)} ${y}v11`),
      ) +
      disc('w', from + way * 19, y + 3.5, 1.8)
    );
  };
  const shaft = (x: number, from: number, to: number) =>
    path('tu', `M${x - 7} ${from}V${to}h14V${from}`) + path('d', `M${x} ${from}V${to - 3}`);
  const cage = (x: number, y: number) =>
    path('b', `M${x - 4} ${y}h8v11h-8z`) + path('l', `M${x - 4} ${y}h8`);
  const cart = (x: number, y: number) =>
    path('b', `M${x} ${y - 11}h17l-3 8h-11z`) +
    path('e', `M${x + 2} ${y - 11}l4-4l4 2l3-2l3 4z`) +
    disc('b', x + 5, y - 2, 2) +
    disc('b', x + 12, y - 2, 2);
  const ore = (x: number, y: number) =>
    path('e', `M${x} ${y}l5-6l6 1l3 6l-5 4l-7-1z`) +
    path('d', `M${x + 5} ${y - 6}l1 6l8 0m-8 0l-2 4`);

  const buriedOre = [
    [22, 206],
    [60, 276],
    [290, 192],
    [168, 204],
    [12, 250],
    [304, 254],
  ]
    .map(([x, y]) => ore(x, y))
    .join('');
  const outcrop = (x: number, y: number) =>
    path('rock', `M${x} ${y}l9-17l14-7l13 5l11 10l8 9z`) +
    path('d', `M${x + 9} ${y - 17}l8 6l6-13m-6 13l-3 11m22-19l-5 10l8 9`) +
    path(
      'e',
      `M${x + 15} ${y - 9}l5-5l6 2l2 5l-6 4zM${x + 34} ${y - 5}l4-5l6 2l1 4zM${x + 23} ${y - 19}l4-3l4 2l-3 4z`,
    );
  const riches =
    buriedOre +
    outcrop(70, 172) +
    outcrop(196, 173) +
    ore(134, 172) +
    ore(176, 174) +
    ore(258, 172);

  const site =
    survey(172, 172) +
    flagPeg(94, 172) +
    flagPeg(144, 172) +
    path('ghostline', 'M111 174v24h14v-24M94 166h50') +
    path('b', 'M40 172q8-12 20-13q12 2 20 13z') +
    path('o', 'M70 166l9-22');

  const parts: Part[] = [
    [
      40,
      [140, 104, 66, 66],
      path('b', 'M140 172V139A33 33 0 0 1 206 139V172Z') +
        path('s', 'M140 172V139A33 33 0 0 1 173 106V172Z') +
        path('w', 'M150 136A23 23 0 0 1 171 116V136ZM175 116A23 23 0 0 1 196 136H175Z') +
        path('l', 'M140 139A33 33 0 0 1 206 139') +
        path('d', 'M157 136l14-14M189 136l-14-14M145 142h56') +
        path('l rays', 'M212 14l-5-6M243 17l6-5M202 28l-8-3M250 30l8-3'),
    ],
    [39, [138, 150, 70, 20], path('b', 'M138 172v-8h70v8z')],

    [
      35,
      [72, 84, 12, 60],
      path('b', 'M73 140L75 86H82L85 140Z') +
        path('t', 'M73 86h11') +
        path('d', 'M75 100h8m-8 14h9'),
    ],
    [
      20,
      [48, 46, 38, 124],
      path('b', 'M50 142L54 42H64L68 142Z') +
        path('s', 'M50 142L54 42H57L56 142Z') +
        path('t', 'M51 42h16') +
        path('d', 'M53 58h12m-12 18h13m-14 20h15m-15 20h15') +
        path('f', 'M58 44L56 134M60 44L59 134'),
    ],
    [
      19,
      [46, 148, 40, 22],
      path('b', 'M47 172V148H88V172Z') +
        path('d', 'M47 156h41M47 164h41M54 148v8m14-8v8m14-8v8M61 156v8m14-8v8'),
    ],
    [
      20,
      null,
      path('b', 'M47 172V148L60 135V148L74 135V148L88 135V172Z') +
        path('l', 'M60 135V148M74 135V148M88 135V172') +
        path('f', 'M50 151v20M53 150v10M56 150v6M50 146l9-9M64 146l9-9M78 146l9-9') +
        path(state === 'halted' ? 's' : 'w', 'M53 172v-9a6 6 0 0 1 12 0v9z') +
        disc('gl', 59, 165, 15),
    ],
    [22, [70, 150, 18, 14], windowPane(state, 70, 151, 5, 6) + windowPane(state, 79, 151, 5, 6)],

    [
      30,
      [246, 74, 66, 96],
      path('b', 'M244 66L284 102V116L244 80Z') +
        path('d', 'M252 73v14m8-7v14m8-7v14m8-6v13') +
        path('o', 'M262 172V96M268 172V101M262 150l6-14m-6-10l6-14'),
    ],
    [29, [274, 142, 38, 28], path('b', 'M276 172V140H312V172Z')],
    [
      30,
      null,
      path('b', 'M276 172V112L294 98L312 112V172Z') +
        path('s', 'M276 172V112L284 106V172Z') +
        path('t', 'M272 115L294 97L316 115') +
        path('d', 'M276 128h36M276 148h36M298 148v24') +
        path('f', 'M279 113v58M282 111v60M285 108v18') +
        windowPane(state, 288, 116, 12, 8) +
        windowPane(state, 287, 133, 5, 9) +
        windowPane(state, 299, 133, 5, 9),
    ],
    [
      37,
      [286, 84, 16, 14],
      path('o', 'M294 98V84') + disc('w', 294, 82, 3.4) + disc('gl', 294, 82, 11),
    ],

    [
      7,
      [20, 156, 28, 14],
      path('b', 'M18 173q8-15 18-17q8 2 12 16z') +
        path('f', 'M30 160l-6 10m10-13l-2 14m6-13l4 11') +
        path('s', 'M18 173q8-15 18-17q-8 6-7 17z'),
    ],

    [1, [96, 74, 46, 96], shaft(118, 172, 208)],
    [3, [58, 194, 54, 11, 'below'], gallery(113, 62, 194)],
    [5, [124, 194, 46, 11, 'below'], gallery(123, 168, 194)],
    [8, [44, 217, 68, 11, 'below'], shaft(118, 206, 231) + gallery(113, 46, 217)],
    [10, null, shaft(226, 172, 254)],
    [11, [233, 194, 48, 11, 'below'], gallery(231, 278, 194)],
    [12, [126, 217, 92, 11, 'below'], gallery(123, 221, 217)],
    [14, [233, 217, 64, 11, 'below'], gallery(231, 298, 217)],
    [15, [28, 240, 84, 11, 'below'], shaft(118, 229, 254) + gallery(113, 30, 240)],
    [18, [233, 240, 54, 11, 'below'], gallery(231, 290, 240)],
    [21, [126, 240, 92, 11, 'below'], gallery(123, 221, 240)],
    [23, [219, 254, 14, 22, 'below'], shaft(226, 252, 278)],
    [24, [160, 263, 58, 11, 'below'], gallery(221, 164, 263)],
    [26, [233, 263, 72, 11, 'below'], gallery(231, 304, 263)],
    [
      30,
      null,
      path('tu', 'M144 270q-5-11 10-12q20-4 36 0q14 1 13 10q1 14-14 15h-32q-12-1-13-13z') +
        path('e', 'M150 282l1-6l6-6l7 3l3-6l8-4l6 5l2 5l7-1l5 5l1 5z') +
        path(
          'bi',
          'M157 270l3 8l4-5m-4 5v4M175 263l-3 9l8 3l1-7m-9 4l-3 10m11-7l2 7M190 272l-3 6l1 4',
        ) +
        litFacet(160, 274) +
        litFacet(186, 272),
    ],
    [32, [58, 263, 54, 11, 'below'], shaft(118, 252, 278) + gallery(113, 78, 263)],
    [36, [52, 240, 20, 11, 'below'], cart(54, 251) + cart(262, 228)],
    [
      38,
      [252, 263, 40, 11, 'below'],
      litFacet(29, 205) +
        litFacet(297, 191) +
        litFacet(175, 203) +
        litFacet(311, 253) +
        litFacet(67, 275) +
        cart(262, 274),
    ],

    [
      2,
      [154, 140, 36, 30],
      path('b', 'M155 172V152L172 140L189 152V172Z') +
        path('s', 'M155 172V152L163 146V172Z') +
        path('t', 'M150 156L172 139L194 156') +
        path('l', 'M172 139L194 156') +
        windowPane(state, 176, 157, 8, 7) +
        path('d', 'M128 74L168 147M165 172v-13h7v13') +
        path('f', 'M158 153v18M161 150v21M164 148v10'),
    ],
    [9, [180, 122, 10, 26], path('b', 'M180 144V123H187V150Z') + path('t', 'M178 123h11')],

    [
      1,
      null,
      beam('M125 104L160 172') +
        beam('M97 172L112 97M139 172L124 97') +
        path('o', 'M101 150h34M106 126h24') +
        (running && level < 10 ? '' : stillWheel(metalFrame, 118, 81, 13)) +
        path('b', 'M103 94h30v6h-30z') +
        path('d', 'M118 100V190') +
        cage(118, 184) +
        path('l', 'M124 97L139 172'),
    ],
    [
      6,
      [98, 100, 40, 70],
      path('o', 'M99 160L130 127M137 160L106 127M107 124L126 102M129 124L110 102'),
    ],

    [
      10,
      [202, 30, 48, 140],
      beam('M240 92L272 172') +
        beam('M202 172L213 84M250 172L239 84') +
        path('o', 'M205 150h42M208 128h36M210 106h32') +
        path('d', 'M226 84V236') +
        beam('M213 63L226 43L239 63') +
        (running ? '' : stillWheel(metalFrame, 226, 42, 17)) +
        path('b', 'M206 62H246V84H206Z') +
        path('s', 'M206 62H214V84H206Z') +
        path('t', 'M201 62h50') +
        windowPane(state, 217, 69, 6, 8) +
        windowPane(state, 226, 69, 6, 8) +
        windowPane(state, 235, 69, 6, 8) +
        path('l', 'M239 84L250 172M201 62h50') +
        cage(226, 208),
    ],
    [
      17,
      [204, 88, 44, 82],
      path(
        'o',
        'M204 162L245 131M248 162L207 131M208 126L241 108M244 126L211 108M211 104l27-18M241 104l-27-18',
      ),
    ],
    [
      25,
      [252, 156, 18, 14],
      path('b', 'M252 172V158H268V172Z') + path('t', 'M249 158h22') + path('l', 'M230 174V250'),
    ],
    [31, [220, 6, 16, 18], path('o', 'M226 25V8') + path('w', 'M226 8l15 4l-15 5z')],
    [
      33,
      [184, 62, 18, 108],
      path('d', 'M206 64L192 172M206 74L197 172') + path('o', 'M189 172h11'),
    ],

    [
      4,
      [70, 160, 24, 10],
      path('t', 'M40 172H98') +
        path('d', 'M44 174v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3') +
        cart(72, 172),
    ],
    [13, [142, 148, 10, 22], lampPost(146, 172, 22)],
    [16, [140, 217, 24, 11, 'below'], cart(146, 228) + cart(64, 205)],
    [27, [276, 160, 34, 12], path('t', 'M268 173H318') + cart(272, 173) + cart(292, 174)],
    [
      28,
      [236, 184, 40, 10, 'below'],
      path('e', 'M283 200l6-5l7 3l-2 6l-8 1zM302 222l6-4l5 4l-4 6h-7z') + litFacet(290, 200),
    ],
    [
      34,
      [60, 206, 40, 10, 'below'],
      path('e', 'M40 219l5-5l6 4l-3 7l-8 1zM54 196l5-3l4 4l-3 5h-6z') + litFacet(46, 218),
    ],
  ];
  const wheel =
    level < 10 ? turningWheel(metalFrame, 118, 81, 13) : turningWheel(metalFrame, 226, 42, 17);
  const chimney =
    level < 9 ? '' : level < 20 ? smoke(metalFrame, 183, 121, 0.5) : smoke(metalFrame, 59, 41, 0.9);
  parts.unshift([1, null, buriedOre]);
  return { riches, site, parts, mast: [12, 172], moving: wheel + chimney };
};

const crystalFrame: Frame = { y: -20.6, scaleY: 0.58 };
const crystalLand = landscape({
  moon: [209, 48, 14],
  far: 'M0 92L38 58L62 74L116 26L150 72L196 50L232 80L286 44L330 82L392 60L440 80L516 52L556 72L618 28L654 70L700 46L744 78',
  folds:
    'M116 26l-20 34m20-34l-6 40m6-40l20 30M618 28l-18 32m18-32l-4 40m4-40l22 28M286 44l-14 24m14-24l10 26M38 58l-14 22m14-22l4 20M700 46l-10 22m10-22l14 20',
  near: 'M0 102L60 88L140 96L216 84L300 94L380 86L470 94L560 84L650 94L744 82',
  ground:
    soil('M0 112L110 106L240 109L372 104L500 108L640 104L744 110') +
    grain(5, 30, [4, 736], [114, 190], 0.15),
});
const crystalMine: Draw = (level, state) => {
  const running = state === 'running';
  interface Crystal {
    x: number;
    y: number;
    from: number;
    until: number;
    low: number;
    high: number;
    width: number;
    lean: number;
  }
  const facets = ({ x, y, from, until, low, high, width, lean }: Crystal) => {
    const t = clamp01((level - from) / (until - from));
    const tens = Math.floor(level / 10) / 4;
    const height = low + (high - low) * (0.6 * t + 0.4 * Math.min(1, tens * (from < 10 ? 1 : 1.2)));
    const w = width * (0.62 + 0.38 * t);
    const length = Math.hypot(lean, 100);
    const [ux, uy] = [lean / length, -100 / length];
    const at = (along: number, across: number) =>
      `${Math.round(x + ux * along - uy * across * w)} ${Math.round(y + uy * along + ux * across * w)}`;
    return { height, w, at };
  };
  /** the light that comes and goes on the upper half of a crystal */
  const gleam = (crystal: Crystal) => {
    const { height, w, at } = facets(crystal);
    const lit = path(
      'w',
      `M${at(height * 0.45, 0.22)}L${at(height - w * 0.95, 0.24)}L${at(height, 0.08)}L${at(height - w * 1.3, 0.5)}L${at(height * 0.45, 0.42)}z`,
    );
    const top = Math.round(crystal.y - height - 4);
    const box: Box = [crystal.x - 20, top, 50, Math.round(height * 0.6 + 8)];
    return lifted('gleam', 'gleam', crystalFrame, box, lit);
  };
  const crystal = (shape: Crystal) => {
    const { height, w, at } = facets(shape);
    const { from, width } = shape;
    const tip = at(height, 0.08);
    const [a, b, c, d] = [
      at(height - w * 1.5, -0.5),
      at(height - w * 1.15, -0.16),
      at(height - w * 0.95, 0.24),
      at(height - w * 1.3, 0.5),
    ];
    const [a0, b0, c0, d0] = [at(0, -0.42), at(0, -0.14), at(0, 0.2), at(0, 0.42)];
    const hatch = times(
      5,
      (i) =>
        `M${at(height * (0.12 + i * 0.15), -0.47)}L${at(height * (0.12 + i * 0.15) + w * 0.35, -0.2)}`,
    );
    const vein =
      level >= (from < 3 ? 16 : 25)
        ? path('core', `M${at(4, 0.04)}L${at(height * (0.3 + level / 90), 0.04)}`)
        : '';
    return (
      path('gem', `M${a0}L${a}L${tip}L${d}L${d0}z`) +
      path('s', `M${a0}L${a}L${tip}L${b}L${b0}z`) +
      path('h', `M${c0}L${c}L${tip}L${d}L${d0}z`) +
      vein +
      path('d', `M${b0}L${b}L${tip}L${c}L${c0}M${a}L${b}L${c}L${d}`) +
      (width > 17 ? path('f', hatch) : '') +
      path('l', `M${tip}L${d}L${at(height * 0.45, 0.5)}`)
    );
  };
  const ringBack = (x: number, y: number, rx: number, ry: number) =>
    path('t', `M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}`);
  const ringFront = (x: number, y: number, rx: number, ry: number) =>
    path(
      'b',
      `M${x - rx} ${y}A${rx} ${ry} 0 0 0 ${x + rx} ${y}v6A${rx} ${ry} 0 0 1 ${x - rx} ${y + 6}z`,
    ) +
    path('l', `M${x - rx} ${y}A${rx} ${ry} 0 0 0 ${x + rx} ${y}`) +
    path(
      'd',
      `M${x - rx} ${y - 8}A${rx} ${ry} 0 0 0 ${x + rx} ${y - 8}` +
        times(7, (i) => {
          const k = -0.9 + i * 0.3;
          return `M${round(x + rx * k)} ${round(y + ry * Math.sqrt(1 - k * k))}v-8`;
        }),
    );
  const shards = (x: number, y: number) =>
    path(
      'gem',
      `M${x} ${y}l2-9l5-4l3 6l-1 7zM${x + 8} ${y}l3-6l6-2l1 8zM${x - 9} ${y}l2-6l5 1l2 5z`,
    ) + path('l', `M${x + 7} ${y - 13}l3 6M${x + 17} ${y - 8}l1 8`);
  const cart = (x: number, y: number) =>
    path('gem', `M${x + 2} ${y - 11}l2-8l4-2l1 5l4-3l3 8z`) +
    path('b', `M${x} ${y - 12}h19l-3 9h-13z`) +
    disc('b', x + 5, y - 1, 2.4) +
    disc('b', x + 14, y - 1, 2.4);

  const mound =
    path(
      'rock',
      'M40 222L58 214L74 201L96 196L118 188L146 193L170 186L198 192L226 188L250 198L272 205L288 216L304 222Q236 232 170 231T40 222z',
    ) +
    path(
      's',
      'M40 222L58 214L74 201L96 196L88 212L94 227zM118 188L146 193L138 212L146 230L112 229L122 208zM198 192L226 188L218 208L228 229L198 231L206 211z',
    ) +
    path(
      't',
      'M40 222L58 214L74 201L96 196L118 188L146 193L170 186L198 192L226 188L250 198L272 205L288 216L304 222',
    ) +
    path(
      'd',
      'M96 196l-8 16l6 14M118 188l4 20l-10 20M146 193l-8 19l8 17M170 186l8 22l-6 22M198 192l8 19l-8 19M226 188l-8 20l10 20M250 198l-6 14l12 12M272 205l-4 10',
    ) +
    path(
      'f',
      'M50 219l12-3m-4-4l14-3m-7-5l16-3m-10 14l16-3M124 196l12 2m-12 5l11 2m-12 6l12 2m-14 5l16 2m-18 4l20 2M206 196l12-2m-10 8l10-2m-10 9l9-1m-11 9l14-2m-17 9l18-1',
    ) +
    grain(43, 14, [60, 280], [223, 238], 0.1);

  const sprout = { from: 0, until: 1 };
  const riches =
    crystal({ x: 170, y: 200, ...sprout, low: 34, high: 34, width: 20, lean: 6 }) +
    crystal({ x: 150, y: 202, ...sprout, low: 24, high: 24, width: 14, lean: -30 }) +
    crystal({ x: 206, y: 200, ...sprout, low: 22, high: 22, width: 13, lean: 28 }) +
    crystal({ x: 98, y: 206, ...sprout, low: 18, high: 18, width: 12, lean: -12 }) +
    group('land', mound);
  const site =
    riches +
    survey(262, 236) +
    flagPeg(98, 232) +
    flagPeg(222, 240) +
    path('ghostline', 'M98 230L160 244L222 238');

  const load =
    path('o', 'M88 98v18') +
    path('gem', 'M88 116l-8 8v18l8 7l8-7v-18z') +
    path('h', 'M88 116l8 8v18l-8 7z') +
    path('l', 'M88 116l8 8v18') +
    path('d', 'M88 116v33');
  const main = { x: 170, y: 206, from: 1, until: 40, low: 84, high: 150, width: 34, lean: 4 };
  const parts: Part[] = [
    [
      40,
      null,
      disc('gl', 177, 62, 38) +
        path('l rays', 'M159 50L138 44M164 44L148 34M190 44L206 34M195 50L216 44') +
        path('d rays', 'M160 58L148 58M168 42L162 37M186 42L192 37M194 58L206 58'),
    ],
    [
      28,
      [130, 100, 12, 80],
      path(
        'd',
        'M133 194V102M140 194V102' + times(6, (i) => `M133 ${192 - i * 15}l7-15m-7 0l7 15`),
      ),
    ],
    [
      29,
      [212, 100, 12, 80],
      path(
        'd',
        'M214 194V102M221 194V102' + times(6, (i) => `M214 ${192 - i * 15}l7-15m-7 0l7 15`),
      ),
    ],
    [38, [142, 66, 70, 34], path('d', 'M150 72L64 204M206 72L284 212')],
    [30, [136, 90, 82, 18], ringBack(177, 98, 44, 9)],
    [35, [152, 62, 52, 14], ringBack(178, 70, 27, 5.5)],
    [
      17,
      [72, 158, 26, 40],
      crystal({ x: 100, y: 206, from: 17, until: 40, low: 22, high: 48, width: 15, lean: -48 }),
    ],
    [
      23,
      [246, 160, 26, 40],
      crystal({ x: 244, y: 208, from: 23, until: 40, low: 22, high: 48, width: 15, lean: 46 }),
    ],
    [
      7,
      [92, 150, 30, 44],
      crystal({ x: 118, y: 206, from: 7, until: 40, low: 30, high: 82, width: 20, lean: -36 }),
    ],
    [
      11,
      [218, 150, 34, 44],
      crystal({ x: 226, y: 206, from: 11, until: 40, low: 28, high: 78, width: 19, lean: 36 }),
    ],
    [
      1,
      [146, 140, 48, 54],
      crystal({ x: 143, y: 206, from: 1, until: 40, low: 52, high: 116, width: 26, lean: -17 }),
    ],
    [
      3,
      [188, 144, 36, 50],
      crystal({ x: 201, y: 206, from: 3, until: 40, low: 32, high: 108, width: 25, lean: 18 }),
    ],
    [1, null, crystal(main)],
    [35, null, ringFront(178, 70, 27, 5.5)],
    [30, null, ringFront(177, 98, 44, 9)],
    [
      31,
      [136, 90, 82, 18],
      times(5, (i) => {
        const k = -0.8 + i * 0.4;
        const [x, y] = [Math.round(177 + 44 * k), Math.round(98 + 9 * Math.sqrt(1 - k * k))];
        return disc('w', x, y + 3, 2.4);
      }) + oval('gl', 177, 106, 50, 12),
    ],
    [
      5,
      [146, 158, 26, 36],
      crystal({ x: 158, y: 210, from: 5, until: 40, low: 26, high: 66, width: 17, lean: -9 }),
    ],
    [
      9,
      [182, 160, 24, 36],
      crystal({ x: 186, y: 210, from: 9, until: 40, low: 24, high: 58, width: 16, lean: 12 }),
    ],
    [
      39,
      [152, 56, 52, 14],
      disc('w', 157, 77, 2.4) + disc('w', 178, 79, 2.4) + disc('w', 199, 77, 2.4),
    ],
    [40, null, path('w', 'M177 56L185 82L176 90L167 80z')],
    [0, null, group('land', mound)],
    [36, [60, 188, 24, 20], shards(72, 212) + shards(236, 216)],
    [
      6,
      [230, 190, 24, 30],
      path('o', 'M232 224L246 198M240 226L254 200') +
        path('d', 'M234 220l8 2m-6-7l8 2m-6-7l8 2m-5-7l8 2'),
    ],
    [
      34,
      [220, 132, 12, 62],
      path('d', 'M223 196V134M229 196V134' + times(8, (i) => `M223 ${190 - i * 7}h6`)),
    ],
    [
      2,
      [98, 200, 34, 26],
      path('b', 'M98 226V210A16 15 0 0 1 130 210V226z') +
        path('hole', 'M103 226V211A11 11 0 0 1 125 211V226z') +
        disc('w', 114, 203, 2.4) +
        disc('gl', 114, 206, 14) +
        path('l', 'M98 210A16 15 0 0 1 130 210'),
    ],
    [
      4,
      [60, 228, 40, 20],
      path('o', 'M109 226Q100 236 44 243M119 226Q114 243 58 250') +
        path('d', 'M106 230l11 4m-18 0l10 6m-20-3l9 6m-20-4l8 7m-18-6l6 7') +
        cart(66, 247),
    ],
    [
      8,
      [136, 232, 100, 24],
      oval('pit', 192, 246, 56, 13) +
        path(
          'd',
          times(11, (i) => {
            const k = -0.92 + i * 0.184;
            return `M${round(192 + 56 * k)} ${round(246 - 13 * Math.sqrt(1 - k * k))}v5`;
          }),
        ),
    ],
    [12, [148, 240, 80, 14], oval('pit', 193, 248, 42, 9)],
    [
      18,
      [162, 244, 60, 12],
      oval('pit', 194, 250, 28, 6) + path('d', 'M140 240l12 6m-8-9l12 6m2 1l8 4m-4-7l8 4'),
    ],
    [
      24,
      [178, 236, 34, 16],
      path('gem', 'M186 254l2-13l5-5l3 8l-1 10z') + path('l', 'M193 236l3 8'),
    ],
    [
      33,
      [186, 230, 30, 20],
      path('gem', 'M198 254l3-20l7-5l4 9l-2 16zM174 253l1-10l4-3l2 12z') +
        path('l', 'M208 229l4 9') +
        oval('gl', 194, 248, 34, 12),
    ],
    [13, [136, 206, 14, 24], lampPost(144, 238, 24)],
    [14, [112, 230, 30, 14], shards(120, 244)],
    [
      10,
      [22, 84, 80, 136],
      beam('M42 226V84') +
        path('o', 'M37 226V90M47 226V90') +
        path(
          'd',
          times(8, (i) => `M37 ${218 - i * 16}l10-16m-10 0l10 16`),
        ) +
        path('t', 'M18 92H106M42 72V92') +
        path('s', 'M18 92h6v15h-6z') +
        path('o', 'M42 73L102 92M42 73L20 92M18 98H104') +
        path('d', 'M52 92l6 6l6-6l6 6l6-6l6 6l6-6l6 6l6-6M22 98l6-6l6 6') +
        path('b', 'M18 92h14v15h-14z') +
        path('t', 'M30 228h26') +
        (running ? '' : load) +
        path('l', 'M42 73L102 92'),
    ],
    [15, [34, 100, 22, 18], path('b', 'M48 100h14v14h-14z') + windowPane(state, 52, 103, 7, 6)],
    [32, [100, 78, 40, 24], path('d', 'M104 94Q120 104 134 101')],
    [
      19,
      [246, 206, 62, 28],
      path('b', 'M246 240V214H310V240Z') +
        path('d', 'M246 222h64M246 231h64M256 214v8m16-8v8m16-8v8M264 222v9m16-9v9m16-9v9'),
    ],
    [
      20,
      [244, 188, 66, 50],
      disc('rim', 264, 206, 17) +
        path(
          'd',
          times(12, (i) => {
            const angle = (Math.PI * i) / 6;
            return `M${round(264 + 13 * Math.cos(angle))} ${round(206 + 13 * Math.sin(angle))}L${round(264 + 17 * Math.cos(angle + 0.2))} ${round(206 + 17 * Math.sin(angle + 0.2))}`;
          }),
        ) +
        path('b', 'M244 242V210H280L288 194H312V242Z') +
        path('s', 'M244 242V210H254V242Z') +
        path('t', 'M240 210H281L289 193H316') +
        path('l', 'M281 210L289 193H316') +
        windowPane(state, 292, 200, 14, 8) +
        path('hole', 'M250 242v-19h16v19z') +
        path('d', 'M280 210v32M250 223h16M284 214h28') +
        path('f', 'M246 212v29M248 212v29M252 212v8M256 212v8M286 236h24M286 239h24'),
    ],
    [
      21,
      [240, 242, 30, 16],
      path('o', 'M252 242Q252 250 236 257M266 242Q266 252 250 260') +
        path('d', 'M252 245h14m-15 3h14m-16 3h13m-17 3h13'),
    ],
    [22, [272, 240, 24, 14], cart(274, 251)],
    [
      26,
      [282, 214, 30, 20],
      windowPane(state, 285, 219, 7, 11) + windowPane(state, 296, 219, 7, 11),
    ],
    [27, [294, 170, 16, 20], path('b', 'M300 193V176h7v17z') + path('t', 'M298 176h11')],
    [37, [294, 236, 26, 14], shards(306, 252)],
    [16, [150, 100, 44, 94], ''],
    [25, [126, 120, 100, 74], ''],
  ];
  const crane = level < 10 ? '' : lifted('swing', 'load', crystalFrame, [76, 97, 24, 55], load);
  const other = level < 27 ? gleam(main) : smoke(crystalFrame, 303, 174, 0.5);
  return { riches, site, parts, mast: [14, 238], moving: crane + other };
};

const liquidFrame: Frame = { y: -8, scaleY: 0.56 };
const liquidLand = landscape({
  moon: [231, 50, 15],
  far: 'M0 82Q60 50 132 68T268 60T404 64T540 52T660 62T744 48',
  folds: 'M96 60q18 4 30 14M300 56q-22 6-30 16M536 53q20 4 30 16M700 54q-16 4-24 14',
  near: 'M0 98Q100 80 210 92T400 86T580 94T744 84',
  ground:
    grain(21, 26, [4, 736], [92, 104], 0.1) +
    path('water', `M0 110.700H${sceneWidth}V${sceneHeight}H0z`) +
    path(
      'ripple',
      'M284 122h22m70 3h34m52-6h26m44 5h42m30-7h36m-20 13h44m18-9h40M560 134h60m24 3h50M330 133h40m50 4h60',
    ) +
    path('soil', 'M0 104L120 102L228 106L262 107L260 113L270 120L258 128L266 140L250 196H0z') +
    path('o', 'M0 104L120 102L228 106L262 107L260 113L270 120L258 126') +
    grain(17, 22, [6, 240], [112, 188], 0.1),
});
const liquidSynthesizer: Draw = (level, state) => {
  const base = 206;
  const wet = state === 'running';
  const vessel = (x: number, w: number, shoulder: number, dome: number, bands: number[]) => {
    const right = x + w;
    return (
      path(
        'b',
        `M${x} ${base}V${shoulder}Q${x} ${dome} ${x + w / 2} ${dome}Q${right} ${dome} ${right} ${shoulder}V${base}z`,
      ) +
      path(
        's',
        `M${x} ${base}V${shoulder}Q${x} ${dome} ${x + w / 2} ${dome}Q${round(x + w * 0.24)} ${dome + 4} ${round(x + w * 0.24)} ${shoulder}V${base}z`,
      ) +
      path('h', `M${round(x + w * 0.66)} ${base}V${shoulder}h${round(w * 0.14)}V${base}z`) +
      path(
        'f',
        [0.08, 0.17, 0.3, 0.42]
          .map((k) => `M${round(x + w * k)} ${base - 2}V${shoulder + 2}`)
          .join(''),
      ) +
      path('d', bands.map((y) => `M${x} ${y}q${w / 2} ${round(w * 0.14)} ${w} 0`).join('')) +
      path(
        'l',
        `M${x + w / 2} ${dome}Q${right} ${dome} ${right} ${shoulder}V${round(shoulder + (base - shoulder) * 0.6)}`,
      )
    );
  };
  const sightGlass = (x: number, y: number, h: number, fill: number) => {
    const depth = round(h * (state === 'halted' ? 0.12 : fill));
    return (
      path('hole', `M${x} ${y}h8v${h}h-8z`) +
      path('fluid', `M${x + 1} ${y + h - depth}h6v${depth - 1}h-6z`) +
      path('o', `M${x} ${y}h8v${h}h-8z`)
    );
  };
  const quay = (from: number, to: number) => {
    const arches = Math.floor((to - from) / 24);
    return (
      path('b', `M${from} ${base}H${to}V230H${from}z`) +
      path(
        'hole',
        times(arches, (i) => `M${from + 5 + i * 24} 230v-7a7 7 0 0 1 14 0v7z`),
      ) +
      path('f', `M${from} 211H${to}`) +
      path('t', `M${from} ${base}H${to}`)
    );
  };
  const pipe = (d: string) => path('pipe', d) + path('pipein', d);
  const balcony = (y: number) =>
    path('b', `M131 ${y}h38v4h-38z`) +
    path('d', `M131 ${y - 8}h38M131 ${y}v-8m9 8v-8m20 8v-8m9 8v-8`) +
    path('l', `M131 ${y}h38`);
  const towerHalf = (y: number) => Math.sqrt(400 + ((y - 122) * 0.31) ** 2);
  const coolingTower = (top: number) => {
    const rows: number[] = [];
    for (let y = base; y > top; y -= 12) rows.push(y);
    rows.push(top);
    const edge = (side: number) => rows.map((y) => `${round(278 + side * towerHalf(y))} ${y}`);
    const rim = round(towerHalf(top));
    const shade = rows.map((y) => `${round(278 - 0.45 * towerHalf(y))} ${y}`);
    return (
      path('b', `M${edge(-1).join('L')}L${edge(1).reverse().join('L')}z`) +
      path('s', `M${edge(-1).join('L')}L${shade.reverse().join('L')}z`) +
      path(
        'f',
        [-0.8, -0.65, -0.3, -0.1]
          .map((k) => `M${rows.map((y) => `${round(278 + k * towerHalf(y))} ${y}`).join('L')}`)
          .join(''),
      ) +
      path(
        'd',
        rows
          .slice(1, -1)
          .filter((_, i) => i % 2)
          .map((y) => {
            const half = round(towerHalf(y));
            return `M${278 - half} ${y}a${half} 5 0 0 0 ${2 * half} 0`;
          })
          .join(''),
      ) +
      oval('pit', 278, top, rim, 5.5) +
      path('l', `M${edge(1).slice(-5).join('L')}`)
    );
  };

  const riches =
    path(
      'ripple',
      'M84 224a22 7 0 1 0 44 0a22 7 0 1 0-44 0M94 224a12 3.500 0 1 0 24 0a12 3.500 0 1 0-24 0M184 228a26 8 0 1 0 52 0a26 8 0 1 0-52 0M196 228a14 4 0 1 0 28 0a14 4 0 1 0-28 0',
    ) + times(3, (i) => disc('fluid', [106, 210, 214][i], [223, 228, 219][i], [2.6, 3, 1.8][i]));

  const site =
    group(
      'land',
      path('soil', 'M46 212L120 206H250L320 210V226Q250 234 180 228T46 232z') +
        path('o', 'M46 232Q110 224 180 228T320 226'),
    ) +
    survey(148, 214) +
    flagPeg(70, 218) +
    flagPeg(116, 216) +
    flagPeg(222, 220) +
    path('ghostline', 'M70 216L116 214L116 178H70z') +
    path('water', 'M176 217q14-6 32 0q-12 6-32 0z');

  const fill = 0.25 + 0.07 * (level % 10);
  const towerTop = [186, 164, 140, 112, 80][Math.max(0, Math.min(4, level - 26))];

  const parts: Part[] = [
    [
      40,
      [98, 34, 36, 168],
      path('b', 'M103 206V52Q103 36 117 36Q131 36 131 52V206z') +
        path('s', 'M103 206V52Q103 36 117 36Q110 40 110 52V206z') +
        path(
          'd',
          times(7, (i) => `M103 ${60 + i * 16}q14 4 28 0`),
        ) +
        path('l', 'M117 36Q131 36 131 52V96') +
        path('t', 'M117 36V24') +
        disc('w', 117, 22, 3.4) +
        disc('gl', 117, 22, 13) +
        path('b', 'M130 74Q136 62 142 74V80H130z') +
        windowPane(state, 113, 56, 8, 10),
    ],
    [26, [246, 182, 64, 22], coolingTower(towerTop)],
    [27, [250, 160, 58, 44], ''],
    [28, [254, 136, 50, 68], ''],
    [29, [256, 110, 46, 94], ''],
    [30, [252, 78, 52, 126], path('t', 'M254 80a24 5.5 0 0 0 48 0')],

    [1, null, quay(46, 118)],
    [5, null, quay(94, 176)],
    [14, [178, 208, 66, 20], quay(168, 248)],
    [24, [250, 208, 60, 20], quay(238, 320)],
    [
      31,
      [248, 184, 60, 20],
      path(
        'o',
        times(6, (i) => `M${247 + i * 11} 206l5.500-16l5.500 16`),
      ),
    ],

    [
      10,
      [134, 58, 32, 144],
      vessel(138, 25, 76, 60, [92, 122, 152, 182]) +
        path('t', 'M150 60V48') +
        path('l', 'M145 48h11') +
        path('shore', 'M144 236h13m-9 6h14'),
    ],
    [
      9,
      [136, 184, 30, 20],
      path('b', 'M134 206V190H167V206z') + path('d', 'M139 206v-16m8 16v-16m8 16v-16m7 16v-16'),
    ],
    [11, [130, 164, 40, 14], balcony(174)],
    [12, [130, 136, 40, 14], balcony(146)],
    [15, [130, 108, 40, 14], balcony(118)],
    [17, [130, 82, 40, 14], balcony(90)],
    [13, [160, 72, 18, 130], pipe('M163 82h9v118')],

    [
      1,
      [46, 138, 48, 66],
      vessel(48, 46, 158, 138, [160, 176, 192]) + path('t', 'M71 138v-7m-6 0h12'),
    ],
    [
      4,
      [84, 150, 14, 54],
      path('o', 'M96 206V152q0-8-8-8M101 206V152q0-14-14-12') +
        path(
          'd',
          times(8, (i) => `M96 ${200 - i * 6}h5`),
        ),
    ],
    [5, [102, 164, 28, 40], vessel(106, 24, 178, 166, [180, 194])],
    [6, [74, 118, 46, 44], pipe('M71 132V122H118V166')],
    [3, [58, 164, 12, 32], sightGlass(66, 166, 30, fill)],
    [16, [112, 182, 12, 20], sightGlass(114, 183, 17, fill)],
    [37, [48, 122, 22, 18], path('b', 'M54 144V126h7v15z') + path('t', 'M52 126h11')],

    [18, [184, 176, 50, 28], beam('M188 206L193 166M230 206L225 166M209 206V178')],
    [19, [182, 150, 54, 20], path('b', 'M180 158h58v5h-58z')],
    [
      20,
      [178, 114, 62, 90],
      disc('b', 209, 144, 31) +
        path('s', 'M209 113A31 31 0 0 0 209 175A46 46 0 0 1 209 113z') +
        path('h', 'M222 120Q236 132 234 152Q226 142 218 126z') +
        path('d', 'M179 138q30 9 60 0M179 152q30 9 60 0M186 124q23 7 46 0M187 166q22 7 44 0') +
        path('f', 'M196 117Q178 144 196 172M190 120Q170 144 190 168M203 114Q188 144 203 174') +
        path('t', 'M178 160h62M209 113v-8m-6 0h12') +
        path('shore', 'M196 237h24m-16 6h22') +
        path('l', 'M209 113A31 31 0 0 1 238 154') +
        path('o', 'M188 206L193 170M230 206L225 170'),
    ],
    [21, [164, 92, 48, 22], pipe('M163 98H209V106')],
    [
      22,
      [226, 118, 22, 84],
      path('o', 'M240 206V128M247 206V128M236 128h14M236 160h11') +
        path(
          'd',
          times(7, (i) => `M240 ${204 - i * 11}l7-11m-7 0h7`),
        ) +
        path('l', 'M236 128h14'),
    ],
    [23, [202, 126, 14, 32], sightGlass(205, 126, 30, fill)],
    [33, [146, 156, 12, 30], sightGlass(147, 128, 16, fill) + sightGlass(147, 156, 16, fill)],
    [
      34,
      [138, 34, 26, 18],
      path('b', 'M147 48V36h7v12z') +
        (state === 'halted'
          ? ''
          : path('w', 'M150.500 34q-7-7 0-17q8 10 0 17z') + disc('gl', 150, 27, 14)),
    ],

    [
      2,
      [54, 210, 20, 26],
      pipe('M60 206V218H54V224') +
        (wet ? path('fluid', 'M51 224h6v11h-6z') + path('ripple', 'M42 236h24m-18 4h12') : ''),
    ],
    [
      7,
      [120, 188, 20, 16],
      path('o', 'M94 198h12M130 198h8') +
        disc('rim', 100, 198, 5.5) +
        path('d', 'M94.500 198h11m-5.500-5.500v11'),
    ],
    [
      8,
      [70, 226, 62, 18],
      path('o', 'M78 235v10M96 235v10M114 235v10M128 235v10') +
        path('d', 'M78 237l18 8m0-8l-18 8M114 237l14 8') +
        path('b', 'M72 230H134V235H72z') +
        path('l', 'M72 230H134'),
    ],
    [25, [118, 206, 14, 24], lampPost(122, 230, 24)],
    [
      32,
      [252, 212, 30, 28],
      pipe('M262 206V224M276 206V224') +
        (wet
          ? path('fluid', 'M259 224h6v12h-6zM273 224h6v12h-6z') +
            path('ripple', 'M250 237h40m-32 4h24')
          : ''),
    ],
    [
      35,
      [146, 214, 72, 24],
      path('b', 'M144 227H222L212 240H154z') +
        path('s', 'M150 235h66l-4 5h-58z') +
        path('b', 'M156 227v-8q9-6 18 0v8zM178 227v-8q9-6 18 0v8z') +
        path('b', 'M200 227v-15h13v15z') +
        path('l', 'M144 227H222') +
        path('ripple', 'M136 242h96'),
    ],
    [
      36,
      [198, 200, 18, 14],
      windowPane(state, 203, 215, 7, 5) +
        path('o', 'M206 212v-12') +
        disc('w', 206, 199, 2.6) +
        disc('gl', 206, 199, 9),
    ],
    [
      38,
      [100, 180, 32, 24],
      path('b', 'M100 206v-10h6v10zM129 206v-14h6v14z') + path('t', 'M99 196h8m21-4h8'),
    ],
    [
      39,
      [100, 150, 32, 54],
      path('o', 'M103 206V148H131V206') + path('d', 'M103 160l28 14m-28 0l28-14'),
    ],
  ];
  const depth = 30 * fill * liquidFrame.scaleY;
  const bubbles = times(2, (i) =>
    layer(
      'bubble',
      'bubbles',
      [FRAME_X + (68.2 + 2.6 * i) * SCALE_X, liquidFrame.y + 196 * liquidFrame.scaleY - 4, 3, 3],
      [0, 0, 3, 3],
      disc('bub', 1.5, 1.5, 1.2 + 0.2 * i),
      `;--share:${i / 2};--climb:${round(1 - depth)}px`,
    ),
  );
  const steam =
    level < 6
      ? smoke(liquidFrame, 71, 129, 0.5)
      : level >= 30
        ? smoke(liquidFrame, 278, 80, 1.1)
        : level >= 10
          ? smoke(liquidFrame, 150, 47, 0.5)
          : '';
  return { riches, site, parts, mast: [20, 218], moving: (level < 3 ? '' : bubbles) + steam };
};

const solarFrame: Frame = { y: -16.6, scaleY: 0.7 };
const solarLand = landscape({
  moon: [342, 26, 17],
  far: 'M0 76L58 66L112 72L150 54L206 58L232 74L306 66L372 74L446 64L520 72L566 50L622 54L650 70L744 60',
  folds: 'M150 54l-12 18m12-18l4 20M206 58l8 16M566 50l-10 20m10-20l4 22M622 54l10 16',
  near: 'M0 88Q120 74 260 84T520 82T744 78',
  ground:
    soil('M0 98Q180 88 372 93T744 90') +
    path('d', 'M0 98Q180 88 372 93T744 90') +
    path(
      'f',
      'M0 106Q180 97 372 101T744 98M0 116Q180 108 372 111T744 108M0 129Q180 121 372 124T744 121M0 146Q180 139 372 142T744 138',
    ) +
    grain(41, 34, [4, 736], [100, 190], 0.06),
});
const solarPlant: Draw = (level, state) => {
  /** the field, from the front to the back: where a row stands, how wide and how deep it is */
  const ROWS = [
    { y: 203.5, s: 0.62, depth: 16 },
    { y: 186.5, s: 0.54, depth: 13 },
    { y: 172, s: 0.45, depth: 9.5 },
  ];
  /** the level that sets a table up, and its place in the row */
  const FIELD: Pair[][] = [
    [
      [1, 122],
      [2, 172],
      [4, 72],
      [9, 222],
      [12, 22],
      [18, 272],
    ],
    [
      [5, 128],
      [6, 172],
      [8, 84],
      [11, 40],
      [14, 216],
      [29, 260],
    ],
    [
      [15, 171],
      [15, 134],
      [21, 97],
      [25, 208],
      [31, 245],
      [36, 60],
    ],
  ];
  const tableLines = (row: number, x: number) => {
    const { y, s, depth } = ROWS[row];
    const at = (u: number, v: number) =>
      `${round(x + s * (56 * u + 20 * v))} ${round(y + depth * (v - 1 - 0.22 * u))}`;
    const line = (a: Pair, b: Pair) => `M${at(...a)}L${at(...b)}`;
    const lower = Math.max(2, Math.round(4 * s));
    const cross = row > 1 ? [0.33, 0.67] : [0.25, 0.5, 0.75];
    return {
      s: `M${at(0.02, 1.1)}L${at(1, 1.1)}L${at(1.2, 1.35)}L${at(0.25, 1.35)}z`,
      o: `M${at(0.2, 0.9)}v${round(8 * s)}M${at(0.82, 0.9)}v${round(10 * s)}`,
      cell: `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}L${at(0, 1)}z`,
      b: `M${at(0, 1)}L${at(1, 1)}v${lower}L${at(0, 1).split(' ')[0]} ${y + lower}z`,
      glint: `M${at(0.5, 0)}L${at(0.75, 0)}L${at(0.5, 1)}L${at(0.25, 1)}z`,
      d: line([0, 0.5], [1, 0.5]) + cross.map((u) => line([u, 0], [u, 1])).join(''),
      l: row > 1 ? line([0, 0], [1, 0]) : `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}`,
    };
  };
  const tables = (row: number, xs: number[]) => {
    const drawn = xs.map((x) => tableLines(row, x));
    return (['s', 'o', 'cell', 'b', 'glint', 'd', 'l'] as const)
      .filter((kind) => (kind !== 'glint' || state !== 'halted') && drawn[0][kind])
      .map((kind) => path(kind, drawn.map((lines) => lines[kind]).join('')))
      .join('');
  };
  const boxOf = (row: number, x: number): Spot => {
    const { y, s, depth } = ROWS[row];
    return [round(x), round(y - depth * 1.22), round(76 * s), round(depth * 1.4)];
  };
  const pylon = (x: number, y: number, h: number) => {
    const w = h * 0.13;
    const top = y - h;
    return (
      path(
        'o',
        `M${round(x - w)} ${y}L${x} ${top}L${round(x + w)} ${y}M${round(x - w * 1.5)} ${round(top + h * 0.2)}H${round(x + w * 1.5)}M${round(x - w * 1.1)} ${round(top + h * 0.38)}H${round(x + w * 1.1)}`,
      ) +
      path(
        'd',
        times(3, (i) => {
          const low = w * (1 - i * 0.22);
          const high = w * (0.78 - i * 0.22);
          const yLow = y - h * i * 0.22;
          return `M${round(x - low)} ${round(yLow)}L${round(x + high)} ${round(yLow - h * 0.22)}M${round(x + low)} ${round(yLow)}L${round(x - high)} ${round(yLow - h * 0.22)}`;
        }),
      )
    );
  };

  const TOWER = 266;
  const beams = path(
    'ray',
    'M146 194L266 58M196 194L266 58M152 178L266 58M100 194L266 58M246 194L266 58',
  );
  const standing = FIELD.flatMap((places, row) =>
    places.filter(([at]) => at <= level).map(([, x]) => tableLines(row, x)),
  );

  const riches =
    path('shore', 'M58 196h34m20-6h26m44 8h30m22-10h28M96 203h22m84 1h26M150 180h20') +
    path('f', 'M20 184h64M120 180h90M236 186h70M52 196h110M190 199h96');
  const site =
    path('ghostline', 'M122 188L157 184L169 200L134 204zM172 188L207 184L219 200L184 204z') +
    survey(92, 198) +
    flagPeg(122, 188) +
    flagPeg(219, 200) +
    path('b', 'M262 196v-14l12-5l14 4v14l-13 5z') +
    path('d', 'M262 182l13 5l13-6m-13 6v13');
  const DISH_UP = -60;
  const dish = (art: string) => `<g transform="translate(0 ${DISH_UP})">${art}</g>`;

  const parts: Part[] = [
    [24, [200, 116, 16, 46], pylon(206, 164, 44)],
    [
      10,
      [94, 90, 86, 74],
      path(
        'd',
        'M-224 128Q-40 168 94 146M136 138Q150 124 151 105M181 105Q235 145 320 126Q430 150 544 112',
      ) +
        pylon(166, 166, 76) +
        path('b', 'M94 170V146L106 136H136V170z') +
        path('s', 'M94 170V146L106 136V170z') +
        path('t', 'M91 148L105 135H140') +
        windowPane(state, 111, 144, 6, 9) +
        windowPane(state, 121, 144, 6, 9) +
        path('l', 'M105 135H140'),
    ],
    [
      17,
      [118, 124, 20, 12],
      path('o', 'M112 135v-9M120 135v-9M128 135v-9') + path('l', 'M109 126h6m2 0h6m2 0h6'),
    ],
    [
      32,
      [60, 144, 30, 24],
      path('b', 'M66 172V152Q66 146 77 146T88 152V172z') +
        path('s', 'M66 172V152Q66 146 74 146L72 172z') +
        path('d', 'M66 158q11 4 22 0') +
        path('l', 'M77 146Q88 146 88 152V168'),
    ],

    [19, [250, 150, 32, 18], path('b', 'M250 170V158H282V170z')],
    [
      20,
      [250, 38, 32, 130],
      path('b', `M256 168L260 76H272L276 168z`) +
        path('s', 'M256 168L260 76H263L262 168z') +
        path('f', 'M264 166L265 78M268 166V78') +
        path('d', 'M259 92h14M258 112h16M257 132h18M257 150h18') +
        path('b', 'M255 76V70H277V76z') +
        path(state === 'halted' ? 'hole' : 'w', 'M258 70V46H274V70z') +
        path('o', 'M258 70V46H274V70M264 70V46M269 70V46') +
        path('b', 'M255 46L266 36L277 46z') +
        disc('gl', TOWER, 58, 26) +
        path('l', 'M272 76L276 168M266 36L277 46') +
        path('b', 'M250 170V160H282V170z'),
    ],
    [
      22,
      [250, 100, 32, 14],
      path('b', 'M252 104h28v4h-28z') + path('d', 'M252 97h28M252 104v-7m7 7v-7m14 7v-7m7 7v-7'),
    ],
    [
      26,
      [250, 130, 32, 14],
      path('b', 'M250 136h32v4h-32z') + path('d', 'M250 129h32M250 136v-7m8 7v-7m16 7v-7m8 7v-7'),
    ],
    [35, [262, 24, 10, 12], path('o', 'M266 37V31') + disc('w', 266, 30, 3)],
    [38, [232, 34, 68, 12], path('o', 'M258 72L232 46M274 72L300 46')],
    [39, [230, 28, 72, 16], path('t', 'M228 44A38 9 0 0 1 304 44')],
    [
      40,
      [226, 28, 80, 30],
      path('b', 'M226 42A40 10 0 0 0 306 42L300 50A34 9 0 0 1 232 50z') +
        path('l', 'M226 42A40 10 0 0 1 306 42A40 10 0 0 1 226 42') +
        path('d', 'M236 47l3 7M250 51l1 7M266 52v7M282 51l-1 7M296 47l-3 7') +
        path('l rays', 'M222 32l-8-5M310 32l7-5M240 26l-4-8M292 26l4-8'),
    ],

    ...FIELD.flatMap((places, row): Part[] => {
      const older = places.filter(([at]) => at < level).map(([, x]) => x);
      return [
        [0, null, older.length ? tables(row, older) : ''],
        ...places.map(([at, x]): Part => [at, boxOf(row, x), at === level ? tables(row, [x]) : '']),
      ];
    }).reverse(),

    [
      3,
      [140, 156, 14, 14],
      path('b', 'M140 171v-14h12v14z') +
        path('s', 'M140 171v-14h4v14z') +
        path('l', 'M140 157h12') +
        path('w', 'M146 162h3v4h-3z'),
    ],
    [
      7,
      [286, 160, 34, 12],
      path('o', 'M286 172v-11M297 172v-11M308 172v-11M319 172v-11') +
        path('d', 'M286 164h33m-33 5h33'),
    ],
    [13, [184, 148, 14, 24], lampPost(186, 172, 22)],
    [
      16,
      [294, 136, 18, 24],
      path('o', 'M304 162V136M297 136h14M304 146h7') +
        disc('w', 296, 136, 2.6) +
        disc('w', 312, 136, 2.6),
    ],
    [
      23,
      [212, 158, 26, 13],
      path('d', 'M184 172H250') +
        path('b', 'M213 170v-8h12v-4h8v12z') +
        disc('b', 217, 170, 2.5) +
        disc('b', 229, 170, 2.5) +
        path('w', 'M228 160h4v3h-4z'),
    ],
    [27, [28, 160, 40, 12], dish(oval('b', 48, 230, 22, 6))],
    [28, [38, 134, 20, 36], dish(path('b', 'M40 230L44 196H52L56 230z') + path('d', 'M42 214h12'))],
    [
      30,
      [16, 74, 66, 94],
      dish(
        beam('M48 196V178') +
          path('b', 'M40 232L45 186H51L56 232z') +
          path('s', 'M40 232L45 186H47L47 232z') +
          `<g transform="rotate(38 50 162)">${
            path('b', 'M12 158Q50 206 88 158z') +
            path('s', 'M12 158Q30 184 50 182Q34 176 28 158z') +
            oval('cell', 50, 158, 38, 11) +
            (state === 'halted' ? '' : path('glint', 'M52 147.200L70 149.500L48 169L34 168z')) +
            path(
              'd',
              'M12 158H88M50 147v22M24 150.500Q46 158 24 165.500M76 150.500Q54 158 76 165.500',
            ) +
            path('l', 'M50 147A38 11 0 0 1 88 158') +
            path('o', 'M22 152L50 124L78 152') +
            disc(state === 'halted' ? 'b' : 'w', 50, 123, 5) +
            disc('gl', 50, 123, 14)
          }</g>`,
      ),
    ],
    [33, [30, 140, 36, 28], dish(path('o', 'M34 232L45 206M62 232L51 206'))],
    [
      34,
      [4, 160, 34, 12],
      path('o', 'M4 172v-11M14 172v-11M24 172v-11M34 172v-11') +
        path('d', 'M4 164h30m-30 5h30') +
        path('w', 'M286 161l4-6l3 6zM30 161l4-6l3 6z'),
    ],
    [
      37,
      [236, 154, 12, 16],
      path('b', 'M237 171v-17h10v17z') +
        path('s', 'M237 171v-17h4v17z') +
        path('l', 'M237 154h10') +
        path('w', 'M242 159h3v4h-3z'),
    ],
  ];
  const shimmer = lifted(
    'gleam',
    'shimmer',
    solarFrame,
    [20, 158, 304, 48],
    path('glint', standing.map(({ glint }) => glint).join('')),
  );
  const rays = level < 20 ? '' : lifted('gleam', 'rays', solarFrame, [96, 54, 174, 144], beams);
  return { riches, site, parts, mast: [4, 172], moving: shimmer + rays };
};

/** for a building that is drawn in units of the scene, so that what is round stays round */
const inUnitsOfScene = ({ y, scaleY }: Frame) => ({
  drawn: (art: string) =>
    `<g transform="scale(${1 / SCALE_X} ${1 / scaleY}) translate(${-FRAME_X} ${-y})">${art}</g>`,
  spot: (left: number, top: number, width: number, height: number): Spot => [
    round((left - FRAME_X) / SCALE_X),
    round((top - y) / scaleY),
    round(width / SCALE_X),
    round(height / scaleY),
  ],
});

const labFrame: Frame = { y: -16.6, scaleY: 0.7 };
const labLand = landscape({
  moon: [352, 29, 14],
  far: 'M0 80L44 78L58 58L128 56L144 76L214 80L240 66L304 64L322 78L424 80L450 56L474 50L566 50L584 68L648 72L666 58L744 56',
  folds:
    'M58 58l-6 18M128 56l6 16M240 66l-7 13M304 64l6 12M450 56l-9 22M474 50l-4 20M566 50l8 16M92 57l-3 12M520 50l3 13',
  near: 'M0 96Q120 84 240 93T480 88T744 92',
  ground:
    soil('M0 112L120 106L220 109L330 105L430 109L560 107L744 112') +
    oval('rock', 474, 126, 66, 14) +
    oval('pit', 474, 126, 51, 9.5) +
    path(
      'f',
      'M400 126l-16 2M408 136l-14 6M432 141l-8 8M474 143v9M516 141l8 8M540 136l14 6M548 126l16 2M426 126q48 12 96 0M0 124q80-10 150-6m24 3 80-4m16 12 70-3m240 4 100-6',
    ) +
    grain(53, 34, [4, 736], [118, 190], 0.05),
});
const lab: Draw = (_level, state) => {
  const { drawn, spot } = inUnitsOfScene(labFrame);
  const lit = state !== 'halted';
  const glow = (x: number, y: number, r: number) => (lit ? disc('gl', x, y, r) : '');

  const meteorite =
    glow(474, 116, 20) +
    path('b', 'M455 126L459 111L471 103L486 106L494 117L490 127z') +
    path('s', 'M455 126L459 111L471 103L468 116L472 127z') +
    path('d', 'M471 103L468 116L472 127M468 116L482 113L486 106M482 113L490 127') +
    path('w', 'M462 119l5-3l2 5l-4 3zM476 119l6-1l1 5l-6 1zM474 108l5 1l-3 4z');
  const riches = drawn(meteorite + path('l', 'M446 104l-7-6M474 92v-8M501 102l7-6'));
  const site =
    drawn(meteorite + path('ghostline', 'M352 116V102Q352 90 364 90H392Q404 90 404 102V116z')) +
    survey(112, 186) +
    flagPeg(134, 190) +
    flagPeg(196, 190);

  const windows = (from: number, count: number, y: number) =>
    times(count, (i) => windowPane(state, from + i * 9, y, 5, 5));
  const magnetsOfRing: Pair[] = [200, 232, 270, 308, 340, 20, 52, 90, 128, 160].map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return [round(474 + 74 * Math.cos(angle)), round(126 + 18 * Math.sin(angle))];
  });

  const parts: Part[] = [
    [
      12,
      spot(396, 104, 156, 44),
      drawn(
        oval('pipe', 474, 126, 74, 18) +
          oval('pipein', 474, 126, 74, 18) +
          (lit ? oval('l', 474, 126, 74, 18) : '') +
          magnetsOfRing.map(([x, y]) => path('b', `M${x - 4.5} ${y - 5}h9v10h-9z`)).join(''),
      ),
    ],
    [0, null, drawn(meteorite)],
    [
      7,
      spot(404, 60, 28, 52),
      drawn(
        path('b', 'M406 113V66H430V113z') +
          path('s', 'M406 113V66H413V113z') +
          path('d', 'M406 80H430M406 94H430') +
          beam('M403 65H433') +
          windows(415, 2, 71) +
          windows(415, 2, 85) +
          windows(415, 2, 99),
      ),
    ],
    [
      9,
      spot(404, 38, 28, 26),
      drawn(
        path('o', 'M412 63L415 55M424 63L421 55') +
          glow(418, 47, 17) +
          disc('b', 418, 47, 10) +
          disc('w', 418, 47, 4.2) +
          oval('d', 418, 47, 10, 3.6) +
          `<g transform="rotate(62 418 47)">${oval('d', 418, 47, 10, 3.6)}</g>`,
      ),
    ],
    [
      5,
      spot(330, 104, 24, 10),
      drawn(path('pipe', 'M330 110H354') + path('pipein', 'M330 110H354')),
    ],
    [
      1,
      spot(350, 88, 56, 28),
      drawn(
        path('b', 'M352 116V102Q352 90 364 90H392Q404 90 404 102V116z') +
          path('s', 'M352 116V102Q352 90 364 90H369Q360 93 360 102V116z') +
          path('d', 'M372 90V116M390 90V116') +
          path('hole', 'M376 116V104.5a5.5 5.5 0 0 1 11 0V116z') +
          path('l', 'M376 116V104.5a5.5 5.5 0 0 1 11 0V116') +
          windowPane(state, 394, 100, 6, 6) +
          windowPane(state, 363, 100, 6, 6) +
          path('d', 'M345 116.5H411'),
      ),
    ],
    [
      1,
      null,
      drawn(
        path('o', 'M322 101l-8 16M322 101l8 16M322 101v15') +
          path('b', 'M332 106.5L307 90l4.5-7L336 99.5z') +
          path('l', 'M307 90l4.5-7') +
          disc('b', 322, 100, 2.4),
      ),
      3,
    ],
    [2, spot(334, 98, 10, 18), drawn(lampPost(340, 116, 17))],
    [
      8,
      spot(386, 80, 14, 10),
      drawn(path('b', 'M387 90.5A6 6 0 0 1 399 90.5z') + path('l', 'M389 87A5 5 0 0 1 393 84.6')),
    ],
    [10, spot(426, 116, 12, 24), drawn(lampPost(428, 138, 20))],
    [
      11,
      spot(520, 100, 24, 26),
      drawn(
        path('o', 'M532 124V108M526 124l6-9l6 9') +
          path('b', 'M523 101A10 10 0 0 0 541 101z') +
          path('l', 'M532 104V97') +
          disc('w', 532, 96, 1.8),
      ),
    ],
    [
      3,
      spot(370, 64, 16, 26),
      drawn(
        path('o', 'M381 90V67M375 74h12M377 80h8') + disc('w', 381, 66, 2.4) + glow(381, 66, 7),
      ),
    ],
    [
      4,
      spot(276, 62, 56, 54),
      drawn(
        path('b', 'M279 116V93H331V116z') +
          path('s', 'M279 116V93H288V116z') +
          windows(292, 4, 101) +
          path('b', 'M279 92A26 26 0 0 1 331 92z') +
          path('s', 'M279 92A26 26 0 0 1 305 66Q290 74 289 92z') +
          path('hole', 'M289 72L300 66.5L315 92H301z') +
          path('b', 'M297 90L281 61l9-5L307 85z') +
          path('s', 'M297 90L281 61l3-1.7L301 88z') +
          path('l', 'M281 61l9-5') +
          glow(285, 58, 9) +
          path('d', 'M309 66.5Q321 75 323 92M289 72L301 92M300 66.5L315 92') +
          beam('M275 92.5H335') +
          path('d', 'M271 116.5H338'),
      ),
    ],
    [
      6,
      spot(448, 82, 52, 46),
      drawn(
        path('o', 'M446 130L474 80L502 130M474 80V95') +
          path('d', 'M457 110H491M452 119L484 97M496 119L464 97') +
          path('b', 'M469 95h10v6h-10z') +
          path('l', 'M474 101v5'),
      ),
    ],
  ];
  const stone: Box = [455, 103, 39, 24];
  const glowing = layer(
    'gleam',
    'meteorite',
    stone,
    stone,
    path('l', 'M459 111L471 103L486 106M468 116L482 113L490 127M482 113L486 106M468 116L472 127'),
  );
  return { riches, site, parts, mast: [22, 192], moving: glowing };
};

const factoryFrame: Frame = { y: -16.6, scaleY: 0.7 };
const roboticsLand = landscape({
  moon: [318, 29, 13],
  far: 'M0 74L60 74L82 58L176 58L196 76L300 78L330 60L392 58L410 76L520 78L548 52L640 52L664 72L744 72',
  folds: 'M82 58l-7 17M176 58l6 16M330 60l-6 17M392 58l5 15M548 52l-8 24M640 52l8 18M596 52l-4 14',
  near: 'M0 98Q140 90 280 96T540 92T744 98',
  ground:
    soil('M0 114L150 110L270 116H560L620 110L744 114') +
    path('f', 'M270 116H560M286 126H548M300 140H536') +
    grain(71, 34, [4, 736], [122, 190], 0),
});

/** an arm on a rail that lifts to the right, or mirrored to the left */
const robotArm = (x: number, y: number, facing: 1 | -1) =>
  path('b', `M${x - 6} ${y}h12v-5h-12z`) +
  path('pipe', `M${x} ${y - 5}L${x - 5 * facing} ${y - 24}L${x + 13 * facing} ${y - 35}`) +
  path('pipein', `M${x} ${y - 5}L${x - 5 * facing} ${y - 24}L${x + 13 * facing} ${y - 35}`) +
  disc('b', x - 5 * facing, y - 24, 3) +
  disc('b', x + 13 * facing, y - 35, 2.4) +
  path('l', `M${x + 13 * facing} ${y - 33}v7m-3 0h6`);

const roboticsFactory: Draw = (_level, state) => {
  const { drawn, spot } = inUnitsOfScene(factoryFrame);
  const windows = (from: number, count: number, y: number) =>
    times(count, (i) => windowPane(state, from + i * 10, y, 6, 5));
  const hall = (x: number, top: number, width: number) =>
    path('b', `M${x} 116V${top}H${x + width}V116z`) +
    path('s', `M${x} 116V${top}H${x + 7}V116z`) +
    beam(`M${x - 3} ${top}H${x + width + 3}`);
  const sheds = (x: number, top: number, count: number) =>
    times(
      count,
      (i) => path('b', `M${x + i * 16} ${top}v-12l16 12z`) + path('l', `M${x + i * 16} ${top}v-12`),
    );

  const scrap =
    path('b', 'M352 116l7-9h13l6 9z') +
    path('d', 'M359 107l5 9M372 107l-6 9') +
    path('b', 'M382 116v-6h9v6z') +
    litFacet(366, 112);
  const riches = drawn(scrap + path('o', 'M340 116l4-13l7 4M344 103l-5-4'));
  const site =
    drawn(scrap + path('ghostline', 'M330 116V92H398V116z')) +
    survey(100, 188) +
    flagPeg(118, 190) +
    flagPeg(190, 190);

  const parts: Part[] = [
    [
      1,
      spot(330, 90, 68, 26),
      drawn(
        hall(330, 92, 68) +
          path('hole', 'M342 116V101H362V116z') +
          path('d', 'M342 105H362M342 109H362') +
          windows(368, 3, 99),
      ),
    ],
    [1, null, drawn(robotArm(416, 116, 1))],
    [2, spot(312, 98, 10, 18), drawn(lampPost(314, 116, 17))],
    [3, spot(330, 78, 64, 14), drawn(sheds(330, 91, 4))],
    [
      4,
      spot(430, 104, 90, 12),
      drawn(
        path('b', 'M430 106H520V111H430z') +
          path('d', 'M438 111V116M456 111V116M474 111V116M492 111V116M510 111V116') +
          path('w', 'M440 106v-6h8v6zM464 106v-6h8v6zM488 106v-6h8v6z'),
      ),
    ],
    [
      5,
      spot(276, 86, 36, 30),
      drawn(hall(276, 88, 32) + windows(286, 2, 95) + windows(286, 2, 105)),
    ],
    [6, spot(462, 78, 34, 24), drawn(robotArm(480, 106, -1))],
    [
      7,
      spot(404, 56, 16, 60),
      drawn(
        path('o', 'M400 116V60M408 116V60') +
          path('d', 'M400 108l8-10M400 98l8-10M400 88l8-10M400 78l8-10') +
          path('b', 'M395 60V50H413V60z') +
          windowPane(state, 399, 52, 10, 5),
      ),
    ],
    [
      8,
      spot(280, 74, 24, 12),
      drawn(path('b', 'M282 88v-10h7v10zM296 88v-10h7v10z') + path('l', 'M281 78h9M295 78h9')),
    ],
    [
      9,
      spot(524, 80, 34, 36),
      drawn(
        hall(524, 82, 34) +
          path('hole', 'M532 116V96a9 9 0 0 1 18 0V116z') +
          path('l', 'M532 116V96a9 9 0 0 1 18 0V116'),
      ),
    ],
    [10, spot(526, 68, 32, 14), drawn(sheds(525, 81, 2))],
    [
      11,
      spot(356, 52, 14, 26),
      drawn(path('o', 'M362 79V52M356 60h12M358 66h8') + disc('w', 362, 51, 2.4)),
    ],
    [
      12,
      spot(414, 60, 110, 10),
      drawn(
        beam('M413 62H526') +
          path('o', 'M526 62V80') +
          path('d', 'M420 66l8-4l8 4l8-4l8 4l8-4l8 4l8-4l8 4l8-4l8 4l8-4l8 4') +
          path('b', 'M450 62h12v6h-12z') +
          path('l', 'M456 68v10m-4 0h8'),
      ),
    ],
  ];
  const sparks: Box = [420, 82, 22, 22];
  const welding = layer(
    'gleam',
    'sparks',
    sparks,
    sparks,
    path('l', 'M430 92l7-6M431 94l9 1M430 96l6 6M427 97l-1 6M425 91l-3-5'),
  );
  return { riches, site, parts, mast: [22, 192], moving: welding };
};

const nanitesLand = landscape({
  moon: [286, 28, 13],
  far: 'M0 82L70 70L120 80L190 62L250 78L330 70L380 80L470 60L530 78L600 66L660 80L744 70',
  folds: 'M70 70l-4 14M190 62l-9 18M470 60l-8 20M600 66l-5 14M330 70l5 10',
  near: 'M0 94Q100 100 210 94T430 95T640 93T744 95',
  ground:
    soil('M0 113L180 111L300 113H470L600 110L744 113') +
    oval('rock', 372, 128, 96, 13) +
    path('f', 'M290 126q82 14 164 0M304 136h136M330 146h84') +
    grain(97, 34, [4, 736], [120, 190], 0.02),
});

/** a cell of the factory; six of them stand around the first like a honeycomb */
const cell = (x: number, y: number) =>
  path('b', `M${x - 14} ${y}l7-12h14l7 12l-7 12h-14z`) +
  path('s', `M${x - 14} ${y}l7-12h4l-7 12l7 12h-4z`);

const naniteFactory: Draw = (_level, state) => {
  const { drawn, spot } = inUnitsOfScene(factoryFrame);
  const lit = state !== 'halted';
  const core = (x: number, y: number) =>
    lit ? disc('gl', x, y, 11) + disc('w', x, y, 3.4) : disc('hole', x, y, 3.4);
  const stilts = (x: number, y: number) => path('o', `M${x - 7} ${y}V122M${x + 7} ${y}V122`);
  const dust = (points: readonly Pair[]) => points.map(([x, y]) => disc('w', x, y, 1.2)).join('');

  const crystals =
    path('b', 'M360 122l5-14l6 5l5-9l6 18z') +
    path('d', 'M365 108l3 14M376 104l-3 18') +
    litFacet(371, 117);
  const riches = drawn(
    crystals +
      dust([
        [352, 104],
        [388, 100],
        [380, 92],
      ]),
  );
  const site =
    drawn(crystals + path('ghostline', 'M350 98l11-19h22l11 19l-11 19h-22z')) +
    survey(116, 192) +
    flagPeg(130, 196) +
    flagPeg(196, 196);

  const parts: Part[] = [
    [
      8,
      spot(362, 24, 20, 40),
      drawn(
        path('o', 'M365 58V34M379 58V34') +
          path('d', 'M365 56l14-8M365 48l14-8M365 40l14-6') +
          path('b', 'M362 34h20l-5-8h-10z') +
          disc('w', 372, 23, 2.4) +
          (lit ? disc('gl', 372, 23, 10) : ''),
      ),
    ],
    [1, spot(356, 84, 32, 38), drawn(stilts(372, 106) + cell(372, 98) + core(372, 98))],
    [2, spot(335, 72, 32, 50), drawn(stilts(351, 96) + cell(351, 86) + core(351, 86))],
    [3, spot(377, 72, 32, 50), drawn(stilts(393, 96) + cell(393, 86) + core(393, 86))],
    [4, spot(356, 60, 32, 26), drawn(cell(372, 74) + core(372, 74))],
    [
      5,
      spot(290, 92, 38, 30),
      drawn(
        path('pipe', 'M322 112H346') +
          path('pipein', 'M322 112H346') +
          path('b', 'M290 122V96a16 16 0 0 1 32 0V122z') +
          path('s', 'M290 122V96a16 16 0 0 1 16-16Q296 86 297 98V122z') +
          windowPane(state, 303, 98, 12, 5) +
          windowPane(state, 303, 108, 12, 5),
      ),
    ],
    [
      6,
      spot(416, 92, 42, 30),
      drawn(
        path('pipe', 'M400 112H424') +
          path('pipein', 'M400 112H424') +
          path('b', 'M420 122V94H456V122z') +
          path('s', 'M420 122V94H428V122z') +
          beam('M417 94H459') +
          windowPane(state, 434, 100, 6, 5) +
          windowPane(state, 444, 100, 6, 5) +
          path('hole', 'M434 122V110H450V122z'),
      ),
    ],
    [
      7,
      spot(326, 50, 92, 14),
      drawn(
        path('l', 'M330 84Q326 56 356 54M414 84Q418 56 388 54') +
          path('b', 'M351 50h10v8h-10zM383 50h10v8h-10z') +
          disc('w', 330, 85, 2) +
          disc('w', 414, 85, 2),
      ),
    ],
  ];
  const cloud: Box = [330, 40, 86, 40];
  const swarm = layer(
    'gleam',
    'swarm',
    cloud,
    cloud,
    path(
      'l',
      'M340 62h.1M347 52h.1M356 58h.1M362 47h.1M371 55h.1M379 45h.1M386 57h.1M394 50h.1M403 61h.1M350 68h.1M392 69h.1M410 52h.1M335 73h.1',
    ),
  );
  return { riches, site, parts, mast: [22, 192], moving: swarm };
};

const fusionLand = landscape({
  moon: [262, 30, 13],
  far: 'M0 74L60 80L130 66L200 80L270 72L350 82L420 68L500 80L570 62L640 78L744 70',
  folds: 'M130 66l-7 16M420 68l-7 15M570 62l-9 18M270 72l5 10',
  near: 'M0 96Q110 90 220 97T440 94T650 98T744 95',
  ground:
    soil('M0 112L170 114L300 112H480L610 114L744 111') +
    oval('rock', 390, 129, 110, 12) +
    path('f', 'M296 127q94 13 188 0M312 138h156M344 148h92') +
    grain(61, 34, [4, 736], [120, 190], 0.02),
});

/** a tank for what the reactor burns */
const fuelTank = (x: number) =>
  path('o', `M${x - 8} 122l3-12M${x + 8} 122l-3-12`) +
  disc('b', x, 102, 11.5) +
  path(
    's',
    `M${x - 11.5} 102A11.5 11.5 0 0 1 ${x} 90.5Q${x - 6} 96 ${x - 5} 112.300A11.5 11.5 0 0 1 ${x - 11.5} 102z`,
  ) +
  path('d', `M${x - 11.5} 102H${x + 11.5}`) +
  path('l', `M${x + 3} 93.500a9 9 0 0 1 5 5`);

/** its waist lies at half its height, its mouth is a little wider */
const coolingTower = (x: number) =>
  path('b', `M${x - 17} 122Q${x - 8} 100 ${x - 12} 80H${x + 12}Q${x + 8} 100 ${x + 17} 122z`) +
  path('s', `M${x - 17} 122Q${x - 8} 100 ${x - 12} 80H${x - 6}Q${x - 3} 100 ${x - 9} 122z`) +
  path('hole', `M${x - 12} 80h24l-1.5 3.500h-21z`) +
  path('d', `M${x - 11} 113H${x + 14}`);

const fusionPlant: Draw = (level, state) => {
  const { drawn, spot } = inUnitsOfScene(factoryFrame);
  const lit = state !== 'halted';
  const glow = (x: number, y: number, r: number) => (lit ? disc('gl', x, y, r) : '');

  const spring =
    path('b', 'M358 122l5-9l9-4l10 5l5 8z') +
    path('d', 'M363 113l5 9M372 109l3 13') +
    path('l', 'M366 104q3-4 0-8M374 101q3-4 0-8M382 105q3-4 0-8');
  const riches = drawn(spring);
  const site =
    drawn(path('ghostline', 'M344 122V104H400V122M348 104A24 24 0 0 1 396 104')) +
    survey(112, 190) +
    flagPeg(134, 196) +
    flagPeg(200, 196);

  const parts: Part[] = [
    [
      15,
      spot(362, 48, 20, 36),
      drawn(
        path('o', 'M367 82V60M377 82V60') +
          path('d', 'M367 78l10-6M367 70l10-6') +
          path('b', 'M364 60h16l-3-7h-10z') +
          disc('w', 372, 50, 2.2) +
          glow(372, 50, 9),
      ),
    ],
    [9, spot(442, 80, 36, 42), drawn(coolingTower(460))],
    [12, spot(478, 80, 36, 42), drawn(coolingTower(496))],
    [
      7,
      spot(328, 92, 88, 26),
      drawn(oval('pipe', 372, 104, 42, 10) + oval('pipein', 372, 104, 42, 10)),
    ],
    [
      1,
      spot(342, 78, 60, 44),
      drawn(
        path('b', 'M348 104A24 24 0 0 1 396 104z') +
          path('s', 'M348 104A24 24 0 0 1 372 80Q358 86 356 104z') +
          path('d', 'M372 80V88M389 87l-6 6') +
          path('b', 'M344 122V104H400V122z') +
          path('s', 'M344 122V104H352V122z') +
          beam('M341 104H403') +
          windowPane(state, 357, 110, 6, 5) +
          windowPane(state, 367, 110, 6, 5) +
          path('hole', 'M382 122V109H393V122z') +
          glow(372, 95, 9 + level * 0.6) +
          disc(lit ? 'w' : 'hole', 372, 95, 4.6),
      ),
    ],
    [
      7,
      null,
      drawn(
        path('pipe', 'M330 104A42 10 0 0 0 414 104') +
          path('pipein', 'M330 104A42 10 0 0 0 414 104') +
          (lit ? path('l', 'M330 104A42 10 0 0 0 414 104') : ''),
      ),
    ],
    [
      18,
      spot(328, 100, 88, 18),
      drawn(
        [
          [334, 108],
          [349, 112],
          [372, 114],
          [395, 112],
          [410, 108],
        ]
          .map(([x, y]) => path('b', `M${x - 4} ${y - 5.5}h8v11h-8z`))
          .join(''),
      ),
    ],
    [
      3,
      spot(328, 110, 18, 8),
      drawn(path('pipe', 'M326 114H346') + path('pipein', 'M326 114H346')),
    ],
    [2, spot(308, 88, 28, 34), drawn(fuelTank(322))],
    [5, spot(280, 88, 28, 34), drawn(fuelTank(294))],
    [
      4,
      spot(412, 78, 28, 44),
      drawn(
        path('o', 'M419 122L425 82L431 122M421 110H429M415 90H435M417 98H433') +
          disc('w', 415, 92, 1.7) +
          disc('w', 435, 92, 1.7) +
          path('l', 'M400 108Q408 104 415 92'),
      ),
    ],
  ];
  const core: Box = [352, 75, 40, 40];
  const pulse = layer(
    'gleam',
    'core',
    core,
    core,
    disc('gl', 372, 95, 8) + disc('w', 372, 95, 3) + path('l', 'M372 86v-5M381 95h5M363 95h-5'),
  );
  const mouthOfTower = [
    (460 - FRAME_X) / SCALE_X,
    (80 - factoryFrame.y) / factoryFrame.scaleY,
  ] as const;
  const steam = level < 9 ? '' : smoke(factoryFrame, ...mouthOfTower, 0.7);
  return { riches, site, parts, mast: [22, 192], moving: pulse + steam };
};

const near = (x: number): Focus => ({ x, y: 36, zoom: 0.44 });
const whole = (x: number): Focus => ({ x, y: 16, zoom: 0.35 });
const low = (x: number): Focus => ({ x, y: 58, zoom: 0.52 });

const drawings = {
  'mine-metallic': {
    frame: metalFrame,
    land: metalLand,
    focus: (level) => (level < 10 ? near(331) : whole(437)),
    draw: metalMine,
  },
  'mine-crystalline': {
    frame: crystalFrame,
    land: crystalLand,
    focus: () => near(384),
    draw: crystalMine,
  },
  'mine-liquid': {
    frame: liquidFrame,
    land: liquidLand,
    focus: (level) => near(level < 10 ? 292 : level < 20 ? 340 : 410),
    draw: liquidSynthesizer,
  },
  'power-solar': {
    frame: solarFrame,
    land: solarLand,
    focus: (level) => (level < 10 ? low(352) : near(level < 20 ? 362 : 460)),
    draw: solarPlant,
  },
  'power-fusion': {
    frame: factoryFrame,
    land: fusionLand,
    focus: (level) => (level < 4 ? low(368) : near(level < 9 ? 362 : 400)),
    draw: fusionPlant,
    highest: 20,
  },
  lab: {
    frame: labFrame,
    land: labLand,
    focus: (level) => (level < 4 ? low(360) : near(330)),
    draw: lab,
    highest: 12,
  },
  robotics: {
    frame: factoryFrame,
    land: roboticsLand,
    focus: (level) => (level < 4 ? low(368) : near(388)),
    draw: roboticsFactory,
    highest: 12,
  },
  nanites: {
    frame: factoryFrame,
    land: nanitesLand,
    focus: (level) => (level < 4 ? low(372) : near(372)),
    draw: naniteFactory,
    highest: 8,
  },
} satisfies Record<string, Scene>;

export type DrawnBuilding = keyof typeof drawings;
export const drawnBuildings = Object.keys(drawings) as DrawnBuilding[];
export const isDrawn = (type: string): type is DrawnBuilding => Object.hasOwn(drawings, type);

export const focusOf = (type: DrawnBuilding, level: number) => drawings[type].focus(level);

const mostLevelsDrawn = 40;
/** above it, every level looks like this one */
export function highestDrawnLevel(type: DrawnBuilding): number {
  const { highest }: Scene = drawings[type];
  return highest ?? mostLevelsDrawn;
}

const escapeText = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function worksFor(draw: Draw, next: number) {
  const coming = draw(next, 'idle').parts.filter(([at]) => at === next);
  const spot = coming.find(([, spot]) => spot)?.[1];
  return group('ghost', coming.map(([, , art]) => art).join('')) + (spot ? scaffold(spot) : '');
}

function standing(level: number, state: BuildingState, { riches, site, parts }: Drawing) {
  if (level > 0) return partsAt(parts, level).map(([, , art]) => art);
  return [state === 'unbuilt' ? riches : site];
}

/** the picture of a building as markup; its styles are the `phb` rules in styles.css */
export function drawBuilding(
  type: DrawnBuilding,
  askedLevel: number,
  askedState: BuildingState,
  title: string,
): string {
  const { draw, frame, land } = drawings[type];
  const level = Math.max(0, Math.min(highestDrawnLevel(type), Math.floor(askedLevel)));
  const isSite = askedState === 'planned' || askedState === 'building';
  const state = level === 0 && !isSite ? 'unbuilt' : askedState;
  const drawing = draw(level, state);
  const built = standing(level, state, drawing).join('');
  const works = state === 'building' ? worksFor(draw, level + 1) : '';
  const signal = level > 0 ? signalMast(state, ...drawing.mast) : '';
  const veil = state === 'halted' ? path('veil', `M0 0H${sceneWidth}V${sceneHeight}H0z`) : '';
  return (
    `<span class="phb" data-type="${type}" data-level="${level}" data-state="${state}">` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sceneWidth} ${sceneHeight}" role="img">` +
    `<title>${escapeText(title)}</title><g class="land">${land}</g>${inScene(frame, built + works)}${veil}${inScene(frame, signal)}</svg>` +
    `${state === 'running' ? drawing.moving : ''}</span>`
  );
}
