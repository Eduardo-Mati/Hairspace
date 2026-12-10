import model from "../models/general-manager.model.js";

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validUrlOrNull(value) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? value : undefined;
  } catch {
    return undefined;
  }
}

function validateShop(body, partial = false) {
  const fields = {};
  const provided = (field) => Object.prototype.hasOwnProperty.call(body, field);
  const requireFields = ["name", "address", "business_type", "latitude", "longitude",
    "primary_color", "accent_color"];
  if (!partial && requireFields.some((field) => !provided(field))) return null;

  if (provided("name") || !partial) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) return null;
    fields.name = body.name.trim();
  }
  if (provided("address") || !partial) {
    if (typeof body.address !== "string" || !body.address.trim() || body.address.trim().length > 500) return null;
    fields.address = body.address.trim();
  }
  if (provided("business_type") || !partial) {
    if (!["barbershop", "salon"].includes(body.business_type)) return null;
    fields.business_type = body.business_type;
  }
  for (const field of ["latitude", "longitude"]) {
    if (provided(field) || !partial) {
      const value = Number(body[field]);
      const max = field === "latitude" ? 90 : 180;
      if (!Number.isFinite(value) || value < -max || value > max) return null;
      fields[field] = value;
    }
  }
  for (const field of ["primary_color", "accent_color"]) {
    if (provided(field) || !partial) {
      if (typeof body[field] !== "string" || !COLOR_PATTERN.test(body[field])) return null;
      fields[field] = body[field];
    }
  }
  if (provided("logo_url")) {
    fields.logo_url = validUrlOrNull(body.logo_url);
    if (fields.logo_url === undefined) return null;
  }
  if (provided("active")) {
    if (typeof body.active !== "boolean") return null;
    fields.active = body.active;
  } else if (!partial) {
    fields.active = true;
  }
  if (provided("owner_id")) {
    if (body.owner_id === null || body.owner_id === "") fields.owner_id = null;
    else {
      fields.owner_id = parseId(body.owner_id);
      if (!fields.owner_id) return null;
    }
  } else if (!partial) {
    fields.owner_id = null;
  }
  return fields;
}

export async function listManagedBarbershops(req, res, next) {
  try {
    res.json(await model.findAllBarbershops());
  } catch (error) {
    next(error);
  }
}

export async function listAdminCandidates(req, res, next) {
  try {
    const barbershopId = req.query.barbershop_id === undefined
      ? null
      : parseId(req.query.barbershop_id);
    if (req.query.barbershop_id !== undefined && !barbershopId) {
      return res.status(400).json({ message: "Identificador da barbearia inválido." });
    }
    res.json(await model.findAdminCandidates(barbershopId));
  } catch (error) {
    next(error);
  }
}

export async function createManagedBarbershop(req, res, next) {
  try {
    const fields = validateShop(req.body ?? {});
    if (!fields) return res.status(400).json({ message: "Informe os dados válidos da unidade." });
    if (fields.owner_id && !await model.isAssignableAdmin(fields.owner_id)) {
      return res.status(400).json({ message: "O admin não existe ou já está vinculado a outra unidade." });
    }
    const shop = await model.createBarbershop(fields);
    res.status(201).json(shop);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "Este admin já está associado a uma unidade." });
    }
    next(error);
  }
}

export async function patchManagedBarbershop(req, res, next) {
  try {
    const barbershopId = parseId(req.params.id);
    const fields = validateShop(req.body ?? {}, true);
    if (!barbershopId) return res.status(400).json({ message: "Identificador inválido." });
    if (!fields || Object.keys(fields).length === 0) {
      return res.status(400).json({ message: "Informe ao menos um campo válido." });
    }
    if (
      Object.prototype.hasOwnProperty.call(fields, "owner_id")
      && fields.owner_id !== null
      && !await model.isAssignableAdmin(fields.owner_id, barbershopId)
    ) {
      return res.status(400).json({ message: "O admin não existe ou já está vinculado a outra unidade." });
    }
    const shop = await model.updateBarbershop(barbershopId, fields);
    if (!shop) return res.status(404).json({ message: "Unidade não encontrada." });
    res.json(shop);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "Este admin já está associado a uma unidade." });
    }
    next(error);
  }
}
