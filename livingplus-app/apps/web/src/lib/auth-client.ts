import { createAuthClient } from "better-auth/react";

import { ENV } from "../env";

function getServerUrl(url: string | undefined) {
  const processEnv = typeof process === "undefined" ? undefined : process.env;
  if (typeof window === "undefined" && processEnv?.SERVER_URL) {
    return processEnv.SERVER_URL.endsWith("/")
      ? processEnv.SERVER_URL.slice(0, -1)
      : processEnv.SERVER_URL;
  }

  const resolved = url || (typeof window !== "undefined" ? window.location.origin : "");
  return resolved.endsWith("/") ? resolved.slice(0, -1) : resolved;
}

export const authClient = createAuthClient({
  baseURL: new URL("/api/auth", getServerUrl(ENV.VITE_SERVER_URL)).toString(),
});
