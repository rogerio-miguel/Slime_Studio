import { suavePasso } from './ruido.js';

// Saída por scroll em mangá: a arte perde a cor e vira página de mangá (papel branco, contorno
// preto, sombras em hachura diagonal) e a tinta vai engrossando, de baixo pra cima, até a tela
// ficar preta como a página. A troca de destaques é um crossfade (o do carrossel antigo).
const glsl = /* glsl */ `
// Contornos da arte (diferença em cruz da luminância, passo d em uv): viram a tinta de
// nanquim do mangá. O corpo só roda sob condição de uniforms, senão o mipmap automático
// quebraria na fronteira do ramo.
float contornosDaArte(sampler2D tex, vec2 uv, float aspecto, float zoom, vec2 desloc, vec2 d) {
  float esq = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv - vec2(d.x, 0.0), aspecto, zoom, desloc)).rgb);
  float dir = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv + vec2(d.x, 0.0), aspecto, zoom, desloc)).rgb);
  float cima = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv + vec2(0.0, d.y), aspecto, zoom, desloc)).rgb);
  float baixo = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv - vec2(0.0, d.y), aspecto, zoom, desloc)).rgb);
  return smoothstep(0.05, 0.22, length(vec2(dir - esq, cima - baixo)));
}

// Faixa de hachura preta: t em 0..1 ao longo do período, w a largura (0..1) da parte preta.
float hachura(float t, float w) {
  return 1.0 - smoothstep(w - 0.06, w, t);
}

void main() {
  vec2 uv = vUv;
  float s = uSaida;
  // uv por pixel da tela: dá o passo dos contornos e as coordenadas em pixels das hachuras
  // sem precisar saber a resolução.
  vec2 porPixel = vec2(abs(dFdx(uv.x)), abs(dFdy(uv.y)));

  // Troca de destaque: crossfade simples, o mesmo do carrossel antes do hero WebGL
  // (opacity em ease-in-out; o easing já vem em uProgresso). O texto em DOM acompanha
  // pela mesma curva (as máscaras em JS deste arquivo).
  float mascaraB = uProgresso;

  float zoom = 1.07 - 0.07 * uEntrada + 0.06 * s;
  vec2 desloc = uPonteiro * vec2(-0.012, 0.008);
  float aberracao = 0.004 * length(uPonteiro);

  vec3 a = amostrar(uTexA, uv, uv, uAspectoA, uDesfoqueA, uCorA, zoom, desloc, aberracao);
  vec3 b = amostrar(uTexB, uv, uv, uAspectoB, uDesfoqueB, uCorB, zoom, desloc, aberracao);
  vec3 cor = mix(a, b, mascaraB);

  // Saída por scroll: a arte vira página de mangá (papel branco, contorno preto, sombras
  // em hachura diagonal) e a tinta vai engrossando, de baixo pra cima, até a tela ficar
  // preta como a página. O texto em DOM acompanha pela inundação (máscaras em JS deste arquivo).
  float mangaVisivel = smoothstep(0.0, 0.3, s);
  if (s > 0.001) {
    float traco = 0.0;
    if (uDesfoqueA < 0.5) traco = contornosDaArte(uTexA, uv, uAspectoA, zoom, desloc, porPixel * 1.5);
    if (uProgresso > 0.001) {
      float tracoB = 0.0;
      if (uDesfoqueB < 0.5) tracoB = contornosDaArte(uTexB, uv, uAspectoB, zoom, desloc, porPixel * 1.5);
      traco = mix(traco, tracoB, mascaraB);
    }

    // Quanto da tinta já inundou aqui (0..1): sobe de baixo pra cima, com uma ondulação larga.
    float altura = uv.y + 0.05 * sin(uv.x * uAspectoTela * 6.0 + 1.3);
    float inundacao = clamp((s - 0.30 - 0.30 * altura) / 0.35, 0.0, 1.0);

    // Tom da arte, com mais contraste, e a tinta comendo ele conforme inunda.
    float tinta = smoothstep(0.06, 0.92, luminancia(cor)) * (1.0 - inundacao) * (1.0 - inundacao);
    vec2 pixels = uv / porPixel;
    float periodo = 7.0;
    float preto1 = hachura(fract((pixels.x + pixels.y) / periodo), 1.0 - smoothstep(0.05, 0.75, tinta));
    float preto2 = hachura(fract((pixels.x - pixels.y) / periodo), 1.0 - smoothstep(0.0, 0.3, tinta));
    float solido = 1.0 - smoothstep(0.02, 0.1, tinta);
    float preto = max(max(preto1, preto2), max(solido, clamp(traco * 1.3, 0.0, 1.0)));

    // Papel levemente quente; a tinta é preto puro, igual ao fundo da página.
    cor = mix(cor, vec3(0.97, 0.965, 0.95) * (1.0 - preto), mangaVisivel);
  }

  // Grão fino, sem vinheta (pedido do usuário); o escurecimento atrás do texto é CSS (HeroImersivo).
  // No mangá o papel fica limpo, sem grão.
  cor +=(grao(uv * 900.0 + fract(uTempo)) - 0.5) * 0.035 * (1.0 - mangaVisivel);
  // Depois do grão: na base o preto é exato (igual ao da página), sem ruído sobrando.
  cor *= 1.0 - fadeDaBase(uv.y, uFadeBase);

  gl_FragColor = vec4(cor * uEntrada, 1.0);
}
`;

// Troca de destaque: crossfade, sem dependência da posição (o carrossel antes do hero WebGL
// fazia o mesmo com opacity). `progresso` é o `uProgresso` já suavizado; devolve 1 quando
// a arte NOVA já tomou o lugar e 0 enquanto é a antiga. `u`/`v` ficam na assinatura pra
// HeroImersivo chamar igual à da saída.
const mascaraDaTroca = (_u, _v, { progresso }) => progresso;

// Quanto a tinta já inundou o ponto (0..1): sobe de baixo pra cima (v cresce pra CIMA, como o
// `vUv` do shader), com uma ondulação larga. Mesma conta do `inundacao` do shader.
function inundacao(u, v, saida, aspecto) {
  const altura = v + 0.05 * Math.sin(u * aspecto * 6 + 1.3);
  return Math.min(1, Math.max(0, (saida - 0.3 - 0.3 * altura) / 0.35));
}

// Folha da página: 1 onde a arte ainda está à mostra, 0 onde já é tinta preta (a folha só
// aparece quando o ponto está preto de verdade).
const mascaraDaSaida = (u, v, { saida, aspecto }) => 1 - suavePasso(0.6, 0.95, inundacao(u, v, saida, aspecto));

// Texto do hero: branco sobre a arte, então some enquanto o papel clareia (começa pelo
// topo), antes de a tinta chegar.
function mascaraDoTextoNaSaida(_u, v, { saida }) {
  const inicio = 0.02 + 0.1 * v;
  return 1 - suavePasso(inicio, inicio + 0.15, saida);
}

export const manga = {
  glsl,
  saidaPorScroll: true,
  duracaoDaTrocaS: 0.7,
  progressoLinear: false,
  // Sobre o papel do mangá o escurecimento do hero (CSS) viraria uma mancha cinza.
  escurecimentoSomeNaSaida: true,
  mascaraDaTroca,
  mascaraDaSaida,
  mascaraDoTextoNaSaida,
};
