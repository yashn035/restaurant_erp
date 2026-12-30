const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    console.log('🔐 Auth Middleware - Token received:', token ? 'YES' : 'NO');
    console.log('🔐 Auth Middleware - Token (first 20 chars):', token?.substring(0, 20));

    if (!token) {
        console.log('❌ Auth Middleware - No token provided');
        return res.status(401).json({ message: 'No token, authorization denied' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret_key');
        console.log('✅ Auth Middleware - Token verified for user:', decoded.email || decoded.id);
        req.user = decoded;
        next();
    } catch (err) {
        console.log('❌ Auth Middleware - Token verification failed:', err.message);
        res.status(401).json({ message: 'Token is not valid' });
    }
};

const optionalAuth = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
        return next(); // Continue without user
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret_key');
        req.user = decoded;
        next();
    } catch (err) {
        next(); // Ignore invalid token in optional auth
    }
};

module.exports = { authMiddleware, optionalAuth };
