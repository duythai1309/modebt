import { mockFinanceOffers } from "./offers-mock";
import { chatMock } from "./chat-mock";
import { round3Mock } from "./r3-mock";
import { createMock } from "../shared/mock";
import { dueFromText, spokenAmount } from "./format";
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
