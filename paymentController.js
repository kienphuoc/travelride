const { sendDepositConfirmationEmail } = require("../services/emailService");
const db = require("../config/database");

const DEPOSIT_TX_TYPES = new Set([
    "DAT_COC",
    "COC_GIU_CHO",
    "DAT_COC_GIU_CHO",
    "THANH_TOAN_COC",
]);

const isDepositTransaction = (loaiGiaoDich) =>
    DEPOSIT_TX_TYPES.has(String(loaiGiaoDich || "").trim().toUpperCase());

const normalizePaymentStatus = (status, fallback = "DA_THANH_TOAN") => {
    const raw = String(status || fallback).trim().toUpperCase();
    if (["DA_THANH_TOAN", "THANH_CONG", "HOAN_TAT", "PAID"].includes(raw)) {
        return "DA_THANH_TOAN";
    }
    return raw;
};

const PAYMENT_FULL_SELECT = `
    SELECT
        tt.*,
        dt.tong_tien_thue,
        dt.tien_coc,
        dt.tien_coc_giu_cho,
        dt.tien_thue_con_lai,
        dt.trang_thai AS trang_thai_don,
        kh.ma_khach_hang,
        kh.ho_ten AS ten_khach_hang,
        kh.so_dien_thoai,
        hd.so_hop_dong,
        xe.bien_so_xe,
        dong.ten_dong_xe,
        hang.ten_hang_xe
    FROM thanh_toan tt
    JOIN don_thue dt ON dt.ma_don_thue = tt.ma_don_thue
    JOIN khach_hang kh ON kh.ma_khach_hang = dt.ma_khach_hang
    LEFT JOIN hop_dong hd ON hd.ma_don_thue = dt.ma_don_thue
    LEFT JOIN chi_tiet_don_thue ctdt ON ctdt.ma_don_thue = dt.ma_don_thue
    LEFT JOIN xe ON xe.ma_xe = ctdt.ma_xe
    LEFT JOIN dong_xe dong ON dong.ma_dong_xe = xe.ma_dong_xe
    LEFT JOIN hang_xe hang ON hang.ma_hang_xe = dong.ma_hang_xe
`;

exports.getPayments = async (req, res) => {
    try {
        const role = String(req.user?.vai_tro || req.user?.role || "").toUpperCase();
        const userPermissions = Array.isArray(req.user?.quyen) ? req.user.quyen : [];
        const parsedLimit = Number(req.query?.limit);
        const safeLimit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 500) : 100;

        if (role === "KHACH_HANG") {
            const [customerRows] = await db.query(
                "SELECT ma_khach_hang FROM khach_hang WHERE ma_tai_khoan = ? LIMIT 1",
                [req.user.id]
            );
            const ownerId = customerRows[0]?.ma_khach_hang;
            if (!ownerId) return res.status(200).json({ success: true, data: [] });

            const [rows] = await db.query(
                `${PAYMENT_FULL_SELECT} WHERE dt.ma_khach_hang = ? ORDER BY tt.ma_thanh_toan DESC LIMIT ?`,
                [ownerId, safeLimit]
            );
            return res.status(200).json({ success: true, data: rows });
        }

        if (role !== "ADMIN" && !(role === "NHAN_VIEN" && userPermissions.includes("QUAN_LY_THANH_TOAN"))) {
            return res.status(403).json({ success: false, message: "Bạn không có quyền xem danh sách thanh toán" });
        }

        const [rows] = await db.query(`${PAYMENT_FULL_SELECT} ORDER BY tt.ma_thanh_toan DESC LIMIT ?`, [safeLimit]);
        return res.status(200).json({ success: true, data: rows });
    } catch (error) {
        console.error("GET_PAYMENTS_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Không thể lấy lịch sử thanh toán",
            error: error.message
        });
    }
};

exports.createPayment = async (req, res) => {
    let conn;
    try {
        const {
            ma_don_thue,
            loai_giao_dich,
            so_tien,
            phuong_thuc,
            phuong_thuc_thanh_toan,
            ma_giao_dich_cong_thanh_toan,
            trang_thai
        } = req.body;

        const paymentMethod = String(phuong_thuc || phuong_thuc_thanh_toan || "CHUYEN_KHOAN").trim();
        const amount = Number(so_tien);
        const txType = String(loai_giao_dich || "").trim().toUpperCase();

        if (!ma_don_thue || !txType || !Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: "Cần có mã đơn thuê, loại giao dịch, số tiền dương và phương thức thanh toán"
            });
        }

        const role = String(req.user?.vai_tro || req.user?.role || "").toUpperCase();
        const userPermissions = Array.isArray(req.user?.quyen) ? req.user.quyen : [];

        if (
            role !== "KHACH_HANG" &&
            role !== "ADMIN" &&
            !(role === "NHAN_VIEN" && (userPermissions.includes("QUAN_LY_THANH_TOAN") || userPermissions.includes("QUAN_LY_DON_THUE")))
        ) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền ghi nhận thanh toán"
            });
        }

        const requestedStatus =
            trang_thai !== undefined && trang_thai !== null && String(trang_thai).trim() !== ""
                ? normalizePaymentStatus(trang_thai)
                : null;

        if (role === "KHACH_HANG" && requestedStatus === "DA_THANH_TOAN") {
            return res.status(403).json({
                success: false,
                message: "Khách hàng không được phép tự xác nhận trạng thái đã thanh toán"
            });
        }

        conn = await db.getConnection();
        await conn.beginTransaction();

        const [bookingRows] = await conn.query(
            `SELECT ma_don_thue, ma_khach_hang, tong_tien_thue, tien_coc, tien_coc_giu_cho
             FROM don_thue
             WHERE ma_don_thue = ?
             LIMIT 1
             FOR UPDATE`,
            [ma_don_thue]
        );
        if (bookingRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy đơn thuê" });
        }

        if (role === "KHACH_HANG") {
            const [customerRows] = await conn.query(
                "SELECT ma_khach_hang FROM khach_hang WHERE ma_tai_khoan = ? LIMIT 1",
                [req.user.id]
            );
            if (!customerRows[0] || Number(customerRows[0].ma_khach_hang) !== Number(bookingRows[0].ma_khach_hang)) {
                await conn.rollback();
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền thanh toán cho đơn thuê này"
                });
            }
        }

        const finalStatus = role === "KHACH_HANG"
            ? "CHO_XAC_NHAN"
            : normalizePaymentStatus(trang_thai, "DA_THANH_TOAN");
        const explicitTxCode = ma_giao_dich_cong_thanh_toan?.trim() || "";
        const txCode = explicitTxCode || `PAY-${ma_don_thue}-${Date.now()}`;
        const isDepositPaid = isDepositTransaction(txType) && finalStatus === "DA_THANH_TOAN";

        let paymentId = null;

        if (isDepositPaid && !explicitTxCode) {
            const [pendingRows] = await conn.query(
                `SELECT ma_thanh_toan
                 FROM thanh_toan
                 WHERE ma_don_thue = ?
                   AND UPPER(loai_giao_dich) IN ('DAT_COC', 'COC_GIU_CHO', 'DAT_COC_GIU_CHO', 'THANH_TOAN_COC')
                   AND UPPER(COALESCE(trang_thai, '')) <> 'DA_THANH_TOAN'
                 ORDER BY ma_thanh_toan DESC
                 LIMIT 1`,
                [ma_don_thue]
            );
            if (pendingRows.length > 0) {
                paymentId = pendingRows[0].ma_thanh_toan;
                await conn.query(
                    `UPDATE thanh_toan
                     SET loai_giao_dich = 'DAT_COC',
                         so_tien = ?,
                         phuong_thuc = ?,
                         ma_giao_dich_cong_thanh_toan = ?,
                         trang_thai = ?,
                         thoi_diem_thanh_toan = NOW()
                     WHERE ma_thanh_toan = ?`,
                    [amount, paymentMethod, txCode, finalStatus, paymentId]
                );
            }
        }

        if (!paymentId) {
            const storedType = isDepositTransaction(txType) ? "DAT_COC" : txType;
            const [result] = await conn.query(
                `INSERT INTO thanh_toan
                 (ma_don_thue, loai_giao_dich, so_tien, phuong_thuc, ma_giao_dich_cong_thanh_toan, trang_thai, thoi_diem_thanh_toan)
                 VALUES (?, ?, ?, ?, ?, ?, NOW())`,
                [ma_don_thue, storedType, amount, paymentMethod, txCode, finalStatus]
            );
            paymentId = result.insertId;
        }

        if (isDepositPaid) {
            await conn.query(
                `UPDATE don_thue
                 SET tien_coc = GREATEST(COALESCE(tien_coc, 0), ?),
                     tien_coc_giu_cho = GREATEST(COALESCE(tien_coc_giu_cho, 0), ?),
                     tien_thue_con_lai = GREATEST(0, COALESCE(tong_tien_thue, 0) - GREATEST(COALESCE(tien_coc_giu_cho, 0), ?))
                 WHERE ma_don_thue = ?`,
                [amount, amount, amount, ma_don_thue]
            );
        }

        await conn.commit();
        conn.release();
        conn = null;

        let emailResult = { sent: false };
        if (isDepositPaid) {
            try {
                emailResult = await sendDepositConfirmationEmail({
                    maDonThue: Number(ma_don_thue),
                    soTienCoc: amount,
                    phuongThuc: paymentMethod,
                    maGiaoDich: txCode,
                });
            } catch (mailError) {
                console.error("CREATE_PAYMENT_DEPOSIT_EMAIL_ERROR:", mailError);
            }
        }

        return res.status(201).json({
            success: true,
            message: "Ghi nhận thanh toán thành công",
            data: {
                ma_thanh_toan: paymentId,
                ma_giao_dich: txCode,
                trang_thai: finalStatus,
                email_sent: Boolean(emailResult?.sent),
            }
        });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error("CREATE_PAYMENT_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Ghi nhận thanh toán thất bại",
            error: error.message
        });
    } finally {
        if (conn) conn.release();
    }
};

exports.updatePaymentStatus = async (req, res) => {
    let conn;
    try {
        const { id } = req.params;
        const { trang_thai } = req.body;

        conn = await db.getConnection();
        await conn.beginTransaction();

        const [rows] = await conn.query(
            `SELECT * FROM thanh_toan WHERE ma_thanh_toan = ? LIMIT 1 FOR UPDATE`,
            [id]
        );
        if (rows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Không tìm thấy giao dịch thanh toán" });
        }

        const payment = rows[0];
        const prevStatus = String(payment.trang_thai || "").trim().toUpperCase();
        const nextStatus = normalizePaymentStatus(trang_thai, "DA_THANH_TOAN");
        const depositAmount = Number(payment.so_tien || 0);
        const isDepositTx = isDepositTransaction(payment.loai_giao_dich);
        const shouldSendDepositEmail =
            isDepositTx &&
            nextStatus === "DA_THANH_TOAN" &&
            prevStatus !== "DA_THANH_TOAN";

        await conn.query(
            `UPDATE thanh_toan SET trang_thai = ?, thoi_diem_thanh_toan = NOW() WHERE ma_thanh_toan = ?`,
            [nextStatus, id]
        );

        if (isDepositTx && nextStatus === "DA_THANH_TOAN" && depositAmount > 0) {
            await conn.query(
                `UPDATE don_thue
                 SET tien_coc = GREATEST(COALESCE(tien_coc, 0), ?),
                     tien_coc_giu_cho = GREATEST(COALESCE(tien_coc_giu_cho, 0), ?),
                     tien_thue_con_lai = GREATEST(0, COALESCE(tong_tien_thue, 0) - GREATEST(COALESCE(tien_coc_giu_cho, 0), ?))
                 WHERE ma_don_thue = ?`,
                [depositAmount, depositAmount, depositAmount, payment.ma_don_thue]
            );
        }

        await conn.commit();
        conn.release();
        conn = null;

        let emailResult = { sent: false };
        if (shouldSendDepositEmail) {
            try {
                emailResult = await sendDepositConfirmationEmail({
                    maDonThue: Number(payment.ma_don_thue),
                    soTienCoc: depositAmount,
                    phuongThuc: payment.phuong_thuc,
                    maGiaoDich: payment.ma_giao_dich_cong_thanh_toan,
                });
            } catch (mailError) {
                console.error("UPDATE_PAYMENT_DEPOSIT_EMAIL_ERROR:", mailError);
            }
        }

        return res.status(200).json({
            success: true,
            message: "Cập nhật trạng thái thanh toán thành công",
            data: {
                ma_thanh_toan: Number(id),
                trang_thai: nextStatus,
                email_sent: Boolean(emailResult?.sent),
            }
        });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error("UPDATE_PAYMENT_STATUS_ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Không thể cập nhật trạng thái thanh toán",
            error: error.message
        });
    } finally {
        if (conn) conn.release();
    }
};