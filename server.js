import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import pg from 'pg';

const { Pool } = pg;
const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false });
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET doit contenir au moins 32 caractères aléatoires.');
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: (process.env.FRONTEND_ORIGIN || '').split(',').filter(Boolean) }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const auth = (role) => (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Connexion requise.' });
    const claims = jwt.verify(header.slice(7), JWT_SECRET);
    req.user = { id: claims.sub, role: claims.role };
    if (role && claims.role !== role && claims.role !== 'admin') return res.status(403).json({ error: 'Accès non autorisé.' });
    next();
  } catch { res.status(401).json({ error: 'Session invalide ou expirée.' }); }
};
const audit = async (client, actor, action, type, id, metadata = {}) => client.query(
  'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
  [actor, action, type, id || null, JSON.stringify(metadata)]
);
const commission = amount => ({ platform: Math.floor(amount * 0.40), vendor: amount - Math.floor(amount * 0.40) });
app.get('/', (req, res) => {
  res.send('Serveur centre d’affaires en ligne !');
});app.get('/api/health'asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, database: 'connected', service: 'BUSINESS CENTER API' });
}));

app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const { name, email, password, phone } = req.body || {};
  if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || typeof password !== 'string' || password.length < 10) return res.status(400).json({ error: 'Nom, e-mail valide et mot de passe de 10 caractères minimum requis.' });
  const hash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await pool.query('INSERT INTO users(name,email,password_hash,phone) VALUES($1,lower($2),$3,$4) RETURNING id,name,email,role,status', [name.trim(), email.trim(), hash, phone || null]);
    res.status(201).json({ user: rows[0] });
  } catch (e) { if (e.code === '23505') return res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée.' }); throw e; }
}));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const { email, password } = req.body || {};
  const { rows } = await pool.query('SELECT id,name,email,password_hash,role,status FROM users WHERE email=lower($1)', [email || '']);
  const u = rows[0];
  if (!u || u.status !== 'active' || !(await bcrypt.compare(password || '', u.password_hash))) return res.status(401).json({ error: 'Identifiants incorrects ou compte inactif.' });
  const token = jwt.sign({ role: u.role }, JWT_SECRET, { subject: u.id, expiresIn: '2h', issuer: 'business-center' });
  res.json({ token, user: { id: u.id, name: u.name, email: u.email, role: u.role } });
}));

app.get('/api/products', asyncRoute(async (req, res) => {
  const { rows } = await pool.query(`SELECT p.id,p.title,p.description,p.price_amount,p.currency,p.delivery_mode,c.name category,c.slug category_slug,v.store_name vendor
    FROM products p JOIN categories c ON c.id=p.category_id LEFT JOIN vendors v ON v.user_id=p.vendor_id
    WHERE p.status='published' AND ($1::text IS NULL OR c.slug=$1) ORDER BY p.created_at DESC LIMIT 100`, [req.query.category || null]);
  res.json({ products: rows });
}));

app.post('/api/vendor/apply', auth(), asyncRoute(async (req, res) => {
  const { storeName, description } = req.body || {};
  if (!storeName?.trim()) return res.status(400).json({ error: 'Le nom de boutique est obligatoire.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`INSERT INTO vendors(user_id,store_name,description,status) VALUES($1,$2,$3,'pending')
      ON CONFLICT(user_id) DO UPDATE SET store_name=EXCLUDED.store_name,description=EXCLUDED.description,status='pending' RETURNING id,store_name,status`, [req.user.id, storeName.trim(), description || null]);
    await audit(client, req.user.id, 'vendor_application_submitted', 'vendor', rows[0].id);
    await client.query('COMMIT');
    res.status(201).json({ vendor: rows[0] });
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}));

app.get('/api/vendor/dashboard', auth('vendor'), asyncRoute(async (req, res) => {
  const vendor = await pool.query("SELECT id,store_name,status FROM vendors WHERE user_id=$1", [req.user.id]);
  if (!vendor.rowCount || vendor.rows[0].status !== 'approved') return res.status(403).json({ error: 'Boutique non encore approuvée.' });
  const [products, orders, balance] = await Promise.all([
    pool.query('SELECT count(*)::int total, count(*) FILTER(WHERE status=\'published\')::int published, count(*) FILTER(WHERE status=\'pending\')::int pending FROM products WHERE vendor_id=$1', [req.user.id]),
    pool.query('SELECT count(DISTINCT o.id)::int total FROM orders o JOIN order_items i ON i.order_id=o.id WHERE i.vendor_id=$1', [req.user.id]),
    pool.query("SELECT COALESCE(sum(vendor_amount),0)::bigint amount FROM commission_ledger WHERE vendor_id=$1 AND status='available'", [req.user.id])
  ]);
  res.json({ store: vendor.rows[0], products: products.rows[0], orders: orders.rows[0], available_balance: balance.rows[0].amount });
}));

app.get('/api/vendor/products', auth('vendor'), asyncRoute(async (req, res) => {
  const { rows } = await pool.query('SELECT id,title,price_amount,currency,status,created_at FROM products WHERE vendor_id=$1 ORDER BY created_at DESC', [req.user.id]);
  res.json({ products: rows });
}));

app.post('/api/vendor/products', auth('vendor'), asyncRoute(async (req, res) => {
  const { categorySlug, title, description, priceAmount, currency = 'XOF', deliveryMode = 'manual' } = req.body || {};
  if (!title?.trim() || !description?.trim() || !Number.isSafeInteger(priceAmount) || priceAmount < 0 || !['XOF','EUR','USD'].includes(currency) || !['automatic','manual'].includes(deliveryMode)) return res.status(400).json({ error: 'Informations produit invalides.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const v = await client.query("SELECT id FROM vendors WHERE user_id=$1 AND status='approved'", [req.user.id]);
    if (!v.rowCount) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Votre boutique doit être approuvée.' }); }
    const c = await client.query('SELECT id FROM categories WHERE slug=$1', [categorySlug]);
    if (!c.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Catégorie inconnue.' }); }
    const p = await client.query(`INSERT INTO products(vendor_id,category_id,title,description,price_amount,currency,delivery_mode,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,'pending') RETURNING id,title,price_amount,currency,status`, [req.user.id,c.rows[0].id,title.trim(),description.trim(),priceAmount,currency,deliveryMode]);
    await audit(client, req.user.id, 'product_submitted', 'product', p.rows[0].id);
    await client.query('COMMIT'); res.status(201).json({ product: p.rows[0], message: 'Produit envoyé à la modération.' });
  } catch(e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}));

app.get('/api/admin/dashboard', auth('admin'), asyncRoute(async (_req, res) => {
  const [users, vendors, products, orders, pendingWithdrawals] = await Promise.all([
    pool.query('SELECT count(*)::int total FROM users'),
    pool.query("SELECT count(*)::int total,count(*) FILTER(WHERE status='pending')::int pending FROM vendors"),
    pool.query("SELECT count(*)::int total,count(*) FILTER(WHERE status='pending')::int pending FROM products"),
    pool.query('SELECT count(*)::int total FROM orders'),
    pool.query("SELECT count(*)::int total FROM withdrawals WHERE status='requested'")
  ]);
  res.json({ users: users.rows[0], vendors: vendors.rows[0], products: products.rows[0], orders: orders.rows[0], pending_withdrawals: pendingWithdrawals.rows[0].total });
}));

app.get('/api/admin/review-queue', auth('admin'), asyncRoute(async (_req, res) => {
  const [vendors, products] = await Promise.all([
    pool.query("SELECT v.id,v.store_name,v.description,v.created_at,u.email FROM vendors v JOIN users u ON u.id=v.user_id WHERE v.status='pending' ORDER BY v.created_at"),
    pool.query("SELECT p.id,p.title,p.description,p.price_amount,p.currency,p.created_at,c.name category,v.store_name vendor FROM products p JOIN categories c ON c.id=p.category_id LEFT JOIN vendors v ON v.user_id=p.vendor_id WHERE p.status='pending' ORDER BY p.created_at")
  ]);
  res.json({ vendors: vendors.rows, products: products.rows });
}));

app.post('/api/admin/vendors/:id/approve', auth('admin'), asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const v = await client.query("UPDATE vendors SET status='approved',reviewed_at=now(),reviewed_by=$2 WHERE id=$1 AND status='pending' RETURNING id,user_id,store_name,status", [req.params.id,req.user.id]);
    if (!v.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Demande vendeur introuvable.' }); }
    await client.query("UPDATE users SET role='vendor' WHERE id=$1", [v.rows[0].user_id]);
    await audit(client, req.user.id, 'vendor_approved', 'vendor', v.rows[0].id);
    await client.query('COMMIT'); res.json({ vendor: v.rows[0] });
  } catch(e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}));

app.post('/api/admin/products/:id/approve', auth('admin'), asyncRoute(async (req, res) => {
  const { rows } = await pool.query("UPDATE products SET status='published',reviewed_at=now(),reviewed_by=$2 WHERE id=$1 AND status='pending' RETURNING id,title,status", [req.params.id,req.user.id]);
  if (!rows.length) return res.status(404).json({ error: 'Produit en attente introuvable.' });
  await pool.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4)', [req.user.id,'product_approved','product',rows[0].id]);
  res.json({ product: rows[0] });
}));

app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'Erreur serveur. Consultez les journaux côté hébergement.' }); });
const port = Number(process.env.PORT || 4000);
const server = app.listen(port, () => console.log(`BUSINESS CENTER API démarrée sur ${port}`));
process.on('SIGTERM', async () => { server.close(); await pool.end(); });
