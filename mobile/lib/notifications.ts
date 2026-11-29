import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MemberRole, PayableDue } from "../shared/contracts";
import { notificationPlan } from "./notification-plan";
const key = (id: string) => `modebt:due-alerts:${id}`;
export async function alertsEnabled(id: string) {
  return (await AsyncStorage.getItem(key(id))) === "1";
}
export async function syncDueAlerts(
  id: string,
  role: MemberRole,
  schedule: PayableDue[],
  enable?: boolean,
) {
  if (Platform.OS === "web") {
    if (enable)
      throw new Error("Thông báo cục bộ chỉ bật trên iPhone trong Expo Go.");
    return 0;
  }
  const N = await import("expo-notifications");
  const old = (await N.getAllScheduledNotificationsAsync()).filter((n) =>
    n.identifier.startsWith(`modebt-due:${id}:`),
  );
  const enabled = role === "owner" && (enable ?? (await alertsEnabled(id)));
  if (!enabled) {
    await Promise.all(
      old.map((n) => N.cancelScheduledNotificationAsync(n.identifier)),
    );
    await AsyncStorage.setItem(key(id), "0");
    return 0;
  }
  let permission = await N.getPermissionsAsync();
  if (!permission.granted && enable === true)
    permission = await N.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: false, allowBadge: false },
    });
  if (!permission.granted)
    throw new Error(
      "Chưa có quyền thông báo. Bật quyền trong Cài đặt để nhắc trước hạn.",
    );
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android")
    await N.setNotificationChannelAsync("modebt-due", {
      name: "Nhắc trả tiền hàng",
      importance: N.AndroidImportance.DEFAULT,
    });
  const plan = notificationPlan(schedule, id);
  await Promise.all(
    old.map((n) => N.cancelScheduledNotificationAsync(n.identifier)),
  );
  const created: string[] = [];
  try {
    for (const p of plan) {
      const notificationId = await N.scheduleNotificationAsync({
        identifier: p.identifier,
        content: {
          title: p.title,
          body: p.body,
          data: { path: "/due-alerts", shopId: id },
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DATE,
          date: p.date,
          channelId: Platform.OS === "android" ? "modebt-due" : undefined,
        },
      });
      created.push(notificationId);
    }
    await AsyncStorage.setItem(key(id), "1");
    return created.length;
  } catch (e) {
    await Promise.all(
      created.map((n) => N.cancelScheduledNotificationAsync(n)),
    );
    throw e;
  }
}
