const mongoose = require('mongoose');
const MasterProduct = require('./src/models/MasterProduct');

async function fixPrices() {
  await mongoose.connect('mongodb+srv://pennywisedb:pennywise123@cluster0.cobrj.mongodb.net/pennywise?retryWrites=true&w=majority&appName=Cluster0', {family: 4});
  
  const products = await MasterProduct.find({ lowest_market_price: { $lt: 100 } });
  console.log('Found corrupted products:', products.length);
  
  if (products.length > 0) {
    console.log('Example corrupted:', products[0].product_name, products[0].lowest_market_price);
  }
  
  process.exit(0);
}

fixPrices().catch(console.error);
