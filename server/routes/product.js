const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const { auth } = require('../middleware/auth');
const { isOwner, hasRole } = require('../middleware/store');
const upload = require('../middleware/upload');

// Create a new product
router.post('/', auth, upload.array('images', 10), productController.createProduct);

// Get all products
router.get('/', productController.getAllProducts);

// Get a single product by ID
router.get('/:id', productController.getProductById);

// Get all products in a store
router.get('/store/:storeId', productController.getProductsByStore);

// Update a product
router.put('/:id', auth, isOwner, upload.array('images', 10), productController.updateProduct);

// Delete a product
router.delete('/:id', auth, isOwner, productController.deleteProduct);

module.exports = router;