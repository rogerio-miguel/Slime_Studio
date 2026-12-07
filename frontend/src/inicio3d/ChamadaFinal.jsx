import { Compass, LibraryBig } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PADDING_TITULO } from '../inicio/tamanhoDeCard.js';

// Mesmos ícones da navbar (BarraDeNavegacao.jsx): Meu Catálogo = LibraryBig, Descobrir = Compass.
const PROPS_ICONE = { width: 20, height: 20, 'aria-hidden': 'true', focusable: 'false' };

const CLASSE_BASE =
  'inline-flex h-12 items-center gap-2.5 rounded-xl px-7 text-base font-bold outline-none transition duration-300 focus-visible:ring-2 focus-visible:ring-neon focus-visible:ring-offset-2 focus-visible:ring-offset-black motion-reduce:transition-none';

// Fecho da página: leva pro catálogo local e pra descoberta. Halo neon atrás do texto
// só pra a base da página não terminar num corte seco.
export default function ChamadaFinal() {
  return (
    <section
      aria-labelledby="chamada-final"
      style={{ paddingInline: PADDING_TITULO }}
      className="relative py-28 text-center sm:py-36"
    >
      {/* Sem `overflow-hidden` na seção: o halo é uma elipse borrada que vaza pra cima e pra
          baixo dos limites dela, em vez de ser cortado numa linha reta. O borrão (`filter`)
          não aumenta a área rolável da página, então não cria faixa extra no fim. `-z-10`
          deixa o brilho atrás dos cards da seção de cima. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[22rem] w-[56rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-neon opacity-30 blur-[120px]"
      />
      <div className="revelar relative">
        <h2
          id="chamada-final"
          className="mx-auto max-w-3xl text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-6xl"
        >
          Seu catálogo, no seu ritmo.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-base font-semibold text-ink-muted sm:text-lg">
          Salve o que quer ver, capture os episódios e assista com a imagem melhorada em tempo real.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link to="/animes" className={`${CLASSE_BASE} bg-white text-black hover:scale-[1.04] hover:shadow-[0_0_40px_-6px_var(--color-neon)] motion-reduce:hover:scale-100`}>
            <LibraryBig {...PROPS_ICONE} />
            Abrir meu catálogo
          </Link>
          <Link to="/descobrir" className={`${CLASSE_BASE} border border-white/25 bg-white/5 text-white backdrop-blur-md hover:border-white/60 hover:bg-white/15`}>
            <Compass {...PROPS_ICONE} />
            Descobrir animes
          </Link>
        </div>
      </div>
    </section>
  );
}
