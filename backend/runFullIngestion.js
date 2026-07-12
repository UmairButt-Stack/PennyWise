/**
 * Standalone script to run full data ingestion for all platforms.
 * Usage: node runFullIngestion.js
 */
const mongoose = require('mongoose');
const { runDataIngestion } = require('./src/services/dataIngestionCron');

const MONGO_URI = 'mongodb://pennywise:pennywisefyp@cluster0-shard-00-00.cobrj.mongodb.net:27017,cluster0-shard-00-01.cobrj.mongodb.net:27017,cluster0-shard-00-02.cobrj.mongodb.net:27017/pennywise?ssl=true&authSource=admin&retryWrites=true&w=majority';

async function main() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('Connected! Starting full ingestion...\n');

  const start = Date.now();
  await runDataIngestion();
  const elapsed = ((Date.now() - start) / 1000 / 60).toFixed(1);

  console.log(`\n✅ Full ingestion completed in ${elapsed} minutes`);

  // Print summary
  const MasterProduct = require('./src/models/MasterProduct');
  const ExternalProduct = require('./src/models/ExternalProduct');

  const totalMP = await MasterProduct.countDocuments();
  const totalEP = await ExternalProduct.countDocuments();

  const mpPlatforms = await MasterProduct.aggregate([
    { $group: { _id: '$best_platform', count: { $sum: 1 }, avgPrice: { $avg: '$lowest_market_price' } } }
  ]);
  const epPlatforms = await ExternalProduct.aggregate([
    { $group: { _id: '$platform', count: { $sum: 1 } } }
  ]);

  console.log(`\nTotal MasterProducts: ${totalMP}`);
  console.log('By platform:', JSON.stringify(mpPlatforms, null, 2));
  console.log(`\nTotal ExternalProducts: ${totalEP}`);
  console.log('By platform:', JSON.stringify(epPlatforms, null, 2));

  const badPrice = await MasterProduct.countDocuments({ lowest_market_price: { $lt: 1 } });
  console.log(`\nProducts with price < 1: ${badPrice}`);

  process.exit(0);
}

main().catch(err => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
