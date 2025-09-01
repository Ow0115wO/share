// Record.js
import mongoose from 'mongoose';

const RecordSchema = new mongoose.Schema({
  wid: { type: String, ref: 'Work', required: true, index: true },
  vid: { type: String, required: true, index: true }, // UUID string, not ObjectId
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
}, { timestamps: true });

RecordSchema.index({ wid: 1, vid: 1 }, { unique: true });

// Virtual populate to link by vid (string)
RecordSchema.virtual('volunteer', {
  ref: 'Volunteer',
  localField: 'vid',
  foreignField: 'vid',
  justOne: true,
});

export default mongoose.model('Record', RecordSchema);
