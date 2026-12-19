import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompatto, fmtData, fmtDataBreve, fmtEuro } from '../lib/formato';
import type { PuntoGiornaliero } from '../lib/kpi';
import { ALTEZZA_ANDAMENTO } from './comuni';

function Suggerimento({ active, payload }: { active?: boolean; payload?: { payload: PuntoGiornaliero }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="suggerimento">
      {fmtData(p.data)}<br /><b>{fmtEuro(p.vendite)}</b>
    </div>
  );
}

/** Vendite giornaliere: una sola serie, quindi nessuna legenda. */
interface Props {
  serie: PuntoGiornaliero[];
  colore: string;
  /** segna con un punto l'ultimo giorno della serie */
  evidenziaUltimo?: boolean;
}

export function Andamento({ serie, colore, evidenziaUltimo = false }: Props) {
  return (
    <div data-testid="grafico-andamento" style={{ width: '100%', height: ALTEZZA_ANDAMENTO }}>
      <ResponsiveContainer>
        <LineChart data={serie} margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--griglia)" vertical={false} />
          <XAxis dataKey="data" tickFormatter={fmtDataBreve} tick={{ fontSize: 11, fill: 'var(--testo-assi)' }}
            tickLine={false} axisLine={{ stroke: 'var(--griglia)' }} minTickGap={28} />
          <YAxis tickFormatter={fmtCompatto} tick={{ fontSize: 11, fill: 'var(--testo-assi)' }} tickLine={false}
            axisLine={false} width={44} domain={[0, 'auto']} />
          <Tooltip content={<Suggerimento />} cursor={{ stroke: '#9aa6b5', strokeDasharray: '3 3' }} />
          <Line type="linear" dataKey="vendite" stroke={colore} strokeWidth={2}
            dot={evidenziaUltimo ? (p: { cx?: number; cy?: number; index?: number }) => (
              p.index === serie.length - 1
                ? <circle key="ultimo" data-testid="punto-ultimo-giorno" cx={p.cx} cy={p.cy} r={6} fill={colore} stroke="#fff" strokeWidth={2} />
                : <g key={p.index} />
            ) : false}
            activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
