import mongoose from 'mongoose';

const VolunteerSchema = new mongoose.Schema({
  vid: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  sex: { type: String, required: true },
  birthDate: { type: Date, required: true },
  tel: { type: String, required: true },
  photo: { type: String }, // stores filename
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  intro: { type: String },
  traits: [{ type: String }]
}, { timestamps: true });

// Virtual field to calculate age
VolunteerSchema.virtual('age').get(function() {
  if (!this.birthDate) return null;
  const today = new Date();
  const birthDate = new Date(this.birthDate);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  
  return age;
});

// Ensure virtual fields are serialized
VolunteerSchema.set('toJSON', { virtuals: true });
VolunteerSchema.set('toObject', { virtuals: true });

export default mongoose.model('Volunteer', VolunteerSchema); 

