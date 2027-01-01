export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="brand-crest"
    >
      <path
        d="M5 4h26l2 2v16.5c0 1.4-.7 2.8-1.9 3.6L18 33.6 4.9 26.1C3.7 25.3 3 23.9 3 22.5V6l2-2z"
        fill="#142b22"
        stroke="#d9b15c"
        strokeWidth="1.8"
      />
      <path
        d="M10.5 23.5c-.6-4.2 1.1-9 4.5-12.4 3.4-3.4 8.2-5.1 12.4-4.5.6 4.2-1.1 9-4.5 12.4-3.4 3.4-8.2 5.1-12.4 4.5z"
        fill="#e86526"
      />
      <path d="M15.1 18.9l5.8-5.8" stroke="#f4ede0" strokeWidth="1.8" strokeLinecap="square" />
      <path
        d="M16.1 14.9l2.4 2.4M18.3 12.7l2.4 2.4M13.9 17.1l2.4 2.4"
        stroke="#f4ede0"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      <path
        d="M7.5 11.5h2M7.5 15.5h1.4M26.5 20.5h2M27.1 16.5h1.4"
        stroke="#d9b15c"
        strokeWidth="1.2"
        opacity="0.8"
      />
    </svg>
  );
}
