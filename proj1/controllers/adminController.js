import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Work from '../models/Work.js';
import Record from '../models/Record.js';
import Comment from '../models/Comment.js';
import Admin from '../models/admin.js';
import Chat from '../models/Chat.js';
import { Helpers } from '../utils/helpers.js';
import { v4 as uuidv4 } from 'uuid';
import { render } from 'ejs';

export class AdminController {
  static async getDashboard(req, res) {
    try {
      const [volunteerCount, organizationCount, workCount, recordCount] = await Promise.all([
        Volunteer.countDocuments(),
        Organization.countDocuments(),
        Work.countDocuments(),
        Record.countDocuments()
      ]);

      // Analytics: monthly signups and works for last 6 months
      const since = new Date();
      since.setMonth(since.getMonth() - 5);

      const volunteerByMonth = await Volunteer.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]);
      const workByMonth = await Work.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]);

      const activeWorks = await Work.find({ status: 'open' }).sort({ date: 1 });

      const endedWorks = await Work.countDocuments({ status: 'ended' });
      const pendingApprovals = await Work.countDocuments({ isApproved: false });
      
      const pendingOrganizations = await Organization.find({ isApproved: false });
      const pendingWorks = await Work.find({ isApproved: false });
      res.render('adminDashboard', {
        title: 'Admin Dashboard',
        admin: req.admin,
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        stats: {
          volunteers: volunteerCount,
          organizations: organizationCount,
          works: workCount,
          records: recordCount,
          activeWorks,
          endedWorks,
          pendingApprovals
        },
        pendingOrganizations,
        pendingWorks,
        charts: {
          volunteerByMonth,
          workByMonth
        }
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching dashboard data',
        error: err
      });
    }
    }

  static async getVolunteers(req, res) {
    try {
      const volunteers = await Volunteer.find().sort({ name: 1 });
      res.render('manageVolunteers', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'Manage Volunteers',
        admin: req.admin,
        volunteers
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching volunteers',
        error: err
      });
    }
  }

  static async editVolunteerForm(req, res) {
    try {
      const volunteer = await Volunteer.findOne({ vid: req.params.vid });
      if (!volunteer) {
        return res.status(404).send('Volunteer not found');
      }
      res.render('editVolunteer', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'Edit Volunteer',
        admin: req.admin,
        volunteer
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching volunteer data',
        error: err
      });
    }
  }

  static async updateVolunteer(req, res) {
    try {
      const { name, email, intro, traits, rank } = req.body;
      const volunteer = await Volunteer.findOne({ vid: req.params.vid });
      
      if (!volunteer) {
        return res.status(404).send('Volunteer not found');
      }
      
      // Check if email is already taken by another volunteer
      if (email !== volunteer.email) {
        const existingVolunteer = await Volunteer.findOne({ email });
        if (existingVolunteer) {
          req.flash('error_msg', 'Email already exists');
          return res.redirect(`/admin/volunteers/edit/${req.params.vid}`);
        }
      }
      
      // Check if name is already taken by another volunteer
      if (name !== volunteer.name) {
        const existingVolunteer = await Volunteer.findOne({ name });
        if (existingVolunteer) {
          req.flash('error_msg', 'Name already exists');
          return res.redirect(`/admin/volunteers/edit/${req.params.vid}`);
        }
      }
      
      // Update volunteer
      volunteer.name = name;
      volunteer.email = email;
      volunteer.intro = intro;
      volunteer.traits = Array.isArray(traits) ? traits : [];
      volunteer.rank = rank || 0;
      
      await volunteer.save();
      req.flash('success_msg', 'Volunteer updated successfully');
      res.redirect('/admin/volunteers');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect(`/admin/volunteers/edit/${req.params.vid}`);
    }
  }

  static async deleteVolunteer(req, res) {
    try {
      const volunteer = await Volunteer.findOne({ vid: req.params.vid });
      if (!volunteer) {
        return res.status(404).send('Volunteer not found');
      }
      
      await volunteer.deleteOne();
      req.flash('success_msg', 'Volunteer deleted successfully');
      res.redirect('/admin/volunteers');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/volunteers');
    }
  }

  static async clearVolunteers(req, res) {
    try {
      await Volunteer.deleteMany({});
      req.flash('success_msg', 'All volunteers cleared');
      res.redirect('/admin/volunteers');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/volunteers');
    }
  }

  static async getOrganizations(req, res) {
    try {
      const organizations = await Organization.find().sort({ name: 1 });
      res.render('manageOrganizations', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'Manage Organizations',
        admin: req.admin,
        organizations
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching organizations',
        error: err
      });
    }
  }

  static async editOrganizationForm(req, res) {
    try {
      const organization = await Organization.findOne({ oid: req.params.oid });
      if (!organization) {
        return res.status(404).send('Organization not found');
      }
      res.render('editOrganization', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'Edit Organization',
        admin: req.admin,
        organization
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching organization data',
        error: err
      });
    }
  }

  static async updateOrganization(req, res) {
    try {
      const { name, intro, password } = req.body;
      const organization = await Organization.findOne({ oid: req.params.oid });
      
      if (!organization) {
        return res.status(404).send('Organization not found');
      }
      
      // Check if name is already taken by another organization
      if (name !== organization.name) {
        const existingOrganization = await Organization.findOne({ name });
        if (existingOrganization) {
          req.flash('error_msg', 'Name already exists');
          return res.redirect(`/admin/organizations/edit/${req.params.oid}`);
        }
      }
      
      // Update organization
      organization.name = name;
      organization.intro = intro;
      
      // Update password if provided
      if (password && password.trim() !== '') {
        const passwordErrors = Helpers.validatePassword(password);
        if (passwordErrors.length > 0) {
          req.flash('error_msg', 'Password validation failed: ' + passwordErrors.join(', '));
          return res.redirect(`/admin/organizations/edit/${req.params.oid}`);
        }
        organization.password = await Helpers.hashPassword(password);
      }
      
      await organization.save();
      req.flash('success_msg', 'Organization updated successfully');
      res.redirect('/admin/organizations');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect(`/admin/organizations/edit/${req.params.oid}`);
    }
  }

  static async deleteOrganization(req, res) {
    try {
      const organization = await Organization.findOne({ oid: req.params.oid });
      if (!organization) {
        return res.status(404).send('Organization not found');
      }
      
      await organization.deleteOne();
      req.flash('success_msg', 'Organization deleted successfully');
      res.redirect('/admin/organizations');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/organizations');
    }
  }

  static async clearOrganizations(req, res) {
    try {
      await Organization.deleteMany({});
      req.flash('success_msg', 'All organizations cleared');
      res.redirect('/admin/organizations');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/organizations');
    }
  }

  static async getAllData(req, res) {
    try {
      const { table } = req.query;
      let selectedTable = table || 'volunteers';
      
      // Get all data for the selected table
      let tableData = [];
      let tableName = '';
      let tableFields = [];
      
      switch (selectedTable) {
        case 'volunteers':
          tableData = await Volunteer.find().sort({ name: 1 });
          tableName = 'Volunteers';
          tableFields = ['vid', 'name', 'email', 'sex', 'birthDate', 'tel', 'intro', 'traits'];
          break;
        case 'organizations':
          tableData = await Organization.find().sort({ name: 1 });
          tableName = 'Organizations';
          tableFields = ['oid', 'name', 'intro', 'isApproved'];
          break;
        case 'works':
          tableData = await Work.find().sort({ createdAt: -1 });
          tableName = 'Works';
          tableFields = ['wid', 'name', 'oid', 'type', 'detail', 'venue', 'date', 'starttime', 'duration', 'ageGroup', 'groupSize', 'status', 'isApproved'];
          break;
        case 'records':
          tableData = await Record.find().sort({ createdAt: -1 });
          tableName = 'Records';
          tableFields = ['wid', 'vid', 'status', 'duration', 'createdAt'];
          break;
        case 'comments':
          tableData = await Comment.find().sort({ createdAt: -1 });
          tableName = 'Comments';
          tableFields = ['oid', 'wid', 'vid', 'rating', 'comment', 'createdAt'];
          break;
        case 'chats':
          tableData = await Chat.find().sort({ timestamp: -1 });
          tableName = 'Chats';
          tableFields = ['fromId', 'toId', 'fromName', 'toName', 'message', 'timestamp', 'isRead'];
          break;
        case 'admins':
          tableData = await Admin.find().sort({ aname: 1 });
          tableName = 'Admins';
          tableFields = ['aid', 'aname', 'pos'];
          break;
        default:
          selectedTable = 'volunteers';
          tableData = await Volunteer.find().sort({ name: 1 });
          tableName = 'Volunteers';
          tableFields = ['vid', 'name', 'email', 'sex', 'birthDate', 'tel', 'intro', 'traits'];
      }
      
      // Get counts for all tables
      const counts = {
        volunteers: await Volunteer.countDocuments(),
        organizations: await Organization.countDocuments(),
        works: await Work.countDocuments(),
        records: await Record.countDocuments(),
        comments: await Comment.countDocuments(),
        chats: await Chat.countDocuments(),
        admins: await Admin.countDocuments()
      };
      
      res.render('manageAllData', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'Manage All Data',
        admin: req.admin,
        selectedTable,
        tableName,
        tableData,
        tableFields,
        counts
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching data',
        error: err
      });
    }
  }

  static async deleteRecord(req, res) {

    try {
      const { table, id } = req.params;
      const model = table === 'volunteers' ? Volunteer : table === 'organizations' ? Organization : table === 'works' ? Work : table === 'records' ? Record : table === 'comments' ? Comment : table === 'chats' ? Chat : Admin;
      await model.findByIdAndDelete(id);
      req.flash('success_msg', 'Record deleted successfully');
      res.redirect(`/admin/all-data?table=${table}`);
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect(`/admin/all-data?table=${table}`);
    }
  }

  static async clearTable(req, res) {
    try {
      const { table } = req.params;
      
      switch (table) {
        case 'volunteers':
          await Volunteer.deleteMany({});
          req.flash('success_msg', 'All volunteers cleared');
          break;
        case 'organizations':
          await Organization.deleteMany({});
          req.flash('success_msg', 'All organizations cleared');
          break;
        case 'works':
          await Work.deleteMany({});
          req.flash('success_msg', 'All works cleared');
          break;
        case 'records':
          await Record.deleteMany({});
          req.flash('success_msg', 'All records cleared');
          break;
        case 'comments':
          await Comment.deleteMany({});
          req.flash('success_msg', 'All comments cleared');
          break;
        case 'chats':
          await Chat.deleteMany({});
          req.flash('success_msg', 'All chats cleared');
          break;
        case 'admins':
          await Admin.deleteMany({});
          req.flash('success_msg', 'All admins cleared');
          break;
        default:
          req.flash('error_msg', 'Invalid table name');
          return res.redirect('/admin/all-data');
      }
      
      res.redirect(`/admin/all-data?table=${table}`);
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/all-data');
    }
  }

  static async clearAllData(req, res) {
    try {
      await Volunteer.deleteMany({});
      await Organization.deleteMany({});
      await Work.deleteMany({});
      await Record.deleteMany({});
      await Comment.deleteMany({});
      await Chat.deleteMany({});
      // Note: We don't clear admins to prevent admin lockout
      
      req.flash('success_msg', 'All data cleared successfully (except admins)');
      res.redirect('/admin/all-data');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/all-data');
    }
  }

  static async getDataManagement(req, res) {
    try {
      // Get all data for dropdowns
      const volunteers = await Volunteer.find().sort({ name: 1 });
      const organizations = await Organization.find().sort({ name: 1 });
      const works = await Work.find().sort({ name: 1 });
      
      res.render('adminDataManagement', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'Admin Data Management',
        admin: req.admin,
        volunteers,
        organizations,
        works
      });
    } catch (err) {
      render('error', {
        message: 'Error fetching data for management',
        error: err
      });
    }
  }

  static async addWork(req, res) {
    try {
      const { 
        name, 
        oid, 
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
      
      if (!name || !oid || !date || !starttime || !duration || !ageGroup || !groupSize) {
        req.flash('error_msg', 'Required fields are missing');
        return res.redirect('/admin/data-management');
      }
      
      // Verify organization exists
      const organization = await Organization.findOne({ oid });
      if (!organization) {
        req.flash('error_msg', 'Organization not found');
        return res.redirect('/admin/data-management');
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
      
      const wid = uuidv4();
      const work = new Work({ 
        wid, 
        name, 
        oid, 
        type: types, 
        detail, 
        venue, 
        date, 
        starttime, 
        duration, 
        require: requirement, 
        requiredTraits: traits,
        ageGroup,
        groupSize: parseInt(groupSize)
      });
      
      await work.save();
      req.flash('success_msg', `Work "${name}" created successfully for ${organization.name}`);
      res.redirect('/admin/data-management');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/data-management');
    }
  }

  static async addRecord(req, res) {
    try {
      const { wid, vid } = req.body;
      
      if (!wid || !vid) {
        req.flash('error_msg', 'Work ID and Volunteer ID are required');
        return res.redirect('/admin/data-management');
      }
      
      // Verify work exists
      const work = await Work.findOne({ wid });
      if (!work) {
        req.flash('error_msg', 'Work not found');
        return res.redirect('/admin/data-management');
      }
      
      // Verify volunteer exists
      const volunteer = await Volunteer.findOne({ vid });
      if (!volunteer) {
        req.flash('error_msg', 'Volunteer not found');
        return res.redirect('/admin/data-management');
      }
      
      // Check if volunteer already joined this work
      const existingRecord = await Record.findOne({ wid, vid });
      if (existingRecord) {
        req.flash('error_msg', 'Volunteer has already joined this work');
        return res.redirect('/admin/data-management');
      }
      
      const record = new Record({ wid, vid });
      await record.save();
      
      req.flash('success_msg', `${volunteer.name} joined work "${work.name}" successfully`);
      res.redirect('/admin/data-management');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/data-management');
    }
  }

  static async addComment(req, res) {
    try {
      const { wid, vid, rating, comment } = req.body;
      
      if (!wid || !vid || !rating) {
        req.flash('error_msg', 'Work ID, Volunteer ID, and Rating are required');
        return res.redirect('/admin/data-management');
      }
      
      // Verify work exists
      const work = await Work.findOne({ wid });
      if (!work) {
        req.flash('error_msg', 'Work not found');
        return res.redirect('/admin/data-management');
      }
      
      // Verify volunteer exists
      const volunteer = await Volunteer.findOne({ vid });
      if (!volunteer) {
        req.flash('error_msg', 'Volunteer not found');
        return res.redirect('/admin/data-management');
      }
      
      // Verify volunteer joined this work
      const record = await Record.findOne({ wid, vid });
      if (!record) {
        req.flash('error_msg', 'Volunteer must join the work before commenting');
        return res.redirect('/admin/data-management');
      }
      
      // Check if comment already exists
      const existingComment = await Comment.findOne({ wid, vid });
      if (existingComment) {
        req.flash('error_msg', 'Volunteer has already commented on this work');
        return res.redirect('/admin/data-management');
      }
      
      const newComment = new Comment({ 
        oid: work.oid, 
        wid, 
        vid, 
        rating: parseInt(rating), 
        comment 
      });
      
      await newComment.save();
      req.flash('success_msg', `Comment added successfully for ${volunteer.name} on work "${work.name}"`);
      res.redirect('/admin/data-management');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/data-management');
    }
  }

  static async registerVolunteer(req, res) {
    try {
      const { name, email, password, intro, traits } = req.body;
      
      if (!name || !email || !password) {
        req.flash('error_msg', 'Name, email, and password are required');
        return res.redirect('/admin/data-management');
      }
      
      // Check if volunteer already exists
      const existingVolunteer = await Volunteer.findOne({ $or: [{ email }, { name }] });
      if (existingVolunteer) {
        req.flash('error_msg', 'Email or name already exists');
        return res.redirect('/admin/data-management');
      }
      
      // Validate password
      const passwordErrors = Helpers.validatePassword(password);
      if (passwordErrors.length > 0) {
        req.flash('error_msg', 'Password validation failed: ' + passwordErrors.join(', '));
        return res.redirect('/admin/data-management');
      }
      
      const vid = uuidv4();
      const hashedPassword = await Helpers.hashPassword(password);
      const volunteer = new Volunteer({ 
        vid, 
        name, 
        email, 
        password: hashedPassword, 
        intro,
        traits: Array.isArray(traits) ? traits : []
      });
      
      await volunteer.save();
      req.flash('success_msg', `Volunteer "${name}" registered successfully`);
      res.redirect('/admin/data-management');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/data-management');
    }
  }

  static async registerOrganization(req, res) {
    try {
      const { name, intro, password } = req.body;
      
      if (!name || !password) {
        req.flash('error_msg', 'Name and password are required');
        return res.redirect('/admin/data-management');
      }
      
      // Check if organization already exists
      const existingOrganization = await Organization.findOne({ name });
      if (existingOrganization) {
        req.flash('error_msg', 'Organization name already exists');
        return res.redirect('/admin/data-management');
      }
      
      // Validate password
      const passwordErrors = Helpers.validatePassword(password);
      if (passwordErrors.length > 0) {
        req.flash('error_msg', 'Password validation failed: ' + passwordErrors.join(', '));
        return res.redirect('/admin/data-management');
      }
      
      const oid = uuidv4();
      const hashedPassword = await Helpers.hashPassword(password);
      const organization = new Organization({ 
        oid, 
        name, 
        password: hashedPassword, 
        intro 
      });
      
      await organization.save();
      req.flash('success_msg', `Organization "${name}" registered successfully`);
      res.redirect('/admin/data-management');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/data-management');
    }
  }

  static async addChat(req, res) {
    try {
      const { fromId, toId, message } = req.body;
      
      if (!fromId || !toId || !message) {
        req.flash('error_msg', 'From ID, To ID, and message are required');
        return res.redirect('/admin/data-management');
      }
      
      // Verify from user exists
      const fromVolunteer = await Volunteer.findOne({ vid: fromId });
      const fromOrganization = await Organization.findOne({ oid: fromId });
      let fromName = '';
      
      if (fromVolunteer) {
        fromName = fromVolunteer.name;
      } else if (fromOrganization) {
        fromName = fromOrganization.name;
      } else {
        req.flash('error_msg', 'From user not found');
        return res.redirect('/admin/data-management');
      }
      
      // Verify to user exists
      const toVolunteer = await Volunteer.findOne({ vid: toId });
      const toOrganization = await Organization.findOne({ oid: toId });
      let toName = '';
      
      if (toVolunteer) {
        toName = toVolunteer.name;
      } else if (toOrganization) {
        toName = toOrganization.name;
      } else {
        req.flash('error_msg', 'To user not found');
        return res.redirect('/admin/data-management');
      }
      
      const chat = new Chat({
        fromId,
        toId,
        fromName,
        toName,
        message: message.trim(),
        isRead: false
      });
      
      await chat.save();
      req.flash('success_msg', `Chat message sent from ${fromName} to ${toName}`);
      res.redirect('/admin/data-management');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong: ' + err.message);
      res.redirect('/admin/data-management');
    }
  }

  static async approveOrganization(req, res) {
    try {
      const org = await Organization.findOne({ oid: req.params.oid });
      if (!org) return res.status(404).send('Organization not found');
      org.isApproved = true;
      await org.save();
      // Notify organization via chat
      const admin = req.admin;
      const chat = new Chat({
        fromId: admin.aid,
        toId: org.oid,
        fromName: admin.aname,
        toName: org.name,
        message: 'Your organization registration has been approved by admin.',
        isRead: false
      });
      await chat.save();
      req.flash('success_msg', `Approved organization ${org.name}`);
      res.redirect('/admin/manage');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/manage');
    }
  }

  static async rejectOrganization(req, res) {
    try {
      const org = await Organization.findOne({ oid: req.params.oid });
      if (!org) return res.status(404).send('Organization not found');
      // Optionally delete or keep but mark unapproved; here we keep and notify
      const admin = req.admin;
      const chat = new Chat({
        fromId: admin.aid,
        toId: org.oid,
        fromName: admin.aname,
        toName: org.name,
        message: 'Your organization registration has been declined by admin.',
        isRead: false
      });
      await chat.save();
      req.flash('success_msg', `Declined organization ${org.name}`);
      res.redirect('/admin/manage');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/manage');
    }
  }

  static async approveWork(req, res) {
    try {
      const work = await Work.findOne({ wid: req.params.wid });
      if (!work) return res.status(404).send('Work not found');

      work.isApproved = true;
      await work.save();

      const org = await Organization.findOne({ oid: work.oid });
      if (org) {
        const admin = req.admin;

        // Save chat notification
        const chat = new Chat({
          fromId: admin.aid,
          toId: org.oid,
          fromName: admin.aname, // or admin.name — be consistent app-wide
          toName: org.name,
          message: `Your work "${work.name}" has been approved and is now public.`,
          isRead: false
        });
        await chat.save();
      }

      req.flash('success_msg', `Approved work ${work.name}`);
      return res.redirect('/admin/manage');
    } catch (err) {
      render('error', {
        message: 'Something went wrong while approving work',
        error: err
      });
    }
  }



  static async rejectWork(req, res) {
    try {
      const work = await Work.findOne({ wid: req.params.wid });
      if (!work) return res.status(404).send('Work not found');
      const org = await Organization.findOne({ oid: work.oid });
      if (org) {
        const admin = req.admin;
        const chat = new Chat({
          fromId: admin.aid,
          toId: org.oid,
          fromName: admin.aname,
          toName: org.name,
          message: `Your work "${work.name}" has been declined by admin.`,
          isRead: false
        });
        await chat.save();
      }
      await work.deleteOne();
      req.flash('success_msg', `Declined and removed work ${work.name}`);
      res.redirect('/admin/manage');
    } catch (err) {
      req.flash('error_msg', 'Something went wrong');
      res.redirect('/admin/manage');
    }
  }
}