/**
 * PennyWise — One-time migration to fix corrupted prices.
 * 
 * The old parsePrice function turned "Rs. 24,999" → 0.24999 (kept the "." from "Rs.").
 * This script:
 *   1. Deletes all ExternalProducts with external_price < 10 (all corrupted)
 *   2. Resets all MasterProducts with lowest_market_price < 10 so re-ingestion corrects them
 *   3. Moves completed CSV files back for re-ingestion
 */

require('dotenv').config();
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const MasterProduct = require('./src/models/MasterProduct');
const ExternalProduct = require('./src/models/ExternalProduct');

const MONGODB_URI = process.env.MONGODB_URI;
const DATA_DIR = path.join(__dirname, '../data');
const COMPLETED_DIR = path.join(DATA_DIR, 'completed');
const PLATFORMS = ['daraz', 'priceoye', 'alfateh'];

async function run() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 30000,
    family: 4,
  });
  console.log('✅ Connected to MongoDB');

  // Step 1: Delete corrupted ExternalProducts
  console.log('\n--- Step 1: Delete corrupted ExternalProducts (price < 10) ---');
  const extResult = await ExternalProduct.deleteMany({ external_price: { $lt: 10 } });
  console.log(`Deleted ${extResult.deletedCount} corrupted ExternalProducts`);

  // Step 2: Reset corrupted MasterProduct prices
  console.log('\n--- Step 2: Reset corrupted MasterProduct prices (< 10) ---');
  const masterResult = await MasterProduct.updateMany(
    { lowest_market_price: { $lt: 10, $gt: 0 } },
    { $set: { lowest_market_price: 0, average_market_price: 0 } }
  );
  console.log(`Reset prices for ${masterResult.modifiedCount} MasterProducts`);

  // Step 3: Move completed CSVs back for re-ingestion
  console.log('\n--- Step 3: Move completed CSVs back to active folders ---');
  for (const platform of PLATFORMS) {
    const completedPlatformDir = path.join(COMPLETED_DIR, platform);
    const activePlatformDir = path.join(DATA_DIR, platform);

    if (!fs.existsSync(completedPlatformDir)) continue;

    const files = fs.readdirSync(completedPlatformDir).filter(f => f.endsWith('.csv'));
    for (const file of files) {
      const src = path.join(completedPlatformDir, file);
      const dest = path.join(activePlatformDir, file);
      try {
        fs.renameSync(src, dest);
        console.log(`  Moved: ${platform}/${file}`);
      } catch (e) {
        // File might already exist in active dir
        console.log(`  Skip (already exists): ${platform}/${file}`);
      }
    }
  }

  // Final stats
  const totalMaster = await MasterProduct.countDocuments();
  const totalExternal = await ExternalProduct.countDocuments();
  const corruptedRemaining = await MasterProduct.countDocuments({ lowest_market_price: { $lt: 10, $gt: 0 } });
  
  console.log(`\n--- Final Stats ---`);
  console.log(`Total MasterProducts: ${totalMaster}`);
  console.log(`Total ExternalProducts: ${totalExternal}`);
  console.log(`Corrupted prices remaining: ${corruptedRemaining}`);

  await mongoose.disconnect();
  console.log('\n✅ Migration complete!');
  process.exit(0);
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
