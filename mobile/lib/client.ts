import { createApi } from "./api";
import { token } from "./session";
import { mock } from "./mock";
export const MOCK = process.env.EXPO_PUBLIC_MOCK === "1";
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "https://tomorrow.io.vn";
export const api = MOCK ? mock : createApi(API_URL, token);
