import { Component, Suspense, type ReactNode } from 'react';

interface Props { altezza: number; children: ReactNode }

function Segnaposto({ altezza, testo, occupato }: { altezza: number; testo: string; occupato: boolean }) {
  // Stessa altezza del grafico vero: quando arriva, la pagina non si sposta.
  return <div className="segnaposto-grafico" style={{ height: altezza }} role="status" aria-busy={occupato}>{testo}</div>;
}

/** Se il file dei grafici non arriva, si perde solo il grafico: il resto dell'app resta usabile. */
class Confine extends Component<Props, { errore: boolean }> {
  state = { errore: false };
  static getDerivedStateFromError() { return { errore: true }; }
  render() {
    if (this.state.errore) return <Segnaposto altezza={this.props.altezza} testo="Grafico non disponibile: ricarica la pagina." occupato={false} />;
    return this.props.children;
  }
}

/** Mostra un segnaposto finché il grafico (caricato in differita) non è pronto. */
export function Differito({ altezza, children }: Props) {
  return (
    <Confine altezza={altezza}>
      <Suspense fallback={<Segnaposto altezza={altezza} testo="Carico il grafico…" occupato />}>{children}</Suspense>
    </Confine>
  );
}
