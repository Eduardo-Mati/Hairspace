import { isIP } from "node:net";

export function assertTestDatabaseUrl(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("npm test exige DATABASE_URL no terminal para localhost/hairspace_test.");
  }

  const hostname = url.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
  const isLoopback = hostname === "localhost"
    || hostname === "::1"
    || (isIP(hostname) === 4 && hostname.startsWith("127."));
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));

  if (
    !["postgres:", "postgresql:"].includes(url.protocol)
    || !isLoopback
    || database !== "hairspace_test"
  ) {
    throw new Error("npm test recusado: DATABASE_URL deve apontar para localhost/hairspace_test.");
  }
}
