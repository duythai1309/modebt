import { ZodError } from "zod";
export class HttpError extends Error {
  constructor(
    public status: number,
    message = "Yêu cầu không hợp lệ",
  ) {
    super(message);
  }
}
export function route<A extends unknown[]>(
  handler: (...args: A) => Promise<unknown>,
) {
  return async (...args: A): Promise<Response> => {
    try {
      const value = await handler(...args);
      return value instanceof Response
        ? value
        : Response.json(value, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      const status =
        error instanceof HttpError
          ? error.status
          : error instanceof ZodError || error instanceof SyntaxError
            ? 400
            : 500;
      const message =
        error instanceof HttpError
          ? error.message
          : status === 400
            ? "Dữ liệu không hợp lệ"
            : "Có lỗi xảy ra. Vui lòng thử lại.";
      const response = Response.json(
        { error: message },
        { status, headers: { "Cache-Control": "no-store" } },
      );
      return response;
    }
  };
}
export function dbResult<T>(result: {
  data: T;
  error: { code?: string } | null;
}): T {
  if (result.error)
    throw new HttpError(
      result.error.code === "42501"
        ? 403
        : result.error.code === "P0002"
          ? 404
          : ["23503", "23514", "23505", "P0001", "22007", "22008"].includes(
                result.error.code || "",
              )
            ? 400
            : 500,
      "Không thể thực hiện yêu cầu",
    );
  return result.data;
}

export function dbRow<T>(result: {
  data: T;
  error: { code?: string } | null;
}): NonNullable<T> {
  const data = dbResult(result);
  if (data == null) throw new HttpError(500, "Không nhận được dữ liệu");
  return data;
}
