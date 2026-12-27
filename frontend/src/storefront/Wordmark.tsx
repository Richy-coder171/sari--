import { brand } from "../config/brand";

export default function Wordmark({ onHome }: { onHome: () => void }) {
  return (
    <button className="wordmark" onClick={onHome} aria-label={brand.name + " home"}>
      <svg
        viewBox="0 0 60 54"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M30 5C19 17 19 29 30 41C41 29 41 17 30 5Z" />
        <path d="M30 41C17 39 10 28 11 13Q18 15 23 21M30 41C43 39 50 28 49 13Q42 15 37 21" />
        <path d="M30 41Q9 45 2 24L13 26M30 41Q51 45 58 24L47 26M30 41Q20 54 7 43Q12 40 18 40M30 41Q40 54 53 43Q48 40 42 40" />
        <path
          fill="currentColor"
          stroke="none"
          d="M30 16Q22 26 30 37Q38 26 30 16M30 43L34 48L30 53L26 48Z"
        />
        <circle cx="17" cy="9" r="1.1" />
        <circle cx="43" cy="9" r="1.1" />
      </svg>
      <span>
        SUMITRA<small>COLLECTION</small>
      </span>
    </button>
  );
}
