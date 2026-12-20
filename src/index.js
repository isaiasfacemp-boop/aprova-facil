// Aprova Fácil: guarda fotos e PDFs dos ambientes para o cliente ver pelo link.
const MAX = 8 * 1024 * 1024;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (url.pathname === '/api/upload') {
      if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
      const tipo = (req.headers.get('content-type') || '').split(';')[0].trim();
      if (!TIPOS.includes(tipo)) return json({ error: 'Tipo de arquivo não permitido' }, 415);
      const buf = await req.arrayBuffer();
      if (buf.byteLength === 0 || buf.byteLength > MAX) return json({ error: 'Arquivo vazio ou maior que 8 MB' }, 413);
      const id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
      await env.FILES.put('f:' + id, buf, { metadata: { tipo } });
      return json({ id, tipo });
    }

    // O cliente confirmou no final: apaga os arquivos dessa aprovação.
    if (url.pathname === '/api/done') {
      if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
      let ids = [];
      try { ids = (await req.json()).ids || []; } catch (e) { return json({ error: 'Pedido inválido' }, 400); }
      ids = ids.filter(i => typeof i === 'string' && /^[0-9a-f]{24}$/.test(i)).slice(0, 60);
      await Promise.all(ids.map(i => env.FILES.delete('f:' + i)));
      return json({ apagados: ids.length });
    }

    if (url.pathname.startsWith('/api/file/')) {
      const id = url.pathname.slice('/api/file/'.length);
      if (!/^[0-9a-f]{24}$/.test(id)) return new Response('Não encontrado', { status: 404 });
      const r = await env.FILES.getWithMetadata('f:' + id, 'arrayBuffer');
      if (!r.value) return new Response('Não encontrado', { status: 404 });
      return new Response(r.value, {
        headers: {
          'content-type': r.metadata.tipo,
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff',
        },
      });
    }

    return env.ASSETS.fetch(req);
  },
};
