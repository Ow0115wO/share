import express from 'express';
import Volunteer from '../models/Volunteer.js';
import { protect } from '../middleware/authMiddleware.js';
import { Helpers } from '../utils/helpers.js';
import he from 'he';
import { DashboardController } from '../controllers/dashboardController.js';
import multer from 'multer';
import { config } from '../config/config.js';
import path from 'path';
import Work from '../models/Work.js';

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

/**
 * Helpers
 */
const escapeRegex = (str = '') =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePositiveInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

const isOrg = (user) => Boolean(user && user.oid);

const ALLOWED_SORT_KEYS = new Set(['name', 'email', 'vid', 'age', 'sex', 'createdAt']);

/**
 * Get volunteer profile
 * Auth: volunteer
 */
router.get('/profile', protect, async (req, res) => {
  try {
    const volunteer = await Volunteer.findOne({ vid: req.user.vid })
      .select('-password') // never expose password
      .lean();

    if (!volunteer) {
      return res.status(404).send('Volunteer not found');
    }

    res.render('profile', { title: 'My Profile', volunteer ,he});
  } catch (err) {
    console.error('GET /volunteer/profile error:', err);
    res.status(500).send('Server error');
  }
});

/**
 * Get edit profile page
 * Auth: volunteer
 */
router.get('/edit-profile', protect, async (req, res) => {
  try {
    const volunteer = await Volunteer.findOne({ vid: req.user.vid }).lean();
    if (!volunteer) {
      return res.status(404).send('Volunteer not found');
    }
    res.render('editVolunteerProfile', { title: 'Edit Profile', user: volunteer });
  } catch (err) {
    console.error('GET /volunteer/edit-profile error:', err);
    res.status(500).send('Server error');
  }
});

/**
 * Update volunteer profile
 * Auth: volunteer
 */// POST route to update profile
router.post('/edit-profile', protect, upload.single('photo'), async (req, res) => {
  try {
    const {
      name: rawName,
      sex: rawSex,
      birthDate: rawBirthDate,
      tel: rawTel,
      email: rawEmail,
      intro: rawIntro,
      traits,
      newPassword,
      confirmPassword
    } = req.body;

    const name = typeof rawName === 'string' ? rawName.trim() : '';
    const sex = typeof rawSex === 'string' ? rawSex.trim() : '';
    const birthDate = rawBirthDate ? new Date(rawBirthDate) : null;
    const tel = typeof rawTel === 'string' ? rawTel.trim() : '';
    const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';
    const intro = typeof rawIntro === 'string' ? rawIntro.trim() : '';

    // Validate age
    if (birthDate) {
      const today = new Date();
      const minBirthDate = new Date(today.getFullYear() - 13, today.getMonth(), today.getDate());
      if (birthDate > minBirthDate) {
        req.flash('error_msg', 'You must be at least 13 years old.');
        return res.redirect('/volunteer/edit-profile');
      }
    }

    const volunteer = await Volunteer.findOne({ vid: req.user.vid });
    if (!volunteer) {
      return res.status(404).send('Volunteer not found');
    }

    // Email uniqueness
    if (email && email !== volunteer.email) {
      const emailTaken = await Volunteer.exists({ email, _id: { $ne: volunteer._id } });
      if (emailTaken) {
        req.flash('error_msg', 'Email already exists');
        return res.redirect('/volunteer/edit-profile');
      }
    }

    // Name uniqueness
    if (name && name !== volunteer.name) {
      const nameTaken = await Volunteer.exists({ name, _id: { $ne: volunteer._id } });
      if (nameTaken) {
        req.flash('error_msg', 'Name already exists');
        return res.redirect('/volunteer/edit-profile');
      }
    }

    // Tel uniqueness
    if (tel && tel !== volunteer.tel) {
      const telTaken = await Volunteer.exists({ tel, _id: { $ne: volunteer._id } });
      if (telTaken) {
        req.flash('error_msg', 'Phone number already exists');
        return res.redirect('/volunteer/edit-profile');
      }
    }

    // Update basic fields
    if (name) volunteer.name = name;
    if (sex) volunteer.sex = sex;
    if (birthDate) volunteer.birthDate = birthDate;
    if (tel) volunteer.tel = tel;
    if (email) volunteer.email = email;
    volunteer.intro = intro;

    // Update traits
    if (typeof traits !== 'undefined') {
      const traitArray = Array.isArray(traits)
        ? traits
        : typeof traits === 'string' && traits.length
          ? [traits]
          : [];
      volunteer.traits = traitArray;
    }

    // Update password
    if (newPassword && newPassword.trim()) {
      if (newPassword !== confirmPassword) {
        req.flash('error_msg', 'Passwords do not match');
        return res.redirect('/volunteer/edit-profile');
      }

      const passwordErrors = Helpers.validatePassword(newPassword);
      if (passwordErrors.length > 0) {
        req.flash('error_msg', 'Password validation failed: ' + passwordErrors.join(', '));
        return res.redirect('/volunteer/edit-profile');
      }

      volunteer.password = await Helpers.hashPassword(newPassword);
    }

    // Handle photo upload
    if (req.file) {
      volunteer.photo = req.file.filename;
    }

    await volunteer.save();
    req.flash('success_msg', 'Profile updated successfully');
    res.redirect('/volunteer/profile');
  } catch (err) {
    console.error('POST /volunteer/edit-profile error:', err);

    if (err && err.code === 11000) {
      const field = Object.keys(err.keyPattern || {})[0] || 'Field';
      req.flash('error_msg', `${field} already exists`);
      return res.redirect('/volunteer/edit-profile');
    }

    req.flash('error_msg', 'Something went wrong');
    res.redirect('/volunteer/edit-profile');
  }
});
/**
 * Search volunteers
 * Auth: organization
 */
router.get('/search', protect, async (req, res) => {
  try {
    if (!isOrg(req.user)) {
      return res.status(403).send('Access denied');
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const traitsParam = req.query.traits;
    const minAge = parseInt(req.query.minAge || '', 10);
    const maxAge = parseInt(req.query.maxAge || '', 10);
    const sex = typeof req.query.sex === 'string' ? req.query.sex.trim() : '';
    const ageGroup = req.query.ageGroup; // New: ageGroup filter

    // Normalize traits: support array, single string, or comma-separated
    let traitArray = [];
    if (Array.isArray(traitsParam)) {
      traitArray = traitsParam.flatMap((t) => String(t).split(',')).map((t) => t.trim()).filter(Boolean);
    } else if (typeof traitsParam === 'string') {
      traitArray = traitsParam.split(',').map((t) => t.trim()).filter(Boolean);
    }

    // Build query
    const query = {};
    if (q) {
      const safe = escapeRegex(q);
      query.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } }
      ];
    }
    if (traitArray.length) {
      query.traits = { $in: traitArray };
    }
    
    // Handle age group filtering
    if (ageGroup && ageGroup !== 'All Ages') {
      const today = new Date();
      let minDate, maxDate;
      
      switch (ageGroup) {
        case 'Teen':
          minDate = new Date(today.getFullYear() - 19, today.getMonth(), today.getDate());
          maxDate = new Date(today.getFullYear() - 13, today.getMonth(), today.getDate());
          break;
        case 'Adult':
          minDate = new Date(today.getFullYear() - 64, today.getMonth(), today.getDate());
          maxDate = new Date(today.getFullYear() - 20, today.getMonth(), today.getDate());
          break;
        case 'Senior':
          minDate = new Date(today.getFullYear() - 120, today.getMonth(), today.getDate());
          maxDate = new Date(today.getFullYear() - 65, today.getMonth(), today.getDate());
          break;
      }
      
      if (minDate && maxDate) {
        query.birthDate = { $gte: minDate, $lte: maxDate };
      }
    }
    
    if (sex) {
      query.sex = sex;
    }

    // Enhanced sorting
    let sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'name';
    let sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
    
    // Handle special sorting cases
    let sortQuery = {};
    switch (sortBy) {
      case 'age':
        sortQuery = { birthDate: sortOrder === 1 ? -1 : 1 }; // Older first for desc, younger first for asc
        break;
      case 'traits':
        sortQuery = { 'traits.0': sortOrder }; // Sort by first trait
        break;
      case 'recent':
        sortQuery = { createdAt: sortOrder === 1 ? -1 : 1 }; // Newest first for desc, oldest first for asc
        break;
      default:
        sortQuery = { [sortBy]: sortOrder };
    }

    // Pagination
    const page = parsePositiveInt(req.query.page, 1);
    const limit = clamp(parsePositiveInt(req.query.limit, 20), 1, 50);
    const skip = (page - 1) * limit;

    const [volunteers, total] = await Promise.all([
      Volunteer.find(query)
        .select('-password') // exclude sensitive info
        .sort(sortQuery) // Use sortQuery here
        .skip(skip)
        .limit(limit)
        .lean(),
      Volunteer.countDocuments(query)
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    res.render('searchVolunteers', {
      title: 'Search Volunteers',
      organization: req.user,
      volunteers,
      searchQuery: q,
      selectedTraits: traitArray,
      sortBy,
      sortOrder,
      he,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasPrev: page > 1,
        hasNext: page < totalPages
      },
      filters: { q, traitArray, minAge: Number.isFinite(minAge) ? minAge : '', maxAge: Number.isFinite(maxAge) ? maxAge : '', sex, ageGroup }
    });
  } catch (err) {
    console.error('GET /volunteer/search error:', err);
    res.status(500).send('Server error');
  }
});

/**
 * View volunteer profile by vid
 * Auth: organization
 */
router.get('/:vid', protect, async (req, res) => {
  try {
    const { vid } = req.params;
    const { wid, fromDashboard } = req.query;

    const volunteer = await Volunteer.findOne({ vid }).select('-password').lean();
    if (!volunteer) return res.status(404).send('Volunteer not found');

    const totalDuration = await DashboardController.getVolunteerTotalDuration(volunteer.vid);

    let work = null;

    if (fromDashboard === 'true' && wid) {
      work = await Work.findOne({ wid }).lean();
    }

    res.render('volunteerProfile', {
      title: volunteer.name,
      organization: req.user,
      volunteer,
      totalDuration,
      fromDashboard: fromDashboard === 'true',
      work
    });
  } catch (err) {
    console.error('GET /volunteer/:vid error:', err);
    res.status(500).send('Server error');
  }
});










router.post('/delete-photo', protect, async (req, res) => {
  try {
    const volunteer = await Volunteer.findOne({ vid: req.user.vid });
    if (!volunteer) {
      return res.status(404).send('Volunteer not found');
    }

    // Delete the actual file from disk
    if (volunteer.photo && volunteer.photo !== 'profile-placeholder.jpg') {
      const fs = await import('fs/promises');
      const filePath = path.join(process.cwd(), 'public', 'uploads', volunteer.photo);
      try {
        await fs.unlink(filePath);
      } catch (err) {
        console.warn('Photo file not found or already deleted:', err.message);
      }
    }

    // Set to placeholder
    volunteer.photo = 'profile-placeholder.jpg';
    await volunteer.save();

    req.flash('success_msg', 'Profile photo deleted');
    res.redirect('/volunteer/edit-profile');
  } catch (err) {
    console.error('POST /delete-photo error:', err);
    req.flash('error_msg', 'Could not delete photo');
    res.redirect('/volunteer/edit-profile');
  }
});


export default router;
