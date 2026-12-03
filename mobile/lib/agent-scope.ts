import AsyncStorage from "@react-native-async-storage/async-storage";

/** Which shop/membership a signed-in account last opened, so Modebt AI can reopen its cached conversation before the ledger loads. */
export type AgentScope = { shop: string; userId: string; role: string };

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};

// Keyed by the server-verified account id: another login on this device finds no entry, so it never sees this cache.
const key = (accountId: string) => `modebt:agent:scope:${accountId}`;

export async function readAgentScope(
  accountId: string,
  storage: Storage = AsyncStorage,
): Promise<AgentScope | null> {
  if (!accountId) return null;
  try {
    const v = JSON.parse((await storage.getItem(key(accountId))) ?? "null");
    return v && typeof v.shop === "string" && v.shop && typeof v.userId === "string" && typeof v.role === "string"
      ? { shop: v.shop, userId: v.userId, role: v.role }
      : null;
  } catch {
    return null;
  }
}

export async function rememberAgentScope(
  accountId: string,
  scope: AgentScope,
  storage: Storage = AsyncStorage,
) {
  if (!accountId || !scope.shop) return;
  try {
    await storage.setItem(key(accountId), JSON.stringify(scope));
  } catch {
    /* Only a speed-up: without it the conversation waits for the ledger as before. */
  }
}
