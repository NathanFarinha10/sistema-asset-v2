/**
 * Devolve a data de "hoje" no fuso de negócio America/Sao_Paulo, no formato
 * `YYYY-MM-DD`. O banco externo `dashboard` opera nesse fuso, então "hoje" deve
 * ser o dia do calendário em São Paulo — e não o dia UTC do servidor, que pode
 * estar adiantado nas horas próximas à meia-noite.
 *
 * Usa o `Intl.DateTimeFormat` com o locale `en-CA`, cujo formato de data curta já
 * é `YYYY-MM-DD`, evitando qualquer dependência de biblioteca de datas.
 */
export const todayInSaoPaulo = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
