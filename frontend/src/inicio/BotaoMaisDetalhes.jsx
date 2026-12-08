import { Info } from 'lucide-react';
import { FUNDO_DA_SINOPSE } from '../components/painelFlutuante.js';
import { detalhesDoDestaque } from '../inicio3d/detalhesDoDestaque.js';

// Mesmo fundo escuro do painel de detalhes que o botão abre e dos controles da página do
// anime (FUNDO_DA_SINOPSE): lê bem sobre qualquer banner e combina com o resto.
const CLASSE_BASE = `${FUNDO_DA_SINOPSE} inline-flex w-fit cursor-pointer items-center rounded-xl font-bold text-white outline-none transition hover:bg-[rgb(26_30_38/0.96)] focus-visible:ring-2 focus-visible:ring-neon motion-reduce:transition-none`;

// "Mais detalhes" de um item do feed `em-alta`: abre o painel da ilha com sinopse e
// fatos (components/SinopseNaIlha.jsx). Fonte única pro hero (inicio3d/TextoDoDestaque.jsx).
// Padrão: mesma altura, padding e tipografia do CTA (`CLASSE_BOTAO_HERO`,
// CarrosselDestaques.jsx), que segue sendo o único chamativo (branco sólido). `sozinho`
// (página do anime, sem CTA ao lado): menor, pra não pesar mais que o título.
export default function BotaoMaisDetalhes({ item, aoAbrirDetalhes, sozinho = false }) {
  const classe = `${CLASSE_BASE} ${
    sozinho
      ? 'h-10 gap-2 px-5 sm:h-11 lg:h-12 lg:text-lg'
      : 'h-11 gap-3 px-6 sm:h-12 lg:h-14 lg:text-xl'
  }`;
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
      className={classe}
    >
      <Info width={sozinho ? 18 : 20} height={sozinho ? 18 : 20} aria-hidden="true" focusable="false" />
      Mais detalhes
    </button>
  );
}
