// server/controllers/adminController.js
const User = require('../models/User');
const Store = require('../models/Store');
const Order = require('../models/Order');
const Transaction = require('../models/Transaction');

// Get dashboard statistics
exports.getDashboardStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalStores,
      totalOrders,
      totalRevenue,
      recentUsers,
      recentOrders
    ] = await Promise.all([
      User.countDocuments(),
      Store.countDocuments(),
      Order.countDocuments(),
      Order.aggregate([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$total' } } }
      ]),
      User.find().sort({ createdAt: -1 }).limit(10),
      Order.find()
        .populate('store', 'storeName')
        .populate('customer.userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(10)
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalStores,
        totalOrders,
        totalRevenue: totalRevenue[0]?.total || 0,
        activeStores: await Store.countDocuments({ isActive: true }),
        pendingOrders: await Order.countDocuments({ status: 'pending' })
      },
      recentUsers,
      recentOrders
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Ban/Unban user
exports.banUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason, isBanned } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.isBanned = isBanned;
    await user.save();

    // Also ban user's stores if banning
    if (isBanned) {
      await Store.updateMany(
        { owner: userId },
        { $set: { isBanned: true } }
      );
    }

    res.json({
      success: true,
      message: `User ${isBanned ? 'banned' : 'unbanned'} successfully`
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get all stores with filters
exports.getAllStores = async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', status } = req.query;
    
    const query = {};
    if (search) {
      query.$or = [
        { storeName: { $regex: search, $options: 'i' } },
        { 'owner.email': { $regex: search, $options: 'i' } }
      ];
    }
    
    if (status) {
      if (status === 'active') query.isActive = true;
      if (status === 'banned') query.isBanned = true;
      if (status === 'inactive') query.isActive = false;
    }

    const stores = await Store.find(query)
      .populate('owner', 'name email')
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    const total = await Store.countDocuments(query);

    res.json({
      success: true,
      stores,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};