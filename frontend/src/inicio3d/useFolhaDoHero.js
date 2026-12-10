import { useCallback, useRef } from 'react';
import { mascaraDaSaida } from './animacoes/index.js';

// Sem `animation-timeline` (Firefox) a folha é empurrada por JS — com um quadro de
// atraso em relação à rolagem, então treme um pouco; é só o plano B.
const SUPORTA_LINHA_DO_TEMPO =
  typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()');
// A peça aparece um pouco DEPOIS de a borda da gosma passar por ela, não junto.
const ATRASO_DA_REVELACAO = 0.06;
const MARGEM_ABAIXO_DA_TELA_PX = 80;
const TOPO_DA_PECA_PX = 12;
const LIMITE_PARA_CLICAR = 0.95;

// Peças da folha que a gosma revela uma a uma: cada `li` (cards) e cada bloco sem `li`
// dentro (título, descrição, bolinhas, o Top 10 inteiro). Botões soltos ficam de fora
// (as setas das fileiras já têm opacidade própria).
function coletarPecas(raiz, pecas = []) {
  for (const filho of raiz.children) {
    if (filho.tagName === 'BUTTON' || filho.offsetHeight === 0) continue;
    if (filho.tagName === 'LI') pecas.push(filho);
    else if (filho.querySelector('li')) coletarPecas(filho, pecas);
    else pecas.push(filho);
  }
  return pecas;
}

// Dá vida à "folha" do hero (ver folgaDoHero.js): `aoSaida` é chamado pelo HeroImersivo a
// cada quadro da rolagem com o estado da gosma, e a folha reage — fica inativa (sem
// cliques por baixo do hero) até a gosma passar da metade, e suas peças aparecem pela
// mesma máscara que come a arte.
export function useFolhaDoHero() {
  const folhaRef = useRef(null);
  const pecasRef = useRef([]);
  const ultimoEstadoRef = useRef(null);
  const observadorRef = useRef(null);

  const aoSaida = useCallback((estadoDaSaida) => {
    ultimoEstadoRef.current = estadoDaSaida;
    const { saida, tempo, caixa, folgaPx } = estadoDaSaida;
    const folha = folhaRef.current;
    if (!folha) return;
    folha.setAttribute('data-pronta', '');
    folha.toggleAttribute('data-ativa', saida > 0.5);
    if (!SUPORTA_LINHA_DO_TEMPO) folha.style.transform = `translateY(${saida * folgaPx}px)`;

    if (saida >= 1) {
      pecasRef.current.forEach((el) => {
        el.style.opacity = '';
        el.removeAttribute('data-bloqueado');
      });
      pecasRef.current = [];
      return;
    }
    const pecas = coletarPecas(folha);
    const estado = {
      saida: Math.max(0, saida - ATRASO_DA_REVELACAO * (1 - saida)),
      tempo,
      aspecto: caixa.width / caixa.height,
    };
    // Lê todas as posições antes de escrever: uma só passada de layout.
    const medidas = pecas.map((el) => {
      const c = el.getBoundingClientRect();
      return {
        el,
        u: (c.left + c.width / 2 - caixa.left) / caixa.width,
        // Pelo TOPO da peça, não pelo centro: a gosma sobe de baixo, então o topo é a
        // última parte a ser coberta — a peça só aparece quando a gosma já a engoliu inteira.
        v: 1 - (c.top + TOPO_DA_PECA_PX - caixa.top) / caixa.height,
        foraDaTela: c.top > window.innerHeight + MARGEM_ABAIXO_DA_TELA_PX,
      };
    });
    medidas.forEach(({ el, u, v, foraDaTela }) => {
      const visibilidade = foraDaTela ? 1 : 1 - mascaraDaSaida(u, v, estado);
      el.style.opacity = foraDaTela ? '' : String(visibilidade);
      // Peça ainda sumindo/aparecendo não recebe clique: senão dava pra apertar um card
      // que a gosma ainda não revelou (ver `[data-bloqueado]` em index.css).
      el.toggleAttribute('data-bloqueado', visibilidade < LIMITE_PARA_CLICAR);
    });
    pecasRef.current = pecas;
  }, []);

  // `aoSaida` só roda quando a gosma anda; peça que entra na folha depois (fileira cujos
  // dados chegam com o hero parado no topo, ex.: "Continue de onde parou" ao voltar pra
  // Início) nasceria sem máscara e apareceria por cima do hero. Reaplica o último estado
  // sempre que a folha ganha ou perde nós. Só `childList`: o próprio `aoSaida` escreve
  // atributos, observá-los faria um laço.
  const folhaRefDeCallback = useCallback(
    (elemento) => {
      observadorRef.current?.disconnect();
      observadorRef.current = null;
      folhaRef.current = elemento;
      if (!elemento) return;
      // Direto no callback (microtarefa, antes da pintura): num rAF a peça nova piscaria
      // um quadro sem máscara.
      const observador = new MutationObserver(() => {
        const estado = ultimoEstadoRef.current;
        if (estado && elemento.classList.contains('folha-fixa')) aoSaida(estado);
      });
      observador.observe(elemento, { childList: true, subtree: true });
      observadorRef.current = observador;
    },
    [aoSaida],
  );

  return { folhaRef: folhaRefDeCallback, aoSaida };
}
