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

async function request(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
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
  const productA = await insertProduct(shopA.id, "Produto A");
  await insertProduct(shopA.id, "Produto inativo", false);
  const productB = await insertProduct(shopB.id, "Produto B");
  const { rows: photoRows } = await pool.query(
    `INSERT INTO portfolio_photos (image_url, label, sort_order)
     VALUES ($1, $2, $3)
     RETURNING id`,
    ["https://example.test/legacy-photo.jpg", "Foto legada", 1]
  );
  const bookingA = await insertBooking(shopA.id, serviceA.id, "Cliente da A", "09h", "test-a");
  const bookingB = await insertBooking(shopB.id, serviceB.id, "Cliente da B", "09h", "test-b");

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
  await pool.query(
    `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
     VALUES ($1, $2, $3)`,
    [fixture.professional.id, fixture.serviceA.id, fixture.shopA.id]
  );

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
        "10h",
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
  const result = await request("/bookings", {
    method: "POST",
    body: {
      barbershop_id: fixture.shopA.id,
      service_id: fixture.serviceB.id,
      name: "Reserva inválida",
      phone: "11999990001",
      date: testDate,
      time: "10h",
      location: "barbershop",
    },
  });

  assert.equal(result.response.status, 400);
  const { rows } = await pool.query(
    "SELECT count(*)::int AS count FROM bookings WHERE client_name = $1",
    ["Reserva inválida"]
  );
  assert.equal(rows[0].count, 0);
});

test("booking rejects a phone number longer than 11 digits", async () => {
  const result = await request("/bookings", {
    method: "POST",
    body: {
      barbershop_id: fixture.shopA.id,
      service_id: fixture.serviceA.id,
      name: "Telefone longo",
      phone: "119999900001",
      date: testDate,
      time: "10h",
      location: "barbershop",
    },
  });

  assert.equal(result.response.status, 400);
  const { rows } = await pool.query(
    "SELECT count(*)::int AS count FROM bookings WHERE client_name = $1",
    ["Telefone longo"]
  );
  assert.equal(rows[0].count, 0);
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

test("valid booking is persisted and duplicate shop/date/time is rejected", async () => {
  const body = {
    barbershop_id: fixture.shopA.id,
    service_id: fixture.serviceA.id,
    name: "Reserva válida",
    phone: "11999990002",
    date: testDate,
    time: "10h",
    location: "home",
  };
  const first = await request("/bookings", { method: "POST", body });
  assert.equal(first.response.status, 201);
  assert.equal(first.data.status, "pending");
  assert.equal(first.data.barbershop_id, fixture.shopA.id);
  assert.equal(first.data.service_id, fixture.serviceA.id);
  assert.equal(typeof first.data.confirmation_code, "string");

  const duplicate = await request("/bookings", { method: "POST", body });
  assert.equal(duplicate.response.status, 409);
});
