import type { ReactNode } from 'react';

/**
 * Kinderfreundliche Flat-Illustrationen für die PC-Technik-Seite.
 * Jedes Bild nutzt viewBox 0 0 160 110 und wird in einer runden Karte angezeigt.
 */

interface Props {
  id: string;
  className?: string;
}

const bg = (fill: string): ReactNode => (
  <rect x="0" y="0" width="160" height="110" rx="18" fill={fill} />
);

const shadow = (cx = 80): ReactNode => (
  <ellipse cx={cx} cy="98" rx="46" ry="6" fill="#17143A" opacity="0.08" />
);

function draw(id: string): ReactNode {
  switch (id) {
    case 'case':
      return (
        <>
          {bg('#EFEBFF')}
          {shadow()}
          <rect x="44" y="12" width="72" height="80" rx="10" fill="#4B3FD0" />
          <rect x="51" y="20" width="34" height="64" rx="6" fill="#2C2591" />
          <rect x="55" y="25" width="26" height="22" rx="3" fill="#6D5DF0" />
          <circle cx="60" cy="55" r="4.5" fill="#4FC3A1" />
          <circle cx="72" cy="55" r="4.5" fill="#FFD66B" />
          <rect x="56" y="64" width="24" height="6" rx="3" fill="#8F86E8" />
          <rect x="56" y="74" width="24" height="5" rx="2.5" fill="#8F86E8" opacity="0.6" />
          <rect x="96" y="22" width="14" height="4" rx="2" fill="#C7B6F7" />
          <rect x="96" y="30" width="14" height="4" rx="2" fill="#C7B6F7" opacity="0.7" />
          <circle cx="103" cy="74" r="6" fill="#FFD66B" />
          <rect x="38" y="90" width="12" height="6" rx="3" fill="#2C2591" />
          <rect x="110" y="90" width="12" height="6" rx="3" fill="#2C2591" />
        </>
      );

    case 'mainboard':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow()}
          <rect x="20" y="14" width="120" height="76" rx="9" fill="#2E9C7B" />
          <rect x="20" y="14" width="120" height="76" rx="9" fill="none" stroke="#1F7A5E" strokeWidth="2" />
          <rect x="34" y="26" width="32" height="32" rx="4" fill="#D8D2FF" />
          <rect x="40" y="32" width="20" height="20" rx="2" fill="#6D5DF0" />
          <rect x="48" y="40" width="4" height="4" rx="1" fill="#FFD66B" />
          <rect x="84" y="24" width="6" height="40" rx="2" fill="#1F5E49" />
          <rect x="96" y="24" width="6" height="40" rx="2" fill="#1F5E49" />
          <rect x="108" y="24" width="6" height="40" rx="2" fill="#1F5E49" />
          <rect x="118" y="24" width="14" height="40" rx="3" fill="#D8D2FF" opacity="0.85" />
          <rect x="34" y="68" width="56" height="8" rx="3" fill="#1F5E49" />
          <rect x="100" y="68" width="30" height="8" rx="3" fill="#1F5E49" />
          <circle cx="126" cy="80" r="3.5" fill="#FFD66B" />
          <path d="M30 60 H80 M30 64 H74" stroke="#7FE0C6" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        </>
      );

    case 'cpu':
      return (
        <>
          {bg('#EFEBFF')}
          {shadow()}
          {Array.from({ length: 8 }).map((_, i) => (
            <g key={i}>
              <rect x={40 + i * 10} y="12" width="4" height="12" rx="2" fill="#B8AEE8" />
              <rect x={40 + i * 10} y="80" width="4" height="12" rx="2" fill="#B8AEE8" />
            </g>
          ))}
          {Array.from({ length: 5 }).map((_, i) => (
            <g key={i}>
              <rect x="22" y={30 + i * 10} width="12" height="4" rx="2" fill="#B8AEE8" />
              <rect x="126" y={30 + i * 10} width="12" height="4" rx="2" fill="#B8AEE8" />
            </g>
          ))}
          <rect x="34" y="24" width="92" height="56" rx="7" fill="#2C2591" />
          <rect x="44" y="32" width="72" height="40" rx="4" fill="#6D5DF0" />
          <circle cx="64" cy="46" r="4" fill="#FFFFFF" />
          <circle cx="96" cy="46" r="4" fill="#FFFFFF" />
          <path d="M66 58 Q80 68 94 58" stroke="#FFD66B" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M44 32 L58 32 L44 46 Z" fill="#FFD66B" />
        </>
      );

    case 'ram':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow()}
          <rect x="14" y="36" width="132" height="40" rx="6" fill="#2E9C7B" />
          {[0, 1, 2, 3].map(i => (
            <rect key={i} x={24 + i * 30} y="42" width="22" height="18" rx="2" fill="#1F3B33" />
          ))}
          {Array.from({ length: 11 }).map((_, i) => (
            <rect key={i} x={18 + i * 11.4} y="66" width="7" height="7" rx="1" fill="#FFD66B" />
          ))}
          <rect x="70" y="34" width="14" height="10" rx="2" fill="#2E9C7B" />
          <rect x="24" y="42" width="5" height="5" rx="1" fill="#4FC3A1" opacity="0.8" />
        </>
      );

    case 'gpu':
      return (
        <>
          {bg('#EFEBFF')}
          {shadow()}
          <rect x="18" y="30" width="124" height="44" rx="7" fill="#2C2591" />
          <rect x="18" y="68" width="30" height="10" rx="2" fill="#B8AEE8" />
          <circle cx="72" cy="52" r="16" fill="#17143A" />
          <circle cx="72" cy="52" r="12" fill="#4B3FD0" />
          <path d="M72 42 L78 52 L72 62 L66 52 Z" fill="#C7B6F7" />
          <circle cx="112" cy="52" r="12" fill="#17143A" />
          <circle cx="112" cy="52" r="9" fill="#4B3FD0" />
          <path d="M112 45 L116 52 L112 59 L108 52 Z" fill="#C7B6F7" />
          <rect x="26" y="38" width="22" height="5" rx="2.5" fill="#8F86E8" />
          <rect x="26" y="47" width="16" height="5" rx="2.5" fill="#8F86E8" opacity="0.6" />
          <rect x="120" y="74" width="12" height="8" rx="2" fill="#FFD66B" />
        </>
      );

    case 'ssd':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow()}
          <rect x="34" y="18" width="92" height="64" rx="9" fill="#3A3470" />
          <rect x="44" y="28" width="72" height="24" rx="4" fill="#DDD7FF" />
          <rect x="50" y="35" width="34" height="4" rx="2" fill="#6D5DF0" />
          <rect x="50" y="42" width="22" height="4" rx="2" fill="#6D5DF0" opacity="0.55" />
          <circle cx="108" cy="40" r="4" fill="#4FC3A1" />
          <rect x="44" y="60" width="50" height="6" rx="3" fill="#8F86E8" />
          <rect x="44" y="70" width="30" height="5" rx="2.5" fill="#8F86E8" opacity="0.55" />
          <rect x="110" y="62" width="8" height="14" rx="3" fill="#FFD66B" />
        </>
      );

    case 'psu':
      return (
        <>
          {bg('#EFEBFF')}
          {shadow()}
          <rect x="26" y="22" width="108" height="60" rx="9" fill="#3A3470" />
          <circle cx="72" cy="52" r="21" fill="#17143A" />
          <circle cx="72" cy="52" r="16" fill="none" stroke="#8F86E8" strokeWidth="2" />
          <path d="M72 36 V68 M56 52 H88 M61 41 L83 63 M83 41 L61 63" stroke="#8F86E8" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="72" cy="52" r="4" fill="#FFD66B" />
          <rect x="106" y="34" width="18" height="6" rx="3" fill="#4FC3A1" />
          <rect x="106" y="45" width="18" height="6" rx="3" fill="#F2A9BE" />
          <rect x="106" y="56" width="18" height="6" rx="3" fill="#FFD66B" />
          <path d="M134 42 Q148 42 148 62" stroke="#FFD66B" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M134 58 Q142 58 142 72" stroke="#4FC3A1" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      );

    case 'cooler':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow()}
          <rect x="24" y="26" width="28" height="58" rx="4" fill="#B8AEE8" />
          {[0, 1, 2, 3, 4].map(i => (
            <rect key={i} x="28" y={30 + i * 11} width="20" height="6" rx="2" fill="#8F86E8" />
          ))}
          <circle cx="92" cy="54" r="34" fill="#D8D2FF" />
          <circle cx="92" cy="54" r="28" fill="#4B3FD0" />
          <path d="M92 28 C104 30 114 40 116 52 C102 52 94 46 92 28 Z" fill="#6D5DF0" />
          <path d="M92 80 C80 78 70 68 68 56 C82 56 90 62 92 80 Z" fill="#6D5DF0" />
          <path d="M66 44 C70 32 82 24 94 24 C88 36 80 44 66 44 Z" fill="#6D5DF0" />
          <path d="M118 64 C114 76 102 84 90 84 C96 72 104 64 118 64 Z" fill="#6D5DF0" />
          <circle cx="92" cy="54" r="8" fill="#FFD66B" />
          <path d="M130 30 Q140 34 142 44 M128 22 Q144 26 150 40" stroke="#4FC3A1" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      );

    case 'monitor':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow()}
          <rect x="20" y="14" width="120" height="68" rx="8" fill="#2C2591" />
          <rect x="27" y="21" width="106" height="50" rx="4" fill="#D8D2FF" />
          <rect x="27" y="21" width="106" height="18" rx="4" fill="#6D5DF0" />
          <circle cx="36" cy="30" r="3" fill="#FFD66B" />
          <rect x="44" y="28" width="40" height="4" rx="2" fill="#FFFFFF" opacity="0.8" />
          <rect x="37" y="47" width="30" height="16" rx="3" fill="#8F86E8" opacity="0.6" />
          <rect x="74" y="47" width="48" height="7" rx="3.5" fill="#B8AEE8" />
          <rect x="74" y="58" width="32" height="5" rx="2.5" fill="#B8AEE8" opacity="0.7" />
          <rect x="66" y="82" width="28" height="8" fill="#3A3470" />
          <rect x="48" y="88" width="64" height="7" rx="3.5" fill="#2C2591" />
        </>
      );

    case 'keyboard':
      return (
        <>
          {bg('#EFEBFF')}
          {shadow()}
          <rect x="12" y="30" width="136" height="52" rx="9" fill="#DDD7FF" />
          {[0, 1].map(row => (
            <g key={row}>
              {Array.from({ length: 10 }).map((_, i) => (
                <rect key={i} x={20 + i * 12.8} y={38 + row * 12} width="9" height="8" rx="2" fill={row === 1 && i === 4 ? '#6D5DF0' : '#FFFFFF'} />
              ))}
            </g>
          ))}
          <rect x="36" y="62" width="54" height="9" rx="2.5" fill="#6D5DF0" />
          <rect x="96" y="62" width="44" height="9" rx="2.5" fill="#F2A9BE" />
        </>
      );

    case 'mouse':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow()}
          <path d="M80 18 C56 18 46 44 46 62 C46 82 60 92 80 92 C100 92 114 82 114 62 C114 44 104 18 80 18 Z" fill="#4B3FD0" />
          <path d="M80 18 V56 H46 C46 44 56 18 80 18 Z" fill="#6D5DF0" />
          <path d="M80 20 V50" stroke="#2C2591" strokeWidth="3" strokeLinecap="round" />
          <rect x="75" y="32" width="10" height="18" rx="5" fill="#FFD66B" />
          <path d="M40 62 Q24 60 22 72" stroke="#B8AEE8" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="80" cy="74" r="8" fill="#2C2591" opacity="0.5" />
        </>
      );

    case 'speaker':
      return (
        <>
          {bg('#EFEBFF')}
          {shadow()}
          <rect x="36" y="16" width="60" height="72" rx="9" fill="#3A3470" />
          <circle cx="66" cy="38" r="11" fill="#17143A" />
          <circle cx="66" cy="38" r="6" fill="#6D5DF0" />
          <circle cx="66" cy="66" r="18" fill="#17143A" />
          <circle cx="66" cy="66" r="11" fill="#4B3FD0" />
          <circle cx="66" cy="66" r="5" fill="#FFD66B" />
          <path d="M106 40 Q120 54 106 68" stroke="#6D5DF0" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M116 30 Q138 54 116 78" stroke="#6D5DF0" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.6" />
          <path d="M126 20 Q154 54 126 88" stroke="#6D5DF0" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.3" />
        </>
      );

    case 'usb':
      return (
        <>
          {bg('#E6F7F3')}
          {shadow(86)}
          <rect x="52" y="40" width="70" height="38" rx="7" fill="#4B3FD0" />
          <rect x="52" y="40" width="70" height="10" rx="5" fill="#6D5DF0" />
          <rect x="122" y="47" width="18" height="24" rx="3" fill="#C7CDD9" />
          <rect x="128" y="52" width="5" height="5" rx="1" fill="#17143A" />
          <rect x="136" y="52" width="5" height="5" rx="1" fill="#17143A" />
          <rect x="40" y="50" width="14" height="18" rx="4" fill="#2C2591" />
          <rect x="64" y="58" width="28" height="6" rx="3" fill="#FFD66B" />
          <rect x="64" y="68" width="18" height="4" rx="2" fill="#B8AEE8" />
          <circle cx="108" cy="68" r="3.5" fill="#4FC3A1" />
        </>
      );

    case 'router':
      return (
        <>
          {bg('#FFF3E2')}
          {shadow()}
          <rect x="30" y="58" width="100" height="34" rx="8" fill="#3A3470" />
          <rect x="42" y="66" width="26" height="6" rx="3" fill="#FFD66B" />
          <rect x="42" y="77" width="18" height="6" rx="3" fill="#4FC3A1" />
          <circle cx="110" cy="70" r="3.5" fill="#4FC3A1" />
          <circle cx="120" cy="70" r="3.5" fill="#FFD66B" />
          <circle cx="110" cy="80" r="3.5" fill="#F2A9BE" />
          <circle cx="120" cy="80" r="3.5" fill="#6D5DF0" />
          <path d="M44 58 V26" stroke="#3A3470" strokeWidth="5" strokeLinecap="round" />
          <path d="M116 58 V26" stroke="#3A3470" strokeWidth="5" strokeLinecap="round" />
          <circle cx="44" cy="24" r="4" fill="#FFD66B" />
          <circle cx="116" cy="24" r="4" fill="#FFD66B" />
          <path d="M66 30 Q80 18 94 30" stroke="#FF9F2D" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M72 38 Q80 32 88 38" stroke="#FF9F2D" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.6" />
        </>
      );

    case 'lan':
      return (
        <>
          {bg('#FFF3E2')}
          {shadow()}
          <rect x="54" y="28" width="66" height="44" rx="6" fill="#DDD7FF" />
          <rect x="54" y="28" width="66" height="44" rx="6" fill="none" stroke="#8F86E8" strokeWidth="2.5" />
          <rect x="96" y="20" width="24" height="10" rx="3" fill="#DDD7FF" stroke="#8F86E8" strokeWidth="2" />
          {Array.from({ length: 6 }).map((_, i) => (
            <rect key={i} x={106} y={37 + i * 5.5} width="16" height="3" rx="1.5" fill="#FFD66B" />
          ))}
          <rect x="66" y="42" width="4" height="16" rx="2" fill="#6D5DF0" />
          <rect x="78" y="42" width="4" height="16" rx="2" fill="#6D5DF0" />
          <path d="M54 54 H34 Q24 54 24 76 Q24 96 46 96 H150" stroke="#FF9F2D" strokeWidth="6" fill="none" strokeLinecap="round" />
        </>
      );

    case 'wifi':
      return (
        <>
          {bg('#FFF3E2')}
          {shadow()}
          <rect x="52" y="66" width="56" height="22" rx="5" fill="#3A3470" />
          <rect x="44" y="86" width="72" height="7" rx="3.5" fill="#2C2591" />
          <circle cx="80" cy="62" r="5.5" fill="#FF9F2D" />
          <path d="M62 52 Q80 36 98 52" stroke="#FF9F2D" strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M50 40 Q80 14 110 40" stroke="#FF9F2D" strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.75" />
          <path d="M38 28 Q80 -4 122 28" stroke="#FF9F2D" strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.45" transform="translate(0 10)" />
        </>
      );

    case 'switch':
      return (
        <>
          {bg('#FFF3E2')}
          {shadow()}
          <rect x="18" y="44" width="124" height="38" rx="8" fill="#3A3470" />
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x={26 + i * 13.5} y="58" width="10.5" height="14" rx="2" fill="#DDD7FF" />
          ))}
          {Array.from({ length: 8 }).map((_, i) => (
            <circle key={i} cx={31 + i * 13.5} cy="52" r="2.2" fill={i % 2 === 0 ? '#4FC3A1' : '#FFD66B'} />
          ))}
          <rect x="26" y="34" width="20" height="5" rx="2.5" fill="#8F86E8" opacity="0.6" />
        </>
      );

    case 'server':
      return (
        <>
          {bg('#FFF3E2')}
          {shadow()}
          {[0, 1, 2].map(i => (
            <g key={i}>
              <rect x="42" y={14 + i * 26} width="76" height="22" rx="5" fill="#3A3470" />
              <circle cx="54" cy={25 + i * 26} r="3" fill="#4FC3A1" />
              <rect x="64" y={22 + i * 26} width="34" height="5" rx="2.5" fill="#8F86E8" />
              <rect x="104" y={22 + i * 26} width="10" height="5" rx="2.5" fill="#FFD66B" />
            </g>
          ))}
        </>
      );

    case 'internet':
      return (
        <>
          {bg('#FFF3E2')}
          {shadow()}
          <circle cx="80" cy="52" r="36" fill="#4B8DFF" />
          <path d="M44 52 H116 M80 16 C58 34 58 70 80 88 M80 16 C102 34 102 70 80 88" stroke="#DDEDFF" strokeWidth="3" fill="none" opacity="0.85" />
          <path d="M52 34 Q80 46 108 34 M52 70 Q80 58 108 70" stroke="#DDEDFF" strokeWidth="3" fill="none" opacity="0.85" />
          <circle cx="34" cy="24" r="4.5" fill="#FF9F2D" />
          <circle cx="130" cy="88" r="4.5" fill="#FF9F2D" />
          <circle cx="136" cy="30" r="4.5" fill="#4FC3A1" />
          <circle cx="24" cy="84" r="4.5" fill="#4FC3A1" />
          <path d="M38 27 Q56 34 70 25 M126 86 Q108 82 96 74 M132 34 Q116 40 108 42 M28 80 Q38 70 52 66" stroke="#FF9F2D" strokeWidth="2.5" fill="none" opacity="0.55" strokeDasharray="4 4" />
        </>
      );

    default:
      return (
        <>
          {bg('#EFEBFF')}
          <circle cx="80" cy="55" r="26" fill="#6D5DF0" opacity="0.4" />
        </>
      );
  }
}

export const PcIllustration = ({ id, className }: Props) => (
  <svg viewBox="0 0 160 110" className={className} role="img" aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }}>
    {draw(id)}
  </svg>
);
