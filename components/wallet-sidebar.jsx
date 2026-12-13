// Shared line icons for the wallet navigation, forms and activity feed.
const paths = {
  dashboard: "M3 10V4h7v6zM14 10V4h7v6zM3 20v-6h7v6zM14 20v-6h7v6z",
  wallet:
    "M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10H5a2 2 0 0 1-2-2V6m18 6h-5a1.5 1.5 0 0 0 0 3h5",
  send: "M5 19 19 5M6 5h13v13",
  receive: "M19 5 5 19M5 6v13h13",
  swap: "M3 8h17l-4-4M21 16H4l4 4",
  bridge: "M2 17h20M6 21V5m12 16V5M2 12q3-2 4-7 6 15 12 0 1 5 4 7M10 11v6m4-6v6",
  activity: "M3 11a9 9 0 1 1 2.4 7M3 5v6h6m3-4v5l3 2",
  portfolio: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zm10 0h2v2h-2zm6 0v3h-1m-5 3h3m3 0h.1",
  gasless: "M13 2 4 14h7l-1 8 10-13h-8z",
  ai: "M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8Zm9-2v6m-3-3h6m-3 11v4m-2-2h4",
  split:
    "M3 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1m-3-13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3-3q5 3 0 6m2 4q4 1 4 6",
  contacts:
    "M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5V3ZM3 7h3m-3 5h3m-3 5h3m9-8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm-6 8q3.5-6 7 0",
  next: "m9 6 6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  up: "M12 20V4m-7 7 7-7 7 7",
  copy: "M8 8h12v13H8zM4 16V3h11",
  exit: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
  eye: "M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
  hidden: "M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 13 7",
  refresh: "M4 10a8 8 0 0 1 15-2l1 2m0-6v6h-6M20 14A8 8 0 0 1 5 16l-1-2m0 6v-6h6",
  shield: "m12 2 8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6",
  close: "M5 5l14 14M19 5 5 19",
  plus: "M4 12h16m-8-8v16",
  minus: "M4 12h16",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  link: "M9 15l6-6m-4-2 2-2a4.25 4.25 0 0 1 6 6l-2 2m-4 4-2 2a4.25 4.25 0 0 1-6-6l2-2"
};
export function FeatureIcon({ name }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] || paths.dashboard} />
    </svg>
  );
}
