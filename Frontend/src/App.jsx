import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HomeScreen }         from './Home/HomeScreen';
import { BarbershopScreen }   from './Barbershops/BarbershopScreen';
import { PortfolioScreen }    from './Portfolio/PortfolioScreen';
import { ProductsScreen }     from './Products/ProductsScreen';
import { BookingScreen }      from './Booking/BookingScreen';
import { ConfirmationScreen } from './Confirmation/ConfirmationScreen';
import { LoginScreen }        from './Authentication/Login';
import { AdminAuthProvider } from './Authentication/AdminAuthProvider';
import { useAdminAuth } from './Authentication/useAdminAuth';
import { AdminScreen }        from './Admin/AdminScreen';
import { GeneralManagerScreen } from './Admin/GeneralManagerScreen';
import { ClientAuthProvider } from './Authentication/ClientAuthProvider';
import { useClientAuth } from './Authentication/useClientAuth';
import { ClientLoginScreen } from './Authentication/ClientLogin';
import { ClientRegisterScreen } from './Authentication/ClientRegister';
import { ClientBookingsScreen } from './Booking/ClientBookingsScreen';
import { ClientProfileScreen } from './Authentication/ClientProfileScreen';
import { ProfessionalAuthProvider } from './Authentication/ProfessionalAuthProvider';
import { useProfessionalAuth } from './Authentication/useProfessionalAuth';
import { ProfessionalLoginScreen } from './Authentication/ProfessionalLogin';
import { ProfessionalScreen } from './Professional/ProfessionalScreen';

function RequireAdmin({ children }) {
  const { session } = useAdminAuth();
  if (session?.user?.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequireGeneralManager({ children }) {
  const { session } = useAdminAuth();
  if (session?.user?.role !== 'general_manager') {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequireClient({ children }) {
  const { session } = useClientAuth();
  const location = useLocation();
  if (session?.user?.role !== 'client') {
    return <Navigate to="/client/login" replace state={{ from: location }} />;
  }
  return children;
}

function RequireProfessional({ children }) {
  const { session } = useProfessionalAuth();
  const location = useLocation();
  if (session?.user?.role !== 'professional') {
    return <Navigate to="/professional/login" replace state={{ from: location }} />;
  }
  return children;
}

export default function App() {
  return (
    <AdminAuthProvider>
      <ClientAuthProvider>
        <ProfessionalAuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/"             element={<HomeScreen />} />
              <Route path="/login"        element={<LoginScreen />} />
              <Route path="/client/login" element={<ClientLoginScreen />} />
              <Route path="/client/register" element={<ClientRegisterScreen />} />
              <Route
                path="/client/bookings"
                element={<RequireClient><ClientBookingsScreen /></RequireClient>}
              />
              <Route
                path="/client/profile"
                element={<RequireClient><ClientProfileScreen /></RequireClient>}
              />
              <Route
                path="/admin"
                element={<RequireAdmin><AdminScreen /></RequireAdmin>}
              />
              <Route
                path="/general-manager"
                element={<RequireGeneralManager><GeneralManagerScreen /></RequireGeneralManager>}
              />
              <Route path="/professional/login" element={<ProfessionalLoginScreen />} />
              <Route
                path="/professional"
                element={<RequireProfessional><ProfessionalScreen /></RequireProfessional>}
              />
              <Route path="/barbershops/:barbershopId" element={<BarbershopScreen />} />
              <Route
                path="/barbershops/:barbershopId/services/:serviceId/booking"
                element={<RequireClient><BookingScreen /></RequireClient>}
              />
              <Route path="/services"     element={<Navigate to="/" replace />} />
              <Route path="/booking"      element={<Navigate to="/" replace />} />
              <Route path="/portfolio"    element={<PortfolioScreen />} />
              <Route path="/barbershops/:barbershopId/products" element={<ProductsScreen />} />
              <Route path="/products"     element={<Navigate to="/" replace />} />
              <Route path="/confirmation" element={<ConfirmationScreen />} />
              <Route path="/confirmation/:bookingId" element={<ConfirmationScreen />} />
            </Routes>
          </BrowserRouter>
        </ProfessionalAuthProvider>
      </ClientAuthProvider>
    </AdminAuthProvider>
  );
}
