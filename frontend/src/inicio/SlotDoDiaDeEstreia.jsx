const fmtDiaDaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });
const fmtDiaEMes = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const MS_POR_DIA = 86_400_000;

// Dias de hoje até o dia LOCAL de `data` (meia-noite a meia-noite, não 24h) —
// espelho de `diasAtras` em `ListaDeLancamentos.jsx`, só que olhando pra frente.
function diasAte(data) {
  const inicioHoje = new Date();
  inicioHoje.setHours(0, 0, 0, 0);
  const inicioDoDia = new Date(data);
  inicioDoDia.setHours(0, 0, 0, 0);
  return Math.round((inicioDoDia - inicioHoje) / MS_POR_DIA);
}

// Mesmo rótulo de `rotuloDoDia` em `ListaDeLancamentos.jsx`: "Hoje", "Amanhã",
// dia da semana na próxima semana, "12 out" além disso.
function rotuloDoDia(data, dias) {
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  if (dias < 7) return fmtDiaDaSemana.format(data);
  return fmtDiaEMes.format(data).replace('.', '');
}

// Envolve um card de "Próximas estreias" com a marca do dia ACIMA dele, no
// mesmo modelo do cabeçalho de dia de "Acabou de sair" (`ListaDeLancamentos.jsx`):
// rótulo do dia em destaque ("Hoje", "Amanhã", dia da semana ou "12 out"), ao
// lado a data (só na próxima semana) e a contagem de estreias do dia, e embaixo a
// barra curta (neon em "Hoje"). Os cards continuam slots iguais da `FileiraDeCards`
// (setas e bolinhas seguem certas); o agrupamento por dia é só visual: o cabeçalho
// aparece no `primeiro` card do dia e os demais deixam o mesmo espaço vazio, pra
// todos os pôsteres alinharem. `data: null` = sem data definida ("A confirmar").
// `singular`/`plural` nomeiam o que se conta (estreias; na Galeria, em "Em
// lançamento", episódios).
export default function SlotDoDiaDeEstreia({
  data,
  total,
  primeiro,
  singular = 'estreia',
  plural = 'estreias',
  children,
}) {
  const dias = data ? diasAte(data) : null;
  const hoje = dias != null && dias <= 0;
  const contagem = `${total} ${total === 1 ? singular : plural}`;
  return (
    <div>
      <div className="flex h-6 items-end">
        {primeiro && (
          <h3 className="flex items-baseline gap-3 whitespace-nowrap">
            {/* `capitalize` só no dia da semana: na data ("12 de out") viraria "12 De Out". */}
            <span
              className={`text-2xl font-extrabold leading-none text-white ${
                dias != null && dias >= 7 ? '' : 'capitalize'
              }`}
            >
              {data ? rotuloDoDia(data, dias) : 'A confirmar'}
            </span>
            <span className="text-sm font-bold text-ink-muted">
              {dias != null && dias >= 1 && dias < 7 && `${fmtDiaEMes.format(data).replace('.', '')} · `}
              {contagem}
            </span>
          </h3>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`mb-4 mt-3 block h-1 w-10 rounded-full ${
          !primeiro ? 'bg-transparent' : hoje ? 'bg-neon' : 'bg-white/25'
        }`}
      />
      {children}
    </div>
  );
}
