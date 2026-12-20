// Gezeichnete Porträts der Begleitfiguren (eigene SVG-Grafik, weich schattiert wie Spielfiguren).
import { useId } from 'react';
import { shade } from '../render/iso';
import { PersonaDef } from '../sim/personas';

type Look = PersonaDef['look'];

// Eine Büste im 100×100-Raster; (x, y) verschiebt, s skaliert
function Bust({ look, x = 0, y = 0, s = 1, child = false }: { look: Look; x?: number; y?: number; s?: number; child?: boolean }) {
  const id = useId().replace(/:/g, '');
  const skin = look.skin, hair = look.hair, shirt = look.shirt;
  const headRy = child ? 20 : 22, headRx = child ? 19 : 18.5;
  const eyeY = child ? 47 : 45;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <radialGradient id={`sk${id}`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor={shade(skin, 1.1)} />
          <stop offset="0.7" stopColor={skin} />
          <stop offset="1" stopColor={shade(skin, 0.82)} />
        </radialGradient>
        <linearGradient id={`sh${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(shirt, 1.12)} />
          <stop offset="1" stopColor={shade(shirt, 0.78)} />
        </linearGradient>
        <linearGradient id={`hr${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(hair, 1.25)} />
          <stop offset="1" stopColor={shade(hair, 0.8)} />
        </linearGradient>
      </defs>
      {/* Haare hinten (lang) */}
      {look.hairStyle === 'long' && <path d="M29 42 C27 20 73 20 71 42 L74 84 C66 90 34 90 26 84 Z" fill={`url(#hr${id})`} />}
      {/* Schultern und Oberteil */}
      <path d="M12 100 C14 84 26 77 40 75 L60 75 C74 77 86 84 88 100 Z" fill={`url(#sh${id})`} />
      <path d="M40 75 L50 84 L60 75" fill="none" stroke={shade(shirt, 0.7)} strokeWidth="1.4" strokeLinejoin="round" />
      {/* Hals */}
      <path d="M42 60 L42 76 Q50 81 58 76 L58 60 Z" fill={shade(skin, 0.88)} />
      {/* Ohren */}
      <ellipse cx={50 - headRx - 0.5} cy={eyeY + 2} rx="3.6" ry="5" fill={shade(skin, 0.92)} />
      <ellipse cx={50 + headRx + 0.5} cy={eyeY + 2} rx="3.6" ry="5" fill={shade(skin, 0.92)} />
      {look.earrings && <><circle cx={50 - headRx - 0.5} cy={eyeY + 7.5} r="1.6" fill="#e3c26b" /><circle cx={50 + headRx + 0.5} cy={eyeY + 7.5} r="1.6" fill="#e3c26b" /></>}
      {/* Kopf */}
      <ellipse cx="50" cy={child ? 46 : 44} rx={headRx} ry={headRy} fill={`url(#sk${id})`} />
      {/* Bart */}
      {look.beard && <path d="M32 48 C33 66 42 70 50 70 C58 70 67 66 68 48 C66 56 61 60 50 60 C39 60 34 56 32 48 Z" fill={shade(hair, 1.1)} opacity="0.9" />}
      {/* Wangen */}
      <circle cx="39" cy={eyeY + 8} r="4" fill="#e0786a" opacity="0.18" />
      <circle cx="61" cy={eyeY + 8} r="4" fill="#e0786a" opacity="0.18" />
      {/* Augen */}
      {[43, 57].map((ex) => (
        <g key={ex}>
          <ellipse cx={ex} cy={eyeY} rx="4" ry="3.3" fill="#fbfaf7" />
          <circle cx={ex + 0.3} cy={eyeY + 0.2} r="2.4" fill={look.hairStyle === 'grey' ? '#58708a' : '#5a3b25'} />
          <circle cx={ex + 0.3} cy={eyeY + 0.2} r="1.1" fill="#1d1714" />
          <circle cx={ex + 1.1} cy={eyeY - 0.8} r="0.75" fill="#ffffff" />
          <path d={`M${ex - 4.2} ${eyeY - 0.8} Q${ex} ${eyeY - 4.4} ${ex + 4.2} ${eyeY - 0.8}`} fill="none" stroke={shade(skin, 0.6)} strokeWidth="0.9" />
        </g>
      ))}
      {/* Augenbrauen */}
      <path d={`M38.5 ${eyeY - 6} Q43 ${eyeY - 8.5} 47 ${eyeY - 6.4}`} fill="none" stroke={shade(hair, look.hairStyle === 'grey' ? 0.75 : 0.9)} strokeWidth="1.6" strokeLinecap="round" />
      <path d={`M53 ${eyeY - 6.4} Q57 ${eyeY - 8.5} 61.5 ${eyeY - 6}`} fill="none" stroke={shade(hair, look.hairStyle === 'grey' ? 0.75 : 0.9)} strokeWidth="1.6" strokeLinecap="round" />
      {/* Nase und Mund */}
      <path d={`M50 ${eyeY + 2} Q48 ${eyeY + 8} 50.5 ${eyeY + 9}`} fill="none" stroke={shade(skin, 0.72)} strokeWidth="1.1" strokeLinecap="round" />
      <path d={`M44.5 ${eyeY + 13} Q50 ${eyeY + 17.5} 55.5 ${eyeY + 13}`} fill={look.beard ? 'none' : '#fff'} stroke="#9c4a42" strokeWidth="1.3" strokeLinecap="round" />
      {/* Brille */}
      {look.glasses && (
        <g fill="none" stroke="#3a3330" strokeWidth="1.2">
          <rect x="37" y={eyeY - 4.5} width="11.5" height="9" rx="3.5" />
          <rect x="51.5" y={eyeY - 4.5} width="11.5" height="9" rx="3.5" />
          <path d={`M48.5 ${eyeY - 1} L51.5 ${eyeY - 1}`} />
        </g>
      )}
      {/* Haare vorne */}
      <Hair style={look.hairStyle} fill={`url(#hr${id})`} hl={shade(hair, 1.4)} child={child} />
    </g>
  );
}

function Hair({ style, fill, hl, child }: { style: Look['hairStyle']; fill: string; hl: string; child: boolean }) {
  switch (style) {
    case 'bun': return (
      <g>
        <circle cx="50" cy="17" r="8.5" fill={fill} />
        <path d="M30.5 44 C29 22 41 19 50 19.5 C61 19 71 23 69.5 44 C66 33 60 28 50 28 C42 28 34 32 30.5 44 Z" fill={fill} />
        <path d="M40 23 Q47 20 55 22" fill="none" stroke={hl} strokeWidth="1.4" opacity="0.6" strokeLinecap="round" />
      </g>
    );
    case 'short': return (
      <g>
        <path d={`M31 ${child ? 46 : 42} C29 20 46 18 52 19 C64 19 72 26 69 ${child ? 46 : 42} C67 33 62 30 56 29 C48 31 38 29 31 ${child ? 46 : 42} Z`} fill={fill} />
        <path d="M42 23 Q50 20 58 23" fill="none" stroke={hl} strokeWidth="1.3" opacity="0.5" strokeLinecap="round" />
      </g>
    );
    case 'long': return (
      <g>
        <path d="M30 50 C27 21 44 18 51 19 C64 19 74 27 70 50 C68 38 63 30 54 28 C50 33 40 34 33 36 C31 40 30 45 30 50 Z" fill={fill} />
        <path d="M40 23 Q49 19 60 23" fill="none" stroke={hl} strokeWidth="1.4" opacity="0.55" strokeLinecap="round" />
      </g>
    );
    case 'bob': return <path d="M29 54 C26 22 44 18 50 19 C62 19 75 24 71 54 L64 54 C66 40 61 31 50 30 C40 31 34 40 36 54 Z" fill={fill} />;
    case 'curly': return (
      <g fill={fill}>
        {[[34, 34], [40, 27], [48, 24], [56, 25], [63, 30], [67, 37], [31, 41]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="7" />)}
      </g>
    );
    case 'grey': return (
      <g fill={fill}>
        {[[33, 36], [38, 28], [45, 24], [52, 23], [59, 25], [65, 30], [68, 38], [31, 44], [69, 45]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="6.5" />)}
        <path d="M42 26 Q50 23 58 26" fill="none" stroke={hl} strokeWidth="1.3" opacity="0.7" strokeLinecap="round" />
      </g>
    );
  }
}

const BG: Record<string, [string, string]> = {
  lena: ['#cfe0ee', '#a9c6df'],
  yilmaz: ['#d8e8d2', '#b2cfa8'],
  sandra: ['#f1dccf', '#e2bba6'],
  renate: ['#e3dbeb', '#c7b8d8'],
};

export function Portrait({ p, size = 96 }: { p: PersonaDef; size?: number }) {
  const id = useId().replace(/:/g, '');
  const [a, b] = BG[p.id] ?? ['#e5e2db', '#cfcac0'];
  return (
    <svg className="portrait" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Porträt: ${p.name}`}>
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <clipPath id={`cl${id}`}><rect width="100" height="100" rx="14" /></clipPath>
      </defs>
      <rect width="100" height="100" rx="14" fill={`url(#bg${id})`} />
      <g clipPath={`url(#cl${id})`}>
        <ellipse cx="50" cy="104" rx="46" ry="10" fill="#000" opacity="0.06" />
        {p.id === 'yilmaz' ? (
          <>
            <Bust look={{ skin: '#c99a72', hair: '#2a211c', hairStyle: 'long', shirt: '#c7834a', earrings: true }} x={33} y={-2} s={0.66} />
            <Bust look={p.look} x={1} y={-4} s={0.68} />
            <Bust look={{ skin: '#cf9d74', hair: '#2b211b', hairStyle: 'curly', shirt: '#e0b84f' }} x={8} y={38} s={0.55} child />
            <Bust look={{ skin: '#cc9871', hair: '#231b16', hairStyle: 'bob', shirt: '#6d9dc5' }} x={47} y={42} s={0.5} child />
          </>
        ) : p.id === 'sandra' ? (
          <>
            <Bust look={p.look} x={2} y={2} s={0.86} />
            <Bust look={{ skin: '#f0c9a8', hair: '#b88a45', hairStyle: 'short', shirt: '#e6b347' }} x={52} y={44} s={0.52} child />
          </>
        ) : (
          <Bust look={p.look} x={4} y={6} s={0.92} />
        )}
      </g>
    </svg>
  );
}
