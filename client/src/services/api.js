import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Add a request interceptor to attach token
apiClient.interceptors.request.use(
    (config) => {
        const workerToken = localStorage.getItem('workerToken');
        const guestToken = localStorage.getItem('guestToken');
        const token = workerToken || guestToken;

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Add a response interceptor to handle expired/invalid auth tokens safely
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            const hadWorkerToken = Boolean(localStorage.getItem('workerToken'));
            const hadGuestToken = Boolean(localStorage.getItem('guestToken'));
            const reqUrl = error.config?.url || '';
            const isAuthAttempt = reqUrl.includes('/login') || reqUrl.includes('/register');

            if ((hadWorkerToken || hadGuestToken) && !isAuthAttempt) {
                localStorage.removeItem('workerToken');
                localStorage.removeItem('workerUser');
                localStorage.removeItem('guestToken');
                localStorage.removeItem('guestUser');
                if (!window.location.pathname.includes('login')) {
                    window.location.href = hadGuestToken || window.location.pathname.startsWith('/guest')
                        ? '/guest/login'
                        : '/worker/login';
                }
            }
        }
        return Promise.reject(error);
    }
);

// --- Menu API ---
export const getMenuItems = () => apiClient.get('/menu');
export const createMenuItem = (item) => apiClient.post('/menu', item);
export const updateMenuItem = (id, item) => apiClient.put(`/menu/${id}`, item);
export const deleteMenuItem = (id) => apiClient.delete(`/menu/${id}`);

// NEW FUNCTION
export const uploadMenuPdf = (formData) => apiClient.post('/menu/upload-pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
});

export const batchGenerateImages = (forceRegenerate = false) => apiClient.post('/menu/batch-generate-images', { forceRegenerate });

// --- Order API ---
export const getOrders = () => apiClient.get('/orders');
export const getMyOrders = () => apiClient.get('/orders/my-orders'); // <-- NEW FUNCTION
export const createOrder = (order) => apiClient.post('/orders', order);
export const updateOrderStatus = (id, status) => apiClient.put(`/orders/${id}/status`, { status });
export const updateOrderPaymentStatus = (id, data) => apiClient.put(`/orders/${id}/payment-status`, data);

// --- Inventory API ---
export const getInventoryItems = () => apiClient.get('/inventory');
export const getInventoryItemById = (id) => apiClient.get(`/inventory/${id}`);
export const createInventoryItem = (item) => apiClient.post('/inventory', item);
export const updateInventoryItem = (id, item) => apiClient.put(`/inventory/${id}`, item);
export const deleteInventoryItem = (id) => apiClient.delete(`/inventory/${id}`);

// --- Staff API ---
export const getStaff = () => apiClient.get('/staff');
export const createStaff = (staffMember) => apiClient.post('/staff', staffMember);
export const updateStaff = (id, staffMember) => apiClient.put(`/staff/${id}`, staffMember);
export const deleteStaff = (id) => apiClient.delete(`/staff/${id}`);

// --- Bill API ---
export const getBillByOrderId = (orderId) => apiClient.get(`/bills/order/${orderId}`);
export const sendBillToWhatsApp = (billId, phoneNumber) => apiClient.post(`/bills/${billId}/send-whatsapp`, { phoneNumber });

// --- Reports API ---
export const getSalesData = (days) => apiClient.get(`/reports/sales?days=${days}`);
export const getMenuPerformanceData = () => apiClient.get('/reports/menu-performance');
export const getDashboardStats = (timeframe) => apiClient.get('/reports/dashboard-stats', { params: { timeframe } }); // <-- UPDATED

// ... (Reports API)

// --- Reservation API ---
export const getReservations = () => apiClient.get('/reservations');
export const createReservation = (data) => apiClient.post('/reservations', data);
export const updateReservationStatus = (id, status, tableNumber) => apiClient.put(`/reservations/${id}/status`, { status, tableNumber });
export const checkoutReservation = (id) => apiClient.put(`/reservations/${id}/checkout`);

// --- Worker API ---
export const workerLogin = (credentials) => apiClient.post('/worker/login', credentials);
export const applyForJob = (formData) => apiClient.post('/worker/apply', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
});
export const workerCheckIn = (token) => apiClient.post('/worker/attendance/checkin', {}, {
    headers: { Authorization: `Bearer ${token}` }
});
export const workerCheckOut = (token) => apiClient.post('/worker/attendance/checkout', {}, {
    headers: { Authorization: `Bearer ${token}` }
});

export const getWorkerAttendanceHistory = (token) => apiClient.get('/worker/attendance/history', {
    headers: { Authorization: `Bearer ${token}` }
});
export const getWorkerTodayStatus = (token) => apiClient.get('/worker/attendance/status', {
    headers: { Authorization: `Bearer ${token}` }
});
export const getAllWorkerAttendance = () => apiClient.get('/worker/attendance/all');

// Admin Worker API
export const getPendingApplications = () => apiClient.get('/worker/applications/pending');
export const approveApplication = (id) => apiClient.post(`/worker/applications/approve/${id}`);
export const rejectApplication = (id) => apiClient.post(`/worker/applications/reject/${id}`);

// Guest API
export const guestRegister = (data) => apiClient.post('/guest/register', data);
export const guestLogin = (data) => apiClient.post('/guest/login', data);
export const getGuestProfile = (token) => apiClient.get('/guest/profile', {
    headers: { Authorization: `Bearer ${token}` }
});

// Stats API
export const getStats = () => apiClient.get('/stats/stats');
export const getPublicStats = () => apiClient.get('/stats/public');
export const getPublicTableAvailability = () => apiClient.get('/reservations/table-availability');

// Payment API
export const createPaymentOrder = (orderId, amount) => apiClient.post('/payments/create-order', { orderId, amount });
export const verifyPayment = (paymentData) => apiClient.post('/payments/verify', paymentData);
export const updatePaymentStatus = (orderId, paymentMethod, paymentStatus) => apiClient.put(`/payments/${orderId}/status`, { paymentMethod, paymentStatus });
export const getPaymentDetails = (orderId) => apiClient.get(`/payments/${orderId}`);
export const getBillByOrderIdPayment = (orderId) => apiClient.get(`/payments/bill/${orderId}`);

// --- Password Change API ---
export const changeGuestPassword = (currentPassword, newPassword) =>
    apiClient.post('/guest/change-password', { currentPassword, newPassword });

export const changeWorkerPassword = (currentPassword, newPassword) =>
    apiClient.post('/worker/change-password', { currentPassword, newPassword });

// --- Profile Update API ---
export const updateGuestProfile = (profileData) =>
    apiClient.put('/guest/profile', profileData);

export const requestContactUpdate = (data) =>
    apiClient.post('/guest/request-contact-update', data);

export const verifyContactUpdate = (otp) =>
    apiClient.post('/guest/verify-contact-update', { otp });

// --- Guest Forgot Password API ---
export const forgotPassword = (data) => apiClient.post('/guest/forgot-password', data);
export const verifyResetOtp = (data) => apiClient.post('/guest/verify-reset-otp', data);
export const resetPassword = (data) => apiClient.post('/guest/reset-password', data);

// --- Review API ---
export const createReview = (data) => apiClient.post('/reviews', data);
export const getRestaurantReviews = () => apiClient.get('/reviews/restaurant');
export const getItemReviews = (itemId) => apiClient.get(`/reviews/item/${itemId}`);
export const getUserReviews = () => apiClient.get('/reviews/user');
export const getAllReviews = () => apiClient.get('/reviews/admin/all');
export const toggleReviewVisibility = (id) => apiClient.patch(`/reviews/${id}/visibility`);
export const deleteReview = (id) => apiClient.delete(`/reviews/${id}`);

// --- Purchase Order API ---
export const getPurchaseOrders = (status) => apiClient.get('/purchase-orders', { params: status ? { status } : {} });
export const createPurchaseOrder = (data) => apiClient.post('/purchase-orders', data);
export const approvePurchaseOrder = (id, data) => apiClient.put(`/purchase-orders/${id}/approve`, data || {});
export const rejectPurchaseOrder = (id, data) => apiClient.put(`/purchase-orders/${id}/reject`, data || {});

// --- Expiring Items API ---
export const getExpiringItems = () => apiClient.get('/purchase-orders/expiring');

// --- ML Recommendations API ---
export const getLocations = () => apiClient.get('/menu/locations');
export const getMenuRecommendations = (location) => apiClient.post('/menu/recommendations', { location });
