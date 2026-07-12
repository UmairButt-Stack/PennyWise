require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('./src/models/Product');
const MasterProduct = require('./src/models/MasterProduct');

async function run() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI, { family: 4 });
  console.log('✅ Connected');

  // Find all Seller Products
  const products = await Product.find({}).lean();
  console.log(`Found ${products.length} Seller Products.`);

  let fixedCount = 0;
  for (const product of products) {
    if (product.master_product_id) {
      await MasterProduct.findByIdAndUpdate(product.master_product_id, {
        lowest_market_price: product.price,
        average_market_price: product.price,
        best_platform: 'PennyWise'
      });
      fixedCount++;
      console.log(`Restored ${product.name} to PKR ${product.price}`);
    }
  }

  console.log(`\n✅ Successfully restored ${fixedCount} internal seller product prices back to their original user-defined prices!`);
  process.exit(0);
}

run().catch(console.error);
