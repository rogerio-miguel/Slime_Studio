import { useEffect, useMemo, useRef, useState } from 'react';
import { imagemEmAltaResolucao } from '../inicio/CarrosselDestaques.jsx';
import { usePrefersReducedMotion } from '../inicio/usePrefersReducedMotion.js';
import { destaqueDoAnime } from './destaqueDoAnime.js';
import TextoDoDestaque from './TextoDoDestaque.jsx';
import { useCenaDoHero } from './useCenaDoHero.js';

// Dissolve da base: a barra de controles dos episódios sobe por cima do hero (`-mb-32`), então
// a arte some no preto da página em vez de terminar seca. Só esta página liga (a Início
// termina na borda da tela e não usa). Feito DENTRO do shader da cena (ver `fadeDaBase` em
// shaders.js), não em CSS sobre o canvas: assim a dissolução acontece antes da quantização de
// 8 bits e o grão da cena faz de dithering, sem os degraus que um degradê CSS forma sobre
// arte escura.
// Alcance da dissolução, em fração da altura do hero (ver `fadeDaBase`): maior = a arte fica
// escura por mais altura. Com 0,3, a ~14% da base (onde a barra de controles sobe) sobra ~20% da
// arte, e acima de 60% ela está intacta.
const ALCANCE_DO_FADE = 0.3;
// Sem WebGL a arte é um <img> e a dissolução volta a ser CSS (mesma curva, menos suave).
const FADE_DA_BASE_SEM_WEBGL = 'linear-gradient(to top, #000 0%, rgba(0,0,0,0.55) 14%, transparent 45%)';

// Os dois gradientes são os do hero da Início (lado do texto e topo, pra navbar).
const ESCURECIMENTO =
  'linear-gradient(to right, rgba(0,0,0,0.6) 0%, transparent 45%), linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 14%)';

// Hero da página do anime: a mesma cena WebGL da Início (inicio3d/CenaDoHero.js — banner com
// parallax do ponteiro, ou a capa como cartão 3D quando não há banner) e o mesmo bloco de
// texto (TextoDoDestaque.jsx), mas com um destaque só: sem setas, bolinhas nem auto-avanço, e
// sem a saída por scroll (aqui o conteúdo principal é a lista de episódios logo abaixo).
// Trocar o banner (prévia do "Trocar banner") ou de anime pela rota troca a arte pela gosma.
//
// `anime` é nulo enquanto carrega (ou se foi removido): o hero fica preto, sem texto.
// `titulo`/`tituloSecundario` já vêm tratados pela página (marcador de temporada cortado).
export default function HeroDoAnime({
  anime,
  titulo,
  tituloSecundario,
  urlDaPrevia,
  aoAbrirDetalhes,
  // Painel de detalhes aberto: o bloco segue revelado (ver `revelado` em TextoDoDestaque.jsx).
  painelAberto = false,
  refDoTitulo,
}) {
  const canvasRef = useRef(null);
  const movimentoReduzido = usePrefersReducedMotion();
  const { cenaRef, semWebgl } = useCenaDoHero(canvasRef, movimentoReduzido, ALCANCE_DO_FADE);
  // O texto só aparece junto com a arte (antes disso o canvas está preto).
  const [arteVista, setArteVista] = useState(false);

  const destaque = useMemo(
    () => (anime ? destaqueDoAnime(anime, { titulo, tituloSecundario, urlDoBanner: urlDaPrevia }) : null),
    [anime, titulo, tituloSecundario, urlDaPrevia],
  );
  const temDestaque = destaque != null;
  const urlDaArte = temDestaque ? imagemEmAltaResolucao(destaque.banner_url || destaque.capa_url) : null;
  const semBanner = temDestaque && !destaque.banner_url;
  const cor = destaque?.capa_cor;

  // Entrega a arte à cena. A primeira chamada só mostra (com o fade de entrada); as
  // seguintes viram troca por gosma.
  useEffect(() => {
    const cena = cenaRef.current;
    if (!cena || !temDestaque) return undefined;
    let cancelado = false;
    cena.preparar({ url: urlDaArte, semBanner, cor }).then((pacote) => {
      if (cancelado) return;
      cena.mostrar(pacote, { aoConcluir: () => setArteVista(true) });
    });
    return () => {
      cancelado = true;
    };
  }, [cenaRef, semWebgl, movimentoReduzido, temDestaque, urlDaArte, semBanner, cor]);

  const aoMoverPonteiro = (evento) => {
    if (evento.pointerType !== 'mouse') return;
    const area = evento.currentTarget.getBoundingClientRect();
    cenaRef.current?.definirPonteiro(
      ((evento.clientX - area.left) / area.width) * 2 - 1,
      -(((evento.clientY - area.top) / area.height) * 2 - 1),
    );
  };

  return (
    // `-mt-24` cancela o `pt-24` do <main>: a arte sobe por baixo da navbar fixa/transparente.
    <header
      onPointerMove={aoMoverPonteiro}
      onPointerLeave={() => cenaRef.current?.definirPonteiro(0, 0)}
      className="relative -mb-32 -mt-24 h-svh min-h-[560px] overflow-hidden bg-black"
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      {semWebgl && urlDaArte && (
        <img
          src={urlDaArte}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-[100%_0%]"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: semWebgl ? `${ESCURECIMENTO}, ${FADE_DA_BASE_SEM_WEBGL}` : ESCURECIMENTO }}
      />

      {temDestaque && (
        <TextoDoDestaque
          item={destaque}
          aoAbrirDetalhes={aoAbrirDetalhes}
          semAcaoPrincipal
          enxuto
          acoesAoPassarOMouse
          revelado={painelAberto}
          refDoTitulo={refDoTitulo}
          // Mesma largura do hero da Início, mais alto (o "peek" da barra de controles).
          // `opacity-0` e não `invisible`: elemento invisível não recebe o foco do <h1>.
          className={`absolute inset-x-0 bottom-48 max-w-[92%] px-[3.7%] sm:max-w-[70%] lg:max-w-[42vw] ${
            arteVista || semWebgl ? '' : 'opacity-0'
          }`}
        />
      )}
    </header>
  );
}
