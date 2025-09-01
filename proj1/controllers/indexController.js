import Comment from '../models/Comment.js';
import Work from '../models/Work.js';
import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Admin from '../models/admin.js';

export class IndexController {
  static async getHomePage(req, res) {
    try {
      const recommendedWorks = await Work.aggregate([
        // Match works whose oid exists in Comment collection with average rating ≥ 4
        {
          $lookup: {
            from: 'comments',
            localField: 'oid',
            foreignField: 'oid',
            as: 'orgComments'
          }
        },
        {
          $addFields: {
            averageRating: { $avg: '$orgComments.rating' }
          }
        },
        {
          $match: {
            averageRating: { $gte: 4 }
          }
        },

        // Join organization details by string oid
        {
          $lookup: {
            from: 'organizations',
            localField: 'oid',
            foreignField: 'oid',
            as: 'organization'
          }
        },
        { $unwind: '$organization' },

        // Optional: Sort by rating if desired
        { $sort: { averageRating: -1 } },

        // Limit to top 5 recommended works
        { $limit: 5 }
      ]);

      res.render('index', {
        title: 'CommUnity',
        recommendedWorks
      });

    } catch (err) {
      console.error(err);
      res.render('index', {
        title: 'CommUnity',
        recommendedWorks: []
      });
    }
  }

  static getRegisterPage(req, res) {
    res.render('register', { title: 'Register' });
  }

  static getLoginPage(req, res) {
    res.render('login', { title: 'Login' });
  }

  static getForgetPasswordPage(req, res) {
    res.render('forgetPassword', { error: null, success: null });
  }

  static async resetPassword(req, res) {
    const { role, id, newPassword } = req.body;
    try {
      if (role === 'volunteer') {
        const volunteer = await Volunteer.findOne({ $or: [{ vid: id }, { name: id }, { email: id }] });
        if (!volunteer) {
          return res.render('forgetPassword', { error: 'Volunteer not found.', success: null });
        }
        volunteer.password = newPassword;
        await volunteer.save();
        return res.render('forgetPassword', { error: null, success: 'Password updated for volunteer.' });
      } else if (role === 'organization') {
        const org = await Organization.findOne({ $or: [{ oid: id }, { name: id }] });
        if (!org) {
          return res.render('forgetPassword', { error: 'Organization not found.', success: null });
        }
        org.password = newPassword;
        await org.save();
        return res.render('forgetPassword', { error: null, success: 'Password updated for organization.' });
      } else if (role === 'admin') {
        const admin = await Admin.findOne({ $or: [{ aid: id }, { aname: id }] });
        if (!admin) {
          return res.render('forgetPassword', { error: 'Admin not found.', success: null });
        }
        admin.password = newPassword;
        await admin.save();
        return res.render('forgetPassword', { error: null, success: 'Password updated for admin.' });
      }
      return res.render('forgetPassword', { error: 'Invalid role.', success: null });
    } catch (err) {
      return res.render('forgetPassword', { error: 'Error: ' + err.message, success: null });
    }
  }
} 