const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

module.exports = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb+srv://rajeshr2025aiml_db_user:wPJXpGd4WDsGED6w@mern.wtuetjb.mongodb.net/authentication_db',
  JWT_SECRET: process.env.JWT_SECRET || '9065b8e125b78c5cea0babbe1d096169345cf4274a0769faa5ea70327a490126f284629190daf66cb5ff572bed188986710a7cfec38716bbae1adbd1567a0edb',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
