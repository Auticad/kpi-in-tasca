import { fmtPerc } from '../lib/formato';

interface Props {
  id: string;
  etichetta: string;
  valore: string;
  /** variazione sul periodo precedente (0,05 = +5%); null se non calcolabile */
  delta: number | null;
  /** testo mostrato quando il confronto non esiste */
  senzaConfronto: string;
  /** con che cosa si confronta, per esempio «sul periodo precedente» */
  rispettoA: string;
}

/** Riquadro di un KPI: valore del periodo e variazione sul periodo precedente (segno, freccia e colore). */
export function Kpi({ id, etichetta, valore, delta, senzaConfronto, rispettoA }: Props) {
  const classe = delta === null || delta === 0 ? '' : delta > 0 ? 'su' : 'giu';
  const freccia = delta === null || delta === 0 ? '' : delta > 0 ? '▲ ' : '▼ ';
  return (
    <div className="kpi" data-testid={`kpi-${id}`}>
      <div className="etichetta">{etichetta}</div>
      <div className="valore" data-testid={`kpi-${id}-valore`}>{valore}</div>
      <div className="confronto" data-testid={`kpi-${id}-delta`}>
        {delta === null ? senzaConfronto : (
          <>
            <span className={classe}>{freccia}{fmtPerc(delta)}</span> {rispettoA}
          </>
        )}
      </div>
    </div>
  );
}
