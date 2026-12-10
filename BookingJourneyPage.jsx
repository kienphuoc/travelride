import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { apiFetch } from '../services/api';
import ContractPreviewModal from '../components/ContractPreviewModal';
import DepositPaymentModal from '../components/DepositPaymentModal';
import vietnamProvinces from '../data/vietnamProvinces.json';

const DELIVERY_FEE = 100000;

function getDefaultCollateralAmount(vehicle) {
  if (Number(vehicle?.tien_the_chap) > 0) return Number(vehicle.tien_the_chap);
  const price = Number(vehicle?.gia_thue_ngay || 0);
  const seats = Number(vehicle?.so_cho || 5);
  if (price >= 1500000) return 15000000;
  if (seats >= 7 || price >= 1000000) return 10000000;
  return 5000000;
}

const LICENSE_CLASSES = [
  { value: 'B1', label: 'B1 — Ô tô số tự động đến 9 chỗ (xe 4–7 chỗ)' },
  { value: 'B2', label: 'B2 — Ô tô đến 9 chỗ (số sàn & tự động)' },
  { value: 'B', label: 'B — Ô tô đến 8 chỗ (không kể người lái)' },
  { value: 'C1', label: 'C1 — Ô tô tải đến 7,5 tấn & xe đến 8 chỗ' },
  { value: 'C', label: 'C — Ô tô tải & xe đến 9 chỗ' },
  { value: 'D1', label: 'D1 — Ô tô chở người từ 9 đến 16 chỗ' },
  { value: 'D2', label: 'D2 — Ô tô chở người từ 16 đến 29 chỗ' },
  { value: 'D', label: 'D — Ô tô chở người đến 30 chỗ' },
  { value: 'E', label: 'E — Ô tô chở người trên 30 chỗ' },
];

function parseSavedAddress(diaChi) {
  const empty = {
    thuong_tru_tinh: '',
    thuong_tru_duong: '',
    hien_tai_tinh: '',
    hien_tai_xa: '',
    hien_tai_duong: '',
  };
  if (!diaChi) return empty;
  const match = String(diaChi).match(/^Thường trú:\s*(.+?)\s*\|\s*Nơi ở hiện tại:\s*(.+)$/);
  if (!match) return empty;

  const permParts = match[1].split(',').map((s) => s.trim()).filter(Boolean);
  const currParts = match[2].split(',').map((s) => s.trim()).filter(Boolean);

  const permProvince = permParts.length >= 2 ? permParts[permParts.length - 1] : '';
  const permValid = vietnamProvinces.some((p) => p.name === permProvince);

  const currProvince = currParts.length >= 3 ? currParts[currParts.length - 1] : '';
  const currWard = currParts.length >= 3 ? currParts[currParts.length - 2] : '';
  const currProvinceObj = vietnamProvinces.find((p) => p.name === currProvince);
  const currWardValid = Boolean(currProvinceObj?.wards?.some((w) => w.name === currWard));

  return {
    thuong_tru_tinh: permValid ? permProvince : '',
    thuong_tru_duong: permValid ? permParts.slice(0, -1).join(', ') : '',
    hien_tai_tinh: currProvinceObj ? currProvince : '',
    hien_tai_xa: currWardValid ? currWard : '',
    hien_tai_duong: currWardValid ? currParts.slice(0, -2).join(', ') : '',
  };
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function SearchableSelect({ value, onChange, options, placeholder, disabled = false, required = false }) {
  const [open, setOpen] = useState(false);
  const query = normalizeSearchText(value);
  const filteredOptions = useMemo(() => {
    if (!query) return options;
    return options.filter((opt) => normalizeSearchText(opt.name).includes(query));
  }, [options, query]);

  return (
    <div className="searchable-select">
      <input
        type="text"
        value={value || ''}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
      />
      {open && !disabled ? (
        <ul className="searchable-select-list">
          {filteredOptions.length > 0 ? (
            filteredOptions.slice(0, 60).map((opt) => (
              <li
                key={opt.code}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(opt.name);
                  setOpen(false);
                }}
              >
                {opt.name}
              </li>
            ))
          ) : (
            <li className="searchable-select-empty">
              Không có trong danh sách — giữ giá trị tự nhập: "{value}"
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}

function composeAddress(form) {
  const permanent = `${String(form.thuong_tru_duong || '').trim()}, ${String(form.thuong_tru_tinh || '').trim()}`;
  const current = `${String(form.hien_tai_duong || '').trim()}, ${String(form.hien_tai_xa || '').trim()}, ${String(form.hien_tai_tinh || '').trim()}`;
  return `Thường trú: ${permanent} | Nơi ở hiện tại: ${current}`;
}

const profileFields = [
  ['ho_ten', 'Họ và tên', 'text'],
  ['so_dien_thoai', 'Số điện thoại', 'tel'],
  ['email', 'Email', 'email'],
  ['dia_chi', 'Địa chỉ', 'text'],
  ['so_cccd', 'Số CCCD', 'text'],
  ['so_gplx', 'Số giấy phép lái xe', 'text'],
  ['hang_gplx', 'Hạng giấy phép lái xe', 'text'],
  ['ngay_het_han_gplx', 'Ngày hết hạn GPLX', 'date'],
];

const requiredProfileFields = profileFields.map(([name]) => name).filter((name) => name !== 'email');

function formatDate(value) {
  if (!value) return '---';
  return new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatGearbox(val) {
  const v = String(val || '').toUpperCase().trim();
  if (v === 'TU_DONG') return 'Số tự động';
  if (v === 'SO_SAN') return 'Số sàn';
  return String(val || 'Số tự động').replace(/_/g, ' ');
}

function formatFuel(val) {
  const v = String(val || '').toUpperCase().trim();
  if (v === 'XANG') return 'Xăng';
  if (v === 'DAU') return 'Dầu';
  if (v === 'DIEN') return 'Điện';
  return String(val || 'Xăng').replace(/_/g, ' ');
}

function formatOrderStatus(status) {
  const map = {
    CHO_XAC_NHAN: 'Chờ xác nhận',
    CHO_DAT_COC: 'Chờ đặt cọc',
    DA_XAC_NHAN: 'Đã xác nhận',
    DANG_THUE: 'Đang thuê xe',
    HOAN_THANH: 'Hoàn thành',
    TU_CHOI: 'Từ chối',
    DA_HUY: 'Đã hủy',
  };
  const key = String(status || 'CHO_XAC_NHAN').toUpperCase().trim();
  return map[key] || key.replace(/_/g, ' ');
}

function profileIsComplete(profile) {
  if (!profile || !requiredProfileFields.every((field) => profile[field])) return false;
  if (!/^0\d{9}$/.test(String(profile.so_dien_thoai || '').trim())) return false;
  if (profile.email && !/^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(String(profile.email).trim())) return false;
  if (!/^\d{12}$/.test(String(profile.so_cccd || '').trim())) return false;
  if (!/^[A-Z0-9]{8,12}$/i.test(String(profile.so_gplx || '').trim())) return false;
  return new Date(`${String(profile.ngay_het_han_gplx).slice(0, 10)}T23:59:59`).getTime() > Date.now();
}

export default function BookingJourneyPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [draft] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('car_rental_booking') || 'null');
    } catch {
      return null;
    }
  });

  const [vehicle, setVehicle] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [order, setOrder] = useState(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [showContractModal, setShowContractModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [pickupMethod, setPickupMethod] = useState('TAI_BAI');
  const [deliveryProvince, setDeliveryProvince] = useState('');
  const [deliveryWard, setDeliveryWard] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [collateralMethod, setCollateralMethod] = useState('TIEN_MAT');

  const durationDays = useMemo(() => {
    if (!draft?.pickupDate || !draft?.returnDate) return 0;
    return Math.max(1, Math.ceil((new Date(draft.returnDate) - new Date(draft.pickupDate)) / 86400000));
  }, [draft]);

  const dailyPrice = Number(vehicle?.gia_thue_ngay || 0);
  const rentalBaseTotal = dailyPrice * durationDays;
  const deliveryFee = pickupMethod === 'GIAO_TAN_NHA' ? DELIVERY_FEE : 0;
  const estimatedTotal = rentalBaseTotal + deliveryFee;
  const depositAmount = Math.round((estimatedTotal * 0.3) / 1000) * 1000;
  const remainingAmount = estimatedTotal - depositAmount;
  const collateralAmount = collateralMethod === 'TIEN_MAT' ? getDefaultCollateralAmount(vehicle) : 0;

  useEffect(() => {
    if (!draft?.vehicleId) return;

    if (!user) {
      navigate('/login?redirect=%2Fbooking', { replace: true });
      return;
    }

    if (user.vai_tro !== 'KHACH_HANG') {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function loadBookingData() {
      try {
        const params = new URLSearchParams({
          start_date: draft.pickupDate,
          end_date: draft.returnDate,
        });

        const [vehicleResult, profileResult, availabilityResult] = await Promise.all([
          apiFetch(`/api/vehicles/${draft.vehicleId}`),
          apiFetch('/api/customers/me').catch((requestError) => {
            if (requestError.status === 404) return null;
            throw requestError;
          }),
          apiFetch(`/api/vehicles/${draft.vehicleId}/availability?${params}`).catch(() => ({
            data: { available: true },
          })),
        ]);

        if (cancelled) return;

        setVehicle(vehicleResult.data);
        const loadedProfile = profileResult?.data || null;
        setProfile(loadedProfile);
        setProfileForm({
          ho_ten: loadedProfile?.ho_ten || '',
          so_dien_thoai: loadedProfile?.so_dien_thoai || '',
          email: loadedProfile?.email || user.email || '',
          dia_chi: loadedProfile?.dia_chi || '',
          ...parseSavedAddress(loadedProfile?.dia_chi),
          so_cccd: loadedProfile?.so_cccd || '',
          so_gplx: loadedProfile?.so_gplx || '',
          hang_gplx: loadedProfile?.hang_gplx || '',
          ngay_het_han_gplx: String(loadedProfile?.ngay_het_han_gplx || '').slice(0, 10),
        });

        if (availabilityResult?.data && availabilityResult.data.available === false) {
          setIsAvailable(false);
          setError(availabilityResult.data.reason || 'Xe đã có lịch đặt trong khoảng thời gian này.');
        } else {
          setIsAvailable(true);
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadBookingData();
    return () => {
      cancelled = true;
    };
  }, [draft, navigate, user]);

  const currentProvinceWards = useMemo(() => {
    const selected = vietnamProvinces.find((p) => p.name === profileForm.hien_tai_tinh);
    return selected?.wards || [];
  }, [profileForm.hien_tai_tinh]);

  const deliveryProvinceWards = useMemo(() => {
    const selected = vietnamProvinces.find((p) => p.name === deliveryProvince);
    return selected?.wards || [];
  }, [deliveryProvince]);

  function validateProfile() {
    const sdt = String(profileForm.so_dien_thoai || '').trim();
    const email = String(profileForm.email || '').trim();
    const cccd = String(profileForm.so_cccd || '').trim();
    const gplx = String(profileForm.so_gplx || '').trim();

    if (
      !profileForm.ho_ten?.trim() ||
      !sdt ||
      !email ||
      !profileForm.thuong_tru_tinh?.trim() ||
      !profileForm.thuong_tru_duong?.trim() ||
      !profileForm.hien_tai_tinh?.trim() ||
      !profileForm.hien_tai_xa?.trim() ||
      !profileForm.hien_tai_duong?.trim() ||
      !cccd ||
      !gplx ||
      !profileForm.hang_gplx?.trim() ||
      !profileForm.ngay_het_han_gplx
    ) {
      return 'Vui lòng nhập đầy đủ tất cả các trường thông tin bắt buộc.';
    }
    if (!/^0\d{9}$/.test(sdt)) {
      return 'Số điện thoại không hợp lệ (phải gồm đúng 10 chữ số và bắt đầu bằng số 0).';
    }
    if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(email)) {
      return 'Email bắt buộc phải sử dụng định dạng @gmail.com (ví dụ: demo@example.com).';
    }
    if (!/^\d{12}$/.test(cccd)) {
      return 'Số CCCD phải gồm đúng 12 chữ số.';
    }
    if (!/^[A-Z0-9]{8,12}$/i.test(gplx)) {
      return 'Số GPLX phải gồm từ 8 đến 12 ký tự chữ hoặc số.';
    }
    if (new Date(`${profileForm.ngay_het_han_gplx}T23:59:59`).getTime() <= Date.now()) {
      return 'Giấy phép lái xe đã hết hạn. Vui lòng cập nhật GPLX còn hiệu lực.';
    }
    return '';
  }

  async function saveProfile(event) {
    event.preventDefault();
    const validationMessage = validateProfile();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    const composedAddress = composeAddress(profileForm);
    const payload = {
      ho_ten: profileForm.ho_ten,
      so_dien_thoai: profileForm.so_dien_thoai,
      email: profileForm.email,
      dia_chi: composedAddress,
      so_cccd: profileForm.so_cccd,
      so_gplx: profileForm.so_gplx,
      hang_gplx: profileForm.hang_gplx,
      ngay_het_han_gplx: profileForm.ngay_het_han_gplx,
    };

    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/customers/me', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setProfile({ ...profile, ...payload });
      setProfileForm((previous) => ({ ...previous, dia_chi: composedAddress }));
      setEditingProfile(false);
      setNotice('Hồ sơ khách hàng đã được cập nhật thành công.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitBooking() {
    if (pickupMethod === 'GIAO_TAN_NHA') {
      if (!deliveryProvince.trim() || !deliveryWard.trim() || !deliveryAddress.trim()) {
        setError('Vui lòng chọn đầy đủ Tỉnh/Thành phố, Phường/Xã và nhập số nhà, tên đường cụ thể để giao xe tận nhà.');
        return;
      }
    }
    if (!agreedTerms) {
      setError('Vui lòng đồng ý với điều khoản thuê xe và hợp đồng trước khi đặt xe.');
      return;
    }

    const fullDeliveryAddress =
      pickupMethod === 'GIAO_TAN_NHA'
        ? `${deliveryAddress.trim()}, ${deliveryWard.trim()}, ${deliveryProvince.trim()}`
        : '';

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          ma_xe: Number(draft.vehicleId),
          ma_chi_nhanh_nhan: Number(vehicle?.ma_chi_nhanh || 1),
          ma_chi_nhanh_tra: Number(vehicle?.ma_chi_nhanh || 1),
          start_date: draft.pickupDate,
          end_date: draft.returnDate,
          hinh_thuc_nhan_xe: pickupMethod,
          dia_chi_giao_xe: fullDeliveryAddress,
          phi_giao_xe: deliveryFee,
          hinh_thuc_the_chap: collateralMethod,
          tien_coc_the_chap: collateralAmount,
          tien_the_chap: collateralAmount,
          tien_coc_giu_cho: depositAmount,
          tien_thue_con_lai: remainingAmount,
        }),
      });
      setOrder(result.data);
      localStorage.removeItem('car_rental_booking');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!draft?.vehicleId) {
    return (
      <div className="page-shell">
        <div className="error-box" style={{ flexDirection: 'column', gap: '8px' }}>
          <span>Chưa có thông tin xe và thời gian thuê. Vui lòng chọn xe trước.</span>
          <Link to="/vehicles" className="text-link">Quay lại danh sách xe</Link>
        </div>
      </div>
    );
  }
  if (!user) return <div className="page-shell loading-state">Đang chuyển đến trang đăng nhập...</div>;
  if (user.vai_tro !== 'KHACH_HANG') {
    return (
      <div className="page-shell">
        <div className="error-box">
          Quy trình đặt xe này chỉ dành cho tài khoản Khách hàng (Tài khoản hiện tại: {user.vai_tro}).
        </div>
      </div>
    );
  }
  if (loading) return <div className="page-shell loading-state">Đang tải thông tin đặt xe...</div>;
  if (error && !vehicle) return <div className="page-shell"><div className="error-box">{error}</div></div>;

  const currentStep = order ? 3 : (!profileIsComplete(profile) || editingProfile) ? 1 : 2;

  const customerData = {
    ho_ten: profile?.ho_ten || profileForm?.ho_ten || user?.ho_ten || '',
    so_dien_thoai: profile?.so_dien_thoai || profileForm?.so_dien_thoai || '',
    email: profile?.email || profileForm?.email || user?.email || '',
    dia_chi: profile?.dia_chi || profileForm?.dia_chi || '',
    so_cccd: profile?.so_cccd || profileForm?.so_cccd || '',
    so_gplx: profile?.so_gplx || profileForm?.so_gplx || '',
    hang_gplx: profile?.hang_gplx || profileForm?.hang_gplx || '',
    ngay_het_han_gplx: profile?.ngay_het_han_gplx || profileForm?.ngay_het_han_gplx || '',
  };

  const previewDeliveryAddress =
    pickupMethod === 'GIAO_TAN_NHA'
      ? [deliveryAddress, deliveryWard, deliveryProvince]
          .map((part) => String(part || '').trim())
          .filter(Boolean)
          .join(', ')
      : '';

  const contractPreviewData = {
    ma_don_thue: order?.ma_don_thue || 'DỰ THẢO',
    so_hop_dong: order?.so_hop_dong || `HD-TR-${new Date().getFullYear()}-PREVIEW`,
    ...customerData,
    ten_hang_xe: vehicle?.ten_hang_xe,
    ten_dong_xe: vehicle?.ten_dong_xe,
    bien_so_xe: vehicle?.bien_so_xe,
    mau_xe: vehicle?.mau_xe,
    nam_san_xuat: vehicle?.nam_san_xuat,
    so_cho: vehicle?.so_cho,
    loai_hop_so: vehicle?.loai_hop_so,
    loai_nhien_lieu: vehicle?.loai_nhien_lieu,
    so_khung: vehicle?.so_khung,
    so_may: vehicle?.so_may,
    so_km_hien_tai: vehicle?.so_km_hien_tai,
    phi_tre_moi_gio: vehicle?.phi_tre_moi_gio,
    tien_coc_mac_dinh: vehicle?.tien_coc_mac_dinh,
    ten_chi_nhanh: vehicle?.ten_chi_nhanh || 'Chi nhánh Quận 1, TP.HCM',
    dia_chi_chi_nhanh_nhan: vehicle?.chi_nhanh_dia_chi || '123 Lê Lợi, Quận 1, TP.HCM',
    thoi_gian_nhan: draft.pickupDate,
    thoi_gian_tra: draft.returnDate,
    so_ngay_thue: durationDays,
    don_gia_ngay: dailyPrice,
    hinh_thuc_nhan_xe: order?.hinh_thuc_nhan_xe || pickupMethod,
    dia_chi_giao_xe: order?.dia_chi_giao_xe ?? previewDeliveryAddress,
    phi_giao_xe: Number(order?.phi_giao_xe ?? deliveryFee),
    hinh_thuc_the_chap: order?.hinh_thuc_the_chap || collateralMethod,
    tien_coc_the_chap: Number(order?.tien_coc_the_chap ?? collateralAmount),
    tong_tien_thue: Number(order?.tong_tien_thue || order?.tong_tien || estimatedTotal),
    tien_coc: Number(order?.tien_coc || depositAmount),
    tien_coc_giu_cho: Number(order?.tien_coc_giu_cho || order?.tien_coc || depositAmount),
    tien_thue_con_lai: Number(order?.tien_thue_con_lai ?? remainingAmount),
    trang_thai: order?.trang_thai || 'CHO_XAC_NHAN',
  };

  const vehicleImageUrl =
    vehicle?.anh_dai_dien ||
    vehicle?.duong_dan_anh ||
    'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1200&q=85';

  const steps = [
    'Hồ sơ & Giấy phép lái xe',
    'Xác nhận & Xem Hợp đồng',
    'Hoàn tất & Đặt cọc (30%)',
  ];

  return (
    <div className="page-shell booking-page">
      <div className="booking-heading">
        <div>
          <span className="eyebrow">Quy trình đặt xe (3 bước)</span>
          <h1>{order ? 'Đặt xe thành công' : 'Xác nhận thông tin & Hợp đồng'}</h1>
        </div>
        <Link className="text-link" to={`/vehicles/${draft.vehicleId}`}>
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Quay lại chi tiết xe</span>
        </Link>
      </div>

      {/* Thanh tiến trình 3 bước tối giản */}
      <ol className="tr-stepper" aria-label="Tiến trình đặt xe">
        {steps.map((label, index) => {
          const stepNumber = index + 1;
          const isDone = stepNumber < currentStep;
          const isActive = stepNumber === currentStep;
          return (
            <li
              key={label}
              className={`tr-step-item ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
            >
              <span className="tr-step-badge" aria-hidden="true">
                {isDone ? <Check size={14} strokeWidth={2.2} /> : stepNumber}
              </span>
              <span className="tr-step-text">{label}</span>
            </li>
          );
        })}
      </ol>

      {error ? <div className="error-box" role="alert">{error}</div> : null}
      {notice ? <div className="status-box success" role="status">{notice}</div> : null}

      {order ? (
        <section className="order-result">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#0f766e', marginBottom: '8px' }}>
            <CheckCircle2 size={22} strokeWidth={1.75} />
            <span className="eyebrow" style={{ marginBottom: 0 }}>
              Mã đơn thuê #{order.ma_don_thue}
            </span>
          </div>
          <h2>Yêu cầu thuê xe đã được tạo thành công</h2>
          <p style={{ color: '#4b5563', fontSize: '0.94rem', marginBottom: '14px' }} className="tabular-nums">
            <strong style={{ color: '#111827' }}>
              {vehicle?.ten_hang_xe} {vehicle?.ten_dong_xe}
            </strong>{' '}
            ({vehicle?.bien_so_xe}) · {formatDate(draft.pickupDate)} — {formatDate(draft.returnDate)}
          </p>

          <div style={{ marginBottom: '18px' }}>
            <span className="tr-status-pill">
              <span className="tr-status-dot" style={{ background: '#0f766e' }} />
              <span>Trạng thái: {formatOrderStatus(order.trang_thai)}</span>
            </span>
          </div>

          <div className="tr-cost-breakdown" style={{ marginBottom: '22px' }}>
            <div className="tr-cost-row">
              <span>Tổng tiền thuê ({durationDays} ngày)</span>
              <strong>
                {Number(order.tong_tien_thue || order.tong_tien || estimatedTotal).toLocaleString('vi-VN')}đ
              </strong>
            </div>
            <div className="tr-cost-row is-accent">
              <span>Tiền cọc cần thanh toán (30%)</span>
              <strong>{Number(order.tien_coc || depositAmount).toLocaleString('vi-VN')}đ</strong>
            </div>
            <div className="tr-cost-row">
              <span>Thanh toán khi nhận xe (70%)</span>
              <strong>
                {(
                  Number(order.tong_tien_thue || order.tong_tien || estimatedTotal) -
                  Number(order.tien_coc || depositAmount)
                ).toLocaleString('vi-VN')}
                đ
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="primary-button"
              onClick={() => setShowDepositModal(true)}
            >
              <CreditCard size={16} strokeWidth={1.75} />
              <span>Thanh toán cọc 30% (QR / VNPay / Tiền mặt)</span>
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowContractModal(true)}
            >
              <FileText size={16} strokeWidth={1.75} />
              <span>Xem Hợp đồng thuê xe</span>
            </button>
            <Link className="tr-btn-dark" to="/my-bookings">
              Đến trang Đơn của tôi
            </Link>
          </div>
        </section>
      ) : (
        <div className="booking-columns">
          <section className="booking-main">
            {currentStep === 1 ? (
              <form className="profile-form" onSubmit={saveProfile}>
                <div className="section-title">
                  <span className="step-kicker">Bước 1 / 3</span>
                  <h2>{profile ? 'Kiểm tra hồ sơ người thuê xe' : 'Bổ sung hồ sơ người thuê xe'}</h2>
                  <p>Thông tin Họ tên, CCCD và GPLX sẽ được tự động điền vào Hợp đồng thuê xe tự lái.</p>
                  {profileIsComplete(profile) ? (
                    <button
                      className="text-link-button"
                      type="button"
                      onClick={() => setEditingProfile(false)}
                      style={{ marginTop: '6px' }}
                    >
                      Đóng chỉnh sửa &amp; Tiếp tục Bước 2
                    </button>
                  ) : null}
                </div>

                <div className="profile-grid">
                  <label>
                    <span>Họ và tên *</span>
                    <input
                      type="text"
                      value={profileForm.ho_ten || ''}
                      onChange={(event) => setProfileForm((previous) => ({ ...previous, ho_ten: event.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    <span>Số điện thoại *</span>
                    <input
                      type="tel"
                      value={profileForm.so_dien_thoai || ''}
                      onChange={(event) => setProfileForm((previous) => ({ ...previous, so_dien_thoai: event.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    <span>Email</span>
                    <input
                      type="email"
                      value={profileForm.email || ''}
                      onChange={(event) => setProfileForm((previous) => ({ ...previous, email: event.target.value }))}
                    />
                  </label>

                  <div className="wide-field address-section">
                    <div className="address-group">
                      <span className="address-group-title">Thường trú *</span>
                      <div className="address-row address-row-2">
                        <SearchableSelect
                          value={profileForm.thuong_tru_tinh || ''}
                          placeholder="-- Chọn hoặc nhập Tỉnh/Thành --"
                          options={vietnamProvinces}
                          onChange={(val) =>
                            setProfileForm((previous) => ({ ...previous, thuong_tru_tinh: val }))
                          }
                          required
                        />
                        <input
                          type="text"
                          placeholder="Tên đường/số nhà"
                          value={profileForm.thuong_tru_duong || ''}
                          onChange={(event) =>
                            setProfileForm((previous) => ({ ...previous, thuong_tru_duong: event.target.value }))
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="address-group">
                      <span className="address-group-title">Nơi ở hiện tại *</span>
                      <div className="address-row address-row-3">
                        <SearchableSelect
                          value={profileForm.hien_tai_tinh || ''}
                          placeholder="-- Chọn hoặc nhập Tỉnh/Thành --"
                          options={vietnamProvinces}
                          onChange={(val) =>
                            setProfileForm((previous) => ({
                              ...previous,
                              hien_tai_tinh: val,
                              hien_tai_xa: val === previous.hien_tai_tinh ? previous.hien_tai_xa : '',
                            }))
                          }
                          required
                        />
                        <SearchableSelect
                          value={profileForm.hien_tai_xa || ''}
                          placeholder="-- Chọn hoặc nhập Phường/Xã --"
                          options={currentProvinceWards}
                          disabled={!profileForm.hien_tai_tinh}
                          onChange={(val) =>
                            setProfileForm((previous) => ({ ...previous, hien_tai_xa: val }))
                          }
                          required
                        />
                        <input
                          type="text"
                          placeholder="Tên đường/số nhà"
                          value={profileForm.hien_tai_duong || ''}
                          onChange={(event) =>
                            setProfileForm((previous) => ({ ...previous, hien_tai_duong: event.target.value }))
                          }
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <label>
                    <span>Số CCCD *</span>
                    <input
                      type="text"
                      value={profileForm.so_cccd || ''}
                      onChange={(event) => setProfileForm((previous) => ({ ...previous, so_cccd: event.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    <span>Số giấy phép lái xe *</span>
                    <input
                      type="text"
                      value={profileForm.so_gplx || ''}
                      onChange={(event) => setProfileForm((previous) => ({ ...previous, so_gplx: event.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    <span>Hạng giấy phép lái xe *</span>
                    <select
                      value={profileForm.hang_gplx || ''}
                      onChange={(event) => setProfileForm((previous) => ({ ...previous, hang_gplx: event.target.value }))}
                      required
                    >
                      <option value="">-- Chọn hạng GPLX --</option>
                      {LICENSE_CLASSES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                      {profileForm.hang_gplx &&
                      !LICENSE_CLASSES.some((item) => item.value === String(profileForm.hang_gplx).toUpperCase()) ? (
                        <option value={profileForm.hang_gplx}>{profileForm.hang_gplx}</option>
                      ) : null}
                    </select>
                  </label>
                  <label>
                    <span>Ngày hết hạn GPLX *</span>
                    <input
                      type="date"
                      value={String(profileForm.ngay_het_han_gplx || '').slice(0, 10)}
                      onChange={(event) =>
                        setProfileForm((previous) => ({ ...previous, ngay_het_han_gplx: event.target.value }))
                      }
                      required
                    />
                  </label>
                </div>

                <button className="primary-button" type="submit" disabled={busy}>
                  {busy ? 'Đang lưu hồ sơ...' : 'Lưu hồ sơ & Tiếp tục'}
                </button>
              </form>
            ) : (
              <section className="confirmation-panel">
                <div className="section-title">
                  <span className="step-kicker">Bước 2 / 3</span>
                  <h2>Xác nhận thông tin thuê xe &amp; Hợp đồng</h2>
                </div>

                <dl className="confirmation-list">
                  <div><dt>Khách hàng</dt><dd>{profile?.ho_ten}</dd></div>
                  <div><dt>Điện thoại</dt><dd>{profile?.so_dien_thoai}</dd></div>
                  <div><dt>Địa chỉ</dt><dd>{profile?.dia_chi}</dd></div>
                  <div><dt>Số CCCD</dt><dd>{profile?.so_cccd}</dd></div>
                  <div>
                    <dt>Giấy phép lái xe</dt>
                    <dd>
                      Số {profile?.so_gplx} (Hạng {profile?.hang_gplx}) · Hết hạn{' '}
                      {String(profile?.ngay_het_han_gplx || '').slice(0, 10)}
                    </dd>
                  </div>
                  <div>
                    <dt>Xe đăng ký thuê</dt>
                    <dd>
                      {vehicle?.ten_hang_xe} {vehicle?.ten_dong_xe} · Biển số:{' '}
                      <strong>{vehicle?.bien_so_xe || 'Đang cập nhật'}</strong>
                    </dd>
                  </div>
                  <div><dt>Thời gian nhận xe</dt><dd>{formatDate(draft.pickupDate)}</dd></div>
                  <div><dt>Thời gian trả xe</dt><dd>{formatDate(draft.returnDate)} ({durationDays} ngày)</dd></div>
                  <div>
                    <dt>Tiền đặt cọc (30%)</dt>
                    <dd>
                      <strong style={{ color: '#0f766e' }}>{depositAmount.toLocaleString('vi-VN')}đ</strong>{' '}
                      <span style={{ fontWeight: 400, color: '#6b7280' }}>(Thanh toán sau khi tạo đơn để giữ xe)</span>
                    </dd>
                  </div>
                  <div>
                    <dt>Điều khoản nhận xe</dt>
                    <dd style={{ fontWeight: 400, color: '#374151', lineHeight: 1.55 }}>
                      {collateralMethod === 'XE_MAY_CA_VET'
                        ? `Khách hàng xuất trình CCCD + GPLX bản gốc còn hạn, thanh toán 70% tiền thuê còn lại (${remainingAmount.toLocaleString('vi-VN')}đ) và thế chấp Xe máy chính chủ + Cà vẹt gốc khi nhận xe.`
                        : `Khách hàng xuất trình CCCD + GPLX bản gốc còn hạn, thanh toán 70% tiền thuê còn lại (${remainingAmount.toLocaleString('vi-VN')}đ) và đặt cọc thế chấp ${collateralAmount.toLocaleString('vi-VN')}đ (Tiền mặt / Chuyển khoản) khi nhận xe.`}
                    </dd>
                  </div>
                </dl>

                <div className="booking-options-box">
                  <div className="booking-option-group">
                    <span className="booking-option-title">Hình thức nhận xe *</span>
                    <div className="booking-option-list">
                      <label className={`booking-option-card ${pickupMethod === 'TAI_BAI' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="pickupMethod"
                          value="TAI_BAI"
                          checked={pickupMethod === 'TAI_BAI'}
                          onChange={() => setPickupMethod('TAI_BAI')}
                        />
                        <div>
                          <strong>Tự đến bãi lấy xe</strong>
                          <span>{vehicle?.ten_chi_nhanh || 'Chi nhánh Quận 1, TP.HCM'} · Phí giao xe: 0đ</span>
                        </div>
                      </label>
                      <label className={`booking-option-card ${pickupMethod === 'GIAO_TAN_NHA' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="pickupMethod"
                          value="GIAO_TAN_NHA"
                          checked={pickupMethod === 'GIAO_TAN_NHA'}
                          onChange={() => setPickupMethod('GIAO_TAN_NHA')}
                        />
                        <div>
                          <strong>Giao xe tận nhà</strong>
                          <span>Phí giao xe: +{DELIVERY_FEE.toLocaleString('vi-VN')}đ</span>
                        </div>
                      </label>
                    </div>
                    {pickupMethod === 'GIAO_TAN_NHA' ? (
                      <div style={{ marginTop: '12px' }}>
                        <span className="address-group-title" style={{ display: 'block', marginBottom: '6px' }}>
                          Địa chỉ giao xe tận nhà *
                        </span>
                        <div className="address-row address-row-3">
                          <SearchableSelect
                            value={deliveryProvince}
                            placeholder="-- Chọn Tỉnh/Thành phố --"
                            options={vietnamProvinces}
                            onChange={(val) => {
                              setDeliveryProvince(val);
                              if (val !== deliveryProvince) {
                                setDeliveryWard('');
                              }
                            }}
                            required
                          />
                          <SearchableSelect
                            value={deliveryWard}
                            placeholder="-- Chọn Phường/Xã --"
                            options={deliveryProvinceWards}
                            disabled={!deliveryProvince}
                            onChange={(val) => setDeliveryWard(val)}
                            required
                          />
                          <input
                            type="text"
                            className="booking-delivery-input"
                            style={{ marginTop: 0 }}
                            placeholder="Số nhà, tên đường cụ thể..."
                            value={deliveryAddress}
                            onChange={(event) => setDeliveryAddress(event.target.value)}
                            required
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="booking-option-group">
                    <span className="booking-option-title">Hình thức thế chấp khi nhận xe *</span>
                    <div className="booking-option-list">
                      <label className={`booking-option-card ${collateralMethod === 'TIEN_MAT' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="collateralMethod"
                          value="TIEN_MAT"
                          checked={collateralMethod === 'TIEN_MAT'}
                          onChange={() => setCollateralMethod('TIEN_MAT')}
                        />
                        <div>
                          <strong>Cọc tiền mặt / Chuyển khoản</strong>
                          <span>{getDefaultCollateralAmount(vehicle).toLocaleString('vi-VN')}đ khi nhận xe</span>
                        </div>
                      </label>
                      <label className={`booking-option-card ${collateralMethod === 'XE_MAY_CA_VET' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="collateralMethod"
                          value="XE_MAY_CA_VET"
                          checked={collateralMethod === 'XE_MAY_CA_VET'}
                          onChange={() => setCollateralMethod('XE_MAY_CA_VET')}
                        />
                        <div>
                          <strong>Xe máy chính chủ + Cà vẹt gốc</strong>
                          <span>Thế chấp trực tiếp khi bàn giao</span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    margin: '18px 0',
                    padding: '13px 15px',
                    background: '#f7f8fa',
                    borderRadius: '10px',
                    border: '1px solid #e5e7eb',
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '0.88rem', color: '#374151' }}>
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      style={{ marginTop: '3px', accentColor: '#0f766e' }}
                    />
                    <span>Tôi đã đọc bản xem trước hợp đồng và đồng ý với các điều khoản thuê xe của TravelRide.</span>
                  </label>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginTop: '20px' }}>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={submitBooking}
                    disabled={busy || !isAvailable || !agreedTerms}
                  >
                    {busy ? 'Đang gửi yêu cầu...' : 'Xác nhận & Gửi yêu cầu đặt xe'}
                  </button>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setShowContractModal(true)}
                  >
                    <FileText size={16} strokeWidth={1.75} />
                    <span>Xem trước Hợp đồng</span>
                  </button>

                  <button
                    type="button"
                    className="text-link-button"
                    onClick={() => setEditingProfile(true)}
                  >
                    Chỉnh sửa hồ sơ
                  </button>
                </div>
              </section>
            )}
          </section>

          <aside className="booking-summary">
            <div
              className="summary-photo"
              style={{
                backgroundImage: `linear-gradient(180deg, transparent, rgba(17,24,39,.18)), url(${vehicleImageUrl}), url(/car-placeholder.svg)`,
              }}
            />
            <div className="summary-body">
              <span className="eyebrow">Tóm tắt đơn thuê</span>
              <h2>{vehicle?.ten_hang_xe} {vehicle?.ten_dong_xe || vehicle?.mau_xe}</h2>
              <p className="tabular-nums">
                {vehicle?.so_cho} chỗ · {formatGearbox(vehicle?.loai_hop_so)} · {formatFuel(vehicle?.loai_nhien_lieu)}
              </p>
              <div className="summary-row"><span>Biển số</span><strong>{vehicle?.bien_so_xe || '---'}</strong></div>
              <div className="summary-row"><span>Nhận xe</span><strong>{formatDate(draft.pickupDate)}</strong></div>
              <div className="summary-row"><span>Trả xe</span><strong>{formatDate(draft.returnDate)}</strong></div>
              <div className="summary-row">
                <span>{durationDays} ngày × {dailyPrice.toLocaleString('vi-VN')}đ</span>
                <strong>{rentalBaseTotal.toLocaleString('vi-VN')}đ</strong>
              </div>
              {deliveryFee > 0 ? (
                <div className="summary-row">
                  <span>Phí giao xe tận nhà</span>
                  <strong>+{deliveryFee.toLocaleString('vi-VN')}đ</strong>
                </div>
              ) : null}
              <div className="summary-total">
                <span>Tổng tiền thuê</span>
                <strong>{estimatedTotal.toLocaleString('vi-VN')}đ</strong>
              </div>
              <div className="summary-row" style={{ color: '#0f766e', fontWeight: 600 }}>
                <span style={{ color: '#0f766e' }}>Tiền cọc giữ xe (30%)</span>
                <strong style={{ color: '#0f766e' }}>{depositAmount.toLocaleString('vi-VN')}đ</strong>
              </div>
              <div className="summary-row">
                <span>Thanh toán khi nhận xe (70%)</span>
                <strong>{remainingAmount.toLocaleString('vi-VN')}đ</strong>
              </div>
              <div className="summary-collateral">
                <span>Thế chấp khi nhận xe</span>
                <strong>
                  {collateralMethod === 'TIEN_MAT'
                    ? `${getDefaultCollateralAmount(vehicle).toLocaleString('vi-VN')}đ (Tiền mặt / CK)`
                    : 'Xe máy + Cà vẹt'}
                </strong>
              </div>
              <small style={{ display: 'block', marginTop: '12px' }}>
                Bấm &quot;Xem trước Hợp đồng&quot; để kiểm tra đầy đủ 13 điều khoản trước khi gửi yêu cầu.
              </small>
            </div>
          </aside>
        </div>
      )}

      {/* Modal Xem Hợp đồng 13 điều khoản */}
      {showContractModal && (
        <ContractPreviewModal
          visible={showContractModal}
          isOpen={showContractModal}
          booking={contractPreviewData}
          contract={contractPreviewData}
          customer={customerData}
          vehicle={vehicle || contractPreviewData}
          onClose={() => setShowContractModal(false)}
        />
      )}

      {/* Modal Thanh toán cọc 30% (QR / VNPay / Tiền mặt) */}
      {showDepositModal && order && (
        <DepositPaymentModal
          isOpen={showDepositModal}
          onClose={() => setShowDepositModal(false)}
          maDonThue={order.ma_don_thue}
          tongTien={Number(order.tong_tien_thue || order.tong_tien || estimatedTotal)}
          tienCoc={Number(order.tien_coc || depositAmount)}
          tenXe={`${vehicle?.ten_hang_xe || ''} ${vehicle?.ten_dong_xe || ''}`.trim()}
          onSuccess={(msg) => setNotice(msg)}
        />
      )}
    </div>
  );
}
