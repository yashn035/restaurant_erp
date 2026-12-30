const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/database');

// --- Initialization ---
const app = express();
const PORT = process.env.PORT || 3001;

// --- Connect to Database ---
connectDB();

// Require mandatory JWT secret at startup (never fall back to a hardcoded secret)
if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
  console.error('❌ Fatal: JWT_SECRET environment variable is required.');
  process.exit(1);
}

// --- Middleware ---
app.use(cors({
  origin: [
      'http://localhost:5173', 
      'https://epicurean-rust.vercel.app',
      'https://epicurean-uw1adqlzr-35shanmukhtawde-beeps-projects.vercel.app'
  ]
}));

app.use(express.json());

// --- API Routes ---
console.log('Setting up API routes...'); // TRACER 3
console.log('Loading menu routes...');
const menuRoutes = require('./routes/menu.routes');
console.log('Loading order routes...');
const orderRoutes = require('./routes/order.routes.js');
console.log('Loading inventory routes...');
const inventoryRoutes = require('./routes/inventory.routes.js');
console.log('Loading staff routes...');
const staffRoutes = require('./routes/staff.routes.js');
console.log('Loading bill routes...');
const billRoutes = require('./routes/bill.routes.js');
console.log('Loading report routes...');
const reportRoutes = require('./routes/report.routes.js');
console.log('Loading reservation routes...');
const reservationRoutes = require('./routes/reservation.routes.js');
console.log('Loading guest routes...');
const guestRoutes = require('./routes/guest.routes'); // Added guest routes
console.log('Loading payment routes...');
const paymentRoutes = require('./routes/payment.routes'); // Added payment routes

console.log('Using menu routes...');
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/guest', guestRoutes); // Added guest routes
app.use('/api/payments', paymentRoutes); // Added payment routes

console.log('Loading worker/stats routes...');
const workerRoutes = require('./routes/worker.routes');
const statsRoutes = require('./routes/stats.routes');
app.use('/api/worker', workerRoutes);
app.use('/api/stats', statsRoutes);
console.log('Loading review routes...');
const reviewRoutes = require('./routes/review.routes');
app.use('/api/reviews', reviewRoutes);
console.log('Loading purchase order routes...');
const purchaseOrderRoutes = require('./routes/purchaseOrder.routes');
app.use('/api/purchase-orders', purchaseOrderRoutes);
app.use('/uploads', express.static('uploads')); // Serve uploaded files

console.log('All API routes have been set up.'); // TRACER 4

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'healthy' : 'degraded',
    service: 'restaurant-erp-express',
    database: connected ? 'connected' : 'disconnected',
  });
});

app.get('/', (req, res) => {
  res.send('Restaurant ERP Backend is running...');
});

// --- Start Server ---
app.listen(PORT, () => {
  console.log(`🚀 Server is live and listening on http://localhost:${PORT}`);
});