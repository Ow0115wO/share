import express from 'express';
import cookieParser from 'cookie-parser';
import logger from 'morgan';
import createError from 'http-errors';
import { fileURLToPath } from 'url';
import indexRouter from './routes/index.js';
import authRouter from './routes/auth.js';
import workRouter from './routes/work.js';
import reviewRouter from './routes/reviews.js';
import organizationRouter from './routes/organizations.js';
import volunteerRouter from './routes/volunteer.js';
import adminRouter from './routes/admin.js';
import chatRouter from './routes/chat.js';
import session from 'express-session';
import flash from 'connect-flash';
import jwt from 'jsonwebtoken';
import Volunteer from './models/Volunteer.js';
import Organization from './models/Organization.js';
import Work from './models/Work.js';
import Comment from './models/Comment.js';
import fs from 'fs';
import path from 'path';
import Admin from './models/admin.js';
import { config } from './config/config.js';
import Database from './utils/database.js';
import { DashboardController } from './controllers/dashboardController.js';
import { Helpers } from './utils/helpers.js';
import { protect } from './middleware/authMiddleware.js';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// MongoDB connection
Database.connect();

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/images', express.static(path.join(__dirname, 'images')));

app.use(session(config.session));

app.use(flash());

app.use((req, res, next) => {
  res.locals.success_msg = req.flash('success_msg');
  res.locals.error_msg = req.flash('error_msg');
  res.locals.user = req.user;
  res.locals.admin = req.session.admin;
  next();
});

app.use('/', indexRouter);
app.use('/auth', authRouter);
app.use('/work', workRouter);
app.use('/reviews', reviewRouter);
app.use('/organizations', organizationRouter);
app.use('/volunteer', volunteerRouter);
app.use('/admin', adminRouter);
app.use('/chat', chatRouter);
app.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.clearCookie('admin_token');
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

app.get('/dashboard',protect, DashboardController.getDashboardData);

// catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};
  res.status(err.status || 500);
  console.error(err);
  res.status(500).render('error', {
    message: 'Something went wrong! '+err,
    error: {}
  });
});

export default app;
