import express from 'express';
import Comment from '../models/Comment.js';
import Record from '../models/Record.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Create a new review (protected route)
router.post('/create', protect, async (req, res) => {
  try {
    const { oid, wid, rating, comment } = req.body;
    const vid = req.user.vid; // From auth middleware

    if (!oid || !wid || !rating) {
      return res.status(400).json({ message: 'Organization, work, and rating are required.' });
    }

    // Check if the volunteer has joined this work
    const record = await Record.findOne({ vid, wid });
    if (!record) {
      return res.status(403).json({ message: 'You have not joined this volunteer work.' });
    }

    // Check if a review already exists
    const existingReview = await Comment.findOne({ vid, wid });
    if (existingReview) {
      return res.status(409).json({ message: 'You have already reviewed this work.' });
    }

    const newReview = new Comment({ oid, wid, vid, rating, comment });
    await newReview.save();
    res.status(201).json({ message: 'Review submitted successfully.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

export default router; 