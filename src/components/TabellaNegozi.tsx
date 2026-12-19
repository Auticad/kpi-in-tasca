import { fmtDec2, fmtEuro, fmtEuro2 } from '../lib/formato';
import type { RigaNegozio } from '../lib/kpi';

/** Gli stessi dati del grafico in forma di tabella: valori esatti, leggibili anche senza colori. */
export function TabellaNegozi({ righe }: { righe: RigaNegozio[] }) {
  return (
    <details className="tabella" data-testid="tabella-negozi">
      <summary>Mostra i valori in tabella</summary>
      <div className="scorri">
        <table className="table table-sm">
          <thead>
            <tr><th>Negozio</th><th>Canale</th><th className="text-end">Vendite</th>
              <th className="text-end">Scontrino medio</th><th className="text-end">UPT</th></tr>
          </thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.codice}>
                <td>{r.nome}</td>
                <td>{r.canale === 'ONLINE' ? 'Online' : 'Negozio'}</td>
                <td className="text-end">{fmtEuro(r.vendite)}</td>
                <td className="text-end">{fmtEuro2(r.scontrinoMedio)}</td>
                <td className="text-end">{fmtDec2(r.upt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
