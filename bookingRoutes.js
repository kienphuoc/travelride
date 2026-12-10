const express = require("express");
const router = express.Router();
const bookingController = require("../controllers/bookingController");
const { verifyToken } = require("../middlewares/authMiddleware");
const { requireRole, requirePermission } = require("../middlewares/roleMiddleware");

router.get("/", verifyToken, bookingController.getBookings);
router.get("/me", verifyToken, bookingController.getBookings);

// Cac API xu ly don phai dat truoc route dong /:id.
router.get(
    "/pending",
    verifyToken,
    requirePermission("QUAN_LY_DON_THUE", "BAN_GIAO_XE"),
    bookingController.getPendingBookings
);

router.put(
    "/:id/approve",
    verifyToken,
    requirePermission("QUAN_LY_DON_THUE"),
    bookingController.approveBooking
);

router.put(
    "/:id/reject",
    verifyToken,
    requirePermission("QUAN_LY_DON_THUE"),
    bookingController.rejectBooking
);

router.get("/:id", verifyToken, bookingController.getBookingById);

router.post(
    "/",
    verifyToken,
    requireRole("KHACH_HANG"),
    bookingController.createBooking
);

router.put("/:id/cancel", verifyToken, bookingController.cancelBooking);

module.exports = router;