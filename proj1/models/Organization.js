import mongoose from 'mongoose';

const OrganizationSchema = new mongoose.Schema({
  oid: { type: String, required: true, unique: true },
  name: { type: String, required: true, unique: true },
  intro: { type: String },
  password: { type: String, required: true },
  isApproved: { type: Boolean, default: false },
  email: { type: String, required: true, unique: true },
});

export default mongoose.model('Organization', OrganizationSchema); 