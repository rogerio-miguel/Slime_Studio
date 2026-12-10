// GLSL da cena do hero (inicio3d/CenaDoHero.js). Texturas ficam sem conversão de
// espaço de cor (NoColorSpace) e o resultado sai cru: o canvas já é sRGB, então
// nada aqui passa por `colorspace_fragment`.

import { ANIMACAO } from './animacoes/index.js';
import { FADE_DA_BASE, GLSL_COMUM } from './animacoes/comum.js';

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

// O fundo é montado de duas partes: o GLSL comum e a animação escolhida (animacoes/index.js).
export const FRAGMENTO_FUNDO = `${GLSL_COMUM}
${ANIMACAO.glsl}`;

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
