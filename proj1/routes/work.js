import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { WorkController } from '../controllers/workController.js';
import Work from '../models/Work.js';
import Record from '../models/Record.js';
import Volunteer from '../models/Volunteer.js';
import Comment from '../models/Comment.js';
import Organization from '../models/Organization.js';
import he from 'he'; // For HTML entity decoding

const router = express.Router();

// Show create work form (organization only)
router.get('/create',protect, WorkController.showCreateForm);

// Handle create work POST
router.post('/create', protect,WorkController.createWork);
// Show work creation success/info page
router.get('/success/:wid', protect, WorkController.showWorkSuccess);

// Edit work (GET/POST)
router.get('/edit/:wid', protect, WorkController.showEditForm);
router.post('/edit/:wid', protect, WorkController.updateWork);
    // Delete work
router.post('/delete/:wid', protect, WorkController.deleteWork);

router.get('/list', protect, async (req, res) => {
  try {
    const {
      search,
      types,
      status,
      maxDuration,
      fromDate,
      toDate,
      venue,
      skills
    } = req.query;

    const knownTypesArr = [
      "🌱 Environmental", "🏥 Medical", "📚 Education", "🍽️ Food bank",
      "🏠 Housing and shelter", "🧓 Elder care", "🧠 Mental health",
      "🎨 Arts and culture", "🏃‍♀️ Sports and recreation", "📞 Helpline",
      "🌎 International", "💼 Professional skill", "🎉 Event",
      "🐶 Animal care", "🧴 Hygiene and health outreach"
    ];

    const andClauses = [
      { $or: [{ isApproved: true }] }
    ];

    // Search filter
    if (search?.trim()) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      andClauses.push({
        $or: [
          { name: { $regex: escapedSearch, $options: 'i' } },
          { detail: { $regex: escapedSearch, $options: 'i' } },
          { venue: { $regex: escapedSearch, $options: 'i' } }
        ]
      });
    }

    // Type filter
    if (types) {
      const typeArray = types.split(',').map(t => t.trim()).filter(Boolean);
      const includesOthers = typeArray.includes('Others');
      const selectedRealTypes = typeArray.filter(t => t !== 'Others');
      const typeConditions = [];

      if (selectedRealTypes.length) {
        typeConditions.push({ type: { $in: selectedRealTypes } });
      }

      if (includesOthers) {
        typeConditions.push({ type: { $nin: knownTypesArr } });
      }

      if (typeConditions.length) {
        andClauses.push({ $or: typeConditions });
      }
    }

    // Duration filter
    const maxH = parseFloat(maxDuration);
    if (!isNaN(maxH)) {
      andClauses.push({ duration: { $lte: maxH } });
    }

    // Date range filter
    if (fromDate || toDate) {
      const range = {};
      if (fromDate) range.$gte = new Date(fromDate);
      if (toDate) range.$lte = new Date(toDate);
      andClauses.push({ date: range });
    }

    // Venue filter
    if (venue?.trim()) {
      andClauses.push({ venue: { $regex: venue, $options: 'i' } });
    }

    // Skills filter
    if (skills) {
      const skillArr = skills.split(',').map(s => s.trim()).filter(Boolean);
      if (skillArr.length) {
        andClauses.push({ requiredTraits: { $in: skillArr } });
      }
    }

    // Status filter
    if (status?.trim()) {
      andClauses.push({ status });
    }

    const query = andClauses.length ? { $and: andClauses } : {};

    console.log("Final query:", JSON.stringify(query, null, 2));

    let works = await Work.find(query).lean();
    console.log("Works found:", works.length);

    // Fallback if no results
    if (works.length === 0) {
      console.log("No results, fetching fallback works...");
    }

    // Map organization names
    const orgOids = [...new Set(works.map(w => w.oid))];
    const orgs = await Organization.find({ oid: { $in: orgOids } });
    const orgMap = Object.fromEntries(orgs.map(org => [String(org.oid), org.name]));

    const worksWithOrgNames = works.map(work => ({
      ...work,
      organizationName: orgMap[String(work.oid)] || work.oid
    }));

    // Work types with counts
    const allApprovedWorks = await Work.find({
      $or: [{ isApproved: true }, { isApproved: { $exists: false } }]
    });

    const typeCounts = {};
    let othersCount = 0;

    allApprovedWorks.forEach(work => {
      const typesField = Array.isArray(work.type)
        ? work.type
        : (typeof work.type === 'string' ? [work.type] : []);

      typesField.forEach(t => {
        if (knownTypesArr.includes(t)) {
          typeCounts[t] = (typeCounts[t] || 0) + 1;
        } else {
          othersCount += 1;
        }
      });
    });

    const workTypes = Object.entries(typeCounts).map(([type, count]) => ({ type, count }));
    if (othersCount > 0) workTypes.push({ type: 'Others', count: othersCount });
    workTypes.sort((a, b) => a.type.localeCompare(b.type));

    res.render('workList', {
      title: 'Search Works',
      works: worksWithOrgNames,
      workTypes,
      selectedTypes: types ? types.split(',').filter(Boolean) : [],
      search: search || '',
      status: status || '',
      maxDuration: isNaN(maxH) ? '' : maxH,
      fromDate: fromDate || '',
      toDate: toDate || '',
      venue: venue || '',
      skills: skills || '',
      error: null
    });
  } catch (err) {
    console.error("Error in /list route:", err);
    res.render('workList', {
      title: 'Search Works',
      works: [],
      workTypes: [],
      selectedTypes: [],
      search: '',
      status: '',
      maxDuration: '',
      error: 'Server error: ' + err.message
    });
  }
});



// Handle join work POST
router.post('/join', protect, WorkController.joinWork);

// Approve/reject join requests (organization only)
router.post('/approve/:wid/:vid', protect, WorkController.approveJoin);
router.post('/reject/:wid/:vid', protect, WorkController.rejectJoin);

// Cancel work (volunteer leaves work)
router.post('/cancel/:wid', protect, WorkController.cancelWork);
  
// End work (set status to 'ended' and isend to true)
router.post('/end/:wid', protect, async (req, res) => {
  try {
    const { wid } = req.params;
    const work = await Work.findOne({ wid });
    if (!work) return res.render('error', { title: 'Work Not Found', message: req.params + work + ' not found.' });
    if (work.status === 'ended') return res.render('error', { title: 'Work Already Ended', message: 'Work already ended.' });
    work.status = 'ended';
    work.isend = true;
    await work.save();
    res.redirect('/dashboard');
  } catch (err) {
    res.render('error', { title: 'Error', message: 'Server error: ' + err.message });
  }
});

// Get works joined by a volunteer (protected)
router.get('/my-works', protect, async (req, res) => {
  try {
    const vid = req.user.vid;
    const records = await Record.find({ vid });
    const workIds = records.map(record => record.wid);
    const works = await Work.find({ wid: { $in: workIds } });
    res.render('myWorks', { title: 'My Joined Work', works });
  } catch (err) {
    res.status(500).send('Server error');
  }
});

router.get('/comment/works', WorkController.listEligibleWorks);
router.get('/comment/works/:wid/comment', WorkController.commentWorkForm);
router.post('/comment/works/:wid/comment', WorkController.submitComment);

// Volunteer sends message to organization

router.get('/detail/:wid',protect, WorkController.getWorkDetail);

router.post('/record/edit', protect, WorkController.editRecord);
router.post('/record/remove', protect, WorkController.removeRecord);

// Show pending volunteers for a specific work (organization only)
router.get('/:wid/pending-volunteers', protect, async (req, res) => {
  try {
    const { wid } = req.params;

    const work = await Work.findOne({ wid }).populate({
      path: 'oid',
      model: 'Organization',
      localField: 'oid',
      foreignField: 'oid',
      justOne: true
    });

    // Fetch records by status
    const [pendingRecords, approvedRecords, rejectedRecords] = await Promise.all([
      Record.find({ wid, status: 'pending' }),
      Record.find({ wid, status: 'approved' }),
      Record.find({ wid, status: 'rejected' })
    ]);

    // Extract volunteer IDs
    const pendingIds = pendingRecords.map(r => r.vid);
    const approvedIds = approvedRecords.map(r => r.vid);
    const rejectedIds = rejectedRecords.map(r => r.vid);

    // Fetch volunteers by ID
    const [pendingVolunteers, approvedVolunteers, rejectedVolunteers] = await Promise.all([
      Volunteer.find({ vid: { $in: pendingIds } }),
      Volunteer.find({ vid: { $in: approvedIds } }),
      Volunteer.find({ vid: { $in: rejectedIds } })
    ]);

    res.render('pendingVolunteers', {
      title: 'Manage Volunteers',
      work,
      pendingVolunteers,
      approvedVolunteers,
      rejectedVolunteers,
      he,
    });

  } catch (err) {
    res.render('error', { title: 'Error', message: 'Server error: ' + err.message });
  }
});





export default router;