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
const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_SECRET = process.env.JWT_SECRET;
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) throw new Error('DATABASE_URL manquant.');
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET doit contenir au moins 32 caractères.');
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map(v => v.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origine non autorisée par CORS.'));
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});
app.use('/api', apiLimiter);

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const clean = value => typeof value === 'string' ? value.trim() : value;
const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));
const toInt = (value, fallback = 0) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};
const signToken = user => jwt.sign(
  { sub: user.id, role: user.role, email: user.email },
  JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '7d', issuer: 'business-center-api' }
);

function auth(required = true) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      if (!required) return next();
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    try {
      const payload = jwt.verify(token, JWT_SECRET, { issuer: 'business-center-api' });
      req.user = { id: payload.sub, role: payload.role, email: payload.email };
      return next();
    } catch {
      return res.status(401).json({ error: 'Jeton invalide ou expiré.' });
    }
  };
}
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Accès non autorisé.' });
  }
  next();
};

async function query(text, params = []) {
  return pool.query(text, params);
}
async function tableExists(table) {
  const result = await query(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = $1
    ) AS exists`, [table]
  );
  return result.rows[0].exists;
}

app.get('/', (_req, res) => res.json({
  name: 'BUSINESS CENTER API',
  version: '2.0.0',
  status: 'online',
  assistant: 'YALA AI',
  documentation: '/api/health'
}));

app.get('/api/health', asyncHandler(async (_req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok', database: 'connected', environment: NODE_ENV });
}));

// AUTHENTIFICATION
app.post('/api/auth/register', authLimiter, asyncHandler(async (req, res) => {
  const name = clean(req.body.name);
  const email = String(clean(req.body.email) || '').toLowerCase();
  const password = String(req.body.password || '');
  const phone = clean(req.body.phone) || null;
  const role = req.body.role === 'vendor' ? 'vendor' : 'customer';

  if (!name || !isEmail(email) || password.length < 8) {
    return res.status(400).json({
      error: 'Nom, adresse e-mail valide et mot de passe de 8 caractères minimum requis.'
    });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const result = await query(
      `INSERT INTO users (name, email, password_hash, phone, role, status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       RETURNING id, name, email, phone, role, status, created_at`,
      [name, email, passwordHash, phone, role]
    );
    const user = result.rows[0];
    res.status(201).json({ user, token: signToken(user) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Cet e-mail existe déjà.' });
    throw error;
  }
}));

app.post('/api/auth/login', authLimiter, asyncHandler(async (req, res) => {
  const email = String(clean(req.body.email) || '').toLowerCase();
  const password = String(req.body.password || '');
  const result = await query(
    `SELECT id, name, email, phone, role, status, password_hash
     FROM users WHERE email = $1 LIMIT 1`, [email]
  );
  const user = result.rows[0];
  if (!user || user.status !== 'active' || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }
  delete user.password_hash;
  res.json({ user, token: signToken(user) });
}));

app.get('/api/auth/me', auth(), asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, name, email, phone, role, status, created_at
     FROM users WHERE id = $1`, [req.user.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  res.json({ user: result.rows[0] });
}));

// PRODUITS
app.get('/api/products', asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(toInt(req.query.limit, 30), 1), 100);
  const offset = Math.max(toInt(req.query.offset, 0), 0);
  const category = clean(req.query.category);
  const search = clean(req.query.search);
  const conditions = [`p.status = 'active'`];
  const values = [];
  if (category) {
    values.push(category);
    conditions.push(`p.category_id::text = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(p.name ILIKE $${values.length} OR p.description ILIKE $${values.length})`);
  }
  values.push(limit, offset);
  const result = await query(
    `SELECT p.*, u.name AS vendor_name
     FROM products p
     LEFT JOIN users u ON u.id = p.vendor_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY p.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  res.json({ products: result.rows, limit, offset });
}));

app.post('/api/products', auth(), requireRole('vendor', 'admin'), asyncHandler(async (req, res) => {
  const { name, description = '', price, category_id = null, image_url = null,
    product_type = 'digital', chariow_url = null } = req.body;
  const amount = Number(price);
  if (!clean(name) || !Number.isFinite(amount) || amount < 0) {
    return res.status(400).json({ error: 'Nom et prix valide requis.' });
  }
  const result = await query(
    `INSERT INTO products
     (vendor_id, name, description, price, category_id, image_url, product_type, chariow_url, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active') RETURNING *`,
    [req.user.id, clean(name), description, amount, category_id, image_url, product_type, chariow_url]
  );
  res.status(201).json({ product: result.rows[0] });
}));

app.patch('/api/products/:id', auth(), requireRole('vendor', 'admin'), asyncHandler(async (req, res) => {
  const fields = ['name', 'description', 'price', 'category_id', 'image_url', 'product_type', 'chariow_url', 'status'];
  const sets = [];
  const values = [];
  for (const field of fields) {
    if (Object.hasOwn(req.body, field)) {
      values.push(req.body[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }
  if (!sets.length) return res.status(400).json({ error: 'Aucune modification fournie.' });
  values.push(req.params.id);
  const ownerClause = req.user.role === 'admin' ? '' : ` AND vendor_id = '${req.user.id}'`;
  const result = await query(
    `UPDATE products SET ${sets.join(', ')}, updated_at = NOW()
     WHERE id = $${values.length}${ownerClause} RETURNING *`, values
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Produit introuvable ou non autorisé.' });
  res.json({ product: result.rows[0] });
}));

// COMMANDES : création transactionnelle et partage 40% plateforme / 60% vendeur.
app.post('/api/orders', auth(), asyncHandler(async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!items.length || items.length > 50) {
    return res.status(400).json({ error: 'La commande doit contenir entre 1 et 50 articles.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let total = 0;
    const validated = [];
    for (const item of items) {
      const quantity = Math.min(Math.max(toInt(item.quantity, 1), 1), 99);
      const found = await client.query(
        `SELECT id, vendor_id, name, price, status, product_type
         FROM products WHERE id = $1 AND status = 'active' FOR SHARE`,
        [item.product_id]
      );
      if (!found.rows[0]) throw Object.assign(new Error('Un produit est indisponible.'), { status: 400 });
      const product = found.rows[0];
      const lineTotal = Number(product.price) * quantity;
      total += lineTotal;
      validated.push({ product, quantity, lineTotal });
    }
    const orderResult = await client.query(
      `INSERT INTO orders (customer_id, total_amount, currency, status, payment_status)
       VALUES ($1,$2,'XOF','pending','pending') RETURNING *`,
      [req.user.id, total]
    );
    const order = orderResult.rows[0];
    for (const item of validated) {
      await client.query(
        `INSERT INTO order_items
         (order_id, product_id, vendor_id, product_name, quantity, unit_price, total_price)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, item.product.id, item.product.vendor_id, item.product.name,
          item.quantity, item.product.price, item.lineTotal]
      );
      await client.query(
        `INSERT INTO commission_ledger
         (order_id, vendor_id, gross_amount, platform_amount, vendor_amount, status)
         VALUES ($1,$2,$3,$4,$5,'pending')`,
        [order.id, item.product.vendor_id, item.lineTotal,
          item.lineTotal * 0.40, item.lineTotal * 0.60]
      );
    }
    await client.query('COMMIT');
    res.status(201).json({
      order,
      message: 'Commande créée. Le paiement reste en attente de confirmation vérifiée.'
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

app.get('/api/orders/mine', auth(), asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT o.*, COALESCE(json_agg(json_build_object(
       'product_name', oi.product_name, 'quantity', oi.quantity,
       'unit_price', oi.unit_price, 'total_price', oi.total_price
     )) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
     FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.customer_id = $1 GROUP BY o.id ORDER BY o.created_at DESC`,
    [req.user.id]
  );
  res.json({ orders: result.rows });
}));

// Paiement : Chariow sert de caisse externe. Ne jamais marquer payé sur simple redirection.
app.get('/api/payments/checkout/:orderId', auth(), asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, customer_id, status, payment_status, total_amount
     FROM orders WHERE id = $1`, [req.params.orderId]
  );
  const order = result.rows[0];
  if (!order || (order.customer_id !== req.user.id && req.user.role !== 'admin')) {
    return res.status(404).json({ error: 'Commande introuvable.' });
  }
  const checkoutUrl = process.env.CHARIOW_CHECKOUT_URL;
  if (!checkoutUrl) return res.status(503).json({ error: 'Lien de paiement Chariow non configuré.' });
  res.json({
    checkout_url: checkoutUrl,
    order_id: order.id,
    amount: order.total_amount,
    currency: 'XOF',
    note: 'Après paiement, la confirmation doit provenir d’un webhook fournisseur vérifié.'
  });
}));

// YALA AI - clé OpenAI conservée côté serveur, jamais exposée au navigateur.
app.post('/api/yala/chat', auth(false), asyncHandler(async (req, res) => {
  const message = clean(req.body.message);
  const language = ['fr', 'en', 'dioula', 'moore'].includes(req.body.language) ? req.body.language : 'fr';
  if (!message || message.length > 4000) {
    return res.status(400).json({ error: 'Message requis (4 000 caractères maximum).' });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: 'YALA AI n’est pas encore configuré. Ajoutez OPENAI_API_KEY dans Render.' });
  }
  const instructions = `Tu es YALA AI, assistant officiel de BUSINESS CENTER.
Réponds dans la langue demandée (${language}) si tu la maîtrises, sinon demande poliment une clarification.
Aide clients et vendeurs sur les comptes, produits, commandes, livraison numérique et règles de la plateforme.
Ne prétends jamais qu'un paiement, remboursement, retrait ou livraison est confirmé sans vérification dans la base de données.
Ne demande jamais de mot de passe, code OTP ou clé secrète. Ne révèle aucune donnée privée.
Pour toute action financière ou administrative sensible, oriente vers le support humain.
Réponds clairement et professionnellement.`;
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
      instructions,
      input: message,
      max_output_tokens: 700
    })
  });
  const data = await response.json();
  if (!response.ok) {
    console.error('OpenAI error:', data.error?.message || response.status);
    return res.status(502).json({ error: 'YALA AI rencontre une erreur temporaire.' });
  }
  const answer = (data.output || [])
    .flatMap(item => item.content || [])
    .filter(item => item.type === 'output_text')
    .map(item => item.text)
    .join('\n');
  res.json({ assistant: 'YALA AI', language, answer: answer || 'Je n’ai pas pu générer une réponse.' });
}));

// WhatsApp Cloud API webhook Meta. Configurez l'URL /api/whatsapp/webhook dans Meta.
app.get('/api/whatsapp/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

app.post('/api/whatsapp/webhook', asyncHandler(async (req, res) => {
  const appSecret = process.env.META_APP_SECRET;
  const signature = req.get('x-hub-signature-256');
  if (appSecret) {
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret)
      .update(JSON.stringify(req.body)).digest('hex');
    const a = Buffer.from(signature || '');
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.sendStatus(401);
    }
  } else {
    console.warn('META_APP_SECRET absent : signature WhatsApp non vérifiée.');
  }
  // Réponse immédiate à Meta. Le traitement et l'envoi sont à compléter avec le numéro Cloud API.
  res.sendStatus(200);
  const entries = req.body?.entry || [];
  for (const entry of entries) {
    for (const change of entry.changes || []) {
      for (const msg of change.value?.messages || []) {
        if (msg.type === 'text' && msg.text?.body) {
          console.log('Message WhatsApp reçu de', msg.from, '- texte reçu (non journalisé).');
          // Pour répondre automatiquement : connecter ici /api/yala/chat puis l'endpoint
          // Graph API /{PHONE_NUMBER_ID}/messages avec WHATSAPP_ACCESS_TOKEN.
        }
      }
    }
  }
}));

app.get('/api/admin/overview', auth(), requireRole('admin'), asyncHandler(async (_req, res) => {
  const [users, products, orders] = await Promise.all([
    query('SELECT COUNT(*)::int AS count FROM users'),
    query('SELECT COUNT(*)::int AS count FROM products'),
    query(`SELECT COUNT(*)::int AS count,
                  COALESCE(SUM(total_amount),0)::numeric AS revenue
           FROM orders`)
  ]);
  res.json({
    users: users.rows[0].count,
    products: products.rows[0].count,
    orders: orders.rows[0].count,
    order_total: orders.rows[0].revenue
  });
}));

app.use((req, res) => res.status(404).json({ error: 'Route introuvable.' }));
app.use((err, _req, res, _next) => {
  console.error(err.stack || err.message || err);
  const status = Number(err.status) || (err.message?.includes('CORS') ? 403 : 500);
  res.status(status).json({
    error: status === 500 ? 'Erreur interne du serveur.' : err.message
  });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`BUSINESS CENTER API démarrée sur le port ${PORT}`);
});

async function shutdown(signal) {
  console.log(`${signal} reçu, arrêt du serveur...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
