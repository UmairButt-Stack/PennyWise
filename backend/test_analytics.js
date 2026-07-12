const fetch = require('node-fetch');

async function test() {
  const token = 'TEST_TOKEN';
  const urls = [
    '/api/admin/analytics/overview',
    '/api/admin/analytics/user-activity',
    '/api/admin/analytics/platform-growth',
    '/api/admin/analytics/product-discovery',
    '/api/admin/analytics/ai-analytics'
  ];

  for (const url of urls) {
    try {
      const res = await fetch(`http://localhost:5000${url}`, {
        headers: { 'Authorization': `Bearer FAKE_TOKEN` }
      });
      const data = await res.json();
      console.log(`${url}:`, data.statusCode || data.success);
    } catch (e) {
      console.error(`${url}: ERROR`, e);
    }
  }
}

test();
