import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { once } from "node:events";
import bcrypt from "bcrypt";
import { assertTestDatabaseUrl } from "../testDatabaseGuard.js";

assertTestDatabaseUrl(process.env.DATABASE_URL);
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = "hairspace-test-only-jwt-secret";
}

const [{ default: app }, { pool }] = await Promise.all([
  import("../src/app.js"),
  import("../src/config/db.js"),
]);

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const testPassword = "test-password";
const testDate = getFutureWeekdayDate();
let fixture;

function getFutureWeekdayDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 14);
  while (date.getUTCDay() === 0) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

async function clearTestTables() {
  await pool.query(
    `TRUNCATE TABLE bookings, services, barbershops, users, products, portfolio_photos
     RESTART IDENTITY CASCADE`
  );
}

async function insertUser(name, email, role, passwordHash, phone = null) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, phone, role`,
    [name, email, phone, passwordHash, role]
  );
  return rows[0];
}

async function insertBarbershop(ownerId, name, primaryColor) {
  const { rows } = await pool.query(
    `INSERT INTO barbershops (
       owner_id, name, address, latitude, longitude,
       primary_color, accent_color
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, owner_id, name`,
    [ownerId, name, "Rua de teste, 10, Curitiba - PR", -25.43, -49.27, primaryColor, "#AABBCC"]
  );
  return rows[0];
}

async function insertService(barbershopId, name) {
  const { rows } = await pool.query(
    `INSERT INTO services (
       barbershop_id, icon, name, description, price_cents, duration_minutes
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, barbershop_id, name`,
    [barbershopId, "✂️", name, "Serviço de teste", 2500, 30]
  );
  return rows[0];
}

async function insertProduct(barbershopId, name, active = true) {
  const { rows } = await pool.query(
    `INSERT INTO products (barbershop_id, image_url, name, brand, price_cents, active)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, barbershop_id, name`,
    [barbershopId, "https://example.test/product.jpg", name, "Marca de teste", 1000, active]
  );
  return rows[0];
}

async function insertBooking(barbershopId, serviceId, name, time, confirmationCode) {
  const { rows } = await pool.query(
    `INSERT INTO bookings (
       barbershop_id, service_id, client_name, client_phone,
       confirmation_code, booking_date, booking_time, location
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, status`,
    [
      barbershopId,
      serviceId,
      name,
      "11999990000",
      confirmationCode,
      testDate,
      time,
      "barbershop",
    ]
  );
  return rows[0];
}

async function setProfessionalAvailability(professionalId, serviceId, barbershopId) {
  await pool.query(
    `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
     VALUES ($1, $2, $3)`,
    [professionalId, serviceId, barbershopId]
  );
  const { rows } = await pool.query(
    `INSERT INTO professional_schedules
       (professional_id, day_of_week, start_time, end_time)
     VALUES ($1, $2, '09:00', '17:00')
     RETURNING id`,
    [professionalId, new Date(`${testDate}T00:00:00Z`).getUTCDay()]
  );
  await pool.query(
    `INSERT INTO professional_breaks (schedule_id, start_time, end_time)
     VALUES ($1, '12:00', '13:00')`,
    [rows[0].id]
  );
}

async function request(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = response.status === 204 ? null : await response.json();
  return { response, data };
}

async function login(identity, field = "email") {
  const { response, data } = await request("/auth/login", {
    method: "POST",
    body: { [field]: identity, password: testPassword },
  });
  assert.equal(response.status, 200);
  assert.equal(typeof data.token, "string");
  return data.token;
}

beforeEach(async () => {
  await clearTestTables();
  const passwordHash = await bcrypt.hash(testPassword, 4);
  const adminA = await insertUser("Admin A", "admin-a@test.local", "admin", passwordHash);
  const adminB = await insertUser("Admin B", "admin-b@test.local", "admin", passwordHash);
  const client = await insertUser(
    "Cliente",
    "client@test.local",
    "client",
    passwordHash,
    "11999990003"
  );
  const professionalUser = await insertUser(
    "Profissional A",
    null,
    "professional",
    passwordHash,
    "11999990004"
  );
  const generalManager = await insertUser(
    "Gerente Geral",
    "manager@test.local",
    "general_manager",
    passwordHash
  );
  const shopA = await insertBarbershop(adminA.id, "Barbearia A", "#112233");
  const shopB = await insertBarbershop(adminB.id, "Barbearia B", "#445566");
  const { rows: unassignedShopRows } = await pool.query(
    `INSERT INTO barbershops (
       owner_id, name, address, latitude, longitude, primary_color, accent_color
     ) VALUES (NULL, 'Unidade sem admin', 'Endereço de teste', -25.43, -49.27, '#778899', '#AABBCC')
     RETURNING id`
  );
  const { rows: professionalRows } = await pool.query(
    `INSERT INTO professionals (user_id, barbershop_id)
     VALUES ($1, $2)
     RETURNING id, user_id, barbershop_id`,
    [professionalUser.id, shopA.id]
  );
  const serviceA = await insertService(shopA.id, "Serviço A");
  const serviceB = await insertService(shopB.id, "Serviço B");
  await setProfessionalAvailability(professionalRows[0].id, serviceA.id, shopA.id);
  const productA = await insertProduct(shopA.id, "Produto A");
  await insertProduct(shopA.id, "Produto inativo", false);
  const productB = await insertProduct(shopB.id, "Produto B");
  const { rows: photoRows } = await pool.query(
    `INSERT INTO portfolio_photos (image_url, label, sort_order)
     VALUES ($1, $2, $3)
     RETURNING id`,
    ["https://example.test/legacy-photo.jpg", "Foto legada", 1]
  );
  const { rows: assignedPhotoRows } = await pool.query(
    `INSERT INTO portfolio_photos (image_url, label, sort_order, professional_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    ["https://example.test/shop-a-photo.jpg", "Corte da unidade A", 1, professionalRows[0].id]
  );
  const bookingA = await insertBooking(shopA.id, serviceA.id, "Cliente da A", "09:00", "test-a");
  const bookingB = await insertBooking(shopB.id, serviceB.id, "Cliente da B", "09:00", "test-b");

  fixture = {
    adminA,
    adminB,
    client,
    professionalUser,
    professional: professionalRows[0],
    generalManager,
    shopA,
    shopB,
    unassignedShopId: unassignedShopRows[0].id,
    serviceA,
    serviceB,
    productA,
    productB,
    portfolioPhotoId: photoRows[0].id,
    assignedPortfolioPhotoId: assignedPhotoRows[0].id,
    bookingA,
    bookingB,
  };
});

after(async () => {
  try {
    await clearTestTables();
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await pool.end();
  }
});

test("admin routes reject missing and invalid tokens with 401", async () => {
  const requests = [
    request("/admin/barbershop"),
    request(`/admin/bookings?date=${testDate}`),
    request("/admin/barbershop", { method: "PATCH", body: { name: "Sem token" } }),
    request(`/admin/bookings/${fixture.bookingA.id}/status`, {
      method: "PATCH",
      body: { status: "confirmed" },
    }),
    request("/admin/barbershop", { token: "invalid-token" }),
  ];

  const results = await Promise.all(requests);
  assert.deepEqual(results.map(({ response }) => response.status), [401, 401, 401, 401, 401]);
});

test("public registration creates only a client with a normalized unique phone", async () => {
  const registration = await request("/auth/register", {
    method: "POST",
    body: {
      name: "  Nova Cliente  ",
      phone: "(11) 99999-0050",
      email: "  Client.New@Test.Local ",
      address: "  Rua Nova, 20  ",
      password: "password-for-test",
    },
  });

  assert.equal(registration.response.status, 201);
  assert.equal(registration.data.user.name, "Nova Cliente");
  assert.equal(registration.data.user.phone, "11999990050");
  assert.equal(registration.data.user.email, "client.new@test.local");
  assert.equal(registration.data.user.address, "Rua Nova, 20");
  assert.equal(registration.data.user.role, "client");
  assert.equal("password_hash" in registration.data.user, false);
  assert.equal(typeof registration.data.token, "string");

  const { rows } = await pool.query(
    `SELECT address, password_hash, role
     FROM users
     WHERE phone = $1`,
    ["11999990050"]
  );
  assert.equal(rows[0].address, "Rua Nova, 20");
  assert.equal(rows[0].role, "client");
  assert.equal(await bcrypt.compare("password-for-test", rows[0].password_hash), true);

  const duplicatePhone = await request("/auth/register", {
    method: "POST",
    body: {
      name: "Duplicada",
      phone: "11999990050",
      email: "other@test.local",
      password: "password-for-test",
    },
  });
  assert.equal(duplicatePhone.response.status, 409);

  const duplicateEmail = await request("/auth/register", {
    method: "POST",
    body: {
      name: "Outro telefone",
      phone: "11999990051",
      email: "CLIENT.NEW@test.local",
      password: "password-for-test",
    },
  });
  assert.equal(duplicateEmail.response.status, 409);

  const roleEscalation = await request("/auth/register", {
    method: "POST",
    body: {
      name: "Tentativa de admin",
      phone: "11999990052",
      password: "password-for-test",
      role: "general_manager",
    },
  });
  assert.equal(roleEscalation.response.status, 400);
});

test("client registration allows an omitted email but requires a valid phone and password", async () => {
  const withoutEmail = await request("/auth/register", {
    method: "POST",
    body: {
      name: "Cliente sem email",
      phone: "11 99999-0053",
      address: "Rua de teste, 53",
      password: "password-for-test",
    },
  });
  assert.equal(withoutEmail.response.status, 201);
  assert.equal(withoutEmail.data.user.email, null);
  assert.equal(withoutEmail.data.user.address, "Rua de teste, 53");

  const phoneLogin = await request("/auth/login", {
    method: "POST",
    body: { phone: "(11) 99999-0053", password: "password-for-test" },
  });
  assert.equal(phoneLogin.response.status, 200);
  assert.equal(phoneLogin.data.user.role, "client");
  assert.equal(phoneLogin.data.user.address, "Rua de teste, 53");

  const invalidPhone = await request("/auth/register", {
    method: "POST",
    body: { name: "Telefone inválido", phone: "123", password: "password-for-test" },
  });
  assert.equal(invalidPhone.response.status, 400);

  const shortPassword = await request("/auth/register", {
    method: "POST",
    body: { name: "Senha curta", phone: "11999990054", password: "short" },
  });
  assert.equal(shortPassword.response.status, 400);
});

test("clients can update only their own name and address", async () => {
  const missingToken = await request("/auth/me", {
    method: "PATCH",
    body: { name: "Sem sessão" },
  });
  assert.equal(missingToken.response.status, 401);

  const token = await login(fixture.client.phone, "phone");
  const updated = await request("/auth/me", {
    method: "PATCH",
    token,
    body: { name: "Cliente atualizado", address: "Rua Nova, 42" },
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.data.name, "Cliente atualizado");
  assert.equal(updated.data.address, "Rua Nova, 42");
  assert.equal(updated.data.phone, fixture.client.phone);
  assert.equal(updated.data.email, fixture.client.email);

  const invalid = await request("/auth/me", {
    method: "PATCH",
    token,
    body: { phone: "11999990099" },
  });
  assert.equal(invalid.response.status, 400);

  const longAddress = await request("/auth/me", {
    method: "PATCH",
    token,
    body: { address: "x".repeat(501) },
  });
  assert.equal(longAddress.response.status, 400);

  const adminToken = await login(fixture.adminA.email);
  const forbidden = await request("/auth/me", {
    method: "PATCH",
    token: adminToken,
    body: { name: "Não deve alterar" },
  });
  assert.equal(forbidden.response.status, 403);
});

test("phone and email login are limited to their assigned account roles", async () => {
  const phoneLogin = await request("/auth/login", {
    method: "POST",
    body: { phone: "(11) 99999-0003", password: testPassword },
  });
  assert.equal(phoneLogin.response.status, 200);
  assert.equal(phoneLogin.data.user.role, "client");

  const clientEmailLogin = await request("/auth/login", {
    method: "POST",
    body: { email: fixture.client.email, password: testPassword },
  });
  assert.equal(clientEmailLogin.response.status, 401);

  const professionalLogin = await request("/auth/login", {
    method: "POST",
    body: { phone: fixture.professionalUser.phone, password: testPassword },
  });
  assert.equal(professionalLogin.response.status, 200);
  assert.equal(professionalLogin.data.user.role, "professional");

  const managerLogin = await request("/auth/login", {
    method: "POST",
    body: { email: fixture.generalManager.email, password: testPassword },
  });
  assert.equal(managerLogin.response.status, 200);
  assert.equal(managerLogin.data.user.role, "general_manager");

  const managerAdminAccess = await request("/admin/barbershop", {
    token: managerLogin.data.token,
  });
  assert.equal(managerAdminAccess.response.status, 403);
});

test("authenticated client role cannot access admin routes", async () => {
  const token = await login(fixture.client.phone, "phone");
  const results = await Promise.all([
    request("/admin/barbershop", { token }),
    request(`/admin/bookings?date=${testDate}`, { token }),
    request("/admin/barbershop", { method: "PATCH", token, body: { name: "Sem permissão" } }),
  ]);

  assert.deepEqual(results.map(({ response }) => response.status), [403, 403, 403]);
});

test("professional-service and booking relationships cannot cross barbershops", async () => {
  await assert.rejects(
    pool.query(
      `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
       VALUES ($1, $2, $3)`,
      [fixture.professional.id, fixture.serviceB.id, fixture.shopB.id]
    ),
    (error) => error.code === "23503"
  );

  await assert.rejects(
    pool.query(
      `INSERT INTO bookings (
         barbershop_id, service_id, professional_id, client_name, client_phone,
         confirmation_code, booking_date, booking_time, location
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        fixture.shopB.id,
        fixture.serviceB.id,
        fixture.professional.id,
        "Cliente de teste",
        "11999990005",
        "crossshop",
        testDate,
        "10:00",
        "barbershop",
      ]
    ),
    (error) => error.code === "23503"
  );
});

test("admin can list and update own bookings but cannot access another shop's booking", async () => {
  const token = await login(fixture.adminA.email);
  const list = await request(`/admin/bookings?date=${testDate}`, { token });
  assert.equal(list.response.status, 200);
  assert.deepEqual(list.data.map((booking) => booking.id), [fixture.bookingA.id]);

  const otherShopUpdate = await request(`/admin/bookings/${fixture.bookingB.id}/status`, {
    method: "PATCH",
    token,
    body: { status: "confirmed" },
  });
  assert.equal(otherShopUpdate.response.status, 404);

  const ownShopUpdate = await request(`/admin/bookings/${fixture.bookingA.id}/status`, {
    method: "PATCH",
    token,
    body: { status: "confirmed" },
  });
  assert.equal(ownShopUpdate.response.status, 200);
  assert.equal(ownShopUpdate.data.status, "confirmed");

  const { rows: ownBookingRows } = await pool.query(
    "SELECT status FROM bookings WHERE id = $1",
    [fixture.bookingA.id]
  );
  assert.equal(ownBookingRows[0].status, "confirmed");

  const { rows } = await pool.query(
    "SELECT status FROM bookings WHERE id = $1",
    [fixture.bookingB.id]
  );
  assert.equal(rows[0].status, "pending");
});

test("admin API rejects invalid colors without changing the barbershop", async () => {
  const token = await login(fixture.adminA.email);
  const result = await request("/admin/barbershop", {
    method: "PATCH",
    token,
    body: { primary_color: "#12GG56" },
  });

  assert.equal(result.response.status, 400);
  const { rows } = await pool.query(
    "SELECT primary_color FROM barbershops WHERE id = $1",
    [fixture.shopA.id]
  );
  assert.equal(rows[0].primary_color, "#112233");
});

test("booking rejects a service owned by another barbershop", async () => {
  const token = await login(fixture.client.phone, "phone");
  const result = await request("/bookings", {
    method: "POST",
    token,
    body: {
      barbershop_id: fixture.shopA.id,
      service_id: fixture.serviceB.id,
      professional_id: fixture.professional.id,
      date: testDate,
      time: "10:00",
      location: "barbershop",
    },
  });

  assert.equal(result.response.status, 400);
});

test("booking identity comes from the authenticated client account", async () => {
  const token = await login(fixture.client.phone, "phone");
  const result = await request("/bookings", {
    method: "POST",
    token,
    body: {
      barbershop_id: fixture.shopA.id,
      service_id: fixture.serviceA.id,
      professional_id: fixture.professional.id,
      name: "Nome forjado",
      phone: "119999900001",
      date: testDate,
      time: "10:00",
      location: "barbershop",
    },
  });
  assert.equal(result.response.status, 201);
  assert.equal(result.data.client_name, fixture.client.name);
  assert.equal(result.data.client_phone, fixture.client.phone);
  const { rows } = await pool.query(
    "SELECT client_name, client_phone FROM bookings WHERE id = $1",
    [result.data.id]
  );
  assert.equal(rows[0].client_name, fixture.client.name);
  assert.equal(rows[0].client_phone, fixture.client.phone);
});

test("booking creation requires a client session", async () => {
  const result = await request("/bookings", {
    method: "POST",
    body: {},
  });
  assert.equal(result.response.status, 401);
});

test("admin can create a professional with services, schedule, and breaks", async () => {
  const token = await login(fixture.adminA.email);
  const result = await request("/admin/professionals", {
    method: "POST",
    token,
    body: {
      name: "Novo profissional",
      phone: "11999990070",
      password: "professional-password",
      service_ids: [fixture.serviceA.id],
      schedules: [{
        day_of_week: new Date(`${testDate}T00:00:00Z`).getUTCDay(),
        start_time: "09:00",
        end_time: "17:00",
        breaks: [{ start_time: "12:00", end_time: "13:00" }],
      }],
    },
  });

  assert.equal(result.response.status, 201);
  assert.equal("password_hash" in result.data, false);
  const loginResult = await request("/auth/login", {
    method: "POST",
    body: { phone: "11999990070", password: "professional-password" },
  });
  assert.equal(loginResult.response.status, 200);
  assert.equal(loginResult.data.user.role, "professional");
  const professionals = await request("/admin/professionals", { token });
  assert.equal(professionals.response.status, 200);
  assert.equal(professionals.data[0].schedules[0].breaks.length, 1);
});

test("admin cannot assign a professional a service from another barbershop", async () => {
  const token = await login(fixture.adminA.email);
  const result = await request("/admin/professionals", {
    method: "POST",
    token,
    body: {
      name: "Profissional inválido",
      phone: "11999990071",
      password: "professional-password",
      service_ids: [fixture.serviceB.id],
      schedules: [{
        day_of_week: 1,
        start_time: "09:00",
        end_time: "12:00",
      }],
    },
  });
  assert.equal(result.response.status, 400);
});

test("client can accept a reschedule proposal and cancel before the appointment", async () => {
  const clientToken = await login(fixture.client.phone, "phone");
  const adminToken = await login(fixture.adminA.email);
  const created = await request("/bookings", {
    method: "POST",
    token: clientToken,
    body: {
      barbershop_id: fixture.shopA.id,
      service_id: fixture.serviceA.id,
      professional_id: fixture.professional.id,
      date: testDate,
      time: "10:00",
      location: "barbershop",
    },
  });
  assert.equal(created.response.status, 201);

  const proposal = await request(`/admin/bookings/${created.data.id}/status`, {
    method: "PATCH",
    token: adminToken,
    body: {
      status: "reschedule_proposed",
      proposed_date: testDate,
      proposed_time: "11:00",
    },
  });
  assert.equal(proposal.response.status, 200);
  assert.equal(proposal.data.status, "reschedule_proposed");

  const response = await request(
    `/bookings/${created.data.id}/reschedule-response`,
    {
      method: "POST",
      token: clientToken,
      body: { accept: true },
    },
  );
  assert.equal(response.response.status, 200);
  assert.equal(response.data.status, "confirmed");
  assert.equal(response.data.booking_time, "11:00");

  const cancellation = await request(`/bookings/${created.data.id}/cancel`, {
    method: "PATCH",
    token: clientToken,
  });
  assert.equal(cancellation.response.status, 200);
  assert.equal(cancellation.data.status, "cancelled");
  assert.deepEqual(
    cancellation.data.events.map((event) => event.event_type),
    ["created", "reschedule_proposed", "reschedule_accepted", "cancelled"],
  );
});

test("products endpoint requires a barbershop and isolates its active catalog", async () => {
  const missingId = await request("/products");
  assert.equal(missingId.response.status, 400);

  const invalidId = await request("/products?barbershop_id=invalid");
  assert.equal(invalidId.response.status, 400);

  const unknownShop = await request("/products?barbershop_id=999999");
  assert.equal(unknownShop.response.status, 404);

  const shopAProducts = await request(`/products?barbershop_id=${fixture.shopA.id}`);
  assert.equal(shopAProducts.response.status, 200);
  assert.deepEqual(shopAProducts.data.map((product) => product.id), [fixture.productA.id]);
  assert.equal(shopAProducts.data[0].barbershop_id, fixture.shopA.id);

  const shopBProducts = await request(`/products?barbershop_id=${fixture.shopB.id}`);
  assert.equal(shopBProducts.response.status, 200);
  assert.deepEqual(shopBProducts.data.map((product) => product.id), [fixture.productB.id]);
  assert.equal(shopBProducts.data[0].barbershop_id, fixture.shopB.id);
});

test("legacy portfolio photos are returned without an inferred professional", async () => {
  const result = await request("/portfolio");
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.data, [{
    id: fixture.portfolioPhotoId,
    image_url: "https://example.test/legacy-photo.jpg",
    label: "Foto legada",
    sort_order: 1,
    professional_id: null,
  }]);

  const scoped = await request(`/portfolio?barbershop_id=${fixture.shopA.id}`);
  assert.equal(scoped.response.status, 200);
  assert.deepEqual(scoped.data.map((photo) => photo.id), [fixture.assignedPortfolioPhotoId]);
  assert.equal(scoped.data[0].barbershop_id, fixture.shopA.id);
  assert.equal(scoped.data[0].professional_name, "Profissional A");
  const otherShop = await request(`/portfolio?barbershop_id=${fixture.shopB.id}`);
  assert.deepEqual(otherShop.data, []);

  const invalid = await request("/portfolio?barbershop_id=invalid");
  assert.equal(invalid.response.status, 400);
  const missing = await request("/portfolio?barbershop_id=999999");
  assert.equal(missing.response.status, 404);
});

test("active barbershops without an owner remain hidden from public endpoints", async () => {
  const list = await request("/barbershops");
  assert.equal(list.response.status, 200);
  assert.equal(list.data.some((shop) => shop.id === fixture.unassignedShopId), false);
  const visibleShop = list.data.find((shop) => shop.id === fixture.shopA.id);
  assert.equal(visibleShop.business_type, "barbershop");
  assert.equal(visibleShop.logo_url, null);

  const detail = await request(`/barbershops/${fixture.unassignedShopId}`);
  assert.equal(detail.response.status, 404);
});

test("availability is built from schedules, breaks, and existing bookings", async () => {
  const result = await request(
    `/bookings/available?barbershop_id=${fixture.shopA.id}`
      + `&service_id=${fixture.serviceA.id}`
      + `&professional_id=${fixture.professional.id}&date=${testDate}`,
  );
  assert.equal(result.response.status, 200);
  assert.ok(result.data.slots.includes("09:00"));
  assert.ok(result.data.taken.includes("09:00"));
  assert.ok(result.data.taken.includes("12:00"));
  assert.ok(result.data.available.includes("10:00"));
});

test("monthly agenda and earnings are scoped and exclude travel fees", async () => {
  await pool.query(
    `INSERT INTO bookings (
       barbershop_id, service_id, client_user_id, professional_id,
       client_name, client_phone, confirmation_code, booking_date, booking_time,
       location, status, price_cents_snapshot, duration_minutes_snapshot,
       home_address, travel_distance_meters, home_fee_cents
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '10:00',
             'home', 'completed', 2500, 30, $9, 3500, 1000)`,
    [
      fixture.shopA.id,
      fixture.serviceA.id,
      fixture.client.id,
      fixture.professional.id,
      fixture.client.name,
      fixture.client.phone,
      "earnings1",
      testDate,
      "Rua de teste, 20",
    ]
  );
  const month = testDate.slice(0, 7);
  const adminToken = await login(fixture.adminA.email);
  const professionalToken = await login(fixture.professionalUser.phone, "phone");
  const [agenda, adminEarnings, professionalEarnings, professionalAgenda] = await Promise.all([
    request(`/admin/bookings?month=${month}`, { token: adminToken }),
    request(`/admin/earnings?month=${month}`, { token: adminToken }),
    request(`/professional/earnings?month=${month}`, { token: professionalToken }),
    request(`/professional/bookings?month=${month}`, { token: professionalToken }),
  ]);
  assert.equal(agenda.response.status, 200);
  assert.ok(agenda.data.some((booking) => booking.confirmation_code === "earnings1"));
  assert.deepEqual(
    [adminEarnings.data.total_cents, adminEarnings.data.completed_count],
    [2500, 1],
  );
  assert.deepEqual(
    [professionalEarnings.data.total_cents, professionalEarnings.data.completed_count],
    [2500, 1],
  );
  assert.equal(professionalAgenda.response.status, 200);
});

test("valid booking is persisted and duplicate professional slot is rejected", async () => {
  const token = await login(fixture.client.phone, "phone");
  const body = {
    barbershop_id: fixture.shopA.id,
    service_id: fixture.serviceA.id,
    professional_id: fixture.professional.id,
    date: testDate,
    time: "10:00",
    location: "barbershop",
  };
  const first = await request("/bookings", { method: "POST", token, body });
  assert.equal(first.response.status, 201);
  assert.equal(first.data.status, "pending");
  assert.equal(first.data.barbershop_id, fixture.shopA.id);
  assert.equal(first.data.service_id, fixture.serviceA.id);
  assert.equal(typeof first.data.confirmation_code, "string");

  const duplicate = await request("/bookings", { method: "POST", token, body });
  assert.equal(duplicate.response.status, 409);
});

test("booking confirmation requires the matching code", async () => {
  const found = await request(`/bookings/${fixture.bookingA.id}?code=test-a`);
  assert.equal(found.response.status, 200);
  assert.equal(found.data.id, fixture.bookingA.id);
  assert.equal(found.data.barbershop_id, fixture.shopA.id);

  const missingCode = await request(`/bookings/${fixture.bookingA.id}`);
  assert.equal(missingCode.response.status, 400);

  const incorrectCode = await request(
    `/bookings/${fixture.bookingA.id}?code=incorrect`
  );
  assert.equal(incorrectCode.response.status, 404);
  assert.deepEqual(incorrectCode.data, { message: "Agendamento não encontrado." });
});

test("booking chat is isolated and notification is readable by the client", async () => {
  const clientToken = await login(fixture.client.phone, "phone");
  const professionalToken = await login(fixture.professionalUser.phone, "phone");
  const adminToken = await login(fixture.adminA.email);

  const created = await request("/bookings", {
    method: "POST",
    token: clientToken,
    body: {
      barbershop_id: fixture.shopA.id,
      service_id: fixture.serviceA.id,
      professional_id: fixture.professional.id,
      date: testDate,
      time: "10:00",
      location: "barbershop",
    },
  });
  assert.equal(created.response.status, 201);

  const clientPost = await request(
    `/communication/bookings/${created.data.id}/messages`,
    {
      method: "POST",
      token: clientToken,
      body: { body: "Posso chegar 10 minutos antes?" },
    },
  );
  assert.equal(clientPost.response.status, 201);

  const professionalList = await request(
    `/communication/bookings/${created.data.id}/messages`,
    { token: professionalToken },
  );
  assert.equal(professionalList.response.status, 200);
  assert.equal(professionalList.data.length, 1);

  const adminList = await request(
    `/communication/bookings/${created.data.id}/messages`,
    { token: adminToken },
  );
  assert.equal(adminList.response.status, 200);

  const otherClientToken = await login(
    (await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ('Outro cliente', 'other-chat@test.local', '11999990089', $1, 'client')
       RETURNING phone`,
      [await bcrypt.hash(testPassword, 4)],
    )).rows[0].phone,
    "phone",
  );
  const denied = await request(
    `/communication/bookings/${created.data.id}/messages`,
    { token: otherClientToken },
  );
  assert.equal(denied.response.status, 404);

  const notifications = await request("/communication/notifications", {
    token: clientToken,
  });
  assert.equal(notifications.response.status, 200);
  assert.ok(notifications.data.some((item) => item.booking_id === created.data.id));

  const professionalNotifications = await request("/communication/notifications", {
    token: professionalToken,
  });
  assert.ok(professionalNotifications.data.some(
    (item) => item.booking_id === created.data.id && item.title === "Novo agendamento"
  ));
  const adminNotifications = await request("/communication/notifications", {
    token: adminToken,
  });
  assert.ok(adminNotifications.data.some(
    (item) => item.booking_id === created.data.id && item.title === "Novo agendamento"
  ));
});

test("home estimate and booking snapshot use mocked route distance and shop fee", async () => {
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.OPENROUTESERVICE_API_KEY;
  process.env.OPENROUTESERVICE_API_KEY = "test-only-key";
  let routeDistance = 3500;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/geocode/search")) {
      assert.equal(url.searchParams.get("text"), "Rua de teste, 20, Curitiba");
      return new Response(JSON.stringify({
        features: [{ geometry: { coordinates: [-49.27, -25.43] } }],
      }), { status: 200 });
    }
    if (url.pathname.endsWith("/v2/directions/driving-car")) {
      assert.equal(options.headers.Authorization, "test-only-key");
      return new Response(JSON.stringify({
        routes: [{ summary: { distance: routeDistance } }],
      }), { status: 200 });
    }
    return originalFetch(input, options);
  };

  try {
    const token = await login(fixture.client.phone, "phone");
    const estimate = await request("/bookings/home-estimate", {
      method: "POST",
      token,
      body: {
        barbershop_id: fixture.shopA.id,
        address: "Rua de teste, 20, Curitiba",
      },
    });
    assert.equal(estimate.response.status, 200);
    assert.equal(estimate.data.distance_meters, 3500);
    assert.equal(estimate.data.home_fee_cents, 1000);

    const booking = await request("/bookings", {
      method: "POST",
      token,
      body: {
        barbershop_id: fixture.shopA.id,
        service_id: fixture.serviceA.id,
        professional_id: fixture.professional.id,
        date: testDate,
        time: "10:00",
        location: "home",
        home_address: "Rua de teste, 20, Curitiba",
      },
    });
    assert.equal(booking.response.status, 201);
    assert.equal(booking.data.travel_distance_meters, 3500);
    assert.equal(booking.data.home_fee_cents, 1000);
    assert.equal(booking.data.home_address, "Rua de teste, 20, Curitiba");

    routeDistance = 20000;
    const outOfRange = await request("/bookings/home-estimate", {
      method: "POST",
      token,
      body: {
        barbershop_id: fixture.shopA.id,
        address: "Rua de teste, 20, Curitiba",
      },
    });
    assert.equal(outOfRange.response.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.OPENROUTESERVICE_API_KEY;
    else process.env.OPENROUTESERVICE_API_KEY = previousKey;
  }
});

test("general manager manages units and admin links without accessing booking details", async () => {
  const token = await login(fixture.generalManager.email);
  const deniedAdminRoute = await request(`/admin/bookings?date=${testDate}`, { token });
  assert.equal(deniedAdminRoute.response.status, 403);

  const unitList = await request("/general-manager/barbershops", { token });
  assert.equal(unitList.response.status, 200);
  assert.ok(unitList.data.some((shop) => shop.id === fixture.unassignedShopId));
  assert.equal("client_name" in unitList.data[0], false);
  assert.equal("booking_date" in unitList.data[0], false);
  assert.equal("bookings" in unitList.data[0], false);
  assert.equal("owner_name" in unitList.data[0], false);
  assert.equal("owner_email" in unitList.data[0], false);
  const passwordHash = await bcrypt.hash(testPassword, 4);
  const availableAdmin = await insertUser(
    "Admin disponível",
    "available-admin@test.local",
    "admin",
    passwordHash,
  );
  const candidates = await request("/general-manager/admin-candidates", { token });
  assert.equal(candidates.response.status, 200);
  assert.deepEqual(candidates.data, [{ id: availableAdmin.id, assigned_barbershop_id: null }]);
  const created = await request("/general-manager/barbershops", {
    method: "POST",
    token,
    body: {
      name: "Unidade gerenciada",
      address: "Rua de teste, 99, Curitiba - PR",
      business_type: "salon",
      logo_url: "https://example.test/logo.png",
      latitude: -25.43,
      longitude: -49.27,
      primary_color: "#112233",
      accent_color: "#445566",
      owner_id: availableAdmin.id,
    },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.owner_id, availableAdmin.id);

  const duplicateAssignment = await request(`/general-manager/barbershops/${fixture.shopA.id}`, {
    method: "PATCH",
    token,
    body: { owner_id: availableAdmin.id },
  });
  assert.equal(duplicateAssignment.response.status, 400);

  const deactivated = await request(`/general-manager/barbershops/${created.data.id}`, {
    method: "PATCH",
    token,
    body: { active: false },
  });
  assert.equal(deactivated.response.status, 200);
  assert.equal(deactivated.data.active, false);

  const forbidden = await request("/general-manager/barbershops", {
    token: await login(fixture.adminA.email),
  });
  assert.equal(forbidden.response.status, 403);
});

test("admin catalog endpoints are scoped to the admin's barbershop", async () => {
  const tokenA = await login(fixture.adminA.email);
  const tokenB = await login(fixture.adminB.email);

  const services = await request("/admin/services", { token: tokenA });
  assert.equal(services.response.status, 200);
  assert.deepEqual(services.data.map((service) => service.id), [fixture.serviceA.id]);

  const createdService = await request("/admin/services", {
    method: "POST",
    token: tokenA,
    body: {
      name: "Barba premium",
      icon: "✂",
      description: "Serviço exclusivo",
      price_cents: 3200,
      duration_minutes: 45,
    },
  });
  assert.equal(createdService.response.status, 201);
  const foreignService = await request(`/admin/services/${fixture.serviceB.id}`, {
    method: "PATCH",
    token: tokenA,
    body: { active: false },
  });
  assert.equal(foreignService.response.status, 404);

  const createdProduct = await request("/admin/products", {
    method: "POST",
    token: tokenA,
    body: {
      image_url: "https://example.test/new-product.jpg",
      name: "Pomada nova",
      brand: "Marca local",
      price_cents: 4500,
    },
  });
  assert.equal(createdProduct.response.status, 201);
  const foreignProduct = await request(`/admin/products/${fixture.productB.id}`, {
    method: "PATCH",
    token: tokenA,
    body: { active: false },
  });
  assert.equal(foreignProduct.response.status, 404);

  const createdPhoto = await request("/admin/portfolio", {
    method: "POST",
    token: tokenA,
    body: {
      image_url: "https://example.test/new-cut.jpg",
      label: "Corte clássico",
      sort_order: 2,
      professional_id: fixture.professional.id,
    },
  });
  assert.equal(createdPhoto.response.status, 201);
  const deniedPhotoDelete = await request(`/admin/portfolio/${createdPhoto.data.id}`, {
    method: "DELETE",
    token: tokenB,
  });
  assert.equal(deniedPhotoDelete.response.status, 404);
  const ownPhotoDelete = await request(`/admin/portfolio/${createdPhoto.data.id}`, {
    method: "DELETE",
    token: tokenA,
  });
  assert.equal(ownPhotoDelete.response.status, 204);
});

test("admin can edit professional profile, services, schedules, and active state", async () => {
  const token = await login(fixture.adminA.email);
  const result = await request(`/admin/professionals/${fixture.professional.id}`, {
    method: "PATCH",
    token,
    body: {
      name: "Profissional atualizado",
      photo_url: "https://example.test/professional.jpg",
      description: "Especialista em cortes",
      active: false,
      service_ids: [fixture.serviceA.id],
      schedules: [{
        day_of_week: new Date(`${testDate}T00:00:00Z`).getUTCDay(),
        start_time: "10:00",
        end_time: "16:00",
        breaks: [{ start_time: "12:00", end_time: "12:30" }],
      }],
    },
  });
  assert.equal(result.response.status, 200);

  const professionals = await request("/admin/professionals", { token });
  assert.equal(professionals.response.status, 200);
  assert.equal(professionals.data[0].name, "Profissional atualizado");
  assert.equal(professionals.data[0].photo_url, "https://example.test/professional.jpg");
  assert.equal(professionals.data[0].active, false);
  assert.equal(professionals.data[0].schedules[0].start_time, "10:00");

  const foreignEdit = await request(`/admin/professionals/${fixture.professional.id}`, {
    method: "PATCH",
    token: await login(fixture.adminB.email),
    body: {
      name: "Tentativa externa",
      photo_url: null,
      description: null,
      active: true,
      service_ids: [fixture.serviceA.id],
      schedules: [{ day_of_week: 1, start_time: "09:00", end_time: "12:00", breaks: [] }],
    },
  });
  assert.equal(foreignEdit.response.status, 404);
});

test("professional may add or remove availability blocks but not over active bookings", async () => {
  const token = await login(fixture.professionalUser.phone, "phone");
  const month = testDate.slice(0, 7);
  const conflict = await request("/professional/unavailability", {
    method: "POST",
    token,
    body: {
      starts_at: `${testDate}T09:15`,
      ends_at: `${testDate}T09:45`,
      reason: "Compromisso pessoal",
    },
  });
  assert.equal(conflict.response.status, 409);

  const created = await request("/professional/unavailability", {
    method: "POST",
    token,
    body: {
      starts_at: `${testDate}T10:00`,
      ends_at: `${testDate}T10:30`,
      reason: "Compromisso pessoal",
    },
  });
  assert.equal(created.response.status, 201);

  const list = await request(`/professional/unavailability?month=${month}`, { token });
  assert.equal(list.response.status, 200);
  assert.ok(list.data.some((block) => block.id === created.data.id));

  const removed = await request(`/professional/unavailability/${created.data.id}`, {
    method: "DELETE",
    token,
  });
  assert.equal(removed.response.status, 204);

  const denied = await request(`/professional/unavailability/${created.data.id}`, {
    method: "DELETE",
    token: await login(fixture.client.phone, "phone"),
  });
  assert.equal(denied.response.status, 403);
});
