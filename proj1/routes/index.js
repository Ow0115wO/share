import express from 'express';
import { IndexController } from '../controllers/indexController.js';
import { DashboardController } from '../controllers/dashboardController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

/* GET home page. */
router.get('/', protect, IndexController.getHomePage);
router.get('/register', IndexController.getRegisterPage);

router.get('/login', IndexController.getLoginPage)

// Load more recommended works for infinite scrolling
router.get('/dashboard/load-more-works', protect, DashboardController.loadMoreRecommendedWorks);

// Forget password GET
router.get('/forget-password', IndexController.getForgetPasswordPage);

// Forget password POST
router.post('/forget-password', IndexController.resetPassword);

router.get('/settings', protect, (req, res) => {
  res.render('settings', {
    title: 'Settings',
    user: req.user,
    role: req.role // ✅ this makes `role` available in EJS
  });
});

router.get('/recommended-works', async (req, res) => {
  try {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    const decoded = jwt.verify(token, 'jwt_secret');
    if (decoded.role !== 'volunteer') return res.status(403).json({ error: 'Forbidden' });

    const page = parseInt(req.query.page) || 1;

    const approvedRecords = await Record.find({ vid: decoded.vid, status: 'approved' });
    const pendingRecords = await Record.find({ vid: decoded.vid, status: 'pending' });
    const joinedIds = [
      ...approvedRecords.map(r => r.wid),
      ...pendingRecords.map(r => r.wid)
    ];

    const user = await Volunteer.findOne({ vid: decoded.vid });

    const works = await DashboardController.getVolunteerRecommendedWorks(user, joinedIds, page);

    res.json(works);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/privacy', (req, res) => {
  res.render('privacy');
});

router.get('/disclaimer', (req, res) => {
  res.render('disclaimer');
});

router.get('/dashboardAllWorks', protect, DashboardController.getAllWorks);

export default router;
