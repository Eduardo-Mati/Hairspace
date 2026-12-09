import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const managerScript = path.join(backendDirectory, "src", "config", "createManager.js");

function runManagerCli(databaseUrl) {
  return spawnSync(process.execPath, [managerScript], {
    cwd: backendDirectory,
    env: { ...process.env, DATABASE_URL: databaseUrl, DB_SSL: "false" },
    encoding: "utf8",
    timeout: 5000,
  });
}

test("manager provisioning rejects remote and non-interactive targets without connecting", () => {
  const remote = runManagerCli("postgresql://test@203.0.113.1/hairspace");
  assert.equal(remote.status, 1);
  assert.match(`${remote.stdout}${remote.stderr}`, /Destino remoto bloqueado/);

  const nonInteractive = runManagerCli("postgresql://test@127.0.0.1:55440/hairspace_test");
  assert.equal(nonInteractive.status, 1);
  assert.match(`${nonInteractive.stdout}${nonInteractive.stderr}`, /terminal interativo/);
});
