import type { ConfigContext, ExpoConfig } from "expo/config";
export default ({ config }: ConfigContext): ExpoConfig => {
  const ai = process.env.EXPO_PUBLIC_APP_VARIANT === "ai";
  return {
    ...config,
    name: ai ? "Modebt AI" : (config.name ?? "Modebt"),
    slug: ai ? "modebt-ai" : (config.slug ?? "modebt"),
    scheme: ai ? "modebtai" : (config.scheme ?? "modebt"),
    ios: {
      ...config.ios,
      bundleIdentifier: ai
        ? "com.duythai201.modebt.ai"
        : config.ios?.bundleIdentifier,
    },
    android: {
      ...config.android,
      ...(ai ? { package: "com.duythai201.modebt.ai" } : {}),
    },
    experiments: {
      ...config.experiments,
      ...(process.env.EXPO_PUBLIC_WEB_BASE === "/ai" ? { baseUrl: "/ai" } : {}),
    },
    extra: { ...config.extra, appVariant: ai ? "ai" : "classic" },
  };
};
