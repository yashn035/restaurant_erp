import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useNotifications } from './context/NotificationContext'; // Add context hook
import { ToastProvider } from './context/ToastContext';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import Dashboard from './pages/Dashboard';
import MenuManagement from './pages/MenuManagement';
import OrderManagement from './pages/OrderManagement';
import InventoryManagement from './pages/InventoryManagement';
import StaffManagement from './pages/StaffManagement';
import ReportsPage from './pages/ReportsPage';
import ReservationsPage from './pages/ReservationsPage';
import GuestLanding from './pages/GuestLanding';
import GuestMenu from './pages/GuestMenu';
import GuestLogin from './pages/GuestLogin';
import GuestRegister from './pages/GuestRegister';
import MyOrders from './pages/MyOrders'; // <-- NEW IMPORT
import GuestSettings from './pages/GuestSettings'; // <-- NEW IMPORT
import GuestForgotPassword from './pages/GuestForgotPassword'; // <-- NEW IMPORT
import Experience from './pages/Experience'; // <-- NEW IMPORT
import WorkerLayout from './components/layout/WorkerLayout';
import WorkerLogin from './pages/WorkerLogin';
import WorkerDashboard from './pages/WorkerDashboard';
import WorkerSettings from './pages/WorkerSettings'; // <-- NEW IMPORT
import WorkerApplication from './pages/WorkerApplication';
import ProtectedRoute from './components/auth/ProtectedRoute';
import MenuRecommendations from './pages/MenuRecommendations'; // <-- NEW IMPORT
import ReviewsManagement from './pages/ReviewsManagement'; // <-- NEW IMPORT
import StockAlerts from './pages/StockAlerts'; // <-- ML Alert Dashboard
import PurchaseOrders from './pages/PurchaseOrders';
import { NotificationProvider } from './context/NotificationContext';

// Layout for Admin Pages (Sidebar + Header)
const AdminLayout = () => {
    const [activeSection, setActiveSection] = useState('dashboard');
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false); // New state for collapse
    const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
    const closeSidebar = () => setIsSidebarOpen(false);

    const location = useLocation();

    useEffect(() => {
        const path = location.pathname.split('/')[2]; // /admin/menu -> menu
        if (path) {
            setActiveSection(path);
        } else {
            setActiveSection('dashboard');
        }
    }, [location]);

    // Using useLocation or internal state to manage "active" look is fine.
    // Ideally, sidebar items should link to /admin/orders etc.
    // For now, let's keep the existing "activeSection" local state pattern 
    // BUT mapped to components is cleaner if we use Routes.
    // Let's refactor Sidebar to use Links later, for now we will just use the Router for top level.

    // To preserve the existing functionality properly while using Router:
    // We should allow the sidebar to drive the content.
    // However, the cleanest "Next Step" is to have ONE Admin Route that manages the "activeSection" state
    // just like before.

    const renderSection = () => {
        console.log('Rendering section:', activeSection);
        switch (activeSection) {
            case 'dashboard': return <Dashboard />;
            case 'menu': return <MenuManagement />;
            case 'menu-ai': return <MenuRecommendations />; // <-- NEW CASE
            case 'orders': return <OrderManagement />;
            case 'inventory': return <InventoryManagement />;
            case 'staff': return <StaffManagement />;
            case 'reports': return <ReportsPage />;
            case 'reservations': return <ReservationsPage />;
            case 'reviews': return <ReviewsManagement />; // <-- NEW CASE
            case 'stock-alerts': return <StockAlerts />; // <-- ML Stock Alerts
            case 'purchase-orders': return <PurchaseOrders />;
            default: return <Dashboard />;
        }
    };

    return (
        <div className="flex h-screen bg-slate-950 font-sans">
            <Sidebar
                activeSection={activeSection}
                setActiveSection={setActiveSection}
                isOpen={isSidebarOpen}
                onClose={closeSidebar}
                isCollapsed={isCollapsed}
                toggleCollapse={() => setIsCollapsed(!isCollapsed)}
            />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Header onMenuClick={toggleSidebar} />
                <main className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-8">
                    <div className="fade-in">
                        {renderSection()}
                        </div>
                </main>
            </div>
        </div>
    );
};

const App = () => {
    return (
        <ToastProvider>
            <NotificationProvider>
                <BrowserRouter>
                    <Routes>
                        {/* Guest Routes */}
                        <Route path="/" element={<GuestLanding />} /> {/* Kept GuestLanding as it's the root */}
                        <Route path="/guest/register" element={<GuestRegister />} />
                        <Route path="/guest/login" element={<GuestLogin />} />
                        <Route path="/guest/menu" element={<GuestMenu />} />
                        <Route path="/guest/recommendations" element={<MenuRecommendations />} /> {/* <-- NEW ROUTE */}
                        <Route path="/guest/orders" element={<MyOrders />} /> {/* <-- NEW ROUTE */}
                        <Route path="/guest/settings" element={<GuestSettings />} /> {/* <-- NEW ROUTE */}
                        <Route path="/guest/forgot-password" element={<GuestForgotPassword />} /> {/* <-- NEW ROUTE */}
                        <Route path="/guest/experience" element={<Experience />} /> {/* <-- NEW ROUTE */}
                        <Route path="/worker/login" element={<WorkerLogin />} />

                        {/* Worker Routes */}
                        <Route path="/worker/apply" element={<WorkerApplication />} />
                        <Route element={<WorkerLayout />}>
                            <Route path="/worker/dashboard" element={<ProtectedRoute><WorkerDashboard /></ProtectedRoute>} />
                            <Route path="/worker/settings" element={<ProtectedRoute><WorkerSettings /></ProtectedRoute>} /> {/* <-- NEW ROUTE */}
                        </Route>

                        {/* Admin Routes */}
                        <Route path="/admin" element={<ProtectedRoute allowedRoles={['Manager']}><Navigate to="/admin/dashboard" replace /></ProtectedRoute>} />
                        <Route element={<ProtectedRoute allowedRoles={['Manager']} />}>
                            <Route path="/admin/*" element={<AdminLayout />} />
                        </Route>

                        {/* Fallback */}
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </BrowserRouter>
            </NotificationProvider>
        </ToastProvider>
    );
};

export default App;