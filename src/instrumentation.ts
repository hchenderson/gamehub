import type { Instrumentation } from "next";

export async function register() {
  // Firebase App Hosting captures stdout/stderr. A hosted error provider can be
  // added here without changing feature code.
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const normalized = error instanceof Error ? error : new Error(String(error));
  console.error(JSON.stringify({
    level: "error",
    event: "request_error",
    message: normalized.message,
    digest: "digest" in normalized ? normalized.digest : undefined,
    route: request.path,
    method: request.method,
    routerKind: context.routerKind,
    routeType: context.routeType,
    renderSource: context.renderSource,
    timestamp: new Date().toISOString(),
  }));
};
