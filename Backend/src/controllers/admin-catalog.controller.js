import barbershopsModel from "../models/barbershops.model.js";
import portfolioModel from "../models/portfolio.model.js";
import productsModel from "../models/products.model.js";
import professionalsModel from "../models/professionals.model.js";
import servicesModel from "../models/services.model.js";

function getOwnerId(req) {
  const id = Number(req.user?.id ?? req.user?.sub);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validImageUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function optionalText(value, maxLength) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > maxLength) return undefined;
  return value.trim();
}

function validPrice(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000000;
}

function validDuration(value) {
  return Number.isSafeInteger(value) && value >= 5 && value <= 600;
}

function validBoolean(value) {
  return typeof value === "boolean";
}

function ownerAndId(req) {
  const ownerId = getOwnerId(req);
  const id = parseId(req.params.id);
  return ownerId && id ? { ownerId, id } : null;
}

export async function listAdminServices(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return res.status(401).json({ message: "Usuário inválido." });
    res.json(await servicesModel.findAdminServices(ownerId));
  } catch (error) {
    next(error);
  }
}

export async function createAdminService(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const body = req.body ?? {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const icon = optionalText(body.icon, 10);
    const description = optionalText(body.description, 1000);
    if (
      !ownerId || !name || name.length > 120 || icon === undefined
      || description === undefined || !validPrice(body.price_cents)
      || !validDuration(body.duration_minutes)
    ) {
      return res.status(400).json({ message: "Informe os dados válidos do serviço." });
    }
    const service = await servicesModel.createForOwner(ownerId, {
      name,
      icon,
      description,
      price_cents: body.price_cents,
      duration_minutes: body.duration_minutes,
    });
    if (!service) return res.status(404).json({ message: "Barbearia não encontrada." });
    res.status(201).json(service);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "Já existe um serviço com esse nome." });
    }
    next(error);
  }
}

export async function patchAdminService(req, res, next) {
  try {
    const scope = ownerAndId(req);
    if (!scope) return res.status(400).json({ message: "Identificador inválido." });
    const body = req.body ?? {};
    const fields = {};
    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
        return res.status(400).json({ message: "Nome de serviço inválido." });
      }
      fields.name = body.name.trim();
    }
    if ("icon" in body) {
      fields.icon = optionalText(body.icon, 10);
      if (fields.icon === undefined) return res.status(400).json({ message: "Ícone inválido." });
    }
    if ("description" in body) {
      fields.description = optionalText(body.description, 1000);
      if (fields.description === undefined) return res.status(400).json({ message: "Descrição inválida." });
    }
    if ("price_cents" in body) {
      if (!validPrice(body.price_cents)) return res.status(400).json({ message: "Preço inválido." });
      fields.price_cents = body.price_cents;
    }
    if ("duration_minutes" in body) {
      if (!validDuration(body.duration_minutes)) return res.status(400).json({ message: "Duração inválida." });
      fields.duration_minutes = body.duration_minutes;
    }
    if ("active" in body) {
      if (!validBoolean(body.active)) return res.status(400).json({ message: "Estado inválido." });
      fields.active = body.active;
    }
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ message: "Informe ao menos um campo válido." });
    }
    const updated = await servicesModel.updateForOwner(scope.ownerId, scope.id, fields);
    if (!updated) return res.status(404).json({ message: "Serviço não encontrado." });
    res.json(updated);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "Já existe um serviço com esse nome." });
    }
    next(error);
  }
}

export async function listAdminProducts(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return res.status(401).json({ message: "Usuário inválido." });
    res.json(await productsModel.findAdminProducts(ownerId));
  } catch (error) {
    next(error);
  }
}

export async function createAdminProduct(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const body = req.body ?? {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const brand = optionalText(body.brand, 80);
    if (
      !ownerId || !name || name.length > 120 || brand === undefined
      || !validImageUrl(body.image_url) || !validPrice(body.price_cents)
    ) {
      return res.status(400).json({ message: "Informe os dados válidos do produto." });
    }
    const product = await productsModel.createForOwner(ownerId, {
      name,
      brand,
      image_url: body.image_url,
      price_cents: body.price_cents,
    });
    if (!product) return res.status(404).json({ message: "Barbearia não encontrada." });
    res.status(201).json(product);
  } catch (error) {
    next(error);
  }
}

export async function patchAdminProduct(req, res, next) {
  try {
    const scope = ownerAndId(req);
    if (!scope) return res.status(400).json({ message: "Identificador inválido." });
    const body = req.body ?? {};
    const fields = {};
    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
        return res.status(400).json({ message: "Nome de produto inválido." });
      }
      fields.name = body.name.trim();
    }
    if ("image_url" in body) {
      if (!validImageUrl(body.image_url)) return res.status(400).json({ message: "URL de imagem inválida." });
      fields.image_url = body.image_url;
    }
    if ("brand" in body) {
      fields.brand = optionalText(body.brand, 80);
      if (fields.brand === undefined) return res.status(400).json({ message: "Marca inválida." });
    }
    if ("price_cents" in body) {
      if (!validPrice(body.price_cents)) return res.status(400).json({ message: "Preço inválido." });
      fields.price_cents = body.price_cents;
    }
    if ("active" in body) {
      if (!validBoolean(body.active)) return res.status(400).json({ message: "Estado inválido." });
      fields.active = body.active;
    }
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ message: "Informe ao menos um campo válido." });
    }
    const updated = await productsModel.updateForOwner(scope.ownerId, scope.id, fields);
    if (!updated) return res.status(404).json({ message: "Produto não encontrado." });
    res.json(updated);
  } catch (error) {
    next(error);
  }
}

export async function listAdminPortfolio(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return res.status(401).json({ message: "Usuário inválido." });
    res.json(await portfolioModel.findAdminPhotos(ownerId));
  } catch (error) {
    next(error);
  }
}

function parsePortfolioInput(body) {
  const label = typeof body.label === "string" ? body.label.trim() : "";
  const professionalId = body.professional_id === null ? null : parseId(body.professional_id);
  const sortOrder = body.sort_order ?? 0;
  if (
    !validImageUrl(body.image_url) || !label || label.length > 120
    || !Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000
    || !professionalId
  ) {
    return null;
  }
  return {
    image_url: body.image_url,
    label,
    sort_order: sortOrder,
    professional_id: professionalId,
  };
}

export async function createAdminPortfolioPhoto(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const photoData = parsePortfolioInput(req.body ?? {});
    if (!ownerId || !photoData) {
      return res.status(400).json({ message: "Informe uma foto e um profissional válidos." });
    }
    const photo = await portfolioModel.createForOwner(ownerId, photoData);
    if (!photo) return res.status(400).json({ message: "O profissional não pertence à sua barbearia." });
    res.status(201).json(photo);
  } catch (error) {
    next(error);
  }
}

export async function patchAdminPortfolioPhoto(req, res, next) {
  try {
    const scope = ownerAndId(req);
    const photoData = parsePortfolioInput(req.body ?? {});
    if (!scope || !photoData) {
      return res.status(400).json({ message: "Informe dados válidos para a foto." });
    }
    const photo = await portfolioModel.updateForOwner(scope.ownerId, scope.id, photoData);
    if (!photo) return res.status(404).json({ message: "Foto não encontrada ou fora da sua barbearia." });
    res.json(photo);
  } catch (error) {
    next(error);
  }
}

export async function deleteAdminPortfolioPhoto(req, res, next) {
  try {
    const scope = ownerAndId(req);
    if (!scope) return res.status(400).json({ message: "Identificador inválido." });
    const photo = await portfolioModel.deleteForOwner(scope.ownerId, scope.id);
    if (!photo) return res.status(404).json({ message: "Foto não encontrada ou fora da sua barbearia." });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function listAdminPortfolioProfessionals(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return res.status(401).json({ message: "Usuário inválido." });
    const shop = await barbershopsModel.findByOwnerId(ownerId);
    if (!shop) return res.status(404).json({ message: "Barbearia não encontrada." });
    res.json((await professionalsModel.findByOwnerId(ownerId)).map((item) => ({
      id: item.id,
      name: item.name,
      active: item.active,
    })));
  } catch (error) {
    next(error);
  }
}
