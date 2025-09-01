import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { isAdminMiddleware } from '../middleware/isAdmin.js';
import { AdminController } from '../controllers/adminController.js';

const router = express.Router();

// Admin dashboard
router.get('/manage', protect,isAdminMiddleware, AdminController.getDashboard);

// Approvals
router.post('/organizations/approve/:oid', protect, isAdminMiddleware, AdminController.approveOrganization);
router.post('/organizations/reject/:oid', protect, isAdminMiddleware, AdminController.rejectOrganization);
router.post('/works/approve/:wid', protect, isAdminMiddleware, AdminController.approveWork);
router.post('/works/reject/:wid', protect, isAdminMiddleware, AdminController.rejectWork);

// Edit volunteer
router.get('/volunteers/edit/:vid', protect, isAdminMiddleware, AdminController.editVolunteerForm);

// Update volunteer
router.post('/volunteers/edit/:vid', protect, isAdminMiddleware, AdminController.updateVolunteer);

// Delete volunteer
router.post('/volunteers/delete/:vid', protect, isAdminMiddleware, AdminController.deleteVolunteer);

router.get('/volunteers', protect, isAdminMiddleware, AdminController.getVolunteers);

router.post('/volunteers/clear', isAdminMiddleware, AdminController.clearVolunteers);

router.post('/organizations/clear', isAdminMiddleware, AdminController.clearOrganizations);

// Edit organization
router.get('/organizations/edit/:oid', protect, isAdminMiddleware, AdminController.editOrganizationForm);

// Update organization
router.post('/organizations/edit/:oid', protect, isAdminMiddleware, AdminController.updateOrganization);

// Delete organization
router.post('/organizations/delete/:oid', protect, isAdminMiddleware, AdminController.deleteOrganization);

router.get('/organizations', protect, isAdminMiddleware, AdminController.getOrganizations);

router.get('/all-data', protect, isAdminMiddleware, AdminController.getAllData);

// Delete specific record
router.post('/delete/:table/:id', protect, isAdminMiddleware, AdminController.deleteRecord);

// Clear specific table
router.post('/clear-table/:table', protect, isAdminMiddleware, AdminController.clearTable);

// Clear all data
router.post('/clear-all-data', protect, isAdminMiddleware, AdminController.clearAllData);

// Data Management
router.get('/data-management', protect, isAdminMiddleware, AdminController.getDataManagement);
router.post('/add-work', protect, isAdminMiddleware, AdminController.addWork);
router.post('/add-record', protect, isAdminMiddleware, AdminController.addRecord);
router.post('/add-comment', protect, isAdminMiddleware, AdminController.addComment);
router.post('/register-volunteer', protect, isAdminMiddleware, AdminController.registerVolunteer);
router.post('/register-organization', protect, isAdminMiddleware, AdminController.registerOrganization);
router.post('/add-chat', protect, isAdminMiddleware, AdminController.addChat);

export default router;