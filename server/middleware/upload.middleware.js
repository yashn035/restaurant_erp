const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure directories exist
const createDir = (dir) => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
};

let storage;

// If CLOUDINARY_URL is present in .env, use Cloudinary for cloud uploads
if (process.env.CLOUDINARY_URL) {
    const cloudinary = require('cloudinary').v2;
    const { CloudinaryStorage } = require('multer-storage-cloudinary');
    
    storage = new CloudinaryStorage({
        cloudinary: cloudinary,
        params: {
            folder: 'restaurant-erp',
            resource_type: 'auto', // automatically detect if image or raw document (pdf/docx)
            allowed_formats: ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']
        }
    });
} else {
    // Fallback to local disk storage for local development testing
    createDir('uploads/resumes');
    createDir('uploads/docs');

    storage = multer.diskStorage({
        destination: (req, file, cb) => {
            if (file.fieldname === 'resume') {
                cb(null, 'uploads/resumes');
            } else if (file.fieldname === 'governmentId') {
                cb(null, 'uploads/docs');
            } else {
                cb(null, 'uploads/others');
            }
        },
        filename: (req, file, cb) => {
            cb(null, `${Date.now()}-${file.originalname.replace(/\\s+/g, '-')}`);
        }
    });
}

const fileFilter = (req, file, cb) => {
    const allowedTypes = /pdf|doc|docx|jpg|jpeg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    // If using cloudinary, sometimes mime types are weird for raw doc files, so we relax it slightly if Cloudinary handles it
    if (extname && (mimetype || process.env.CLOUDINARY_URL)) {
        cb(null, true);
    } else {
        cb(new Error('Only images and documents (pdf, doc, docx) are allowed!'));
    }
};

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: process.env.CLOUDINARY_URL ? undefined : fileFilter
});

module.exports = upload;
