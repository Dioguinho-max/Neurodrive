// Proxy HTTP de mesma origem: o navegador mantém o cookie HttpOnly na Vercel.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Public static list. Purchases and inventory still require the backend.
  if (req.method === 'GET' && req.url.split('?')[0] === '/api/catalog')
    return res.status(200).json({ skins: require('../server/catalog.cjs') });
  const configured = process.env.BACKEND_ORIGIN;
  if (!configured || !configured.startsWith('https://')) return res.status(503).json({ error: 'Backend ainda não configurado.' });
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end();
  const incoming = new URL(req.url, 'https://local.invalid');
  const pathname = incoming.pathname;
  if (!pathname.startsWith('/api/')) return res.status(404).end();
  try {
    const response = await fetch(new URL(pathname + incoming.search, new URL(configured).origin), {
      method: req.method, redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
        ...(req.headers.origin ? { Origin: req.headers.origin } : {}) },
      ...(req.method === 'POST' ? { body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}) } : {}),
    });
    const body = await response.text();
    try { JSON.parse(body); }
    catch { return res.status(502).json({ error: 'O servidor do jogo não respondeu corretamente. Tente novamente.' }); }
    const cookies = response.headers.getSetCookie();
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(response.status).send(body);
  } catch { res.status(502).json({ error: 'Backend indisponível. Tente novamente.' }); }
};
