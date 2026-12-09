const app = require('./app');
const { connectDB } = require('./config/db');
const { PORT, MONGODB_URI } = require('./config/env');

async function startServer() {
  try {
    await connectDB(MONGODB_URI);
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
      console.log(`PulseWorks AI server listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
