import express from 'express';
import Organization from '../models/Organization.js';
import Comment from '../models/Comment.js';
import Work from '../models/Work.js';
import Record from '../models/Record.js';
import Volunteer from '../models/Volunteer.js';
import { protect } from '../middleware/authMiddleware.js';
import jwt from 'jsonwebtoken';
import he from 'he'; // For HTML entity decoding

const router = express.Router();

// List/search organizations
router.get('/', protect, async (req, res, next) => {
  try {
    // Use the role set by protect; fall back to admin session if needed
    const role =
      req.role ||
      (req.session?.admin ? 'admin' : null);

    const { q } = req.query;
    const filter = q ? { name: { $regex: q, $options: 'i' } } : {};

    const organizations = await Organization.find(filter);

    for (const org of organizations) {
      const reviews = await Comment.find({ oid: org.oid });
      org.averageRating = reviews.length
        ? reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length
        : null;
    }

    res.render('organizations', {
      organizations,
      query: req.query,
      role,
      he 
    });
  } catch (err) {
    next(err);
  }
});

// Public organization profile
// View profile
router.get('/vieworg/:oid', protect, async (req, res) => {
  try {
    const org = await Organization.findOne({ oid: req.params.oid });
    if (!org) {
      return res.status(404).send('Organization not found');
    }

    const works = await Work.find({ oid: req.params.oid });
    const records = await Record.find({ wid: { $in: works.map(w => w.wid) } });

    const user = req.user;
    const role = req.role;


    res.render('orgProfile', { org, works, records, user, role, he });
  } catch (err) {
    console.error('Error loading organization:', err.message);
    res.status(500).send('Server error');
  }
});



// Protected organization profile (edit version)
router.get('/edit-profile', protect, async (req, res) => {
  if (!req.user || !req.user.oid) {
    return res.status(403).render('error', {
      title: 'Forbidden',
      message: 'You are not authorized to edit this profile.'
    });
  }

  const org = await Organization.findOne({ oid: req.user.oid });
  if (!org) {
    return res.render('error', {
      title: 'Organization Not Found',
      message: 'No such organization.'
    });
  }

  const works = await Work.find({ oid: org.oid });

  // ✨ Create lookup dictionary for works by wid
  const worksById = Object.fromEntries(
    works.map(work => [work.wid, work])
  );

  const records = await Record.find({wid: { $in: works.map(w => w.wid) }}).populate('volunteer');

  res.render('orgProfileEdit', {
    title: org.name + ' Profile (Edit)',
    org,
    works,
    worksById, // 🎯 Added so you can access it in EJS
    records,
    user: req.user
  });
});

// Handle organization profile update
router.post('/edit-profile', protect, async (req, res) => {
  try {

    const { name, intro, currentPassword, newPassword, confirmPassword } = req.body;
    
    // Find the organization
    const org = await Organization.findOne({ oid: req.user.oid });
    if (!org) {
      return res.status(404).render('error', {
        title: 'Organization Not Found',
        message: 'No such organization.'
      });
    }

    // Check if name is already taken by another organization
    if (name !== org.name) {
      const existingOrg = await Organization.findOne({ name });
      if (existingOrg) {
        req.flash('error_msg', 'Organization name already exists');
        return res.redirect('/organizations/edit-profile');
      }
    }

    // Update basic information
    org.name = name;
    org.intro = intro;

    // Handle password change if requested
    if (newPassword && newPassword.trim() !== '') {
      // Verify current password
      if (!currentPassword) {
        req.flash('error_msg', 'Current password is required to change password');
        return res.redirect('/organizations/edit-profile');
      }

      // Import Helpers for password validation
      const { Helpers } = await import('../utils/helpers.js');
      
      // Verify current password
      const isValidCurrentPassword = await Helpers.verifyPassword(currentPassword, org.password);
      if (!isValidCurrentPassword) {
        req.flash('error_msg', 'Current password is incorrect');
        return res.redirect('/organizations/edit-profile');
      }

      // Validate new password
      const passwordErrors = Helpers.validatePassword(newPassword);
      if (passwordErrors.length > 0) {
        req.flash('error_msg', 'Password validation failed: ' + passwordErrors.join(', '));
        return res.redirect('/organizations/edit-profile');
      }

      // Check password confirmation
      if (newPassword !== confirmPassword) {
        req.flash('error_msg', 'New passwords do not match');
        return res.redirect('/organizations/edit-profile');
      }

      // Hash and update password
      org.password = await Helpers.hashPassword(newPassword);
    }

    // Save changes
    await org.save();
    
    req.flash('success_msg', 'Profile updated successfully');
    res.redirect('/dashboard');
    
  } catch (err) {
    console.error('Error updating organization profile:', err);
    req.flash('error_msg', 'Something went wrong while updating profile');
    res.redirect('/organizations/edit-profile');
  }
});



// Manage a volunteer in a work (GET/POST)
router.get('/:oid/work/:wid/volunteer/:vid', async (req, res) => {
  const org = await Organization.findOne({ oid: req.params.oid });
  const work = await Work.findOne({ wid: req.params.wid });
  const volunteer = await Volunteer.findOne({ vid: req.params.vid });
  const Record = (await import('../models/Record.js')).default;
  const record = await Record.findOne({ wid: work.wid, vid: volunteer.vid });
  res.render('manageVolunteer', { org, work, volunteer, record, error: null, success: null });
});
router.post('/:oid/work/:wid/volunteer/:vid', async (req, res) => {
  const org = await Organization.findOne({ oid: req.params.oid });
  const work = await Work.findOne({ wid: req.params.wid });
  const volunteer = await Volunteer.findOne({ vid: req.params.vid });
  const Record = (await import('../models/Record.js')).default;
  const record = await Record.findOne({ wid: work.wid, vid: volunteer.vid });
  const { action, duration, reason } = req.body;
  let error = null, success = null;
  if (action === 'remove') {
    await record.deleteOne();
    success = 'Volunteer removed.';
  } else if (action === 'edit') {
    if (duration) record.duration = duration;
    await record.save();
    await volunteer.save();
    success = 'Volunteer info updated.';
  }
  // Optionally, log the reason somewhere or display it
  res.render('manageVolunteer', { org, work, volunteer, record, error, success, reason });
});

router.get('/search', protect, async (req, res) => {
  const keyword = req.query.search || '';

  if (!req.user || !req.user.oid) {
    return res.status(403).render('error', {
      title: 'Forbidden',
      message: 'You are not authorized to search volunteers.'
    });
  }

  const org = await Organization.findOne({ oid: req.user.oid });
  const works = await Work.find({ oid: org.oid });
  const worksById = Object.fromEntries(works.map(work => [work.wid, work]));

  const records = await Record.find({
    wid: { $in: works.map(w => w.wid) }
  }).populate('volunteer');

  const searchResults = await Record.find({
    $or: [
      { vid: { $regex: keyword, $options: 'i' } },
      { 'volunteer.name': { $regex: keyword, $options: 'i' } }
    ]
  }).populate('volunteer');

  res.render('orgProfileEdit', {
    org,
    works,
    worksById,
    records,
    user: req.user,
    searchResults
  });
});
router.get('/org', (req, res) => {
  res.render('forOrgLogin', { title: 'Organization Portal' });
});

router.get('/manage-volunteers', protect, async (req, res) => {

  try {
    const org = await Organization.findOne({ oid: req.user.oid });
    if (!org) {
      return res.status(404).render('error', {
        title: 'Organization Not Found',
        message: 'No such organization.'
      });
    }
    
    const works = await Work.find({ oid: org.oid });
    const records = await Record.find({ wid: { $in: works.map(w => w.wid) } }).populate('volunteer');

    res.render('manageVolByOrg', {
      org,
      works,
      records,
      user: req.user,
      error: null,
      success: null
    });
  } catch (err) {
    console.error('Error loading manage volunteers:', err);
    res.status(500).render('error', { title: 'Server Error', message: 'Something went wrong while loading volunteers.' });
  }
});

export default router; 