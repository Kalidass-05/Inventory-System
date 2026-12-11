const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');
const db = require('./config/database');

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    const info = await db.testConnection();
    console.log(`[StockFlow] Connected to MySQL database "${info.database}" as "${info.user}"`);

    const server = app.listen(PORT, () => {
      console.log(`[StockFlow] Backend API listening on http://localhost:${PORT}`);
    });

    const shutdown = async () => {
      console.log('[StockFlow] Shutting down gracefully...');
      server.close(async () => {
        await db.closePool();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[StockFlow] Failed to connect to MySQL:', err.code || err.message);
    process.exit(1);
  }
}

startServer();

