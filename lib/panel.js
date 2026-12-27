import { randomUUID } from 'node:crypto';

export function panelHandler(router, desktop = !!process.versions.electron) {
  // The desktop bridge can strip Origin. Bind a challenge to the authenticated
  // owner peer, never to a request-supplied identity. No remote configuration.
  const proofs = new WeakMap();
  return async (req, res, peer) => {
    function send(code, body) {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(body));
    }
    const { host, origin } = req.headers, site = req.headers['sec-fetch-site'];
    if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host ?? '') || peer?.principal?.kind !== 'owner' || peer.signal?.aborted ||
        !['::1','127.0.0.1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress) ||
        (origin !== undefined && origin !== `${req.socket.encrypted ? 'https' : 'http'}://${host}`) ||
        (site !== undefined && site !== 'same-origin')) return send(403, { error: 'localOnly' });
    const bridged = desktop && origin === undefined && site === undefined;
    const closed = new AbortController();
    res.once('close', () => closed.abort());
    const exec = { signal: peer.signal ? AbortSignal.any([closed.signal, peer.signal]) : closed.signal };
    try {
      if (req.method === 'GET') {
        if (bridged) {
          if (!proofs.has(peer)) proofs.set(peer, randomUUID());
          res.setHeader('X-Dcr-Proof', proofs.get(peer));
        }
        return send(200, await router.status(exec, true));
      }
      if (req.method !== 'POST') return send(405, { error: 'invalid' });
      const proof = proofs.get(peer);
      if ((!origin && !(bridged && proof && req.headers['x-dcr-proof'] === proof)) || req.headers['x-dcr-client'] !== '1' ||
          req.headers['content-type'] !== 'application/json') return send(403, { error: 'localOnly' });
      const chunks = []; let bytes = 0;
      for await (const chunk of req) {
        if ((bytes += chunk.length) > 1024) return send(413, { error: 'invalid' });
        chunks.push(chunk);
      }
      let args;
      try { args = JSON.parse(Buffer.concat(chunks).toString()); } catch { return send(400, { error: 'invalid' }); }
      if (!args || !['add','remove','resume','pause','models','preview'].includes(args.action) ||
          Object.keys(args).some(k => !['action','device','revision','provider'].includes(k))) return send(400, { error: 'invalid' });
      if (args.action === 'preview') return send(200, await router.preview(args, exec));
      if (args.action === 'models') return send(200, await router.run({ action: 'models', device: args.device, provider: args.provider }, exec));
      return send(200, await router.change(args, exec));
    } catch (e) {
      const known = ['changed','identity','limit','readOnly','notApproved','notExposed','toolPaused','notSelected','offline','invalid'];
      send(409, { error: known.includes(e.message) ? e.message : 'unavailable' });
    }
  };
}
