const mongoose = require('mongoose');

mongoose.connect('mongodb://pennywise:pennywisefyp@cluster0-shard-00-00.cobrj.mongodb.net:27017,cluster0-shard-00-01.cobrj.mongodb.net:27017,cluster0-shard-00-02.cobrj.mongodb.net:27017/pennywise?ssl=true&authSource=admin&retryWrites=true&w=majority').then(async () => {
  const MP = mongoose.model('MasterProduct', new mongoose.Schema({}, { strict: false }));
  const EP = mongoose.model('ExternalProduct', new mongoose.Schema({}, { strict: false }));

  // 1. Platform distribution in MasterProducts
  const platforms = await MP.aggregate([
    { $group: { _id: '$best_platform', count: { $sum: 1 }, avgPrice: { $avg: '$lowest_market_price' } } }
  ]);
  console.log('=== MasterProduct Platform Distribution ===');
  console.log(JSON.stringify(platforms, null, 2));

  // 2. Total MasterProducts  
  const totalMP = await MP.countDocuments();
  console.log('\nTotal MasterProducts:', totalMP);

  // 3. ExternalProduct counts by platform
  const extPlatforms = await EP.aggregate([
    { $group: { _id: '$platform', count: { $sum: 1 } } }
  ]);
  console.log('\n=== ExternalProduct Platform Distribution ===');
  console.log(JSON.stringify(extPlatforms, null, 2));

  // 4. Products with price < 1
  const badPrice = await MP.countDocuments({ lowest_market_price: { $lt: 1 } });
  console.log('\nProducts with price < 1:', badPrice);

  // 5. Products with price = 0.1
  const zeroPointOne = await MP.find({ lowest_market_price: 0.1 }).limit(5).lean();
  console.log('\nProducts with price = 0.1:', zeroPointOne.length);
  zeroPointOne.forEach(p => console.log(`  - ${p.name}: PKR ${p.lowest_market_price} (platform: ${p.best_platform})`));

  // 6. Alfateh price sample
  const alfatehSample = await MP.find({ best_platform: /alfateh/i }).limit(5).lean();
  console.log('\n=== Alfateh samples ===');
  alfatehSample.forEach(p => console.log(`  - ${p.name}: PKR ${p.lowest_market_price}`));

  // 7. Sample prices < 10
  const lowPrice = await MP.find({ lowest_market_price: { $gt: 0, $lt: 10 } }).limit(10).lean();
  console.log('\n=== Products with price < 10 ===');
  lowPrice.forEach(p => console.log(`  - ${p.name}: PKR ${p.lowest_market_price} (platform: ${p.best_platform})`));

  // 8. Check ExternalProducts with master_product_ids that exist
  const sampleEP = await EP.find().limit(5).lean();
  console.log('\n=== ExternalProduct samples ===');
  sampleEP.forEach(p => console.log(`  - ${p.product_name}: PKR ${p.external_price} on ${p.platform} (url: ${p.external_url})`));

  process.exit(0);
}).catch(console.error);
