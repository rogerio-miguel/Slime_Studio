import { CalendarClock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IconePlay } from '../components/LinhaDeEpisodio.jsx';
import BotaoMaisDetalhes from '../inicio/BotaoMaisDetalhes.jsx';
import { CLASSE_BOTAO_HERO, textoProximoEpisodio } from '../inicio/CarrosselDestaques.jsx';
import { traduzirGenero } from '../inicio/generos.js';

// Bloco de texto de UM destaque do hero: título, linha de fatos (ano, gêneros, próximo
// episódio) e botões. Cada peça que a gosma da troca deve cobrir/revelar de forma independente
// leva `data-mascara` (as palavras do título, cada fato, cada botão): o HeroImersivo mede
// o centro delas e liga a opacidade à máscara da cena (inicio3d/animacoes/).
export default function TextoDoDestaque({
  item,
  aoMaterializar,
  materializando,
  aoAbrirDetalhes,
  // Página do anime: o botão primário some (os episódios estão logo abaixo) e o <h1>
  // recebe o foco ao montar (`refDoTitulo`, hooks/useFocoAoMontar.js).
  semAcaoPrincipal = false,
  // Página do anime: visual mais leve — até 3 gêneros, fatos em cinza de apoio (o título
  // fica sozinho em destaque) e botão sem borda. A Início segue com o visual cheio.
  enxuto = false,
  // Início: título e fatos sempre à vista; os botões só aparecem com o mouse no bloco (ou
  // com foco de teclado). Em tela de toque ficam sempre visíveis.
  acoesAoPassarOMouse = false,
  // Painel de detalhes aberto: mantém o bloco no estado revelado (texto no alto, botões à
  // vista) mesmo sem mouse nem foco nele.
  revelado = false,
  refDoTitulo,
  className,
  ...propsDoContainer
}) {
  const titulo = item.titulo_romaji || item.titulo_ingles;
  const catalogado = item.anime_id != null;
  const proximoEpisodio = textoProximoEpisodio(item);
  // Sem rótulos: ano e todos os gêneros numa linha; o próximo episódio, em outra logo abaixo.
  const ano = item.ano_estreia != null ? String(item.ano_estreia) : null;
  const generos = (item.generos ?? []).slice(0, enxuto ? 3 : undefined).map(traduzirGenero);
  const classeDoTextoDeFatos = enxuto
    ? 'font-medium text-white/75 drop-shadow-[0_2px_12px_rgb(0_0_0/0.6)]'
    : 'font-bold text-white';

  return (
    <div
      className={`flex flex-col items-start gap-4 ${
        acoesAoPassarOMouse ? 'texto-com-acoes-ao-passar-o-mouse' : ''
      } ${className ?? ''}`}
      data-revelado={revelado ? '' : undefined}
      {...propsDoContainer}
    >
      {/* Título e fatos num grupo só: com `acoesAoPassarOMouse` ele desce em repouso (pro
          lugar dos botões escondidos) e sobe quando os botões aparecem (index.css). */}
      <div
        className={`flex flex-col items-start gap-4 ${acoesAoPassarOMouse ? 'texto-sobe-ao-revelar' : ''}`}
        data-sozinho={semAcaoPrincipal ? '' : undefined}
      >
      {/* As reticências do `line-clamp` são pintadas com `color` (não com o preenchimento) do
          trecho onde o texto é cortado, e as palavras herdam a do <h1>. Por isso as palavras
          pintam com `-webkit-text-fill-color` branco sólido e `color` só vale pras reticências:
          `data-reticencias` faz o HeroImersivo ligar o alfa dela à máscara da última palavra
          visível — senão elas apareceriam antes e sumiriam depois do texto. */}
      <h1
        ref={refDoTitulo}
        tabIndex={refDoTitulo ? -1 : undefined}
        data-reticencias=""
        className="line-clamp-2 outline-none text-2xl font-extrabold [color:rgb(255_255_255/calc(var(--m,1)*var(--s,1)))] drop-shadow-[0_4px_24px_rgb(0_0_0/0.6)] sm:text-4xl lg:text-5xl lg:leading-[1.2]"
      >
        {titulo.split(' ').map((palavra, i) => (
          <span key={`${palavra}-${i}`}>
            <span data-mascara="" className="[-webkit-text-fill-color:#fff]">
              {palavra}
            </span>{' '}
          </span>
        ))}
      </h1>

      {(ano || generos.length > 0 || proximoEpisodio) && (
        <div className={`flex flex-col items-start gap-1.5 text-sm sm:text-base ${classeDoTextoDeFatos}`}>
          {(ano || generos.length > 0) && (
            // O ano fica separado dos gêneros por espaço (sem "·"); os gêneros vão com vírgula e
            // cada um é uma unidade só (`whitespace-nowrap`), então "Slice of Life" não quebra no meio.
            <ul data-mascara="" className="flex flex-wrap gap-x-3 gap-y-1">
              {ano && <li>{ano}</li>}
              {generos.length > 0 && (
                <li className="flex flex-wrap gap-x-1.5">
                  {generos.map((genero, i) => (
                    <span key={genero} className="whitespace-nowrap">
                      {i < generos.length - 1 ? `${genero},` : genero}
                    </span>
                  ))}
                </li>
              )}
            </ul>
          )}
          {/* O próximo episódio é um evento, não uma característica do anime: linha própria, com ícone. */}
          {proximoEpisodio && (
            <p data-mascara="" className="inline-flex items-center gap-2">
              <CalendarClock className="h-4 w-4 shrink-0 text-neon sm:h-5 sm:w-5" aria-hidden="true" />
              {proximoEpisodio}
            </p>
          )}
        </div>
      )}
      </div>

      <div
        // `lg:flex-nowrap lg:w-max`: com os dois botões do mesmo tamanho o par é mais largo
        // que a área útil do bloco (42vw menos o padding), e sem isso ou o "Mais detalhes"
        // caía pra uma 2ª linha ou os botões encolhiam e o texto quebrava dentro deles. Em
        // linha única e na largura natural, a linha só transborda alguns px do padding, e a
        // altura reservada pra descida do texto (index.css) continua valendo.
        className={`flex flex-wrap items-center gap-3 lg:w-max lg:flex-nowrap ${enxuto ? 'mt-1' : 'mt-4'} ${
          acoesAoPassarOMouse ? 'acoes-ao-passar-o-mouse' : ''
        }`}
      >
        {!semAcaoPrincipal && (
        <span data-mascara="">
          {catalogado ? (
            <Link
              to={`/anime/${item.anime_id}`}
              aria-label={`${titulo} — assistir agora`}
              className={CLASSE_BOTAO_HERO}
            >
              <IconePlay width={20} height={20} fill="currentColor" />
              Assistir agora
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => aoMaterializar(item)}
              disabled={materializando}
              aria-label={materializando ? undefined : `Adicionar ${titulo} ao catálogo`}
              className={CLASSE_BOTAO_HERO}
            >
              <IconePlay width={20} height={20} fill="currentColor" />
              {materializando ? 'Adicionando…' : 'Adicionar ao Catálogo'}
            </button>
          )}
        </span>
        )}
        <span data-mascara="">
          <BotaoMaisDetalhes item={item} aoAbrirDetalhes={aoAbrirDetalhes} sozinho={semAcaoPrincipal} />
        </span>
      </div>
    </div>
  );
}
