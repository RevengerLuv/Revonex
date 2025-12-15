// server/models/Product.js
const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  store: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Store',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  slug: {
    type: String,
    required: true,
    unique: true
  },
  description: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true
  },
  compareAtPrice: {
    type: Number
  },
  images: [{
    type: String,
    required: true
  }],
  category: {
    type: String,
    required: true
  },
  tags: [String],
  type: {
    type: String,
    enum: ['digital', 'physical', 'service'],
    default: 'digital'
  },
  digitalFile: {
    url: String,
    fileName: String,
    fileSize: Number
  },
  stock: {
    type: Number,
    default: 0
  },
  isUnlimitedStock: {
    type: Boolean,
    default: false
  },
  variations: [{
    name: String,
    options: [String],
    priceAdjustment: Number
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  salesCount: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Product', productSchema);