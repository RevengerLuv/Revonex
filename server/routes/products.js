
const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const { auth, isStoreOwner } = require('../middleware/auth');
const upload = require('../config/cloudinary');

// @route   POST /api/products
// @desc    Create a new product
router.post('/', auth, upload.array('images', 10), productController.createProduct);

// @route   GET /api/products
// @desc    Get all products (with filters)
router.get('/', productController.getAllProducts);

// @route   GET /api/products/:id
// @desc    Get product by ID
router.get('/:id', productController.getProductById);

// @route   PUT /api/products/:id
// @desc    Update product
router.put('/:id', auth, isStoreOwner, upload.array('images', 10), productController.updateProduct);

// @route   DELETE /api/products/:id
// @desc    Delete product
router.delete('/:id', auth, isStoreOwner, productController.deleteProduct);

// @route   GET /api/products/store/:storeId
// @desc    Get products by store
router.get('/store/:storeId', productController.getProductsByStore);

// @route   POST /api/products/:id/upload-images
// @desc    Upload product images
router.post('/:id/upload-images', auth, isStoreOwner, upload.array('images', 10), productController.uploadImages);

module.exports = router;