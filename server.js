import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import crypto from 'node:crypto';

const { Pool } = pg;
const app = express();

const PORT = Number(process.env.PORT || 10000);
const JWT_SECRET = process.env.JWT_SECRET;
const DATABASE_URL = process.env.DATABASE_URL;
const FRONTEND_URL = process.env.FRONTEND_URL;
const CHARIOW_CHECKOUT_URL =
  process.env.CHARIOW_CHECKOUT_URL || 'https://rjrbcbpv.mychariow.market/';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
const WHATSAPP_VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;
const WHATSAPP_APP_SECRET = process.env.WHATSAPP_APP_SECRET;

if (!DATABASE_URL) throw new Error('DATABASE_URL est obligatoire.');
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET doit contenir au moins 32 caractères.');
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || !FRONTEND_URL || origin === FRONTEND_URL) return callback(null, true);
    return callback(new Error('Origine non autorisée par CORS.'));
  },
  credentials: true,
}));
app.use(express.json({
  limit: '1mb',
  verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); },
}));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 });
app.use('/api', limiter);

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );
}

async function auth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentification requise.' });
    const payload = jwt.verify(token, JWT_SECRET);
    const result = await pool.query(
      'SELECT id, name, email, phone, role, status FROM users WHERE id = $1',
      [payload.sub],
    );
    if (!result.rowCount || result.rows[0].status !== 'active') {
      return res.status(401).json({ error: 'Compte introuvable ou inactif.' });
    }
    req.user = result.rows[0];
    next();
  } catch {
    return res.status(401).json({ error: 'Jeton invalide ou expiré.' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Accès administrateur requis.' });
  next();
}

function vendorOnly(req, res, next) {
  if (!['vendor', 'admin'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Compte vendeur requis.' });
  }
  next();
}

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'BUSINESS CENTER API' }));

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password || String(password).length < 8) {
      return res.status(400).json({ error: 'Nom, email et mot de passe (8 caractères minimum) requis.' });
    }
    const passwordHash = await bcrypt.hash(String(password), 12);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, phone, role)
       VALUES ($1, LOWER($2), $3, $4, 'customer')
       RETURNING id, name, email, phone, role, status`,
      [String(name).trim(), String(email).trim(), passwordHash, phone || null],
    );
    const user = result.rows[0];
    res.status(201).json({ user, token: signToken(user) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Cette adresse email existe déjà.' });
    next(error);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email et mot de passe requis.' });
    const result = await pool.query(
      'SELECT id, name, email, phone, role, status, password_hash FROM users WHERE email = LOWER($1)',
      [String(email).trim()],
    );
    const user = result.rows[0];
    if (!user || user.status !== 'active' || !(await bcrypt.compare(String(password), user.password_hash))) {
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    }
    delete user.password_hash;
    res.json({ user, token: signToken(user) });
  } catch (error) { next(error); }
});

app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));

app.get('/api/categories', async (_req, res, next) => {
  try {
    const result = await pool.query('SELECT id, name, slug FROM categories ORDER BY name ASC');
    res.json({ categories: result.rows });
  } catch (error) { next(error); }
});

app.get('/api/products', async (req, res, next) => {
  try {
    const values = [];
    let where = "WHERE p.status = 'active'";
    if (req.query.category_id) {
      values.push(req.query.category_id);
      where += ` AND p.category_id = $${values.length}`;
    }
    if (req.query.search) {
      values.push(`%${String(req.query.search).trim()}%`);
      where += ` AND (p.name ILIKE $${values.length} OR p.description ILIKE $${values.length})`;
    }
    const result = await pool.query(
      `SELECT p.id, p.name, p.description, p.price, p.image_url, p.product_type,
              p.chariow_url, p.category_id, p.vendor_id, p.created_at,
              u.name AS vendor_name, c.name AS category_name
       FROM products p
       LEFT JOIN users u ON u.id = p.vendor_id
       LEFT JOIN categories c ON c.id = p.category_id
       ${where}
       ORDER BY p.created_at DESC LIMIT 100`,
      values,
    );
    res.json({ products: result.rows });
  } catch (error) { next(error); }
});

app.get('/api/products/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id, p.name, p.description, p.price, p.image_url, p.product_type,
              p.chariow_url, p.category_id, p.vendor_id, u.name AS vendor_name
       FROM products p LEFT JOIN users u ON u.id = p.vendor_id
       WHERE p.id = $1 AND p.status = 'active'`,
      [req.params.id],
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Produit introuvable.' });
    res.json({ product: result.rows[0] });
  } catch (error) { next(error); }
});

app.post('/api/vendors/apply', auth, async (req, res, next) => {
  try {
    if (req.user.role === 'admin' || req.user.role === 'vendor') {
      return res.status(409).json({ error: 'Ce compte possède déjà un statut vendeur ou administrateur.' });
    }
    await pool.query("UPDATE users SET role = 'vendor', updated_at = NOW() WHERE id = $1", [req.user.id]);
    const result = await pool.query(
      'SELECT id, name, email, phone, role, status FROM users WHERE id = $1',
      [req.user.id],
    );
    res.json({ message: 'Demande vendeur enregistrée. Le compte doit être vérifié par un administrateur.', user: result.rows[0] });
  } catch (error) { next(error); }
});

app.get('/api/vendor/dashboard', auth, vendorOnly, async (req, res, next) => {
  try {
    const [products, sales] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS count FROM products WHERE vendor_id = $1', [req.user.id]),
      pool.query(
        `SELECT COALESCE(SUM(vendor_amount), 0) AS earnings,
                COUNT(*)::int AS sales_count
         FROM commission_ledger WHERE vendor_id = $1`,
        [req.user.id],
      ),
    ]);
    res.json({ products: products.rows[0].count, ...sales.rows[0] });
  } catch (error) { next(error); }
});

app.post('/api/vendor/products', auth, vendorOnly, async (req, res, next) => {
  try {
    const { name, description = '', price, image_url, category_id, product_type = 'digital', chariow_url } = req.body || {};
    if (!name || !Number.isFinite(Number(price)) || Number(price) < 0) {
      return res.status(400).json({ error: 'Nom et prix valide requis.' });
    }
    const result = await pool.query(
      `INSERT INTO products (vendor_id, category_id, name, description, price, image_url, product_type, chariow_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [req.user.id, category_id || null, String(name).trim(), description, Number(price), image_url || null, product_type, chariow_url || null],
    );
    res.status(201).json({ product: result.rows[0] });
  } catch (error) { next(error); }
});

app.patch('/api/vendor/products/:id', auth, vendorOnly, async (req, res, next) => {
  try {
    const { name, description, price, image_url, category_id, product_type, chariow_url, status } = req.body || {};
    const result = await pool.query(
      `UPDATE products SET
         name = COALESCE($3, name),
         description = COALESCE($4, description),
         price = COALESCE($5, price),
         image_url = COALESCE($6, image_url),
         category_id = COALESCE($7, category_id),
         product_type = COALESCE($8, product_type),
         chariow_url = COALESCE($9, chariow_url),
         status = COALESCE($10, status),
         updated_at = NOW()
       WHERE id = $1 AND vendor_id = $2
       RETURNING *`,
      [req.params.id, req.user.id, name ?? null, description ?? null, price ?? null, image_url ?? null, category_id ?? null, product_type ?? null, chariow_url ?? null, status ?? null],
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Produit introuvable.' });
    res.json({ product: result.rows[0] });
  } catch (error) { next(error); }
});

app.post('/api/orders', auth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Le panier est vide.' });
    await client.query('BEGIN');
    let total = 0;
    const orderResult = await client.query(
      `INSERT INTO orders (customer_id, total_amount, currency, status, payment_status)
       VALUES ($1, 0, 'XOF', 'pending', 'pending') RETURNING id`,
      [req.user.id],
    );
    const orderId = orderResult.rows[0].id;
    for (const item of items) {
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Error('Quantité invalide.');
      const productResult = await client.query(
        `SELECT id, vendor_id, name, price FROM products WHERE id = $1 AND status = 'active' FOR SHARE`,
        [item.product_id],
      );
      if (!productResult.rowCount) throw new Error('Un produit du panier est indisponible.');
      const product = productResult.rows[0];
      const gross = Number(product.price) * quantity;
      const platformAmount = Math.round(gross * 0.40 * 100) / 100;
      const vendorAmount = Math.round((gross - platformAmount) * 100) / 100;
      total += gross;
      await client.query(
        `INSERT INTO order_items (order_id, product_id, vendor_id, product_name, quantity, unit_price, total_price)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [orderId, product.id, product.vendor_id, product.name, quantity, product.price, gross],
      );
      if (product.vendor_id) {
        await client.query(
          `INSERT INTO commission_ledger (order_id, vendor_id, gross_amount, platform_amount, vendor_amount, status)
           VALUES ($1,$2,$3,$4,$5,'pending')`,
          [orderId, product.vendor_id, gross, platformAmount, vendorAmount],
        );
      }
    }
    await client.query('UPDATE orders SET total_amount = $2 WHERE id = $1', [orderId, total]);
    await client.query('COMMIT');
    res.status(201).json({
      order_id: orderId,
      total_amount: total,
      currency: 'XOF',
      payment_status: 'pending',
      checkout_url: CHARIOW_CHECKOUT_URL,
      message: 'Commande créée. Le paiement doit être effectué sur la page Chariow.',
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally { client.release(); }
});

app.get('/api/orders/:id', auth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT o.*,
              COALESCE(json_agg(json_build_object(
                'product_id', oi.product_id, 'product_name', oi.product_name,
                'quantity', oi.quantity, 'unit_price', oi.unit_price, 'total_price', oi.total_price
              )) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = $1 AND (o.customer_id = $2 OR $3 = 'admin')
       GROUP BY o.id`,
      [req.params.id, req.user.id, req.user.role],
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Commande introuvable.' });
    res.json({ order: result.rows[0] });
  } catch (error) { next(error); }
});

app.post('/api/ai/chat', async (req, res) => {
  if (!OPENAI_API_KEY) return res.status(503).json({ error: 'Assistant IA non configuré.' });
  try {
    const { message, language = 'French', history = [] } = req.body || {};
    if (!message) return res.status(400).json({ error: 'Message requis.' });
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        instructions: `Tu es YALA AI, assistant officiel de BUSINESS CENTER. Réponds clairement aux clients et vendeurs au sujet de la plateforme, des produits numériques, des commandes et des vendeurs. Réponds dans la langue demandée (${language}). N'invente jamais un paiement, une commande ou une fonctionnalité.`,
        input: [...history, { role: 'user', content: String(message) }],
      }),
    });
    const data = await response.json();
    if (!response.ok) return res.status(502).json({ error: data.error?.message || 'Erreur du service IA.' });
    const answer = data.output_text || 'Je n’ai pas pu générer une réponse.';
    res.json({ assistant: 'YALA AI', answer });
  } catch {
    res.status(502).json({ error: 'Impossible de contacter le service IA.' });
  }
});

app.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && token === WHATSAPP_VERIFY_TOKEN) return res.status(200).send(challenge);
  res.sendStatus(403);
});

app.post('/webhooks/whatsapp', (req, res) => {
  if (WHATSAPP_APP_SECRET) {
    const signature = req.get('x-hub-signature-256') || '';
    const expected = `sha256=${crypto.createHmac('sha256', WHATSAPP_APP_SECRET).update(req.rawBody || '').digest('hex')}`;
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.sendStatus(401);
  }
  // Réception des événements uniquement. L'envoi de réponses WhatsApp nécessite
  // un jeton Meta Graph API et un numéro WhatsApp Business configurés.
  res.sendStatus(200);
});

app.get('/api/admin/overview', auth, adminOnly, async (_req, res, next) => {
  try {
    const [users, products, orders, commissions] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS count FROM users'),
      pool.query('SELECT COUNT(*)::int AS count FROM products'),
      pool.query('SELECT COUNT(*)::int AS count FROM orders'),
      pool.query('SELECT COALESCE(SUM(platform_amount),0) AS platform_revenue, COALESCE(SUM(vendor_amount),0) AS vendor_earnings FROM commission_ledger'),
    ]);
    res.json({
      users: users.rows[0].count,
      products: products.rows[0].count,
      orders: orders.rows[0].count,
      ...commissions.rows[0],
    });
  } catch (error) { next(error); }
});

app.get('/api/admin/users', auth, adminOnly, async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, name, email, phone, role, status, created_at FROM users ORDER BY created_at DESC LIMIT 200',
    );
    res.json({ users: result.rows });
  } catch (error) { next(error); }
});

app.patch('/api/admin/users/:id/status', auth, adminOnly, async (req, res, next) => {
  try {
    const { status, role } = req.body || {};
    if (status && !['active', 'inactive', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'Statut invalide.' });
    }
    if (role && !['customer', 'vendor', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Rôle invalide.' });
    }
    const result = await pool.query(
      `UPDATE users SET status = COALESCE($2,status), role = COALESCE($3,role), updated_at = NOW()
       WHERE id = $1 RETURNING id,name,email,phone,role,status`,
      [req.params.id, status || null, role || null],
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ user: result.rows[0] });
  } catch (error) { next(error); }
});

app.use((_req, res) => res.status(404).json({ error: 'Route introuvable.' }));

app.use((error, _req, res, _next) => {
  if (error.code === '23505') return res.status(409).json({ error: 'Cette donnée existe déjà.' });
  if (error.code === '23503' || error.code === '22P02') return res.status(400).json({ error: 'Donnée invalide ou référence inconnue.' });
  console.error(error);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});

const server = app.listen(PORT, () => {
  console.log(`BUSINESS CENTER API démarrée sur le port ${PORT}`);
});

async function shutdown(signal) {
  console.log(`${signal} reçu : arrêt du serveur...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
