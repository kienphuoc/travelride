const db = require("../config/database");

const DANH_MUC_CHUC_VU = {
    QUAN_LY_CHI_NHANH: {
        ma: "QUAN_LY_CHI_NHANH",
        ten: "Quản lý chi nhánh",
        mo_ta: "Quản lý và giám sát hoạt động vận hành tại chi nhánh (nhân viên, đơn thuê, hợp đồng, thanh toán, bàn giao, bảo trì, kho vật tư). Không có quyền thêm/sửa/xóa xe.",
        quyen: [
            "XEM_TONG_QUAN",
            "QUAN_LY_NHAN_VIEN",
            "XEM_XE",
            "QUAN_LY_DON_THUE",
            "QUAN_LY_HOP_DONG",
            "XEM_HOP_DONG",
            "QUAN_LY_THANH_TOAN",
            "BAN_GIAO_XE",
            "BAO_TRI_XE",
            "QUAN_LY_KHO"
        ]
    },
    NHAN_VIEN_KINH_DOANH: {
        ma: "NHAN_VIEN_KINH_DOANH",
        ten: "Nhân viên kinh doanh",
        mo_ta: "Xem tổng quan doanh thu, thêm và cập nhật xe, tra cứu và tư vấn xe, duyệt/từ chối đơn thuê, lập và cập nhật hợp đồng thuê xe.",
        quyen: [
            "XEM_TONG_QUAN",
            "QUAN_LY_XE",
            "XEM_XE",
            "QUAN_LY_DON_THUE",
            "QUAN_LY_HOP_DONG",
            "XEM_HOP_DONG"
        ]
    },
    KE_TOAN: {
        ma: "KE_TOAN",
        ten: "Kế toán",
        mo_ta: "Quản lý thanh toán, doanh thu, tiền cọc, hoàn tiền và đối soát giao dịch với hợp đồng, đơn thuê. Không tự ý sửa nội dung hợp đồng.",
        quyen: [
            "XEM_TONG_QUAN",
            "QUAN_LY_THANH_TOAN",
            "XEM_HOP_DONG",
            "QUAN_LY_DON_THUE"
        ]
    },
    BAN_GIAO_XE: {
        ma: "BAN_GIAO_XE",
        ten: "Nhân viên bàn giao xe",
        mo_ta: "Thực hiện bàn giao xe và nhận lại xe; ghi nhận số km, nhiên liệu, tình trạng xe và lập biên bản bàn giao/nhận xe.",
        quyen: [
            "BAN_GIAO_XE",
            "XEM_XE",
            "QUAN_LY_DON_THUE"
        ]
    },
    KY_THUAT_VIEN: {
        ma: "KY_THUAT_VIEN",
        ten: "Kỹ thuật viên",
        mo_ta: "Thực hiện kiểm định định kỳ, tiếp nhận và xử lý lệnh bảo trì/sửa chữa, cập nhật kết quả kiểm tra kỹ thuật xe.",
        quyen: [
            "BAO_TRI_XE",
            "XEM_XE"
        ]
    },
    NHAN_VIEN_KHO: {
        ma: "NHAN_VIEN_KHO",
        ten: "Nhân viên kho",
        mo_ta: "Quản lý vật tư và phụ tùng; thực hiện nhập kho, xuất kho, cập nhật tồn kho và cảnh báo vật tư sắp hết/hết hàng.",
        quyen: [
            "QUAN_LY_KHO"
        ]
    }
};

const TAT_CA_QUYEN = [
    "XEM_TONG_QUAN",
    "QUAN_LY_NHAN_VIEN",
    "QUAN_LY_XE",
    "XEM_XE",
    "QUAN_LY_DON_THUE",
    "QUAN_LY_HOP_DONG",
    "XEM_HOP_DONG",
    "QUAN_LY_THANH_TOAN",
    "BAN_GIAO_XE",
    "BAO_TRI_XE",
    "QUAN_LY_KHO"
];

const chuanHoaMaChucVu = (rawText = "") => {
    const clean = String(rawText || "")
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    if (clean === "NHAN_VIEN_BAN_GIAO_XE") return "BAN_GIAO_XE";
    return clean;
};

const tachDanhSachChucVu = (chucVuStr = "") => {
    if (!chucVuStr) return [];
    return String(chucVuStr)
        .split(",")
        .map((item) => chuanHoaMaChucVu(item))
        .filter(Boolean);
};

const layDanhSachQuyen = (vaiTro = "", chucVuStr = "") => {
    const roleUpper = String(vaiTro || "").toUpperCase();
    if (roleUpper === "ADMIN") {
        return [...TAT_CA_QUYEN];
    }
    if (roleUpper !== "NHAN_VIEN") {
        return [];
    }

    const dsChucVu = tachDanhSachChucVu(chucVuStr);
    const tapQuyen = new Set();

    for (const ma of dsChucVu) {
        if (DANH_MUC_CHUC_VU[ma]) {
            DANH_MUC_CHUC_VU[ma].quyen.forEach((q) => tapQuyen.add(q));
        } else if (TAT_CA_QUYEN.includes(ma)) {
            tapQuyen.add(ma);
        }
    }

    return Array.from(tapQuyen);
};

// Hàm tự động lấy vai_tro và chuc_vu chuẩn xác từ DB nếu trong req.user bị thiếu hoặc lệch
const resolveUserAuthContext = async (req) => {
    let userRole = String(req.user?.vai_tro || req.user?.role || "").toUpperCase();
    let chucVu = req.user?.chuc_vu || "";

    if (userRole === "ADMIN") {
        return { userRole: "ADMIN", chucVu: "ADMIN", permissions: [...TAT_CA_QUYEN] };
    }

    const accountId = req.user?.ma_tai_khoan || req.user?.id || req.user?.userId;
    if (accountId) {
        try {
            const [rows] = await db.query(
                `SELECT vt.ten_vai_tro AS vai_tro, tk.ma_vai_tro, nv.chuc_vu
                 FROM tai_khoan tk
                 LEFT JOIN vai_tro vt ON vt.ma_vai_tro = tk.ma_vai_tro
                 LEFT JOIN nhan_vien nv ON nv.ma_tai_khoan = tk.ma_tai_khoan
                 WHERE tk.ma_tai_khoan = ?
                 LIMIT 1`,
                [accountId]
            );
            if (rows.length > 0) {
                const dbRole = String(rows[0].vai_tro || "").toUpperCase();
                if (dbRole === "ADMIN") {
                    return { userRole: "ADMIN", chucVu: "ADMIN", permissions: [...TAT_CA_QUYEN] };
                }
                userRole = dbRole || userRole;
                chucVu = rows[0].chuc_vu || chucVu;
            }
        } catch (err) {
            console.error("RESOLVE_AUTH_CONTEXT_ERROR:", err);
        }
    }

    // Luôn tính toán lại danh sách quyền mới nhất dựa trên DANH_MUC_CHUC_VU
    const computedPermissions = layDanhSachQuyen(userRole, chucVu);
    const tokenPermissions = Array.isArray(req.user?.quyen) ? req.user.quyen : [];
    const mergedPermissions = Array.from(new Set([...computedPermissions, ...tokenPermissions]));

    return { userRole, chucVu, permissions: mergedPermissions };
};

const requireRole = (...allowedRoles) => {
    const normalizedAllowed = allowedRoles.map((role) => String(role).toUpperCase());

    return async (req, res, next) => {
        const { userRole } = await resolveUserAuthContext(req);

        // ADMIN luôn được phép đi qua mọi cổng kiểm tra
        if (userRole === "ADMIN") {
            req.user = { ...req.user, vai_tro: "ADMIN", quyen: [...TAT_CA_QUYEN] };
            return next();
        }

        if (!userRole || !normalizedAllowed.includes(userRole)) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền truy cập chức năng này"
            });
        }

        next();
    };
};

const requirePermission = (...allowedPermissions) => {
    const normalizedRequired = allowedPermissions.map((p) => String(p).toUpperCase());

    return async (req, res, next) => {
        const { userRole, chucVu, permissions } = await resolveUserAuthContext(req);

        // 1. Nếu là ADMIN -> Cho phép toàn quyền ngay lập tức
        if (userRole === "ADMIN") {
            req.user = { ...req.user, vai_tro: "ADMIN", quyen: [...TAT_CA_QUYEN] };
            return next();
        }

        if (userRole !== "NHAN_VIEN") {
            return res.status(403).json({
                success: false,
                message: "Chức năng này chỉ dành cho quản trị viên hoặc nhân viên được phân quyền"
            });
        }

        // 2. Nếu route truyền vào requirePermission("ADMIN", "NHAN_VIEN") thì cho phép NHAN_VIEN đi qua
        if (normalizedRequired.includes(userRole)) {
            return next();
        }

        // 3. Nếu route CHỈ yêu cầu QUAN_LY_XE (Thêm/Sửa xe): Chỉ cho phép ADMIN và NHAN_VIEN_KINH_DOANH
        if (normalizedRequired.length === 1 && normalizedRequired[0] === "QUAN_LY_XE") {
            const dsChucVu = tachDanhSachChucVu(chucVu);
            if (!dsChucVu.includes("NHAN_VIEN_KINH_DOANH")) {
                return res.status(403).json({
                    success: false,
                    message: "Chỉ Quản trị viên (Admin) và Nhân viên kinh doanh mới được phép thêm hoặc cập nhật xe!"
                });
            }
            return next();
        }

        // 4. Kiểm tra danh sách quyền theo chức vụ
        const hasPermission = normalizedRequired.some((perm) => permissions.includes(perm));

        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: "Vị trí công việc của bạn không có quyền thực hiện thao tác này"
            });
        }

        next();
    };
};

module.exports = {
    DANH_MUC_CHUC_VU,
    TAT_CA_QUYEN,
    chuanHoaMaChucVu,
    tachDanhSachChucVu,
    layDanhSachQuyen,
    requireRole,
    requirePermission,
    requireAdmin: requireRole("ADMIN"),
    requireNhanVien: requireRole("NHAN_VIEN"),
    requireKhachHang: requireRole("KHACH_HANG")
};