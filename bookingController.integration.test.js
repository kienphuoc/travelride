const { test } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../src/config/database");
const bookingController = require("../src/controllers/bookingController");

const invoke = async (handler, req) => {
    let statusCode = 200;
    let body;
    const res = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(value) {
            body = value;
            return this;
        }
    };

    await handler(req, res);
    return { statusCode, body };
};

test("creates a schema-valid booking and rolls back its integration fixture", async () => {
    const originalGetConnection = db.getConnection.bind(db);
    const [[beforeOrders]] = await db.query("SELECT COUNT(*) AS n FROM don_thue");
    const [[beforeDetails]] = await db.query("SELECT COUNT(*) AS n FROM chi_tiet_don_thue");

    try {
        const [[customer]] = await db.query(
            `SELECT kh.ma_khach_hang, kh.ma_tai_khoan
             FROM khach_hang kh
             JOIN tai_khoan tk ON tk.ma_tai_khoan = kh.ma_tai_khoan
             WHERE tk.trang_thai = ? AND kh.ho_ten IS NOT NULL AND kh.so_dien_thoai IS NOT NULL
               AND kh.dia_chi IS NOT NULL AND kh.so_cccd IS NOT NULL AND kh.so_gplx IS NOT NULL
               AND kh.hang_gplx IS NOT NULL AND kh.ngay_het_han_gplx >= CURDATE()
             ORDER BY kh.ma_khach_hang LIMIT 1`,
            ["HOAT_DONG"]
        );
        const [[vehicle]] = await db.query(
            `SELECT ma_xe, ma_chi_nhanh, gia_thue_ngay
             FROM xe WHERE trang_thai = ? ORDER BY ma_xe LIMIT 1`,
            ["SAN_SANG"]
        );

        assert.ok(customer, "integration fixture needs a customer with a valid license");
        assert.ok(vehicle, "integration fixture needs a ready vehicle");

        db.getConnection = async () => {
            const connection = await originalGetConnection();
            connection.commit = async () => connection.rollback();
            return connection;
        };

        const startDate = "2099-05-04T09:00:00";
        const endDate = "2099-05-06T18:00:00";
        const rentalDays = 3;
        const expectedTotal = Number(vehicle.gia_thue_ngay) * rentalDays;
        const response = await invoke(bookingController.createBooking, {
            body: {
                ma_xe: vehicle.ma_xe,
                start_date: startDate,
                end_date: endDate,
                ma_chi_nhanh_nhan: vehicle.ma_chi_nhanh,
                ma_chi_nhanh_tra: vehicle.ma_chi_nhanh
            },
            user: { id: customer.ma_tai_khoan, vai_tro: "KHACH_HANG" }
        });

        assert.equal(response.statusCode, 201, response.body?.message);
        assert.equal(Number(response.body.data.tong_tien), expectedTotal);
        assert.equal(response.body.data.trang_thai, "CHO_XAC_NHAN");
    } finally {
        db.getConnection = originalGetConnection;
        const [[afterOrders]] = await db.query("SELECT COUNT(*) AS n FROM don_thue");
        const [[afterDetails]] = await db.query("SELECT COUNT(*) AS n FROM chi_tiet_don_thue");
        assert.equal(afterOrders.n, beforeOrders.n, "transaction should not persist a test order");
        assert.equal(afterDetails.n, beforeDetails.n, "transaction should not persist a test order detail");
        await db.end();
    }
});
