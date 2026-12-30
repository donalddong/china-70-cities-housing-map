const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

const DATA_PATH = path.join(__dirname, 'public', 'data', 'cities-70.json');
let datasetCache = null;

function loadDataset() {
  if (!datasetCache && fs.existsSync(DATA_PATH)) {
    datasetCache = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));
  }
  return datasetCache;
}

app.use(express.json());
app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'echarts', 'dist'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', hasData: fs.existsSync(DATA_PATH) });
});

app.get('/api/overview', (_req, res) => {
  const data = loadDataset();
  if (!data) return res.status(503).json({ error: 'Dataset not built yet' });
  res.json({
    meta: data.meta,
    provinces: data.provinces,
    summary: data.summary,
  });
});

app.get('/api/cities', (req, res) => {
  const data = loadDataset();
  if (!data) return res.status(503).json({ error: 'Dataset not built yet' });
  const { tier, region, q } = req.query;
  let cities = data.cities.map(({ monthly, annual, ...rest }) => rest);
  if (tier && tier !== 'all') cities = cities.filter((c) => c.tier === tier);
  if (region && region !== 'all') cities = cities.filter((c) => c.region === region);
  if (q) {
    const kw = String(q).trim();
    cities = cities.filter((c) => c.name.includes(kw) || c.province.includes(kw));
  }
  res.json({ count: cities.length, cities });
});

app.get('/api/cities/:name', (req, res) => {
  const data = loadDataset();
  if (!data) return res.status(503).json({ error: 'Dataset not built yet' });
  const city = data.cities.find((c) => c.name === req.params.name);
  if (!city) return res.status(404).json({ error: 'City not found' });
  res.json(city);
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`China 70-City Housing Map server listening at http://localhost:${PORT}`);
});
