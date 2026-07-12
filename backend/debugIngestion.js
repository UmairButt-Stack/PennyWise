const mongoose = require('mongoose');
const { runDataIngestion } = require('./src/services/dataIngestionCron');

const MONGO_URI = 'mongodb://pennywise:pennywisefyp@cluster0-shard-00-00.cobrj.mongodb.net:27017,cluster0-shard-00-01.cobrj.mongodb.net:27017,cluster0-shard-00-02.cobrj.mongodb.net:27017/pennywise?ssl=true&authSource=admin&retryWrites=true&w=majority';

mongoose.connect(MONGO_URI).then(async () => {
  console.log('Connected. Running...');
  await runDataIngestion();
  console.log('Done.');
  process.exit(0);
}).catch(console.error);
