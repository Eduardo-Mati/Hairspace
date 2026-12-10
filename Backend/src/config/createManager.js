import bcrypt from "bcrypt";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { isIP } from "node:net";
import usersModel from "../models/users.model.js";
import { pool } from "./db.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MANAGER_PASSWORD_MIN_BYTES = 12;

function getDatabaseTarget(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL inválida.");
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("DATABASE_URL deve usar PostgreSQL.");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  const isLoopback = hostname === "localhost"
    || hostname === "::1"
    || (isIP(hostname) === 4 && hostname.startsWith("127."));
  return {
    hostname,
    database: decodeURIComponent(url.pathname.replace(/^\/+/, "")),
    isLoopback,
  };
}

function readHidden(promptText) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("O provisionamento exige um terminal interativo."));
      return;
    }

    let value = "";
    stdout.write(promptText);
    stdin.setRawMode(true);
    stdin.resume();

    const finish = (error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          finish(new Error("Provisionamento cancelado."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        value += character;
        stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

async function confirmRemoteTarget(target) {
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    const expected = `${target.hostname}/${target.database}`;
    const entered = await readline.question(
      `Banco remoto ${expected}. Digite exatamente esse destino para confirmar: `
    );
    return entered === expected;
  } finally {
    readline.close();
  }
}

async function main() {
  const target = getDatabaseTarget(process.env.DATABASE_URL);
  const allowRemote = process.argv.includes("--allow-remote");
  if (!target.isLoopback && !allowRemote) {
    throw new Error("Destino remoto bloqueado. Revise o banco e use --allow-remote somente após autorização explícita.");
  }
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("O provisionamento exige um terminal interativo.");
  }
  if (!target.isLoopback && !(await confirmRemoteTarget(target))) {
    throw new Error("Destino remoto não confirmado.");
  }

  const readline = createInterface({ input: stdin, output: stdout });
  let name;
  let email;
  try {
    name = (await readline.question("Nome do gerente geral: ")).trim();
    email = (await readline.question("E-mail do gerente geral: ")).trim().toLowerCase();
  } finally {
    readline.close();
  }

  if (!name || name.length > 120 || !EMAIL_PATTERN.test(email) || email.length > 160) {
    throw new Error("Nome ou e-mail inválido.");
  }

  const password = await readHidden("Senha (mínimo 12 bytes): ");
  const confirmation = await readHidden("Confirme a senha: ");
  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (passwordBytes < MANAGER_PASSWORD_MIN_BYTES || passwordBytes > 72) {
    throw new Error("A senha deve ter entre 12 e 72 bytes.");
  }
  if (password !== confirmation) {
    throw new Error("As senhas não coincidem.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const user = await usersModel.createUser({
      name,
      email,
      password_hash: passwordHash,
      role: "general_manager",
    });
    console.log(`Gerente geral criado: ${user.email}`);
  } catch (error) {
    if (error.code === "23505") {
      throw new Error("Já existe uma conta com esse e-mail.");
    }
    throw error;
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
