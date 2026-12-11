import { useRef, useState } from 'react';
import { ConteudoDeDestaque, IconeEmAlta } from './CarrosselDestaques.jsx';
import IconeSeta from './IconeSeta.jsx';
import { reduzirImagemTmdb } from '../components/reduzirImagemTmdb.js';
import { CLASSES_POR_PAGINA } from './tamanhoDeCard.js';

// Com 10 títulos a roda tem 5 posições de um lado e 4 do outro; a 5ª do lado
// longo fica escondida pra os dois lados mostrarem a mesma quantidade (4).
const VIZINHOS_VISIVEIS = 4;
// Arrasto horizontal mínimo (px) pra contar como troca em vez de clique.
const ARRASTO_MINIMO_PX = 50;

// Top 10 em coverflow contínuo: o pôster em foco fica grande no centro e os
// vizinhos giram pra trás em perspectiva, de ponta a ponta (os das bordas saem
// pela lateral da tela). A roda dá a volta (depois do 10º vem o
// 1º), então nenhum lado fica vazio no 1º título. O ranking ("Em alta" e "#N", sem fundo) fica sobre o topo de cada pôster (só o central o mostra)
// do pôster central; abaixo do coverflow vai o bloco de conteúdo do hero
// (`ConteudoDeDestaque` compacto: título e botões "Assistir agora"/"Mais detalhes"),
// centralizado, sobre o reflexo do pôster.
//
// A geometria (perspectiva, deslocamento, rotação) mora em `.coverflow*` no
// index.css e é dirigida por três variáveis por item: `--o` (posição relativa
// ao foco), `--a` (|--o|) e `--s` (sinal). Só `transform`/`opacity` mudam, então
// a troca roda no compositor. Não há troca automática: quem escolhe o título é o
// usuário (setas, ← →, arrasto ou clique num vizinho; o pôster central não abre o anime).
//
// Teclado: o coverflow inteiro é um único ponto de foco (`tabIndex=0`) e ← → giram a
// roda; os pôsteres ficam fora da ordem de Tab (`tabIndex=-1`) porque o item em
// foco troca a cada giro e o botão "Assistir agora"/título do bloco de baixo já
// é o caminho por teclado pro anime (e "Mais detalhes" pra sinopse e fatos).
export default function CoverflowDeEmAlta({
  itens,
  chaveDoItem,
  aoAtivar,
  desabilitado,
  aoAbrirDetalhes,
  // O que o painel de detalhes (da ilha da navbar) mostra agora, ou null se fechado. O painel
  // tira o mouse do bloco, e sem isto os botões sumiriam por baixo dele; só vale quando o painel
  // é do título em foco (o hero também abre esse painel).
  detalhesAbertos = null,
}) {
  const [foco, setFoco] = useState(0);
  // Giro por clique num vizinho ou arrasto: o pôster que chega ao centro nasce sob o mouse, e
  // sem isto os botões apareceriam por um instante e sumiriam quando ele sai de baixo do mouse.
  // Fica ligado até o mouse sair do pôster em foco; aí a próxima entrada nele revela de novo.
  const [girouPorPonteiro, setGirouPorPonteiro] = useState(false);
  const arrastoInicialRef = useRef(null);
  const arrastouRef = useRef(false);
  if (itens.length === 0) return null;

  const total = itens.length;
  // Os feeds podem encolher entre renders (refetch); o módulo mantém o índice
  // dentro da lista.
  const indiceAtual = foco % total;
  const atual = itens[indiceAtual];
  const capaAtual = reduzirImagemTmdb(atual.capa_url);
  // Menor caminho no círculo: de -total/2 até total/2 - 1.
  const deslocamento = (indice) =>
    ((((indice - indiceAtual + Math.floor(total / 2)) % total) + total) % total) -
    Math.floor(total / 2);
  const girar = (passo) => setFoco((indiceAtual + passo + total) % total);

  const classesSeta =
    'absolute inset-y-0 z-20 flex w-[3.7%] cursor-pointer items-center justify-center ' +
    'text-white/60 outline-none transition-colors duration-300 hover:text-neon focus-visible:text-neon ' +
    'motion-reduce:transition-none';

  return (
    // Os botões do bloco de baixo só aparecem com o mouse no pôster em foco ou no próprio bloco
    // (regras `.top10-*` em index.css) — o pôster central não abre o anime, então são o caminho.
    <div
      className="top10-com-acoes"
      data-girou={girouPorPonteiro ? '' : undefined}
      data-revelado={
        detalhesAbertos?.titulo === (atual.titulo_romaji || atual.titulo_ingles) ? '' : undefined
      }
    >
      <div className={`coverflow-raiz ${CLASSES_POR_PAGINA.pequeno}`}>
        <div
          className="coverflow group/coverflow relative outline-none focus-visible:ring-2 focus-visible:ring-neon"
          role="group"
          aria-roledescription="carrossel"
          aria-label="Top 10 em alta"
          tabIndex={0}
          onKeyDown={(evento) => {
            if (evento.key === 'ArrowLeft') {
              evento.preventDefault();
              girar(-1);
            } else if (evento.key === 'ArrowRight') {
              evento.preventDefault();
              girar(1);
            }
          }}
          onPointerDown={(evento) => {
            arrastoInicialRef.current = evento.clientX;
            arrastouRef.current = false;
          }}
          onPointerUp={(evento) => {
            const inicio = arrastoInicialRef.current;
            arrastoInicialRef.current = null;
            if (inicio == null || Math.abs(evento.clientX - inicio) < ARRASTO_MINIMO_PX) return;
            arrastouRef.current = true;
            setGirouPorPonteiro(true);
            girar(evento.clientX < inicio ? 1 : -1);
          }}
        >
          {capaAtual && (
            <img
              key={chaveDoItem(atual)}
              src={capaAtual}
              alt=""
              aria-hidden="true"
              className="coverflow-brilho"
            />
          )}
          {itens.map((item, indice) => {
            const posicao = deslocamento(indice);
            const distancia = Math.abs(posicao);
            const noCentro = posicao === 0;
            const visivel = distancia <= VIZINHOS_VISIVEIS;
            const capa = reduzirImagemTmdb(item.capa_url);
            const titulo = item.titulo_romaji || item.titulo_ingles;
            return (
              <button
                key={chaveDoItem(item)}
                type="button"
                tabIndex={-1}
                aria-hidden={visivel ? undefined : 'true'}
                aria-current={noCentro ? 'true' : undefined}
                data-fora={visivel ? undefined : ''}
                aria-label={noCentro ? `${titulo}, #${indice + 1} em alta` : `Mostrar ${titulo}`}
                style={{ '--o': posicao, '--a': distancia, '--s': Math.sign(posicao) }}
                onClick={() => {
                  if (arrastouRef.current) {
                    arrastouRef.current = false;
                    return;
                  }
                  // O pôster central não abre o anime: quem leva a ele é o bloco de texto.
                  if (!noCentro) {
                    setGirouPorPonteiro(true);
                    setFoco(indice);
                  }
                }}
                onPointerLeave={noCentro ? () => setGirouPorPonteiro(false) : undefined}
                className={`coverflow-item outline-none ${noCentro ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span
                  style={item.capa_cor ? { backgroundColor: item.capa_cor } : undefined}
                  className="coverflow-capa block h-full w-full overflow-hidden rounded-2xl bg-surface"
                >
                  {capa && (
                    <img
                      src={capa}
                      alt=""
                      draggable={false}
                      loading={distancia <= 3 ? undefined : 'lazy'}
                      className="h-full w-full object-cover"
                    />
                  )}
                </span>
                {/* Ranking sobre o topo do pôster, sem fundo, da largura dele. Mora DENTRO do
                    item pra girar e deslizar junto com ele; `.coverflow-ranking` (index.css)
                    só o mostra no central e faz o fade na troca. Sem pílula, a legibilidade
                    sobre a arte vem só da sombra. O anúncio ("#N em alta") vai no aria-label
                    do botão central. Chama + "Em alta" à esquerda e a posição à direita: usa
                    a largura toda em vez de um texto curto com vazio dos lados. */}
                <span
                  aria-hidden="true"
                  className="coverflow-ranking pointer-events-none absolute inset-x-0 top-3 flex items-center justify-between px-4 text-xl font-bold text-white [text-shadow:0_1px_2px_rgb(0_0_0),0_2px_6px_rgb(0_0_0/0.95),0_0_18px_rgb(0_0_0/0.9),0_0_32px_rgb(0_0_0/0.7)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <IconeEmAlta
                      width={28}
                      height={28}
                      className="drop-shadow-[0_1px_2px_rgb(0_0_0)] drop-shadow-[0_2px_6px_rgb(0_0_0/0.95)] drop-shadow-[0_0_14px_rgb(0_0_0/0.9)]"
                    />
                    {`#${indice + 1}`} Em alta
                  </span>
                </span>
              </button>
            );
          })}

          {/* Setas no gutter: geometria e cor das fileiras. Aparecem quando o mouse
              está sobre um pôster (não no coverflow todo, que inclui o reflexo e o
              vazio entre os pôsteres), sobre a própria zona ou com foco; seguem
              alcançáveis por Tab mesmo invisíveis. */}
          <button
            type="button"
            onClick={() => girar(-1)}
            aria-label="Anterior: Top 10 em alta"
            className={`left-0 opacity-0 group-has-[.coverflow-item:hover]/coverflow:opacity-100 hover:opacity-100 focus-visible:opacity-100 ${classesSeta}`}
          >
            <IconeSeta direcao="esquerda" />
          </button>
          <button
            type="button"
            onClick={() => girar(1)}
            aria-label="Próximo: Top 10 em alta"
            className={`right-0 opacity-0 group-has-[.coverflow-item:hover]/coverflow:opacity-100 hover:opacity-100 focus-visible:opacity-100 ${classesSeta}`}
          >
            <IconeSeta direcao="direita" />
          </button>
        </div>
      </div>

      {/* Título e botões ficam logo abaixo do pôster, sobre o reflexo dele (o
          `-webkit-box-reflect` de `.coverflow-capa` vaza pra fora da caixa do coverflow).
          Altura mínima = título +
          botões, pra o que vem abaixo não mudar de lugar entre títulos de 1 e 2 linhas.
          `items-center!`/`text-center` centralizam o bloco (que nasce alinhado à
          esquerda, como no hero). */}
      <div aria-live="polite" className="top10-texto relative min-h-[8.5rem]">
        <ConteudoDeDestaque
          compacto
          acoesAoPassarOMouse
          item={atual}
          className="items-center! text-center"
          aoAbrirSinopse={aoAbrirDetalhes}
          aoMaterializar={aoAtivar}
          materializando={desabilitado}
        />
      </div>
    </div>
  );
}
