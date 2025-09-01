#!/usr/bin/env node

/**
 * Startup script for the refactored CommUnity application
 * This script provides a clean way to start the application with proper error handling
 */

import Database from './utils/database.js';
import { config } from './config/config.js';

console.log('Starting CommUnity Application...');
console.log(`Started at: ${new Date().toISOString()}`);
console.log(`Environment: ${config.server.env}`);
console.log(`Database: ${config.mongodb.uri}`);

// Import the app after database connection
async function startApplication() {
  try {
    // Connect to database
    await Database.connect();
    
    // Import and start the application
    const app = (await import('./app.js')).default;
    
    // Start the server
    const server = app.listen(config.server.port, () => {
      console.log(`Server running on port ${config.server.port}`);
      console.log(`Access the application at: http://localhost:${config.server.port}`);
      console.log('Application is ready to serve requests!');
    });
    
    // Handle server errors
    server.on('error', (error) => {
      if (error.syscall !== 'listen') {
        throw error;
      }
      
      const bind = typeof config.server.port === 'string' 
        ? 'Pipe ' + config.server.port 
        : 'Port ' + config.server.port;
      
      switch (error.code) {
        case 'EACCES':
          console.error(`${bind} requires elevated privileges`);
          process.exit(1);
          break;
        case 'EADDRINUSE':
          console.error(`${bind} is already in use`);
          process.exit(1);
          break;
        default:
          throw error;
      }
    });
    
    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('SIGTERM received, shutting down gracefully...');
      server.close(() => {
        console.log('Server closed');
        Database.disconnect().then(() => {
          console.log('Database disconnected');
          process.exit(0);
        });
      });
    });
    
  } catch (error) {
    console.error('Failed to start application:', error);
    process.exit(1);
  }
}

// Start the application
startApplication(); 