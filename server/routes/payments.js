// server/routes/payments.js
const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { auth } = require('../middleware/auth');

// @route   POST /api/payments/razorpay/create
// @desc    Create Razorpay order
router.post('/razorpay/create', paymentController.createRazorpayOrder);

// @route   POST /api/payments/razorpay/verify
// @desc    Verify Razorpay payment
router.post('/razorpay/verify', paymentController.verifyPayment);

// @route   GET /api/payments/status/:orderId
// @desc    Get payment status
router.get('/status/:orderId', paymentController.getPaymentStatus);

// @route   POST /api/payments/upi/create
// @desc    Create UPI payment
router.post('/upi/create', paymentController.createUPIPayment);

// @route   POST /api/payments/crypto/create
// @desc    Create crypto payment (mock for testing)
router.post('/crypto/create', paymentController.createCryptoPayment);

module.exports = router;