// Elementos da marca "Natal da Jana", tirados da referência de design.
export function Logo({ size = 48 }) {
  return (
    <svg viewBox="0 0 100 110" role="img" aria-label="Natal da Jana" style={{ width: size, height: size * 1.1 }}>
      <circle cx="50" cy="9" r="8" fill="none" stroke="#F5C518" strokeWidth="3.5" />
      <rect x="37" y="15" width="26" height="16" rx="5" fill="#F2EAD3" stroke="#0B2A1F" strokeWidth="1.5" />
      <circle cx="50" cy="70" r="38" fill="#C8261E" />
      <polygon points="50,46 62,66 50,86 38,66" fill="#F2EAD3" />
      <polygon points="26,58 33,66 26,74 19,66" fill="#6FA8F0" />
      <polygon points="74,58 81,66 74,74 67,66" fill="#6FA8F0" />
      <polygon points="50,88 56,95 50,102 44,95" fill="#6FA8F0" />
    </svg>
  );
}

export function Snowman({ width = 84, className = '' }) {
  return (
    <svg viewBox="0 0 120 150" aria-hidden="true" style={{ width }} className={className}>
      <circle cx="60" cy="108" r="38" fill="#fff" stroke="#0B2A1F" strokeWidth="2" />
      <circle cx="60" cy="52" r="28" fill="#fff" stroke="#0B2A1F" strokeWidth="2" />
      <polygon points="44,32 76,32 60,2" fill="#6FA8F0" />
      <circle cx="60" cy="3" r="5" fill="#E8821E" />
      <circle cx="50" cy="50" r="3.5" fill="#0B2A1F" />
      <circle cx="70" cy="50" r="3.5" fill="#0B2A1F" />
      <polygon points="58,58 82,62 58,67" fill="#E8821E" />
      <rect x="30" y="72" width="60" height="13" rx="6" fill="#F5C518" />
      <circle cx="60" cy="108" r="4" fill="#6FA8F0" />
      <circle cx="60" cy="124" r="4" fill="#6FA8F0" />
    </svg>
  );
}

export function Gingerbread({ width = 84, className = '' }) {
  return (
    <svg viewBox="0 0 120 130" aria-hidden="true" style={{ width }} className={className}>
      <g stroke="#D9943F" strokeLinecap="round" fill="#D9943F">
        <line x1="60" y1="46" x2="60" y2="88" strokeWidth="30" />
        <line x1="24" y1="58" x2="96" y2="58" strokeWidth="16" />
        <line x1="48" y1="92" x2="40" y2="116" strokeWidth="16" />
        <line x1="72" y1="92" x2="80" y2="116" strokeWidth="16" />
        <circle cx="60" cy="26" r="20" stroke="none" />
      </g>
      <path d="M44 44 Q60 54 76 44" stroke="#247A44" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="53" cy="22" r="2.5" fill="#C8261E" />
      <circle cx="67" cy="22" r="2.5" fill="#C8261E" />
      <path d="M54 30 Q60 35 66 30" stroke="#C8261E" strokeWidth="2.5" fill="none" />
      <circle cx="60" cy="68" r="3" fill="#C8261E" />
      <circle cx="60" cy="80" r="3" fill="#C8261E" />
    </svg>
  );
}

export function Tree({ width = 44, className = '' }) {
  return (
    <svg viewBox="0 0 100 120" aria-hidden="true" style={{ width }} className={className}>
      <polygon points="50,6 84,50 16,50" fill="#247A44" />
      <polygon points="50,30 92,84 8,84" fill="#2D8A4E" />
      <polygon points="50,58 98,108 2,108" fill="#247A44" />
      <rect x="42" y="108" width="16" height="12" fill="#D9943F" />
      <polygon points="50,0 53,7 61,7 55,12 57,20 50,15 43,20 45,12 39,7 47,7" fill="#F5C518" />
      <circle cx="40" cy="56" r="5" fill="#C8261E" />
      <circle cx="62" cy="76" r="5" fill="#F5C518" />
      <circle cx="32" cy="92" r="5" fill="#F5C518" />
      <circle cx="70" cy="100" r="5" fill="#C8261E" />
    </svg>
  );
}

export const Dots = ({ n = 3 }) => (
  <div className="dots3" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>
);

const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 47) % 100, size: 5 + ((i * 7) % 8), delay: -((i * 3.1) % 14), dur: 11 + ((i * 5) % 9), drift: ((i * 13) % 60) - 30,
}));
export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <i key={i} style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s`, '--drift': `${f.drift}px` }} />
      ))}
    </div>
  );
}

const CONFETTI_COLORS = ['#C8261E', '#F5C518', '#247A44', '#6FA8F0', '#F2EAD3', '#D9943F'];
const PIECES = Array.from({ length: 90 }, (_, i) => ({
  left: (i * 37) % 100, delay: ((i * 11) % 18) / 10, dur: 2.4 + ((i * 7) % 20) / 10,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], w: 7 + (i % 5) * 2, rot: (i * 53) % 360, round: i % 4 === 0,
}));
export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {PIECES.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, width: p.w, height: p.round ? p.w : p.w * 1.6, background: p.color,
          borderRadius: p.round ? '50%' : 2, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, '--rot': `${p.rot}deg` }} />
      ))}
    </div>
  );
}
