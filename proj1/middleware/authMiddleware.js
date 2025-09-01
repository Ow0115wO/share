// middleware/authMiddleware.js
import jwt from 'jsonwebtoken';
import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Admin from '../models/admin.js';

export const protect = async (req, res, next) => {
  try {
    req.user = null;
    req.role = null;

    const token = req.cookies?.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, 'jwt_secret');
        req.role = decoded.role || null;

        if (decoded.role === 'volunteer') {
          req.user = await Volunteer.findOne({ vid: decoded.vid });
        } else if (decoded.role === 'organization') {
          req.user = await Organization.findOne({ oid: decoded.oid });
        } else if (decoded.role === 'admin') {
          const adminDoc = await Admin.findOne({ aid: decoded.aid });
          if (adminDoc) {
            req.user = adminDoc;
            req.session.admin = adminDoc;
          }
        }
      } catch (e) {
        // bad token; leave user/role null
      }
    }

    res.locals.user = req.user || null;
    res.locals.role = req.role || (req.session?.admin ? 'admin' : null);
    res.locals.admin = req.session?.admin || null;

    next();
  } catch (err) {
    next(err);
  }
};
