import mongoose from 'mongoose';

const WorkSchema = new mongoose.Schema({
  wid: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  oid: { type: String, required: true },
  type: [{ type: String }],
  detail: { type: String },
  venue: { type: String },
  date: { type: Date },
  starttime: { type: String },
  duration: { type: Number },
  require: { type: String },
  requiredTraits: [{ type: String }],
  ageGroup: { type: String, enum: ['Teen', 'Adult', 'Senior', 'All Ages'], default: 'All Ages' },
  groupSize: { type: Number, required: true, min: 1, default: 10 },
  status: { type: String, enum: ['open', 'ended'], default: 'open' },
  isend: { type: Boolean, default: false },
  isApproved: { type: Boolean, default: false }
}, { timestamps: true });

WorkSchema.index({ name: 'text', detail: 'text', type: 'text', venue: 'text', oid: 'text' });

export default mongoose.model('Work', WorkSchema); 