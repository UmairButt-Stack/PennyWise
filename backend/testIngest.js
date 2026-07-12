const mongoose = require('mongoose');
const dns = require('dns');
dns.setServers(['8.8.8.8']);
const { runDataIngestion } = require('./src/services/dataIngestionCron');

mongoose.connect('mongodb+srv://pennywise:pennywisefyp@cluster0.cobrj.mongodb.net/pennywise?retryWrites=true&w=majority&appName=Cluster0').then(async () => {
  console.log('Connected to DB. Starting ingestion test...');
  await runDataIngestion();
  console.log('Finished runDataIngestion');
  process.exit(0);
}).catch(console.error);
