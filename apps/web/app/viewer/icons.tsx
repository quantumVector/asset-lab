const paths = {
  previous: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", close: "M5 5l14 14M19 5L5 19",
  in: "M5 12h14M12 5v14", out: "M5 12h14",
  reset: "M3 10a9 9 0 1 1 2 8M3 4v6h6",
  wire: "M12 2 2 17l10 5 10-5L12 2 8 17h14M8 17l4 5 4-5-4-15M2 17h6",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  shrink: "M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6",
  light: "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  dark: "M21 14A9 9 0 0 1 10 3a9.1 9.1 0 1 0 11 11Z",
  cube: "M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2Zm0 20V12L2.8 7m9.2 5 9.2-5",
};
export type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
