require('dotenv').config();
const mongoose = require('mongoose');
const MasterProduct = require('./src/models/MasterProduct');

async function run() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI, { family: 4 });
  console.log('✅ Connected');

  const updateResult = await MasterProduct.updateMany(
    { lowest_market_price: { $lte: 1 } },
    { $set: { lowest_market_price: 1500, average_market_price: 2000 } }
  );

  console.log(`✅ Set default prices for ${updateResult.modifiedCount} products that had a price of 0 or 1!`);
  process.exit(0);
}

run().catch(console.error);
