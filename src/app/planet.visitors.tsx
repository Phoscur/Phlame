import type { PlanetPicture } from './planet.pictures';

/**
 * Somebody is always passing by: a small drawing in the lines of the buildings, in front of the
 * picture of the planet. Each is 48 by 32 units, drawn in the colour of its class and filled with
 * the dark of the sky.
 */
const visitors: Record<PlanetPicture, { colour: string; lines: string; at: string }> = {
  // a satellite with its panels
  ocean: {
    colour: 'text-energy',
    at: 'right-[6%] top-[12%]',
    lines:
      '<path d="M20 12h8v9h-8zM20 16.500H4M28 16.500h16M24 12V7M20 7a4 4 0 0 0 8 0z"/>' +
      '<path d="M4 12h11v9H4zM33 12h11v9H33zM9.500 12v9M38.500 12v9"/>',
  },
  // a whale that has lost its sea
  jungle: {
    colour: 'text-crystalline',
    at: 'right-[4%] top-[8%]',
    lines:
      '<path d="M5 17c2-7 11-10 20-8 6 1 9 5 13 5 2-1 2-5 1-8 3 1 4 3 4 5 1-1 3-2 4-1-1 4-4 6-7 7-4 7-13 9-21 8-8 0-15-3-14-8z"/>' +
      '<path d="M5 18c6 2 12 2 17 0M12 14h.1M21 21c1 3 4 5 7 5-1-3-2-5-4-6M15 6c0-2-2-3-3-2M15 6c0-2 2-3 3-2"/>',
  },
  // a rocket on its way out
  lava: {
    colour: 'text-ink',
    at: 'right-[6%] top-[14%]',
    lines:
      '<g transform="rotate(38 24 16)"><path d="M20 21V11c0-4 2-7 4-9 2 2 4 5 4 9v10zM20 15l-4 5v3l4-2M28 15l4 5v3l-4-2"/><circle cx="24" cy="10.500" r="1.800"/>' +
      '<path class="text-metallic" d="M22 21l-1 5 2-1 1 5 1-5 2 1-1-5"/></g>',
  },
  // a comet
  ice: {
    colour: 'text-liquid',
    at: 'right-[45%] top-[10%]',
    lines:
      '<circle cx="9" cy="24" r="4.500"/><path d="M12 19.500L36 5M14.500 23L44 11M13.500 21.200L28 13M34 11.500l5-2.700M8 22.500h.1M10 25.500h.1"/>',
  },
  // a probe that listens
  desert: {
    colour: 'text-action',
    at: 'right-[5%] top-[12%]',
    lines:
      '<path d="M12 4c-3 7 1 15 9 17zM12 4l9 17M16.500 12.500L11 14.500M23 18h10v8H23zM33 22h12M39 19.500v5M43 19.500v5M26 18l3-9M27 9h4"/>',
  },
  // somebody mending something, on a line
  rust: {
    colour: 'text-ink',
    at: 'right-[42%] top-[10%]',
    lines:
      '<circle cx="15" cy="9" r="5"/><path d="M12 8.500c0-2 6-2 6 0v1.500c0 2-6 2-6 0zM11.500 13.500L9 20l5 1-2 7M18.500 13.500l2 6-3 2 3 6M12 14h6M19 15l6 1 2-3M10.500 16l-5-2-1.500-4"/>' +
      '<path class="text-metallic" d="M20 19c6 6 10-4 16 0 4 2.500 7 1 10-3"/>',
  },
  // a flag on a rock of the belt
  moon: {
    colour: 'text-metallic',
    at: 'right-[7%] top-[36%]',
    lines:
      '<path d="M22 24V5M22 5c5-2 8 2 14 0v8c-6 2-9-2-14 0"/><path class="text-edge" d="M10 28c0-3 5-5 11-5s14 1 16 5c-4 3-23 3-27 0zM17 26h.1M28 27h.1"/>',
  },
  // nobody we know
  sulphur: {
    colour: 'text-liquid',
    at: 'right-[44%] top-[10%]',
    lines:
      '<path d="M16 12c0-5 3-8 8-8s8 3 8 8"/><path d="M4 15c0-3 9-4.500 20-4.500S44 12 44 15s-9 5-20 5-20-2-20-5z"/><path d="M12 15.500h.1M20 16.500h.1M28 16.500h.1M36 15.500h.1"/>' +
      '<path stroke-dasharray="2 3" d="M18 22l-5 8M30 22l5 8M24 22.500V30"/>',
  },
  // an old telescope
  crystal: {
    colour: 'text-energy',
    at: 'right-[4%] top-[10%]',
    lines:
      '<g transform="rotate(-24 24 16)"><path d="M12 10h24v11H12zM8 8.500h4v14H8zM36 12.500h5v6h-5M18 10v11M30 10v11"/><path d="M20 21v6h9v-6M22 10V5h6v5"/></g>',
  },
  // an airship for a world without ground
  amber: {
    colour: 'text-metallic',
    at: 'right-[44%] top-[10%]',
    lines:
      '<path d="M4 13C8 6 16 4 25 4s16 4 18 9c-2 5-9 9-18 9S8 20 4 13zM4 13L1 7M4 13l-3 6M4 13h39M14 6c-3 4-3 10 0 14M34 6c3 4 3 10 0 14"/><path d="M19 22l1 6h9l1-6M23 28v-3M26 28v-3"/>',
  },
  // a tug that takes a rock home
  ringed: {
    colour: 'text-industry',
    at: 'right-[5%] top-[10%]',
    lines:
      '<path d="M5 13h9l5 4v5H5zM8 13V9h5v4M5 16H2v4h3M10 17h4"/><path d="M19 19h7"/><path class="text-metallic" d="M27 17l4-7 8-1 6 6-1 8-7 5-7-3zM34 15h.1M39 20h.1M33 22h.1"/>',
  },
  // a ship under sail in the wind of the sun
  azure: {
    colour: 'text-on-picture',
    at: 'right-[45%] top-[8%]',
    lines:
      '<path d="M8 23h30l-5 6H13zM23 23V3M23 4c8 2 12 8 12 16H23M23 7c-6 3-10 8-11 13h11M23 3l4 1"/><path class="text-liquid" d="M1 26h4M41 26h6M3 30h7M37 30h5"/>',
  },
};

export const Visitor = ({ picture }: { picture: PlanetPicture }) => {
  const { colour, lines, at } = visitors[picture];
  return (
    <svg
      viewBox="0 0 48 32"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={`planet-visitor pointer-events-none absolute h-8 scheme-dark @4xl:h-14 ${at} ${colour}`}
    >
      <g dangerouslySetInnerHTML={{ __html: lines }}></g>
    </svg>
  );
};
