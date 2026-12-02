export type TrackingStatus = "pending" | "preparing" | "ready" | "completed";

export function isOrderNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 4294967295;
}
