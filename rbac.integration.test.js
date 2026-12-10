const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const http = require("node:http");
const app = require("../src/app");
const db = require("../src/config/database");

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('Set JWT_SECRET in backend/.env');

const makeRequest = (server, method, path, token, body = null) =>
    new Promise((resolve, reject) => {
        const { port } = server.address();
        const payload = body ? JSON.stringify(body) : null;
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port,
                path,
                method,
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {})
                }
            },
            (res) => {
                let raw = "";
                res.on("data", (chunk) => {
                    raw += chunk;
                });
                res.on("end", () => {
                    let json = {};
                    try {
                        json = raw ? JSON.parse(raw) : {};
                    } catch {
                        json = { raw };
                    }
                    resolve({ status: res.statusCode, body: json });
                });
            }
        );
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });

test("RBAC: ADMIN, NHAN_VIEN, and KHACH_HANG API access control", async (t) => {
    const server = app.listen(0);
    t.after(async () => {
        server.close();
        await db.end();
    });

    const [accounts] = await db.query(
        `SELECT tk.ma_tai_khoan, tk.email, vt.ten_vai_tro, nv.chuc_vu
         FROM tai_khoan tk
         JOIN vai_tro vt ON vt.ma_vai_tro = tk.ma_vai_tro
         LEFT JOIN nhan_vien nv ON nv.ma_tai_khoan = tk.ma_tai_khoan
         WHERE tk.trang_thai = 'HOAT_DONG'`
    );

    const adminAcc = accounts.find((a) => String(a.ten_vai_tro).toUpperCase() === "ADMIN");
    const staffAcc = accounts.find((a) => String(a.ten_vai_tro).toUpperCase() === "NHAN_VIEN");
    const customerAcc = accounts.find((a) => String(a.ten_vai_tro).toUpperCase() === "KHACH_HANG");

    assert.ok(adminAcc, "Expected an active ADMIN account in db_thuexe");
    assert.ok(staffAcc, "Expected an active NHAN_VIEN account in db_thuexe");
    assert.ok(customerAcc, "Expected an active KHACH_HANG account in db_thuexe");

    const signFor = (acc) =>
        jwt.sign({ id: acc.ma_tai_khoan, email: acc.email, role: acc.ten_vai_tro }, JWT_SECRET, { expiresIn: "1h" });

    const adminToken = signFor(adminAcc);
    const staffToken = signFor(staffAcc);
    const customerToken = signFor(customerAcc);

    // 1. ADMIN can access admin endpoints
    const adminCheck = await makeRequest(server, "GET", "/api/auth/admin-check", adminToken);
    assert.equal(adminCheck.status, 200);
    assert.equal(adminCheck.body.data.user.vai_tro, "ADMIN");

    const adminDash = await makeRequest(server, "GET", "/api/dashboard/stats", adminToken);
    assert.equal(adminDash.status, 200);

    // 2. NHAN_VIEN cannot access ADMIN-only endpoints (403), but /api/auth/me returns NHAN_VIEN
    const staffMe = await makeRequest(server, "GET", "/api/auth/me", staffToken);
    assert.equal(staffMe.status, 200);
    assert.equal(staffMe.body.data.vai_tro, "NHAN_VIEN");

    const staffAdminCheck = await makeRequest(server, "GET", "/api/auth/admin-check", staffToken);
    assert.equal(staffAdminCheck.status, 403);

    // 3. KHACH_HANG can access customer endpoints, and receives HTTP 403 on all admin/staff endpoints
    const custMe = await makeRequest(server, "GET", "/api/auth/me", customerToken);
    assert.equal(custMe.status, 200);
    assert.equal(custMe.body.data.vai_tro, "KHACH_HANG");

    const custBookings = await makeRequest(server, "GET", "/api/bookings/me", customerToken);
    assert.equal(custBookings.status, 200);

    const forbiddenEndpoints = [
        ["GET", "/api/auth/admin-check"],
        ["GET", "/api/dashboard/stats"],
        ["GET", "/api/employees"],
        ["GET", "/api/bookings/pending"],
        ["GET", "/api/operations/inventory"],
        ["PUT", "/api/contracts/1/status"],
        ["PUT", "/api/payments/1/status"]
    ];

    for (const [method, path] of forbiddenEndpoints) {
        const res = await makeRequest(server, method, path, customerToken, {});
        assert.equal(res.status, 403, `Expected 403 for KHACH_HANG on ${method} ${path}, got ${res.status}`);
    }
});
