// src/services/api.js
const rawApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const API_BASE_URL =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1' &&
  rawApiUrl.includes('localhost')
    ? rawApiUrl.replace('localhost', window.location.hostname)
    : rawApiUrl;

// Đường dẫn đăng nhập cổng nội bộ
const INTERNAL_LOGIN_PATH = '/he-thong/dang-nhap-quantri';
// Đường dẫn đăng nhập website khách hàng
const CUSTOMER_LOGIN_PATH = '/login';

export async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('car_rental_token');

  const { headers: requestHeaders = {}, ...requestOptions } = options;

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...requestOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...requestHeaders,
    },
  });

  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: 'Phản hồi từ máy chủ không hợp lệ' };
  }

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('car_rental_token');
      localStorage.removeItem('car_rental_user');
      window.dispatchEvent(new Event('car-rental-session-expired'));

      const currentPath = window.location.pathname;
      const isAdminPath =
        currentPath.startsWith('/admin') || currentPath.startsWith('/staff');
      const isStaffPath = currentPath.startsWith('/nhan-vien');
      const isInternalPortal = isAdminPath || isStaffPath;

      // Redirect về đúng trang đăng nhập theo khu vực
      const redirectTarget = encodeURIComponent(currentPath + window.location.search);
      if (isInternalPortal && currentPath !== INTERNAL_LOGIN_PATH) {
        window.location.href = `${INTERNAL_LOGIN_PATH}?redirect=${redirectTarget}`;
      } else if (!isInternalPortal && currentPath !== CUSTOMER_LOGIN_PATH) {
        // Với website khách hàng chỉ redirect nếu đang ở trang yêu cầu auth
        // (không redirect từ trang công khai)
      }
    }
    const message = payload?.message || 'Yêu cầu không thành công';
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return payload;
}
