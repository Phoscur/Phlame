import type { ResourceIdentifier } from './engine/resources';

export interface Icon {
  className?: string;
}

const silhouettes: Record<
  ResourceIdentifier,
  { colour: string; outline: string; facets?: string }
> = {
  null: { colour: '', outline: '' },
  metallic: {
    colour: 'text-metallic',
    outline: 'M2 12l4-7h9l3 7-4 3H5z',
    facets: 'M6 6l3 5 7 .3M9 11l-3 3',
  },
  crystalline: {
    colour: 'text-crystalline',
    outline: 'M10 1l7 8-7 10-7-10z',
    facets: 'M10 3L7.8 9l2.2 7.5L12 9zM4 9h12',
  },
  liquid: {
    colour: 'text-liquid',
    outline: 'M10 1c-1 4-6.5 7.5-6.5 11.6a6.5 6.5 0 0013 0C16.5 8.5 11 5 10 1z',
    facets: 'M6 12c0 2.2 1.4 3.8 3.5 4',
  },
  energy: { colour: 'text-energy', outline: 'M11 1L3 11h6l-1 8 9-12h-6z' },
};

export const ResourceIcon = ({ type, className }: Icon & { type: ResourceIdentifier }) => {
  const { colour, outline, facets } = silhouettes[type];
  return (
    <svg viewBox="0 0 20 20" class={`${colour} ${className ?? ''}`} aria-hidden="true">
      <path fill="currentColor" d={outline} />
      {facets && <path class="stroke-panel" fill="none" d={facets} />}
    </svg>
  );
};

const line = {
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.6',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
} as const;

export const ClockIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15M10 6v4l3 2" />
  </svg>
);

export const HourglassIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M5 2.5h10M5 17.5h10M6 2.5c0 4 3 5 4 7.5c1-2.5 4-3.5 4-7.5M6 17.5c0-4 3-5 4-7.5c1 2.5 4 3.5 4 7.5" />
  </svg>
);

export const LevelUpIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M4 10l6-6l6 6M4 16l6-6l6 6" />
  </svg>
);

export const LockIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M4.5 9h11v8h-11zM7 9V6.5a3 3 0 0 1 6 0V9M10 12v2" />
  </svg>
);

export const LevelDownIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M10 4v12M5 11l5 5l5-5" />
  </svg>
);

export const DestroyIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10M9 9v4M11 9v4" />
  </svg>
);

export const ChevronIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M7.5 4.5L13 10l-5.5 5.5" />
  </svg>
);

/** struck through while the button around it is not pressed */
export const EyeIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M2 10c2-3.5 5-5 8-5s6 1.5 8 5c-2 3.5-5 5-8 5s-6-1.5-8-5z" />
    <circle cx="10" cy="10" r="2.2" />
    <path class="group-aria-pressed:hidden" d="M4 16L16 4" />
  </svg>
);

/** its knob is on the right while the button around it is pressed */
export const SwitchIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <rect x="1" y="5" width="18" height="10" rx="5" />
    <circle class="group-aria-pressed:hidden" cx="6" cy="10" r="2" />
    <circle class="hidden group-aria-pressed:block" cx="14" cy="10" r="2" fill="currentColor" />
  </svg>
);

export const PencilIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M4 16l1-4 8-8 3 3-8 8zM11 6l3 3" />
  </svg>
);

export const CheckIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M4 10.5l4 4 8-9" />
  </svg>
);

export const CrossIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true" {...line}>
    <path d="M5 5l10 10M15 5L5 15" />
  </svg>
);

/** a store filled up to its brim */
export const FullStoreIcon = ({ className }: Icon) => (
  <svg viewBox="0 0 20 20" class={className} aria-hidden="true">
    <path fill="none" stroke="currentColor" stroke-width="2" d="M3 2v16h14V2" />
    <path fill="currentColor" d="M5 4h10v12H5z" />
  </svg>
);
