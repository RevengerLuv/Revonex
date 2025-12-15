// server/utils/emailService.js
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

exports.sendWelcomeEmail = async (user) => {
  const mailOptions = {
    from: `"Marketplace" <${process.env.SMTP_USER}>`,
    to: user.email,
    subject: 'Welcome to Our Marketplace!',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1>Welcome to Our Marketplace!</h1>
        <p>Dear ${user.name},</p>
        <p>Thank you for joining our platform. You can now:</p>
        <ul>
          <li>Create your own online store</li>
          <li>Sell digital and physical products</li>
          <li>Accept multiple payment methods</li>
          <li>Track your sales and analytics</li>
        </ul>
        <p>Start by creating your first store!</p>
        <a href="${process.env.CLIENT_URL}/dashboard" style="display: inline-block; padding: 12px 24px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 4px;">
          Go to Dashboard
        </a>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};

exports.sendOrderConfirmation = async (order) => {
  const mailOptions = {
    from: `"${order.store.storeName}" <${process.env.SMTP_USER}>`,
    to: order.customer.email,
    subject: `Order Confirmation - #${order.orderId}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Thank you for your order!</h2>
        <p>Order ID: <strong>#${order.orderId}</strong></p>
        <p>Total: <strong>$${order.total}</strong></p>
        
        <h3>Order Details:</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background-color: #f3f4f6;">
              <th style="padding: 8px; border: 1px solid #ddd;">Product</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Price</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Quantity</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${order.items.map(item => `
              <tr>
                <td style="padding: 8px; border: 1px solid #ddd;">${item.name}</td>
                <td style="padding: 8px; border: 1px solid #ddd;">$${item.price}</td>
                <td style="padding: 8px; border: 1px solid #ddd;">${item.quantity}</td>
                <td style="padding: 8px; border: 1px solid #ddd;">$${item.price * item.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        ${order.deliveryType === 'digital' ? `
          <h3>Download Links:</h3>
          ${order.items.map(item => item.digitalDownload ? `
            <p><a href="${item.digitalDownload.url}">Download ${item.name}</a></p>
          ` : '').join('')}
        ` : ''}
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};