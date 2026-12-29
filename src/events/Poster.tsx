import { memo, useRef, useState, useEffect } from "react";
import { Music2, Mic, Drama, Guitar, PersonStanding } from "lucide-react";
import { type Activity } from "./data";
import { symbols } from "./symbols";
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export function Poster({ event: e }: { event: Activity }) {
  const { Icon, color } = symbols[e.kind];
  const music =
    e.title.includes("脱口秀") || e.title.includes("喜剧")
      ? Mic
      : e.title.includes("戏剧") || e.title.includes("回到大理")
        ? Drama
        : e.id === "jazz"
          ? Guitar
          : Music2;
  const Instrument = music;
  const night = e.kind === "节庆";
  const bg =
    e.id === "cat"
      ? "#ffc857"
      : night
        ? "#152556"
        : e.kind === "演出"
          ? "#b12535"
          : e.kind === "市集"
            ? "#f8b967"
            : e.kind === "户外"
              ? "#82d7eb"
              : color;
  return (
    <svg viewBox="0 0 100 112" className="poster" aria-hidden>
      <rect width="100" height="112" fill={bg} />
      {e.id.includes("sanyuejie") ? (
        <>
          <rect width="100" height="112" fill="#235561" />
          <circle cx="23" cy="38" r="18" fill="#ffefb4" />
          {seq(5).map((i) => (
            <g
              key={i}
              transform={
                "translate(" + (17 + i * 17) + " " + (73 + (i % 2) * 21) + ")"
              }
            >
              <path
                d="M-23 39V0L0 -18L23 0V39"
                fill={i % 2 ? "#eda66f" : "#fffae4"}
              />
              <path
                d="M-26 0L0 -19L26 0"
                fill="none"
                stroke="#334355"
                strokeWidth="5"
              />
              <rect x="-5" y="1" width="10" height="16" fill="#3b4649" />
            </g>
          ))}
          {[49, 77].map((x, i) => (
            <g key={x} transform={"translate(" + x + " " + (17 + i * 16) + ")"}>
              <path d="M0 -45V18" stroke="#f7c257" strokeWidth="3" />
              <ellipse rx="12" ry="10" fill="#ff5827" />
            </g>
          ))}
        </>
      ) : e.id === "cat" ? (
        <>
          <circle cx="23" cy="28" r="16" fill="#fff4d3" />
          <path
            fill="#232831"
            d="M17 112Q20 84 44 72Q23 59 24 24L43 39Q53 36 63 40L85 27Q87 53 78 68L92 112"
          />
          {[43, 66].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy={54} rx="7" ry="5" fill="#ffe77c" />
              <ellipse cx={x} cy={54} rx="2" ry="5" />
            </g>
          ))}
          <path d="M52 63h7l-4 4" fill="#ff9877" />
          <path
            d="M41 65L9 58M40 70L5 75M68 65L96 60M69 69L98 78M48 74Q54 72 55 67Q57 72 62 73"
            stroke="#fff5c7"
            fill="none"
          />
          <path
            d="M42 84Q61 93 83 82"
            strokeWidth="5"
            stroke="#f15c3d"
            fill="none"
          />
          <circle cx="61" cy="93" r="5" fill="#ffe4a1" />
        </>
      ) : e.id === "dali70" ? (
        <>
          <rect width="100" height="112" fill="#22578e" />
          {seq(6).map((i) => (
            <path
              key={i}
              d="M0 15Q25 -10 50 15T100 15"
              transform={"translate(0 " + i * 18 + ")"}
              fill="none"
              stroke="#86cbd7"
              strokeWidth="2"
              strokeDasharray="3 3"
            />
          ))}
          <circle cx="48" cy="38" r="30" fill="#f8a650" />
          {[24, 50, 76].map((x, j) => (
            <g
              key={x}
              transform={
                "translate(" + x + " 93) scale(" + (j === 1 ? 1 : 0.63) + ")"
              }
            >
              <path d="M-11 0L-6 -67L0 -81L6 -67L11 0" fill="#fff5cf" />
              {seq(9).map((i) => (
                <rect
                  key={i}
                  x={-14 + i * 0.72}
                  y={-5 - i * 7.5}
                  width={28 - i * 1.44}
                  height="3.5"
                  fill="#d8bd8a"
                />
              ))}
            </g>
          ))}
          <path d="M0 92Q32 77 65 90T101 87V112H0Z" fill="#66b59b" />
        </>
      ) : e.id === "run" ? (
        <>
          <circle cx="74" cy="37" r="27" fill="#ffe298" />
          <path d="M0 38L37 18L84 53L100 39V112H0" fill="#268395" />
          <path d="M0 63Q24 45 100 58V112H0" fill="#4cbed2" />
          <path d="M0 84L100 71V112H0" fill="#f5743c" />
          <path d="M0 95L100 79M0 106L100 88" stroke="white" strokeWidth="2" />
          <g transform="translate(11 20) rotate(13 34 32)">
            <PersonStanding color="#132d45" size={68} strokeWidth={3} />
          </g>
        </>
      ) : night && e.id !== "jazz" ? (
        <>
          {[
            [26, 33, 22],
            [75, 26, 17],
            [59, 56, 24],
          ].map(([x, y, r], j) => (
            <g key={j} transform={"translate(" + x + " " + y + ")"}>
              {seq(19).map((i) => (
                <path
                  key={i}
                  transform={"rotate(" + i * 19 + ")"}
                  stroke={["#ffd377", "#ff836e", "#fff0bd"][j]}
                  strokeWidth="1.6"
                  d={"M0 " + -r + "v" + r * 0.67 + "m0 2v2"}
                />
              ))}
            </g>
          ))}
          {seq(12).map((i) => (
            <g
              key={i}
              transform={
                "translate(" + i * 9 + " " + (66 + ((i * 23) % 19)) + ")"
              }
            >
              <rect
                width="10"
                height="43"
                fill={i % 2 ? "#304e82" : "#386190"}
              />
              <path
                stroke="#ffd479"
                strokeDasharray="3 3"
                strokeWidth="3"
                d="M4 4v23"
              />
            </g>
          ))}
          <path
            d="M-3 73Q34 109 102 54M-5 59Q37 96 105 71"
            stroke="#ffd671"
            strokeDasharray="3 2"
            strokeWidth="3"
            fill="none"
          />
          <path d="M0 97Q50 92 100 98V112H0" fill="#14254a" />
          <path
            stroke="#ffab45"
            strokeDasharray="3 6 5 2 8 4"
            strokeWidth="2"
            d="M0 100h90m-81 4h94m-87 4h60"
          />
        </>
      ) : e.kind === "市集" ? (
        <>
          <circle cx="74" cy="25" r="18" fill="#ffeec6" />
          <path
            d="M0 5Q56 40 100 6"
            fill="none"
            stroke="#944632"
            strokeWidth="2"
          />
          {seq(8).map((i) => (
            <circle
              key={i}
              cx={i * 13 + 6}
              cy={11 + 14 * Math.sin(i * 0.45)}
              r="3.4"
              fill="#fff7cb"
            />
          ))}
          <path d="M10 44H90V110H10" fill="#804331" />
          {seq(7).map((i) => (
            <path
              key={i}
              fill={i % 2 ? "#ffe9b3" : "#ee4c32"}
              d={`M${8 + i * 12} 37h12l${i * 2 - 5} 23q-8 15 -16 0Z`}
            />
          ))}
          {seq(17).map((i) => (
            <circle
              key={i}
              cx={8 + ((i * 17) % 81)}
              cy={74 + ((i * 9) % 13)}
              r="6"
              fill={["#ffa730", "#a6ce60", "#ed6342"][i % 3]}
            />
          ))}
          <path d="M5 87h90v25H5" fill="#d4472e" />
          <path stroke="#ffd694" strokeWidth="4" d="M3 89H98" />
        </>
      ) : e.kind === "户外" ? (
        <>
          <circle cx="70" cy="24" r="15" fill="#fff6ce" />
          <path fill="#4a85ad" d="M-10 76L26 21L54 57L76 36L115 76V111H-10" />
          <path
            fill="white"
            d="M7 50L26 21L45 46L30 38L25 46L20 40 M60 51L76 36L91 51L76 46L71 51"
          />
          <path d="M0 67Q45 55 100 88V112H0" fill="#dcf7fb" />
          <path d="M0 108Q67 61 100 68V112H0" fill="#fff" />
          {[9, 25, 80, 93].map((x, i) => (
            <path
              key={x}
              transform={"translate(" + x + " " + (49 + i * 9) + ")"}
              fill="#175458"
              d="M0 0L-9 19H-5L-12 35H-2V40H2V35H12L5 19H9Z"
            />
          ))}
        </>
      ) : e.kind === "演出" || e.id === "jazz" ? (
        <>
          {seq(10).map((i) => (
            <path
              key={i}
              d={"M" + 10 * i + " 0l5 62L" + (i * 10 + 9) + " 0"}
              fill="#8b152a"
            />
          ))}
          <circle cx="50" cy="52" r="32" fill="#ffae51" />
          <path fill="#461c34" d="M0 89Q62 64 100 85V112H0" />
          <g transform="translate(20 25) rotate(-12 30 30)">
            <Instrument size={58} strokeWidth={2.8} color="#511c26" />
          </g>
          {seq(11).map((i) => (
            <path
              key={i}
              stroke="#ffe2b5"
              strokeWidth="8"
              d={"M" + (i * 9 + 4) + " " + (94 + 6 * Math.sin(i * 0.6)) + "v18"}
            />
          ))}
        </>
      ) : (
        <>
          <circle r="42" cx="28" cy="92" fill="#9bd6e3" />
          <circle r="35" cx="90" cy="12" fill="#ffc66f" />
          <g transform="translate(20 29)">
            <Icon color="#fff9df" size={60} strokeWidth={1.4} />
          </g>
        </>
      )}
    </svg>
  );
}

// Share one observer across the list. Mount detailed vector artwork only
// within a few rows of the viewport. The slot has the final poster dimensions.
const observers = new WeakMap<Element, (visible: boolean) => void>();
const near = new IntersectionObserver(
  (entries) => {
    for (const item of entries)
      observers.get(item.target)?.(item.isIntersecting);
  },
  { rootMargin: "360px 0px" },
);
export const ListPoster = memo(function ListPoster({
  event,
}: {
  event: Activity;
}) {
  const slot = useRef<HTMLSpanElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const target = slot.current!;
    observers.set(target, setShow);
    near.observe(target);
    return () => {
      near.unobserve(target);
      observers.delete(target);
    };
  }, []);
  return (
    <span className="poster cover-slot" ref={slot}>
      {show && <Poster event={event} />}
    </span>
  );
});
