const P = {
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  home: <path d="M4 11.5 12 4.5l8 7M6 10v9.5h12V10M10 19.5v-5h4v5" />,
  bag: <path d="M5.5 8.5h13l1 11.5h-15zM9 8.5V7a3 3 0 0 1 6 0v1.5" />,
  box: <path d="m4 8 8-4 8 4v8.5l-8 4-8-4zM4 8l8 4 8-4M12 12v8.5" />,
  list: <path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
  cash: <path d="M3 6.5h18v11H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6.5 12h.01M17.5 12h.01" />,
  truck: <path d="M3 6.5h11v10H3zM14 10h4l3 3.2v3.3h-7M7.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6ZM17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z" />,
  chart: <path d="M4 20h16M6.5 20v-6M12 20V5M17.5 20v-9.5" />,
  search: <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3 20 20" />,
  down: <path d="M12 4.5v11M7 11l5 5 5-5M5 20h14" />,
  up: <path d="M12 16V5M7 9.5 12 4.5l5 5M5 20h14" />,
  fold: <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  menu: <path d="M4 8h16M4 16h16" />,
  undo: <path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3" />,
  spark: <path d="M12 3.5c.7 4.8 3.2 7.6 8.5 8.5-5.3.9-7.8 3.7-8.5 8.5-.7-4.8-3.2-7.6-8.5-8.5 5.3-.9 7.8-3.7 8.5-8.5Z" />,
  mic: <path d="M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3" />,
  wave: <path d="M4 10v4M8 7v10M12 4v16M16 7.500v9M20 10v4" />,
  camera: <path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" />,
  sound: <path d="M4.5 9.5v5H8l4.5 4v-13L8 9.5zM16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2" />,
  cube: <path d="m12 3.5 7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.5 7.7 12 12l7.5-4.3M12 12v8.5M8.2 5.6l7.5 4.3" />,
  pen: <path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3" />,
  bin: <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7" />,
  out: <path d="M14 5H6v14h8M11 12h9M16.5 8.5 20 12l-3.5 3.5" />,
  plug: <path d="M9 3.5V8M15 3.5V8M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v3.5" />,
};
export type IconName = keyof typeof P;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>{P[name]}</svg>;
}

/** A V whose second stroke is the part that is yours. Keep in step with src/app/icon.svg. */
export function Mark({ size = 24 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0"><path fill="currentColor" d="M3 5h7.5l9 22H13z" /><path fill="#3b74ff" d="M21.5 5H29l-6.5 16.5-3.8-9.2z" /></svg>;
}
