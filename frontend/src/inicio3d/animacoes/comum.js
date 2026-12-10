// GLSL comum às animações do hero (animacoes/*.js): cabeçalho, uniformes, ruído, enquadramento
// da arte e amostragem. Cada animação traz só o que é dela (funções próprias e o main).
// Os uniformes que uma animação não usa ficam sem efeito.

// Dissolução da base no preto da página (a Início e a página do anime ligam; `escala` 0 desliga).
// `v` é 0 na base e 1 no topo. A curva é uma gaussiana (preto total na base, cauda longa e
// suave pra cima): ao contrário de um degradê com fim definido, ela não tem um ponto onde o
// escurecimento "começa", e é esse ponto que o olho enxerga como uma borda. `escala` é a
// distância (fração da altura) em que sobra ~37% do preto; a ~2x ela já é imperceptível.
// Feita aqui, e não em CSS sobre o canvas, pra acontecer ANTES da quantização de 8 bits e
// escalar o grão junto: degradê CSS sobre arte escura forma degraus, e o grão do shader
// funciona como dithering.
export const FADE_DA_BASE = /* glsl */ `
float fadeDaBase(float v, float escala) {
  float x = v / max(escala, 0.0001);
  return escala > 0.0 ? exp(-x * x) : 0.0;
}
`;

export const GLSL_COMUM = /* glsl */ `
precision highp float;
varying vec2 vUv;
${FADE_DA_BASE}

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uProgresso;   // 0 = só A, 1 = só B (linear ou suavizado, conforme a animação)
uniform float uTempo;
uniform float uEntrada;     // 0..1, fade/zoom de entrada do primeiro destaque
uniform float uSaida;       // 0..1, quanto o scroll já "consumiu" o hero (a animação de saída decide o visual)
uniform vec2  uPonteiro;    // -1..1, já suavizado
uniform float uAspectoTela;
uniform float uAspectoA;
uniform float uAspectoB;
uniform float uDesfoqueA;   // 1 = textura é pôster retrato: vira fundo desfocado
uniform float uDesfoqueB;
uniform vec3  uCorA;
uniform vec3  uCorB;
uniform vec3  uNeon;
uniform float uFadeBase;    // altura (0..1) da dissolução da base no preto; 0 = desligada
uniform vec2  uPixel;       // 1 / tamanho do buffer em pixels

// Hash sem sin(): o texto em DOM recalcula esta máscara em JS (máscaras em JS deste arquivo) e um
// sin() de 32 bits na GPU não bateria com o de 64 bits da CPU. Manter os dois iguais.
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float grao(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * ruido(p);
    p = p * 2.03 + 11.7;
    a *= 0.5;
  }
  return v;
}

// object-fit: cover centralizado, com zoom e deslocamento de parallax (fundo desfocado).
vec2 cobrir(vec2 uv, float aspectoImagem, float zoom, vec2 deslocamento) {
  vec2 escala = uAspectoTela > aspectoImagem
    ? vec2(1.0, aspectoImagem / uAspectoTela)
    : vec2(uAspectoTela / aspectoImagem, 1.0);
  return (uv - 0.5) * escala / zoom + 0.5 + deslocamento;
}

// A arte como no carrossel antigo: um retângulo de largura total e altura
// max(hero, 16:9 da largura), ancorado no topo, com a imagem em cover e ancorada no
// canto superior direito (object-position: 100% 0%). Em tela mais larga que 16:9 a
// arte passa da altura do hero e só a parte de cima aparece.
vec2 cobrirComoNoCarrossel(vec2 uv, float aspectoImagem, float zoom, vec2 deslocamento) {
  float aspectoArte = min(uAspectoTela, 16.0 / 9.0);
  float fracaoVisivel = aspectoArte / uAspectoTela;
  vec2 p = (uv - 0.5) / zoom + 0.5 + deslocamento;
  vec2 arte = vec2(p.x, 1.0 - (1.0 - p.y) * fracaoVisivel);
  vec2 escala = aspectoArte > aspectoImagem
    ? vec2(1.0, aspectoImagem / aspectoArte)
    : vec2(aspectoArte / aspectoImagem, 1.0);
  return arte * escala + (1.0 - escala);
}

// uv é a posição de onde ler (pode vir em blocos); uvOriginal a da tela, só pra derivar o
// mipmap: com o uv em blocos a derivada pula na borda de cada bloco e o mipmap automático
// desenharia ali uma linha borrada, então o gradiente vem do uv original (textureGrad).
vec3 amostrar(sampler2D tex, vec2 uv, vec2 uvOriginal, float aspecto, float desfoque, vec3 cor, float zoom, vec2 desloc, float aberracao) {
  if (desfoque > 0.5) {
    // Pôster retrato esticado e borrado por 8 amostras: serve de névoa colorida
    // atrás do texto, sem baixar outra imagem.
    vec2 p = cobrir(uv, aspecto, zoom, desloc * 0.5);
    vec2 pOriginal = cobrir(uvOriginal, aspecto, zoom, desloc * 0.5);
    vec2 gx = dFdx(pOriginal);
    vec2 gy = dFdy(pOriginal);
    vec3 soma = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.7853981;
      soma += textureGrad(tex, p + vec2(cos(ang), sin(ang)) * 0.07, gx, gy).rgb;
    }
    return mix(cor * 0.5, soma / 8.0, 0.75) * 0.7;
  }
  vec2 p = cobrirComoNoCarrossel(uv, aspecto, zoom, desloc);
  vec2 pOriginal = cobrirComoNoCarrossel(uvOriginal, aspecto, zoom, desloc);
  vec2 gx = dFdx(pOriginal);
  vec2 gy = dFdy(pOriginal);
  vec2 dir = (uv - 0.5) * aberracao;
  return vec3(
    textureGrad(tex, p + dir, gx, gy).r,
    textureGrad(tex, p, gx, gy).g,
    textureGrad(tex, p - dir, gx, gy).b
  );
}

float luminancia(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

`;
