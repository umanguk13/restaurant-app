require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'infra_erp',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres'
});

(async () => {
  try {
    const userRes = await pool.query("SELECT user_id, username, status, role_id FROM users WHERE username = 'umang@test.cm'");
    console.log('user rows:', JSON.stringify(userRes.rows, null, 2));
    const passRes = await pool.query("SELECT password_hash FROM users WHERE username = 'umang@test.cm' LIMIT 1");
    if (passRes.rows[0]?.password_hash) {
      const bcrypt = require('bcryptjs');
      const ok = await bcrypt.compare('password123', passRes.rows[0].password_hash);
      console.log('password matches password123:', ok);
    }
  } catch (e) {
    console.error('db check error:', e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
