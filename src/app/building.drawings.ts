export const buildingStates = ['running', 'idle', 'building', 'halted'] as const;
export type BuildingState = (typeof buildingStates)[number];

type Pair = readonly [number, number];
/** where a part stands: x, y, width, height */
type Spot = readonly [number, number, number, number, 'below'?];
type Part = readonly [level: number, spot: Spot | null, art: string];

interface Drawing {
  back: string;
  site: string;
  parts: Part[];
  mast: Pair;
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

const SKY_LINES = [10, 24, 37, 49, 60, 70, 79, 87, 94, 100, 106, 111, 116, 121, 126, 131, 136, 141];
const STARS = [
  [22, 30],
  [58, 18],
  [104, 14],
  [150, 26],
  [196, 12],
  [288, 22],
  [304, 64],
  [30, 78],
  [128, 62],
];

const sky = (x: number, y: number, r: number) =>
  path('sky', 'M0 0H320V288H0z') +
  path('sl', SKY_LINES.map((line) => `M0 ${line}H320`).join('')) +
  path('star', STARS.map(([sx, sy]) => `M${sx} ${sy}h.1`).join('')) +
  disc('sun', x, y, r) +
  path(
    'f',
    times(5, (i) => {
      const dy = r * (0.1 + i * 0.18);
      const half = round(Math.sqrt(r * r - dy * dy));
      return `M${round(x - half)} ${round(y + dy)}h${round(2 * half)}`;
    }),
  ) +
  path(
    'moon',
    `M${x + r * 0.3} ${round(y - r * 0.954)}A${r} ${r} 0 0 1 ${x + r * 0.3} ${round(y + r * 0.954)}A${r * 1.25} ${r * 1.25} 0 0 0 ${x + r * 0.3} ${round(y - r * 0.954)}z`,
  );

const windowPane = (state: BuildingState, x: number, y: number, w: number, h: number) =>
  state === 'halted'
    ? path('shut', `M${x} ${y}h${w}v${h}h${-w}zl${w} ${h}m0 ${-h}l${-w} ${h}`)
    : path('w', `M${x} ${y}h${w}v${h}h${-w}z`);

const lampPost = (x: number, y: number, h: number) =>
  path('o', `M${x} ${y}v${-h}h5`) +
  disc('w', x + 6, y - h + 2, 2.6) +
  disc('gl', x + 6, y - h + 2, 8);

const wheel = (x: number, y: number, r: number) => {
  const k = round(r * 0.7);
  return (
    group(
      'spin',
      disc('rim', x, y, r) +
        path(
          'd',
          `M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}M${x - k} ${y - k}l${2 * k} ${2 * k}m0 ${-2 * k}l${-2 * k} ${2 * k}`,
        ),
    ) + disc('e', x, y, 2.6)
  );
};

const plume = (state: BuildingState, x: number, y: number, size: number) => {
  if (state !== 'running') return '';
  const s = (n: number) => round(n * size);
  return group(
    'puff',
    path(
      'smoke',
      `M${x} ${y}c${s(-6)} ${s(-7)} ${s(1)} ${s(-10)} ${s(-1)} ${s(-16)}c${s(-1)} ${s(-8)} ${s(7)} ${s(-12)} ${s(13)} ${s(-10)}c${s(3)} ${s(-9)} ${s(17)} ${s(-10)} ${s(20)} ${s(-2)}c${s(9)} ${s(-3)} ${s(14)} ${s(7)} ${s(7)} ${s(11)}c${s(-6)} ${s(4)} ${s(-11)} ${s(0)} ${s(-15)} ${s(3)}c${s(-5)} ${s(5)} ${s(-10)} ${s(1)} ${s(-14)} ${s(5)}c${s(-4)} ${s(3)} ${s(-3)} ${s(6)} ${s(-4)} ${s(9)}z`,
    ) +
      path(
        'f',
        `M${x + s(6)} ${y - s(14)}q${s(4)} ${s(-6)} ${s(10)} ${s(-3)}m${s(4)} ${s(-3)}q${s(5)} ${s(-4)} ${s(9)} 0`,
      ),
  );
};

const signalMast = (state: BuildingState, x: number, y: number) => {
  const arm = { running: 'l17-13', idle: 'h21', building: 'h21', halted: 'l9 19' }[state];
  const top = y - 58;
  const lamp = state === 'halted' ? disc('b', x, top, 4.5) : disc('w', x, top, 4.5);
  const bolt =
    state === 'halted'
      ? path('sign', `M${x + 15} ${top - 5}l-7 11h6l-4 9l10-13h-6l4-7zM${x + 1} ${top + 13}l24-17`)
      : '';
  return `<g class="mast" style="transform-origin:${x}px ${y}px">${
    path('t', `M${x} ${y}V${top + 5}M${x - 6} ${y}h12`) +
    path('d', `M${x - 3} ${y - 14}h6m-6-8h6m-6-8h6m-6-8h6`) +
    path('arm', `M${x} ${top + 12}${arm}`) +
    lamp +
    bolt
  }</g>`;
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

const metalMine = (level: number, state: BuildingState): Drawing => {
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
    group('lift', path('b', `M${x - 4} ${y}h8v11h-8z`) + path('l', `M${x - 4} ${y}h8`));
  const cart = (x: number, y: number) =>
    group(
      'roll',
      path('b', `M${x} ${y - 11}h17l-3 8h-11z`) +
        path('e', `M${x + 2} ${y - 11}l4-4l4 2l3-2l3 4z`) +
        disc('b', x + 5, y - 2, 2) +
        disc('b', x + 12, y - 2, 2),
    );
  const ore = (x: number, y: number) =>
    path('e', `M${x} ${y}l5-6l6 1l3 6l-5 4l-7-1z`) +
    path('d', `M${x + 5} ${y - 6}l1 6l8 0m-8 0l-2 4`);

  const back =
    sky(80, 58, 25) +
    path(
      'far',
      'M0 128L30 104L52 116L86 88L118 118L150 100L188 128L230 96L262 116L292 92L320 110V180H0z',
    ) +
    path(
      'f',
      'M86 88l-14 26m14-26l-5 34m5-34l9 30M230 96l-15 24m15-24l-4 30m4-30l12 26M292 92l-12 22m12-22l2 26M30 104l-10 18m10-18l2 22',
    ) +
    path('near', 'M0 152L44 140L96 150L140 142L196 152L248 140L320 148V180H0z') +
    grain(3, 26, [0, 310], [146, 166], 0.3) +
    path('soil', 'M0 176L40 172H150L200 172H264L320 175V288H0z') +
    path(
      'd',
      'M0 187q40-8 80 0t90 1t80-2t70 2M0 212q30-6 52 0M142 209q40-7 66-1M300 206l20 2M0 233q18-6 32 0M140 232q30-7 70 0M296 233l24-2M0 258q60-9 104 0M136 257q8-3 12-2',
    ) +
    grain(11, 64, [0, 312], [181, 284], -0.35) +
    ore(22, 206) +
    ore(60, 276) +
    ore(290, 192) +
    ore(168, 204) +
    ore(12, 250) +
    ore(304, 254) +
    path('t', 'M0 176L40 172H264L320 175');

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
        path('d', 'M75 100h8m-8 14h9') +
        plume(state, 78, 83, 0.6),
    ],
    [
      20,
      [48, 46, 38, 124],
      path('b', 'M50 142L54 42H64L68 142Z') +
        path('s', 'M50 142L54 42H57L56 142Z') +
        path('t', 'M51 42h16') +
        path('d', 'M53 58h12m-12 18h13m-14 20h15m-15 20h15') +
        path('f', 'M58 44L56 134M60 44L59 134') +
        plume(state, 59, 39, 0.95),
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
    [
      9,
      [180, 122, 10, 26],
      path('b', 'M180 144V123H187V150Z') + path('t', 'M178 123h11') + plume(state, 183, 120, 0.5),
    ],

    [
      1,
      null,
      beam('M125 104L160 172') +
        beam('M97 172L112 97M139 172L124 97') +
        path('o', 'M101 150h34M106 126h24') +
        wheel(118, 81, 13) +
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
        wheel(226, 42, 17) +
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
  return { back, site, parts, mast: [12, 175] };
};

const crystalMine = (level: number, state: BuildingState): Drawing => {
  const crystal = ({
    x,
    y,
    from,
    until,
    low,
    high,
    width,
    lean,
  }: Record<'x' | 'y' | 'from' | 'until' | 'low' | 'high' | 'width' | 'lean', number>) => {
    const t = clamp01((level - from) / (until - from));
    const tens = Math.floor(level / 10) / 4;
    const height = low + (high - low) * (0.6 * t + 0.4 * Math.min(1, tens * (from < 10 ? 1 : 1.2)));
    const w = width * (0.62 + 0.38 * t);
    const length = Math.hypot(lean, 100);
    const [ux, uy] = [lean / length, -100 / length];
    const at = (along: number, across: number) =>
      `${Math.round(x + ux * along - uy * across * w)} ${Math.round(y + uy * along + ux * across * w)}`;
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

  const back =
    sky(262, 54, 24) +
    path(
      'far',
      'M0 142L26 98L44 120L70 74L96 128L128 104L160 136L206 90L232 122L266 92L290 124L320 100V210H0z',
    ) +
    path(
      's',
      'M70 74L44 120L46 162L62 168L74 130L66 104zM206 90L160 136L164 166L186 168L204 134L198 112zM128 104L96 128L98 166L116 166L126 134zM266 92L232 122L236 164L252 160L262 126z',
    ) +
    path(
      'f',
      'M70 74l-14 34m14-34l-6 44m-38-20l-10 24M206 90l-20 28m20-28l-9 38M266 92l-16 24m16-24l-5 34M320 100l-16 22',
    ) +
    path('near', 'M0 178L40 162L88 172L140 160L210 170L262 158L320 172V220H0z') +
    grain(5, 18, [0, 310], [168, 196], 0.25) +
    path('soil', 'M0 212L60 206L160 204L262 206L320 210V288H0z') +
    grain(9, 22, [0, 310], [236, 284], -0.12);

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

  const site =
    crystal({ x: 170, y: 200, from: 0, until: 1, low: 26, high: 26, width: 18, lean: 6 }) +
    crystal({ x: 152, y: 202, from: 0, until: 1, low: 15, high: 15, width: 12, lean: -30 }) +
    mound +
    survey(262, 236) +
    flagPeg(98, 232) +
    flagPeg(222, 240) +
    path('ghostline', 'M98 230L160 244L222 238');

  const main = { x: 170, y: 206, from: 1, until: 40, low: 62, high: 166, width: 34, lean: 4 };
  const parts: Part[] = [
    [
      40,
      null,
      disc('gl', 179, 46, 38) +
        path('l rays', 'M161 32L142 21M168 25L158 7M179 22V3M190 25L200 7M197 32L216 21') +
        path(
          'd rays',
          'M160 42L148 41M164 28L154 18M174 23L171 12M184 23L187 12M194 28L204 18M198 42L210 41',
        ),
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
      crystal({ x: 143, y: 206, from: 1, until: 40, low: 34, high: 116, width: 26, lean: -17 }),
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
    [40, null, path('w', 'M179 40L187 68L178 76L169 66z')],
    [0, null, mound],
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
      [60, 236, 40, 24],
      path('o', 'M109 226Q100 248 44 270M119 226Q114 254 62 278') +
        path('d', 'M106 233l12 3m-17 4l13 5m-22 2l13 7m-24 0l12 8m-24-2l11 8') +
        cart(72, 258),
    ],
    [
      8,
      [136, 236, 100, 30],
      oval('pit', 192, 254, 56, 17) +
        path(
          'd',
          times(11, (i) => {
            const k = -0.92 + i * 0.184;
            return `M${round(192 + 56 * k)} ${round(254 - 17 * Math.sqrt(1 - k * k))}v5`;
          }),
        ),
    ],
    [12, [148, 246, 80, 18], oval('pit', 193, 257, 42, 12)],
    [
      18,
      [162, 250, 60, 14],
      oval('pit', 194, 260, 28, 7.5) + path('d', 'M140 246l12 8m-8-11l12 8m2 1l8 6m-4-9l8 6'),
    ],
    [
      24,
      [178, 246, 34, 16],
      group('', path('gem', 'M186 263l2-11l5-4l3 7l-1 8z') + path('l', 'M193 248l3 7')),
    ],
    [
      33,
      [186, 240, 30, 20],
      path('gem', 'M196 264l3-17l7-5l4 9l-2 13zM176 262l1-7l4-2l2 9z') +
        path('l', 'M206 242l4 9') +
        oval('gl', 194, 258, 34, 12),
    ],
    [13, [136, 206, 14, 24], lampPost(144, 238, 24)],
    [14, [128, 262, 34, 16], shards(118, 268)],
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
        group(
          'sway',
          path('o', 'M88 98v18') +
            path('gem', 'M88 116l-8 8v18l8 7l8-7v-18z') +
            path('h', 'M88 116l8 8v18l-8 7z') +
            path('l', 'M88 116l8 8v18') +
            path('d', 'M88 116v33'),
        ) +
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
      group(
        'spin',
        disc('rim', 264, 206, 17) +
          path(
            'd',
            times(12, (i) => {
              const angle = (Math.PI * i) / 6;
              return `M${round(264 + 13 * Math.cos(angle))} ${round(206 + 13 * Math.sin(angle))}L${round(264 + 17 * Math.cos(angle + 0.2))} ${round(206 + 17 * Math.sin(angle + 0.2))}`;
            }),
          ),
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
      [248, 246, 40, 34],
      path('o', 'M252 242Q252 264 274 288M266 242Q266 262 292 288') +
        path('d', 'M252 249h14m-13 7h15m-13 7h17m-13 7h17m-12 7h17'),
    ],
    [22, [256, 252, 24, 18], cart(257, 270)],
    [
      26,
      [282, 214, 30, 20],
      windowPane(state, 285, 219, 7, 11) + windowPane(state, 296, 219, 7, 11),
    ],
    [
      27,
      [294, 170, 16, 20],
      path('b', 'M300 193V176h7v17z') + path('t', 'M298 176h11') + plume(state, 303, 173, 0.5),
    ],
    [37, [290, 250, 28, 18], shards(299, 264)],
    [16, [150, 100, 44, 94], ''],
    [25, [126, 120, 100, 74], ''],
  ];
  return { back, site, parts, mast: [14, 262] };
};

const liquidSynthesizer = (level: number, state: BuildingState): Drawing => {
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
      path('o', `M${x} ${y}h8v${h}h-8z`) +
      (wet
        ? group('rise', disc('bub', x + 3, y + h - 6, 1.2) + disc('bub', x + 5.5, y + h - 12, 1))
        : '')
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

  const back =
    sky(214, 50, 23) +
    path('far', 'M0 150Q40 118 86 134T170 128T250 120T320 134V210H0z') +
    grain(17, 22, [10, 300], [136, 158], 0.12) +
    path('near', 'M0 178Q60 156 120 172T240 164T320 174V216H0z') +
    grain(21, 24, [0, 300], [174, 200], 0.12) +
    path('water', 'M0 212H320V288H0z') +
    path(
      'ripple',
      'M62 240h24m14 0h22M150 236h54m22 0h38M80 252h62m30 2h36m30-3h48M44 266h34m30 2h70m22-2h30m24 2h50M70 280h56m40 1h64m30-2h40',
    ) +
    path(
      'f',
      'M60 234h22m60-3h30m70 2h26M110 246h30m66 0h34M150 260h40m66-1h40M94 274h40m56 0h38M20 285h30m90 1h40',
    ) +
    path('soil', 'M0 204L30 205L47 206L45 226L56 238L46 252L53 266L40 288H0z') +
    path('o', 'M0 204L30 205L47 206L45 226L56 238L46 252L53 266L40 288') +
    path(
      'd',
      'M47 206l-13 14l11 6l-14 13l15 13l-18 9l12 27M34 220l-12-4M31 239l-16-3M28 261l-14 5',
    ) +
    path(
      'f',
      'M40 216l3 8m-7-5l4 7M44 230l6 7m-11-4l8 11m-13-6l9 11M42 256l6 7m-12-4l9 9m-16-5l10 12M18 220l8 12M10 242l10 12M8 268l12 12',
    ) +
    path('ripple', 'M58 254h22M56 276h30');

  const site =
    path('soil', 'M46 212L120 206H250L320 210V226Q250 234 180 228T46 232z') +
    path('t', 'M46 232Q110 224 180 228T320 226') +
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
    [30, [252, 78, 52, 126], plume(state, 266, 82, 1.1) + path('t', 'M254 80a24 5.5 0 0 0 48 0')],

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
        path('shore', 'M144 238h13m-9 7h14m-16 7h9m-3 7h11'),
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
    [
      37,
      [48, 122, 22, 18],
      path('b', 'M54 144V126h7v15z') + path('t', 'M52 126h11') + plume(state, 57, 123, 0.5),
    ],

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
        path('shore', 'M196 240h24m-16 7h22m-26 7h14') +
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
      pipe('M60 206V222H54V234') +
        (wet ? path('fluid flow', 'M51 234h6v16h-6z') + path('ripple', 'M42 252h24m-18 4h12') : ''),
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
      [66, 234, 52, 20],
      path('o', 'M78 248v14M96 248v14M114 248v14M128 248v14M84 230v14M90 230v14') +
        path('d', 'M84 234h6m-6 4h6m-6 4h6M78 254l18 8m0-8l-18 8M114 254l14 8') +
        path('b', 'M72 243H134V248H72z') +
        path('l', 'M72 243H134'),
    ],
    [25, [104, 220, 14, 28], lampPost(126, 243, 24)],
    [
      32,
      [252, 212, 30, 28],
      pipe('M262 206V236M276 206V236') +
        (wet
          ? path('fluid flow', 'M259 236h6v13h-6zM273 236h6v13h-6z') +
            path('ripple', 'M250 251h40m-32 4h24')
          : ''),
    ],
    [
      35,
      [146, 244, 72, 22],
      path('b', 'M144 256H222L212 272H154z') +
        path('s', 'M150 266h66l-4 6h-58z') +
        path('b', 'M156 256v-8q9-6 18 0v8zM178 256v-8q9-6 18 0v8z') +
        path('b', 'M200 256v-15h13v15z') +
        path('l', 'M144 256H222') +
        path('ripple', 'M136 274h96m-80 5h60'),
    ],
    [
      36,
      [198, 232, 18, 14],
      windowPane(state, 203, 245, 7, 5) +
        path('o', 'M206 241v-12') +
        disc('w', 206, 228, 2.6) +
        disc('gl', 206, 228, 9),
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
  return { back, site, parts, mast: [20, 224] };
};

const solarPlant = (level: number, state: BuildingState): Drawing => {
  const ROWS = [
    { y: 270, s: 1 },
    { y: 232, s: 0.78 },
    { y: 201, s: 0.58 },
    { y: 178, s: 0.42 },
  ];
  const tableLines = (row: number, x: number) => {
    const { y, s } = ROWS[row];
    const at = (u: number, v: number) =>
      `${Math.round(x + s * (56 * u + 20 * v))} ${Math.round(y + s * (-24 - 10 * u + 24 * v))}`;
    const line = (a: Pair, b: Pair) => `M${at(...a)}L${at(...b)}`;
    const lower = Math.max(2, Math.round(4 * s));
    const cross = row > 2 ? [0.33, 0.67] : [0.25, 0.5, 0.75];
    return {
      s: `M${at(0.02, 1.35)}L${at(1, 1.4)}L${at(1.25, 1.75)}L${at(0.3, 1.75)}z`,
      o: `M${at(0.2, 0.9)}v${round(14 * s)}M${at(0.82, 0.9)}v${round(16 * s)}`,
      cell: `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}L${at(0, 1)}z`,
      b: `M${at(0, 1)}L${at(1, 1)}v${lower}L${at(0, 1).split(' ')[0]} ${Math.round(y) + lower}z`,
      glint: `M${at(0.5, 0)}L${at(0.75, 0)}L${at(0.5, 1)}L${at(0.25, 1)}z`,
      d: line([0, 0.5], [1, 0.5]) + cross.map((u) => line([u, 0], [u, 1])).join(''),
      f:
        row < 1
          ? [0.125, 0.375, 0.625, 0.875].map((u) => line([u, 0], [u, 1])).join('') +
            line([0, 0.25], [1, 0.25]) +
            line([0, 0.75], [1, 0.75])
          : '',
      l: row > 1 ? line([0, 0], [1, 0]) : `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}`,
    };
  };
  const tables = (row: number, xs: number[]) => {
    const drawn = xs.map((x) => tableLines(row, x));
    return (['s', 'o', 'cell', 'b', 'glint', 'd', 'f', 'l'] as const)
      .filter((kind) => (kind !== 'glint' || state !== 'halted') && drawn[0][kind])
      .map((kind) => path(kind, drawn.map((lines) => lines[kind]).join('')))
      .join('');
  };
  const boxOf = (row: number, x: number): Spot => {
    const { y, s } = ROWS[row];
    return [round(x), round(y - 34 * s), round(76 * s), round(42 * s)];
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
  const beams =
    level >= 20 && state === 'running'
      ? path(
          'ray',
          'M160 214L266 58M216 214L266 58M172 186L266 58M130 256L266 58' +
            (level >= 18 ? 'M272 246L266 58' : ''),
        )
      : '';

  const back =
    sky(134, 54, 27) +
    path('far', 'M0 138L40 126L88 134L150 118L206 132L262 116L320 130V170H0z') +
    path('f', 'M150 118l-20 12m20-12l-8 14m8-14l12 13M262 116l-22 12m22-12l-6 15m6-15l14 13') +
    path('near', 'M0 158Q70 140 150 150T320 146V180H0z') +
    grain(33, 18, [0, 300], [152, 164], 0.1) +
    path('soil', 'M0 172Q80 156 170 162T320 160V288H0z') +
    path('d', 'M0 172Q80 156 170 162T320 160') +
    path(
      'f',
      'M0 190Q90 176 180 182T320 180M0 212Q90 198 180 206T320 202M0 240Q90 228 180 238T320 232M0 276Q90 264 180 278T320 270',
    ) +
    grain(41, 30, [0, 310], [184, 284], 0.06);

  const site =
    path('ghostline', 'M126 212L170 204L186 224L142 232zM188 212L232 204L248 224L204 232z') +
    survey(92, 226) +
    flagPeg(126, 212) +
    flagPeg(248, 224) +
    path('b', 'M268 246v-14l12-5l14 4v14l-13 5z') +
    path('d', 'M268 232l13 5l13-6m-13 6v13');

  const parts: Part[] = [
    [24, [200, 116, 16, 46], pylon(206, 164, 44)],
    [
      10,
      [94, 90, 86, 74],
      path('d', 'M136 138Q150 124 151 105M181 105Q235 145 320 126') +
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
    [35, [262, 14, 10, 22], path('o', 'M266 36V20') + disc('w', 266, 18, 3)],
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

    ...[
      [
        [21, 150],
        [15, 182],
        [15, 214],
        [25, 118],
        [31, 246],
        [36, 86],
      ],
      [
        [14, 238],
        [8, 112],
        [5, 154],
        [6, 196],
        [29, 280],
      ],
      [
        [4, 68],
        [1, 126],
        [2, 184],
        [9, 242],
      ],
      [
        [11, 92],
        [12, 166],
        [18, 240],
      ],
    ].flatMap((places, i): Part[] => {
      const row = 3 - i;
      const standing = places.filter(([at]) => at < level).map(([, x]) => x);
      return [
        [0, null, standing.length ? tables(row, standing) : ''],
        ...places.map(([at, x]): Part => [at, boxOf(row, x), at === level ? tables(row, [x]) : '']),
      ];
    }),

    [
      3,
      [76, 234, 14, 14],
      path('b', 'M76 252v-14h12v14z') +
        path('s', 'M76 252v-14h4v14z') +
        path('l', 'M76 238h12') +
        path('w', 'M82 243h3v4h-3z'),
    ],
    [
      7,
      [34, 262, 50, 14],
      path('o', 'M34 276v-11M50 278v-11M66 280v-11M82 282v-11') +
        path('d', 'M34 268l48 6m-48-1l48 6'),
    ],
    [13, [104, 216, 14, 24], lampPost(100, 212, 20)],
    [
      16,
      [294, 136, 18, 24],
      path('o', 'M304 162V136M297 136h14M304 146h7') +
        disc('w', 296, 136, 2.6) +
        disc('w', 312, 136, 2.6),
    ],
    [
      23,
      [208, 264, 34, 14],
      path('d', 'M112 286Q220 274 320 281M150 288Q230 280 320 286') +
        path('b', 'M214 281v-8h16v-4h8v12z') +
        disc('b', 219, 281, 2.5) +
        disc('b', 233, 281, 2.5) +
        path('w', 'M232 271h4v3h-4z'),
    ],
    [27, [20, 196, 40, 12], oval('b', 48, 230, 22, 6)],
    [28, [38, 190, 20, 36], path('b', 'M40 230L44 196H52L56 230z') + path('d', 'M42 214h12')],
    [
      30,
      [16, 134, 66, 94],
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
    ],
    [33, [30, 200, 36, 28], path('o', 'M34 232L45 206M62 232L51 206')],
    [
      34,
      [82, 270, 24, 12],
      path('o', 'M98 284v-11M114 285v-11') +
        path('d', 'M82 274l32 3m-32 2l32 3') +
        path('w', 'M34 265l5-5l1 7zM82 271l5-5l1 7z'),
    ],
    [
      37,
      [60, 238, 14, 14],
      path('b', 'M60 256v-14h12v14z') +
        path('s', 'M60 256v-14h4v14z') +
        path('l', 'M60 242h12') +
        path('w', 'M66 247h3v4h-3z'),
    ],
    [20, null, beams],
  ];
  return { back, site, parts, mast: [16, 260] };
};

const drawings = {
  'mine-metallic': metalMine,
  'mine-crystalline': crystalMine,
  'mine-liquid': liquidSynthesizer,
  'power-solar': solarPlant,
} satisfies Record<string, (level: number, state: BuildingState) => Drawing>;

export type DrawnBuilding = keyof typeof drawings;
export const drawnBuildings = Object.keys(drawings) as DrawnBuilding[];
export const isDrawn = (type: string): type is DrawnBuilding => Object.hasOwn(drawings, type);

/** above it, every level looks like this one */
export const highestDrawnLevel = 40;

const escapeText = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function worksFor(draw: (typeof drawings)[DrawnBuilding], next: number) {
  const coming = draw(next, 'idle').parts.filter(([at]) => at === next);
  const spot = coming.find(([, spot]) => spot)?.[1];
  return group('ghost', coming.map(([, , art]) => art).join('')) + (spot ? scaffold(spot) : '');
}

/** the picture of a building as SVG markup; its styles are the `phb` rules in styles.css */
export function drawBuilding(
  type: DrawnBuilding,
  askedLevel: number,
  askedState: BuildingState,
  title: string,
): string {
  const draw = drawings[type];
  const level = Math.max(0, Math.min(highestDrawnLevel, Math.floor(askedLevel)));
  const state = level === 0 && askedState !== 'building' ? 'idle' : askedState;
  const { back, site, parts, mast } = draw(level, state);
  const built =
    level === 0
      ? site
      : parts
          .filter(([at]) => at <= level)
          .map(([, , art]) => art)
          .join('');
  const works = state === 'building' ? worksFor(draw, level + 1) : '';
  const veil = state === 'halted' ? path('veil', 'M0 0H320V288H0z') : '';
  const signal = level > 0 ? signalMast(state, ...mast) : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="phb" viewBox="0 0 320 288" role="img" ` +
    `data-type="${type}" data-level="${level}" data-state="${state}" style="--age:${40 + level * 1.5}%">` +
    `<title>${escapeText(title)}</title><g>${back}${built}${works}${veil}${signal}</g></svg>`
  );
}
