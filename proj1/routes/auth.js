import express from 'express';
import multer from 'multer';
import { config } from '../config/config.js';
import { protect } from '../middleware/authMiddleware.js';
import { AuthController } from '../controllers/authController.js';
import { isAdminMiddleware } from '../middleware/isAdmin.js';
import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Admin from '../models/admin.js';


const router = express.Router();

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'public/uploads'); // ✅ correct path
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});


const fileFilter = (req, file, cb) => {
  if (config.upload.allowedTypes.includes(file.mimetype)) return cb(null, true);
  cb(new Error('Invalid file type'));
};

const upload = multer({ 
  storage,
  limits: { fileSize: config.upload.maxSize },
  fileFilter
});


// Volunteer registration with file upload
router.post('/register/volunteer', upload.single('file'), AuthController.registerVolunteer);

// Organization registration
router.post('/register/organization', AuthController.registerOrganization);

// Admin registration
router.post('/register/admin', AuthController.registerAdmin);

// Volunteer login
router.post('/login/volunteer', AuthController.loginVolunteer);

// Organization login
router.post('/login/organization', AuthController.loginOrganization);

// Admin login
router.post('/login/admin', AuthController.loginAdmin);

// Change password page
router.get('/change-password', protect, (req, res) => {
  res.render('changePassword', {
    title: 'Change Password',
    error: null
  });
});

// Change password for logged in users
router.post('/change-password', protect, AuthController.changePassword);

// Profile page for current user
router.get('/profile', protect, async (req, res) => {
  let user, role;
  if (req.user.vid) {
    user = await Volunteer.findOne({ vid: req.user.vid });
    role = user ? user.role : 'volunteer';
  } else if (req.user.oid) {
    user = await Organization.findOne({ oid: req.user.oid });
    role = user ? user.role : 'organization';
  } else if (req.user.aid) {
    user = await Admin.findOne({ aid: req.user.aid });
    role = user ? user.role : 'admin';
  }
  if (!user) return res.render('error', { title: 'Profile Error', message: 'User not found.' });
  return res.render('profile', { user, role, error: null, volunteer: req.user });
});

// Separate login/register GET routes
router.get('/login/volunteer', (req, res) => {
  res.render('loginVolunteer', {
    error: null,
    title: 'Login as Volunteer'
  });
});

router.get('/login/organization', (req, res) => {
  res.render('loginOrganization', {
    title: 'Login as Organization',
  });
});

router.get('/login/admin', (req, res) => {
  res.render('loginAdmin', {
    title: 'Login as Admin',
  });
});

router.get('/register/volunteer', (req, res) => {
  res.render('registerVolunteer', {
    title: 'Register as Volunteer',
  });
});

router.get('/register/organization', (req, res) => {
  res.render('registerOrganization', {
    title: 'Register as Organization',
  });
});

router.get('/register/admin', (req, res) => {
  res.render('registerAdmin', {
    title: 'Register as Admin',
  });
});

// Delete account
router.post('/delete-account/volunteer', protect, AuthController.deleteVolunteer);
router.post('/delete-account/organization', protect, AuthController.deleteOrganization);
router.post('/delete-account/admin', protect, AuthController.deleteAdmin);


export default router;
