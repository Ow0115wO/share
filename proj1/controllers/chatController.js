import Chat from '../models/Chat.js';
import Volunteer from '../models/Volunteer.js';
import Organization from '../models/Organization.js';
import Admin from '../models/admin.js';

export class ChatController {
  // Show chat page between two users
  static async showChat(req, res) {
    try {
      const targetId = req.params.targetId;
      const currentUser = req.user;

      if (!currentUser) {
        return res.redirect('/login');
      }

      // Get target user info
      var targetName;
      const targetVolunteer = await Volunteer.findOne({ vid: targetId });
      const targetOrganization = await Organization.findOne({ oid: targetId });
      const targetAdmin = await Admin.findOne({ aid: targetId });

      if (targetVolunteer) {
        targetName = targetVolunteer.name;
      } else if (targetOrganization) {
        targetName = targetOrganization.name;
      } else if (targetAdmin) {
        targetName = targetAdmin.aname;
      } else {
        return res.status(404).send('User not found');
      }

      // Get chat history
      const currentId = currentUser.vid || currentUser.oid || currentUser.aid;
      const messages = await Chat.find({
        $or: [
          { fromId: currentId, toId: targetId },
          { fromId: targetId, toId: currentId }
        ]
      }).sort({ timestamp: 1 });

      // Mark messages from target as read
      await Chat.updateMany(
        { fromId: targetId, toId: currentId, isRead: false },
        { isRead: true }
      );

      res.render('chat', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: `Chat with ${targetName}`,
        user: currentUser,
        targetId: targetId,
        targetName: targetName,
        messages: messages
      });
    } catch (err) {
      res.status(500).send('Server error: ' + err.message);
    }
  }

  // Send a message
  static async sendMessage(req, res) {
    try {
      const targetId = req.params.targetId;
      const { message } = req.body;
      const currentUser = req.user;

      if (!currentUser || !message || !message.trim()) {
        return res.redirect(`/chat/${targetId}`);
      }

      // Get target user info
      var targetName;
      const targetVolunteer = await Volunteer.findOne({ vid: targetId });
      const targetOrganization = await Organization.findOne({ oid: targetId });
      const targetAdmin = await Admin.findOne({ aid: targetId });

      if (targetVolunteer) {
        targetName = targetVolunteer.name;
      } else if (targetOrganization) {
        targetName = targetOrganization.name;
      } else if (targetAdmin) {
        targetName = targetAdmin.aname;
      } else {
        return res.status(404).send('User not found');
      }

      // Save message
      const chat = new Chat({
        fromId: currentUser.vid || currentUser.oid || currentUser.aid,
        toId: targetId,
        fromName: currentUser.name,
        toName: targetName,
        message: message.trim(),
        isRead: false
      });

      await chat.save();
      res.redirect(`/chat/${targetId}`);
    } catch (err) {
      res.status(500).send('Server error: ' + err.message);
    }
  }

  // Get conversations
  static async getConversations(req, res) {
    try {
      const currentUser = req.user;
      if (!currentUser) {
        return res.redirect('/login');
      }

      const currentId = currentUser.vid || currentUser.oid || currentUser.aid;
      
      // Get all conversations with latest message and unread status
      const conversations = await Chat.aggregate([
        {
          $match: {
            $or: [
              { fromId: currentId },
              { toId: currentId }
            ]
          }
        },
        {
          $group: {
            _id: {
              $cond: [
                { $eq: ['$fromId', currentId] },
                '$toId',
                '$fromId'
              ]
            },
            lastMessage: { $last: '$$ROOT' },
            unreadCount: {
              $sum: {
                $cond: [
                  { 
                    $and: [
                      { $ne: ['$fromId', currentId] },
                      { $eq: ['$isRead', false] }
                    ]
                  },
                  1,
                  0
                ]
              }
            }
          }
        },
        {
          $sort: { 'lastMessage.timestamp': -1 }
        }
      ]);

      // Get user names and prepare conversation data
      const conversationList = await Promise.all(conversations.map(async (conv) => {
        const targetId = conv._id;
        
        // Find the target user
        const targetVolunteer = await Volunteer.findOne({ vid: targetId }).select('name');
        const targetOrganization = await Organization.findOne({ oid: targetId }).select('name');
        const targetAdmin = await Admin.findOne({ aid: targetId }).select('aname');
        
        var targetName;
        if (targetVolunteer) {
          targetName = targetVolunteer;
        } else if (targetOrganization) {
          targetName = targetOrganization;
        } else if (targetAdmin) {
          targetName = targetAdmin ? { name: targetAdmin.aname } : null;
        } else {
          targetName = { name: 'Unknown User' };
        }

        return {
          targetId: targetId,
          targetName: targetName,
          message: conv.lastMessage.message,
          timestamp: conv.lastMessage.timestamp,
          isUnread: conv.unreadCount > 0
        };
      }));

      res.render('allChats', {
        success_msg: req.flash('success_msg'),
        error_msg: req.flash('error_msg'),
        title: 'All Conversations',
        user: currentUser,
        conversations: conversationList
      });
    } catch (err) {
      res.status(500).send('Server error: ' + err.message);
    }
  }
} 