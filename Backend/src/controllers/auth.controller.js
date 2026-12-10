import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import model from "../models/users.model.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_INPUT_PATTERN = /^[0-9()\s.-]+$/;
const PHONE_DIGITS_PATTERN = /^\d{10,11}$/;
const CLIENT_AND_PROFESSIONAL_ROLES = new Set(["client", "professional"]);
const EMAIL_LOGIN_ROLES = new Set(["admin", "general_manager"]);

function normalizeEmail(value) {
  return value.trim().toLowerCase();
}

function normalizePhone(value) {
  if (!PHONE_INPUT_PATTERN.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  return PHONE_DIGITS_PATTERN.test(digits) ? digits : null;
}

function createToken(user) {
  return jwt.sign(
    { id: user.id, sub: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "8h" }
  );
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    address: user.address ?? null,
    role: user.role,
  };
}

export async function login(req, res, next) {
  try {
    const { email, phone, password } = req.body ?? {};
    const hasEmail = typeof email === "string" && Boolean(email.trim());
    const hasPhone = typeof phone === "string" && Boolean(phone.trim());
    if (
      hasEmail === hasPhone
      || typeof password !== "string"
      || !password
    ) {
      return res.status(400).json({ message: "Informe telefone ou e-mail e senha." });
    }

    let user;
    if (hasPhone) {
      const normalizedPhone = normalizePhone(phone);
      if (!normalizedPhone) {
        return res.status(400).json({ message: "Informe um telefone válido com 10 ou 11 dígitos." });
      }
      user = await model.findUserByPhone(normalizedPhone);
      if (user && !CLIENT_AND_PROFESSIONAL_ROLES.has(user.role)) user = null;
    } else {
      const normalizedEmail = normalizeEmail(email);
      if (normalizedEmail.length > 160 || !EMAIL_PATTERN.test(normalizedEmail)) {
        return res.status(400).json({ message: "Informe um e-mail válido." });
      }
      user = await model.findUserByEmail(normalizedEmail);
      if (user && !EMAIL_LOGIN_ROLES.has(user.role)) user = null;
    }

    if (!user) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    res.json({ token: createToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function registerClient(req, res, next) {
  try {
    const body = req.body ?? {};
    if (Object.hasOwn(body, "role")) {
      return res.status(400).json({ message: "O cadastro público cria apenas contas de cliente." });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
    const password = body.password;
    const emailInput = body.email;
    const addressInput = body.address;

    if (!name || name.length > 120 || !phone || typeof password !== "string") {
      return res.status(400).json({ message: "Informe nome, telefone válido e senha." });
    }
    if (Buffer.byteLength(password, "utf8") < 8 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ message: "A senha deve ter entre 8 e 72 bytes." });
    }

    let email = null;
    if (emailInput !== undefined && emailInput !== null) {
      if (typeof emailInput !== "string") {
        return res.status(400).json({ message: "E-mail inválido." });
      }
      email = normalizeEmail(emailInput);
      if (email && (email.length > 160 || !EMAIL_PATTERN.test(email))) {
        return res.status(400).json({ message: "E-mail inválido." });
      }
      if (!email) email = null;
    }

    let address = null;
    if (addressInput !== undefined && addressInput !== null) {
      if (typeof addressInput !== "string" || addressInput.trim().length > 500) {
        return res.status(400).json({ message: "Endereço inválido." });
      }
      address = addressInput.trim() || null;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await model.createUser({
      name,
      email,
      phone,
      address,
      password_hash: passwordHash,
      role: "client",
    });

    res.status(201).json({ token: createToken(user), user: publicUser(user) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: "Telefone ou e-mail já cadastrado." });
    }
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const userId = Number(req.user?.id ?? req.user?.sub);
    if (!Number.isSafeInteger(userId) || userId < 1) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }
    const user = await model.findUserById(userId);
    if (!user) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }
    res.json(publicUser(user));
  } catch (err) {
    next(err);
  }
}

export async function updateClientProfile(req, res, next) {
  try {
    const body = req.body ?? {};
    const allowedFields = new Set(["name", "address"]);
    if (
      typeof body !== "object"
      || Array.isArray(body)
      || Object.keys(body).some((field) => !allowedFields.has(field))
      || Object.keys(body).length === 0
    ) {
      return res.status(400).json({ message: "Informe somente nome e/ou endereço." });
    }

    const currentUserId = Number(req.user?.id ?? req.user?.sub);
    if (!Number.isSafeInteger(currentUserId) || currentUserId < 1) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }

    const currentUser = await model.findUserById(currentUserId);
    if (!currentUser) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    const name = body.name === undefined ? currentUser.name : (
      typeof body.name === "string" ? body.name.trim() : ""
    );
    const address = body.address === undefined ? currentUser.address : (
      typeof body.address === "string" ? body.address.trim() || null : undefined
    );
    if (!name || name.length > 120 || address === undefined
      || (typeof address === "string" && address.length > 500)) {
      return res.status(400).json({ message: "Nome ou endereço inválido." });
    }

    const user = await model.updateClientProfile(currentUserId, { name, address });
    if (!user) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }
    res.json(publicUser(user));
  } catch (err) {
    next(err);
  }
}
