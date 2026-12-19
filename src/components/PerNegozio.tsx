import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompatto, fmtDec2, fmtEuro, fmtEuro2 } from '../lib/formato';
import type { RigaNegozio } from '../lib/kpi';
import { altezzaClassifica, COLORE } from './comuni';

function Suggerimento({ active, payload }: { active?: boolean; payload?: { payload: RigaNegozio }[] }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="suggerimento">
      {r.nome} ({r.codice})<br /><b>{fmtEuro(r.vendite)}</b><br />
      scontrino medio {fmtEuro2(r.scontrinoMedio)} · UPT {fmtDec2(r.upt)}
    </div>
  );
}

interface Props {
  righe: RigaNegozio[];
  /** negozio scelto nel filtro: resta a colore pieno, gli altri si attenuano */
  evidenziato: string | null;
}

/** Vendite per negozio, in ordine decrescente. Il colore indica il canale, non la posizione in classifica. */
export function PerNegozio({ righe, evidenziato }: Props) {
  const altezza = altezzaClassifica(righe.length);
  return (
    <div data-testid="grafico-negozi" style={{ width: '100%', height: altezza }}>
      <ResponsiveContainer>
        <BarChart data={righe} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 0 }} barCategoryGap={5}>
          <CartesianGrid stroke="var(--griglia)" horizontal={false} />
          <XAxis type="number" tickFormatter={fmtCompatto} tick={{ fontSize: 11, fill: 'var(--testo-assi)' }}
            tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="nome" width={118} interval={0} tickLine={false}
            axisLine={{ stroke: 'var(--griglia)' }} tick={{ fontSize: 11, fill: '#182433' }} />
          <Tooltip content={<Suggerimento />} cursor={{ fill: 'rgb(24 36 51 / 0.06)' }} />
          <Bar dataKey="vendite" radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {righe.map((r) => (
              <Cell key={r.codice} fill={COLORE[r.canale]}
                fillOpacity={evidenziato === null || evidenziato === r.codice ? 1 : 0.35} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
