const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const branchRoutes = require('./routes/branchRoutes');
const brandRoutes = require('./routes/brandRoutes');
const contractRoutes = require('./routes/contractRoutes');
const customerRoutes = require('./routes/customerRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const vehicleModelRoutes = require('./routes/vehicleModelRoutes');
const vehicleTypeRoutes = require('./routes/vehicleTypeRoutes');
const operationsRoutes = require('./routes/operationsRoutes');
const vnpayRoutes = require('./routes/vnpayRoutes');
const aiRoutes = require('./routes/aiRoutes');
const reviewRoutes = require('./routes/reviewRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: true, 
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Route kiểm tra trạng thái server
app.get('/', (req, res) => {
  res.send('Car Rental API is running!');
});

// Gắn các API routes hiện có của dự án
app.use('/api/auth', authRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/vehicle-models', vehicleModelRoutes);
app.use('/api/vehicle-types', vehicleTypeRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/vnpay', vnpayRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/reviews', reviewRoutes);

// Bắt đầu lắng nghe cổng 5000 (chỉ listen khi chạy trực tiếp, không chạy đè khi chạy npm test)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

module.exports = app;