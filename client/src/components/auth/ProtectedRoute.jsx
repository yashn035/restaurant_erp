import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';

const ProtectedRoute = ({ allowedRoles, children }) => {
    const token = localStorage.getItem('workerToken');
    const userStr = localStorage.getItem('workerUser');

    // If not authenticated, redirect to login
    if (!token || !userStr) {
        return <Navigate to="/worker/login" replace />;
    }

    const user = JSON.parse(userStr);

    // If allowedRoles is specified, check if user's role is allowed
    if (allowedRoles && allowedRoles.length > 0) {
        if (!allowedRoles.includes(user.role)) {
            // Non-managers trying to access admin routes get redirected to worker dashboard
            return <Navigate to="/worker/dashboard" replace />;
        }
    }

    return children ? children : <Outlet />;
};

export default ProtectedRoute;
