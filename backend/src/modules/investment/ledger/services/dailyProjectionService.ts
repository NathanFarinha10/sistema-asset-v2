import { entriesOf } from '../repositories/ledgerRepository';
import * as repository from '../repositories/valuationRepository';
import type { Book, PriceQuote } from '../types/ledger.types';
import { advanceBook, DAILY_PROJECTION_VERSION } from '../utils/dailyProjection';
import { valueBook } from '../utils/positionEngine';
import { choosePrices } from '../utils/pricing';

export async function projectDailyPortfolio(input: {
  classId: string;
  base: Book;
  knownAtBase: Date;
  basePrices: ReadonlyMap<string, PriceQuote>;
  date: string;
  now: Date;
  /** PU do XML do próprio dia, por instrumento: só vale para ativo de bolsa. */
  xmlDayPrices?: ReadonlyMap<string, number>;
}) {
  const entries = await entriesOf(input.classId);
  const book = advanceBook(input.base, entries, input.knownAtBase, input.date, input.now);
  const ids = [...book.holdings.keys()];
  const dayPrices = input.xmlDayPrices ?? new Map<string, number>();
  const [observations, house, listed] = await Promise.all([
    repository.priceObservations(input.classId, input.date, input.now),
    repository.houseFundInstruments(ids),
    repository.listedInstruments(ids.filter((id) => dayPrices.has(id))),
  ]);
  const available = choosePrices(
    observations.filter(
      (observation) => observation.date < input.date || observation.source !== 'xml_anbima',
    ),
    ids.map((instrumentId) => ({ instrumentId, houseFund: house.has(instrumentId) })),
    input.date,
  );
  const prices = new Map(input.basePrices);
  for (const [id, price] of available) {
    if (price.date >= (prices.get(id)?.date ?? '')) prices.set(id, price);
  }
  // A cotação de bolsa do dia vem do XML (atualização diária da B3). Cota de fundo da casa
  // continua pela memória: o PU do administrador pode vir trocado (armadilha 2).
  for (const [id, price] of dayPrices) {
    if (!listed.has(id) || house.has(id) || !Number.isFinite(price) || price < 0) continue;
    if (!book.holdings.has(id)) continue;
    prices.set(id, { source: 'xml_anbima', date: input.date, price });
  }
  return {
    ...valueBook(book, prices),
    methodVersion: DAILY_PROJECTION_VERSION,
    movementCount: book.entryCount,
    entryIds: entries.filter((entry) => entry.recordedAt <= input.now).map((entry) => entry.id),
  };
}
