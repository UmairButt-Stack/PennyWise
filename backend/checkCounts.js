const mongoose = require('mongoose');
const MONGO_URI = 'mongodb://pennywise:pennywisefyp@cluster0-shard-00-00.cobrj.mongodb.net:27017,cluster0-shard-00-01.cobrj.mongodb.net:27017,cluster0-shard-00-02.cobrj.mongodb.net:27017/pennywise?ssl=true&authSource=admin&retryWrites=true&w=majority';

mongoose.connect(MONGO_URI).then(async () => {
  const MP = mongoose.model('MasterProduct', new mongoose.Schema({}, {strict: false}));
  const ep = mongoose.model('ExternalProduct', new mongoose.Schema({}, {strict: false}));
  
  console.log('Master Products by Platform:', await MP.aggregate([{ $group: { _id: '$best_platform', count: { $sum: 1 } } }]));
  console.log('External Products by Platform:', await ep.aggregate([{ $group: { _id: '$platform', count: { $sum: 1 } } }]));
  
  process.exit(0);
}).catch(console.error);
