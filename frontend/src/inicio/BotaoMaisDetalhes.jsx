import { Info } from 'lucide-react';
import { detalhesDoDestaque } from '../inicio3d/detalhesDoDestaque.js';

// Mesma altura e tipografia de `CLASSE_BOTAO_HERO` (CarrosselDestaques.jsx), em vidro
// escuro: o botão primário continua sendo o único chamativo.
const CLASSE_BOTAO_SECUNDARIO =
  'inline-flex h-11 w-fit cursor-pointer items-center gap-3 rounded-xl border border-white/25 bg-white/10 px-6 font-bold text-white outline-none backdrop-blur-md transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-neon motion-reduce:transition-none sm:h-12 lg:h-14 lg:text-xl';

// "Mais detalhes" de um item do feed `em-alta`: abre o painel da ilha com sinopse e
// fatos (components/SinopseNaIlha.jsx). Fonte única pro hero (inicio3d/TextoDoDestaque.jsx)
// e pro Top 10 (CoverflowDeEmAlta.jsx).
export default function BotaoMaisDetalhes({ item, aoAbrirDetalhes }) {
  const titulo = item.titulo_romaji || item.titulo_ingles;
  const tituloAlternativo = titulo === item.titulo_romaji ? item.titulo_ingles : item.titulo_romaji;

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(evento) =>
        aoAbrirDetalhes({
          titulo,
          tituloSecundario: tituloAlternativo && tituloAlternativo !== titulo ? tituloAlternativo : null,
          texto: item.sinopse,
          lidos: null,
          detalhes: detalhesDoDestaque(item),
          // O painel devolve o foco ao botão que o abriu; aberto por mouse/toque isso
          // deixaria a seção "com foco dentro" (pausa o hero pra sempre).
          porPonteiro: evento.detail > 0,
        })
      }
      className={CLASSE_BOTAO_SECUNDARIO}
    >
      <Info width={20} height={20} aria-hidden="true" focusable="false" />
      Mais detalhes
    </button>
  );
}
