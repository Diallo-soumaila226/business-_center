
      `SELECT count(*)::int total
       FROM withdrawals WHERE status='requested'`
    ]);

  res.json({
    success: true,
    users: users.rows[0],
    vendors: vendors.rows[0],
    products: products.rows[0],
    orders: orders.rows[0],
    pending_withdrawals: withdrawals.rows[0].total
  });
}));

// FILE D'ATTENTE ADMIN
app.get('/api/admin/review-queue', auth('admin'), asyncRoute(async (_req, res) => {
  const [vendors, products] = await Promise.all([
    pool.query(
      `SELECT v.id,v.store_name,v.description,v.created_at,u.email
       FROM vendors v
       JOIN users u ON u.id=v.user_id
       WHERE v.status='pending'
       ORDER BY v.created_at`
    ),
    pool.query(
      `SELECT p.id,p.title,p.description,p.price_amount,
       p.currency,p.created_at,c.name AS category,
       v.store_name AS vendor
       FROM products p
       JOIN categories c ON c.id=p.category_id
       LEFT JOIN vendors v ON v.user_id=p.vendor_id
       WHERE p.status='pending'
       ORDER BY p.created_at`
    )
  ]);

  res.json({
    success: true,
    vendors: vendors.rows,
    products: products.rows
  });
}));

// APPROBATION VENDEUR
app.post('/api/admin/vendors/:id/approve', auth('admin'), asyncRoute(async (req, res) => {
  if (!isUUID(req.params.id)) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const vendor = await client.query(
      `UPDATE vendors
       SET status='approved',reviewed_at=now(),reviewed_by=$2
       WHERE id=$1 AND status='pending'
       RETURNING id,user_id,store_name,status`,
      [req.params.id, req.user.id]
    );

    if (!vendor.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Demande vendeur introuvable.'
      });
    }

    await client.query(
      "UPDATE users SET role='vendor' WHERE id=$1",
      [vendor.rows[0].user_id]
    );

    await audit(
      client,
      req.user.id,
      'vendor_approved',
      'vendor',
      vendor.rows[0].id
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      vendor: vendor.rows[0]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

// REJET VENDEUR
app.post('/api/admin/vendors/:id/reject', auth('admin'), asyncRoute(async (req, res) => {
  if (!isUUID(req.params.id)) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE vendors
       SET status='rejected',reviewed_at=now(),reviewed_by=$2
       WHERE id=$1 AND status='pending'
       RETURNING id,store_name,status`,
      [req.params.id, req.user.id]
    );

    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Demande vendeur introuvable.'
      });
    }

    await audit(client, req.user.id, 'vendor_rejected',
      'vendor', result.rows[0].id);

    await client.query('COMMIT');

    res.json({ success: true, vendor: result.rows[0] });

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

// APPROBATION PRODUIT
app.post('/api/admin/products/:id/approve', auth('admin'), asyncRoute(async (req, res) => {
  if (!isUUID(req.params.id)) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const product = await client.query(
      `UPDATE products
       SET status='published',reviewed_at=now(),reviewed_by=$2
       WHERE id=$1 AND status='pending'
       RETURNING id,title,status`,
      [req.params.id, req.user.id]
    );

    if (!product.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Produit en attente introuvable.'
      });
    }

    await audit(client, req.user.id, 'product_approved',
      'product', product.rows[0].id);

    await client.query('COMMIT');

    res.json({ success: true, product: product.rows[0] });

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

// REJET PRODUIT
app.post('/api/admin/products/:id/reject', auth('admin'), asyncRoute(async (req, res) => {
  if (!isUUID(req.params.id)) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const product = await client.query(
      `UPDATE products
       SET status='rejected',reviewed_at=now(),reviewed_by=$2
       WHERE id=$1 AND status='pending'
       RETURNING id,title,status`,
      [req.params.id, req.user.id]
    );

    if (!product.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Produit introuvable.'
      });
    }

    await audit(client, req.user.id, 'product_rejected',
      'product', product.rows[0].id);

    await client.query('COMMIT');

    res.json({ success: true, product: product.rows[0] });

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

// CALCUL INDICATIF DE COMMISSION
app.post('/api/commission/calculate', async (req, res) => {
  const amount = Number(req.body?.amount);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return res.status(400).json({
      error: 'Montant invalide.'
    });
  }

  res.json({
    success: true,
    currency: 'XOF',
    total: amount,
    commission: commission(amount)
  });
}));

// ROUTE INCONNUE
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route introuvable.'
  });
}));

// GESTION GENERALE DES ERREURS
app.use((err, req, res, next) => {
  console.error('Erreur serveur:', err.message);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    success: false,
    error: 'Erreur interne du serveur.'
  });
});

// DEMARRAGE
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`BUSINESS CENTER API démarrée sur le port ${PORT}`);
});

// ARRET PROPRE
const shutdown = async () => {
  console.log('Arrêt de BUSINESS CENTER...');

  server.close(async () => {
    await pool.end();
    process.exit(0);
  });

  setTimeout(() => process.exit(1), 10000).unref();
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
