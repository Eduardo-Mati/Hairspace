import model from "../models/portfolio.model.js";
import barbershopsModel from "../models/barbershops.model.js";

export async function listPortfolio(req, res, next) {
  try {
    const rawBarbershopId = req.query.barbershop_id;
    const barbershopId = rawBarbershopId === undefined
      ? null
      : Number(rawBarbershopId);
    if (
      rawBarbershopId !== undefined
      && (!Number.isSafeInteger(barbershopId) || barbershopId < 1)
    ) {
      return res.status(400).json({ message: "Identificador de barbearia inválido." });
    }
    if (barbershopId !== null) {
      const barbershop = await barbershopsModel.findActiveById(barbershopId);
      if (!barbershop) {
        return res.status(404).json({ message: "Barbearia não encontrada." });
      }
    }

    const photos = await model.findPublicPhotos(barbershopId);
    res.json(photos);
  } catch (err) {
    next(err);
  }
}
