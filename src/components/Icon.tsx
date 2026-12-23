const PATHS = {
  body: 'M12 7a2.6 2.6 0 1 0 0-5.2A2.6 2.6 0 0 0 12 7zM5 10.5h14M9.5 10.5v5L8 22M14.5 10.5v5L16 22M9.5 15.5h5',
  results: 'M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11',
  reports: 'M14 2.5H6.5A1.5 1.5 0 0 0 5 4v16a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 20V7.5zM14 2.5v5h5M8.5 12h7M8.5 16h7',
  ask: 'M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1zM8 9h8M8 12.5h5',
  about: 'M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zM12 11v6M12 7.2v.1',
  send: 'M12 20V4.500M5.500 11L12 4.500l6.500 6.500', stop: 'M7 7h10v10H7z', check: 'M5 12.500l4.500 4.500L19 7.500',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6L6 18', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7',
  turn: 'M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5', reset: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', full: 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4',
  layers: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5', isolate: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM12 2v3M12 19v3M2 12h3M19 12h3',
  play: 'M8 5l11 7-11 7z', pause: 'M8.5 5v14M15.5 5v14', sound: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', mute: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5',
  search: 'M10.500 17.500a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15.700 15.700L20.500 20.500', copy: 'M9 8h11v13H9zM15 8V3H4v13h5',
  sun: 'M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 1.500v2.500M12 20v2.500M1.500 12H4M20 12h2.500M4.600 4.600l1.700 1.700M17.700 17.700l1.700 1.700M4.600 19.400l1.700-1.700M17.700 6.300l1.700-1.700', moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  print: 'M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z', edit: 'M4 20l1-4L16.5 4.5l3 3L8 19z', upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
}
export type IconName = keyof typeof PATHS
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
