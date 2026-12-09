const OPENROUTESERVICE_BASE_URL = 'https://api.openrouteservice.org';
const REQUEST_TIMEOUT_MS = 10000;

export class HomeEstimateError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'HomeEstimateError';
    this.statusCode = statusCode;
  }
}

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new HomeEstimateError(
      error.name === 'TimeoutError'
        ? 'O serviço de estimativa demorou demais para responder.'
        : 'Não foi possível consultar o serviço de estimativa.',
      502,
    );
  }

  if (!response.ok) {
    throw new HomeEstimateError('O serviço de estimativa retornou um erro.', 502);
  }
  try {
    return await response.json();
  } catch {
    throw new HomeEstimateError('O serviço de estimativa retornou uma resposta inválida.', 502);
  }
}

export async function estimateHomeService(barbershop, address) {
  const apiKey = process.env.OPENROUTESERVICE_API_KEY;
  if (!apiKey) {
    throw new HomeEstimateError('A estimativa domiciliar não está configurada.', 503);
  }

  const geocodeUrl = new URL(`${OPENROUTESERVICE_BASE_URL}/geocode/search`);
  geocodeUrl.searchParams.set('api_key', apiKey);
  geocodeUrl.searchParams.set('text', address);
  geocodeUrl.searchParams.set('boundary.country', 'BR');
  geocodeUrl.searchParams.set('size', '1');
  const geocode = await requestJson(geocodeUrl);
  const coordinates = geocode.features?.[0]?.geometry?.coordinates;
  if (
    !Array.isArray(coordinates)
    || coordinates.length < 2
    || !Number.isFinite(coordinates[0])
    || !Number.isFinite(coordinates[1])
  ) {
    throw new HomeEstimateError('Não foi possível localizar esse endereço.', 400);
  }

  const route = await requestJson(
    `${OPENROUTESERVICE_BASE_URL}/v2/directions/driving-car`,
    {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        coordinates: [
          [Number(barbershop.longitude), Number(barbershop.latitude)],
          [coordinates[0], coordinates[1]],
        ],
      }),
    },
  );
  const distanceMeters = route.routes?.[0]?.summary?.distance;
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    throw new HomeEstimateError('Não foi possível calcular a rota para esse endereço.', 502);
  }
  if (distanceMeters > barbershop.home_max_distance_meters) {
    throw new HomeEstimateError('O endereço está fora do limite de atendimento domiciliar.', 400);
  }

  const homeFeeCents = Math.max(
    barbershop.home_min_fee_cents,
    Math.ceil(distanceMeters * barbershop.home_rate_cents_per_km / 1000),
  );
  return {
    distance_meters: Math.ceil(distanceMeters),
    home_fee_cents: homeFeeCents,
  };
}
