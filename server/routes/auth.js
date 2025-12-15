// server/routes/auth.js
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { auth } = require('../middleware/auth');

// @route   POST /api/auth/register
// @desc    Register user
router.post('/register', authController.register);

// @route   POST /api/auth/login
// @desc    Login user
router.post('/login', authController.login);

// @route   GET /api/auth/me
// @desc    Get current user
router.get('/me', auth, authController.getMe);

// @route   POST /api/auth/logout
// @desc    Logout user
router.post('/logout', auth, authController.logout);

module.exports = router;