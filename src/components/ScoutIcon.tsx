import type { SVGProps } from 'react';

const paths = {
  scout: 'M11 11m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M15 15l4 4M11 8v6M8 11h6',
  library: 'M5 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2m-2 13a2 2 0 0 1 2-2h13M8 8h7m-7 3h5',
  compare: 'M4 5h6v14H4zM14 5h6v14h-6zM6.5 9h1m9 0h1m-11 4h1m9 0h1',
  settings: 'M4 7h7m4 0h5M4 17h3m4 0h9M11 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  plus: 'M12 5v14m-7-7h14',
  link: 'M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2',
  person: 'M12 8m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 19v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2',
  download: 'M12 4v11m-4-4 4 4 4-4m-11 6v3h14v-3',
  search: 'M10 10m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0m9 4 5 5',
  chevron: 'm9 6 6 6-6 6',
  close: 'm6 6 12 12M18 6 6 18',
  back: 'm12 5-7 7 7 7M5 12h14',
} as const;

export function ScoutIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: keyof typeof paths }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d={paths[name]} />
    </svg>
  );
}
