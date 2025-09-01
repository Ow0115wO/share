import mongoose from 'mongoose';
import { config } from '../config/config.js';

class Database {
  static async connect() {
    try {
      await mongoose.connect(config.mongodb.uri, config.mongodb.options);
      console.log('MongoDB connected successfully');
      
      // Handle connection events
      mongoose.connection.on('error', (err) => {
        console.error('MongoDB connection error:', err);
      });
      
      mongoose.connection.on('disconnected', () => {
        console.log('MongoDB disconnected');
      });
      
      mongoose.connection.on('reconnected', () => {
        console.log('MongoDB reconnected');
      });
      
      // Graceful shutdown
      process.on('SIGINT', async () => {
        await mongoose.connection.close();
        console.log('MongoDB connection closed through app termination');
        process.exit(0);
      });
      
    } catch (error) {
      console.error('Failed to connect to MongoDB:', error);
      process.exit(1);
    }
  }
  
  static async disconnect() {
    try {
      await mongoose.connection.close();
      console.log('📴 MongoDB disconnected');
    } catch (error) {
      console.error('Error disconnecting from MongoDB:', error);
    }
  }
  
  static getConnection() {
    return mongoose.connection;
  }
  
  static isConnected() {
    return mongoose.connection.readyState === 1;
  }
}

export default Database; 