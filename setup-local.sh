#!/bin/bash

echo "🚀 Setting up Marketplace with Razorpay Only..."

# Create project
mkdir -p marketplace-local
cd marketplace-local

# Backend setup
echo "📦 Setting up backend..."
mkdir server
cd server
npm init -y

# Install backend deps
npm install express mongoose bcryptjs jsonwebtoken dotenv cors multer cloudinary razorpay nodemailer express-validator express-rate-limit helmet crypto axios socket.io slugify
npm install --save-dev nodemon

# Create basic files
cat > server.js << 'EOF'
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/marketplace', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ MongoDB Connected'))
.catch(err => console.error('❌ MongoDB Connection Error:', err));

// Test route
app.get('/api/test', (req, res) => {
  res.json({ message: 'Backend is running!' });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', time: new Date() });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
EOF

# Create .env file
cat > .env << 'EOF'
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/marketplace
JWT_SECRET=local_dev_secret_123
CLIENT_URL=http://localhost:3000
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxx
EOF

cd ..

# Frontend setup
echo "🎨 Setting up frontend..."
npx create-react-app client
cd client

# Remove default files
rm -f src/App.css src/index.css src/logo.svg

# Install deps
npm install axios react-router-dom react-hot-toast react-hook-form chart.js react-chartjs-2 date-fns framer-motion react-icons react-dropzone
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p

# Update Tailwind config
cat > tailwind.config.js << 'EOF'
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          500: '#3b82f6',
          600: '#2563eb',
        }
      },
    },
  },
  plugins: [],
}
EOF

# Create index.css
echo '@tailwind base; @tailwind components; @tailwind utilities;' > src/index.css

# Create simple App.js
cat > src/App.js << 'EOF'
import React from 'react';
import { Toaster } from 'react-hot-toast';

function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Toaster />
      <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            🛍️ Marketplace (Local Testing)
          </h1>
          <p className="text-lg text-gray-600 mb-8">
            Backend: http://localhost:5001 | Frontend: http://localhost:3000
          </p>
          
          <div className="bg-white rounded-lg shadow-md p-8 max-w-2xl mx-auto">
            <h2 className="text-2xl font-semibold mb-4">✅ Setup Complete!</h2>
            <div className="text-left space-y-4">
              <p>🎯 <strong>Backend is running on port 5000</strong></p>
              <p>🎯 <strong>Frontend is running on port 3000</strong></p>
              <p>💡 <strong>Next steps:</strong></p>
              <ul className="list-disc pl-5 space-y-2">
                <li>1. Make sure MongoDB is running: <code>mongod</code></li>
                <li>2. Start backend: <code>cd server && npm run dev</code></li>
                <li>3. Start frontend: <code>cd client && npm start</code></li>
                <li>4. Test API: <a href="http://localhost:5001/health" className="text-blue-600">http://localhost:5001/health</a></li>
                <li>5. Open app: <a href="http://localhost:3000" className="text-blue-600">http://localhost:3000</a></li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
EOF

# Create .env file
cat > .env << 'EOF'
REACT_APP_API_URL=http://localhost:5001/api
REACT_APP_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
EOF

echo ""
echo "✅ Setup complete!"
echo ""
echo "📁 Project structure:"
echo "  - Backend: marketplace-local/server"
echo "  - Frontend: marketplace-local/client"
echo ""
echo "🚀 To start development:"
echo "   1. Terminal 1 (Backend): cd marketplace-local/server && npm run dev"
echo "   2. Terminal 2 (Frontend): cd marketplace-local/client && npm start"
echo ""
echo "🌐 Access:"
echo "   - Backend API: http://localhost:5001"
echo "   - Frontend App: http://localhost:3000"
echo ""
echo "📝 Note: Update RAZORPAY_KEY_ID in .env files with your test keys"