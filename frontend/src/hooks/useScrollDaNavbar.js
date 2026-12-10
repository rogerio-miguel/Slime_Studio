import { useEffect, useRef, useState } from 'react';

// Fundo da navbar: 420px de scroll até ficar opaco. Curto demais (140px) lia
// como brusco perto do hero da Início; o smoothstep desacelera os dois extremos,
// onde o olho nota mais a mudança de contraste (alpha linear parecia abrupto
// nos dois sentidos).
const LIMIAR_FUNDO_PX = 420;
// Logo e ilha são binários (um limiar + transição CSS), não acompanham o pixel.
const LIMIAR_LOGO_PX = 24;
// ~ distância de `pt-24` do <main> da Galeria até o topo: a fileira original já
// sumiu, a ilha pode abrir.
const LIMIAR_ILHA_PX = 96;

const suavizar = (t) => t * t * (3 - 2 * t);
const faixa = (valor, de, ate) => Math.min(1, Math.max(0, (valor - de) / (ate - de)));

// A Início avisa por este evento, a cada quadro, quanto da saída por scroll do hero já
// aconteceu (`detail.saida`, 0..1, e `detail.folgaPx`, quanto de rolagem a saída ocupa;
// `saida: null` quando o hero sai de cena). Com o hero ativo a navbar segue a GOSMA, não
// os pixels de rolagem: a logo recolhe quando ela alcança o topo e a ilha abre quando a
// seção já está revelada. O fundo NÃO escurece junto: a própria gosma já deixa preto, por
// partes, o que ela cobriu atrás da navbar (transparente). Só depois da saída, com as
// seções rolando por baixo, a navbar ganha fundo sólido — `FUNDO_ESPESSURA_PX` de rolagem.
export const EVENTO_SAIDA_DO_HERO = 'saida-do-hero';
export const FUNDO_ESPESSURA_PX = 120;
const LOGO_COLAPSA_NA_SAIDA = 0.75;
const ILHA_ATIVA_NA_SAIDA = 0.9;

export const ESTILO_FUNDO_INICIAL_TRANSPARENTE = { backgroundColor: 'rgba(0, 0, 0, 0)' };

// Estado de scroll da navbar. O fundo é gravado direto no DOM via `navRef`, fora
// do ciclo de render: um `useState` por frame de scroll re-renderizava a navbar
// a ~60fps enquanto a transição CSS da cápsula (layout, não compositor) rodava,
// e a abertura por scroll saía mais truncada do que a aberta por mensagem.
// `logoColapsada`/`ilhaAtiva` são booleanos que só mudam ao cruzar o limiar, então
// ficam em `useState` sem custo. `rAF` agrupa os eventos de scroll em lote.
export function useScrollDaNavbar(transparente) {
  const navRef = useRef(null);
  const [logoColapsada, setLogoColapsada] = useState(false);
  const [ilhaAtiva, setIlhaAtiva] = useState(false);

  useEffect(() => {
    if (!transparente) return undefined;
    let quadroPendente = false;
    let saidaDoHero = null;
    let folgaPx = 0;
    const atualizar = () => {
      const comHero = saidaDoHero != null;
      const t = comHero
        ? faixa(window.scrollY - folgaPx, 0, FUNDO_ESPESSURA_PX)
        : Math.min(window.scrollY / LIMIAR_FUNDO_PX, 1);
      if (navRef.current) {
        navRef.current.style.backgroundColor = `rgba(0, 0, 0, ${suavizar(t)})`;
      }
      setLogoColapsada(comHero ? saidaDoHero > LOGO_COLAPSA_NA_SAIDA : window.scrollY > LIMIAR_LOGO_PX);
      setIlhaAtiva(comHero ? saidaDoHero > ILHA_ATIVA_NA_SAIDA : window.scrollY > LIMIAR_ILHA_PX);
      quadroPendente = false;
    };
    const aoMudarSaidaDoHero = (evento) => {
      saidaDoHero = evento.detail.saida;
      folgaPx = evento.detail.folgaPx ?? 0;
      atualizar();
    };
    const aoRolar = () => {
      if (quadroPendente) return;
      quadroPendente = true;
      requestAnimationFrame(atualizar);
    };
    atualizar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    window.addEventListener(EVENTO_SAIDA_DO_HERO, aoMudarSaidaDoHero);
    return () => {
      window.removeEventListener('scroll', aoRolar);
      window.removeEventListener(EVENTO_SAIDA_DO_HERO, aoMudarSaidaDoHero);
    };
  }, [transparente]);

  return { navRef, logoColapsada, ilhaAtiva };
}
