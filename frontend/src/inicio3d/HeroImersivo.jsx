import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { imagemEmAltaResolucao } from '../inicio/CarrosselDestaques.jsx';
import IconeSeta from '../inicio/IconeSeta.jsx';
import { recorteVisivelDoCarrossel } from '../inicio/janelaDeDestaques.js';
import { ATRIBUTO_PAUSA_POR_MOUSE, useHoverAposFechar } from '../inicio/useHoverAposFechar.js';
import { usePrefersReducedMotion } from '../inicio/usePrefersReducedMotion.js';
import { EVENTO_SAIDA_DO_HERO, FUNDO_ESPESSURA_PX } from '../hooks/useScrollDaNavbar.js';
import { DURACAO_DA_TROCA_MS } from './CenaDoHero.js';
import { ALCANCE_DO_FADE, FADE_DA_BASE_SEM_WEBGL } from './fadeDaBase.js';
import { FOLGA_DA_SAIDA_SVH, SAIDA_POR_SCROLL } from './folgaDoHero.js';
import { ANIMACAO, mascaraDaTroca, mascaraDoTextoNaSaida } from './animacoes/index.js';
import TextoDoDestaque from './TextoDoDestaque.jsx';
import { useCenaDoHero } from './useCenaDoHero.js';

const INTERVALO_MS = 9000;
// Altura da navbar fixa (`h-20`): a seção de baixo "chega" quando a base do hero a alcança.
const ALTURA_DA_NAVBAR_PX = 80;
const SEM_ITENS = [];
const VIZINHOS_AQUECIDOS = [1, -1, 2];

// Só o que precisa pra o texto ler: escurece de leve o lado do bloco e o topo (navbar). A base
// ficou sem sombra de propósito (pedido do usuário); o resto do banner fica como veio.
const ESCURECIMENTO =
  'linear-gradient(to right, rgba(0,0,0,0.6) 0%, transparent 45%), linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 14%)';

// Centro (u 0..1 da esquerda, v 0..1 de baixo pra cima, como na cena) de cada peça
// mascarada de `raiz`. As reticências do título (`data-reticencias`, line-clamp) não são uma
// peça com posição própria: acompanham a última palavra que cabe na caixa, que é onde elas
// ficam; título que cabe inteiro não tem reticências e não entra.
function medirPecas(raiz, caixa) {
  if (!raiz) return [];
  const centro = (el) => {
    const c = el.getBoundingClientRect();
    return {
      el,
      u: (c.left + c.width / 2 - caixa.left) / caixa.width,
      v: 1 - (c.top + c.height / 2 - caixa.top) / caixa.height,
    };
  };
  const pecas = Array.from(raiz.querySelectorAll('[data-mascara]'), centro);
  raiz.querySelectorAll('[data-reticencias]').forEach((titulo) => {
    if (titulo.scrollHeight <= titulo.clientHeight + 1) return;
    const base = titulo.getBoundingClientRect().bottom + 1;
    const visiveis = Array.from(titulo.querySelectorAll('[data-mascara]')).filter(
      (palavra) => palavra.getBoundingClientRect().bottom <= base,
    );
    const ultima = visiveis.at(-1);
    if (ultima) pecas.push({ ...centro(ultima), el: titulo });
  });
  return pecas;
}

const CLASSE_SETA =
  'pointer-events-auto absolute inset-y-0 z-10 flex w-[3.8vw] min-w-10 cursor-pointer items-center justify-center text-white/60 opacity-0 outline-none transition-opacity hover:text-neon hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none';

// Hero imersivo da Início: cena WebGL (inicio3d/CenaDoHero.js) atrás, texto e
// controles em DOM por cima — leitor de tela, foco e tradução continuam sendo da
// página, não do canvas. O canvas é decorativo (`aria-hidden`); sem WebGL cai num
// <img> estático com o mesmo texto.
//
// O texto acompanha a troca de destaque PELA MESMA MÁSCARA da gosma da cena
// (inicio3d/animacoes/). Durante a troca existem duas camadas de texto: a do
// destaque que sai (`de`) e a do que entra (`para`); cada peça marcada com
// `data-mascara` tem a opacidade ligada, quadro a quadro, ao ponto onde a borda da gosma
// está — a antiga some quando a gosma passa por cima dela e a nova só aparece depois.
// Sem passar por estado do React (são dezenas de escritas por segundo).
//
// `indice` é o destaque pedido (setas, pontos, auto-avanço); `par` é o que o TEXTO
// mostra e só muda pelos ganchos da cena.
//
// Recorte e ordem dos destaques são os do carrossel antigo (15, semente no relógio);
// o contrato de navegação é o mesmo: item catalogado → <Link>, item só do feed →
// `aoMaterializar`.
export default function HeroImersivo({
  itens,
  aoMaterializar,
  materializando,
  aoAbrirDetalhes,
  painelAberto,
  // Recebe o estado da saída por scroll a cada quadro (ver useFolhaDoHero.js): a página
  // usa pra revelar a seção que fica parada atrás da gosma.
  aoSaida,
}) {
  const envolucroRef = useRef(null);
  const folgaRef = useRef(null);
  const secaoRef = useRef(null);
  const canvasRef = useRef(null);
  const camadasRef = useRef(new Map());
  const alvosRef = useRef(null);
  const movimentoReduzido = usePrefersReducedMotion();
  // Hero fixo com saída por scroll: só com a animação ligada e sem movimento reduzido.
  const saidaPorScroll = SAIDA_POR_SCROLL && !movimentoReduzido;
  const { cenaRef, semWebgl, naTela } = useCenaDoHero(canvasRef, movimentoReduzido, ALCANCE_DO_FADE);
  const [indice, setIndice] = useState(0);
  const [par, setPar] = useState({ de: 0, para: null });
  // Destaque que a pílula e a barra marcam: muda no MEIO da gosma (ver `aoMeio`), não no fim.
  const [marcado, setMarcado] = useState(0);
  // O texto só aparece junto com a primeira arte (antes disso o canvas está preto).
  const [primeiraArtePronta, setPrimeiraArtePronta] = useState(false);
  const [pausado, setPausado] = useState(false);
  // Já rolou o bastante pra gosma de saída ter começado: o auto-avanço espera.
  const [emSaida, setEmSaida] = useState(false);

  const pool = itens ?? SEM_ITENS;
  const destaques = useMemo(() => recorteVisivelDoCarrossel(pool), [pool]);
  const total = destaques.length;
  // O feed pode encolher num refetch; os índices nunca passam do último destaque.
  const limitar = (i) => (total === 0 ? 0 : Math.min(i, total - 1));
  const ativo = limitar(indice);
  // Sem cena não há ganchos: o texto segue direto o destaque pedido.
  const de = semWebgl ? ativo : limitar(par.de);
  const para = !semWebgl && par.para != null && limitar(par.para) !== de ? limitar(par.para) : null;
  const emTroca = para != null;
  const pilula = semWebgl ? ativo : limitar(marcado);

  // Troca de destaque, um quadro: liga a opacidade de cada peça à máscara da gosma.
  const aplicarMascara = useCallback((estado) => {
    const alvos = alvosRef.current;
    if (!alvos) return;
    for (const { el, u, v } of alvos.antigos) el.style.setProperty('--m', String(1 - mascaraDaTroca(u, v, estado)));
    for (const { el, u, v } of alvos.novos) el.style.setProperty('--m', String(mascaraDaTroca(u, v, estado)));
  }, []);

  // Mede o centro de cada peça das duas camadas (em coordenadas da cena: 0..1, v pra
  // cima) assim que a camada nova monta, e limpa as opacidades ao fim da troca.
  useLayoutEffect(() => {
    if (!emTroca) return undefined;
    const secao = secaoRef.current.getBoundingClientRect();
    const antigos = medirPecas(camadasRef.current.get(de), secao);
    const novos = medirPecas(camadasRef.current.get(para), secao);
    alvosRef.current = { antigos, novos };
    return () => {
      alvosRef.current = null;
      [...antigos, ...novos].forEach(({ el }) => el.style.removeProperty('--m'));
    };
  }, [emTroca, de, para]);

  // Saída por scroll: o hero fica fixo (sticky) enquanto a página rola a "folga", e a
  // mesma gosma da troca sobe de baixo pra cima engolindo banner, texto e controles
  // até o preto da página. O texto segue o campo da gosma peça a peça (`--s`, ver
  // mascaraDaSaida) e os controles somem por `--saida`. Sem movimento reduzido só.
  // Atualiza o DOM (texto do hero e, via `aoSaida`, a seção atrás dele) pra `saida`. Com
  // cena, quem chama é o quadro dela (ver `aoQuadroDaSaida`), no mesmo quadro do desenho:
  // chamar direto da rolagem deixaria o texto à frente do canvas, que desenha mais tarde.
  const atualizarDomDaSaida = useCallback(
    (saida, tempo) => {
      const secao = secaoRef.current;
      const folga = folgaRef.current;
      if (!secao || !folga) return;
      secao.style.setProperty('--saida', saida.toFixed(3));
      secao.toggleAttribute('data-saindo', saida > 0.35);
      // A navbar acompanha a gosma (hooks/useScrollDaNavbar.js).
      window.dispatchEvent(new CustomEvent(EVENTO_SAIDA_DO_HERO, { detail: { saida, folgaPx: folga.offsetHeight } }));
      const caixa = secao.getBoundingClientRect();
      const estado = { saida, tempo, aspecto: caixa.width / caixa.height };
      aoSaida?.({ ...estado, caixa, folgaPx: folga.offsetHeight });
      if (saida === 0) {
        secao.querySelectorAll('[data-mascara], [data-reticencias]').forEach((el) => {
          el.style.removeProperty('--s');
          el.removeAttribute('data-bloqueado');
        });
        return;
      }
      // Primeiro lê todas as posições, depois escreve: uma só passada de layout.
      medirPecas(secao, caixa).forEach(({ el, u, v }) => {
        const visibilidade = mascaraDoTextoNaSaida(u, v, estado);
        el.style.setProperty('--s', String(visibilidade));
        el.toggleAttribute('data-bloqueado', visibilidade < 0.5);
      });
    },
    [aoSaida],
  );

  // Rolagem: só decide o alvo da saída. A cena (ou, sem WebGL, o próprio DOM) o segue.
  const saidaAlvoRef = useRef(0);
  const aplicarSaida = useCallback(() => {
    const folga = folgaRef.current;
    if (!folga) return;
    const topo = envolucroRef.current.getBoundingClientRect().top;
    const saida = Math.min(1, Math.max(0, -topo / folga.offsetHeight));
    saidaAlvoRef.current = saida;
    setEmSaida(saida > 0.02);
    if (cenaRef.current) cenaRef.current.definirSaida(saida);
    else atualizarDomDaSaida(saida, 0);
  }, [cenaRef, atualizarDomDaSaida]);

  useEffect(() => {
    if (!saidaPorScroll) return undefined;
    let agendado = false;
    const aoRolar = () => {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(() => {
        agendado = false;
        aplicarSaida();
      });
    };
    aplicarSaida();
    window.addEventListener('scroll', aoRolar, { passive: true });
    window.addEventListener('resize', aoRolar);
    return () => {
      window.removeEventListener('scroll', aoRolar);
      window.removeEventListener('resize', aoRolar);
      // Hero fora de cena: a navbar volta a seguir os pixels de rolagem.
      window.dispatchEvent(new CustomEvent(EVENTO_SAIDA_DO_HERO, { detail: { saida: null } }));
    };
  }, [saidaPorScroll, aplicarSaida]);

  // Sem a saída por scroll o hero rola com a página, e a navbar muda quando a seção de baixo
  // chega nela: o mesmo evento da saída, com "saída" = quanto falta (nos últimos
  // `FUNDO_ESPESSURA_PX`) pra a base do hero encostar na navbar. O fundo da navbar enche
  // nessa janela e a logo recolhe/a ilha abre no fim dela (ver useScrollDaNavbar.js).
  useEffect(() => {
    if (saidaPorScroll) return undefined;
    let agendado = false;
    const avisar = () => {
      agendado = false;
      const falta = envolucroRef.current.getBoundingClientRect().bottom - ALTURA_DA_NAVBAR_PX;
      window.dispatchEvent(
        new CustomEvent(EVENTO_SAIDA_DO_HERO, {
          detail: {
            saida: Math.min(1, Math.max(0, 1 - falta / FUNDO_ESPESSURA_PX)),
            folgaPx: window.scrollY + falta - FUNDO_ESPESSURA_PX,
          },
        }),
      );
    };
    const agendar = () => {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(avisar);
    };
    avisar();
    window.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    return () => {
      window.removeEventListener('scroll', agendar);
      window.removeEventListener('resize', agendar);
      window.dispatchEvent(new CustomEvent(EVENTO_SAIDA_DO_HERO, { detail: { saida: null } }));
    };
  }, [saidaPorScroll]);

  // Camada de texto nova (troca de destaque) também precisa nascer já com o `--s` do
  // scroll atual, senão apareceria inteira no meio da saída.
  useLayoutEffect(() => {
    if (!saidaPorScroll) return;
    const cena = cenaRef.current;
    atualizarDomDaSaida(cena?.saida ?? saidaAlvoRef.current, cena?.tempo ?? 0);
  }, [cenaRef, de, para, saidaPorScroll, atualizarDomDaSaida]);

  // Liga a cena (criada por `useCenaDoHero`) à saída por scroll.
  useEffect(() => {
    const cena = cenaRef.current;
    if (!cena) return;
    // Assenta já na posição de rolagem atual (página aberta com scroll restaurado).
    cena.saida = saidaAlvoRef.current;
    cena.definirSaida(saidaAlvoRef.current);
    // Sem movimento reduzido só: com ele não há hero fixo nem seção atrás dele.
    if (saidaPorScroll) {
      cena.aoQuadroDaSaida = ({ saida, tempo }) => atualizarDomDaSaida(saida, tempo);
    }
  }, [cenaRef, semWebgl, saidaPorScroll, atualizarDomDaSaida]);

  // Entrega o destaque pedido à cena e já aquece a arte do próximo, pra a troca por
  // gosma não esperar download. O texto acompanha pelos ganchos da cena.
  useEffect(() => {
    const cena = cenaRef.current;
    if (!cena || total === 0) return undefined;
    let cancelado = false;
    const pacoteDe = (item) => ({
      url: imagemEmAltaResolucao(item.banner_url || item.capa_url),
      semBanner: !item.banner_url,
      cor: item.capa_cor,
    });
    cena.preparar(pacoteDe(destaques[ativo])).then((pacote) => {
      if (cancelado) return;
      cena.mostrar(pacote, {
        aoIniciar: () => setPar((atual) => ({ ...atual, para: ativo })),
        aoQuadro: () => aplicarMascara(cena.estadoDaTroca()),
        aoMeio: () => setMarcado(ativo),
        aoConcluir: () => {
          setPar({ de: ativo, para: null });
          setMarcado(ativo);
          setPrimeiraArtePronta(true);
        },
      });
    });
    // Aquece quem pode vir a seguir, nos dois sentidos (seta pra trás também): o pedido
    // do usuário não deve esperar download. O cache da cena tem teto, então não acumula.
    VIZINHOS_AQUECIDOS.forEach((delta) => {
      const vizinho = (((ativo + delta) % total) + total) % total;
      if (vizinho !== ativo) cena.preparar(pacoteDe(destaques[vizinho]));
    });
    return () => {
      cancelado = true;
    };
  }, [cenaRef, destaques, ativo, total, movimentoReduzido, aplicarMascara]);

  // Com o painel de detalhes aberto o painel cobre a área e o mouse "sai"; ao fechar, reavalia.
  useHoverAposFechar(Boolean(painelAberto), setPausado);
  // Rolando (hero engolido) ou fora da tela o tempo do destaque congela, junto com a barra
  // de progresso: ela só enche enquanto o timer de fato corre.
  const emPausa = pausado || painelAberto || emSaida || !naTela;
  // Destaque pedido ainda não chegou ao meio da gosma (troca começando ou arte baixando): o
  // timer não corre, o próximo avanço só é contado a partir da marca.
  const emTransicao = ativo !== pilula;
  const rodandoSozinho = !movimentoReduzido && !emPausa && total > 1;
  const autoAvancando = rodandoSozinho && !emTransicao;
  // A pílula (bolinha larga) e a barra de progresso pertencem ao destaque MARCADO (`pilula`),
  // que troca no meio da gosma (`aoMeio` da cena) — é quando o texto novo aparece. A barra
  // conta o intervalo inteiro desde a marca; o timer dispara metade da troca antes, pra a
  // próxima marca cair justo quando a barra enche (antes a pílula só trocava no fim da gosma,
  // ~1,2 s depois do texto novo).
  const duracaoDaTrocaMs = semWebgl || movimentoReduzido ? 0 : DURACAO_DA_TROCA_MS;
  const antecedenciaDoTimerMs = duracaoDaTrocaMs / 2;
  // O tempo que falta pro próximo destaque sobrevive à pausa: a barra de progresso (CSS)
  // só congela e retoma de onde estava, então o timer tem que retomar do que sobrou, não
  // do zero — senão a barra enche e a troca ainda espera outro intervalo inteiro.
  const restanteRef = useRef(INTERVALO_MS);
  const inicioDoTrechoRef = useRef(0);
  // Declarado ANTES do efeito do timer: o React roda todas as limpezas de um commit e
  // depois os efeitos na ordem de declaração, então este reset vale antes do timer reler.
  useEffect(() => {
    restanteRef.current = INTERVALO_MS - antecedenciaDoTimerMs;
  }, [pilula, antecedenciaDoTimerMs]);
  useEffect(() => {
    if (!autoAvancando) return undefined;
    inicioDoTrechoRef.current = Date.now();
    const id = setTimeout(() => setIndice((i) => (i + 1) % total), restanteRef.current);
    return () => {
      clearTimeout(id);
      restanteRef.current = Math.max(0, restanteRef.current - (Date.now() - inicioDoTrechoRef.current));
    };
  }, [autoAvancando, pilula, total]);

  const navegar = useCallback(
    (delta) => setIndice((i) => (((i + delta) % total) + total) % total),
    [total],
  );

  const aoMoverPonteiro = (evento) => {
    if (evento.pointerType !== 'mouse') return;
    const area = evento.currentTarget.getBoundingClientRect();
    cenaRef.current?.definirPonteiro(
      ((evento.clientX - area.left) / area.width) * 2 - 1,
      -(((evento.clientY - area.top) / area.height) * 2 - 1),
    );
  };

  const aoTeclar = (evento) => {
    if (total < 2) return;
    if (evento.key === 'ArrowLeft') {
      evento.preventDefault();
      navegar(-1);
    } else if (evento.key === 'ArrowRight') {
      evento.preventDefault();
      navegar(1);
    }
  };

  // Depois de acionar um controle por ponteiro, tira o foco dele: senão a seção fica
  // "com foco dentro" e o auto-avanço trava pausado. `detail === 0` = teclado.
  const desfocarSePonteiro = (evento) => {
    if (evento.detail > 0) evento.currentTarget.blur();
  };

  if (total === 0) return null;
  const pausarComMouse = {
    onMouseEnter: () => setPausado(true),
    onMouseLeave: () => setPausado(false),
    [ATRIBUTO_PAUSA_POR_MOUSE]: '',
  };
  const destaqueAtivo = destaques[ativo];
  const tituloAtivo = destaqueAtivo.titulo_romaji || destaqueAtivo.titulo_ingles;
  const camadas = emTroca ? [de, para] : [de];

  return (
    <div ref={envolucroRef}>
      <section
        ref={secaoRef}
        aria-roledescription="carrossel"
        aria-label="Destaques da temporada"
        onKeyDown={aoTeclar}
        onPointerMove={aoMoverPonteiro}
        onPointerLeave={() => cenaRef.current?.definirPonteiro(0, 0)}
        onFocus={() => setPausado(true)}
        onBlur={() => setPausado(false)}
        className="sticky top-0 h-svh min-h-[560px] overflow-hidden bg-black"
      >
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        {semWebgl && (
          <img
            src={imagemEmAltaResolucao(destaqueAtivo.banner_url || destaqueAtivo.capa_url)}
            alt=""
            style={{ opacity: 'calc(1 - var(--saida, 0))' }}
            className="absolute inset-0 h-full w-full object-cover object-[100%_0%]"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          // Em algumas animações (mangá) some no começo da saída: sobre o papel viraria uma mancha cinza.
          style={{
            background: semWebgl ? `${ESCURECIMENTO}, ${FADE_DA_BASE_SEM_WEBGL}` : ESCURECIMENTO,
            opacity: ANIMACAO.escurecimentoSomeNaSaida ? 'calc(1 - var(--saida, 0) * 4)' : undefined,
          }}
        />

        <p aria-live={rodandoSozinho ? 'off' : 'polite'} className="sr-only">
          {`${ativo + 1} de ${total}: ${tituloAtivo}`}
        </p>

        {/* `key` por destaque: ao fim da troca a camada nova é a MESMA do DOM (só a
            antiga sai), sem remontar nem piscar. */}
        {camadas.map((i) => (
          <TextoDoDestaque
            key={i}
            ref={(elemento) => {
              if (elemento) camadasRef.current.set(i, elemento);
              else camadasRef.current.delete(i);
            }}
            item={destaques[i]}
            aoMaterializar={aoMaterializar}
            materializando={materializando}
            aoAbrirDetalhes={aoAbrirDetalhes}
            enxuto
            acoesAoPassarOMouse
            revelado={Boolean(painelAberto)}
            aria-hidden={emTroca && i === de ? 'true' : undefined}
            {...pausarComMouse}
            className={`absolute inset-x-0 bottom-20 max-w-[92%] px-[3.7%] sm:max-w-[70%] lg:bottom-[11vh] lg:max-w-[42vw] ${
              primeiraArtePronta || semWebgl ? '' : 'invisible'
            } ${emTroca ? 'pointer-events-none' : ''} ${i === para ? 'camada-entrando' : ''}`}
          />
        ))}

        {total > 1 && (
          <div className="hero-controles pointer-events-none absolute inset-0">
            <button
              type="button"
              onClick={(evento) => {
                navegar(-1);
                desfocarSePonteiro(evento);
              }}
              aria-label="Destaque anterior"
              {...pausarComMouse}
              className={`left-0 ${CLASSE_SETA}`}
            >
              <IconeSeta direcao="esquerda" />
            </button>
            <button
              type="button"
              onClick={(evento) => {
                navegar(1);
                desfocarSePonteiro(evento);
              }}
              aria-label="Próximo destaque"
              {...pausarComMouse}
              className={`right-0 ${CLASSE_SETA}`}
            >
              <IconeSeta direcao="direita" />
            </button>

            {/* Bolinha ativa vira barra de progresso do auto-avanço (`scaleX`, não
                `width`: width força layout a cada quadro). Pausar congela a barra onde
                está; movimento reduzido tira a animação e deixa a barra cheia. */}
            {/* Só aparecem com o hero pausado (mouse no texto, nas setas ou nelas, foco, painel de
                detalhes aberto): rodando sozinho a arte fica limpa. Com movimento reduzido nada
                roda sozinho, então ficam sempre à mostra. `hover`/`focus-within` cobrem o caso de
                o foco sair do ponteiro (`desfocarSePonteiro`) com o mouse ainda em cima. */}
            <div
              {...pausarComMouse}
              className={`pointer-events-auto absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 gap-2 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none lg:bottom-[6vh] ${
                pausado || painelAberto || movimentoReduzido ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {destaques.map((destaque, i) => {
                // Segue o destaque na tela, não o pedido: barra e troca terminam juntas.
                const ehAtiva = i === pilula;
                return (
                  <button
                    key={destaque.anilist_id ?? destaque.titulo_romaji}
                    type="button"
                    onClick={(evento) => {
                      setIndice(i);
                      desfocarSePonteiro(evento);
                    }}
                    aria-label={`Ir para o destaque ${i + 1}`}
                    aria-current={ehAtiva ? 'true' : undefined}
                    className="group/dot flex h-6 w-8 cursor-pointer items-center justify-center rounded-full outline-none"
                  >
                    <span
                      aria-hidden="true"
                      // Sem fundo atrás: a leitura sobre arte clara
                      // vem de uma sombra escura em camadas, a mesma ideia da tag do Top 10.
                      className={`relative block h-2 overflow-hidden rounded-full bg-white/50 shadow-[0_1px_10px_rgb(0_0_0/0.2),0_2px_10px_rgb(0_0_0/0.2)] transition-all duration-300 ease-out motion-reduce:transition-none ${
                        ehAtiva ? 'w-8' : 'w-2 group-hover/dot:bg-white/80'
                      }`}
                    >
                      {ehAtiva && (
                        <span
                          key={`${pilula}-${movimentoReduzido}`}
                          style={{ animationDuration: `${INTERVALO_MS}ms` }}
                          className={`absolute inset-y-0 left-0 block w-full origin-left rounded-full bg-neon ${
                            movimentoReduzido ? '' : 'animate-[preencher-progresso-dot_linear_forwards]'
                          } ${emPausa ? '[animation-play-state:paused]' : ''}`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
      {/* Folga de rolagem: enquanto ela passa, o hero fica fixo e a gosma o engole. */}
      {saidaPorScroll && (
        <div ref={folgaRef} aria-hidden="true" style={{ height: `${FOLGA_DA_SAIDA_SVH}svh` }} />
      )}
    </div>
  );
}
