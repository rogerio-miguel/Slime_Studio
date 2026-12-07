import { Link } from 'react-router-dom';
import { IconePlay } from '../components/LinhaDeEpisodio.jsx';
import BotaoMaisDetalhes from '../inicio/BotaoMaisDetalhes.jsx';
import { CLASSE_BOTAO_HERO, textoProximoEpisodio } from '../inicio/CarrosselDestaques.jsx';
import { traduzirGenero } from '../inicio/generos.js';

// Bloco de texto de UM destaque do hero: título, linha de fatos (ano, gêneros, próximo
// episódio) e botões. Cada peça que a gosma da troca deve cobrir/revelar de forma independente
// leva `data-mascara` (as palavras do título, cada fato, cada botão): o HeroImersivo mede
// o centro delas e liga a opacidade à máscara da cena (inicio3d/mascaraDaTroca.js).
export default function TextoDoDestaque({
  item,
  aoMaterializar,
  materializando,
  aoAbrirDetalhes,
  className,
  ...propsDoContainer
}) {
  const titulo = item.titulo_romaji || item.titulo_ingles;
  const catalogado = item.anime_id != null;
  const proximoEpisodio = textoProximoEpisodio(item);
  // Uma linha só, sem rótulos: ano · todos os gêneros · próximo episódio.
  const fatos = [
    item.ano_estreia != null && String(item.ano_estreia),
    ...(item.generos ?? []).map(traduzirGenero),
    proximoEpisodio,
  ].filter(Boolean);

  return (
    <div className={`flex flex-col items-start gap-4 ${className ?? ''}`} {...propsDoContainer}>
      {/* As reticências do `line-clamp` são pintadas com `color` (não com o preenchimento) do
          trecho onde o texto é cortado, e as palavras herdam a do <h1>. Por isso as palavras
          pintam com `-webkit-text-fill-color` branco sólido e `color` só vale pras reticências:
          `data-reticencias` faz o HeroImersivo ligar o alfa dela à máscara da última palavra
          visível — senão elas apareceriam antes e sumiriam depois do texto. */}
      <h1
        data-reticencias=""
        className="line-clamp-2 text-2xl font-extrabold [color:rgb(255_255_255/calc(var(--m,1)*var(--s,1)))] drop-shadow-[0_4px_24px_rgb(0_0_0/0.6)] sm:text-4xl lg:text-5xl lg:leading-[1.2]"
      >
        {titulo.split(' ').map((palavra, i) => (
          <span key={`${palavra}-${i}`}>
            <span data-mascara="" className="[-webkit-text-fill-color:#fff]">
              {palavra}
            </span>{' '}
          </span>
        ))}
      </h1>

      {fatos.length > 0 && (
        <p data-mascara="" className="text-sm font-bold text-white sm:text-base">
          {fatos.join(' · ')}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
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
        <span data-mascara="">
          <BotaoMaisDetalhes item={item} aoAbrirDetalhes={aoAbrirDetalhes} />
        </span>
      </div>
    </div>
  );
}
