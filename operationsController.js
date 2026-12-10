const db = require("../config/database");
const {
    sendHandoverConfirmationEmail,
    sendReturnSettlementEmail,
    sendRepairInvoiceEmail,
} = require("../services/emailService");
const {
    OPEN_MAINTENANCE_STATUSES_SQL,
    syncDuePeriodicMaintenanceOrders,
} = require("../services/periodicMaintenanceService");

const parseReturnDateTime = (rawValue) => {
    const pad = (n) => String(n).padStart(2, "0");
    if (rawValue) {
        const str = String(rawValue).trim();
        const localMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
        if (localMatch) {
            const [, y, m, d, hh, mm, ss = "00"] = localMatch;
            const parsed = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
            if (!Number.isNaN(parsed.getTime())) {
                return {
                    date: parsed,
                    sql: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
                };
            }
        }
        const fallbackDate = new Date(str);
        if (!Number.isNaN(fallbackDate.getTime())) {
            return {
                date: fallbackDate,
                sql: `${fallbackDate.getFullYear()}-${pad(fallbackDate.getMonth() + 1)}-${pad(fallbackDate.getDate())} ${pad(fallbackDate.getHours())}:${pad(fallbackDate.getMinutes())}:${pad(fallbackDate.getSeconds())}`,
            };
        }
    }
    const now = new Date();
    return {
        date: now,
        sql: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    };
};

const getStaffId = async (user) => {
    if (user?.ma_nhan_vien) return user.ma_nhan_vien;
    const [rows] = await db.query(`SELECT ma_nhan_vien FROM nhan_vien WHERE ma_tai_khoan = ? LIMIT 1`, [user.id]);
    if (rows.length > 0) return rows[0].ma_nhan_vien;
    const [firstEmp] = await db.query(`SELECT ma_nhan_vien FROM nhan_vien ORDER BY ma_nhan_vien ASC LIMIT 1`);
    return firstEmp[0]?.ma_nhan_vien || 1;
};

const saveInspectionImages = async ({ maBanGiao = null, maNhanLai = null, loaiAnh, danhSachAnh = [] }) => {
    if (!Array.isArray(danhSachAnh) || danhSachAnh.length === 0) return;
    for (const item of danhSachAnh) {
        const url = typeof item === "string" ? item.trim() : String(item?.duong_dan_anh || "").trim();
        if (!url) continue;
        const note = typeof item === "string" ? null : (item?.ghi_chu ? String(item.ghi_chu).trim() : null);
        await db.query(
            `INSERT INTO anh_kiem_tra_xe (ma_ban_giao, ma_nhan_lai, duong_dan_anh, loai_anh, ghi_chu)
             VALUES (?, ?, ?, ?, ?)`,
            [maBanGiao, maNhanLai, url, loaiAnh, note]
        );
    }
};

// ==================== 1. BÀN GIAO & NHẬN LẠI XE ====================
exports.getHandoverOverview = async (req, res) => {
    try {
        const [bookings] = await db.query(`
            SELECT
                dt.ma_don_thue,
                dt.trang_thai AS trang_thai_don,
                dt.tong_tien_thue,
                dt.tien_coc,
                dt.hinh_thuc_nhan_xe,
                dt.dia_chi_giao_xe,
                dt.phi_giao_xe,
                dt.hinh_thuc_the_chap,
                dt.tien_coc_the_chap,
                dt.tien_coc_giu_cho,
                dt.tien_thue_con_lai,
                cn.ten_chi_nhanh AS ten_chi_nhanh_nhan,
                cn.dia_chi AS dia_chi_chi_nhanh_nhan,
                COALESCE(
                    (
                        SELECT SUM(tt.so_tien)
                        FROM thanh_toan tt
                        WHERE tt.ma_don_thue = dt.ma_don_thue
                          AND UPPER(tt.trang_thai) = 'DA_THANH_TOAN'
                          AND UPPER(tt.loai_giao_dich) NOT IN ('KY_QUY', 'HOAN_KY_QUY', 'PHU_PHI')
                    ),
                    0
                ) AS tong_da_thanh_toan,
                GREATEST(
                    0,
                    COALESCE(dt.tong_tien_thue, 0) - COALESCE(
                        (
                            SELECT SUM(tt.so_tien)
                            FROM thanh_toan tt
                            WHERE tt.ma_don_thue = dt.ma_don_thue
                              AND UPPER(tt.trang_thai) = 'DA_THANH_TOAN'
                              AND UPPER(tt.loai_giao_dich) NOT IN ('KY_QUY', 'HOAN_KY_QUY', 'PHU_PHI')
                        ),
                        0
                    )
                ) AS so_tien_con_thieu,
                kh.ho_ten AS ten_khach_hang,
                kh.so_dien_thoai,
                x.ma_xe,
                x.bien_so_xe,
                x.so_km_hien_tai,
                x.gia_thue_ngay,
                x.phi_tre_moi_gio,
                x.trang_thai AS trang_thai_xe,
                dx.ten_dong_xe,
                dx.loai_nhien_lieu,
                ct.thoi_gian_nhan,
                ct.thoi_gian_tra,
                ct.don_gia_ngay,
                bg.ma_ban_giao,
                bg.thoi_gian_ban_giao,
                bg.so_km_ban_giao,
                bg.muc_nhien_lieu AS nhien_lieu_ban_giao,
                bg.tinh_trang_xe AS tinh_trang_ban_giao,
                nl.ma_nhan_lai,
                nl.thoi_gian_nhan_lai,
                nl.so_km_nhan_lai,
                nl.muc_nhien_lieu AS nhien_lieu_nhan_lai,
                nl.tinh_trang_xe AS tinh_trang_nhan_lai,
                nl.so_gio_tre,
                nl.phi_tre_gio,
                nl.phi_nhien_lieu,
                nl.phi_etc,
                nl.phi_ve_sinh,
                nl.phi_hu_hong,
                nl.tong_phi_phat_sinh,
                nl.tien_hoan_coc_du,
                nl.tien_thu_them,
                nl.trang_thai_quyet_toan
            FROM don_thue dt
            JOIN khach_hang kh ON kh.ma_khach_hang = dt.ma_khach_hang
            JOIN chi_tiet_don_thue ct ON ct.ma_don_thue = dt.ma_don_thue
            JOIN xe x ON x.ma_xe = ct.ma_xe
            JOIN dong_xe dx ON dx.ma_dong_xe = x.ma_dong_xe
            LEFT JOIN chi_nhanh cn ON cn.ma_chi_nhanh = dt.ma_chi_nhanh_nhan
            LEFT JOIN ban_giao_xe bg ON bg.ma_don_thue = dt.ma_don_thue AND bg.ma_xe = x.ma_xe
            LEFT JOIN nhan_lai_xe nl ON nl.ma_don_thue = dt.ma_don_thue AND nl.ma_xe = x.ma_xe
            WHERE UPPER(dt.trang_thai) IN ('DA_XAC_NHAN', 'DANG_THUE', 'HOAN_THANH')
            ORDER BY dt.ma_don_thue DESC
        `);

        return res.status(200).json({ success: true, data: bookings });
    } catch (error) {
        console.error("GET_HANDOVER_OVERVIEW_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tải dữ liệu bàn giao xe", error: error.message });
    }
};

exports.getHandoverImages = async (req, res) => {
    const { ma_ban_giao, ma_nhan_lai } = req.query;
    if (!ma_ban_giao && !ma_nhan_lai) {
        return res.status(200).json({ success: true, data: [] });
    }

    try {
        const conditions = [];
        const params = [];
        if (ma_ban_giao) {
            conditions.push("ma_ban_giao = ?");
            params.push(Number(ma_ban_giao));
        }
        if (ma_nhan_lai) {
            conditions.push("ma_nhan_lai = ?");
            params.push(Number(ma_nhan_lai));
        }

        const [rows] = await db.query(
            `SELECT ma_anh_kiem_tra, ma_ban_giao, ma_nhan_lai, duong_dan_anh, thoi_gian_chup, loai_anh, ghi_chu
             FROM anh_kiem_tra_xe
             WHERE ${conditions.join(" OR ")}
             ORDER BY ma_anh_kiem_tra ASC`,
            params
        );

        return res.status(200).json({ success: true, data: rows });
    } catch (error) {
        console.error("GET_HANDOVER_IMAGES_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tải ảnh hiện trạng xe", error: error.message });
    }
};

exports.createHandover = async (req, res) => {
    const {
        ma_don_thue,
        ma_xe,
        so_km_ban_giao,
        muc_nhien_lieu,
        tinh_trang_xe,
        xac_nhan_khach_hang,
        ghi_chu,
        danh_sach_anh,
        phuong_thuc_thanh_toan,
        phuong_thuc,
        da_nhan_du_tien,
        da_nhan_the_chap,
        hinh_thuc_the_chap,
        tien_coc_the_chap,
    } = req.body;

    if (!ma_don_thue || !ma_xe || so_km_ban_giao === undefined) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập mã đơn thuê, mã xe và số km bàn giao" });
    }

    const paymentMethod = String(phuong_thuc_thanh_toan || phuong_thuc || "").trim().toUpperCase();
    const isPaymentConfirmed = da_nhan_du_tien === true || da_nhan_du_tien === "true" || da_nhan_du_tien === 1 || da_nhan_du_tien === "1";
    const isCollateralConfirmed = da_nhan_the_chap === true || da_nhan_the_chap === "true" || da_nhan_the_chap === 1 || da_nhan_the_chap === "1";

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        const [bookingRows] = await conn.query(
            `SELECT ma_don_thue, tong_tien_thue, trang_thai, hinh_thuc_the_chap, tien_coc_the_chap
             FROM don_thue
             WHERE ma_don_thue = ?
             FOR UPDATE`,
            [ma_don_thue]
        );

        if (bookingRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy đơn thuê" });
        }

        if (String(bookingRows[0].trang_thai || "").toUpperCase() !== "DA_XAC_NHAN") {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Đơn thuê chưa ở trạng thái Đã xác nhận nên không thể thực hiện bàn giao",
            });
        }

        const [existingHandover] = await conn.query(
            `SELECT ma_ban_giao FROM ban_giao_xe WHERE ma_don_thue = ? AND ma_xe = ? LIMIT 1`,
            [ma_don_thue, ma_xe]
        );

        if (existingHandover.length > 0) {
            await conn.rollback();
            return res.status(409).json({ success: false, message: "Xe của đơn thuê này đã được bàn giao trước đó" });
        }

        const [paidRows] = await conn.query(
            `SELECT COALESCE(SUM(so_tien), 0) AS tong_da_thanh_toan
             FROM thanh_toan
             WHERE ma_don_thue = ?
               AND UPPER(trang_thai) = 'DA_THANH_TOAN'
               AND UPPER(loai_giao_dich) <> 'KY_QUY'`,
            [ma_don_thue]
        );

        const tongTienThue = Number(bookingRows[0].tong_tien_thue || 0);
        const tongDaThanhToan = Number(paidRows[0]?.tong_da_thanh_toan || 0);
        const soTienConThieu = Math.max(0, tongTienThue - tongDaThanhToan);

        if (soTienConThieu > 0) {
            if (!["TIEN_MAT", "CHUYEN_KHOAN"].includes(paymentMethod)) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng chọn phương thức thanh toán (Tiền mặt hoặc Chuyển khoản)"
                });
            }
            if (!isPaymentConfirmed) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng xác nhận đã thu đủ tiền thuê còn lại từ khách trước khi giao xe"
                });
            }
        }

        const rawCollateralInput =
            hinh_thuc_the_chap !== undefined && hinh_thuc_the_chap !== null && String(hinh_thuc_the_chap).trim() !== ""
                ? String(hinh_thuc_the_chap).trim().toUpperCase()
                : String(bookingRows[0].hinh_thuc_the_chap || "TIEN_MAT").trim().toUpperCase();

        if (rawCollateralInput === "MIEN_COC" || !["TIEN_MAT", "XE_MAY_CA_VET"].includes(rawCollateralInput)) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Hình thức thế chấp không hợp lệ. Hệ thống chỉ hỗ trợ TIEN_MAT hoặc XE_MAY_CA_VET."
            });
        }

        const collateralType = rawCollateralInput;
        let collateralAmount = 0;
        if (collateralType === "TIEN_MAT") {
            const rawAmt =
                tien_coc_the_chap !== undefined && tien_coc_the_chap !== null && String(tien_coc_the_chap).trim() !== ""
                    ? Number(tien_coc_the_chap)
                    : Number(bookingRows[0].tien_coc_the_chap || 5000000);
            if (!Number.isFinite(rawAmt) || rawAmt < 5000000 || rawAmt > 15000000) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Mức cọc thế chấp bằng tiền mặt/chuyển khoản phải từ 5.000.000 đ đến 15.000.000 đ."
                });
            }
            collateralAmount = rawAmt;
        }

        if (!isCollateralConfirmed) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Vui lòng xác nhận đã nhận cọc / tài sản thế chấp từ khách trước khi giao xe"
            });
        }

        const maNhanVien = await getStaffId(req.user);

        const [result] = await conn.query(
            `INSERT INTO ban_giao_xe (ma_don_thue, ma_xe, ma_nhan_vien, thoi_gian_ban_giao, so_km_ban_giao, muc_nhien_lieu, tinh_trang_xe, xac_nhan_khach_hang, ghi_chu)
             VALUES (?, ?, ?, NOW(), ?, ?, ?, ?, ?)`,
            [ma_don_thue, ma_xe, maNhanVien, Number(so_km_ban_giao), muc_nhien_lieu || "100%", tinh_trang_xe || "Bình thường", xac_nhan_khach_hang || "Đã ký nhận", ghi_chu || null]
        );

        if (Array.isArray(danh_sach_anh) && danh_sach_anh.length > 0) {
            for (const item of danh_sach_anh) {
                const url = typeof item === "string" ? item.trim() : String(item?.duong_dan_anh || "").trim();
                if (!url) continue;
                const note = typeof item === "string" ? null : (item?.ghi_chu ? String(item.ghi_chu).trim() : null);
                await conn.query(
                    `INSERT INTO anh_kiem_tra_xe (ma_ban_giao, ma_nhan_lai, duong_dan_anh, loai_anh, ghi_chu)
                     VALUES (?, ?, ?, ?, ?)`,
                    [result.insertId, null, url, "BAN_GIAO", note]
                );
            }
        }

        if (soTienConThieu > 0) {
            const txCode = `HANDOVER-${ma_don_thue}-${Date.now()}`;
            await conn.query(
                `INSERT INTO thanh_toan
                 (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                 VALUES (?, 'THANH_TOAN_CON_LAI', ?, ?, ?, 'DA_THANH_TOAN', NOW())`,
                [ma_don_thue, soTienConThieu, paymentMethod, txCode]
            );
        }

        if (collateralType === "TIEN_MAT" && collateralAmount > 0) {
            const [existingKyQuy] = await conn.query(
                `SELECT ma_thanh_toan
                 FROM thanh_toan
                 WHERE ma_don_thue = ?
                   AND UPPER(loai_giao_dich) = 'KY_QUY'
                   AND UPPER(trang_thai) = 'DA_THANH_TOAN'
                 LIMIT 1`,
                [ma_don_thue]
            );
            if (existingKyQuy.length === 0) {
                const collateralTxCode = `COLLATERAL-${ma_don_thue}-${Date.now()}`;
                await conn.query(
                    `INSERT INTO thanh_toan
                     (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                     VALUES (?, 'KY_QUY', ?, ?, ?, 'DA_THANH_TOAN', NOW())`,
                    [ma_don_thue, collateralAmount, paymentMethod || "TIEN_MAT", collateralTxCode]
                );
            }
        }

        await conn.query(
            `UPDATE don_thue
             SET trang_thai = 'DANG_THUE',
                 hinh_thuc_the_chap = ?,
                 tien_coc_the_chap = ?
             WHERE ma_don_thue = ?`,
            [collateralType, collateralAmount, ma_don_thue]
        );
        await conn.query(`UPDATE xe SET trang_thai = 'DANG_THUE', so_km_hien_tai = ? WHERE ma_xe = ?`, [Number(so_km_ban_giao), ma_xe]);

        await conn.commit();

        let emailResult = { sent: false };
        try {
            emailResult = await sendHandoverConfirmationEmail({
                maDonThue: ma_don_thue,
                soTienThuThem: soTienConThieu,
                phuongThucThanhToan: paymentMethod || null,
            });
        } catch (mailError) {
            console.error("HANDOVER_EMAIL_ERROR:", mailError);
        }

        return res.status(201).json({
            success: true,
            message: soTienConThieu > 0
                ? "Đã xác nhận giao xe thành công, ghi nhận thanh toán còn thiếu và gửi biên nhận cho khách"
                : "Đã xác nhận giao xe thành công (đơn thuê đã thanh toán đủ)",
            data: {
                ma_ban_giao: result.insertId,
                so_tien_da_thu_them: soTienConThieu,
                email_sent: Boolean(emailResult?.sent),
            }
        });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error("CREATE_HANDOVER_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể lập biên bản bàn giao xe", error: error.message });
    } finally {
        if (conn) conn.release();
    }
};

exports.createReturnVehicle = async (req, res) => {
    const {
        ma_don_thue,
        ma_xe,
        thoi_gian_nhan_lai,
        so_km_nhan_lai,
        muc_nhien_lieu,
        tinh_trang_xe,
        ghi_chu,
        co_hu_hong,
        danh_sach_anh,
        phi_nhien_lieu,
        phi_etc,
        phi_ve_sinh,
        phi_hu_hong,
        phuong_thuc_quyet_toan,
        phuong_thuc_thanh_toan,
        phuong_thuc,
        da_thu_phu_phi,
        da_xac_nhan_quyet_toan,
    } = req.body;

    if (!ma_don_thue || !ma_xe || so_km_nhan_lai === undefined) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập mã đơn thuê, mã xe và số km khi nhận lại" });
    }

    const soKmNum = Number(so_km_nhan_lai);
    if (!Number.isFinite(soKmNum) || soKmNum < 0) {
        return res.status(400).json({ success: false, message: "Số ODO lúc trả xe không hợp lệ" });
    }

    const phiNhienLieu = Math.max(0, Number(phi_nhien_lieu || 0) || 0);
    const phiEtc = Math.max(0, Number(phi_etc || 0) || 0);
    const phiVeSinh = Math.max(0, Number(phi_ve_sinh || 0) || 0);
    const phiHuHong = Math.max(0, Number(phi_hu_hong || 0) || 0);

    const hasDamage = co_hu_hong === true || co_hu_hong === "true" || co_hu_hong === 1 || co_hu_hong === "1";
    const settlementMethod = String(
        phuong_thuc_quyet_toan || phuong_thuc_thanh_toan || phuong_thuc || "TIEN_MAT"
    )
        .trim()
        .toUpperCase();
    const validSettlementMethod = ["TIEN_MAT", "CHUYEN_KHOAN"].includes(settlementMethod)
        ? settlementMethod
        : "TIEN_MAT";
    const isExtraPaidConfirmed =
        da_thu_phu_phi === true ||
        da_thu_phu_phi === "true" ||
        da_thu_phu_phi === 1 ||
        da_thu_phu_phi === "1" ||
        da_xac_nhan_quyet_toan === true ||
        da_xac_nhan_quyet_toan === "true" ||
        da_xac_nhan_quyet_toan === 1 ||
        da_xac_nhan_quyet_toan === "1";

    const parsedReturnTime = parseReturnDateTime(thoi_gian_nhan_lai);

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        const [orderRows] = await conn.query(
            `SELECT dt.ma_don_thue, dt.trang_thai, dt.hinh_thuc_the_chap, dt.tien_coc_the_chap,
                    ct.thoi_gian_tra, ct.don_gia_ngay,
                    x.gia_thue_ngay, x.phi_tre_moi_gio, x.so_km_hien_tai,
                    x.chu_ky_bao_tri_km, x.km_bao_tri_tiep_theo,
                    bg.ma_ban_giao, bg.so_km_ban_giao
             FROM don_thue dt
             JOIN chi_tiet_don_thue ct ON ct.ma_don_thue = dt.ma_don_thue AND ct.ma_xe = ?
             JOIN xe x ON x.ma_xe = ct.ma_xe
             LEFT JOIN ban_giao_xe bg ON bg.ma_don_thue = dt.ma_don_thue AND bg.ma_xe = x.ma_xe
             WHERE dt.ma_don_thue = ?
             ORDER BY bg.ma_ban_giao DESC
             LIMIT 1
             FOR UPDATE`,
            [ma_xe, ma_don_thue]
        );

        if (orderRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy thông tin đơn thuê và xe cần nhận lại" });
        }

        const orderInfo = orderRows[0];
        const currentOrderStatus = String(orderInfo.trang_thai || "").trim().toUpperCase();
        if (currentOrderStatus !== "DANG_THUE") {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Không thể lập biên bản nhận lại xe vì đơn thuê đang ở trạng thái ${currentOrderStatus || "không hợp lệ"} (yêu cầu DANG_THUE).`,
            });
        }

        if (!orderInfo.ma_ban_giao) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Đơn thuê chưa có biên bản bàn giao xe nên không thể thực hiện nhận lại xe.",
            });
        }

        if (orderInfo.so_km_ban_giao !== null && orderInfo.so_km_ban_giao !== undefined && soKmNum < Number(orderInfo.so_km_ban_giao)) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Số km nhận lại (${soKmNum.toLocaleString("vi-VN")} km) không thể nhỏ hơn số km lúc giao (${Number(orderInfo.so_km_ban_giao).toLocaleString("vi-VN")} km)`,
            });
        }

        const [existingReturn] = await conn.query(
            `SELECT ma_nhan_lai
             FROM nhan_lai_xe
             WHERE ma_don_thue = ? AND ma_xe = ?
             LIMIT 1
             FOR UPDATE`,
            [ma_don_thue, ma_xe]
        );

        if (existingReturn.length > 0) {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: "Xe của đơn thuê này đã được lập biên bản nhận lại trước đó",
            });
        }

        // Tự động tính số giờ trễ & phí trễ giờ so với thời gian trả dự kiến
        const expectedReturnDate = new Date(orderInfo.thoi_gian_tra);
        const giaThueNgay = Number(orderInfo.gia_thue_ngay || orderInfo.don_gia_ngay || 0);
        const phiTreMoiGio = Number(orderInfo.phi_tre_moi_gio || 100000);
        const diffMs = parsedReturnTime.date.getTime() - expectedReturnDate.getTime();
        const soGioTre =
            !Number.isNaN(expectedReturnDate.getTime()) && diffMs > 0
                ? Math.ceil(diffMs / (1000 * 60 * 60))
                : 0;

        let phiTreGio = 0;
        if (soGioTre > 5) {
            phiTreGio = giaThueNgay;
        } else if (soGioTre > 0) {
            phiTreGio = soGioTre * phiTreMoiGio;
        }

        const phiHuHongEffective = hasDamage ? 0 : phiHuHong;
        const tongPhiPhatSinh = phiTreGio + phiNhienLieu + phiEtc + phiVeSinh + phiHuHongEffective;

        // Phân nhánh quyết toán theo hinh_thuc_the_chap của đơn thuê (chỉ hỗ trợ TIEN_MAT và XE_MAY_CA_VET)
        const collateralType = String(orderInfo.hinh_thuc_the_chap || "TIEN_MAT").trim().toUpperCase();
        const isNonCashCollateral = collateralType === "XE_MAY_CA_VET";
        const tienCocTheChap = isNonCashCollateral ? 0 : Math.max(0, Number(orderInfo.tien_coc_the_chap || 0));

        let tienHoanCocDu = 0;
        let tienThuThem = 0;
        let trangThaiQuyetToan = "DA_QUYET_TOAN";

        if (hasDamage) {
            // Có hư hại: TẠM GIỮ cọc thế chấp / tài sản thế chấp chờ Kỹ thuật viên kiểm định & chốt hóa đơn sửa chữa
            tienHoanCocDu = 0;
            tienThuThem = 0;
            trangThaiQuyetToan = "CHO_KIEM_DINH_HU_HAI";
        } else {
            if (isNonCashCollateral) {
                tienHoanCocDu = 0;
                tienThuThem = tongPhiPhatSinh;
            } else {
                tienHoanCocDu = Math.max(0, tienCocTheChap - tongPhiPhatSinh);
                tienThuThem = Math.max(0, tongPhiPhatSinh - tienCocTheChap);
            }

            if (tienThuThem > 0 && !isExtraPaidConfirmed) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Vui lòng xác nhận đã thu bù đủ ${tienThuThem.toLocaleString("vi-VN")} đ tiền phụ phí phát sinh trước khi hoàn tất nhận xe`,
                });
            }
        }

        const maNhanVien = await getStaffId(req.user);

        const [result] = await conn.query(
            `INSERT INTO nhan_lai_xe (
                ma_don_thue, ma_xe, ma_nhan_vien, thoi_gian_nhan_lai, so_km_nhan_lai,
                muc_nhien_lieu, tinh_trang_xe, ghi_chu,
                so_gio_tre, phi_tre_gio, phi_nhien_lieu, phi_etc, phi_ve_sinh, phi_hu_hong,
                tong_phi_phat_sinh, tien_hoan_coc_du, tien_thu_them, trang_thai_quyet_toan
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                ma_don_thue,
                ma_xe,
                maNhanVien,
                parsedReturnTime.sql,
                soKmNum,
                muc_nhien_lieu || "100%",
                tinh_trang_xe || "Bình thường",
                ghi_chu || null,
                soGioTre,
                phiTreGio,
                phiNhienLieu,
                phiEtc,
                phiVeSinh,
                phiHuHongEffective,
                tongPhiPhatSinh,
                tienHoanCocDu,
                tienThuThem,
                trangThaiQuyetToan,
            ]
        );

        if (Array.isArray(danh_sach_anh) && danh_sach_anh.length > 0) {
            for (const item of danh_sach_anh) {
                const url = typeof item === "string" ? item.trim() : String(item?.duong_dan_anh || "").trim();
                if (!url) continue;
                const note = typeof item === "string" ? null : (item?.ghi_chu ? String(item.ghi_chu).trim() : null);
                await conn.query(
                    `INSERT INTO anh_kiem_tra_xe (ma_ban_giao, ma_nhan_lai, duong_dan_anh, loai_anh, ghi_chu)
                     VALUES (?, ?, ?, ?, ?)`,
                    [null, result.insertId, url, "NHAN_LAI", note]
                );
            }
        }

        // Lập phiếu quyết toán các khoản phát sinh chi tiết (nếu có)
        const feePaymentStatus = hasDamage ? "CHO_THANH_TOAN" : "DA_THANH_TOAN";
        const surchargeItems = [
            {
                loai_phi: "PHI_TRE_GIO",
                so_tien: phiTreGio,
                ly_do: soGioTre > 5
                    ? `Trả xe trễ ${soGioTre} giờ (> 5 giờ tính 1 ngày thuê)`
                    : `Trả xe trễ ${soGioTre} giờ`,
            },
            { loai_phi: "PHI_NHIEN_LIEU", so_tien: phiNhienLieu, ly_do: `Phụ phí nhiên liệu / sạc pin lúc trả (${muc_nhien_lieu || "100%"})` },
            { loai_phi: "PHI_ETC", so_tien: phiEtc, ly_do: "Phí cầu đường không dừng ETC phát sinh trong chuyến đi" },
            { loai_phi: "PHI_VE_SINH", so_tien: phiVeSinh, ly_do: "Phí vệ sinh / khử mùi xe khi nhận lại" },
            { loai_phi: "PHI_HU_HONG", so_tien: phiHuHongEffective, ly_do: "Phí bồi thường trầy xước / hư hỏng khi trả xe" },
        ];

        for (const fee of surchargeItems) {
            if (fee.so_tien > 0) {
                await conn.query(
                    `INSERT INTO phi_phat_sinh (ma_don_thue, ma_nhan_vien, loai_phi, so_tien, ly_do, trang_thai)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [ma_don_thue, maNhanVien, fee.loai_phi, fee.so_tien, fee.ly_do, feePaymentStatus]
                );
            }
        }

        // Chỉ ghi nhận hoàn cọc / thu bù phụ phí ngay nếu KHÔNG có hư hại (hasDamage = false)
        const nowStamp = Date.now();
        if (!hasDamage && tienHoanCocDu > 0) {
            await conn.query(
                `INSERT INTO thanh_toan
                 (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                 VALUES (?, 'HOAN_KY_QUY', ?, ?, ?, 'DA_THANH_TOAN', NOW())`,
                [ma_don_thue, tienHoanCocDu, validSettlementMethod, `REFUND-${ma_don_thue}-${nowStamp}`]
            );
        }

        if (!hasDamage && tienThuThem > 0) {
            await conn.query(
                `INSERT INTO thanh_toan
                 (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                 VALUES (?, 'PHU_PHI', ?, ?, ?, 'DA_THANH_TOAN', NOW())`,
                [ma_don_thue, tienThuThem, validSettlementMethod, `SURCHARGE-${ma_don_thue}-${nowStamp + 1}`]
            );
        }

        await conn.query(`UPDATE don_thue SET trang_thai = 'HOAN_THANH' WHERE ma_don_thue = ?`, [ma_don_thue]);
        if (!hasDamage) {
            await conn.query(
                `UPDATE hop_dong
                 SET trang_thai = 'DA_THANH_LY'
                 WHERE ma_don_thue = ?
                   AND UPPER(COALESCE(trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'TU_CHOI', 'DA_THANH_LY')`,
                [ma_don_thue]
            );
        }

        const kmBaoTriTiepTheo =
            orderInfo.km_bao_tri_tiep_theo !== null && orderInfo.km_bao_tri_tiep_theo !== undefined
                ? Number(orderInfo.km_bao_tri_tiep_theo)
                : null;
        const chuKyBaoTriKm = Number(orderInfo.chu_ky_bao_tri_km || 5000);
        const isDuePeriodic = kmBaoTriTiepTheo !== null && soKmNum >= kmBaoTriTiepTheo;

        const trangThaiXeMoi = hasDamage || isDuePeriodic ? "BAO_TRI" : "SAN_SANG";
        await conn.query(
            `UPDATE xe SET trang_thai = ?, so_km_hien_tai = ? WHERE ma_xe = ?`,
            [trangThaiXeMoi, soKmNum, ma_xe]
        );

        await conn.query(
            `INSERT INTO lich_su_don_thue
             (ma_don_thue, ma_nhan_vien, trang_thai_cu, trang_thai_moi, thoi_diem_thay_doi, ghi_chu)
             VALUES (?, ?, ?, 'HOAN_THANH', NOW(), ?)`,
            [
                ma_don_thue,
                maNhanVien,
                orderInfo.trang_thai || "DANG_THUE",
                hasDamage
                    ? `Nhận lại xe có hư hại — TẠM GIỮ cọc thế chấp chờ kiểm định & chốt hóa đơn sửa chữa (Phụ phí tạm tính khác: ${tongPhiPhatSinh.toLocaleString("vi-VN")}đ)`
                    : `Nhận lại xe & quyết toán hoàn tất (Phát sinh: ${tongPhiPhatSinh.toLocaleString("vi-VN")}đ, Hoàn cọc: ${tienHoanCocDu.toLocaleString("vi-VN")}đ, Thu thêm: ${tienThuThem.toLocaleString("vi-VN")}đ)`,
            ]
        );

        let periodicOrderId = null;
        let createdPeriodicOrder = false;
        let damageOrderId = null;
        let createdDamageOrder = false;

        // 1) Tự động kích hoạt lệnh Bảo trì định kỳ nếu xe chạm/vượt mốc km_bao_tri_tiep_theo
        if (isDuePeriodic) {
            const [existingPeriodic] = await conn.query(
                `SELECT ma_lenh_bao_tri
                 FROM lenh_bao_tri
                 WHERE ma_xe = ?
                   AND UPPER(COALESCE(loai_bao_tri, '')) = 'DINH_KY'
                   AND UPPER(COALESCE(trang_thai, 'MOI_TAO')) IN (${OPEN_MAINTENANCE_STATUSES_SQL})
                 LIMIT 1
                 FOR UPDATE`,
                [ma_xe]
            );

            if (existingPeriodic.length > 0) {
                periodicOrderId = existingPeriodic[0].ma_lenh_bao_tri;
            } else {
                const noiDungDinhKy = `Bảo trì định kỳ tự động sau khi trả xe (Đơn #${ma_don_thue}): ODO ${soKmNum.toLocaleString("vi-VN")} km đã chạm/vượt mốc ${kmBaoTriTiepTheo.toLocaleString("vi-VN")} km (chu kỳ ${chuKyBaoTriKm.toLocaleString("vi-VN")} km)`;
                const [periodicRes] = await conn.query(
                    `INSERT INTO lenh_bao_tri
                     (ma_xe, ma_nhan_vien_phu_trach, loai_bao_tri, don_thue_id, noi_dung_cong_viec,
                      thoi_gian_tiep_nhan, thoi_gian_bat_dau, thoi_gian_hoan_tat,
                      chi_phi_du_kien, chi_phi_thuc_te, tien_vat_tu, tien_cong, tong_chi_phi,
                      trang_thai, trang_thai_quyet_toan_khach)
                     VALUES (?, NULL, 'DINH_KY', NULL, ?, NOW(), NULL, NULL, 0, 0, 0, 0, 0, 'MOI_TAO', 'KHONG_AP_DUNG')`,
                    [ma_xe, noiDungDinhKy]
                );
                periodicOrderId = periodicRes.insertId;
                createdPeriodicOrder = true;
            }
        }

        // 2) Tách lệnh độc lập Sửa chữa hư hại (gắn don_thue_id) nếu có hư hỏng do khách thuê
        if (hasDamage) {
            const [existingDamage] = await conn.query(
                `SELECT ma_lenh_bao_tri
                 FROM lenh_bao_tri
                 WHERE ma_xe = ?
                   AND UPPER(COALESCE(loai_bao_tri, '')) = 'SUA_CHUA_HU_HAI'
                   AND don_thue_id = ?
                   AND UPPER(COALESCE(trang_thai, 'MOI_TAO')) IN (${OPEN_MAINTENANCE_STATUSES_SQL})
                 LIMIT 1
                 FOR UPDATE`,
                [ma_xe, ma_don_thue]
            );

            if (existingDamage.length > 0) {
                damageOrderId = existingDamage[0].ma_lenh_bao_tri;
            } else {
                const tinhTrangText = String(tinh_trang_xe || "").trim();
                const ghiChuText = String(ghi_chu || "").trim();
                const noiDungCongViec = [
                    tinhTrangText
                        ? `Hiện trạng hư hại khi nhận lại (Đơn #${ma_don_thue}): ${tinhTrangText}`
                        : `Phát hiện trầy xước / hư hỏng khi nhận lại xe (Đơn #${ma_don_thue})`,
                    ghiChuText ? `Ghi chú: ${ghiChuText}` : null,
                ]
                    .filter(Boolean)
                    .join(" | ");

                const [orderResult] = await conn.query(
                    `INSERT INTO lenh_bao_tri
                     (ma_xe, ma_nhan_vien_phu_trach, loai_bao_tri, don_thue_id, noi_dung_cong_viec,
                      thoi_gian_tiep_nhan, thoi_gian_bat_dau, thoi_gian_hoan_tat,
                      chi_phi_du_kien, chi_phi_thuc_te, tien_vat_tu, tien_cong, tong_chi_phi,
                      trang_thai, trang_thai_quyet_toan_khach)
                     VALUES (?, NULL, 'SUA_CHUA_HU_HAI', ?, ?, NOW(), NULL, NULL, 0, 0, 0, 0, 0, 'MOI_TAO', 'CHO_QUYET_TOAN')`,
                    [ma_xe, ma_don_thue, noiDungCongViec]
                );
                damageOrderId = orderResult.insertId;
                createdDamageOrder = true;
            }
        }

        const autoOrderId = damageOrderId || periodicOrderId;

        await conn.commit();
        conn.release();
        conn = null;

        let emailResult = { sent: false };
        if (!hasDamage) {
            try {
                emailResult = await sendReturnSettlementEmail({
                    maDonThue: Number(ma_don_thue),
                    maNhanLai: result.insertId,
                    phuongThucQuyetToan: validSettlementMethod,
                });
            } catch (mailError) {
                console.error("RETURN_SETTLEMENT_EMAIL_ERROR:", mailError);
            }
        }

        let responseMessage = "Đã nhận lại xe, hoàn tất quyết toán hoàn cọc, mở sẵn sàng xe và gửi email biên nhận cho khách";
        if (hasDamage && isDuePeriodic) {
            responseMessage = `Đã nhận lại xe, TẠM GIỮ cọc thế chấp chờ kiểm định hư hại & tách 2 lệnh độc lập: Bảo trì định kỳ (#${periodicOrderId}) và Sửa chữa hư hại (#${damageOrderId})`;
        } else if (hasDamage) {
            responseMessage = createdDamageOrder
                ? `Đã nhận lại xe, TẠM GIỮ cọc thế chấp chờ kiểm định, tạo lệnh Sửa chữa hư hại #${damageOrderId} (Đơn #${ma_don_thue}) và chuyển xe sang Bảo trì`
                : `Đã nhận lại xe, TẠM GIỮ cọc thế chấp chờ kiểm định theo lệnh Sửa chữa hư hại #${damageOrderId}`;
        } else if (isDuePeriodic) {
            responseMessage = createdPeriodicOrder
                ? `Đã nhận lại xe; xe chạm mốc ODO (${soKmNum.toLocaleString("vi-VN")} km) nên đã tự động tạo lệnh Bảo trì định kỳ #${periodicOrderId} và ẩn xe khỏi danh sách cho thuê`
                : `Đã nhận lại xe; xe chạm mốc ODO nên giữ trạng thái Bảo trì theo lệnh định kỳ #${periodicOrderId}`;
        }

        return res.status(201).json({
            success: true,
            message: responseMessage,
            data: {
                ma_nhan_lai: result.insertId,
                so_gio_tre: soGioTre,
                phi_tre_gio: phiTreGio,
                tong_phi_phat_sinh: tongPhiPhatSinh,
                tien_hoan_coc_du: tienHoanCocDu,
                tien_thu_them: tienThuThem,
                trang_thai_quyet_toan: trangThaiQuyetToan,
                ma_lenh_bao_tri: autoOrderId,
                ma_lenh_bao_tri_dinh_ky: periodicOrderId,
                ma_lenh_sua_chua_hu_hai: damageOrderId,
                da_tao_lenh_dinh_ky: createdPeriodicOrder,
                da_tao_lenh_bao_tri: createdDamageOrder || createdPeriodicOrder,
                email_sent: Boolean(emailResult?.sent),
            },
        });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error("CREATE_RETURN_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể lập biên bản nhận lại xe", error: error.message });
    } finally {
        if (conn) conn.release();
    }
};

// ==================== 2. KIỂM ĐỊNH & BẢO TRÌ KỸ THUẬT ====================
exports.getMaintenanceOverview = async (req, res) => {
    try {
        // Tự động kiểm tra xe SAN_SANG chạm mốc KM bảo trì định kỳ
        await syncDuePeriodicMaintenanceOrders();

        const [orders] = await db.query(`
            SELECT
                lbt.*,
                x.bien_so_xe,
                x.so_km_hien_tai,
                x.chu_ky_bao_tri_km,
                x.km_bao_tri_tiep_theo,
                x.trang_thai AS trang_thai_xe,
                dx.ten_dong_xe,
                nv.ho_ten AS ten_nhan_vien,
                dt.hinh_thuc_the_chap,
                dt.tien_coc_the_chap,
                kh.ho_ten AS ten_khach_hang,
                kh.so_dien_thoai AS sdt_khach_hang,
                nl_latest.phi_tre_gio,
                nl_latest.phi_nhien_lieu,
                nl_latest.phi_etc,
                nl_latest.phi_ve_sinh,
                nl_latest.tien_hoan_coc_du,
                nl_latest.tien_thu_them,
                nl_latest.trang_thai_quyet_toan AS trang_thai_quyet_toan_don,
                (
                    SELECT COUNT(*)
                    FROM lenh_bao_tri lbt2
                    WHERE lbt2.ma_xe = lbt.ma_xe
                      AND lbt2.ma_lenh_bao_tri <> lbt.ma_lenh_bao_tri
                      AND UPPER(COALESCE(lbt2.trang_thai, 'MOI_TAO')) IN (${OPEN_MAINTENANCE_STATUSES_SQL})
                ) AS so_lenh_mo_khac,
                (
                    SELECT COUNT(*)
                    FROM anh_kiem_tra_xe ak
                    LEFT JOIN nhan_lai_xe nl ON nl.ma_nhan_lai = ak.ma_nhan_lai
                    WHERE ak.loai_anh = CONCAT('BAO_TRI_', lbt.ma_lenh_bao_tri)
                       OR (
                           ak.ma_nhan_lai IS NOT NULL
                           AND nl.ma_xe = lbt.ma_xe
                           AND ABS(TIMESTAMPDIFF(SECOND, nl.thoi_gian_nhan_lai, lbt.thoi_gian_tiep_nhan)) <= 60
                       )
                ) AS so_luong_anh
            FROM lenh_bao_tri lbt
            JOIN xe x ON x.ma_xe = lbt.ma_xe
            JOIN dong_xe dx ON dx.ma_dong_xe = x.ma_dong_xe
            LEFT JOIN nhan_vien nv ON nv.ma_nhan_vien = lbt.ma_nhan_vien_phu_trach
            LEFT JOIN don_thue dt ON dt.ma_don_thue = lbt.don_thue_id
            LEFT JOIN khach_hang kh ON kh.ma_khach_hang = dt.ma_khach_hang
            LEFT JOIN (
                SELECT nl1.*
                FROM nhan_lai_xe nl1
                INNER JOIN (
                    SELECT ma_don_thue, MAX(ma_nhan_lai) AS max_id
                    FROM nhan_lai_xe
                    GROUP BY ma_don_thue
                ) nl_max ON nl_max.max_id = nl1.ma_nhan_lai
            ) nl_latest ON nl_latest.ma_don_thue = lbt.don_thue_id
            ORDER BY lbt.ma_lenh_bao_tri DESC
        `);

        const [partsRows] = await db.query(`
            SELECT
                ct.id,
                ct.bao_tri_id,
                ct.vat_tu_id,
                ct.so_luong,
                ct.don_gia_ap_dung,
                ct.thanh_tien,
                vt.ma_vat_tu_noi_bo,
                vt.ten_vat_tu,
                vt.don_vi_tinh
            FROM chi_tiet_vat_tu_bao_tri ct
            JOIN vat_tu vt ON vt.ma_vat_tu = ct.vat_tu_id
            ORDER BY ct.id ASC
        `);

        const partsByOrderId = new Map();
        for (const p of partsRows) {
            const key = Number(p.bao_tri_id);
            if (!partsByOrderId.has(key)) partsByOrderId.set(key, []);
            partsByOrderId.get(key).push({
                id: p.id,
                vat_tu_id: p.vat_tu_id,
                ma_vat_tu_noi_bo: p.ma_vat_tu_noi_bo,
                ten_vat_tu: p.ten_vat_tu,
                don_vi_tinh: p.don_vi_tinh,
                so_luong: Number(p.so_luong || 0),
                don_gia_ap_dung: Number(p.don_gia_ap_dung || 0),
                thanh_tien: Number(p.thanh_tien || 0),
            });
        }

        const ordersWithParts = orders.map((order) => ({
            ...order,
            vat_tu_su_dung: partsByOrderId.get(Number(order.ma_lenh_bao_tri)) || [],
        }));

        const [inspections] = await db.query(`
            SELECT pkd.*, x.bien_so_xe, dx.ten_dong_xe, nv.ho_ten AS ten_nhan_vien
            FROM phieu_kiem_dinh pkd
            JOIN xe x ON x.ma_xe = pkd.ma_xe
            JOIN dong_xe dx ON dx.ma_dong_xe = x.ma_dong_xe
            LEFT JOIN nhan_vien nv ON nv.ma_nhan_vien = pkd.ma_nhan_vien
            ORDER BY pkd.ma_phieu_kiem_dinh DESC
        `);

        const [vehicles] = await db.query(`
            SELECT x.ma_xe, x.bien_so_xe, x.so_km_hien_tai, x.chu_ky_bao_tri_km, x.km_bao_tri_tiep_theo, x.trang_thai, dx.ten_dong_xe
            FROM xe x
            JOIN dong_xe dx ON dx.ma_dong_xe = x.ma_dong_xe
            WHERE UPPER(x.trang_thai) <> 'NGUNG_KHAI_THAC'
            ORDER BY x.ma_xe ASC
        `);

        const [supplies] = await db.query(`
            SELECT
                vt.ma_vat_tu,
                vt.ma_vat_tu_noi_bo,
                vt.ten_vat_tu,
                vt.don_vi_tinh,
                vt.don_gia,
                vt.muc_ton_toi_thieu,
                vt.trang_thai,
                COALESCE(SUM(tk.so_luong_ton), 0) AS so_luong_ton
            FROM vat_tu vt
            LEFT JOIN ton_kho tk ON tk.ma_vat_tu = vt.ma_vat_tu
            WHERE UPPER(COALESCE(vt.trang_thai, 'DANG_SU_DUNG')) <> 'NGUNG_SU_DUNG'
            GROUP BY vt.ma_vat_tu
            ORDER BY vt.ma_vat_tu ASC
        `);

        return res.status(200).json({
            success: true,
            data: { orders: ordersWithParts, inspections, vehicles, supplies }
        });
    } catch (error) {
        console.error("GET_MAINTENANCE_OVERVIEW_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tải dữ liệu bảo trì & kiểm định", error: error.message });
    }
};

exports.getMaintenanceImages = async (req, res) => {
    const { id } = req.params;
    try {
        const [orderRows] = await db.query(
            `SELECT ma_lenh_bao_tri, ma_xe, thoi_gian_tiep_nhan
             FROM lenh_bao_tri
             WHERE ma_lenh_bao_tri = ?
             LIMIT 1`,
            [Number(id)]
        );
        if (orderRows.length === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy lệnh bảo trì" });
        }

        const order = orderRows[0];
        const [rows] = await db.query(
            `SELECT ak.ma_anh_kiem_tra, ak.duong_dan_anh, ak.thoi_gian_chup, ak.loai_anh, ak.ghi_chu, ak.ma_nhan_lai
             FROM anh_kiem_tra_xe ak
             LEFT JOIN nhan_lai_xe nl ON nl.ma_nhan_lai = ak.ma_nhan_lai
             WHERE ak.loai_anh = ?
                OR (
                    ak.ma_nhan_lai IS NOT NULL
                    AND nl.ma_xe = ?
                    AND ABS(TIMESTAMPDIFF(SECOND, nl.thoi_gian_nhan_lai, ?)) <= 60
                )
             ORDER BY ak.ma_anh_kiem_tra ASC`,
            [`BAO_TRI_${Number(id)}`, order.ma_xe, order.thoi_gian_tiep_nhan]
        );
        return res.status(200).json({ success: true, data: rows });
    } catch (error) {
        console.error("GET_MAINTENANCE_IMAGES_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tải ảnh bảo trì", error: error.message });
    }
};

exports.addMaintenanceImages = async (req, res) => {
    const { id } = req.params;
    const { danh_sach_anh } = req.body;
    if (!Array.isArray(danh_sach_anh) || danh_sach_anh.length === 0) {
        return res.status(400).json({ success: false, message: "Vui lòng chọn hoặc chụp ít nhất 1 ảnh" });
    }

    try {
        await saveInspectionImages({
            maBanGiao: null,
            maNhanLai: null,
            loaiAnh: `BAO_TRI_${Number(id)}`,
            danhSachAnh: danh_sach_anh,
        });
        return res.status(201).json({ success: true, message: "Đã lưu ảnh kiểm tra/hư hỏng vào lệnh bảo trì" });
    } catch (error) {
        console.error("ADD_MAINTENANCE_IMAGES_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể lưu ảnh bảo trì", error: error.message });
    }
};

exports.createInspection = async (req, res) => {
    const { ma_xe, ngay_kiem_dinh, so_km_kiem_dinh, ket_luan, han_kiem_dinh_tiep_theo, ghi_chu } = req.body;
    if (!ma_xe || !ngay_kiem_dinh || so_km_kiem_dinh === undefined || !ket_luan) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập đầy đủ thông tin phiếu kiểm định" });
    }

    try {
        const maNhanVien = await getStaffId(req.user);
        await db.query(
            `INSERT INTO phieu_kiem_dinh (ma_xe, ma_nhan_vien, ngay_kiem_dinh, so_km_kiem_dinh, ket_luan, han_kiem_dinh_tiep_theo, ghi_chu)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [ma_xe, maNhanVien, ngay_kiem_dinh, Number(so_km_kiem_dinh), ket_luan, han_kiem_dinh_tiep_theo || null, ghi_chu || null]
        );

        if (String(ket_luan).toUpperCase() === "KHONG_DAT") {
            await db.query(`UPDATE xe SET trang_thai = 'BAO_TRI' WHERE ma_xe = ?`, [ma_xe]);
        }

        return res.status(201).json({ success: true, message: "Đã tạo phiếu kiểm định kỹ thuật thành công" });
    } catch (error) {
        console.error("CREATE_INSPECTION_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tạo phiếu kiểm định", error: error.message });
    }
};

exports.createMaintenanceOrder = async (req, res) => {
    const { ma_xe, loai_bao_tri, don_thue_id, noi_dung_cong_viec, chi_phi_du_kien, danh_sach_anh } = req.body;
    if (!ma_xe || !loai_bao_tri || !noi_dung_cong_viec) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập đầy đủ xe, loại bảo trì và nội dung công việc" });
    }

    const rawType = String(loai_bao_tri || "").trim();
    const upperType = rawType.toUpperCase();
    const normalizedType =
        upperType === "DINH_KY" || upperType === "SUA_CHUA_HU_HAI"
            ? upperType
            : rawType.toLowerCase().includes("hư") || rawType.toLowerCase().includes("trầy")
              ? "SUA_CHUA_HU_HAI"
              : "DINH_KY";
    const parsedDonThueId =
        normalizedType === "SUA_CHUA_HU_HAI" && don_thue_id !== undefined && don_thue_id !== null && String(don_thue_id).trim() !== ""
            ? Number(don_thue_id)
            : null;
    const settlementStatus = normalizedType === "SUA_CHUA_HU_HAI" ? "CHO_QUYET_TOAN" : "KHONG_AP_DUNG";

    try {
        const maNhanVien = await getStaffId(req.user);
        const [result] = await db.query(
            `INSERT INTO lenh_bao_tri
             (ma_xe, ma_nhan_vien_phu_trach, loai_bao_tri, don_thue_id, noi_dung_cong_viec,
              thoi_gian_tiep_nhan, thoi_gian_bat_dau, chi_phi_du_kien, chi_phi_thuc_te,
              tien_vat_tu, tien_cong, tong_chi_phi, trang_thai, trang_thai_quyet_toan_khach)
             VALUES (?, ?, ?, ?, ?, NOW(), NOW(), ?, 0, 0, 0, 0, 'DANG_XU_LY', ?)`,
            [
                ma_xe,
                maNhanVien,
                normalizedType,
                Number.isFinite(parsedDonThueId) ? parsedDonThueId : null,
                noi_dung_cong_viec,
                Number(chi_phi_du_kien || 0),
                settlementStatus,
            ]
        );

        await saveInspectionImages({
            maBanGiao: null,
            maNhanLai: null,
            loaiAnh: `BAO_TRI_${result.insertId}`,
            danhSachAnh: danh_sach_anh,
        });

        await db.query(`UPDATE xe SET trang_thai = 'BAO_TRI' WHERE ma_xe = ?`, [ma_xe]);

        return res.status(201).json({ success: true, message: "Đã tạo lệnh bảo trì (kèm ảnh hiện trạng) và chuyển xe sang trạng thái Bảo trì" });
    } catch (error) {
        console.error("CREATE_MAINTENANCE_ORDER_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tạo lệnh bảo trì", error: error.message });
    }
};

exports.updateMaintenanceStatus = async (req, res) => {
    const { id } = req.params;
    const {
        trang_thai,
        noi_dung_cong_viec,
        chi_phi_thuc_te,
        tien_cong,
        vat_tu_su_dung,
        dua_xe_vao_khai_thac,
    } = req.body;

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        const [rows] = await conn.query(
            `SELECT * FROM lenh_bao_tri WHERE ma_lenh_bao_tri = ? LIMIT 1 FOR UPDATE`,
            [Number(id)]
        );
        if (rows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy lệnh bảo trì" });
        }

        const order = rows[0];
        const currentStatus = String(order.trang_thai || "MOI_TAO").toUpperCase();
        const isAlreadyCompleted = ["HOAN_TAT", "HOAN_THANH"].includes(currentStatus);
        const statusUpper = String(trang_thai || (isAlreadyCompleted ? currentStatus : "HOAN_TAT")).toUpperCase();
        const isCompleting = ["HOAN_TAT", "HOAN_THANH"].includes(statusUpper);
        const maNhanVien = await getStaffId(req.user);

        // Trường hợp lệnh đã hoàn tất trước đó và người quản trị duyệt đưa xe về Sẵn sàng
        if (isAlreadyCompleted) {
            const coQuyenDuyetXe = req.user?.vai_tro === "ADMIN" || (req.user?.quyen || []).includes("QUAN_LY_XE");
            if (dua_xe_vao_khai_thac && coQuyenDuyetXe) {
                const [otherActive] = await conn.query(
                    `SELECT ma_lenh_bao_tri
                     FROM lenh_bao_tri
                     WHERE ma_xe = ?
                       AND ma_lenh_bao_tri <> ?
                       AND UPPER(COALESCE(trang_thai, 'MOI_TAO')) IN (${OPEN_MAINTENANCE_STATUSES_SQL})
                     LIMIT 1
                     FOR UPDATE`,
                    [order.ma_xe, order.ma_lenh_bao_tri]
                );
                if (otherActive.length > 0) {
                    await conn.rollback();
                    return res.status(400).json({
                        success: false,
                        message: "Xe vẫn còn lệnh bảo trì / sửa chữa khác đang mở nên chưa thể đưa về Sẵn sàng",
                    });
                }
                await conn.query(
                    `UPDATE xe SET trang_thai = 'SAN_SANG' WHERE ma_xe = ? AND UPPER(COALESCE(trang_thai, '')) <> 'NGUNG_KHAI_THAC'`,
                    [order.ma_xe]
                );
                await conn.commit();
                return res.status(200).json({
                    success: true,
                    message: "Đã duyệt đưa xe trở lại khai thác (Sẵn sàng)",
                });
            }

            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: "Lệnh bảo trì này đã được hoàn tất trước đó",
            });
        }

        const nextContent =
            noi_dung_cong_viec !== undefined && String(noi_dung_cong_viec).trim() !== ""
                ? String(noi_dung_cong_viec).trim()
                : order.noi_dung_cong_viec;

        const nextStaffId =
            statusUpper === "DANG_XU_LY"
                ? maNhanVien
                : order.ma_nhan_vien_phu_trach || maNhanVien;

        // Nếu chưa hoàn tất (chỉ bắt đầu hoặc lưu tạm đang xử lý)
        if (!isCompleting) {
            const draftLabor =
                tien_cong !== undefined && tien_cong !== null && String(tien_cong).trim() !== ""
                    ? Math.max(0, Number(tien_cong) || 0)
                    : Number(order.tien_cong || 0);
            const draftCost =
                chi_phi_thuc_te !== undefined && chi_phi_thuc_te !== null && String(chi_phi_thuc_te).trim() !== ""
                    ? Math.max(0, Number(chi_phi_thuc_te) || 0)
                    : Number(order.chi_phi_thuc_te || 0);

            await conn.query(
                `UPDATE lenh_bao_tri
                 SET ma_nhan_vien_phu_trach = ?,
                     noi_dung_cong_viec = ?,
                     trang_thai = ?,
                     tien_cong = ?,
                     chi_phi_thuc_te = ?,
                     thoi_gian_bat_dau = CASE
                         WHEN ? = 'DANG_XU_LY' THEN COALESCE(thoi_gian_bat_dau, NOW())
                         ELSE thoi_gian_bat_dau
                     END
                 WHERE ma_lenh_bao_tri = ?`,
                [nextStaffId, nextContent, statusUpper, draftLabor, draftCost, statusUpper, order.ma_lenh_bao_tri]
            );

            await conn.commit();
            return res.status(200).json({
                success: true,
                message:
                    statusUpper === "DANG_XU_LY"
                        ? "Đã tiếp nhận và cập nhật trạng thái Đang xử lý lệnh bảo trì"
                        : "Đã cập nhật thông tin lệnh bảo trì",
            });
        }

        // ==================== HOÀN TẤT LỆNH (TRANSACTIONAL) ====================
        // 1. Bắt buộc nhập Tiền công > 0
        const parsedLabor =
            tien_cong !== undefined && tien_cong !== null && String(tien_cong).trim() !== ""
                ? Number(tien_cong)
                : NaN;
        if (!Number.isFinite(parsedLabor) || parsedLabor <= 0) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập Tiền công kỹ thuật / sửa chữa hợp lệ (> 0 đ) trước khi hoàn tất lệnh",
            });
        }

        // 2. Chuẩn hóa và gộp danh sách vật tư sử dụng (nếu có)
        const mergedPartsMap = new Map();
        if (Array.isArray(vat_tu_su_dung)) {
            for (const rawItem of vat_tu_su_dung) {
                const vtId = Number(rawItem?.vat_tu_id ?? rawItem?.ma_vat_tu);
                const qty = Number(rawItem?.so_luong);
                if (!Number.isInteger(vtId) || vtId <= 0) {
                    await conn.rollback();
                    return res.status(400).json({ success: false, message: "Mã vật tư sử dụng không hợp lệ" });
                }
                if (!Number.isFinite(qty) || qty <= 0) {
                    await conn.rollback();
                    return res.status(400).json({ success: false, message: "Số lượng vật tư xuất kho phải lớn hơn 0" });
                }
                mergedPartsMap.set(vtId, (mergedPartsMap.get(vtId) || 0) + qty);
            }
        }

        // Sắp xếp theo vat_tu_id tăng dần để tránh deadlock khi khóa FOR UPDATE
        const sortedPartEntries = Array.from(mergedPartsMap.entries()).sort((a, b) => a[0] - b[0]);

        let tienVatTu = 0;
        const exportByKho = new Map(); // ma_kho -> [{ ma_vat_tu, so_luong, don_gia_xuat, thanh_tien }]

        for (const [vatTuId, requestedQty] of sortedPartEntries) {
            // Khóa dòng vật tư trong vat_tu
            const [vtRows] = await conn.query(
                `SELECT ma_vat_tu, ma_vat_tu_noi_bo, ten_vat_tu, don_vi_tinh, don_gia
                 FROM vat_tu
                 WHERE ma_vat_tu = ?
                 LIMIT 1
                 FOR UPDATE`,
                [vatTuId]
            );
            if (vtRows.length === 0) {
                await conn.rollback();
                return res.status(404).json({
                    success: false,
                    message: `Không tìm thấy vật tư mã #${vatTuId} trong kho`,
                });
            }
            const vt = vtRows[0];

            // Khóa các dòng tồn kho tương ứng trong ton_kho
            const [stockRows] = await conn.query(
                `SELECT ma_ton_kho, ma_kho, so_luong_ton
                 FROM ton_kho
                 WHERE ma_vat_tu = ?
                 ORDER BY so_luong_ton DESC, ma_kho ASC
                 FOR UPDATE`,
                [vatTuId]
            );

            const totalAvailable = stockRows.reduce((sum, row) => sum + Number(row.so_luong_ton || 0), 0);
            if (totalAvailable + 1e-9 < requestedQty) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Vật tư "${vt.ten_vat_tu}" (${vt.ma_vat_tu_noi_bo}) không đủ tồn kho (Tồn hiện tại: ${totalAvailable} ${vt.don_vi_tinh}, cần xuất: ${requestedQty} ${vt.don_vi_tinh})`,
                });
            }

            const donGiaApDung = Math.max(0, Number(vt.don_gia || 0));
            const thanhTien = Number((requestedQty * donGiaApDung).toFixed(2));
            tienVatTu += thanhTien;

            // Trừ tồn kho an toàn (không bao giờ âm)
            let remainingToDeduct = requestedQty;
            for (const stockRow of stockRows) {
                if (remainingToDeduct <= 0) break;
                const rowAvailable = Number(stockRow.so_luong_ton || 0);
                if (rowAvailable <= 0) continue;

                const deductHere = Math.min(rowAvailable, remainingToDeduct);
                await conn.query(
                    `UPDATE ton_kho
                     SET so_luong_ton = ROUND(so_luong_ton - ?, 2)
                     WHERE ma_ton_kho = ?`,
                    [deductHere, stockRow.ma_ton_kho]
                );

                const khoId = Number(stockRow.ma_kho);
                if (!exportByKho.has(khoId)) exportByKho.set(khoId, []);
                exportByKho.get(khoId).push({
                    ma_vat_tu: vatTuId,
                    so_luong: deductHere,
                    don_gia_xuat: donGiaApDung,
                    thanh_tien: Number((deductHere * donGiaApDung).toFixed(2)),
                });

                remainingToDeduct = Number((remainingToDeduct - deductHere).toFixed(4));
            }

            // Lưu vào chi_tiet_vat_tu_bao_tri
            await conn.query(
                `INSERT INTO chi_tiet_vat_tu_bao_tri
                 (bao_tri_id, vat_tu_id, so_luong, don_gia_ap_dung, thanh_tien)
                 VALUES (?, ?, ?, ?, ?)`,
                [order.ma_lenh_bao_tri, vatTuId, requestedQty, donGiaApDung, thanhTien]
            );
        }

        // 3. Ghi nhận phiếu xuất kho (phieu_xuat_kho + ct_phieu_xuat) gắn ma_lenh_bao_tri
        const isPeriodicOrder = String(order.loai_bao_tri || "").trim().toUpperCase() === "DINH_KY";
        const exportReason = isPeriodicOrder
            ? `Xuất vật tư cho lệnh Bảo trì định kỳ #${order.ma_lenh_bao_tri}`
            : `Xuất vật tư cho lệnh Sửa chữa hư hại #${order.ma_lenh_bao_tri}${order.don_thue_id ? ` (Đơn #${order.don_thue_id})` : ""}`;

        for (const [khoId, items] of exportByKho.entries()) {
            const [pxRes] = await conn.query(
                `INSERT INTO phieu_xuat_kho (ma_kho, ma_lenh_bao_tri, ma_nhan_vien, ngay_xuat, ly_do, trang_thai)
                 VALUES (?, ?, ?, NOW(), ?, 'HOAN_TAT')`,
                [khoId, order.ma_lenh_bao_tri, maNhanVien, exportReason]
            );
            for (const item of items) {
                await conn.query(
                    `INSERT INTO ct_phieu_xuat (ma_phieu_xuat, ma_vat_tu, so_luong, don_gia_xuat, thanh_tien)
                     VALUES (?, ?, ?, ?, ?)`,
                    [pxRes.insertId, item.ma_vat_tu, item.so_luong, item.don_gia_xuat, item.thanh_tien]
                );
            }
        }

        const tongChiPhi = Number((tienVatTu + parsedLabor).toFixed(2));
        const isDamageOrder = String(order.loai_bao_tri || "").trim().toUpperCase() === "SUA_CHUA_HU_HAI";

        // 4. Đối soát & Quyết toán tự động với Đơn thuê nếu là lệnh SUA_CHUA_HU_HAI gắn don_thue_id
        let nextCustomerSettlementStatus = isPeriodicOrder
            ? "KHONG_AP_DUNG"
            : String(order.trang_thai_quyet_toan_khach || "KHONG_AP_DUNG").toUpperCase();
        let repairSettlementInfo = null;

        if (isDamageOrder && order.don_thue_id) {
            const [bookingRows] = await conn.query(
                `SELECT dt.ma_don_thue, dt.hinh_thuc_the_chap, dt.tien_coc_the_chap
                 FROM don_thue dt
                 WHERE dt.ma_don_thue = ?
                 LIMIT 1
                 FOR UPDATE`,
                [order.don_thue_id]
            );

            if (bookingRows.length > 0) {
                const booking = bookingRows[0];
                const [returnRows] = await conn.query(
                    `SELECT ma_nhan_lai, phi_tre_gio, phi_nhien_lieu, phi_etc, phi_ve_sinh
                     FROM nhan_lai_xe
                     WHERE ma_don_thue = ?
                     ORDER BY ma_nhan_lai DESC
                     LIMIT 1
                     FOR UPDATE`,
                    [order.don_thue_id]
                );
                const ret = returnRows[0] || null;
                const otherReturnFees = ret
                    ? Number(ret.phi_tre_gio || 0) +
                      Number(ret.phi_nhien_lieu || 0) +
                      Number(ret.phi_etc || 0) +
                      Number(ret.phi_ve_sinh || 0)
                    : 0;
                const tongKhauTru = Number((tongChiPhi + otherReturnFees).toFixed(2));

                const collateralType = String(booking.hinh_thuc_the_chap || "TIEN_MAT").trim().toUpperCase();
                const isNonCashCollateral = collateralType === "XE_MAY_CA_VET" || collateralType === "MIEN_COC";
                let tienCocTheChap = isNonCashCollateral ? 0 : Math.max(0, Number(booking.tien_coc_the_chap || 0));

                if (!isNonCashCollateral && tienCocTheChap <= 0) {
                    const [kyQuyRows] = await conn.query(
                        `SELECT COALESCE(SUM(so_tien), 0) AS tong_ky_quy
                         FROM thanh_toan
                         WHERE ma_don_thue = ?
                           AND UPPER(COALESCE(loai_giao_dich, '')) = 'KY_QUY'
                           AND UPPER(COALESCE(trang_thai, '')) = 'DA_THANH_TOAN'`,
                        [order.don_thue_id]
                    );
                    tienCocTheChap = Math.max(0, Number(kyQuyRows[0]?.tong_ky_quy || 0));
                }

                let tienHoanCocDu = 0;
                let tienThuThem = 0;

                if (!isNonCashCollateral && tongKhauTru <= tienCocTheChap) {
                    tienHoanCocDu = Number((tienCocTheChap - tongKhauTru).toFixed(2));
                    tienThuThem = 0;
                    nextCustomerSettlementStatus = "DA_TRU_COC_HOAN_DU";

                    if (tienHoanCocDu > 0) {
                        await conn.query(
                            `INSERT INTO thanh_toan
                             (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                             VALUES (?, 'HOAN_KY_QUY', ?, 'CHUYEN_KHOAN', ?, 'DA_THANH_TOAN', NOW())`,
                            [
                                order.don_thue_id,
                                tienHoanCocDu,
                                `REFUND-REPAIR-${order.don_thue_id}-${order.ma_lenh_bao_tri}-${Date.now()}`,
                            ]
                        );
                    }

                    // Đánh dấu các khoản phụ phí trả xe trước đó đã thanh toán qua đối trừ cọc
                    await conn.query(
                        `UPDATE phi_phat_sinh
                         SET trang_thai = 'DA_THANH_TOAN'
                         WHERE ma_don_thue = ?
                           AND UPPER(COALESCE(trang_thai, '')) <> 'DA_THANH_TOAN'`,
                        [order.don_thue_id]
                    );

                    // Ghi nhận khoản bồi thường hư hỏng theo hóa đơn sửa chữa thực tế
                    await conn.query(
                        `INSERT INTO phi_phat_sinh (ma_don_thue, ma_nhan_vien, loai_phi, so_tien, ly_do, trang_thai)
                         VALUES (?, ?, 'PHI_HU_HONG', ?, ?, 'DA_THANH_TOAN')`,
                        [
                            order.don_thue_id,
                            maNhanVien,
                            tongChiPhi,
                            `Hóa đơn sửa chữa hư hại Lệnh #${order.ma_lenh_bao_tri} (Vật tư: ${tienVatTu.toLocaleString("vi-VN")}đ, Công: ${parsedLabor.toLocaleString("vi-VN")}đ)`,
                        ]
                    );

                    // Thanh lý hợp đồng
                    await conn.query(
                        `UPDATE hop_dong
                         SET trang_thai = 'DA_THANH_LY'
                         WHERE ma_don_thue = ?
                           AND UPPER(COALESCE(trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'TU_CHOI', 'DA_THANH_LY')`,
                        [order.don_thue_id]
                    );
                } else {
                    tienHoanCocDu = 0;
                    tienThuThem = isNonCashCollateral
                        ? tongKhauTru
                        : Number((tongKhauTru - tienCocTheChap).toFixed(2));
                    nextCustomerSettlementStatus = "CHO_THU_BO_SUNG";

                    await conn.query(
                        `INSERT INTO phi_phat_sinh (ma_don_thue, ma_nhan_vien, loai_phi, so_tien, ly_do, trang_thai)
                         VALUES (?, ?, 'PHI_HU_HONG', ?, ?, 'CHO_THANH_TOAN')`,
                        [
                            order.don_thue_id,
                            maNhanVien,
                            tongChiPhi,
                            `Hóa đơn sửa chữa hư hại Lệnh #${order.ma_lenh_bao_tri} (Vật tư: ${tienVatTu.toLocaleString("vi-VN")}đ, Công: ${parsedLabor.toLocaleString("vi-VN")}đ)`,
                        ]
                    );
                }

                if (ret) {
                    await conn.query(
                        `UPDATE nhan_lai_xe
                         SET phi_hu_hong = ?,
                             tong_phi_phat_sinh = ?,
                             tien_hoan_coc_du = ?,
                             tien_thu_them = ?,
                             trang_thai_quyet_toan = ?
                         WHERE ma_nhan_lai = ?`,
                        [
                            tongChiPhi,
                            tongKhauTru,
                            tienHoanCocDu,
                            tienThuThem,
                            nextCustomerSettlementStatus,
                            ret.ma_nhan_lai,
                        ]
                    );
                }

                await conn.query(
                    `INSERT INTO lich_su_don_thue
                     (ma_don_thue, ma_nhan_vien, trang_thai_cu, trang_thai_moi, thoi_diem_thay_doi, ghi_chu)
                     VALUES (?, ?, 'HOAN_THANH', 'HOAN_THANH', NOW(), ?)`,
                    [
                        order.don_thue_id,
                        maNhanVien,
                        nextCustomerSettlementStatus === "DA_TRU_COC_HOAN_DU"
                            ? `Hoàn tất sửa chữa hư hại #${order.ma_lenh_bao_tri}: Tổng khấu trừ ${tongKhauTru.toLocaleString("vi-VN")}đ <= cọc ${tienCocTheChap.toLocaleString("vi-VN")}đ → Đã trừ cọc & hoàn dư ${tienHoanCocDu.toLocaleString("vi-VN")}đ`
                            : `Hoàn tất sửa chữa hư hại #${order.ma_lenh_bao_tri}: Tổng khấu trừ ${tongKhauTru.toLocaleString("vi-VN")}đ → Chờ khách thanh toán bổ sung ${tienThuThem.toLocaleString("vi-VN")}đ`,
                    ]
                );

                repairSettlementInfo = {
                    don_thue_id: order.don_thue_id,
                    hinh_thuc_the_chap: collateralType,
                    tien_coc_the_chap: tienCocTheChap,
                    phu_phi_tra_xe_khac: otherReturnFees,
                    tong_khau_tru: tongKhauTru,
                    tien_hoan_coc_du: tienHoanCocDu,
                    tien_thu_them: tienThuThem,
                    trang_thai_quyet_toan_khach: nextCustomerSettlementStatus,
                };
            }
        }

        // 5. Cập nhật chi phí, trạng thái quyết toán khách & hoàn tất lệnh bảo trì
        await conn.query(
            `UPDATE lenh_bao_tri
             SET ma_nhan_vien_phu_trach = ?,
                 noi_dung_cong_viec = ?,
                 trang_thai = 'HOAN_TAT',
                 tien_vat_tu = ?,
                 tien_cong = ?,
                 tong_chi_phi = ?,
                 chi_phi_thuc_te = ?,
                 trang_thai_quyet_toan_khach = ?,
                 thoi_gian_bat_dau = COALESCE(thoi_gian_bat_dau, NOW()),
                 thoi_gian_hoan_tat = COALESCE(thoi_gian_hoan_tat, NOW())
             WHERE ma_lenh_bao_tri = ?`,
            [
                nextStaffId,
                nextContent,
                tienVatTu,
                parsedLabor,
                tongChiPhi,
                tongChiPhi,
                nextCustomerSettlementStatus,
                order.ma_lenh_bao_tri,
            ]
        );

        // 6. Nếu là lệnh DINH_KY: cập nhật mốc km_bao_tri_tiep_theo = so_km_hien_tai + chu_ky_bao_tri_km
        let nextMaintenanceKm = null;
        if (isPeriodicOrder) {
            const [xeRows] = await conn.query(
                `SELECT ma_xe, so_km_hien_tai, chu_ky_bao_tri_km
                 FROM xe
                 WHERE ma_xe = ?
                 LIMIT 1
                 FOR UPDATE`,
                [order.ma_xe]
            );
            if (xeRows.length > 0) {
                const currentKm = Number(xeRows[0].so_km_hien_tai || 0);
                const cycleKm = Number(xeRows[0].chu_ky_bao_tri_km || 5000);
                nextMaintenanceKm = currentKm + cycleKm;
                await conn.query(
                    `UPDATE xe SET km_bao_tri_tiep_theo = ? WHERE ma_xe = ?`,
                    [nextMaintenanceKm, order.ma_xe]
                );
            }
        }

        // 7. Kiểm tra xem xe còn lệnh bảo trì / sửa chữa nào khác đang mở không
        const [otherActive] = await conn.query(
            `SELECT ma_lenh_bao_tri
             FROM lenh_bao_tri
             WHERE ma_xe = ?
               AND ma_lenh_bao_tri <> ?
               AND UPPER(COALESCE(trang_thai, 'MOI_TAO')) IN (${OPEN_MAINTENANCE_STATUSES_SQL})
             FOR UPDATE`,
            [order.ma_xe, order.ma_lenh_bao_tri]
        );

        let vehicleReady = false;
        if (otherActive.length === 0) {
            await conn.query(
                `UPDATE xe
                 SET trang_thai = 'SAN_SANG'
                 WHERE ma_xe = ?
                   AND UPPER(COALESCE(trang_thai, '')) <> 'NGUNG_KHAI_THAC'`,
                [order.ma_xe]
            );
            vehicleReady = true;
        }

        await conn.commit();
        conn.release();
        conn = null;

        // 8. Gửi Email Hóa đơn sửa chữa & Quyết toán cho khách (sau commit, bọc try/catch riêng)
        let repairEmailResult = { sent: false };
        if (isDamageOrder && order.don_thue_id) {
            try {
                repairEmailResult = await sendRepairInvoiceEmail({
                    maLenhBaoTri: order.ma_lenh_bao_tri,
                });
            } catch (mailError) {
                console.error("REPAIR_INVOICE_EMAIL_ERROR:", mailError);
            }
        }

        const partsSummary = sortedPartEntries.length > 0
            ? `đã xuất ${sortedPartEntries.length} loại vật tư (${tienVatTu.toLocaleString("vi-VN")} đ)`
            : "không xuất thêm vật tư";
        const kmNote = nextMaintenanceKm !== null
            ? `; mốc bảo trì tiếp theo cập nhật thành ${nextMaintenanceKm.toLocaleString("vi-VN")} km`
            : "";
        const settlementNote = repairSettlementInfo
            ? repairSettlementInfo.trang_thai_quyet_toan_khach === "DA_TRU_COC_HOAN_DU"
                ? `; đã trừ cọc & hoàn dư ${repairSettlementInfo.tien_hoan_coc_du.toLocaleString("vi-VN")} đ cho khách${repairEmailResult?.sent ? " + đã gửi Email hóa đơn" : ""}`
                : `; chờ khách thanh toán bổ sung ${repairSettlementInfo.tien_thu_them.toLocaleString("vi-VN")} đ${repairEmailResult?.sent ? " + đã gửi Email hóa đơn" : ""}`
            : "";
        const vehicleNote = vehicleReady
            ? " và chuyển xe về trạng thái Sẵn sàng khai thác"
            : ` (xe vẫn giữ trạng thái Bảo trì do còn ${otherActive.length} lệnh khác đang mở)`;

        return res.status(200).json({
            success: true,
            message: `Hoàn tất lệnh #${order.ma_lenh_bao_tri}: ${partsSummary}, tiền công ${parsedLabor.toLocaleString("vi-VN")} đ, tổng ${tongChiPhi.toLocaleString("vi-VN")} đ${kmNote}${settlementNote}${vehicleNote}.`,
            data: {
                ma_lenh_bao_tri: order.ma_lenh_bao_tri,
                tien_vat_tu: tienVatTu,
                tien_cong: parsedLabor,
                tong_chi_phi: tongChiPhi,
                km_bao_tri_tiep_theo: nextMaintenanceKm,
                xe_san_sang: vehicleReady,
                so_lenh_mo_con_lai: otherActive.length,
                quyet_toan_khach: repairSettlementInfo,
                email_sent: Boolean(repairEmailResult?.sent),
            },
        });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error("UPDATE_MAINTENANCE_STATUS_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể cập nhật lệnh bảo trì", error: error.message });
    } finally {
        if (conn) conn.release();
    }
};

exports.confirmRepairExtraPayment = async (req, res) => {
    const { id } = req.params;
    const rawMethod = String(req.body?.phuong_thuc || req.body?.phuong_thuc_thanh_toan || "CHUYEN_KHOAN")
        .trim()
        .toUpperCase();
    const paymentMethod = ["TIEN_MAT", "CHUYEN_KHOAN"].includes(rawMethod) ? rawMethod : "CHUYEN_KHOAN";

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        const [orderRows] = await conn.query(
            `SELECT * FROM lenh_bao_tri WHERE ma_lenh_bao_tri = ? LIMIT 1 FOR UPDATE`,
            [Number(id)]
        );
        if (orderRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy lệnh sửa chữa" });
        }

        const order = orderRows[0];
        if (String(order.loai_bao_tri || "").trim().toUpperCase() !== "SUA_CHUA_HU_HAI") {
            await conn.rollback();
            return res.status(400).json({ success: false, message: "Chỉ áp dụng xác nhận thu bù cho lệnh Sửa chữa hư hại khách thuê" });
        }

        if (!["HOAN_TAT", "HOAN_THANH"].includes(String(order.trang_thai || "").trim().toUpperCase())) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: "Lệnh sửa chữa chưa hoàn tất nên chưa thể xác nhận thu bù" });
        }

        const currentSettleStatus = String(order.trang_thai_quyet_toan_khach || "").trim().toUpperCase();
        if (currentSettleStatus === "DA_THANH_TOAN_DU") {
            await conn.rollback();
            return res.status(409).json({ success: false, message: "Khoản thu bổ sung của lệnh sửa chữa này đã được xác nhận thanh toán đủ trước đó" });
        }

        if (currentSettleStatus !== "CHO_THU_BO_SUNG") {
            await conn.rollback();
            return res.status(400).json({ success: false, message: "Lệnh sửa chữa này không ở trạng thái Chờ thu bổ sung" });
        }

        if (!order.don_thue_id) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: "Lệnh sửa chữa không gắn với đơn thuê khách hàng" });
        }

        const [bookingRows] = await conn.query(
            `SELECT dt.ma_don_thue, dt.hinh_thuc_the_chap, dt.tien_coc_the_chap
             FROM don_thue dt
             WHERE dt.ma_don_thue = ?
             LIMIT 1
             FOR UPDATE`,
            [order.don_thue_id]
        );
        if (bookingRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy đơn thuê liên kết" });
        }

        const [returnRows] = await conn.query(
            `SELECT ma_nhan_lai, phi_tre_gio, phi_nhien_lieu, phi_etc, phi_ve_sinh, tien_thu_them
             FROM nhan_lai_xe
             WHERE ma_don_thue = ?
             ORDER BY ma_nhan_lai DESC
             LIMIT 1
             FOR UPDATE`,
            [order.don_thue_id]
        );
        const ret = returnRows[0] || null;

        let amountToCollect = Number(ret?.tien_thu_them || 0);
        if (amountToCollect <= 0) {
            const repairCost = Number(order.tong_chi_phi || order.chi_phi_thuc_te || 0);
            const otherFees = ret
                ? Number(ret.phi_tre_gio || 0) +
                  Number(ret.phi_nhien_lieu || 0) +
                  Number(ret.phi_etc || 0) +
                  Number(ret.phi_ve_sinh || 0)
                : 0;
            const collateralType = String(bookingRows[0].hinh_thuc_the_chap || "TIEN_MAT").trim().toUpperCase();
            const isNonCash = collateralType === "XE_MAY_CA_VET" || collateralType === "MIEN_COC";
            const depositHeld = isNonCash ? 0 : Math.max(0, Number(bookingRows[0].tien_coc_the_chap || 0));
            amountToCollect = Math.max(0, Number((repairCost + otherFees - depositHeld).toFixed(2)));
        }

        const maNhanVien = await getStaffId(req.user);

        await conn.query(
            `UPDATE lenh_bao_tri
             SET trang_thai_quyet_toan_khach = 'DA_THANH_TOAN_DU'
             WHERE ma_lenh_bao_tri = ?`,
            [order.ma_lenh_bao_tri]
        );

        if (ret) {
            await conn.query(
                `UPDATE nhan_lai_xe
                 SET trang_thai_quyet_toan = 'DA_THANH_TOAN_DU'
                 WHERE ma_nhan_lai = ?`,
                [ret.ma_nhan_lai]
            );
        }

        await conn.query(
            `UPDATE phi_phat_sinh
             SET trang_thai = 'DA_THANH_TOAN'
             WHERE ma_don_thue = ?
               AND UPPER(COALESCE(trang_thai, '')) <> 'DA_THANH_TOAN'`,
            [order.don_thue_id]
        );

        if (amountToCollect > 0) {
            const txCode = `REPAIR-EXTRA-${order.don_thue_id}-${order.ma_lenh_bao_tri}-${Date.now()}`;
            await conn.query(
                `INSERT INTO thanh_toan
                 (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                 VALUES (?, 'PHU_PHI', ?, ?, ?, 'DA_THANH_TOAN', NOW())`,
                [order.don_thue_id, amountToCollect, paymentMethod, txCode]
            );
        }

        await conn.query(
            `UPDATE hop_dong
             SET trang_thai = 'DA_THANH_LY'
             WHERE ma_don_thue = ?
               AND UPPER(COALESCE(trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'TU_CHOI', 'DA_THANH_LY')`,
            [order.don_thue_id]
        );

        await conn.query(
            `INSERT INTO lich_su_don_thue
             (ma_don_thue, ma_nhan_vien, trang_thai_cu, trang_thai_moi, thoi_diem_thay_doi, ghi_chu)
             VALUES (?, ?, 'HOAN_THANH', 'HOAN_THANH', NOW(), ?)`,
            [
                order.don_thue_id,
                maNhanVien,
                `Xác nhận đã thu bổ sung ${amountToCollect.toLocaleString("vi-VN")}đ (${paymentMethod === "TIEN_MAT" ? "Tiền mặt" : "Chuyển khoản"}) cho hóa đơn sửa chữa hư hại Lệnh #${order.ma_lenh_bao_tri}`,
            ]
        );

        await conn.commit();

        return res.status(200).json({
            success: true,
            message: `Đã xác nhận thu bù ${amountToCollect.toLocaleString("vi-VN")} đ cho Đơn #${order.don_thue_id} (Lệnh #${order.ma_lenh_bao_tri}) và ghi nhận giao dịch phụ phí vào Thanh toán.`,
            data: {
                ma_lenh_bao_tri: order.ma_lenh_bao_tri,
                don_thue_id: order.don_thue_id,
                so_tien_da_thu_bu: amountToCollect,
                phuong_thuc: paymentMethod,
                trang_thai_quyet_toan_khach: "DA_THANH_TOAN_DU",
            },
        });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error("CONFIRM_REPAIR_EXTRA_PAYMENT_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Không thể xác nhận thu bù chi phí sửa chữa",
            error: error.message,
        });
    } finally {
        if (conn) conn.release();
    }
};

// ==================== 3. KHO VẬT TƯ ====================
exports.getInventoryOverview = async (req, res) => {
    try {
        const [warehouses] = await db.query(`SELECT * FROM kho ORDER BY ma_kho ASC`);
        if (warehouses.length === 0) {
            const [branches] = await db.query(`SELECT ma_chi_nhanh FROM chi_nhanh ORDER BY ma_chi_nhanh ASC LIMIT 1`);
            if (branches.length > 0) {
                await db.query(
                    `INSERT INTO kho (ma_chi_nhanh, ten_kho, dia_chi, trang_thai) VALUES (?, 'Kho vật tư trung tâm', '123 Lê Lợi, Quận 1, TP.HCM', 'HOAT_DONG')`,
                    [branches[0].ma_chi_nhanh]
                );
            }
        }

        const [supplies] = await db.query(`
            SELECT
                vt.ma_vat_tu,
                vt.ma_vat_tu_noi_bo,
                vt.ten_vat_tu,
                vt.don_vi_tinh,
                vt.don_gia,
                vt.muc_ton_toi_thieu,
                vt.mo_ta,
                vt.trang_thai,
                COALESCE(SUM(tk.so_luong_ton), 0) AS so_luong_ton
            FROM vat_tu vt
            LEFT JOIN ton_kho tk ON tk.ma_vat_tu = vt.ma_vat_tu
            GROUP BY vt.ma_vat_tu
            ORDER BY vt.ma_vat_tu DESC
        `);

        const [importSlips] = await db.query(`
            SELECT pn.*, k.ten_kho, ncc.ten_nha_cung_cap, nv.ho_ten AS ten_nhan_vien
            FROM phieu_nhap_kho pn
            LEFT JOIN kho k ON k.ma_kho = pn.ma_kho
            LEFT JOIN nha_cung_cap ncc ON ncc.ma_nha_cung_cap = pn.ma_nha_cung_cap
            LEFT JOIN nhan_vien nv ON nv.ma_nhan_vien = pn.ma_nhan_vien
            ORDER BY pn.ma_phieu_nhap DESC
            LIMIT 10
        `);

        const [exportSlips] = await db.query(`
            SELECT px.*, k.ten_kho, nv.ho_ten AS ten_nhan_vien, lbt.loai_bao_tri
            FROM phieu_xuat_kho px
            LEFT JOIN kho k ON k.ma_kho = px.ma_kho
            LEFT JOIN nhan_vien nv ON nv.ma_nhan_vien = px.ma_nhan_vien
            LEFT JOIN lenh_bao_tri lbt ON lbt.ma_lenh_bao_tri = px.ma_lenh_bao_tri
            ORDER BY px.ma_phieu_xuat DESC
            LIMIT 10
        `);

        return res.status(200).json({
            success: true,
            data: { supplies, importSlips, exportSlips }
        });
    } catch (error) {
        console.error("GET_INVENTORY_OVERVIEW_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể tải dữ liệu kho vật tư", error: error.message });
    }
};

exports.createSupplyItem = async (req, res) => {
    const { ma_vat_tu_noi_bo, ten_vat_tu, don_vi_tinh, don_gia, muc_ton_toi_thieu, so_luong_ban_dau, mo_ta } = req.body;
    if (!ma_vat_tu_noi_bo || !ten_vat_tu || !don_vi_tinh) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập mã nội bộ, tên vật tư và đơn vị tính" });
    }

    const parsedDonGia = don_gia === undefined || don_gia === "" || don_gia === null ? 0 : Number(don_gia);
    if (!Number.isFinite(parsedDonGia) || parsedDonGia < 0) {
        return res.status(400).json({ success: false, message: "Đơn giá vật tư phải là số không âm" });
    }

    const parsedMinStock = muc_ton_toi_thieu === undefined || muc_ton_toi_thieu === "" ? 5 : Number(muc_ton_toi_thieu);
    const parsedInitStock = so_luong_ban_dau === undefined || so_luong_ban_dau === "" ? 0 : Number(so_luong_ban_dau);

    try {
        const [result] = await db.query(
            `INSERT INTO vat_tu (ma_vat_tu_noi_bo, ten_vat_tu, don_vi_tinh, don_gia, muc_ton_toi_thieu, mo_ta, trang_thai)
             VALUES (?, ?, ?, ?, ?, ?, 'DANG_SU_DUNG')`,
            [
                ma_vat_tu_noi_bo.trim(),
                ten_vat_tu.trim(),
                don_vi_tinh.trim(),
                parsedDonGia,
                Number.isFinite(parsedMinStock) && parsedMinStock >= 0 ? parsedMinStock : 5,
                mo_ta ? String(mo_ta).trim() : null,
            ]
        );

        const [khoRows] = await db.query(`SELECT ma_kho FROM kho ORDER BY ma_kho ASC LIMIT 1`);
        if (khoRows.length > 0) {
            await db.query(
                `INSERT INTO ton_kho (ma_kho, ma_vat_tu, so_luong_ton) VALUES (?, ?, ?)`,
                [khoRows[0].ma_kho, result.insertId, Number.isFinite(parsedInitStock) && parsedInitStock >= 0 ? parsedInitStock : 0]
            );
        }

        return res.status(201).json({ success: true, message: "Đã thêm danh mục vật tư mới vào kho" });
    } catch (error) {
        console.error("CREATE_SUPPLY_ITEM_ERROR:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "Mã vật tư nội bộ đã tồn tại trong kho" });
        }
        return res.status(500).json({ success: false, message: "Không thể thêm vật tư (có thể trùng mã nội bộ)", error: error.message });
    }
};

exports.updateSupplyItem = async (req, res) => {
    const { id } = req.params;
    const { ma_vat_tu_noi_bo, ten_vat_tu, don_vi_tinh, don_gia, muc_ton_toi_thieu, mo_ta } = req.body;

    if (!ma_vat_tu_noi_bo || !ten_vat_tu || !don_vi_tinh) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập mã nội bộ, tên vật tư và đơn vị tính" });
    }

    const parsedDonGia = don_gia === undefined || don_gia === "" || don_gia === null ? 0 : Number(don_gia);
    if (!Number.isFinite(parsedDonGia) || parsedDonGia < 0) {
        return res.status(400).json({ success: false, message: "Đơn giá vật tư phải là số không âm" });
    }

    const parsedMinStock = muc_ton_toi_thieu === undefined || muc_ton_toi_thieu === "" ? 0 : Number(muc_ton_toi_thieu);
    if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
        return res.status(400).json({ success: false, message: "Mức tồn tối thiểu phải là số không âm" });
    }

    try {
        const [result] = await db.query(
            `UPDATE vat_tu
             SET ma_vat_tu_noi_bo = ?,
                 ten_vat_tu = ?,
                 don_vi_tinh = ?,
                 don_gia = ?,
                 muc_ton_toi_thieu = ?,
                 mo_ta = ?
             WHERE ma_vat_tu = ?`,
            [
                ma_vat_tu_noi_bo.trim(),
                ten_vat_tu.trim(),
                don_vi_tinh.trim(),
                parsedDonGia,
                parsedMinStock,
                mo_ta !== undefined && mo_ta !== null && String(mo_ta).trim() !== "" ? String(mo_ta).trim() : null,
                Number(id),
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy vật tư cần cập nhật" });
        }

        return res.status(200).json({ success: true, message: "Đã cập nhật thông tin vật tư thành công" });
    } catch (error) {
        console.error("UPDATE_SUPPLY_ITEM_ERROR:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "Mã vật tư nội bộ đã tồn tại cho vật tư khác" });
        }
        return res.status(500).json({ success: false, message: "Không thể cập nhật thông tin vật tư", error: error.message });
    }
};

exports.adjustStock = async (req, res) => {
    const { ma_vat_tu, loai_giao_dich, so_luong, don_gia, ly_do, ma_kho } = req.body;
    const qty = Number(so_luong);
    if (!ma_vat_tu || !loai_giao_dich || !Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ success: false, message: "Vui lòng chọn vật tư và nhập số lượng hợp lệ (> 0)" });
    }

    const txType = String(loai_giao_dich).trim().toUpperCase();
    if (!["NHAP", "XUAT"].includes(txType)) {
        return res.status(400).json({ success: false, message: "Loại giao dịch kho chỉ được là NHAP hoặc XUAT" });
    }

    const requestedKhoId =
        ma_kho !== undefined && ma_kho !== null && String(ma_kho).trim() !== "" ? Number(ma_kho) : null;
    if (requestedKhoId !== null && (!Number.isInteger(requestedKhoId) || requestedKhoId <= 0)) {
        return res.status(400).json({ success: false, message: "Mã kho không hợp lệ" });
    }

    let conn;
    try {
        const maNhanVien = await getStaffId(req.user);

        conn = await db.getConnection();
        await conn.beginTransaction();

        // Khóa dòng vật tư để tuần tự hóa mọi giao dịch nhập/xuất đồng thời trên cùng vật tư
        const [vtRows] = await conn.query(
            `SELECT ma_vat_tu, ten_vat_tu, don_vi_tinh, don_gia
             FROM vat_tu
             WHERE ma_vat_tu = ?
             LIMIT 1
             FOR UPDATE`,
            [ma_vat_tu]
        );
        if (vtRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy vật tư trong danh mục kho" });
        }
        const vt = vtRows[0];

        let price = don_gia !== undefined && don_gia !== "" && don_gia !== null ? Number(don_gia) : NaN;
        if (!Number.isFinite(price) || price < 0) {
            price = Math.max(0, Number(vt.don_gia || 0));
        }

        if (txType === "NHAP") {
            let maKho = requestedKhoId;
            if (maKho !== null) {
                const [khoCheck] = await conn.query(`SELECT ma_kho FROM kho WHERE ma_kho = ? LIMIT 1`, [maKho]);
                if (khoCheck.length === 0) {
                    await conn.rollback();
                    return res.status(404).json({ success: false, message: `Không tìm thấy kho mã #${maKho}` });
                }
            } else {
                const [khoRows] = await conn.query(`SELECT ma_kho FROM kho ORDER BY ma_kho ASC LIMIT 1`);
                maKho = khoRows[0]?.ma_kho;
            }
            if (!maKho) {
                await conn.rollback();
                return res.status(400).json({ success: false, message: "Hệ thống chưa có kho vật tư để nhập hàng" });
            }

            let [nccRows] = await conn.query(
                `SELECT ma_nha_cung_cap FROM nha_cung_cap ORDER BY ma_nha_cung_cap ASC LIMIT 1`
            );
            if (nccRows.length === 0) {
                const [insNcc] = await conn.query(
                    `INSERT INTO nha_cung_cap (ten_nha_cung_cap, trang_thai) VALUES ('Nhà cung cấp phụ tùng chuẩn', 'HOAT_DONG')`
                );
                nccRows = [{ ma_nha_cung_cap: insNcc.insertId }];
            }

            const thanhTien = Number((qty * price).toFixed(2));
            const [pn] = await conn.query(
                `INSERT INTO phieu_nhap_kho (ma_kho, ma_nha_cung_cap, ma_nhan_vien, ngay_nhap, tong_tien, trang_thai, ghi_chu)
                 VALUES (?, ?, ?, NOW(), ?, 'HOAN_TAT', ?)`,
                [maKho, nccRows[0].ma_nha_cung_cap, maNhanVien, thanhTien, ly_do || "Nhập bổ sung vật tư"]
            );
            await conn.query(
                `INSERT INTO ct_phieu_nhap (ma_phieu_nhap, ma_vat_tu, so_luong, don_gia_nhap, thanh_tien)
                 VALUES (?, ?, ?, ?, ?)`,
                [pn.insertId, ma_vat_tu, qty, price, thanhTien]
            );

            // Khóa dòng tồn kho (nếu đã có) rồi cộng dồn
            const [stockRows] = await conn.query(
                `SELECT ma_ton_kho FROM ton_kho WHERE ma_kho = ? AND ma_vat_tu = ? LIMIT 1 FOR UPDATE`,
                [maKho, ma_vat_tu]
            );
            if (stockRows.length > 0) {
                await conn.query(
                    `UPDATE ton_kho SET so_luong_ton = ROUND(so_luong_ton + ?, 2) WHERE ma_ton_kho = ?`,
                    [qty, stockRows[0].ma_ton_kho]
                );
            } else {
                await conn.query(
                    `INSERT INTO ton_kho (ma_kho, ma_vat_tu, so_luong_ton) VALUES (?, ?, ?)`,
                    [maKho, ma_vat_tu, qty]
                );
            }

            await conn.commit();
            return res.status(200).json({
                success: true,
                message: "Đã lập phiếu nhập kho và cộng tồn kho thành công",
                data: { ma_phieu_nhap: pn.insertId, ma_kho: Number(maKho), so_luong: qty },
            });
        }

        // ===== XUẤT KHO THỦ CÔNG =====
        // Khóa toàn bộ dòng tồn kho liên quan (hoặc đúng kho được chỉ định) trước khi kiểm tra số lượng
        const stockParams = [ma_vat_tu];
        let stockFilter = "";
        if (requestedKhoId !== null) {
            stockFilter = " AND ma_kho = ?";
            stockParams.push(requestedKhoId);
        }
        const [stockRows] = await conn.query(
            `SELECT ma_ton_kho, ma_kho, so_luong_ton
             FROM ton_kho
             WHERE ma_vat_tu = ?${stockFilter}
             ORDER BY so_luong_ton DESC, ma_kho ASC
             FOR UPDATE`,
            stockParams
        );

        const totalAvailable = stockRows.reduce((sum, row) => sum + Number(row.so_luong_ton || 0), 0);
        if (totalAvailable + 1e-9 < qty) {
            await conn.rollback();
            const scopeText = requestedKhoId !== null ? ` tại kho #${requestedKhoId}` : "";
            return res.status(400).json({
                success: false,
                message: `Số lượng tồn kho hiện tại${scopeText} của "${vt.ten_vat_tu}" (${totalAvailable} ${vt.don_vi_tinh || ""}) không đủ để xuất ${qty} ${vt.don_vi_tinh || ""}`.trim(),
            });
        }

        // Trừ tồn kho chính xác theo từng kho (không dùng GREATEST, không bao giờ âm kho)
        const exportByKho = new Map();
        let remainingToDeduct = qty;
        for (const stockRow of stockRows) {
            if (remainingToDeduct <= 0) break;
            const rowAvailable = Number(stockRow.so_luong_ton || 0);
            if (rowAvailable <= 0) continue;

            const deductHere = Math.min(rowAvailable, remainingToDeduct);
            const [upd] = await conn.query(
                `UPDATE ton_kho
                 SET so_luong_ton = ROUND(so_luong_ton - ?, 2)
                 WHERE ma_ton_kho = ? AND so_luong_ton >= ?`,
                [deductHere, stockRow.ma_ton_kho, deductHere]
            );
            if (upd.affectedRows !== 1) {
                await conn.rollback();
                return res.status(409).json({
                    success: false,
                    message: "Tồn kho vừa thay đổi bởi giao dịch khác. Vui lòng tải lại và thử lại.",
                });
            }

            const khoId = Number(stockRow.ma_kho);
            exportByKho.set(khoId, Number(((exportByKho.get(khoId) || 0) + deductHere).toFixed(4)));
            remainingToDeduct = Number((remainingToDeduct - deductHere).toFixed(4));
        }

        if (remainingToDeduct > 1e-9) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: "Không đủ tồn kho để hoàn tất phiếu xuất" });
        }

        // Ghi lịch sử phiếu xuất theo từng kho thực tế đã bị trừ
        const createdSlips = [];
        for (const [khoId, khoQty] of exportByKho.entries()) {
            const thanhTien = Number((khoQty * price).toFixed(2));
            const [px] = await conn.query(
                `INSERT INTO phieu_xuat_kho (ma_kho, ma_nhan_vien, ngay_xuat, ly_do, trang_thai)
                 VALUES (?, ?, NOW(), ?, 'HOAN_TAT')`,
                [khoId, maNhanVien, ly_do || "Xuất vật tư bảo dưỡng xe"]
            );
            await conn.query(
                `INSERT INTO ct_phieu_xuat (ma_phieu_xuat, ma_vat_tu, so_luong, don_gia_xuat, thanh_tien)
                 VALUES (?, ?, ?, ?, ?)`,
                [px.insertId, ma_vat_tu, khoQty, price, thanhTien]
            );
            createdSlips.push({ ma_phieu_xuat: px.insertId, ma_kho: khoId, so_luong: khoQty });
        }

        await conn.commit();
        return res.status(200).json({
            success: true,
            message: "Đã lập phiếu xuất kho và trừ tồn kho thành công",
            data: { phieu_xuat: createdSlips, so_luong: qty },
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (rollbackError) {
                console.error("ADJUST_STOCK_ROLLBACK_ERROR:", rollbackError);
            }
        }
        console.error("ADJUST_STOCK_ERROR:", error);
        return res.status(500).json({ success: false, message: "Không thể thực hiện giao dịch kho", error: error.message });
    } finally {
        if (conn) conn.release();
    }
};