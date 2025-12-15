const Store = require('../models/Store');
const Product = require('../models/Products');
const slugify = require('slugify');

// Create store
exports.createStore = async (req, res) => {
  try {
    const { storeName, description, contactEmail, theme } = req.body;
    const logo = req.files?.find(f => f.fieldname === 'logo');
    const banner = req.files?.find(f => f.fieldname === 'banner');

    // Generate slug
    const storeSlug = slugify(storeName, {
      lower: true,
      strict: true,
      trim: true
    });

    // Check if slug already exists
    const existingStore = await Store.findOne({ storeSlug });
    if (existingStore) {
      return res.status(400).json({
        success: false,
        error: 'Store name already taken'
      });
    }

    // Create store
    const store = await Store.create({
      owner: req.user.id,
      storeName,
      storeSlug,
      description,
      contactEmail,
      logo: logo ? logo.path : null,
      banner: banner ? banner.path : null,
      theme: {
        primaryColor: theme?.primaryColor || '#3B82F6',
        secondaryColor: theme?.secondaryColor || '#1E40AF',
        fontFamily: theme?.fontFamily || 'Inter'
      },
      settings: {
        currency: 'USD',
        language: 'en',
        autoDigitalDelivery: true,
        requireLoginToPurchase: false
      }
    });

    // Add store to user's stores
    req.user.stores.push(store._id);
    await req.user.save();

    // Update user role if needed
    if (req.user.role === 'user') {
      req.user.role = 'store_owner';
      await req.user.save();
    }

    res.status(201).json({
      success: true,
      message: 'Store created successfully',
      data: { store }
    });
  } catch (error) {
    console.error('Error creating store:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create store',
      message: error.message
    });
  }
};

// Get store by slug
exports.getStoreBySlug = async (req, res) => {
  try {
    const { slug } = req.params;
    console.log('Fetching store with slug:', slug);

    const store = await Store.findOne({
      storeSlug: slug,
      isActive: true,
      isBanned: false
    })
      .populate('owner', 'name avatar')
      .select('-settings -isBanned');

    console.log('Store found:', store ? 'Yes' : 'No');
    if (store) {
      console.log('Store details:', {
        storeName: store.storeName,
        storeSlug: store.storeSlug,
        isActive: store.isActive,
        isBanned: store.isBanned,
        analytics: store.analytics
      });
    }

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    // Initialize analytics if not exists
    if (!store.analytics) {
      store.analytics = {
        totalViews: 0,
        totalSales: 0,
        revenue: 0
      };
    }

    // Increment view count
    store.analytics.totalViews += 1;
    await store.save();

    // Get store products
    const products = await Product.find({
      store: store._id,
      isActive: true
    }).select('name price images category type slug');

    console.log('Products found:', products.length);

    // Remove analytics from store object before sending to frontend
    const storeData = store.toObject();
    delete storeData.analytics;

    res.json({
      success: true,
      data: {
        store: storeData,
        products
      }
    });
  } catch (error) {
    console.error('Detailed error in getStoreBySlug:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch store',
      message: error.message
    });
  }
};

// Get user's stores
exports.getMyStores = async (req, res) => {
  try {
    const stores = await Store.find({ owner: req.user.id })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: { stores }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch stores'
    });
  }
};

// Update store
exports.updateStore = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Check ownership
    const store = await Store.findOne({
      _id: id,
      owner: req.user.id
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    // Update slug if store name changed
    if (updates.storeName && updates.storeName !== store.storeName) {
      updates.storeSlug = slugify(updates.storeName, {
        lower: true,
        strict: true,
        trim: true
      });

      // Check if new slug exists
      const slugExists = await Store.findOne({
        storeSlug: updates.storeSlug,
        _id: { $ne: store._id }
      });

      if (slugExists) {
        return res.status(400).json({
          success: false,
          error: 'Store name already taken'
        });
      }
    }

    // Update store
    Object.keys(updates).forEach(key => {
      store[key] = updates[key];
    });

    await store.save();

    res.json({
      success: true,
      message: 'Store updated successfully',
      data: { store }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to update store'
    });
  }
};

// Delete store
exports.deleteStore = async (req, res) => {
  try {
    const { id } = req.params;

    // Check ownership
    const store = await Store.findOne({
      _id: id,
      owner: req.user.id
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    // Soft delete
    store.isActive = false;
    await store.save();

    res.json({
      success: true,
      message: 'Store deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to delete store'
    });
  }
};

// Upload store logo
exports.uploadLogo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'Please upload an image'
      });
    }

    // Check ownership
    const store = await Store.findOne({
      _id: id,
      owner: req.user.id
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    // Update logo
    store.logo = req.file.path;
    await store.save();

    res.json({
      success: true,
      message: 'Logo uploaded successfully',
      data: { logo: store.logo }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to upload logo'
    });
  }
};

// Get store analytics
exports.getStoreAnalytics = async (req, res) => {
  try {
    const { id } = req.params;

    // Check ownership
    const store = await Store.findOne({
      _id: id,
      owner: req.user.id
    }).select('analytics storeName');

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    // Get recent orders
    const recentOrders = await Order.find({ store: store._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('orderId total status createdAt');

    // Get top products
    const topProducts = await Product.find({ store: store._id })
      .sort({ salesCount: -1 })
      .limit(5)
      .select('name price salesCount');

    // Calculate conversion rate
    const conversionRate = store.analytics.totalViews > 0
      ? ((store.analytics.totalSales / store.analytics.totalViews) * 100).toFixed(2)
      : 0;

    res.json({
      success: true,
      data: {
        storeName: store.storeName,
        analytics: store.analytics,
        conversionRate,
        recentOrders,
        topProducts
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch analytics'
    });
  }
};