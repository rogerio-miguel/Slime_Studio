import { traduzirGenero } from './generos.js';

// Gêneros da linha de apoio dos cards da Home (Top 10, "Próximas estreias", resultados
// da busca), no padrão de "Acabou de sair": até 3, traduzidos, separados por vírgula
// como no hero; cada um é uma unidade só (`whitespace-nowrap`), então "Slice of Life"
// não quebra no meio. Nada renderizado sem gêneros.
export default function GenerosDoApoio({ generos }) {
  const nomes = (generos ?? []).slice(0, 3).map(traduzirGenero);
  if (nomes.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-x-1.5">
      {nomes.map((nome, i) => (
        <span key={nome} className="whitespace-nowrap">
          {i < nomes.length - 1 ? `${nome},` : nome}
        </span>
      ))}
    </span>
  );
}
