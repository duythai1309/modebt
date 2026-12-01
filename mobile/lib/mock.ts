import { shiftMonth, buildMockCalendar } from "./calendar";
import { today, addDays , dueFromText, spokenAmount } from "./format";
import { mockFinanceOffers } from "./offers-mock";
import { chatMock } from "./chat-mock";
import { round3Mock } from "./r3-mock";
import { createMock } from "../shared/mock";
import type {
  TranscribeResponse,
  ParseEntryResponse,
} from "../shared/contracts";
export const SAMPLE_TRANSCRIPT = "Quán cơm Bình Dân trả bảy mươi nghìn.";
export const MISHEARD_TRANSCRIPT = "Ăn cơm bìm dân trả bảy mươi nghìn.";
export const MOCK_MISHEARD = process.env.EXPO_PUBLIC_MOCK_MISHEARD === "1";
export function createMobileMock(
  now: () => Date = () => new Date(),
  options: { misheard?: boolean } = {},
) {
  const store = createMock(now);
  const r3 = round3Mock(store, now);
  return {
    ...store,
    ...r3,
    ...chatMock(store, r3),
    async seedDemo() {
      const result = await r3.seedDemo();
      const cs = await store.listCustomers();
      for (const [index, date] of [
        [1, addDays(7, now())],
        [3, shiftMonth(today(now()).slice(0, 7), 1) + "-05"],
      ] as const) {
        await store.createPromise({
          customerId: cs[index].id,
          amount: Math.min(cs[index].balance, 50000),
          dueDate: date,
        });
      }
      return result;
    },
    async getCalendar(from: string, to: string) {
      const customers = await store.listCustomers();
      const details = await Promise.all(
        customers.map((c) => store.getCustomer(c.id)),
      );
      return buildMockCalendar({
        promises: details.flatMap((d) => d.promises),
        customers,
        payableSchedule: (await store.getReports()).payableSchedule,
        from,
        to,
        now: today(now()),
      });
    },
    async getReports() {
      const r = await store.getReports();
      const customers = await store.listCustomers();
      const details = await Promise.all(
        customers.map((c) => store.getCustomer(c.id)),
      );
      const cal = buildMockCalendar({
        promises: details.flatMap((d) => d.promises),
        customers,
        payableSchedule: r.payableSchedule,
        from: today(now()),
        to: addDays(7, now()),
        now: today(now()),
      });
      return {
        ...r,
        collectWithin7Days: cal.totals.collect,
        overdueCollect: cal.overdue
          .filter((e) => e.kind === "collect")
          .reduce((s, e) => s + e.amount, 0),
        overduePay: cal.overdue
          .filter((e) => e.kind === "pay")
          .reduce((s, e) => s + e.amount, 0),
      };
    },
    async getOffers() {
      return mockFinanceOffers(await r3.getCash(), await r3.getProfit());
    },
    async createEntry(body: Parameters<typeof store.createEntry>[0]) {
      r3.writable();
      const e = await store.createEntry(body);
      return r3.stamp(e);
    },
    async createCustomer(body: Parameters<typeof store.createCustomer>[0]) {
      r3.writable();
      return store.createCustomer(body);
    },
    async logReminder(body: Parameters<typeof store.logReminder>[0]) {
      r3.writable();
      return store.logReminder(body);
    },
    async getShareLink(id: string) {
      r3.writable();
      return store.getShareLink(id);
    },
    async updateShop(body: Parameters<typeof store.updateShop>[0]) {
      r3.ownerOnly();
      return store.updateShop(body);
    },
    async transcribe(_audio: FormData): Promise<TranscribeResponse> {
      return {
        text: options.misheard ? MISHEARD_TRANSCRIPT : SAMPLE_TRANSCRIPT,
      };
    },
    async parseEntry(text: string): Promise<ParseEntryResponse> {
      if (options.misheard && text === MISHEARD_TRANSCRIPT) {
        const parties = await store.listCustomers({ role: "customer" });
        return {
          parsed: {
            customerName: "Ăn cơm bìm dân",
            kind: "payment",
            amount: 70000,
            confidence: 0.94,
            items: [],
            dueDate: null,
          },
          candidates: parties
            .filter((c) => c.name === "Quán cơm Bình Dân")
            .map(({ id, name }) => ({ id, name })),
          warnings: [],
          usedAi: true,
        };
      }
      const result = await store.parseEntry(text);
      const spoken = result.parsed.amount ?? spokenAmount(text);
      return {
        ...result,
        warnings: spoken ? [] : result.warnings,
        parsed: {
          ...result.parsed,
          amount: spoken,
          confidence: spoken ? 0.85 : result.parsed.confidence,
          dueDate:
            result.parsed.kind === "purchase" ? dueFromText(text, now()) : null,
        },
      };
    },
  };
}
export const mock = createMobileMock(undefined, { misheard: MOCK_MISHEARD });
