import type { Channel } from "../shared/contracts";
export async function shareReminder(
  channel: Channel,
  services: {
    copy: () => Promise<unknown>;
    share: () => Promise<boolean>;
    remember: () => Promise<void>;
    log: () => Promise<unknown>;
  },
) {
  if (channel === "copy") await services.copy();
  else if (!(await services.share()))
    return { completed: false, logged: false };
  await services.remember();
  try {
    await services.log();
    return { completed: true, logged: true };
  } catch {
    return { completed: true, logged: false };
  }
}
