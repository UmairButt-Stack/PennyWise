/**
 * PennyWise — Force Re-Ingestion Script
 * Runs the full data ingestion pipeline against all CSV files.
 * Uses the updated dataIngestionCron.js with cross-platform fuzzy matching.
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function run() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 30000,
    family: 4,
  });
  console.log('✅ Connected to MongoDB');

  // Import and run the ingestion
  const { runDataIngestion } = require('./src/services/dataIngestionCron');
  
  console.log('Starting full re-ingestion...');
  console.log('This will process all CSV files from data/daraz, data/priceoye, and data/alfateh');
  console.log('---');
  
  await runDataIngestion();
  
  console.log('---');
  console.log('✅ Re-ingestion complete!');
  
  // Print summary stats
  const MasterProduct = require('./src/models/MasterProduct');
  const ExternalProduct = require('./src/models/ExternalProduct');
  
  const totalMaster = await MasterProduct.countDocuments();
  const totalExternal = await ExternalProduct.countDocuments();
  const darazCount = await ExternalProduct.countDocuments({ platform: 'Daraz' });
  const priceoyeCount = await ExternalProduct.countDocuments({ platform: 'PriceOye' });
  const alfatehCount = await ExternalProduct.countDocuments({ platform: 'Alfateh' });
  const crossLinked = await ExternalProduct.aggregate([
    { $group: { _id: '$master_product_id', platforms: { $addToSet: '$platform' } } },
    { $match: { 'platforms.1': { $exists: true } } }, // at least 2 platforms
    { $count: 'total' }
  ]);
  
  console.log(`\n=== Final Stats ===`);
  console.log(`Total MasterProducts: ${totalMaster}`);
  console.log(`Total ExternalProducts: ${totalExternal}`);
  console.log(`  Daraz: ${darazCount}`);
  console.log(`  PriceOye: ${priceoyeCount}`);
  console.log(`  Alfateh: ${alfatehCount}`);
  console.log(`Products with cross-platform comparisons: ${crossLinked[0]?.total || 0}`);
  
  await mongoose.disconnect();
  process.exit(0);
}

run().catch(err => {
  console.error('Re-ingestion failed:', err);
  process.exit(1);
});
