import type { CSSProperties, ReactNode } from 'react';
import { Bot, ClipboardList, LayoutGrid, Server, Shield, Users } from 'lucide-react';

/**
 * Íconos de categoría. El campo `Icon` de la categoría (se edita en Administración) elige cuál.
 *
 * Las claves de capacidad replican los glifos del portafolio de Green
 * (portfolio-green-servicesv3.netlify.app): un dibujo propio de trazo fino sobre una baldosa del
 * color de la capacidad. Desde el catálogo de diciembre de 2026 las familias de SmartBid son
 * esas mismas seis capacidades:
 *
 *   Usuario Final & Productividad   → usuario
 *   Infraestructura & Multicloud    → infraestructura
 *   Gobierno & Ciberseguridad       → gobierno
 *   Operaciones Inteligentes        → operaciones
 *   Continuidad & Ciberresiliencia  → continuidad
 *   IA                              → ia
 *
 * Las claves anteriores (server, tasks…) siguen mostrando su ícono de Lucide.
 */
const GLYPHS: Record<string, { color: string; label: string; paths: ReactNode }> = {
  /* Una persona dentro de una órbita partida: los dispositivos y lugares desde donde trabaja */
  usuario: {
    color: '#1F69E6',
    label: 'Usuario Final',
    paths: (
      <>
        <path className="s2" d="M27.13 6.27A18 18 0 0 1 42 24" />
        <path className="s2" d="M37.79 35.57A18 18 0 0 1 15 39.59" />
        <path className="s2" d="M7.09 30.16A18 18 0 0 1 15 8.41" />
        <circle className="f" cx="40.91" cy="30.16" r="2.4" />
        <circle className="f" cx="10.21" cy="35.57" r="2.4" />
        <circle className="f" cx="20.87" cy="6.27" r="2.4" />
        <circle cx="24" cy="19.5" r="4.6" />
        <path d="M15.5 33.5C16.4 28.4 19.8 26.2 24 26.2s7.6 2.2 8.5 7.3" />
      </>
    ),
  },
  /* Dos nubes sobre tres servidores: datacenter propio y nubes públicas */
  infraestructura: {
    color: '#E36A12',
    label: 'Infraestructura',
    paths: (
      <>
        <path className="s2" d="M7.4 17.4h9.6a3.9 3.9 0 0 0 .5-7.8 5.6 5.6 0 0 0-10.7 1.3 3.3 3.3 0 0 0 .6 6.5z" />
        <path d="M25 17.4h12.2a4.6 4.6 0 0 0 .6-9.2 6.7 6.7 0 0 0-12.8 1.6 3.85 3.85 0 0 0 0 7.6z" />
        {[22.5, 30.4, 38.3].map((y) => (
          <g key={y}>
            <rect x="8.5" y={y} width="31" height="6.4" rx="3.2" />
            <circle className="f" cx="13.4" cy={y + 3.2} r="1.3" />
            <path className="s2" d={`M28.5 ${y + 3.2}h6`} />
          </g>
        ))}
      </>
    ),
  },
  /* Escudo con un anillo de gobierno punteado y el check de cumplimiento */
  gobierno: {
    color: '#7444EE',
    label: 'Gobierno & Ciberseguridad',
    paths: (
      <>
        <path d="M24 4.8 38.2 10.4V23c0 9.6-6.3 16.7-14.2 20.2C16.1 39.7 9.8 32.6 9.8 23V10.4z" />
        <circle className="s2 dash" cx="24" cy="23.4" r="9.2" />
        <path d="m19.6 23.6 3.2 3.2 6.2-6.4" />
        <circle className="f" cx="24" cy="14.2" r="1.6" />
      </>
    ),
  },
  /* Un ciclo sin cortes alrededor de un latido: el negocio sigue funcionando */
  continuidad: {
    color: '#E3264B',
    label: 'Continuidad & Ciberresiliencia',
    paths: (
      <>
        <path className="s2" d="M32 10.14A16 16 0 1 1 16 10.14" />
        <path d="M11.4 9.7 16 10.14l-2 4.4" />
        <path d="M12.6 25h5.6l2.6-5.6 3.6 10.6 3-7.6 2 2.6h5.8" />
        <circle className="f" cx="24" cy="7.6" r="1.7" />
      </>
    ),
  },
  /* Seis nodos conectados alrededor de una chispa: el núcleo que conecta todo */
  ia: {
    color: '#B533DE',
    label: 'IA',
    paths: (
      <>
        <path className="s2" d="M24 9 37 16.5V31.5L24 39 11 31.5V16.5z" />
        <path className="s2" d="M24 9v5M37 16.5l-4.3 2.5M37 31.5 32.7 29M24 39v-5M11 31.5l4.3-2.5M11 16.5l4.3 2.5" />
        {[[24, 9], [37, 16.5], [37, 31.5], [24, 39], [11, 31.5], [11, 16.5]].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} className="f" cx={cx} cy={cy} r="2.5" />
        ))}
        <path className="f" d="M24 16.8c.7 4.6 2.6 6.5 7.2 7.2-4.6.7-6.5 2.6-7.2 7.2-.7-4.6-2.6-6.5-7.2-7.2 4.6-.7 6.5-2.6 7.2-7.2z" />
      </>
    ),
  },
  /* Un lazo infinito con flechas: operación continua y automatizada */
  operaciones: {
    color: '#13A45A',
    label: 'Operaciones Inteligentes',
    paths: (
      <>
        <path d="M24 24c3.5-5 7-7.5 11-7.5 4.5 0 7 3.5 7 7.5s-2.5 7.5-7 7.5c-4 0-7.5-2.5-11-7.5s-7-7.5-11-7.5c-4.5 0-7 3.5-7 7.5s2.5 7.5 7 7.5c4 0 7.5-2.5 11-7.5z" />
        <path d="m32.6 13.9 2.6 2.6-2.6 2.6" />
        <path d="m15.4 28.9-2.6 2.6 2.6 2.6" />
        <circle className="f" cx="24" cy="24" r="2.3" />
      </>
    ),
  },
};

const LUCIDE: Record<string, typeof Server> = {
  server: Server,
  tasks: ClipboardList,
  users: Users,
  robot: Bot,
  shield: Shield,
};

/** Claves válidas para el campo Icono, en el orden en que se muestran en Administración. */
export const CATEGORY_ICON_KEYS = [...Object.keys(GLYPHS), ...Object.keys(LUCIDE)];

/** Baldosa del ícono de una categoría, del tamaño de `.launcher-item-icon`. */
export function CategoryIcon({ icon }: { icon: string | null }) {
  const glyph = GLYPHS[icon ?? ''];
  if (glyph) {
    return (
      <span className="launcher-item-icon cat-tile" style={{ '--c': glyph.color } as CSSProperties}>
        <svg
          className="cat-glyph"
          viewBox="0 0 48 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          {glyph.paths}
        </svg>
      </span>
    );
  }

  const Icon = LUCIDE[icon ?? ''] ?? LayoutGrid;
  return (
    <span className="launcher-item-icon">
      <Icon size={22} />
    </span>
  );
}
