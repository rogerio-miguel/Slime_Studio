// Ruído e curvas em JS, idênticos aos do GLSL (animacoes/comum.js): o texto em DOM recalcula as
// máscaras das animações com a mesma conta do shader. O hash é o de Hoskins, sem `sin`, porque
// `sin` de 32 bits na GPU e de 64 bits aqui divergiriam: mexeu num lado, mexa no outro.
export const fract = (x) => x - Math.floor(x);

export function hash(x, y) {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

export const mistura = (a, b, t) => a + (b - a) * t;

export function ruido(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return mistura(
    mistura(hash(ix, iy), hash(ix + 1, iy), ux),
    mistura(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux),
    uy,
  );
}

export function fbm(x, y) {
  let soma = 0;
  let amplitude = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i += 1) {
    soma += amplitude * ruido(px, py);
    px = px * 2.03 + 11.7;
    py = py * 2.03 + 11.7;
    amplitude *= 0.5;
  }
  return soma;
}

export function suavePasso(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
