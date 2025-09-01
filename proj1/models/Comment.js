import mongoose from 'mongoose';

const CommentSchema = new mongoose.Schema({
  oid: { type: String, required: true },
  wid: { type: String, required: true },
  vid: { type: String, required: true },
  rating: { type: Number, min: 1, max: 5 },
  comment: { type: String },
  volunteer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Volunteer'
  },
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization'
  },
  work: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Work'
  }
});

export default mongoose.model('Comment', CommentSchema); 