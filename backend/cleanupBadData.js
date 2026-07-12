/**
 * PennyWise — One-time cleanup script
 * Removes corrupted data from the broken ingestion (lowercase "daraz" platform with bad prices).
 * Also moves completed files back so they can be re-ingested properly.
 */

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const MONGO_URI = 'mongodb://pennywise:pennywisefyp@cluster0-shard-00-00.cobrj.mongodb.net:27017,cluster0-shard-00-01.cobrj.mongodb.net:27017,cluster0-shard-00-02.cobrj.mongodb.net:27017/pennywise?ssl=true&authSource=admin&retryWrites=true&w=majority';

async function cleanup() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const MasterProduct = mongoose.model('MasterProduct', new mongoose.Schema({}, { strict: false }));
  const ExternalProduct = mongoose.model('ExternalProduct', new mongoose.Schema({}, { strict: false }));

  // 1. Find all corrupted MasterProducts (lowercase "daraz" platform = bad ingestion)
  const corruptedMasters = await MasterProduct.find({ best_platform: 'daraz' }).select('_id').lean();
  const corruptedIds = corruptedMasters.map(m => m._id);
  console.log(`Found ${corruptedIds.length} corrupted MasterProducts (platform="daraz" lowercase)`);

  // 2. Delete associated ExternalProducts
  const extDeleted = await ExternalProduct.deleteMany({ 
    $or: [
      { master_product_id: { $in: corruptedIds } },
      { platform: 'daraz' } // also lowercase external products
    ]
  });
  console.log(`Deleted ${extDeleted.deletedCount} corrupted ExternalProducts`);

  // 3. Delete corrupted MasterProducts
  const masterDeleted = await MasterProduct.deleteMany({ best_platform: 'daraz' });
  console.log(`Deleted ${masterDeleted.deletedCount} corrupted MasterProducts`);

  // 4. Verify
  const remaining = await MasterProduct.countDocuments({ lowest_market_price: { $lt: 1 } });
  console.log(`\nRemaining products with price < 1: ${remaining}`);

  const totalMP = await MasterProduct.countDocuments();
  console.log(`Total MasterProducts remaining: ${totalMP}`);

  // 5. Move completed files back to source directories
  const DATA_DIR = path.join(__dirname, '../data');
  const COMPLETED_DIR = path.join(DATA_DIR, 'completed');
  
  const platforms = ['daraz', 'priceoye', 'alfateh'];
  for (const platform of platforms) {
    const completedPlatformDir = path.join(COMPLETED_DIR, platform);
    const sourcePlatformDir = path.join(DATA_DIR, platform);
    
    if (!fs.existsSync(completedPlatformDir)) continue;
    
    const files = fs.readdirSync(completedPlatformDir).filter(f => f.endsWith('.csv'));
    for (const file of files) {
      const src = path.join(completedPlatformDir, file);
      const dest = path.join(sourcePlatformDir, file);
      if (!fs.existsSync(dest)) {
        fs.renameSync(src, dest);
        console.log(`Moved back: ${platform}/${file}`);
      }
    }
  }

  console.log('\n✅ Cleanup complete!');
  process.exit(0);
}

cleanup().catch(err => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
