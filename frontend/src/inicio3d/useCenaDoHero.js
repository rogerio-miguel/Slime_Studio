import { useEffect, useRef, useState } from 'react';
import { CenaDoHero } from './CenaDoHero.js';

// Ciclo de vida da cena WebGL (CenaDoHero) num <canvas>, comum ao hero da Início
// (HeroImersivo.jsx) e ao da página do anime (HeroDoAnime.jsx): cria a cena, acompanha o
// tamanho do canvas, para o laço de desenho quando ele sai da tela e destrói tudo ao
// desmontar. `semWebgl`: o navegador não tem WebGL — quem usa cai num <img> estático.
// `naTela`: o canvas está visível (a Início pausa o auto-avanço quando não está).
// Configuração que depende do uso (saída por scroll, destaques) fica com quem chama, em
// efeitos declarados DEPOIS desta chamada: a cena já existe quando eles rodam.
export function useCenaDoHero(canvasRef, movimentoReduzido, fadeDaBase = 0) {
  const cenaRef = useRef(null);
  const [semWebgl, setSemWebgl] = useState(false);
  const [naTela, setNaTela] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    let cena;
    try {
      cena = new CenaDoHero(canvas, { estatico: movimentoReduzido, fadeDaBase });
    } catch (erro) {
      console.warn('WebGL indisponível — hero em modo estático.', erro);
      setSemWebgl(true);
      return undefined;
    }
    cenaRef.current = cena;
    const observadorDeTamanho = new ResizeObserver(() => cena.redimensionar());
    observadorDeTamanho.observe(canvas);
    // Fora da tela o laço de desenho para: o hero é só o topo da página.
    const observadorDeVisibilidade = new IntersectionObserver(([entrada]) => {
      cena.definirVisivel(entrada.isIntersecting);
      setNaTela(entrada.isIntersecting);
    });
    observadorDeVisibilidade.observe(canvas);
    return () => {
      observadorDeTamanho.disconnect();
      observadorDeVisibilidade.disconnect();
      cena.destruir();
      cenaRef.current = null;
    };
  }, [canvasRef, movimentoReduzido, fadeDaBase]);

  return { cenaRef, semWebgl, naTela };
}
