import Work from '../models/Work.js';
import Record from '../models/Record.js';
import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Comment from '../models/Comment.js';
import Chat from '../models/Chat.js';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import { render } from 'ejs';

export class WorkController {

  static async showCreateForm(req, res) {
    res.render('createWork', {
      title: 'Create Volunteer Work',
      user: req.user,
      role: req.role,
      token: req.cookies?.token || null, // ✅ Add this line
      error: null,
      success: null
    });
  }


  static async createWork(req, res) {
    try {
      const {
        name,
        type,
        typeOther,
        detail,
        venue,
        date,
        starttime,
        duration,
        require: requirement,
        requiredTraits,
        ageGroup,
        groupSize
      } = req.body;

      // Normalize types
      let types = Array.isArray(type) ? type : type ? [type] : [];
      if (typeOther?.trim()) {
        types.push(typeOther.trim());
      }

      // Normalize traits
      let traits = Array.isArray(requiredTraits) ? requiredTraits : requiredTraits ? [requiredTraits] : [];
      // Validate required fields
      if (!name || !date || !starttime || !duration || !ageGroup || !groupSize) {
        return res.render('createWork', {
          title: 'Create Volunteer Work',
          error: 'Required fields are missing.',
          success: null
        });
      }

      // ✅ Check if duration exceeds maximum allowed
      if (parseInt(duration) > 15) {
        return res.render('createWork', {
          title: 'Create Volunteer Work',
          error: 'Duration cannot exceed 15 hours.',
          success: null
        });
      }

      
      // Create work entry
      const wid = uuidv4();
      const work = new Work({
        wid,
        name,
        oid: req.user.oid,
        type: types,
        detail,
        venue,
        date,
        starttime,
        duration,
        require: requirement,
        requiredTraits: traits,
        ageGroup,
        groupSize: parseInt(groupSize),
        isApproved: false,
        status: 'open',
        isend: false
      });

      await work.save();

      res.render('workSuccess', {
        title: 'Work Submitted',
        work,
        message: 'Your work has been submitted and is pending admin approval.'
      });

    } catch (err) {
      console.error('Create work error:', err);
      res.render('createWork', {
        title: 'Create Volunteer Work',
        error: 'Server error: ' + err.message,
        success: null
      });
    }
  }


  static async showWorkSuccess(req, res) {
    try {
      const work = await Work.findOne({ wid: req.params.wid });
      if (!work) {
        return res.render('error', {
          title: 'Work Not Found',
          message: 'Work not found.',
          error: null
        });
      }
      res.render('workSuccess', {
        title: 'Work Success',
        work
      });
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async showEditForm(req, res) {
    try {
      console.log("Requested WID:", req.params.wid);
      const work = await Work.findOne({ wid: req.params.wid });
      console.log("Found work:", work);

      if (!work) {
        return res.render('error', {
          title: 'Access Denied',
          message: 'Work not found or not yours.',
          error: null
        });
      }

      res.render('editWork', {
        title: 'Edit Work',
        work, 
        error: null 
      });
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async updateWork(req, res) {
    try {
      const { 
        name, 
        type, 
        typeOther, 
        detail, 
        venue, 
        date, 
        starttime, 
        duration, 
        require: requirement, 
        requiredTraits 
      } = req.body;
      
      const work = await Work.findOne({ wid: req.params.wid });
      if (!work || work.oid !== req.user.oid) {
        return res.render('error', { 
          title: 'Access Denied',
          message: 'Work not found or not yours.',
          error: null
        });
      }
      
      let types = [];
      if (Array.isArray(type)) {
        types = type;
      } else if (type) {
        types = [type];
      }
      if (typeOther && typeOther.trim()) {
        types.push(typeOther.trim());
      }
      
      let traits = [];
      if (Array.isArray(requiredTraits)) {
        traits = requiredTraits;
      } else if (requiredTraits) {
        traits = [requiredTraits];
      }
      
      work.name = name;
      work.type = types;
      work.detail = detail;
      work.venue = venue;
      work.date = date;
      work.starttime = starttime;
      work.duration = duration;
      work.require = requirement;
      work.requiredTraits = traits;
      
      await work.save();
      res.redirect('/dashboard');
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async deleteWork(req, res) {
    try {
      const work = await Work.findOne({ wid: req.params.wid });
      if (!work || work.oid !== req.user.oid) {
        return res.render('error', { 
          title: 'Access Denied',
          message: 'Work not found or not yours.',
          error: work
        });
      }
      
      await Work.deleteOne({ wid: req.params.wid });
      await Record.deleteMany({ wid: req.params.wid });
      await Comment.deleteMany({ wid: req.params.wid });
      
      res.redirect('/dashboard');
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async joinWork(req, res) {
    try {
      const { wid } = req.body;
      if (!wid) {
        return res.render('error', {
          title: 'Invalid Request',
          message: 'Work ID is required.',
          error: null
        });
      }
      
      if (!req.user || !req.user.vid) {
        return res.render('error', {
          title: 'Access Denied',
          message: 'Only volunteers can join works.',
          error: null
        });
      }
      
      const work = await Work.findOne({ wid });
      if (!work || work.status !== 'open' || (typeof work.isApproved !== 'undefined' && work.isApproved !== true)) {
        return res.render('error', {
          title: 'Work Not Available',
          message: 'This work is not available for joining.',
          error: work
        });
      }

      const existingRecord = await Record.findOne({ wid, vid: req.user.vid });
      if (existingRecord) {
        return res.render('error', {
          title: 'Already Requested',
          message: 'You have already requested to join this work. Please wait for approval.',
          error: ''
        });
      }

      // Overlap check only against approved/pending open works
      const volunteerRecords = await Record.find({ vid: req.user.vid });
      const volunteerWorkIds = volunteerRecords.map(record => record.wid);
      const volunteerWorks = await Work.find({ wid: { $in: volunteerWorkIds } });
      const workStartTime = new Date(`${work.date.toISOString().split('T')[0]}T${work.starttime}`);
      const workDurationHours = parseFloat(work.duration || '0');
      const workEndTime = new Date(workStartTime.getTime() + workDurationHours * 60 * 60 * 1000);
      for (const existingWork of volunteerWorks) {
        if (existingWork.status === 'open') {
          const existingStartTime = new Date(`${existingWork.date.toISOString().split('T')[0]}T${existingWork.starttime}`);
          const existingDurationHours = parseFloat(existingWork.duration || '0');
          const existingEndTime = new Date(existingStartTime.getTime() + existingDurationHours * 60 * 60 * 1000);
          if (workStartTime < existingEndTime && workEndTime > existingStartTime) {
            req.flash('error_msg', `Time conflict with your existing work: ${existingWork.name} on ${existingWork.date.toISOString().split('T')[0]} from ${existingWork.starttime} for ${existingWork.duration} hours.`);
          }
        }
      }

      // Create a pending join request
      const record = new Record({ wid, vid: req.user.vid, status: 'pending' });
      await record.save();

      // Notify organization (via chat) for approval
      const org = await Organization.findOne({ oid: work.oid });
      if (org) {
        const chat = new Chat({
          fromId: req.user.vid,
          toId: org.oid,
          fromName: req.user.name,
          toName: org.name,
          message: `Join request pending for work: ${work.name}`,
          isRead: false
        });
        await chat.save();
      }

      return res.redirect('/dashboard');
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async approveJoin(req, res) {
    try {
      const { wid, vid } = req.params;

      // Verify work exists
      const work = await Work.findOne({ wid });
      if (!work) {
        return res.status(404).render('error', {
          title: 'Work Not Found',
          message: 'Work not found.'
        });
      }

      // Ensure this org owns the work
      if (String(work.oid) !== String(req.user?.oid)) {
        return res.status(403).render('error', {
          title: 'Forbidden',
          message: 'Not allowed to approve this request.'
        });
      }

      // Find join record
      const record = await Record.findOne({ wid, vid });
      if (!record) {
        return res.status(404).render('error', {
          title: 'Not Found',
          message: 'Join record not found.'
        });
      }

      // Approve
      record.status = 'approved';
      await record.save();

      // Notify volunteer via chat
      const volunteer = await Volunteer.findOne({ vid });
      if (volunteer) {
        const org = await Organization.findOne({ oid: work.oid });
        const chat = new Chat({
          fromId: work.oid,
          toId: volunteer.vid,
          fromName: org ? org.name : 'Organization',
          toName: volunteer.name,
          message: `Your application for work "${work.name}" has been approved.`,
          isRead: false
        });
        await chat.save();
      }
      return res.redirect('/dashboard');
    } catch (err) {
      return res.status(500).render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message
      });
    }
  }

  static async rejectJoin(req, res) {
    try {
      const { wid, vid } = req.params;

      const work = await Work.findOne({ wid });
      if (!work) {
        return res.status(404).render('error', {
          title: 'Work Not Found',
          message: 'Work not found.'
        });
      }

      if (String(work.oid) !== String(req.user?.oid)) {
        return res.status(403).render('error', {
          title: 'Forbidden',
          message: 'Not allowed to reject this request.'
        });
      }

      const record = await Record.findOne({ wid, vid });
      if (!record) {
        return res.status(404).render('error', {
          title: 'Not Found',
          message: 'Join record not found.'
        });
      }

      record.status = 'rejected';
      await record.save();

      // Notify volunteer via chat
      const volunteer = await Volunteer.findOne({ vid });
      if (volunteer) {
        const org = await Organization.findOne({ oid: work.oid });
        const chat = new Chat({
          fromId: work.oid,
          toId: volunteer.vid,
          fromName: org ? org.name : 'Organization',
          toName: volunteer.name,
          message: `Your application for work "${work.name}" has been rejected.`,
          isRead: false
        });
        await chat.save();
      }

      return res.redirect('/dashboard');
    } catch (err) {
      return res.status(500).render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message
      });
    }
  }


  static async cancelWork(req, res) {
    try {
      const { wid } = req.params;
      
      if (!req.user || !req.user.vid) {
        return res.render('error', {
          title: 'Access Denied',
          message: 'Only volunteers can cancel works.',
          error: null
        });
      }
      
      const work = await Work.findOne({ wid });
      if (!work) {
        return res.render('error', {
          title: 'Work Not Found',
          message: 'Work not found.',
          error: null
        });
      }
      
      if (work.status !== 'open') {
        return res.render('error', {
          title: 'Cannot Cancel',
          message: 'Cannot cancel work that is not open.',
          error: null
        });
      }
      
      const record = await Record.findOne({ wid, vid: req.user.vid });
      if (!record) {
        return res.render('error', {
          title: 'Not Joined',
          message: 'You have not joined this work.',
          error: null
        });
      }
      
      await Record.deleteOne({ wid, vid: req.user.vid });
      
      res.redirect('/dashboard');
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async endWork(req, res) {
    try {
      const { wid } = req.body;
      const work = await Work.findOne({ wid });
      
      if (!work || work.oid !== req.user.oid) {
        return res.render('error', { 
          title: 'Work Not Found', 
          message: 'Work not found or not yours.',
          error: null
        });
      }
      
      if (work.status === 'ended') {
        return res.render('error', { 
          title: 'Work Already Ended', 
          message: 'Work already ended.',
          error: null
        });
      }
      
      work.status = 'ended';
      work.isend = true;
      await work.save();
      
      const records = await Record.find({ wid });
      for (const record of records) {
        const volunteer = await Volunteer.findOne({ vid: record.vid });
        if (volunteer) {
          await volunteer.save();
        }
      }
      
      res.redirect('/dashboard');
    } catch (err) {
      res.render('error', { 
        title: 'Error', 
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async getVolunteerWorks(req, res) {
    try {
      if (!req.user || !req.user.vid) {
        return res.render('error', {
          title: 'Access Denied',
          message: 'Access denied.'
        });
      }
      
      const records = await Record.find({ vid: req.user.vid });
      const workIds = records.map(r => r.wid);
      const works = await Work.find({ wid: { $in: workIds } });
      
      res.json(works);
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async getWorkList(req, res) {
    try {
      const { search, type, status } = req.query;
      let filter = {};
      
      if (search) {
        filter.$or = [
          { name: { $regex: search, $options: 'i' } },
          { detail: { $regex: search, $options: 'i' } },
          { venue: { $regex: search, $options: 'i' } }
        ];
      }
      
      if (type) {
        filter.type = { $in: [type] };
      }
      
      if (status) {
        filter.status = status;
      }
      
      const works = await Work.find(filter).sort({ date: -1 });
      
      const orgIds = [...new Set(works.map(w => w.oid))];
      const organizations = await Organization.find({ oid: { $in: orgIds } });
      const orgMap = {};
      organizations.forEach(org => {
        orgMap[org.oid] = org.name;
      });
      
      const worksWithOrgNames = works.map(work => ({
        ...work.toObject(),
        organizationName: orgMap[work.oid] || work.oid
      }));
      
      res.render('workList', {
        title: 'Work List',
        works: worksWithOrgNames,
        search: req.query.search || '',
        type: req.query.type || '',
        status: req.query.status || '',
        error: null
      });
    } catch (err) {
      res.render('workList', {
        title: 'Work List',
        works: [],
        search: '',
        type: '',
        status: '',
        error: 'Server error: ' + err.message
      });
    }
  }

  static async getWorkDetail(req, res) {
    try {
      const work = await Work.findOne({ wid: req.params.wid });
      if (!work) {
        return res.render('error', {
          title: 'Work Not Found',
          message: 'Work not found.',
          error: null
        });
      }
      
      const organization = await Organization.findOne({ oid: work.oid });
      const records = await Record.find({ wid: work.wid });
      const volunteerIds = records.map(r => r.vid);
      const volunteers = await Volunteer.find({ vid: { $in: volunteerIds } });
      
      // Determine user role from JWT token
      let role;
      let currentVid = null;
      try {
        const token = req.cookies.token;
        if (token) {
          const decoded = jwt.verify(token, 'jwt_secret');
          role = decoded.role;
          currentVid = decoded.vid || null;
        }
      } catch (e) {
        role = null;
      }
      
      const hasJoined = currentVid ? records.some(r => r.vid === currentVid) : false;
      
      // Get referrer for back navigation
      const referrer = req.query.referrer || 'workList';
      
      res.render('myworkDetail', {
        title: work.name,
        work,
        organization,
        volunteers,
        role,
        hasJoined,
        referrer,
        error: null
      });
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }



  // 1️⃣ List only ended works the user joined AND hasn’t commented on
  static async listEligibleWorks(req, res) {
    try {
      if (!req.user || !req.user.vid) {
        return res.redirect('/login');
      }

      // Get IDs of works the user already commented on
      const commentedWorkIds = await Comment.find({ vid: req.user.vid })
        .distinct('wid');

      // Find ended works the user has joined
      const joinedWorkIds = await Record.find({ vid: req.user.vid })
        .distinct('wid');

      // Filter: must be joined, ended, and not commented
      const works = await Work.find({
        wid: { $in: joinedWorkIds, $nin: commentedWorkIds },
        status: 'ended',
        isend: true
      }).lean();

      res.render('worksToComment', { works });
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  // 2️⃣ Show the comment form only if still eligible
  static async commentWorkForm(req, res) {
    try {
      const wid = req.params.wid;

      if (!req.user || !req.user.vid) {
        return res.redirect('/login');
      }

      const work = await Work.findOne({
        wid,
        status: 'ended',
        isend: true
      });

      if (!work) {
        return res.render('error', { 
          title: 'Work Not Found', 
          message: 'Work not found or not ended.',
          error: null
        });
      }

      // Has the user joined?
      const record = await Record.findOne({ wid, vid: req.user.vid });
      if (!record) {
        return res.render('error', { 
          title: 'Not Joined', 
          message: 'You did not join this work.',
          error: null
        });
      }

      // Has the user already commented?
      const comment = await Comment.findOne({ wid, vid: req.user.vid });
      if (comment) {
        // Redirect or show message rather than error if preferred
        return res.redirect('/comment/works');
      }

      res.render('commentWork', { work, comment: null, error: null, success: null });

    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async submitComment(req, res) {
    try {
      const work = await Work.findOne({ wid: req.params.wid, status: 'ended', isend: true });
      if (!work) {
        return res.render('error', { 
          title: 'Work Not Found', 
          message: 'Work not found or not ended.',
          error: null
        });
      }

      if (!req.user || !req.user.vid) {
        return res.redirect('/login');
      }

      const record = await Record.findOne({ wid: work.wid, vid: req.user.vid });
      if (!record) {
        return res.render('error', { 
          title: 'Not Joined', 
          message: 'You did not join this work.',
          error: null
        });
      }

      let { rating, comment } = req.body;
      rating = parseInt(rating);

      if (!rating || rating < 1 || rating > 5) {
        return res.render('commentWork', { 
          work, 
          comment: null, 
          error: 'Rating must be between 1 and 5.', 
          success: null
        });
      }

      let review = await Comment.findOne({ wid: work.wid, vid: req.user.vid });
      if (!review) {
        review = new Comment({ oid: work.oid, wid: work.wid, vid: req.user.vid });
      }

      review.rating = rating;
      review.comment = comment;
      await review.save();

      res.render('commentWork', { 
        work, 
        comment: review, 
        error: null, 
        success: 'Review submitted successfully!' 
      });
      res.redirect('/dashboard');
    } catch (err) {
      res.render('error', {
        title: 'Error',
        message: 'Server error: ' + err.message,
        error: null
      });
    }
  }

  static async editRecord(req, res) {
    try {
      const { rid, duration, reason } = req.body;
      const record = await Record.findById(rid);
      
      if (!record) {
        return res.status(404).render('error', {
          title: 'Record Not Found',
          message: 'No record found to edit.',
          error: null
        });
      }

      record.duration = duration;
      await record.save();

      res.redirect('/work/edit');
    } catch (err) {
      res.status(500).render('error', {
        title: 'Server Error',
        message: 'Failed to update record.',
        error: null
      });
    }
  }

  static async removeRecord(req, res) {
    try {
      const { wid, vid } = req.body;
      
      if (!wid || !vid) {
        return res.status(400).json({ message: 'Work ID and Volunteer ID are required.' });
      }
      
      const record = await Record.findOne({ wid, vid });
      if (!record) {
        return res.status(404).json({ message: 'Record not found.' });
      }
      
      await record.deleteOne();
      res.json({ success: true, message: 'Record removed successfully.' });
    } catch (err) {
      res.status(500).json({ message: 'Server error: ' + err.message });
    }
  }
} 