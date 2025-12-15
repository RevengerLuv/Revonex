const Product = require('../models/Products');
const Store = require('../models/Store');
const mongoose = require('mongoose');
const slugify = require('slugify');

// Create product
exports.createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      shortDescription,
      price,
      comparePrice,
      cost,
      sku,
      barcode,
      variants,
      categories,
      tags,
      type,
      status,
      visibility,
      stock,
      lowStockThreshold,
      weight,
      dimensions,
      seoTitle,
      seoDescription,
      seoKeywords,
      customFields,
      storeId
    } = req.body;

    // Validate required fields
    if (!name || !price) {
      return res.status(400).json({
        success: false,
        error: 'Product name and price are required'
      });
    }

    // Check if user has access to the store
    const store = await Store.findById(storeId);

    if (!store) {
      return res.status(404).json({
        success: false,
        error: 'Store not found'
      });
    }

    const isOwner = store.owner.toString() === req.user._id.toString();
    const isMember = store.members.some(member => member.user.toString() === req.user._id.toString() && ['admin', 'editor'].includes(member.role));

    if (!isOwner && !isMember) {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to add products to this store'
      });
    }

    // Generate slug
    const slug = slugify(name, {
      lower: true,
      strict: true,
      trim: true
    });

    // Check if slug exists in same store
    const existingProduct = await Product.findOne({ slug, store: storeId });
    if (existingProduct) {
      return res.status(400).json({
        success: false,
        error: 'Product with this name already exists in this store'
      });
    }

    // Parse JSON fields
    let parsedVariants = [];
    if (variants) {
      try {
        parsedVariants = JSON.parse(variants);
      } catch (e) {
        console.error('Error parsing variants:', e);
      }
    }

    let parsedCategories = '';
    if (categories) {
      try {
        const categoriesArray = JSON.parse(categories);
        // Use the first category if array is not empty, otherwise use empty string
        parsedCategories = Array.isArray(categoriesArray) && categoriesArray.length > 0 ? categoriesArray[0] : '';
      } catch (e) {
        console.error('Error parsing categories:', e);
        parsedCategories = '';
      }
    }

    let parsedTags = [];
    if (tags) {
      try {
        parsedTags = JSON.parse(tags);
      } catch (e) {
        console.error('Error parsing tags:', e);
      }
    }

    let parsedDimensions = {};
    if (dimensions) {
      try {
        parsedDimensions = JSON.parse(dimensions);
      } catch (e) {
        console.error('Error parsing dimensions:', e);
      }
    }

    let parsedCustomFields = [];
    if (customFields) {
      try {
        parsedCustomFields = JSON.parse(customFields);
      } catch (e) {
        console.error('Error parsing custom fields:', e);
      }
    }

    // Handle uploaded images
    const images = req.files ? req.files.map(file => file.path) : [];

    // Create product
    const product = await Product.create({
      store: storeId,
      name,
      slug,
      description: description || '',
      shortDescription: shortDescription || '',
      price: parseFloat(price),
      comparePrice: comparePrice ? parseFloat(comparePrice) : undefined,
      cost: cost ? parseFloat(cost) : undefined,
      sku,
      barcode,
      variants: parsedVariants,
      category: parsedCategories,
      tags: parsedTags,
      images,
      type: type || 'digital',
      status: status || 'draft',
      visibility: visibility || 'public',
      stock: stock ? parseInt(stock) : 0,
      lowStockThreshold: lowStockThreshold ? parseInt(lowStockThreshold) : 10,
      weight: weight ? parseFloat(weight) : undefined,
      dimensions: parsedDimensions,
      seo: {
        title: seoTitle,
        description: seoDescription,
        keywords: seoKeywords ? seoKeywords.split(',').map(k => k.trim()) : []
      },
      customFields: parsedCustomFields,
      meta: {
        createdBy: req.user._id,
        updatedBy: req.user._id
      }
    });

    res.status(201).json({
      success: true,
      data: product,
      message: 'Product created successfully'
    });

  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create product'
    });
  }
};

// Get all products
exports.getAllProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      category,
      type,
      status,
      minPrice,
      maxPrice,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const query = { visibility: 'public' };

    // Search
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $regex: search, $options: 'i' } }
      ];
    }

    // Filters
    if (category) query.categories = category;
    if (type) query.type = type;
    if (status) query.status = status;
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = parseFloat(minPrice);
      if (maxPrice) query.price.$lte = parseFloat(maxPrice);
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

    const [products, total] = await Promise.all([
      Product.find(query)
        .populate('store', 'storeName storeSlug logo')
        .populate('meta.createdBy', 'name')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit)),
      Product.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: products,
      meta: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch products'
    });
  }
};

// Get product by ID
exports.getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate('store', 'storeName storeSlug logo theme')
      .populate('meta.createdBy', 'name')
      .populate('reviews.user', 'name avatar');

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    // Increment views
    product.views += 1;
    await product.save();

    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch product'
    });
  }
};

// Get products by store
exports.getProductsByStore = async (req, res) => {
  try {
    const { storeId } = req.params;
    const { page = 1, limit = 10, status } = req.query;

    const query = { store: storeId };
    if (status) query.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [products, total] = await Promise.all([
      Product.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Product.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: products,
      meta: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching store products:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch store products'
    });
  }
};

// Update product
exports.updateProduct = async (req, res) => {
  try {
    const productId = req.params.id;
    const userId = req.user._id;

    // Find product
    const product = await Product.findById(productId)
      .populate('store', 'owner');

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    // Check ownership
    if (product.store.owner.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to update this product'
      });
    }

    const updates = { ...req.body };

    // Update slug if name changed
    if (updates.name && updates.name !== product.name) {
      updates.slug = slugify(updates.name, {
        lower: true,
        strict: true,
        trim: true
      });

      // Check slug uniqueness in same store
      const slugExists = await Product.findOne({
        slug: updates.slug,
        store: product.store._id,
        _id: { $ne: product._id }
      });

      if (slugExists) {
        return res.status(400).json({
          success: false,
          error: 'Product name already exists in this store'
        });
      }
    }

    // Parse JSON fields
    if (updates.variants) {
      try {
        updates.variants = JSON.parse(updates.variants);
      } catch (e) {
        console.error('Error parsing variants:', e);
      }
    }

    if (updates.categories) {
      try {
        updates.categories = JSON.parse(updates.categories);
      } catch (e) {
        console.error('Error parsing categories:', e);
      }
    }

    if (updates.tags) {
      try {
        updates.tags = JSON.parse(updates.tags);
      } catch (e) {
        console.error('Error parsing tags:', e);
      }
    }

    // Handle images
    if (req.files && req.files.length > 0) {
      const newImages = req.files.map(file => file.path);
      
      if (updates.replaceImages === 'true') {
        updates.images = newImages;
      } else {
        updates.images = [...product.images, ...newImages];
      }
    }

    // Update meta
    updates.meta = {
      ...product.meta,
      updatedAt: Date.now(),
      updatedBy: userId
    };

    // Update product
    const updatedProduct = await Product.findByIdAndUpdate(
      productId,
      updates,
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      data: updatedProduct,
      message: 'Product updated successfully'
    });
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update product'
    });
  }
};

// Delete product
exports.deleteProduct = async (req, res) => {
  try {
    const productId = req.params.id;
    const userId = req.user._id;

    // Find product
    const product = await Product.findById(productId)
      .populate('store', 'owner');

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    // Check ownership
    if (product.store.owner.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to delete this product'
      });
    }

    // Soft delete
    product.status = 'archived';
    await product.save();

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete product'
    });
  }
};

// Upload product images
exports.uploadImages = async (req, res) => {
  try {
    const productId = req.params.id;
    const userId = req.user._id;

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please upload at least one image'
      });
    }

    // Find product
    const product = await Product.findById(productId)
      .populate('store', 'owner');

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found'
      });
    }

    // Check ownership
    if (product.store.owner.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to update this product'
      });
    }

    // Add new images
    const newImages = req.files.map(file => file.path);
    product.images = [...product.images, ...newImages];
    await product.save();

    res.json({
      success: true,
      data: { images: product.images },
      message: 'Images uploaded successfully'
    });
  } catch (error) {
    console.error('Error uploading images:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to upload images'
    });
  }
};