import mongoose from 'mongoose';
import Volunteer from '../models/Volunteer.js';
import { config } from '../config/config.js';

// Migration script to convert age field to birthDate
async function migrateAgeToBirthDate() {
  try {
    // Connect to database
    await mongoose.connect(config.mongoURI);
    console.log('Connected to MongoDB');

    // Find all volunteers with age field
    const volunteers = await Volunteer.find({ age: { $exists: true } });
    console.log(`Found ${volunteers.length} volunteers to migrate`);

    let migratedCount = 0;
    let skippedCount = 0;

    for (const volunteer of volunteers) {
      try {
        if (volunteer.age && typeof volunteer.age === 'number' && volunteer.age > 0) {
          // Calculate birth date (approximate - assumes current year)
          const currentYear = new Date().getFullYear();
          const birthYear = currentYear - volunteer.age;
          
          // Set to January 1st of birth year (approximate)
          const birthDate = new Date(birthYear, 0, 1);
          
          // Update volunteer
          await Volunteer.updateOne(
            { _id: volunteer._id },
            { 
              $set: { birthDate: birthDate },
              $unset: { age: 1 }
            }
          );
          
          migratedCount++;
          console.log(`Migrated volunteer ${volunteer.name} (age ${volunteer.age} -> birthDate ${birthDate.toISOString().split('T')[0]})`);
        } else {
          skippedCount++;
          console.log(`Skipped volunteer ${volunteer.name} (invalid age: ${volunteer.age})`);
        }
      } catch (error) {
        console.error(`Error migrating volunteer ${volunteer.name}:`, error);
      }
    }

    console.log(`\nMigration completed!`);
    console.log(`Migrated: ${migratedCount} volunteers`);
    console.log(`Skipped: ${skippedCount} volunteers`);

  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

// Run migration if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  migrateAgeToBirthDate();
}

export { migrateAgeToBirthDate };
