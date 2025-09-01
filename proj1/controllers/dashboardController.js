import jwt from 'jsonwebtoken';
import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Work from '../models/Work.js';
import Comment from '../models/Comment.js';
import Admin from '../models/admin.js';
import Record from '../models/Record.js';
import he from 'he';

export class DashboardController {
  static async getDashboardData(req, res) {
    try {
      const token = req.cookies.token;
      if (!token) return res.redirect('/login');

      let user, role;
      let volunteerWorks = [], orgWorks = [], allWorks = [], finishedWorks = [];
      let endedWorks = [], recommendedWorks = [], pendingVolunteerWorks = [], pendingVolunteers=[];
      let admin = null, workDurations = {}, comments = [];
      let activeWorks = [], applyingVolunteers = [];

      try {
        const decoded = jwt.verify(token, 'jwt_secret');

        if (decoded.role === 'admin') {
          admin = await Admin.findOne({ aid: decoded.aid });
          if (!admin) return res.redirect('/login');
          return res.redirect('/admin/manage');
        } else if (decoded.role === 'volunteer') {
          const volunteerData = await DashboardController.getVolunteerDashboardData(decoded.vid);
          user = volunteerData.user;
          role = 'volunteer';
          allWorks = volunteerData.allWorks;
          volunteerWorks = volunteerData.volunteerWorks;
          finishedWorks = volunteerData.finishedWorks;
          pendingVolunteerWorks = volunteerData.pendingVolunteerWorks;
          recommendedWorks = volunteerData.recommendedWorks;
          workDurations = volunteerData.workDurations;
          comments = volunteerData.comments;
        } else if (decoded.role === 'organization') {
          const orgData = await DashboardController.getOrganizationDashboardData(decoded.oid);
          user = orgData.user;
          role = 'organization';
          orgWorks = orgData.orgWorks;
          endedWorks = orgData.endedWorks;
          recommendedWorks = orgData.recommendedWorks;
          activeWorks = orgData.activeWorks;
          applyingVolunteers = orgData.applyingVolunteers;
        }
      } catch (e) {
        return res.render('error', { message: e, error: {} });
      }

      const totalDuration = await DashboardController.getVolunteerTotalDuration(user?.vid, user);
      const message = req.session.message;
      req.session.message = null;

      res.render('dashboard', {
        title: 'Dashboard',
        user,
        role,
        admin,
        allWorks,
        volunteerWorks,
        pendingVolunteerWorks,
        pendingVolunteers,
        orgWorks,
        finishedWorks,
        endedWorks,
        recommendedWorks,
        activeWorks,
        applyingVolunteers,
        totalDuration,
        workDurations,
        comments,
        error: null,
        success: null,
        message: message || null,
        he
      });
    } catch (err) {
      res.status(500).render('error', {
        message: 'Something went wrong! ' + err,
        error: {}
      });
    }
  }

  static async getVolunteerDashboardData(vid) {
    const user = await Volunteer.findOne({ vid });
    const allWorks = await Work.find({ status: 'open', $or: [{ isApproved: true }, { isApproved: { $exists: false } }] });
    const approvedRecords = await Record.find({ vid, status: 'approved' });
    const pendingRecords = await Record.find({ vid, status: 'pending' });
     
    const workIdsApproved = approvedRecords.map(r => r.wid);
    const workIdsPending = pendingRecords.map(r => r.wid);

    const volunteerWorks = await Work.find({ wid: { $in: workIdsApproved }, status: 'open' });
    const finishedWorks = await Work.find({ wid: { $in: workIdsApproved }, status: 'ended'});
    const pendingVolunteerWorks = await Work.find({ wid: { $in: workIdsPending }, status: { $ne: 'ended' } });

    const joinedIds = [...workIdsApproved, ...workIdsPending];
    const recommendedWorks = await DashboardController.getVolunteerRecommendedWorks(user, joinedIds);

    const workDurations = {};
    approvedRecords.forEach(r => {
      workDurations[r.wid] = r.duration || 0;
    });

    const comments = await Comment.find({ vid });

    return {
      user,
      allWorks,
      volunteerWorks,
      pendingVolunteerWorks,
      finishedWorks,
      recommendedWorks,
      workDurations,
      comments
    };
  }

  static async getOrganizationDashboardData(oid) {
    const user = await Organization.findOne({ oid });

    const orgWorksOpen = await Work.find({ oid, status: 'open' });
    const endedWorks = await Work.find({ oid, status: 'ended', isend: true });

    const orgWorksWithVolunteers = await Promise.all(orgWorksOpen.map(async (work) => {
      const approvedRecs = await Record.find({ wid: work.wid, status: 'approved' });
      const pendingRecs = await Record.find({ wid: work.wid, status: 'pending' });

      const approvedVolunteerIds = approvedRecs.map(r => r.vid);
      const pendingVolunteerIds = pendingRecs.map(r => r.vid);

      const approvedVolunteers = await Volunteer.find({ vid: { $in: approvedVolunteerIds } });
      const pendingVolunteers = await Volunteer.find({ vid: { $in: pendingVolunteerIds } });

      return {
        ...work.toObject(),
        volunteers: approvedVolunteers.map(v => ({
          vid: v.vid,
          name: v.name,
          duration: work.duration || 0
        })),
        pendingVolunteers
      };
    }));

    const endedWorksWithVolunteers = await Promise.all(endedWorks.map(async (work) => {
      const approvedRecs = await Record.find({ wid: work.wid, status: 'approved' });
      const approvedVolunteerIds = approvedRecs.map(r => r.vid);
      const volunteers = await Volunteer.find({ vid: { $in: approvedVolunteerIds } }).select('vid name');

      return {
        ...work.toObject(),
        volunteers: volunteers.map(v => ({
          vid: v.vid,
          name: v.name,
          duration: work.duration || 0
        }))
      };
    }));

    const recommendedWorks = await DashboardController.getOrganizationRecommendedWorks();

    const activeWorks = await Promise.all(orgWorksOpen.map(async (work) => {
      const allRecs = await Record.find({ wid: work.wid });
      const approvedCount = allRecs.filter(r => r.status === 'approved').length;
      const requiredCount = Number(work.groupSize || 10);
      const fillRate = requiredCount > 0 ? Math.round((approvedCount / requiredCount) * 100) : 0;

      return {
        wid: work.wid,
        name: work.name,
        imageUrl: work.imageUrl || '/images/img-voluntrProj_beachCleanUp.png',
        fillRate,
        volunteerCount: approvedCount,
        requiredCount
      };
    }));

    // ✅ NEW: Include wid with each applying volunteer
    const pendingRecords = await Record.find({
      wid: { $in: orgWorksOpen.map(w => w.wid) },
      status: 'pending'
    }).lean();

    const pendingVids = pendingRecords.map(r => r.vid);
    const volunteers = await Volunteer.find({ vid: { $in: pendingVids } }).select('vid name photo').lean();

    const applyingVolunteers = pendingRecords.map(record => {
      const volunteer = volunteers.find(v => v.vid === record.vid);
      return {
        ...volunteer,
        wid: record.wid
      };
    });

    return {
      user,
      orgWorks: orgWorksWithVolunteers,
      endedWorks: endedWorksWithVolunteers,
      recommendedWorks,
      activeWorks,
      applyingVolunteers
    };
  }

  static async getVolunteerRecommendedWorks(user, joinedIds = [], page = 1, limit = 6) {
    const skip = (page - 1) * limit;

    const worksWithMatching = await Work.find({
      status: 'open',
      $or: [{ isApproved: true }, { isApproved: { $exists: false } }],
      wid: { $nin: joinedIds } // exclude works already joined
    })
      .lean(); // remove pagination here to allow sorting before slicing

    const orgIds = [...new Set(worksWithMatching.map(w => w.oid))];
    const organizations = await Organization.find({ oid: { $in: orgIds } });

    const orgMap = {};
    organizations.forEach(org => {
      orgMap[org.oid] = org.name;
    });

    const scoredWorks = worksWithMatching.map(work => {
      let matchScore = 0;
      let matchedTraits = [];
      let totalRequiredTraits = work.requiredTraits?.length || 0;

      if (user.traits && work.requiredTraits) {
        user.traits.forEach(volunteerTrait => {
          if (work.requiredTraits.includes(volunteerTrait)) {
            matchScore++;
            matchedTraits.push(volunteerTrait);
          }
        });
      }

      const matchPercentage = totalRequiredTraits > 0 ? (matchScore / totalRequiredTraits) * 100 : 0;

      return {
        ...work,
        organizationName: orgMap[work.oid] || work.oid,
        matchScore,
        matchPercentage,
        matchedTraits,
        totalRequiredTraits
      };
    });

    // Sort by matchScore descending
    scoredWorks.sort((a, b) => b.matchScore - a.matchScore);

    // Apply pagination after sorting
    const paginatedWorks = scoredWorks.slice(skip, skip + limit);

    return paginatedWorks;
  }



  static async getOrganizationRecommendedWorks() {
    const worksWithRatings = await Comment.aggregate([
      { $group: { _id: '$wid', averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
      { $sort: { averageRating: -1, reviewCount: -1 } },
      { $limit: 6 }
    ]);
    if (worksWithRatings.length === 0) return [];

    const workIds = worksWithRatings.map(w => w._id);
    const works = await Work.find({ wid: { $in: workIds }, status: 'open' });

    const orgIds = [...new Set(works.map(w => w.oid))];
    const organizations = await Organization.find({ oid: { $in: orgIds } });

    const orgMap = {};
    organizations.forEach(org => {
      orgMap[org.oid] = org.name;
    });

    return works.map(work => {
      const ratingData = worksWithRatings.find(r => r._id === work.wid);
      return {
        ...work.toObject(),
        averageRating: ratingData.averageRating,
        reviewCount: ratingData.reviewCount,
        organizationName: orgMap[work.oid] || 'Unknown Organization'
      };
    });
  }
  static async getVolunteerTotalDuration(vid, user) {
    if (!vid || !user) return 0;
    const approvedRecords = await Record.find({ vid, status: 'approved' });
    const workIds = approvedRecords.map(r => r.wid);
    if (workIds.length === 0) return 0;
    const works = await Work.find({ wid: { $in: workIds } }) || [];
    const totalDuration = works.reduce((sum, w) => sum + parseFloat(w.duration || 0), 0);
    return totalDuration;
  }

  static async loadMoreRecommendedWorks(req, res) {
    try {
      const token = req.cookies.token;
      if (!token) return res.status(401).json({ error: 'Unauthorized' });

      const decoded = jwt.verify(token, 'jwt_secret');
      if (decoded.role !== 'volunteer') {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = 6;
      
      const user = await Volunteer.findOne({ vid: decoded.vid });
      if (!user) return res.status(404).json({ error: 'User not found' });

      const approvedRecords = await Record.find({ vid: decoded.vid, status: 'approved' });
      const pendingRecords = await Record.find({ vid: decoded.vid, status: 'pending' });
      const joinedIds = [...approvedRecords.map(r => r.wid), ...pendingRecords.map(r => r.wid)];

      const works = await DashboardController.getVolunteerRecommendedWorks(user, joinedIds, page, limit);
      
      res.json({ works });
    } catch (err) {
      res.status(500).json({ error: 'Something went wrong' });
    }
  }

    static async getAllWorks(req, res) {
    try {
      const token = req.cookies.token;
      if (!token) return res.redirect('/login');
//  A lot of code is duplicated from getDashboardData, consider refactoring to avoid redundancy
      let user, role;
      let volunteerWorks = [], orgWorks = [], allWorks = [], finishedWorks = [];
      let endedWorks = [], recommendedWorks = [], pendingVolunteerWorks = [], pendingVolunteers=[];
      let admin = null, workDurations = {}, comments = [];
      let activeWorks = [], applyingVolunteers = [];

      try {
        const decoded = jwt.verify(token, 'jwt_secret');

        if (decoded.role === 'organization') {
          const orgData = await DashboardController.getOrganizationDashboardData(decoded.oid);
          user = orgData.user;
          role = 'organization';
          orgWorks = orgData.orgWorks;
          endedWorks = orgData.endedWorks;
          recommendedWorks = orgData.recommendedWorks;
          activeWorks = orgData.activeWorks;
          applyingVolunteers = orgData.applyingVolunteers;
        }
      } catch (e) {
        return res.render('error', { message: e, error: {} });
      }

      const totalDuration = await DashboardController.getVolunteerTotalDuration(user?.vid, user);
      const message = req.session.message;
      req.session.message = null;

      res.render('dashboardAllWorks', {
        title: 'All Projects',
        user,
        role,
        admin,
        volunteerWorks,
        pendingVolunteerWorks,
        pendingVolunteers,
        orgWorks,
        finishedWorks,
        endedWorks,
        recommendedWorks,
        activeWorks,
        applyingVolunteers,
        totalDuration,
        workDurations,
        comments,
        error: null,
        success: null,
        message: message || null,
        he
      });
    } catch (err) {
      res.status(500).render('error', {
        message: 'Something went wrong! ' + err,
        error: {}
      });
    }
  }

} 