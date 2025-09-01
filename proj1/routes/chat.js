import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { ChatController } from '../controllers/chatController.js';

const router = express.Router();

// Show chat page
router.get('/:targetId', protect, ChatController.showChat);

// Send message
router.post('/:targetId', protect, ChatController.sendMessage);

router.get('/', protect, ChatController.getConversations);


export default router; 