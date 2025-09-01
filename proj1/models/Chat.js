import mongoose from 'mongoose';

const ChatSchema = new mongoose.Schema({
  fromId: { type: String, required: true }, // vid or oid
  toId: { type: String, required: true },   // vid or oid
  fromName: { type: String, required: true },
  toName: { type: String, required: true },
  message: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  isRead: { type: Boolean, default: false }
});

export default mongoose.model('Chat', ChatSchema); 