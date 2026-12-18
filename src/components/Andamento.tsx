import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompatto, fmtData, fmtDataBreve, fmtEuro } from '../lib/formato';
import type { PuntoGiornaliero } from '../lib/kpi';

function Suggerimento({ active, payload }: { active?: boolean; payload?: { payload: PuntoGiornaliero }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="suggerimento">
      {fmtData(p.data)}<br /><b>{fmtEuro(p.vendite)}</b>
    </div>
  );
}

/** Vendite giornaliere del periodo: una sola serie, quindi nessuna legenda. */
export function Andamento({ serie, colore }: { serie: PuntoGiornaliero[]; colore: string }) {
  return (
    <div data-testid="grafico-andamento" style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer>
        <LineChart data={serie} margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--griglia)" vertical={false} />
          <XAxis dataKey="data" tickFormatter={fmtDataBreve} tick={{ fontSize: 11, fill: 'var(--testo-assi)' }}
            tickLine={false} axisLine={{ stroke: 'var(--griglia)' }} minTickGap={28} />
          <YAxis tickFormatter={fmtCompatto} tick={{ fontSize: 11, fill: 'var(--testo-assi)' }} tickLine={false}
            axisLine={false} width={44} domain={[0, 'auto']} />
          <Tooltip content={<Suggerimento />} cursor={{ stroke: '#9aa6b5', strokeDasharray: '3 3' }} />
          <Line type="linear" dataKey="vendite" stroke={colore} strokeWidth={2} dot={false}
            activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
