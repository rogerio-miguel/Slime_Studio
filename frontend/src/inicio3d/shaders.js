// GLSL da cena do hero (inicio3d/CenaDoHero.js). Texturas ficam sem conversão de
// espaço de cor (NoColorSpace) e o resultado sai cru: o canvas já é sRGB, então
// nada aqui passa por `colorspace_fragment`.

// Plano de fundo em tela cheia: banner do destaque atual com parallax, troca entre dois
// destaques por crossfade e saída por scroll em que a arte vira página de mangá (papel branco,
// contornos pretos, sombras em hachura) e a tinta inunda a tela até o preto da página,
// aberração cromática leve e grão.
export const VERTICE_FUNDO = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Dissolução da base no preto da página (só a página do anime liga; `escala` 0 desliga).
// `v` é 0 na base e 1 no topo. A curva é uma gaussiana (preto total na base, cauda longa e
// suave pra cima): ao contrário de um degradê com fim definido, ela não tem um ponto onde o
// escurecimento "começa", e é esse ponto que o olho enxerga como uma borda. `escala` é a
// distância (fração da altura) em que sobra ~37% do preto; a ~2x ela já é imperceptível.
// Feita aqui, e não em CSS sobre o canvas, pra acontecer ANTES da quantização de 8 bits e
// escalar o grão junto: degradê CSS sobre arte escura forma degraus, e o grão do shader
// funciona como dithering.
const FADE_DA_BASE = /* glsl */ `
float fadeDaBase(float v, float escala) {
  float x = v / max(escala, 0.0001);
  return escala > 0.0 ? exp(-x * x) : 0.0;
}
`;

export const FRAGMENTO_FUNDO = /* glsl */ `
precision highp float;
varying vec2 vUv;
${FADE_DA_BASE}

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uProgresso;   // 0 = só A, 1 = só B (crossfade)
uniform float uTempo;
uniform float uEntrada;     // 0..1, fade/zoom de entrada do primeiro destaque
uniform float uSaida;       // 0..1, quanto o scroll já virou o hero em mangá e o inundou de tinta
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

float grao(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

vec3 amostrar(sampler2D tex, vec2 uv, float aspecto, float desfoque, vec3 cor, float zoom, vec2 desloc, float aberracao) {
  if (desfoque > 0.5) {
    // Pôster retrato esticado e borrado por 8 amostras: serve de névoa colorida
    // atrás do texto, sem baixar outra imagem.
    vec2 p = cobrir(uv, aspecto, zoom, desloc * 0.5);
    vec3 soma = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.7853981;
      soma += texture2D(tex, p + vec2(cos(ang), sin(ang)) * 0.07).rgb;
    }
    return mix(cor * 0.5, soma / 8.0, 0.75) * 0.7;
  }
  vec2 p = cobrirComoNoCarrossel(uv, aspecto, zoom, desloc);
  vec2 dir = (uv - 0.5) * aberracao;
  return vec3(
    texture2D(tex, p + dir).r,
    texture2D(tex, p).g,
    texture2D(tex, p - dir).b
  );
}

float luminancia(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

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
  // pela mesma curva (mascaraDaTroca em mascaraDaTroca.js).
  float mascaraB = uProgresso;

  float zoom = 1.07 - 0.07 * uEntrada + 0.06 * s;
  vec2 desloc = uPonteiro * vec2(-0.012, 0.008);
  float aberracao = 0.004 * length(uPonteiro);

  vec3 a = amostrar(uTexA, uv, uAspectoA, uDesfoqueA, uCorA, zoom, desloc, aberracao);
  vec3 b = amostrar(uTexB, uv, uAspectoB, uDesfoqueB, uCorB, zoom, desloc, aberracao);
  vec3 cor = mix(a, b, mascaraB);

  // Saída por scroll: a arte vira página de mangá (papel branco, contorno preto, sombras
  // em hachura diagonal) e a tinta vai engrossando, de baixo pra cima, até a tela ficar
  // preta como a página. O texto em DOM acompanha pela inundação (mascaraDaTroca.js).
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

// Capa do destaque como cartão 3D de verdade: cantos arredondados por SDF, brilho
// especular que segue o ponteiro, borda de luz e escurecimento quando de lado.
export const VERTICE_CARTAO = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const FRAGMENTO_CARTAO = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vNormal;
${FADE_DA_BASE}
uniform sampler2D uCapa;
uniform vec2  uPonteiro;
uniform float uOpacidade;
uniform float uAspecto;   // largura / altura do cartão
uniform vec3  uNeon;
uniform float uFadeBase;
uniform vec2  uResolucao; // tamanho do canvas em pixels do buffer (pra achar a altura na tela)

float caixaArredondada(vec2 p, vec2 meia, float raio) {
  vec2 q = abs(p) - meia + raio;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - raio;
}

void main() {
  vec2 uv = vUv;
  // O verso mostraria a capa espelhada; desespelha pra a volta do giro ficar certa.
  if (!gl_FrontFacing) uv.x = 1.0 - uv.x;

  vec2 p = (uv - 0.5) * vec2(uAspecto, 1.0);
  float d = caixaArredondada(p, vec2(uAspecto, 1.0) * 0.5, 0.06);
  float forma = 1.0 - smoothstep(-0.004, 0.004, d);
  if (forma < 0.01) discard;

  vec3 cor = texture2D(uCapa, uv).rgb;

  vec2 foco = 0.5 + uPonteiro * 0.5;
  float brilho = exp(-pow(distance(uv, foco) * 2.4, 2.0));
  cor += vec3(1.0) * brilho * 0.22;

  float luz = 0.55 + 0.45 * abs(vNormal.z);
  cor *= luz;

  float aro = smoothstep(-0.012, 0.0, d) * (1.0 - smoothstep(0.0, 0.004, d));
  cor = mix(cor, vec3(1.0), aro * 0.35);
  cor += uNeon * smoothstep(-0.05, 0.0, d) * 0.08;

  float sombra = fadeDaBase(gl_FragCoord.y / uResolucao.y, uFadeBase);
  gl_FragColor = vec4(cor, forma * uOpacidade * (1.0 - sombra));
}
`;

// Halo suave e colorido atrás do cartão.
export const FRAGMENTO_HALO = /* glsl */ `
precision highp float;
varying vec2 vUv;
${FADE_DA_BASE}
uniform vec3 uCor;
uniform float uOpacidade;
uniform float uFadeBase;
uniform vec2 uResolucao;
void main() {
  float d = distance(vUv, vec2(0.5)) * 2.0;
  float a = pow(max(1.0 - d, 0.0), 2.2) * 0.65 * uOpacidade;
  a *= 1.0 - fadeDaBase(gl_FragCoord.y / uResolucao.y, uFadeBase);
  gl_FragColor = vec4(uCor, a);
}
`;
