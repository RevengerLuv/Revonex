// server/controllers/paymentController.js
const Razorpay = require('razorpay');
const crypto = require('crypto');
const Order = require('../models/Order');

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_SECRET
});

// Create Razorpay Order
exports.createRazorpayOrder = async (req, res) => {
  try {
    const { orderId, storeId } = req.body;
    const order = await Order.findOne({ orderId, store: storeId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const options = {
      amount: Math.round(order.total * 100), // Convert to paise
      currency: order.currency || 'INR',
      receipt: order.orderId,
      payment_capture: 1,
      notes: {
        orderId: order.orderId,
        storeId: storeId
      }
    };

    const razorpayOrder = await razorpay.orders.create(options);
    
    res.json({
      success: true,
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      key: process.env.RAZORPAY_KEY_ID
    });
  } catch (error) {
    console.error('Razorpay order error:', error);
    res.status(500).json({ error: error.message || 'Failed to create order' });
  }
};

// Verify Razorpay Payment
exports.verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    
    // Create signature
    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_SECRET)
      .update(body.toString())
      .digest('hex');

    // Verify signature
    const isAuthentic = expectedSignature === razorpay_signature;

    if (!isAuthentic) {
      return res.status(400).json({ 
        success: false, 
        error: 'Payment verification failed' 
      });
    }

    // Get order details from Razorpay
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    
    // Find and update order
    const order = await Order.findOne({ 
      orderId: payment.notes?.orderId 
    });

    if (order) {
      order.paymentStatus = 'paid';
      order.status = 'completed';
      order.paymentDetails = {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        payment_method: payment.method
      };
      
      // Handle digital delivery
      if (order.deliveryType === 'digital') {
        await handleDigitalDelivery(order);
        order.deliveryStatus = 'delivered';
      }
      
      await order.save();
      
      // Send confirmation email
      await sendOrderConfirmation(order);
    }

    res.json({
      success: true,
      message: 'Payment verified successfully',
      orderId: order?.orderId
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get payment status
exports.getPaymentStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findOne({ orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json({
      success: true,
      status: order.paymentStatus,
      order: {
        id: order.orderId,
        total: order.total,
        items: order.items
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Create UPI Payment
exports.createUPIPayment = async (req, res) => {
  try {
    const { orderId, storeId, upiId } = req.body;
    const order = await Order.findOne({ orderId, store: storeId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Generate UPI payment link
    const upiPayment = {
      upiId: upiId || 'test@razorpay',
      amount: order.total,
      currency: 'INR',
      paymentUrl: `upi://pay?pa=${upiId || 'test@razorpay'}&pn=${encodeURIComponent(order.store.name)}&am=${order.total}&cu=INR&tn=Order:${order.orderId}`
    };

    res.json({
      success: true,
      payment: upiPayment
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Create Crypto Payment (Mock for testing)
exports.createCryptoPayment = async (req, res) => {
  try {
    const { orderId, storeId } = req.body;
    const order = await Order.findOne({ orderId, store: storeId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Mock crypto payment for testing
    const cryptoPayment = {
      paymentId: `crypto_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      orderId: order.orderId,
      amount: order.total,
      cryptocurrency: 'BTC',
      status: 'pending',
      paymentAddress: '1F1tAaz5x1HUXrCNLbtMDqcw6o5GNn4xqX', // Test BTC address
      paymentUrl: `http://localhost:3000/payment/crypto/${order.orderId}`,
      instructions: 'For testing: This is a mock crypto payment'
    };

    // Save crypto payment details to order
    order.paymentDetails = cryptoPayment;
    await order.save();

    res.json({
      success: true,
      payment: cryptoPayment
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Helper functions
async function handleDigitalDelivery(order) {
  // Generate download links for digital products
  for (const item of order.items) {
    if (item.product && item.product.type === 'digital') {
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      
      item.digitalDownload = {
        url: `${process.env.CLIENT_URL}/download/${token}`,
        token,
        expiresAt,
        downloads: 0,
        maxDownloads: 3
      };
    }
  }
}

async function sendOrderConfirmation(order) {
  // Email sending logic (simplified for testing)
  console.log(`Order ${order.orderId} confirmed. Email would be sent to ${order.customer.email}`);
}