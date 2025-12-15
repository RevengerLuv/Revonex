const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors({
  origin: 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Create uploads directory if it doesn't exist
if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads');
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/digital_marketplace', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => {
  console.log('✅ MongoDB Connected');
  console.log('📊 Database:', mongoose.connection.name);
  console.log('📍 Host:', mongoose.connection.host);
})
.catch(err => {
  console.error('❌ MongoDB Connection Error:', err.message);
  process.exit(1);
});

const productRoutes = require('./routes/product');
const storeRoutes = require('./routes/stores')(upload);

// Use central model files to avoid re-defining schemas here
const User = require('./models/User');
const Store = require('./models/Store');
const Product = require('./models/Products');
const Order = require('./models/Order');

const getAvatarEmoji = (name) => {
  const emojis = ['👨‍💻', '👩‍🎨', '👨‍🎤', '👩‍🔬', '👨‍🚀', '👩‍💼', '👨‍🍳', '👩‍🌾', '👨‍🏫', '👩‍🚒'];
  const index = name ? name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) : 0;
  return emojis[index % emojis.length];
};

// Generate unique store slug
const generateStoreSlug = (storeName) => {
  return storeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50) + '-' + Math.random().toString(36).substr(2, 5);
};

// Middleware to verify token
const verifyToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ 
        success: false, 
        error: 'Access denied. No token provided.' 
      });
    }
    
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production');
    req.userId = decoded.userId;
    req.userRole = decoded.role;
    next();
  } catch (error) {
    return res.status(401).json({ 
      success: false, 
      error: 'Invalid or expired token.' 
    });
  }
};

// Admin middleware
const isAdmin = (req, res, next) => {
  if (req.userRole !== 'admin') {
    return res.status(403).json({ 
      success: false, 
      error: 'Access denied. Admin privileges required.' 
    });
  }
  next();
};

// Store owner middleware
const isStoreOwner = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (user.role !== 'store_owner' && user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied. Store owner privileges required.'
      });
    }
    next();
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};



// ==================== ROUTES ====================

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Digital Marketplace API is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
  });
});

// Test endpoint
app.get('/api/test', (req, res) => {
  res.json({
    success: true,
    message: 'API is working!',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

app.use('/api/products', productRoutes);
app.use('/api/stores', storeRoutes);

// ==================== AUTH ROUTES ====================

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    
    if (!name || !email || !password) {
      return res.status(400).json({ 
        success: false, 
        error: 'Name, email and password are required' 
      });
    }
    
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ 
        success: false, 
        error: 'User with this email already exists' 
      });
    }

    const user = await User.create({ 
      name, 
      email, 
      password,
      lastLogin: new Date()
    });
    
    const token = jwt.sign(
      { 
        userId: user._id,
        email: user.email,
        role: user.role 
      }, 
      process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production',
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        hasStore: user.hasStore,
        storeId: user.storeId
      },
      message: 'Registration successful'
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Registration failed. Please try again.' 
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email and password are required' 
      });
    }
    
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid credentials' 
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid credentials' 
      });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = jwt.sign(
      { 
        userId: user._id,
        email: user.email,
        role: user.role 
      }, 
      process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production',
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        hasStore: user.hasStore,
        storeId: user.storeId,
        storeSlug: user.storeSlug,
        lastLogin: user.lastLogin
      },
      message: 'Login successful'
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Login failed. Please try again.' 
    });
  }
});

// Get current user
app.get('/api/auth/me', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }
    
    res.json({
      success: true,
      user
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user information'
    });
  }
});

// ==================== STORE ROUTES ====================

// Get user's stores
app.get('/api/user/stores', verifyToken, async (req, res) => {
  try {
    const stores = await Store.find({ owner: req.userId });
    
    res.json({
      success: true,
      data: stores
    });
  } catch (error) {
    console.error('Error fetching user stores:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Create store
app.post('/api/stores/create', verifyToken, upload.fields([
  { name: 'logo', maxCount: 1 },
  { name: 'banner', maxCount: 1 }
]), async (req, res) => {
  try {
    const userId = req.userId;
    const storeData = req.body;

    // Generate store slug
    const storeSlug = generateStoreSlug(storeData.storeName);

    // Check if slug already exists
    const existingStore = await Store.findOne({ storeSlug });
    if (existingStore) {
      return res.status(400).json({
        success: false,
        error: 'Store URL already taken. Please choose a different name.'
      });
    }

    // Handle file uploads
    const branding = {};
    if (req.files?.logo) {
      branding.logo = `/uploads/${req.files.logo[0].filename}`;
    }
    if (req.files?.banner) {
      branding.banner = `/uploads/${req.files.banner[0].filename}`;
    }

    // Parse JSON fields
    let theme = {};
    let paymentMethods = {};
    let features = {};
    
    try {
      theme = storeData.theme ? JSON.parse(storeData.theme) : {};
      paymentMethods = storeData.paymentMethods ? JSON.parse(storeData.paymentMethods) : {};
      features = storeData.features ? JSON.parse(storeData.features) : {};
    } catch (parseError) {
      console.error('Error parsing JSON fields:', parseError);
    }

    // Create store
    const store = await Store.create({
      ownerId: userId,
      storeName: storeData.storeName,
      storeSlug,
      description: storeData.description,
      contactEmail: storeData.contactEmail,
      storeType: storeData.storeType || 'digital',
      theme,
      features,
      paymentMethods,
      branding,
      status: 'active',
      isPublished: true
    });

    // Update user role and store info
    await User.findByIdAndUpdate(userId, {
      role: 'store_owner',
      hasStore: true,
      storeId: store._id,
      storeSlug: store.storeSlug
    });

    res.status(201).json({
      success: true,
      message: 'Store created successfully!',
      data: { 
        store,
        storeUrl: `http://localhost:3000/store/${store.storeSlug}`
      }
    });

  } catch (error) {
    console.error('Error creating store:', error);
    
    // Clean up uploaded files if error occurred
    if (req.files) {
      Object.values(req.files).forEach(files => {
        files.forEach(file => {
          fs.unlink(file.path, (err) => {
            if (err) console.error('Error deleting file:', err);
          });
        });
      });
    }
    
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get store by slug (public)
app.get('/api/stores/:slug', async (req, res) => {
  try {
    const store = await Store.findOne({ 
      storeSlug: req.params.slug,
      status: 'active',
      isPublished: true
    });
    
    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    res.json({
      success: true,
      data: store
    });

  } catch (error) {
    console.error('Error fetching store:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Store dashboard
app.get('/api/stores/:slug/dashboard', verifyToken, async (req, res) => {
  try {
    const store = await Store.findOne({ 
      storeSlug: req.params.slug,
      ownerId: req.userId 
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found or unauthorized'
      });
    }

    // Get store stats
    const productsCount = await Product.countDocuments({ storeId: store._id });
    const ordersCount = await Order.countDocuments({ storeId: store._id });
    const revenueAgg = await Order.aggregate([
      { 
        $match: { 
          storeId: store._id, 
          status: { $in: ['completed', 'delivered'] },
          'payment.status': 'completed'
        } 
      },
      { 
        $group: { 
          _id: null, 
          total: { $sum: '$total' } 
        } 
      }
    ]);

    res.json({
      success: true,
      data: {
        store,
        stats: {
          products: productsCount,
          orders: ordersCount,
          revenue: revenueAgg[0]?.total || 0,
          visitors: store.visitors || 0
        }
      }
    });

  } catch (error) {
    console.error('Error fetching store dashboard:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get store products (public)
app.get('/api/stores/:slug/products', async (req, res) => {
  try {
    const store = await Store.findOne({ 
      storeSlug: req.params.slug,
      status: 'active',
      isPublished: true
    });
    
    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    const products = await Product.find({ 
      storeId: store._id, 
      status: 'active',
      visibility: 'public'
    })
      .limit(20)
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    console.error('Error fetching store products:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Create product for store
// Create product for store - fix this route
// Create product for store - FIXED VERSION
// In the product creation endpoint, add logging:
app.post('/api/stores/:slug/products', verifyToken, upload.array('images', 10), async (req, res) => {
  try {
    console.log('📦 Product creation request received');
    console.log('📝 Request body fields:', Object.keys(req.body));
    console.log('📁 Uploaded files:', req.files?.length || 0);
    
    // Log all body fields
    Object.keys(req.body).forEach(key => {
      console.log(`${key}:`, typeof req.body[key], req.body[key]);
    });
    // Use central model variables
    const StoreModel = Store;
    const UserModel = User;
    const productController = require('./controllers/productController');

    const store = await StoreModel.findOne({ storeSlug: req.params.slug });
    if (!store) {
      return res.status(404).json({ success: false, error: 'Store not found' });
    }

    // Verify ownership
    if (String(store.owner) !== String(req.userId)) {
      return res.status(403).json({ success: false, error: 'You do not have permission to add products to this store' });
    }

    // Attach storeId to body so controller can use it
    req.body.storeId = store._id;

    // Attach full user object to req.user so controller permission checks work
    req.user = await UserModel.findById(req.userId);

    // Delegate to the product controller to create the product
    return productController.createProduct(req, res);
  } catch (error) {
    console.error('❌ Product creation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Simple test endpoint
app.post('/api/test-upload', upload.array('images', 10), (req, res) => {
  console.log('✅ Test upload endpoint hit');
  console.log('📝 Body:', req.body);
  console.log('📁 Files:', req.files);
  res.json({
    success: true,
    message: 'Upload test successful',
    body: req.body,
    files: req.files
  });
});

// ==================== DASHBOARD ROUTES ====================

// Dashboard stats
app.get('/api/dashboard/stats', verifyToken, async (req, res) => {
  try {
    const { range = '7d' } = req.query;
    const userId = req.userId;
    
    // Calculate date range
    const now = new Date();
    let startDate = new Date();
    
    switch(range) {
      case '7d':
        startDate.setDate(now.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(now.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(now.getDate() - 90);
        break;
      case '1y':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
    }
    
    // Get user's stores
    const stores = await Store.find({ ownerId: userId });
    const storeIds = stores.map(store => store._id);
    
    // Get stats from all stores
    const revenueAgg = await Order.aggregate([
      { 
        $match: { 
          storeId: { $in: storeIds },
          createdAt: { $gte: startDate },
          status: { $in: ['completed', 'delivered'] },
          'payment.status': 'completed'
        } 
      },
      { 
        $group: { 
          _id: null, 
          total: { $sum: '$total' } 
        } 
      }
    ]);
    
    const ordersCount = await Order.countDocuments({ 
      storeId: { $in: storeIds },
      createdAt: { $gte: startDate },
      status: { $in: ['completed', 'delivered'] }
    });
    
    const productsCount = await Product.countDocuments({ 
      storeId: { $in: storeIds },
      status: 'active'
    });
    
    const currentRevenue = revenueAgg[0]?.total || 0;
    const avgOrderValue = ordersCount > 0 ? currentRevenue / ordersCount : 0;
    
    res.json({
      success: true,
      data: {
        revenue: currentRevenue,
        netProfit: currentRevenue * 0.7, // Assuming 30% costs
        newOrders: ordersCount,
        newCustomers: 0, // You can implement customer tracking
        conversionRate: 4.8,
        avgOrderValue: avgOrderValue,
        totalProducts: productsCount,
        refunds: 0,
        revenueChange: 24.5,
        ordersChange: 32.1,
        avgOrderValueChange: 8.5
      }
    });
    
  } catch (error) {
    console.error('❌ Dashboard stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to load dashboard statistics'
    });
  }
});
// Add this test endpoint in server.js
app.post('/api/test-product', verifyToken, upload.array('images', 10), async (req, res) => {
  try {
    console.log('✅ Test endpoint hit');
    console.log('📝 Body:', req.body);
    console.log('📁 Files:', req.files);
    console.log('👤 User ID:', req.userId);
    
    res.json({
      success: true,
      message: 'Test endpoint working',
      data: {
        body: req.body,
        files: req.files,
        userId: req.userId
      }
    });
  } catch (error) {
    console.error('Test endpoint error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});
// Recent orders
app.get('/api/dashboard/orders', verifyToken, async (req, res) => {
  try {
    const { limit = 5 } = req.query;
    const userId = req.userId;
    
    // Get user's stores
    const stores = await Store.find({ ownerId: userId });
    const storeIds = stores.map(store => store._id);
    
    const orders = await Order.find({ storeId: { $in: storeIds } })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .populate('userId', 'name email');
    
    const formattedOrders = orders.map(order => ({
      id: order.orderId,
      customer: order.customer?.name || order.userId?.name || 'Unknown Customer',
      product: order.items.length > 0 
        ? order.items[0].name + (order.items.length > 1 ? ` +${order.items.length - 1} more` : '')
        : 'No items',
      amount: order.total,
      status: order.status,
      date: formatRelativeTime(order.createdAt),
      avatar: getAvatarEmoji(order.customer?.name || order.userId?.name)
    }));
    
    res.json({
      success: true,
      data: formattedOrders
    });
    
  } catch (error) {
    console.error('❌ Dashboard orders error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to load orders'
    });
  }
});

// Top products
app.get('/api/dashboard/top-products', verifyToken, async (req, res) => {
  try {
    const userId = req.userId;
    
    // Get user's stores
    const stores = await Store.find({ ownerId: userId });
    const storeIds = stores.map(store => store._id);
    
    const products = await Product.find({ 
      storeId: { $in: storeIds },
      status: 'active'
    })
      .sort({ salesCount: -1, revenue: -1 })
      .limit(5)
      .select('name salesCount revenue images');
    
    const formattedProducts = products.map(product => {
      const growth = Math.random() > 0.3 ? '+' + (Math.random() * 30 + 5).toFixed(0) + '%' : '-%';
      
      return {
        name: product.name,
        sales: product.salesCount,
        revenue: product.revenue,
        growth,
        image: product.images?.[0] || null
      };
    });
    
    res.json({
      success: true,
      data: formattedProducts
    });
    
  } catch (error) {
    console.error('❌ Dashboard top-products error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to load top products'
    });
  }
});

// Revenue trend
app.get('/api/dashboard/revenue-trend', verifyToken, async (req, res) => {
  try {
    const { range = '7d' } = req.query;
    const userId = req.userId;
    
    // Get user's stores
    const stores = await Store.find({ ownerId: userId });
    const storeIds = stores.map(store => store._id);
    
    let days = 7;
    switch(range) {
      case '7d': days = 7; break;
      case '30d': days = 30; break;
      case '90d': days = 90; break;
      case '1y': days = 365; break;
    }
    
    const data = [];
    const now = new Date();
    
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      
      const startOfDay = new Date(date.setHours(0, 0, 0, 0));
      const endOfDay = new Date(date.setHours(23, 59, 59, 999));
      
      const revenueAgg = await Order.aggregate([
        { 
          $match: { 
            storeId: { $in: storeIds },
            createdAt: { $gte: startOfDay, $lte: endOfDay },
            status: { $in: ['completed', 'delivered'] },
            'payment.status': 'completed'
          } 
        },
        { 
          $group: { 
            _id: null, 
            revenue: { $sum: '$total' },
            orders: { $sum: 1 }
          } 
        }
      ]);
      
      const label = range === '7d' 
        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()]
        : range === '30d' || range === '90d'
        ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      
      data.push({
        label,
        revenue: revenueAgg[0]?.revenue || 0,
        orders: revenueAgg[0]?.orders || 0
      });
    }
    
    res.json({
      success: true,
      data: data
    });
    
  } catch (error) {
    console.error('❌ Dashboard revenue-trend error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to load revenue trend'
    });
  }
});



// ==================== ORDER ROUTES ====================

// Delete order
app.delete('/api/orders/:orderId', verifyToken, async (req, res) => {
  try {
    const userId = req.userId;
    
    // Get user's stores
    const stores = await Store.find({ ownerId: userId });
    const storeIds = stores.map(store => store._id);
    
    const order = await Order.findOneAndDelete({ 
      orderId: req.params.orderId,
      storeId: { $in: storeIds }
    });
    
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found or unauthorized'
      });
    }
    
    res.json({
      success: true,
      message: 'Order deleted successfully'
    });
    
  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete order'
    });
  }
});

// ==================== INITIALIZE DEMO DATA ====================

const initializeDemoData = async () => {
  try {
    // Check if we need to create demo data
    const userCount = await User.countDocuments();
    const storeCount = await Store.countDocuments();
    const productCount = await Product.countDocuments();
    const orderCount = await Order.countDocuments();
    
    console.log('📊 Database status:', {
      users: userCount,
      stores: storeCount,
      products: productCount,
      orders: orderCount
    });
    
    if (userCount === 0) {
      // Create admin user
      const adminUser = await User.create({
        name: 'Admin User',
        email: 'admin@example.com',
        password: 'admin123',
        role: 'admin'
      });
      
      console.log('✅ Demo admin user created');
      console.log('📧 Email: admin@example.com');
      console.log('🔑 Password: admin123');
    }
    
    // Create test user with store
    const testUser = await User.findOne({ email: 'test@example.com' });
    if (!testUser) {
      const newUser = await User.create({
        name: 'Test User',
        email: 'test@example.com',
        password: 'test123',
        role: 'user'
      });
      
      // Create a demo store for test user
      const demoStore = await Store.create({
        owner: newUser._id,
        storeName: 'My Awesome Store',
        storeSlug: 'my-awesome-store-' + Math.random().toString(36).substr(2, 5),
        description: 'A demo store for testing',
        contactEmail: 'test@example.com',
        storeType: 'digital',
        status: 'active',
        isPublished: true
      });
      
      await User.findByIdAndUpdate(newUser._id, {
        role: 'store_owner',
        hasStore: true,
        storeId: demoStore._id,
        storeSlug: demoStore.storeSlug
      });
      
      console.log('✅ Demo store user created');
      console.log('📧 Email: test@example.com');
      console.log('🔑 Password: test123');
      console.log('🏪 Store URL: http://localhost:3000/store/' + demoStore.storeSlug);
    }
    
    if (productCount === 0) {
      // Get any store to add products to
      const store = await Store.findOne();
      if (store) {
        const demoProducts = [
          {
            name: 'Premium UI Kit',
            description: 'A modern UI kit with beautiful components',
            price: 79.99,
            comparePrice: 129.99,
            store: store._id,
            owner: store.owner,
            categories: ['ui-kit', 'design'],
            tags: ['premium', 'ui', 'design'],
            type: 'digital',
            status: 'active',
            stock: 100,
            salesCount: 342,
            revenue: 27338.58
          },
          {
            name: 'Crypto Dashboard Template',
            description: 'Complete crypto trading dashboard template',
            price: 149.99,
            comparePrice: 199.99,
            store: store._id,
            owner: store.owner,
            categories: ['template', 'dashboard'],
            tags: ['crypto', 'dashboard', 'trading'],
            type: 'digital',
            status: 'active',
            stock: 50,
            salesCount: 156,
            revenue: 23398.44
          }
        ];
        
        await Product.insertMany(demoProducts);
        console.log(`✅ ${demoProducts.length} demo products created`);
        
        // Update store product count
        await Store.findByIdAndUpdate(store._id, {
          productCount: demoProducts.length
        });
      }
    }
    
    if (orderCount === 0) {
      // Get a store and products to create demo orders
      const store = await Store.findOne();
      const products = await Product.find().limit(2);
      
      if (store && products.length > 0) {
        const demoOrders = [];
        const customerNames = ['Alex Johnson', 'Sarah Miller', 'Mike Wilson', 'Emma Davis'];
        const statuses = ['completed', 'processing', 'pending'];
        
        for (let i = 0; i < 5; i++) {
          const customerName = customerNames[Math.floor(Math.random() * customerNames.length)];
          const product = products[Math.floor(Math.random() * products.length)];
          const quantity = Math.floor(Math.random() * 3) + 1;
          const amount = product.price * quantity;
          const status = statuses[Math.floor(Math.random() * statuses.length)];
          
          demoOrders.push({
            orderId: 'ORD-' + Date.now() + '-' + i,
            storeId: store._id,
            userId: store.owner,
            customer: {
              name: customerName,
              email: `${customerName.toLowerCase().replace(' ', '.')}@example.com`
            },
            items: [{
              productId: product._id,
              name: product.name,
              price: product.price,
              quantity: quantity,
              subtotal: amount
            }],
            subtotal: amount,
            total: amount,
            status: status,
            payment: {
              method: ['credit_card', 'paypal', 'stripe'][Math.floor(Math.random() * 3)],
              status: status === 'completed' ? 'completed' : 'pending'
            }
          });
        }
        
        await Order.insertMany(demoOrders);
        console.log(`✅ ${demoOrders.length} demo orders created`);
        
        // Update store order count and revenue
        const revenueAgg = await Order.aggregate([
          { $match: { storeId: store._id, status: 'completed' } },
          { $group: { _id: null, total: { $sum: '$total' } } }
        ]);
        
        await Store.findByIdAndUpdate(store._id, {
          orderCount: demoOrders.length,
          revenue: revenueAgg[0]?.total || 0
        });
      }
    }
    
  } catch (error) {
    console.error('Error initializing demo data:', error);
  }
};

// ==================== ERROR HANDLING ====================

// Debug route to check stores and products
app.get('/api/debug/:slug', async (req, res) => {
  try {
    const store = await Store.findOne({ storeSlug: req.params.slug });
    
    if (!store) {
      return res.json({
        success: false,
        message: 'Store not found'
      });
    }
    
    const products = await Product.find({ store: store._id });
    const user = await User.findById(store.ownerId);
    
    res.json({
      success: true,
      data: {
        store,
        products: {
          count: products.length,
          items: products
        },
        owner: {
          name: user?.name,
          email: user?.email
        }
      }
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Store creation route - add logging
app.post('/api/stores/create', verifyToken, upload.fields([
  { name: 'logo', maxCount: 1 },
  { name: 'banner', maxCount: 1 }
]), async (req, res) => {
  try {
    const userId = req.userId;
    const storeData = req.body;

    console.log('📝 Store creation request received:', {
      userId,
      storeName: storeData.storeName,
      storeType: storeData.storeType
    });

    // Generate store slug
    const storeSlug = generateStoreSlug(storeData.storeName);

    // Check if slug already exists
    const existingStore = await Store.findOne({ storeSlug });
    if (existingStore) {
      console.log('❌ Store slug already exists:', storeSlug);
      return res.status(400).json({
        success: false,
        error: 'Store URL already taken. Please choose a different name.'
      });
    }

    // Handle file uploads
    const branding = {};
    if (req.files?.logo) {
      branding.logo = `/uploads/${req.files.logo[0].filename}`;
    }
    if (req.files?.banner) {
      branding.banner = `/uploads/${req.files.banner[0].filename}`;
    }

    // Parse JSON fields
    let theme = {};
    let paymentMethods = {};
    let features = {};
    
    try {
      theme = storeData.theme ? JSON.parse(storeData.theme) : {};
      paymentMethods = storeData.paymentMethods ? JSON.parse(storeData.paymentMethods) : {};
      features = storeData.features ? JSON.parse(storeData.features) : {};
    } catch (parseError) {
      console.error('Error parsing JSON fields:', parseError);
    }

    console.log('🛠️ Creating store with data:', {
      ownerId: userId,
      storeName: storeData.storeName,
      storeSlug,
      branding
    });

    // Create store
    const store = await Store.create({
      ownerId: userId,
      storeName: storeData.storeName,
      storeSlug,
      description: storeData.description,
      contactEmail: storeData.contactEmail,
      storeType: storeData.storeType || 'digital',
      theme,
      features,
      paymentMethods,
      branding,
      status: 'active',
      isPublished: true
    });

    console.log('✅ Store created:', store._id);

    // Update user role and store info
    await User.findByIdAndUpdate(userId, {
      role: 'store_owner',
      hasStore: true,
      storeId: store._id,
      storeSlug: store.storeSlug
    });

    console.log('✅ User updated with store info');

    res.status(201).json({
      success: true,
      message: 'Store created successfully!',
      data: { 
        store,
        storeUrl: `http://localhost:3000/store/${store.storeSlug}`
      }
    });

  } catch (error) {
    console.error('❌ Error creating store:', error);
    
    // Clean up uploaded files if error occurred
    if (req.files) {
      Object.values(req.files).forEach(files => {
        files.forEach(file => {
          fs.unlink(file.path, (err) => {
            if (err) console.error('Error deleting file:', err);
          });
        });
      });
    }
    
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      error: `File upload error: ${err.message}`
    });
  }
  
  res.status(500).json({
    success: false,
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found'
  });
});

// ==================== START SERVER ====================

const PORT = process.env.PORT || 5000;

app.listen(PORT, async () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🔑 API Test: http://localhost:${PORT}/api/test`);
  
  // Initialize demo data after a short delay
  setTimeout(initializeDemoData, 2000);
});