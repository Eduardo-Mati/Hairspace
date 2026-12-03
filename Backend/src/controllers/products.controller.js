import model from "../models/products.model.js";
import barbershopsModel from "../models/barbershops.model.js";

export async function listProducts(req, res, next) {
  try {
    const rawBarbershopId = req.query.barbershop_id;
    const barbershopId = Number(rawBarbershopId);
    if (
      typeof rawBarbershopId !== "string"
      || !Number.isSafeInteger(barbershopId)
      || barbershopId < 1
    ) {
      return res.status(400).json({
        message: "Informe um identificador de barbearia válido.",
      });
    }

    const barbershop = await barbershopsModel.findActiveById(barbershopId);
    if (!barbershop) {
      return res.status(404).json({ message: "Barbearia não encontrada." });
    }

    const products = await model.findAllActiveProductsByBarbershopId(barbershopId);
    res.json(products);
  } catch (err) {
    next(err);
  }
}
