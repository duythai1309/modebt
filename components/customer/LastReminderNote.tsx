"use client";
import { useState } from "react";
import { lastReminderLabel, useLastReminder } from "@/lib/client/reminders";
export function LastReminderNote({ id }: { id: string }) {
  const last = useLastReminder(id);
  const [now] = useState(() => Date.now());
  return last ? (
    <p className="last-reminder muted" data-testid="last-reminder">
      {lastReminderLabel(last, now)}
    </p>
  ) : null;
}
