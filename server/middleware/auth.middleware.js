const jwt = require('jsonwebtoken');

const ADMIN_ROLES = new Set(['admin', 'manager', 'owner']);

const getJwtSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret || !secret.trim()) {
        throw new Error('JWT_SECRET environment variable is required and not configured.');
    }
    return secret;
};

const authMiddleware = (req, res, next) => {
    const authHeader = req.header('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
        return res.status(401).json({ message: 'No token, authorization denied' });
    }

    try {
        const decoded = jwt.verify(token, getJwtSecret());
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ message: 'Token is not valid' });
    }
};

const optionalAuth = (req, res, next) => {
    const authHeader = req.header('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
        return next();
    }

    try {
        const decoded = jwt.verify(token, getJwtSecret());
        req.user = decoded;
    } catch (err) {
        // Ignore invalid optional token and treat caller as guest
    }
    next();
};

const requireStaff = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
    }
    if (!req.user.role) {
        return res.status(403).json({ message: 'Staff privileges required' });
    }
    next();
};

const requireAdmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
    }
    const role = String(req.user.role || '').trim().toLowerCase();
    if (!ADMIN_ROLES.has(role)) {
        return res.status(403).json({ message: 'Admin/Manager privileges required' });
    }
    next();
};

const requireRoles = (...allowedRoles) => {
    const normalized = new Set(allowedRoles.map((r) => String(r).trim().toLowerCase()));
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Authentication required' });
        }
        const role = String(req.user.role || '').trim().toLowerCase();
        if (!role || !normalized.has(role)) {
            return res.status(403).json({ message: 'Insufficient role permissions' });
        }
        next();
    };
};

module.exports = {
    authMiddleware,
    optionalAuth,
    requireStaff,
    requireAdmin,
    requireRoles,
    getJwtSecret,
    ADMIN_ROLES,
};
