import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema({
  aid: { type: String, required: true, unique: true },
  aname: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, default: 'admin' },
  pos: { type: String, required: true }
});

const Admin = mongoose.model('Admin', adminSchema);
export default Admin; 