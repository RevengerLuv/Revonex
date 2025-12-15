// server/routes/stores.js
const express = require('express');
const router = express.Router();
const storeController = require('../controllers/storeController');
const { auth, isStoreOwner } = require('../middleware/auth');

module.exports = function(upload) {
  // @route   POST /api/stores
  // @desc    Create a new store
  router.post('/', auth, upload.any(), storeController.createStore);

  // @route   GET /api/stores/my-stores
  // @desc    Get user's stores
  router.get('/my-stores', auth, storeController.getMyStores);

  // @route   GET /api/stores/:slug
  // @desc    Get store by slug
  router.get('/:slug', storeController.getStoreBySlug);

  // @route   PUT /api/stores/:id
  // @desc    Update store
  router.put('/:id', auth, isStoreOwner, storeController.updateStore);

  // @route   DELETE /api/stores/:id
  // @desc    Delete store
  router.delete('/:id', auth, isStoreOwner, storeController.deleteStore);

  // @route   POST /api/stores/:id/upload-logo
  // @desc    Upload store logo
  router.post('/:id/upload-logo', auth, isStoreOwner, upload.single('logo'), storeController.uploadLogo);

  return router;
};