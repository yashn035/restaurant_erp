import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { getPendingApplications, getAllWorkerAttendance, getOrders, getInventoryItems, getReservations } from '../services/api';

const NotificationContext = createContext();

export const useNotifications = () => useContext(NotificationContext);

export const NotificationProvider = ({ children }) => {
    const [notifications, setNotifications] = useState([]);
    const [counts, setCounts] = useState({
        staff: 0,
        inventory: 0,
        orders: 0,
        attendance: 0,
        total: 0
    });

    const fetchNotifications = useCallback(async () => {
        const token = localStorage.getItem('workerToken');
        if (!token) return;

        try {
            const [staffRes, attendanceRes, ordersRes, inventoryRes, reservationsRes] = await Promise.all([
                getPendingApplications().catch(err => ({ data: [] })),
                getAllWorkerAttendance().catch(err => ({ data: [] })),
                getOrders().catch(err => ({ data: [] })),
                getInventoryItems().catch(err => ({ data: [] })),
                getReservations().catch(err => ({ data: [] }))
            ]);

            const pendingApps = staffRes.data || [];
            const attendance = attendanceRes.data || [];
            const orders = ordersRes.data || [];
            const inventory = inventoryRes.data || [];
            const reservations = reservationsRes.data || [];

            // Process Staff Applications
            const staffNotifs = pendingApps.map(app => ({
                id: `app-${app._id}`,
                type: 'staff',
                title: 'New Application',
                message: `${app.name} applied for ${app.position}`,
                time: new Date(app.createdAt),
                read: false,
                link: '/admin/staff'
            }));

            // Process Attendance (Last 12 hours check-ins/outs)
            const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
            const attendanceNotifs = attendance
                .filter(rec => new Date(rec.updatedAt) > twelveHoursAgo)
                .map(rec => {
                    const isCheckOut = rec.checkOutTime && new Date(rec.checkOutTime) > new Date(rec.checkInTime);
                    return {
                        id: `att-${rec._id}-${isCheckOut ? 'out' : 'in'}`,
                        type: 'attendance',
                        title: isCheckOut ? 'Staff Checked Out' : 'Staff Checked In',
                        message: `${rec.staffId?.name || 'Worker'} ${isCheckOut ? 'checked out' : 'checked in'}`,
                        time: isCheckOut ? new Date(rec.checkOutTime) : new Date(rec.checkInTime),
                        read: false,
                        link: '/admin/staff'
                    };
                });

            // Process Orders (Pending only)
            const pendingOrders = orders.filter(o => o.status === 'Pending' || o.status === 'Preparing');
            const orderNotifs = pendingOrders.map(order => ({
                id: `ord-${order._id}`,
                type: 'order',
                title: 'New Order',
                message: `Table ${order.tableNumber} - ₹${order.totalAmount}`,
                time: new Date(order.createdAt),
                read: false,
                link: '/admin/orders'
            }));

            // Process Low Stock Inventory (Quantity < 20)
            const lowStock = inventory.filter(item => item.quantity < 20);
            const inventoryNotifs = lowStock.map(item => ({
                id: `inv-${item._id}`,
                type: 'inventory',
                title: 'Low Stock Alert',
                message: `${item.name} is running low (${item.quantity} ${item.unit})`,
                time: new Date(), // Always current, implies "Right Now"
                read: false,
                link: '/admin/inventory'
            }));

            // Process Upcoming Reservations (Within +/- 15 mins)
            const now = new Date();
            const fifteenMinsMs = 15 * 60 * 1000;
            const upcomingReservations = reservations.filter(res => {
                if (res.status !== 'Pending' && res.status !== 'Confirmed') return false;
                const resTime = new Date(res.reservationTime);
                const diff = resTime - now;
                return diff <= fifteenMinsMs && diff >= -fifteenMinsMs;
            });
            const reservationNotifs = upcomingReservations.map(res => ({
                id: `res-${res._id}`,
                type: 'reservation',
                title: 'Upcoming Reservation',
                message: `${res.customerName} (Party of ${res.partySize}) at ${new Date(res.reservationTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`,
                time: new Date(),
                read: false,
                link: '/admin/reservations'
            }));

            // Combine and Sort
            const allNotifs = [...staffNotifs, ...attendanceNotifs, ...orderNotifs, ...inventoryNotifs, ...reservationNotifs]
                .sort((a, b) => b.time - a.time);

            setNotifications(allNotifs);
            setCounts({
                staff: staffNotifs.length,
                attendance: attendanceNotifs.length,
                orders: orderNotifs.length,
                inventory: inventoryNotifs.length,
                reservations: reservationNotifs.length,
                total: allNotifs.length
            });

        } catch (error) {
            console.error('Failed to fetch notifications:', error);
            // Global interceptor handles 401, but we stop polling here if needed
        }
    }, []);

    useEffect(() => {
        // Poll only if token exists
        const poll = () => {
            if (localStorage.getItem('workerToken')) {
                fetchNotifications();
            }
        };

        poll(); // Initial check
        const interval = setInterval(poll, 15000); // Check every 15s
        
        return () => clearInterval(interval);
    }, [fetchNotifications]);

    return (
        <NotificationContext.Provider value={{ notifications, counts, refreshNotifications: fetchNotifications }}>
            {children}
        </NotificationContext.Provider>
    );
};
