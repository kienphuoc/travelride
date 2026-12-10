const db = require("../config/database");
const { tachDanhSachChucVu } = require("../middlewares/roleMiddleware");

const tableColumns = async (tableName) => {
    const [rows] = await db.query(`SHOW COLUMNS FROM ${tableName}`);
    return rows.map((row) => String(row.Field).toLowerCase());
};

const resolveColumn = (columns, candidates) => {
    for (const candidate of candidates) {
        const found = columns.find((column) => column === candidate.toLowerCase());
        if (found) return found;
    }
    return null;
};

const ensureDateTime = (value) => {
    if (!value) return null;
    const localDateTime = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?$/);
    if (localDateTime) {
        return `${localDateTime[1]} ${localDateTime[2]}:${localDateTime[3] || "00"}`;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString().slice(0, 19).replace("T", " ");
};

const dateOnly = (value) => {
    if (!value) return null;
    if (value instanceof Date) {
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, "0");
        const d = String(value.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }
    return String(value).slice(0, 10);
};

const getRentalDays = (startDate, endDate) => {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
        return 0;
    }
    return Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
};

const buildBookingPayload = (columns, mapData) => {
    const payload = {};
    for (const [key, value] of Object.entries(mapData)) {
        if (value === undefined || value === null || value === "") continue;
        const field = resolveColumn(columns, [key]);
        if (field) payload[field] = value;
    }
    return payload;
};

const getUserBookingField = async () => {
    const columns = await tableColumns("don_thue");
    return resolveColumn(columns, ["ma_tai_khoan", "ma_khach_hang", "ma_nguoi_dat", "ma_nguoi_lap"]);
};

const getBookingOwnerValue = async (field, accountId) => {
    if (field !== "ma_khach_hang") return accountId;
    const [rows] = await db.query(
        "SELECT ma_khach_hang FROM khach_hang WHERE ma_tai_khoan = ? LIMIT 1",
        [accountId]
    );
    return rows[0]?.ma_khach_hang ?? null;
};

const getContractConflictClause = async () => {
    try {
        const columns = await tableColumns("hop_dong");
        const bookingField = resolveColumn(columns, ["ma_don_thue", "booking_id"]);
        const statusField = resolveColumn(columns, ["trang_thai", "status"]);
        if (!bookingField) return "";

        const activeStatusClause = statusField
            ? ` AND UPPER(COALESCE(hd.${statusField}, '')) NOT IN ('HUY', 'DA_HUY', 'DA_THANH_LY', 'TU_CHOI')`
            : "";
        return ` OR EXISTS (SELECT 1 FROM hop_dong hd WHERE hd.${bookingField} = dt.ma_don_thue${activeStatusClause})`;
    } catch {
        return "";
    }
};

exports.getBookings = async (req, res) => {
    try {
        const { page = 1, limit = 20 } = req.query;
        const userRole = String(req.user?.vai_tro || req.user?.role || "").toUpperCase();
        const pageNumber = Number(page) > 0 ? Number(page) : 1;
        const pageSize = Number(limit) > 0 ? Number(limit) : 20;
        const offset = (pageNumber - 1) * pageSize;

        const userBookingField = await getUserBookingField();

        let query = `
            SELECT dt.*,
                   kh.ho_ten, kh.so_dien_thoai, kh.dia_chi, kh.so_cccd, kh.so_gplx, kh.hang_gplx,
                   kh.ngay_het_han_gplx, kh.trang_thai_xac_minh_gplx, tk.email,
                   ctdt.ma_xe, ctdt.thoi_gian_nhan, ctdt.thoi_gian_tra, ctdt.don_gia_ngay, ctdt.so_ngay_thue, ctdt.thanh_tien,
                   xe.bien_so_xe, xe.mau_xe, xe.nam_san_xuat, xe.so_khung, xe.so_may, xe.so_km_hien_tai,
                   xe.phi_tre_moi_gio, xe.tien_coc_mac_dinh,
                   dong.ten_dong_xe, dong.so_cho, dong.loai_hop_so, dong.loai_nhien_lieu,
                   hang.ten_hang_xe,
                   cn_nhan.ten_chi_nhanh AS ten_chi_nhanh_nhan,
                   cn_tra.ten_chi_nhanh AS ten_chi_nhanh_tra,
                   hd.ma_hop_dong, hd.so_hop_dong, hd.trang_thai AS trang_thai_hop_dong,
                   dg.ma_danh_gia AS dg_ma_danh_gia,
                   dg.so_sao AS dg_so_sao,
                   dg.nhan_xet AS dg_nhan_xet,
                   dg.ngay_tao AS dg_ngay_tao
            FROM don_thue dt
            LEFT JOIN khach_hang kh ON kh.ma_khach_hang = dt.ma_khach_hang
            LEFT JOIN tai_khoan tk ON tk.ma_tai_khoan = kh.ma_tai_khoan
            LEFT JOIN chi_tiet_don_thue ctdt ON ctdt.ma_don_thue = dt.ma_don_thue
            LEFT JOIN xe ON xe.ma_xe = ctdt.ma_xe
            LEFT JOIN dong_xe dong ON dong.ma_dong_xe = xe.ma_dong_xe
            LEFT JOIN hang_xe hang ON hang.ma_hang_xe = dong.ma_hang_xe
            LEFT JOIN chi_nhanh cn_nhan ON cn_nhan.ma_chi_nhanh = dt.ma_chi_nhanh_nhan
            LEFT JOIN chi_nhanh cn_tra ON cn_tra.ma_chi_nhanh = dt.ma_chi_nhanh_tra
            LEFT JOIN hop_dong hd ON hd.ma_don_thue = dt.ma_don_thue
            LEFT JOIN danh_gia_xe dg ON dg.ma_don_thue = dt.ma_don_thue
        `;
        const params = [];

        if (userRole === "KHACH_HANG") {
            if (!userBookingField) {
                return res.status(403).json({
                    success: false,
                    message: "Hệ thống chưa hỗ trợ truy vấn booking theo người dùng này"
                });
            }
            const ownerValue = await getBookingOwnerValue(userBookingField, req.user.id);
            if (!ownerValue) {
                return res.status(200).json({
                    success: true,
                    data: [],
                    pagination: { total: 0, page: pageNumber, limit: pageSize, totalPages: 0 }
                });
            }
            query += ` WHERE dt.${userBookingField} = ?`;
            params.push(ownerValue);
        } else if (userRole !== "ADMIN") {
            const userPermissions = Array.isArray(req.user?.quyen) ? req.user.quyen : [];
            if (!(userRole === "NHAN_VIEN" && (userPermissions.includes("QUAN_LY_DON_THUE") || userPermissions.includes("BAN_GIAO_XE")))) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền xem danh sách đơn thuê"
                });
            }
        }

        query += ` ORDER BY dt.ma_don_thue DESC LIMIT ? OFFSET ?`;
        params.push(pageSize, offset);

        const [rows] = await db.query(query, params);
        const [countRows] = await db.query(
            userRole === "KHACH_HANG" && userBookingField
                ? `SELECT COUNT(*) AS total FROM don_thue dt WHERE dt.${userBookingField} = ?`
                : "SELECT COUNT(*) AS total FROM don_thue dt",
            userRole === "KHACH_HANG" && userBookingField
                ? [await getBookingOwnerValue(userBookingField, req.user.id)]
                : []
        );

        const bookings = rows.map(({ dg_ma_danh_gia, dg_so_sao, dg_nhan_xet, dg_ngay_tao, ...booking }) => {
            const hasReview = Boolean(dg_ma_danh_gia);
            return {
                ...booking,
                da_danh_gia: hasReview,
                danh_gia: hasReview
                    ? {
                        ma_danh_gia: Number(dg_ma_danh_gia),
                        so_sao: Number(dg_so_sao),
                        nhan_xet: dg_nhan_xet ?? "",
                        ngay_tao: dg_ngay_tao
                    }
                    : null
            };
        });

        return res.status(200).json({
            success: true,
            data: bookings,
            pagination: {
                total: countRows[0]?.total || 0,
                page: pageNumber,
                limit: pageSize,
                totalPages: Math.ceil((countRows[0]?.total || 0) / pageSize)
            }
        });
    } catch (error) {
        console.error("GET_BOOKINGS_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Không thể lấy danh sách đơn thuê",
            error: error.message
        });
    }
};

exports.getMyBookings = exports.getBookings;

exports.getBookingById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.query(
            `SELECT dt.*,
                    kh.ho_ten, kh.so_dien_thoai, kh.dia_chi, kh.so_cccd, kh.so_gplx, kh.hang_gplx,
                    kh.ngay_het_han_gplx, kh.trang_thai_xac_minh_gplx, tk.email,
                    cn_nhan.ten_chi_nhanh AS ten_chi_nhanh_nhan, cn_nhan.dia_chi AS dia_chi_chi_nhanh_nhan,
                    cn_tra.ten_chi_nhanh AS ten_chi_nhanh_tra
             FROM don_thue dt
             LEFT JOIN khach_hang kh ON kh.ma_khach_hang = dt.ma_khach_hang
             LEFT JOIN tai_khoan tk ON tk.ma_tai_khoan = kh.ma_tai_khoan
             LEFT JOIN chi_nhanh cn_nhan ON cn_nhan.ma_chi_nhanh = dt.ma_chi_nhanh_nhan
             LEFT JOIN chi_nhanh cn_tra ON cn_tra.ma_chi_nhanh = dt.ma_chi_nhanh_tra
             WHERE dt.ma_don_thue = ? LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy đơn thuê"
            });
        }

        const booking = rows[0];
        const userRole = String(req.user?.vai_tro || req.user?.role || "").toUpperCase();
        const userPermissions = Array.isArray(req.user?.quyen) ? req.user.quyen : [];

        if (userRole === "KHACH_HANG") {
            const userField = await getUserBookingField();
            const ownerValue = userField ? await getBookingOwnerValue(userField, req.user.id) : null;
            if (!userField || Number(booking[userField]) !== Number(ownerValue)) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền xem đơn thuê này"
                });
            }
        } else if (userRole !== "ADMIN") {
            const canViewBooking =
                userRole === "NHAN_VIEN" &&
                (userPermissions.includes("QUAN_LY_DON_THUE") || userPermissions.includes("BAN_GIAO_XE"));
            if (!canViewBooking) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền xem chi tiết đơn thuê này"
                });
            }
        }

        const [details] = await db.query(
            `SELECT ctdt.*, xe.bien_so_xe, xe.mau_xe, xe.nam_san_xuat,
                    xe.so_khung, xe.so_may, xe.so_km_hien_tai, xe.phi_tre_moi_gio, xe.tien_coc_mac_dinh,
                    dong.ten_dong_xe, dong.so_cho, dong.loai_hop_so, dong.loai_nhien_lieu,
                    hang.ten_hang_xe
             FROM chi_tiet_don_thue ctdt
             LEFT JOIN xe ON xe.ma_xe = ctdt.ma_xe
             LEFT JOIN dong_xe dong ON dong.ma_dong_xe = xe.ma_dong_xe
             LEFT JOIN hang_xe hang ON hang.ma_hang_xe = dong.ma_hang_xe
             WHERE ctdt.ma_don_thue = ? ORDER BY ctdt.ma_chi_tiet_don_thue DESC`,
            [id]
        );

        const [contracts] = await db.query(
            `SELECT * FROM hop_dong WHERE ma_don_thue = ? ORDER BY ma_hop_dong DESC`,
            [id]
        );
        const [payments] = await db.query(
            `SELECT * FROM thanh_toan WHERE ma_don_thue = ? ORDER BY ma_thanh_toan DESC`,
            [id]
        );

        const firstDetail = details[0] || {};
        const firstContract = contracts[0] || null;

        return res.status(200).json({
            success: true,
            data: {
                ...booking,
                ma_xe: firstDetail.ma_xe || booking.ma_xe,
                bien_so_xe: firstDetail.bien_so_xe || booking.bien_so_xe,
                mau_xe: firstDetail.mau_xe || booking.mau_xe,
                nam_san_xuat: firstDetail.nam_san_xuat || booking.nam_san_xuat,
                so_khung: firstDetail.so_khung || booking.so_khung,
                so_may: firstDetail.so_may || booking.so_may,
                so_km_hien_tai: firstDetail.so_km_hien_tai ?? booking.so_km_hien_tai,
                phi_tre_moi_gio: firstDetail.phi_tre_moi_gio ?? booking.phi_tre_moi_gio,
                tien_coc_mac_dinh: firstDetail.tien_coc_mac_dinh ?? booking.tien_coc_mac_dinh,
                so_cho: firstDetail.so_cho || booking.so_cho,
                loai_hop_so: firstDetail.loai_hop_so || booking.loai_hop_so,
                loai_nhien_lieu: firstDetail.loai_nhien_lieu || booking.loai_nhien_lieu,
                ten_dong_xe: firstDetail.ten_dong_xe || booking.ten_dong_xe,
                ten_hang_xe: firstDetail.ten_hang_xe || booking.ten_hang_xe,
                thoi_gian_nhan: firstDetail.thoi_gian_nhan || booking.thoi_gian_nhan,
                thoi_gian_tra: firstDetail.thoi_gian_tra || booking.thoi_gian_tra,
                don_gia_ngay: firstDetail.don_gia_ngay || booking.don_gia_ngay,
                so_ngay_thue: firstDetail.so_ngay_thue || booking.so_ngay_thue,
                chi_tiet: details,
                hop_dong: firstContract,
                contracts: contracts,
                danh_sach_hop_dong: contracts,
                thanh_toan: payments,
                payments: payments,
                danh_sach_thanh_toan: payments
            }
        });
    } catch (error) {
        console.error("GET_BOOKING_DETAIL_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Không thể lấy chi tiết đơn thuê",
            error: error.message
        });
    }
};

const getEmployeeBranch = async (connection, user) => {
    const role = String(user?.vai_tro || user?.role || "").toUpperCase();
    if (role === "ADMIN") return null;

    const [rows] = await connection.query(
        "SELECT ma_nhan_vien, ma_chi_nhanh FROM nhan_vien WHERE ma_tai_khoan = ? LIMIT 1",
        [user.id]
    );
    return rows[0] || null;
};

exports.getPendingBookings = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT dt.ma_don_thue, dt.ma_khach_hang, dt.ma_chi_nhanh_nhan, dt.ma_chi_nhanh_tra,
                    dt.thoi_diem_dat, dt.tong_tien_thue, dt.tien_coc, dt.trang_thai,
                    dt.hinh_thuc_nhan_xe, dt.dia_chi_giao_xe, dt.phi_giao_xe,
                    dt.hinh_thuc_the_chap, dt.tien_coc_the_chap, dt.tien_coc_giu_cho, dt.tien_thue_con_lai,
                    dt.ghi_chu,
                    kh.ho_ten, kh.so_dien_thoai, kh.dia_chi, kh.so_cccd,
                    kh.so_gplx, kh.hang_gplx, kh.ngay_het_han_gplx,
                    kh.trang_thai_xac_minh_gplx, tk.email,
                    ctdt.ma_xe, ctdt.thoi_gian_nhan, ctdt.thoi_gian_tra, ctdt.don_gia_ngay, ctdt.so_ngay_thue, ctdt.thanh_tien,
                    xe.bien_so_xe, xe.mau_xe, xe.nam_san_xuat, xe.so_khung, xe.so_may, xe.so_km_hien_tai,
                    xe.phi_tre_moi_gio, xe.tien_coc_mac_dinh,
                    dong.ten_dong_xe, dong.so_cho, dong.loai_hop_so, dong.loai_nhien_lieu,
                    hang.ten_hang_xe,
                    hd.ma_hop_dong, hd.so_hop_dong
             FROM don_thue dt
             JOIN khach_hang kh ON kh.ma_khach_hang = dt.ma_khach_hang
             LEFT JOIN tai_khoan tk ON tk.ma_tai_khoan = kh.ma_tai_khoan
             JOIN chi_tiet_don_thue ctdt ON ctdt.ma_don_thue = dt.ma_don_thue
             JOIN xe ON xe.ma_xe = ctdt.ma_xe
             JOIN dong_xe dong ON dong.ma_dong_xe = xe.ma_dong_xe
             JOIN hang_xe hang ON hang.ma_hang_xe = dong.ma_hang_xe
             LEFT JOIN hop_dong hd ON hd.ma_don_thue = dt.ma_don_thue
             WHERE dt.trang_thai = 'CHO_XAC_NHAN'
             ORDER BY dt.thoi_diem_dat ASC`
        );

        return res.status(200).json({ success: true, data: rows });
    } catch (error) {
        console.error("GET_PENDING_BOOKINGS_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể lấy đơn chờ duyệt", error: error.message });
    }
};

const transitionBooking = async (req, res, nextStatus) => {
    let connection;
    try {
        const { id } = req.params;
        const note = String(req.body?.ghi_chu || "").trim();
        if (nextStatus === "TU_CHOI" && !note) {
            return res.status(400).json({ success: false, message: "Cần nhập lý do từ chối đơn" });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [orderRows] = await connection.query(
            `SELECT dt.ma_don_thue, dt.ma_khach_hang, dt.ma_chi_nhanh_nhan, dt.ma_chi_nhanh_tra,
                    dt.trang_thai, dt.tong_tien_thue, dt.tien_coc,
                    dt.hinh_thuc_nhan_xe, dt.dia_chi_giao_xe, dt.phi_giao_xe,
                    dt.hinh_thuc_the_chap, dt.tien_coc_the_chap, dt.tien_coc_giu_cho, dt.tien_thue_con_lai,
                    ctdt.ma_xe, ctdt.thoi_gian_nhan, ctdt.thoi_gian_tra, ctdt.thanh_tien
             FROM don_thue dt
             JOIN chi_tiet_don_thue ctdt ON ctdt.ma_don_thue = dt.ma_don_thue
             WHERE dt.ma_don_thue = ? LIMIT 1 FOR UPDATE`,
            [id]
        );

        if (orderRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy đơn thuê" });
        }

        const order = orderRows[0];
        if (order.trang_thai !== "CHO_XAC_NHAN") {
            await connection.rollback();
            return res.status(409).json({ success: false, message: "Chỉ xử lý đơn đang CHO_XAC_NHAN" });
        }

        const employee = await getEmployeeBranch(connection, req.user);

        if (nextStatus === "DA_XAC_NHAN") {
            const [customerRows] = await connection.query(
                `SELECT trang_thai_xac_minh_gplx, ngay_het_han_gplx
                 FROM khach_hang WHERE ma_khach_hang = ? LIMIT 1 FOR UPDATE`,
                [order.ma_khach_hang]
            );
            const customer = customerRows[0];
            const licenseExpiry = customer?.ngay_het_han_gplx
                ? new Date(`${dateOnly(customer.ngay_het_han_gplx)}T23:59:59`).getTime()
                : 0;
            if (customer?.trang_thai_xac_minh_gplx !== "DA_XAC_MINH" ||
                licenseExpiry < new Date(order.thoi_gian_nhan).getTime()) {
                await connection.rollback();
                return res.status(422).json({
                    success: false,
                    message: "Chỉ duyệt đơn khi GPLX đã được xác minh (DA_XAC_MINH) và còn hạn tại ngày nhận xe"
                });
            }
        }

        const staffId = employee?.ma_nhan_vien || null;

        if (nextStatus === "DA_XAC_NHAN") {
            const requestedCollateralRaw = req.body?.hinh_thuc_the_chap !== undefined
                ? String(req.body.hinh_thuc_the_chap || "").toUpperCase().trim()
                : String(order.hinh_thuc_the_chap || "TIEN_MAT").toUpperCase().trim();

            if (requestedCollateralRaw === "MIEN_COC") {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Hệ thống chỉ hỗ trợ 2 hình thức thế chấp: TIEN_MAT hoặc XE_MAY_CA_VET."
                });
            }

            const normalizedCollateral = requestedCollateralRaw === "XE_MAY_CA_VET" ? "XE_MAY_CA_VET" : "TIEN_MAT";
            const [vehCollateralRows] = await connection.query(
                `SELECT tien_coc_mac_dinh FROM xe WHERE ma_xe = ? LIMIT 1`,
                [order.ma_xe]
            );
            const fallbackCollateral = Number(vehCollateralRows[0]?.tien_coc_mac_dinh || 5000000);
            const rawReqCollateralAmt = req.body?.tien_coc_the_chap ?? order.tien_coc_the_chap;
            const normalizedCollateralAmount = normalizedCollateral === "XE_MAY_CA_VET"
                ? 0
                : (Number(rawReqCollateralAmt) > 0 ? Number(rawReqCollateralAmt) : fallbackCollateral);

            await connection.query(
                `UPDATE don_thue
                 SET trang_thai = ?, hinh_thuc_the_chap = ?, tien_coc_the_chap = ?
                 WHERE ma_don_thue = ?`,
                [nextStatus, normalizedCollateral, normalizedCollateralAmount, id]
            );

            order.hinh_thuc_the_chap = normalizedCollateral;
            order.tien_coc_the_chap = normalizedCollateralAmount;
        } else {
            await connection.query(
                "UPDATE don_thue SET trang_thai = ? WHERE ma_don_thue = ?",
                [nextStatus, id]
            );
        }

        if (nextStatus === "DA_XAC_NHAN") {
            const [existingContracts] = await connection.query(
                `SELECT ma_hop_dong FROM hop_dong WHERE ma_don_thue = ? LIMIT 1`,
                [id]
            );
            if (existingContracts.length > 0) {
                await connection.query(
                    `UPDATE hop_dong SET trang_thai = 'DA_KY' WHERE ma_don_thue = ?`,
                    [id]
                );
            } else {
                const soHopDong = `HD-${new Date().getFullYear()}-${String(id).padStart(4, "0")}`;
                const totalValue = Number(order.tong_tien_thue ?? order.thanh_tien ?? 0);
                const depositValue = Number(order.tien_coc_giu_cho ?? order.tien_coc ?? 0);
                const remainingValue = Number(order.tien_thue_con_lai ?? Math.max(0, totalValue - depositValue));
                const collateralText = String(order.hinh_thuc_the_chap || "").toUpperCase() === "XE_MAY_CA_VET"
                    ? "Xe máy chính chủ + Cà vẹt gốc"
                    : `Cọc tiền mặt / Chuyển khoản (${Number(order.tien_coc_the_chap || 0).toLocaleString("vi-VN")}đ)`;
                const dieuKhoan = `Hợp đồng thuê xe tự lái TravelRide. Tổng giá trị: ${totalValue.toLocaleString("vi-VN")}đ. Tiền giữ chỗ (30%): ${depositValue.toLocaleString("vi-VN")}đ. Còn lại thanh toán khi nhận xe (70%): ${remainingValue.toLocaleString("vi-VN")}đ. Thế chấp: ${collateralText}. Khách hàng xuất trình CCCD và GPLX bản gốc khi nhận xe.`;
                await connection.query(
                    `INSERT INTO hop_dong (ma_don_thue, so_hop_dong, ngay_lap, ngay_bat_dau, ngay_ket_thuc, tong_gia_tri, dieu_khoan, trang_thai)
                     VALUES (?, ?, NOW(), ?, ?, ?, ?, 'DA_KY')`,
                    [id, soHopDong, order.thoi_gian_nhan, order.thoi_gian_tra, totalValue, dieuKhoan]
                );
            }
        } else if (nextStatus === "TU_CHOI") {
            await connection.query(
                `UPDATE hop_dong
                 SET trang_thai = 'TU_CHOI'
                 WHERE ma_don_thue = ?
                   AND UPPER(COALESCE(trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'DA_THANH_LY', 'TU_CHOI')`,
                [id]
            );
            await connection.query(
                `UPDATE xe SET trang_thai = 'SAN_SANG' WHERE ma_xe = ?`,
                [order.ma_xe]
            );
        }

        await connection.query(
            `INSERT INTO lich_su_don_thue
             (ma_don_thue, ma_nhan_vien, trang_thai_cu, trang_thai_moi, thoi_diem_thay_doi, ghi_chu)
             VALUES (?, ?, ?, ?, NOW(), ?)`,
            [id, staffId, order.trang_thai, nextStatus, note || null]
        );

        await connection.commit();
        return res.status(200).json({
            success: true,
            message: nextStatus === "DA_XAC_NHAN" ? "Đã xác nhận đơn thuê" : "Đã từ chối đơn thuê",
            data: { ma_don_thue: Number(id), trang_thai: nextStatus }
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("TRANSITION_BOOKING_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể cập nhật đơn thuê", error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.approveBooking = (req, res) => transitionBooking(req, res, "DA_XAC_NHAN");
exports.rejectBooking = (req, res) => transitionBooking(req, res, "TU_CHOI");

exports.createBooking = async (req, res) => {
    let connection;
    try {
        const {
            ma_xe,
            start_date,
            end_date,
            thoi_gian_nhan,
            thoi_gian_tra,
            ghi_chu,
            ma_chi_nhanh,
            ma_chi_nhanh_nhan,
            ma_chi_nhanh_tra,
            tien_coc,
            tien_coc_giu_cho,
            tien_thue_con_lai,
            hinh_thuc_nhan_xe,
            dia_chi_giao_xe,
            phi_giao_xe,
            hinh_thuc_the_chap,
            tien_coc_the_chap,
            tien_the_chap
        } = req.body;

        const xeId = ma_xe || req.body.maXe;
        const startDate = ensureDateTime(start_date || req.body.startDate || thoi_gian_nhan || req.body.ngay_nhan);
        const endDate = ensureDateTime(end_date || req.body.endDate || thoi_gian_tra || req.body.ngay_tra);

        if (!xeId || !startDate || !endDate) {
            return res.status(400).json({
                success: false,
                message: "Thiếu thông tin xe hoặc thời gian nhận/trả xe"
            });
        }

        const startTimestamp = new Date(startDate.replace(" ", "T")).getTime();
        const endTimestamp = new Date(endDate.replace(" ", "T")).getTime();
        const maxPastGraceMs = 5 * 60 * 1000;

        if (Number.isNaN(startTimestamp) || Number.isNaN(endTimestamp)) {
            return res.status(400).json({
                success: false,
                message: "Thời gian nhận xe hoặc trả xe không hợp lệ"
            });
        }

        if (startTimestamp < Date.now() - maxPastGraceMs) {
            return res.status(400).json({
                success: false,
                message: "Thời gian nhận xe không được nhỏ hơn thời điểm hiện tại. Vui lòng chọn lại."
            });
        }

        if (endTimestamp <= startTimestamp) {
            return res.status(400).json({
                success: false,
                message: "Thời gian trả xe phải sau thời gian nhận xe"
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [profileRows] = await connection.query(
            `SELECT ma_khach_hang, ho_ten, so_dien_thoai, dia_chi, so_cccd, so_gplx, hang_gplx, ngay_het_han_gplx
             FROM khach_hang WHERE ma_tai_khoan = ? LIMIT 1 FOR UPDATE`,
            [req.user.id]
        );

        if (profileRows.length === 0) {
            await connection.rollback();
            return res.status(422).json({
                success: false,
                message: "Vui lòng hoàn thiện hồ sơ khách hàng trước khi đặt xe"
            });
        }

        const profile = profileRows[0];
        const requiredProfileFields = [
            profile.ho_ten,
            profile.so_dien_thoai,
            profile.dia_chi,
            profile.so_cccd,
            profile.so_gplx,
            profile.hang_gplx,
            profile.ngay_het_han_gplx
        ];
        if (requiredProfileFields.some((value) => !value)) {
            await connection.rollback();
            return res.status(422).json({
                success: false,
                message: "Vui lòng bổ sung đầy đủ hồ sơ và giấy phép lái xe trước khi đặt xe"
            });
        }

        if (new Date(profile.ngay_het_han_gplx).getTime() < Date.now()) {
            await connection.rollback();
            return res.status(422).json({
                success: false,
                message: "Giấy phép lái xe đã hết hạn"
            });
        }

        const [vehicleRows] = await connection.query(
            `SELECT ma_xe, ma_chi_nhanh, gia_thue_ngay, trang_thai, tien_coc_mac_dinh FROM xe WHERE ma_xe = ? LIMIT 1 FOR UPDATE`,
            [xeId]
        );
        if (vehicleRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy xe cần đặt"
            });
        }

        const vehicle = vehicleRows[0];
        const vehicleStatus = String(vehicle.trang_thai || "").toUpperCase();
        if (vehicleStatus !== "SAN_SANG") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Xe hiện đã được khách khác đặt hoặc không ở trạng thái sẵn sàng"
            });
        }

        const rentalPrice = Number(vehicle.gia_thue_ngay || 0);
        if (!rentalPrice || Number(rentalPrice) <= 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Giá thuê xe không hợp lệ"
            });
        }

        const finalPickupBranchId = Number(ma_chi_nhanh_nhan || ma_chi_nhanh || vehicle.ma_chi_nhanh);
        const finalReturnBranchId = Number(ma_chi_nhanh_tra || ma_chi_nhanh || vehicle.ma_chi_nhanh);

        const [branchRows] = await connection.query(
            "SELECT ma_chi_nhanh FROM chi_nhanh WHERE ma_chi_nhanh IN (?, ?)",
            [finalPickupBranchId, finalReturnBranchId]
        );
        if (branchRows.length !== new Set([finalPickupBranchId, finalReturnBranchId]).size) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Chi nhánh nhận hoặc trả xe không tồn tại"
            });
        }

        const [maintenanceConflictRows] = await connection.query(
            `SELECT 1
             FROM lenh_bao_tri lbt
             WHERE lbt.ma_xe = ?
               AND UPPER(lbt.trang_thai) IN ('MOI_TAO', 'DANG_XU_LY', 'DANG_BAO_TRI')
             LIMIT 1`,
            [xeId]
        );

        if (maintenanceConflictRows.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Xe đang trong thời gian bảo trì kỹ thuật"
            });
        }

        const [conflictRows] = await connection.query(
            `SELECT 1
             FROM chi_tiet_don_thue ctdt
             JOIN don_thue dt ON dt.ma_don_thue = ctdt.ma_don_thue
             WHERE ctdt.ma_xe = ?
               AND UPPER(COALESCE(dt.trang_thai, '')) NOT IN ('HUY', 'TU_CHOI', 'DA_HUY', 'TU_CHOI_DON', 'HOAN_THANH')
               AND ctdt.thoi_gian_nhan < ?
               AND ctdt.thoi_gian_tra > ?
             LIMIT 1`,
            [xeId, endDate, startDate]
        );

        if (conflictRows.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Xe đã được đặt trong khoảng thời gian yêu cầu"
            });
        }

        const donColumns = await tableColumns("don_thue");
        const detailColumns = await tableColumns("chi_tiet_don_thue");
        const bookingStatus = resolveColumn(donColumns, ["trang_thai", "status"]);
        const userField = resolveColumn(donColumns, ["ma_tai_khoan", "ma_khach_hang", "ma_nguoi_dat", "ma_nguoi_lap"]);

        const rentalDays = getRentalDays(startDate, endDate);
        const normalizedPickupMethod = String(hinh_thuc_nhan_xe || "TAI_BAI").toUpperCase().trim();
        const isHomeDelivery = normalizedPickupMethod === "GIAO_TAN_NHA";
        if (isHomeDelivery && !String(dia_chi_giao_xe || "").trim()) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập địa chỉ giao xe tận nhà"
            });
        }

        const deliveryFee = isHomeDelivery ? (Number(phi_giao_xe) > 0 ? Number(phi_giao_xe) : 100000) : 0;
        const totalAmount = rentalDays * rentalPrice + deliveryFee;
        const rawDeposit = tien_coc_giu_cho ?? tien_coc;
        const depositAmount = rawDeposit !== undefined && rawDeposit !== null && rawDeposit !== ""
            ? Number(rawDeposit)
            : Math.round((totalAmount * 0.3) / 1000) * 1000;
        const remainingRentalAmount = tien_thue_con_lai !== undefined && tien_thue_con_lai !== null && tien_thue_con_lai !== ""
            ? Number(tien_thue_con_lai)
            : Math.max(0, totalAmount - depositAmount);

        const rawCollateralMethod = String(hinh_thuc_the_chap || "TIEN_MAT").toUpperCase().trim();
        if (rawCollateralMethod === "MIEN_COC" || !["TIEN_MAT", "XE_MAY_CA_VET"].includes(rawCollateralMethod)) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Hình thức thế chấp không hợp lệ. Hệ thống chỉ hỗ trợ TIEN_MAT hoặc XE_MAY_CA_VET."
            });
        }
        const normalizedCollateralMethod = rawCollateralMethod;
        const rawCollateralAmount = tien_coc_the_chap ?? tien_the_chap;
        const collateralAmount = normalizedCollateralMethod === "XE_MAY_CA_VET"
            ? 0
            : (rawCollateralAmount !== undefined && rawCollateralAmount !== null && rawCollateralAmount !== "" && Number(rawCollateralAmount) > 0
                ? Number(rawCollateralAmount)
                : Number(vehicle.tien_coc_mac_dinh || 5000000));
        const pickupSummary = isHomeDelivery
            ? `Giao xe tận nhà (${String(dia_chi_giao_xe).trim()}, phí ${deliveryFee.toLocaleString("vi-VN")}đ)`
            : "Tự đến bãi lấy xe";
        const collateralSummary = normalizedCollateralMethod === "XE_MAY_CA_VET"
            ? "Xe máy chính chủ + Cà vẹt gốc"
            : `Cọc tiền mặt / CK${collateralAmount > 0 ? ` (${collateralAmount.toLocaleString("vi-VN")}đ)` : ""}`;
        const defaultNote = `Đặt thuê xe #${xeId} (${rentalDays} ngày) | Nhận xe: ${pickupSummary} | Thế chấp: ${collateralSummary}`;

        const bookingPayload = buildBookingPayload(donColumns, {
            [userField]: userField === "ma_khach_hang" ? profile.ma_khach_hang : req.user.id,
            ma_chi_nhanh_nhan: finalPickupBranchId,
            ma_chi_nhanh_tra: finalReturnBranchId,
            tong_tien_thue: totalAmount,
            tien_coc: depositAmount,
            tien_coc_giu_cho: depositAmount,
            tien_thue_con_lai: remainingRentalAmount,
            hinh_thuc_nhan_xe: normalizedPickupMethod,
            dia_chi_giao_xe: isHomeDelivery ? String(dia_chi_giao_xe).trim() : null,
            phi_giao_xe: deliveryFee,
            hinh_thuc_the_chap: normalizedCollateralMethod,
            tien_coc_the_chap: collateralAmount,
            ghi_chu: ghi_chu || defaultNote
        });

        const donColumnsList = Object.keys(bookingPayload);
        const donValues = Object.values(bookingPayload);

        const [donResult] = await connection.query(
            `INSERT INTO don_thue (${donColumnsList.join(", ")}) VALUES (${donColumnsList.map(() => "?").join(", ")})`,
            donValues
        );

        const maDonThue = donResult.insertId;

        const detailPayload = {
            ma_don_thue: maDonThue,
            ma_xe: xeId,
            thoi_gian_nhan: startDate,
            thoi_gian_tra: endDate,
            don_gia_ngay: rentalPrice,
            so_ngay_thue: rentalDays,
            thanh_tien: totalAmount
        };

        const detailInsert = buildBookingPayload(detailColumns, detailPayload);
        const detailKeys = Object.keys(detailInsert);

        await connection.query(
            `INSERT INTO chi_tiet_don_thue (${detailKeys.join(", ")}) VALUES (${detailKeys.map(() => "?").join(", ")})`,
            Object.values(detailInsert)
        );

        const soHopDong = `HD-${new Date().getFullYear()}-${String(maDonThue).padStart(4, "0")}`;
        const dieuKhoan = `Hợp đồng thuê xe tự lái TravelRide. Tổng giá trị: ${totalAmount.toLocaleString("vi-VN")}đ. Tiền giữ chỗ (30%): ${depositAmount.toLocaleString("vi-VN")}đ. Còn lại thanh toán khi nhận xe (70%): ${remainingRentalAmount.toLocaleString("vi-VN")}đ. Thế chấp: ${collateralSummary}. Khách hàng xuất trình CCCD và GPLX bản gốc khi nhận xe.`;

        await connection.query(
            `INSERT INTO hop_dong (ma_don_thue, so_hop_dong, ngay_lap, ngay_bat_dau, ngay_ket_thuc, tong_gia_tri, dieu_khoan, trang_thai)
             VALUES (?, ?, NOW(), ?, ?, ?, ?, 'CHO_KY')
             ON DUPLICATE KEY UPDATE tong_gia_tri = VALUES(tong_gia_tri)`,
            [maDonThue, soHopDong, startDate, endDate, totalAmount, dieuKhoan]
        );

        // Chuyển xe sang DA_DAT để ẩn khỏi trang khách hàng nhưng chưa tính là DANG_THUE trước khi bàn giao
        await connection.query(
            `UPDATE xe SET trang_thai = 'DA_DAT' WHERE ma_xe = ?`,
            [xeId]
        );

        const [savedBookingRows] = await connection.query(
            `SELECT ${bookingStatus || "ma_don_thue"} AS booking_status FROM don_thue WHERE ma_don_thue = ? LIMIT 1`,
            [maDonThue]
        );

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Đặt xe thành công",
            data: {
                ma_don_thue: maDonThue,
                so_hop_dong: soHopDong,
                ma_xe: xeId,
                thoi_gian_nhan: startDate,
                thoi_gian_tra: endDate,
                so_ngay_thue: rentalDays,
                tong_tien: totalAmount,
                tong_tien_thue: totalAmount,
                tien_coc: depositAmount,
                tien_coc_giu_cho: depositAmount,
                tien_thue_con_lai: remainingRentalAmount,
                hinh_thuc_nhan_xe: normalizedPickupMethod,
                dia_chi_giao_xe: isHomeDelivery ? String(dia_chi_giao_xe).trim() : null,
                phi_giao_xe: deliveryFee,
                hinh_thuc_the_chap: normalizedCollateralMethod,
                tien_coc_the_chap: collateralAmount,
                trang_thai: savedBookingRows[0]?.booking_status || "CHO_XAC_NHAN"
            }
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("CREATE_BOOKING_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Tạo đơn thuê thất bại",
            error: error.message
        });
    } finally {
        if (connection) connection.release();
    }
};

exports.cancelBooking = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.query(`SELECT * FROM don_thue WHERE ma_don_thue = ? LIMIT 1`, [id]);

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy đơn thuê"
            });
        }

        const booking = rows[0];
        const userRole = String(req.user?.vai_tro || req.user?.role || "").toUpperCase();
        const userPermissions = Array.isArray(req.user?.quyen) ? req.user.quyen : [];

        if (userRole === "KHACH_HANG") {
            const userField = await getUserBookingField();
            const ownerValue = userField ? await getBookingOwnerValue(userField, req.user.id) : null;
            if (!userField || Number(booking[userField]) !== Number(ownerValue)) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền hủy đơn thuê này"
                });
            }
        } else if (userRole !== "ADMIN") {
            const dsChucVu = tachDanhSachChucVu(req.user?.ten_chuc_vu_goc || req.user?.chuc_vu || "");
            const hasCancelRole = dsChucVu.some((cv) =>
                ["QUAN_LY_CHI_NHANH", "NHAN_VIEN_KINH_DOANH", "KE_TOAN"].includes(cv)
            );
            if (userRole !== "NHAN_VIEN" || !userPermissions.includes("QUAN_LY_DON_THUE") || !hasCancelRole) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền hủy đơn thuê của khách hàng"
                });
            }
        }

        const currentStatus = String(booking.trang_thai || "").trim().toUpperCase();
        if (["DANG_THUE", "HOAN_THANH", "DA_HUY", "HUY"].includes(currentStatus)) {
            return res.status(400).json({
                success: false,
                message: `Không thể hủy đơn thuê đang ở trạng thái ${currentStatus}`
            });
        }

        await db.query(`UPDATE don_thue SET trang_thai = 'HUY' WHERE ma_don_thue = ?`, [id]);
        await db.query(
            `UPDATE hop_dong
             SET trang_thai = 'DA_HUY'
             WHERE ma_don_thue = ?
               AND UPPER(COALESCE(trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'DA_THANH_LY', 'TU_CHOI')`,
            [id]
        );

        await db.query(
            `UPDATE xe SET trang_thai = 'SAN_SANG' WHERE ma_xe IN (SELECT ma_xe FROM chi_tiet_don_thue WHERE ma_don_thue = ?)`,
            [id]
        );

        return res.status(200).json({
            success: true,
            message: "Hủy đơn thuê thành công"
        });
    } catch (error) {
        console.error("CANCEL_BOOKING_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Hủy đơn thuê thất bại",
            error: error.message
        });
    }
};