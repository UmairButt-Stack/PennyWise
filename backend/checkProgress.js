const fs = require('fs');
const mongoose = require('mongoose');
const path = require('path');
const MONGO_URI = 'mongodb://pennywise:pennywisefyp@cluster0-shard-00-00.cobrj.mongodb.net:27017,cluster0-shard-00-01.cobrj.mongodb.net:27017,cluster0-shard-00-02.cobrj.mongodb.net:27017/pennywise?ssl=true&authSource=admin&retryWrites=true&w=majority';

mongoose.connect(MONGO_URI).then(async () => {
  const MP = mongoose.model('MasterProduct', new mongoose.Schema({}, {strict: false}));
  const total = await MP.countDocuments();
  const platforms = await MP.aggregate([{ $group: { _id: '$best_platform', count: { $sum: 1 } } }]);
  
  console.log('--- DATABASE STATUS ---');
  console.log('Total MasterProducts:', total);
  console.log(platforms);
  
  console.log('\n--- FILESYSTEM STATUS ---');
  const dataDir = path.join(__dirname, '../data');
  
  const checkDir = (dirName) => {
    const dir = path.join(dataDir, dirName);
    if (!fs.existsSync(dir)) return 0;
    return fs.readdirSync(dir).filter(f => f.endsWith('.csv')).length;
  };
  
  const checkCompleted = (dirName) => {
    const dir = path.join(dataDir, 'completed', dirName);
    if (!fs.existsSync(dir)) return 0;
    return fs.readdirSync(dir).filter(f => f.endsWith('.csv')).length;
  };
  
  const p = ['daraz', 'priceoye', 'alfateh'];
  p.forEach(plat => {
    console.log(`${plat}: ${checkDir(plat)} files remaining (Completed: ${checkCompleted(plat)})`);
  });
  
  process.exit(0);
}).catch(console.error);
