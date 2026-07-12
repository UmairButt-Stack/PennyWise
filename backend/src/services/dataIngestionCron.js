/**
 * PennyWise — Data Ingestion Cron Job (v3 — Cross-Platform Matching)
 * Reads CSV files from data/ directory and ingests them into the database.
 * Handles Daraz, PriceOye, and Alfateh CSV formats correctly.
 * 
 * Key improvement: Fuzzy matching across platforms so that the same product
 * from Daraz, PriceOye, and Alfateh all link to the SAME MasterProduct,
 * enabling cross-platform price comparison.
 */

const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const csv = require('csv-parser');
const mongoose = require('mongoose');
const MasterProduct = require('../models/MasterProduct');
const ExternalProduct = require('../models/ExternalProduct');
const Category = require('../models/Category');

const DATA_DIR = path.join(__dirname, '../../../data');

const PLATFORMS = ['daraz', 'priceoye', 'alfateh'];
const CHUNK_SIZE = 1000;

// Normalize platform names to proper case for display
const PLATFORM_DISPLAY = {
  daraz: 'Daraz',
  priceoye: 'PriceOye',
  alfateh: 'Alfateh',
};

// State file to track which files have been ingested (replaces moving files to completed/)
const STATE_FILE = path.join(DATA_DIR, '.ingestion_state.json');

const loadState = () => {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch (e) {}
  return {};
};

const saveState = (state) => {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    console.warn('[Data Ingestion] Warning: Could not save state file:', e.message);
  }
};

/**
 * Robust price parser that handles all formats:
 *  "Rs. 24,999"  → 24999
 *  "Rs 27,499"   → 27499
 *  "430.00"      → 430
 *  "PKR 1,500"   → 1500
 *  "265000.00"   → 265000
 *  "49% Off"     → 0 (not a price)
 *  "N/A"         → 0
 */
const parsePrice = (priceStr) => {
  if (!priceStr) return 0;
  if (typeof priceStr === 'number') return Math.round(priceStr);

  let str = priceStr.toString().trim();

  // Return 0 for non-price strings
  if (/^N\/A$/i.test(str) || /^\d+%/i.test(str)) return 0;

  // Step 1: Remove currency prefixes entirely (Rs., Rs, PKR, etc.)
  str = str.replace(/^(Rs\.?\s*|PKR\.?\s*)/i, '');

  // Step 2: Remove commas (thousands separators)
  str = str.replace(/,/g, '');

  // Step 3: Trim whitespace
  str = str.trim();

  // Step 4: Parse the number and round to integer
  const num = parseFloat(str);
  return isNaN(num) || num < 0 ? 0 : Math.round(num);
};

/**
 * Parse rating strings from different platforms:
 *  "4.8498Reviews" → 4.85
 *  "4.71280276816609" → 4.71
 *  "" → 0
 */
const parseRating = (ratingStr) => {
  if (!ratingStr) return 0;
  if (typeof ratingStr === 'number') return Math.min(ratingStr, 5);
  const match = ratingStr.toString().match(/^([\d.]+)/);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  return isNaN(val) ? 0 : Math.min(Math.round(val * 100) / 100, 5);
};

/**
 * Parse review count from different formats:
 *  "578" → 578
 *  "4.8498Reviews" → 0 (this is a rating, not review count)
 *  "" → 0
 */
const parseReviewCount = (str) => {
  if (!str) return 0;
  const num = parseInt(str.toString().replace(/[^\d]/g, ''));
  return isNaN(num) ? 0 : num;
};

/**
 * Extract the data fields from a CSV row based on the platform.
 * Each platform has different column names and value formats.
 */
const extractRow = (row, platform) => {
  switch (platform) {
    case 'daraz':
      return {
        name: row.name,
        price: parsePrice(row.price),
        originalPrice: parsePrice(row.original_price),
        rating: parseRating(row.rating),
        reviewCount: parseReviewCount(row.review_count),
        brand: row.brand && row.brand !== 'No Brand' ? row.brand : '',
        category: row.category,
        inStock: row.in_stock === 'True' || row.in_stock === 'true',
        productUrl: row.product_url,
        imageUrl: row.image_url,
        description: '',
      };

    case 'priceoye':
      return {
        name: row.name,
        price: parsePrice(row.price),
        originalPrice: 0, // PriceOye doesn't have original_price
        rating: parseRating(row.rating),
        reviewCount: 0,
        brand: row.brand || '',
        category: row.category,
        inStock: !row.status || row.status.toLowerCase() !== 'out of stock',
        productUrl: row.product_url,
        imageUrl: row.image_url,
        description: '',
      };

    case 'alfateh':
      return {
        name: row.name,
        price: parsePrice(row.price),
        originalPrice: parsePrice(row.compare_price),
        rating: 0,
        reviewCount: 0,
        brand: row.vendor && row.vendor !== 'Alfatahstore' && row.vendor !== 'Al-Fatah' ? row.vendor : '',
        category: row.category || row.product_type || '',
        inStock: row.available === 'True' || row.available === 'true',
        productUrl: row.product_url,
        imageUrl: row.image_url,
        description: row.tags ? row.tags.split(',').slice(0, 5).map(t => t.trim()).join(', ') : '',
      };

    default:
      return null;
  }
};

/**
 * Format a category name for display:
 * "baking-and-cooking" → "Baking And Cooking"
 * "Smart Phones" → "Smart Phones" (already good)
 * "skin-hair-care" → "Skin Hair Care"
 */
const formatCategoryName = (raw) => {
  if (!raw) return '';
  return raw
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
};

/**
 * Token-based Jaccard similarity for fuzzy matching.
 * Returns a value between 0 and 1.
 */
const getTokenSimilarity = (str1, str2) => {
  const tokens1 = new Set(str1.split(' ').filter(t => t.length > 1));
  const tokens2 = new Set(str2.split(' ').filter(t => t.length > 1));
  if (tokens1.size === 0 || tokens2.size === 0) return 0;
  const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
  const union = new Set([...tokens1, ...tokens2]);
  return intersection.size / union.size;
};

/**
 * Find an existing MasterProduct that matches this product name.
 * Uses a 3-tier strategy:
 *   1. Exact normalized_title match
 *   2. MongoDB $text search + similarity scoring
 *   3. Falls through to null (will create a new MasterProduct)
 */
const findExistingMaster = async (normalizedTitle, platform) => {
  // Tier 1: Exact match (very fast, index-backed)
  let master = await MasterProduct.findOne({ normalized_title: normalizedTitle });
  if (master) return master;

  // Tier 2: Text search with similarity scoring (slow)
  // We only do this for non-Daraz platforms, because Daraz is our base dataset
  if (platform !== 'daraz') {
    try {
      const textResults = await MasterProduct.find(
        { $text: { $search: normalizedTitle } },
        { score: { $meta: 'textScore' } }
      )
        .sort({ score: { $meta: 'textScore' } })
        .limit(5)
        .lean();

      if (textResults.length > 0) {
        if (textResults[0].score > 3) {
          const sim = getTokenSimilarity(normalizedTitle, textResults[0].normalized_title);
          if (sim > 0.4) return await MasterProduct.findById(textResults[0]._id);
        }
        for (const result of textResults) {
          const sim = getTokenSimilarity(normalizedTitle, result.normalized_title);
          if (sim > 0.55) return await MasterProduct.findById(result._id);
        }
      }
    } catch (e) {}
  }

  return null;
};

/**
 * Recalculate MasterProduct market prices from all linked ExternalProducts.
 * This ensures lowest_market_price reflects the best price across ALL platforms.
 */
const recalculateMasterPrices = async (masterId) => {
  const allExternal = await ExternalProduct.find({ master_product_id: masterId }).lean();
  const prices = allExternal.map(ep => ep.external_price).filter(p => p > 0);

  if (prices.length > 0) {
    const lowestPrice = Math.min(...prices);
    const avgPrice = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
    const bestExternal = allExternal.find(ep => ep.external_price === lowestPrice);

    await MasterProduct.findByIdAndUpdate(masterId, {
      lowest_market_price: lowestPrice,
      average_market_price: avgPrice,
      best_platform: bestExternal ? bestExternal.platform : 'Unknown',
    });
  }
};

// Process a single row
const processRow = async (row, platform, categoryCache) => {
  const displayPlatform = PLATFORM_DISPLAY[platform] || platform;
  const data = extractRow(row, platform);
  
  if (!data || !data.name || data.price <= 0) {
    return { status: 'skipped' };
  }

  const normalizedTitle = data.name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalizedTitle) {
    return { status: 'skipped' };
  }

  // Handle Category mapping
  let categoryId = null;
  if (data.category) {
    const catName = formatCategoryName(data.category);
    if (catName) {
      if (!categoryCache[catName]) {
        try {
          let cat = await Category.findOne({ name: new RegExp('^' + catName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') });
          if (!cat) {
            const slug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
            cat = await Category.create({ name: catName, slug: slug, icon: 'tag', is_active: true });
          }
          categoryCache[catName] = cat._id;
        } catch (catErr) {
          // Slug conflict or other — try to find again
          const cat = await Category.findOne({ name: new RegExp('^' + catName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') });
          if (cat) categoryCache[catName] = cat._id;
        }
      }
      categoryId = categoryCache[catName] || null;
    }
  }

  try {
    // Use fuzzy matching to find an existing MasterProduct
    let master = await findExistingMaster(normalizedTitle, platform);

    if (!master) {
      master = new MasterProduct({
        name: data.name,
        normalized_title: normalizedTitle,
        brand: data.brand || 'Unknown',
        category_id: categoryId,
        description: data.description || '',
        thumbnail: data.imageUrl || null,
        images: data.imageUrl ? [data.imageUrl] : [],
        lowest_market_price: data.price,
        average_market_price: data.originalPrice || data.price,
        best_platform: displayPlatform,
        average_rating: data.rating,
        total_reviews: data.reviewCount,
        last_discovered_at: new Date(),
      });
      await master.save();
    } else {
      let changed = false;
      master.last_discovered_at = new Date();

      if (data.imageUrl && !master.thumbnail) {
        master.thumbnail = data.imageUrl;
        master.images.push(data.imageUrl);
        changed = true;
      }
      if (data.rating > master.average_rating) {
        master.average_rating = data.rating;
        changed = true;
      }
      if (data.description && !master.description) {
        master.description = data.description;
        changed = true;
      }
      if (data.price > 0 && (master.lowest_market_price === 0 || data.price < master.lowest_market_price)) {
        master.lowest_market_price = data.price;
        master.best_platform = displayPlatform;
        changed = true;
      }
      if (changed) {
        await master.save();
      }
    }

    // Upsert ExternalProduct — this is where cross-platform linking happens
    if (data.productUrl) {
      await ExternalProduct.findOneAndUpdate(
        {
          master_product_id: master._id,
          platform: displayPlatform,
          external_url: data.productUrl,
        },
        {
          product_name: data.name,
          external_price: data.price,
          currency: 'PKR',
          availability: data.inStock,
          in_stock: data.inStock,
          rating: data.rating,
          source_platform: displayPlatform,
          image_url: data.imageUrl,
          last_scraped_at: new Date(),
        },
        { upsert: true, new: true }
      );
    }

    return { status: 'processed' };
  } catch (err) {
    return { status: 'skipped' };
  }
};

// Process a single batch of records
const processBatch = async (batch, platform) => {
  if (batch.length === 0) return { processed: 0, skipped: 0 };

  const categoryCache = {};
  let processed = 0;
  let skipped = 0;

  const CONCURRENCY = 10; // Process 10 rows in parallel to speed up MongoDB operations

  for (let i = 0; i < batch.length; i += CONCURRENCY) {
    const chunk = batch.slice(i, i + CONCURRENCY);
    const results = await Promise.all(chunk.map(row => processRow(row, platform, categoryCache)));
    
    results.forEach(res => {
      if (res.status === 'processed') processed++;
      else skipped++;
    });
  }

  return { processed, skipped };
};

let isRunning = false;

const runDataIngestion = async () => {
  if (isRunning) return;
  isRunning = true;

  const state = loadState();

  try {
    for (const platform of PLATFORMS) {
      const dir = path.join(DATA_DIR, platform);
      if (!fs.existsSync(dir)) continue;

      const files = fs.readdirSync(dir).filter(f => f.endsWith('.csv'));
      if (files.length === 0) continue;

      // Filter to only files that haven't been ingested yet, or have been modified since
      const filesToProcess = files.filter(f => {
        const filePath = path.join(dir, f);
        const stat = fs.statSync(filePath);
        const lastModified = stat.mtimeMs;
        const key = `${platform}/${f}`;
        return !state[key] || state[key] < lastModified;
      });

      if (filesToProcess.length === 0) {
        console.log(`[Data Ingestion] Platform: ${PLATFORM_DISPLAY[platform]} — all ${files.length} files already ingested`);
        continue;
      }

      console.log(`[Data Ingestion] Platform: ${PLATFORM_DISPLAY[platform]} — ${filesToProcess.length} files to process`);

      for (const fileName of filesToProcess) {
        const filePath = path.join(dir, fileName);
        console.log(`[Data Ingestion] Processing: ${platform}/${fileName}`);

        if (!fs.existsSync(filePath)) {
          console.warn(`[Data Ingestion] Warning: File not found: ${filePath}`);
          continue;
        }

        // Read all rows
        const results = [];
        try {
          await new Promise((resolve, reject) => {
            fs.createReadStream(filePath)
              .pipe(csv())
              .on('data', (data) => results.push(data))
              .on('end', () => resolve())
              .on('error', (err) => reject(err));
          });
        } catch (readErr) {
          console.error(`[Data Ingestion] Error reading ${fileName}:`, readErr.message);
          continue;
        }

        console.log(`[Data Ingestion] ${fileName}: ${results.length} rows. Processing in chunks of ${CHUNK_SIZE}...`);

        let totalProcessed = 0;
        let totalSkipped = 0;

        for (let i = 0; i < results.length; i += CHUNK_SIZE) {
          const chunk = results.slice(i, i + CHUNK_SIZE);
          const { processed, skipped } = await processBatch(chunk, platform);
          totalProcessed += processed;
          totalSkipped += skipped;
          console.log(`[Data Ingestion] ${fileName}: ${Math.min(i + CHUNK_SIZE, results.length)}/${results.length} rows (${totalProcessed} saved, ${totalSkipped} skipped)`);
        }

        // Mark file as ingested in state (instead of moving it)
        const key = `${platform}/${fileName}`;
        state[key] = Date.now();
        saveState(state);

        console.log(`[Data Ingestion] ✅ Finished ${fileName} (${totalProcessed} products, ${totalSkipped} skipped)`);
      }
    }

    console.log('[Data Ingestion] All platforms processed.');
  } catch (error) {
    console.error('[Data Ingestion] Error:', error);
  } finally {
    isRunning = false;
  }
};

// Run every 5 minutes
cron.schedule('*/5 * * * *', () => {
  console.log('[Cron] Triggering Data Ingestion...');
  runDataIngestion();
});

module.exports = {
  runDataIngestion,
  extractRow,
  PLATFORM_DISPLAY,
};
