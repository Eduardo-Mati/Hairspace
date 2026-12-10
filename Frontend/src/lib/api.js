import {
  ADMIN_SESSION_EXPIRED_EVENT,
  clearAdminSession,
  readAdminSession,
} from './adminSession';
import {
  CLIENT_SESSION_EXPIRED_EVENT,
  clearClientSession,
  readClientSession,
} from './clientSession';
import {
  clearProfessionalSession,
  PROFESSIONAL_SESSION_EXPIRED_EVENT,
  readProfessionalSession,
} from './professionalSession';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function request(path, options = {}) {
  const { auth = false, ...fetchOptions } = options;
  const headers = { 'Content-Type': 'application/json', ...fetchOptions.headers };

  if (auth) {
    const isClient = auth === 'client';
    const isProfessional = auth === 'professional';
    const session = isClient
      ? readClientSession()
      : isProfessional ? readProfessionalSession() : readAdminSession();
    if (!session) {
      window.dispatchEvent(new Event(
        isClient
          ? CLIENT_SESSION_EXPIRED_EVENT
          : isProfessional
            ? PROFESSIONAL_SESSION_EXPIRED_EVENT
            : ADMIN_SESSION_EXPIRED_EVENT,
      ));
      const error = new Error(
        isClient
          ? 'Sua sessão de cliente expirou. Entre novamente.'
          : isProfessional
            ? 'Sua sessão profissional expirou. Entre novamente.'
            : 'Sua sessão administrativa expirou. Entre novamente.',
      );
      error.status = 401;
      throw error;
    }
    headers.Authorization = `Bearer ${session.token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...fetchOptions, headers });

  const data = await res.json().catch(() => null);

  if (auth && res.status === 401) {
    const isClient = auth === 'client';
    const isProfessional = auth === 'professional';
    if (isClient) clearClientSession();
    else if (isProfessional) clearProfessionalSession();
    else clearAdminSession();
    window.dispatchEvent(new Event(
      isClient
        ? CLIENT_SESSION_EXPIRED_EVENT
        : isProfessional
          ? PROFESSIONAL_SESSION_EXPIRED_EVENT
          : ADMIN_SESSION_EXPIRED_EVENT,
    ));
  }

  if (!res.ok) {
    const error = new Error(data?.message || 'Não foi possível falar com o servidor.');
    error.status = res.status;
    throw error;
  }

  return data;
}

export const api = {
  login: (credentials) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  registerClient: (credentials) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(credentials) }),
  getCurrentUser: () => request('/auth/me', { auth: 'client' }),
  updateClientProfile: (profile) => request('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(profile),
    auth: 'client',
  }),
  getBarbershops: () => request('/barbershops'),
  getBarbershop: (id) => request(`/barbershops/${encodeURIComponent(id)}`),
  getServices: () => request('/services'),
  getPortfolio: (barbershopId) => {
    const query = barbershopId
      ? `?${new URLSearchParams({ barbershop_id: String(barbershopId) })}`
      : '';
    return request(`/portfolio${query}`);
  },
  getProducts: (barbershopId) => {
    const query = new URLSearchParams({ barbershop_id: String(barbershopId) });
    return request(`/products?${query}`);
  },

  getBarbershopProfessionals: (barbershopId, serviceId) => {
    const query = new URLSearchParams({ service_id: String(serviceId) });
    return request(`/barbershops/${encodeURIComponent(barbershopId)}/professionals?${query}`);
  },
  getAvailableSlots: (barbershopId, serviceId, professionalId, date) => {
    const query = new URLSearchParams({
      barbershop_id: String(barbershopId),
      service_id: String(serviceId),
      professional_id: String(professionalId),
      date,
    });
    return request(`/bookings/available?${query}`);
  },
  estimateHomeService: (barbershopId, address) => request('/bookings/home-estimate', {
    method: 'POST',
    body: JSON.stringify({ barbershop_id: barbershopId, address }),
    auth: 'client',
  }),
  createBooking: (booking) =>
    request('/bookings', {
      method: 'POST',
      body: JSON.stringify(booking),
      auth: 'client',
    }),
  getBooking: (id, code) => request(`/bookings/${id}?code=${encodeURIComponent(code)}`),
  getClientBookings: () => request('/bookings/mine', { auth: 'client' }),
  cancelClientBooking: (id) => request(`/bookings/${id}/cancel`, {
    method: 'PATCH',
    auth: 'client',
  }),
  respondToReschedule: (id, accept) => request(`/bookings/${id}/reschedule-response`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
    auth: 'client',
  }),
  getAdminBarbershop: () => request('/admin/barbershop', { auth: true }),
  updateAdminBarbershop: (barbershop) => request('/admin/barbershop', {
    method: 'PATCH',
    body: JSON.stringify(barbershop),
    auth: true,
  }),
  getAdminBookings: (date) => {
    const query = new URLSearchParams({ date });
    return request(`/admin/bookings?${query}`, { auth: true });
  },
  getAdminBookingsForMonth: (month) => {
    const query = new URLSearchParams({ month });
    return request(`/admin/bookings?${query}`, { auth: true });
  },
  updateAdminBookingStatus: (id, status, proposal = {}) => request(`/admin/bookings/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...proposal }),
    auth: true,
  }),
  getAdminProfessionals: () => request('/admin/professionals', { auth: true }),
  createAdminProfessional: (professional) => request('/admin/professionals', {
    method: 'POST',
    body: JSON.stringify(professional),
    auth: true,
  }),
  updateAdminProfessional: (id, professional) => request(`/admin/professionals/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(professional),
    auth: true,
  }),
  getAdminServices: () => request('/admin/services', { auth: true }),
  createAdminService: (service) => request('/admin/services', {
    method: 'POST',
    body: JSON.stringify(service),
    auth: true,
  }),
  updateAdminService: (id, service) => request(`/admin/services/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(service),
    auth: true,
  }),
  getAdminProducts: () => request('/admin/products', { auth: true }),
  createAdminProduct: (product) => request('/admin/products', {
    method: 'POST',
    body: JSON.stringify(product),
    auth: true,
  }),
  updateAdminProduct: (id, product) => request(`/admin/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(product),
    auth: true,
  }),
  getAdminPortfolio: () => request('/admin/portfolio', { auth: true }),
  getAdminPortfolioProfessionals: () => request('/admin/portfolio-professionals', { auth: true }),
  createAdminPortfolioPhoto: (photo) => request('/admin/portfolio', {
    method: 'POST',
    body: JSON.stringify(photo),
    auth: true,
  }),
  updateAdminPortfolioPhoto: (id, photo) => request(`/admin/portfolio/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(photo),
    auth: true,
  }),
  deleteAdminPortfolioPhoto: (id) => request(`/admin/portfolio/${id}`, {
    method: 'DELETE',
    auth: true,
  }),
  getGeneralManagerBarbershops: () => request('/general-manager/barbershops', { auth: true }),
  getGeneralManagerAdminCandidates: (barbershopId) => {
    const query = barbershopId
      ? `?${new URLSearchParams({ barbershop_id: String(barbershopId) })}`
      : '';
    return request(`/general-manager/admin-candidates${query}`, { auth: true });
  },
  createGeneralManagerBarbershop: (barbershop) => request('/general-manager/barbershops', {
    method: 'POST',
    body: JSON.stringify(barbershop),
    auth: true,
  }),
  updateGeneralManagerBarbershop: (id, barbershop) => request(`/general-manager/barbershops/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(barbershop),
    auth: true,
  }),
  getProfessionalBookings: (month) => {
    const query = new URLSearchParams({ month });
    return request(`/professional/bookings?${query}`, { auth: 'professional' });
  },
  getProfessionalEarnings: (month) => {
    const query = new URLSearchParams({ month });
    return request(`/professional/earnings?${query}`, { auth: 'professional' });
  },
  updateProfessionalBooking: (id, status, proposal = {}) => request(
    `/professional/bookings/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, ...proposal }),
      auth: 'professional',
    },
  ),
  getProfessionalUnavailability: (month) => {
    const query = new URLSearchParams({ month });
    return request(`/professional/unavailability?${query}`, { auth: 'professional' });
  },
  createProfessionalUnavailability: (unavailability) => request('/professional/unavailability', {
    method: 'POST',
    body: JSON.stringify(unavailability),
    auth: 'professional',
  }),
  deleteProfessionalUnavailability: (id) => request(`/professional/unavailability/${id}`, {
    method: 'DELETE',
    auth: 'professional',
  }),
  getAdminEarnings: (month) => {
    const query = new URLSearchParams({ month });
    return request(`/admin/earnings?${query}`, { auth: true });
  },
  getNotifications: (role = 'client') => {
    const auth = role === 'professional' ? 'professional' : role === 'admin' ? true : 'client';
    return request('/communication/notifications', { auth });
  },
  markNotificationRead: (id, role = 'client') => {
    const auth = role === 'professional' ? 'professional' : role === 'admin' ? true : 'client';
    return request(`/communication/notifications/${id}/read`, { method: 'PATCH', auth });
  },
  markAllNotificationsRead: (role = 'client') => {
    const auth = role === 'professional' ? 'professional' : role === 'admin' ? true : 'client';
    return request('/communication/notifications/read-all', { method: 'PATCH', auth });
  },
  getBookingMessages: (bookingId) => request(
    `/communication/bookings/${bookingId}/messages`,
  ),
  getClientBookingMessages: (bookingId) => request(
    `/communication/bookings/${bookingId}/messages`,
    { auth: 'client' },
  ),
  postClientBookingMessage: (bookingId, body) => request(
    `/communication/bookings/${bookingId}/messages`,
    { method: 'POST', body: JSON.stringify({ body }), auth: 'client' },
  ),
  getProfessionalBookingMessages: (bookingId) => request(
    `/communication/bookings/${bookingId}/messages`,
    { auth: 'professional' },
  ),
  postProfessionalBookingMessage: (bookingId, body) => request(
    `/communication/bookings/${bookingId}/messages`,
    { method: 'POST', body: JSON.stringify({ body }), auth: 'professional' },
  ),
};
