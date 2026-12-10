import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import AboutPage from './pages/AboutPage';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import VehiclesPage from './pages/VehiclesPage';
import VehicleDetailPage from './pages/VehicleDetailPage';
import AuthPage from './pages/AuthPage';
import BookingJourneyPage from './pages/BookingJourneyPage';
import MyBookingsPage from './pages/MyBookingsPage';
import CustomerAccountPage from './pages/CustomerAccountPage';
import VnpayReturnPage from './pages/VnpayReturnPage';

// Cổng nội bộ
import TrangDangNhapNoiBo from './he-thong/TrangDangNhapNoiBo';

// Admin imports (chỉ dành cho ADMIN)
import AdminLayout from './admin/layouts/AdminLayout';
import DashboardPage from './admin/pages/DashboardPage';
import EmployeesPage from './admin/pages/EmployeesPage';
import AdminCustomersPage from './admin/pages/AdminCustomersPage';
import AdminVehiclesPage from './admin/pages/AdminVehiclesPage';
import AdminContractsPage from './admin/pages/AdminContractsPage';
import AdminPaymentsPage from './admin/pages/AdminPaymentsPage';
import AdminHandoversPage from './admin/pages/AdminHandoversPage';
import AdminMaintenancePage from './admin/pages/AdminMaintenancePage';
import AdminInventoryPage from './admin/pages/AdminInventoryPage';

// Staff imports (chỉ dành cho NHAN_VIEN)
import StaffLayout from './nhan-vien/layouts/StaffLayout';
import StaffBookingsPage from './admin/pages/StaffBookingsPage';

import ProtectedAdminRoute from './components/ProtectedAdminRoute';
import ProtectedStaffRoute from './components/ProtectedStaffRoute';

import './App.css';

function PublicLayoutWrapper() {
  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* ===== WEBSITE KHÁCH HÀNG ===== */}
          <Route element={<PublicLayoutWrapper />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/vehicles" element={<VehiclesPage />} />
            <Route path="/vehicles/:id" element={<VehicleDetailPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/register" element={<AuthPage />} />
            <Route path="/booking" element={<BookingJourneyPage />} />
            <Route path="/tai-khoan" element={<CustomerAccountPage />} />
            <Route path="/my-bookings" element={<MyBookingsPage />} />
            <Route path="/my-bookings/:bookingId" element={<MyBookingsPage />} />
            <Route path="/don-cua-toi" element={<MyBookingsPage />} />
            <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
          </Route>

          {/* ===== CỔNG NỘI BỘ: Trang đăng nhập chung cho Admin & NhanVien ===== */}
          <Route path="/he-thong/dang-nhap-quantri" element={<TrangDangNhapNoiBo />} />

          {/* ===== KHU VỰC ADMIN (chỉ vai trò ADMIN) ===== */}
          <Route element={<ProtectedAdminRoute />}>
            <Route element={<AdminLayout />}>
              <Route
                path="/admin"
                element={
                  <ProtectedAdminRoute requiredPermissions={['XEM_TONG_QUAN']} redirectIfNoDashboard>
                    <DashboardPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/nhan-vien"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_NHAN_VIEN']}>
                    <EmployeesPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/khach-hang"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_DON_THUE', 'BAN_GIAO_XE']}>
                    <AdminCustomersPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/xe"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_XE', 'XEM_XE']}>
                    <AdminVehiclesPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/don-thue"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_DON_THUE']}>
                    <StaffBookingsPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/don-thue/:bookingId"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_DON_THUE']}>
                    <StaffBookingsPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/hop-dong"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_HOP_DONG', 'XEM_HOP_DONG']}>
                    <AdminContractsPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/thanh-toan"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_THANH_TOAN']}>
                    <AdminPaymentsPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/ban-giao-xe"
                element={
                  <ProtectedAdminRoute requiredPermissions={['BAN_GIAO_XE']}>
                    <AdminHandoversPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/bao-tri"
                element={
                  <ProtectedAdminRoute requiredPermissions={['BAO_TRI_XE']}>
                    <AdminMaintenancePage />
                  </ProtectedAdminRoute>
                }
              />
              <Route
                path="/admin/kho"
                element={
                  <ProtectedAdminRoute requiredPermissions={['QUAN_LY_KHO']}>
                    <AdminInventoryPage />
                  </ProtectedAdminRoute>
                }
              />
              <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
            </Route>
          </Route>

          {/* ===== KHU VỰC NHÂN VIÊN (chỉ vai trò NHAN_VIEN) ===== */}
          <Route element={<ProtectedStaffRoute />}>
            <Route element={<StaffLayout />}>
              <Route
                path="/nhan-vien/don-thue"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_DON_THUE']}>
                    <StaffBookingsPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/don-thue/:bookingId"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_DON_THUE']}>
                    <StaffBookingsPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/hop-dong"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_HOP_DONG', 'XEM_HOP_DONG']}>
                    <AdminContractsPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/thanh-toan"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_THANH_TOAN']}>
                    <AdminPaymentsPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/ban-giao-xe"
                element={
                  <ProtectedStaffRoute requiredPermissions={['BAN_GIAO_XE']}>
                    <AdminHandoversPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/bao-tri"
                element={
                  <ProtectedStaffRoute requiredPermissions={['BAO_TRI_XE']}>
                    <AdminMaintenancePage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/kho"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_KHO']}>
                    <AdminInventoryPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/xe"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_XE', 'XEM_XE']}>
                    <AdminVehiclesPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/khach-hang"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_DON_THUE', 'BAN_GIAO_XE']}>
                    <AdminCustomersPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/nhan-vien/nhan-vien"
                element={
                  <ProtectedStaffRoute requiredPermissions={['QUAN_LY_NHAN_VIEN']}>
                    <EmployeesPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route path="/nhan-vien" element={<Navigate to="/nhan-vien/don-thue" replace />} />
              <Route path="/nhan-vien/*" element={<Navigate to="/nhan-vien/don-thue" replace />} />
            </Route>
          </Route>

          {/* ===== ROUTES CŨ TƯƠNG THÍCH (tránh lỗi 404) ===== */}
          {/* /staff/* redirect về /nhan-vien/* để tương thích ngược */}
          <Route path="/staff/bookings/:bookingId" element={<Navigate to="/nhan-vien/don-thue/:bookingId" replace />} />
          <Route path="/staff/bookings" element={<Navigate to="/nhan-vien/don-thue" replace />} />
          <Route path="/staff" element={<Navigate to="/nhan-vien/don-thue" replace />} />
          <Route path="/staff/*" element={<Navigate to="/nhan-vien/don-thue" replace />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
