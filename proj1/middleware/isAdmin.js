// middleware/isAdmin.js
import Admin from '../models/admin.js';

export const isAdminMiddleware = async (req, res, next) => {
  try {
    // Must be authenticated as admin
    if (!req.user || req.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Admin only.' });
    }

    // Ensure we have a real Admin doc
    let adminDoc = req.user;
    const isAdminDoc = adminDoc && adminDoc.constructor?.modelName === 'Admin';

    if (!isAdminDoc) {
      // Fallback: fetch by aid present on req.user (or from session)
      const aid = req.user?.aid || req.session?.admin?.aid;
      if (!aid) return res.status(403).json({ message: 'Admin not found.' });

      adminDoc = await Admin.findOne({ aid });
      if (!adminDoc) {
        return res.status(403).json({ message: 'Admin not found.' });
      }
    }

    // Attach for controllers and views
    req.admin = adminDoc;
    req.session.admin = adminDoc;        // keep session in sync
    res.locals.admin = adminDoc;

    next();
  } catch (err) {
    console.error('isAdminMiddleware error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};
