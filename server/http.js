// server/http.js — static file serving, /healthz, /whoami, /config.js, /feedback.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const log = require('./log');
const { rooms } = require('./rooms');
const { clientIp, allowFeedback } = require('./abuse');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-XSS-Protection': '1; mode=block',
  'Content-Security-Policy':
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://js.sentry-cdn.com https://browser.sentry-cdn.com https://us-assets.i.posthog.com; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; " +
    "connect-src 'self' ws: wss: https://*.ingest.us.sentry.io https://*.sentry.io https://browser.sentry-cdn.com https://us.i.posthog.com https://us-assets.i.posthog.com;",
};

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY_HEADERS });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ...SECURITY_HEADERS,
    });
    res.end(data);
  });
}

function createHttpServer() {
  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];

    // Health check — used by Docker HEALTHCHECK and load balancers.
    if (url === '/healthz') {
      const body = JSON.stringify({ ok: true, rooms: rooms.size, uptime: process.uptime() });
      res.writeHead(200, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
      res.end(body);
      return;
    }

    // Runtime client config — serves telemetry keys from env so nothing secret is
    // committed. The Sentry DSN and PostHog project key are publish-safe (designed
    // to live in client code); we still source them from env for per-deploy control.
    if (url === '/config.js') {
      const cfg = {
        sentryDsn: process.env.SENTRY_DSN || '',
        posthogKey: process.env.POSTHOG_KEY || '',
        posthogHost: process.env.POSTHOG_HOST || 'https://us.i.posthog.com',
        release: `led-matrix-maze@${config.pkg.version}`,
        env: process.env.NODE_ENV || 'development',
        feedbackEnabled: !!process.env.FEEDBACK_WEBHOOK,
      };
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
      res.end(`window.APP_CONFIG = ${JSON.stringify(cfg)};`);
      return;
    }

    // Tiny JSON endpoint so the menu can show the LAN address to share.
    if (url === '/whoami') {
      const nets = require('os').networkInterfaces();
      const lan = Object.values(nets).flat().find((n) => n && n.family === 'IPv4' && !n.internal);
      res.writeHead(200, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
      res.end(JSON.stringify({ lan: lan ? lan.address : 'localhost' }));
      return;
    }

    // POST /feedback — in-game feedback submissions (P1-01).
    if (url === '/feedback' && req.method === 'POST') {
      const ip = clientIp(req);
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 4096) { req.destroy(); return; } // guard against huge payloads
      });
      req.on('end', () => {
        let parsed;
        try { parsed = JSON.parse(body); } catch {
          res.writeHead(400, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
          res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
          return;
        }

        const text = String(parsed.text || '').trim().slice(0, 1000);
        if (!text) {
          res.writeHead(400, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
          res.end(JSON.stringify({ ok: false, error: 'Feedback text is required' }));
          return;
        }

        if (!allowFeedback(ip)) {
          log.info('feedback rate-limited', { ip });
          res.writeHead(429, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
          res.end(JSON.stringify({ ok: false, error: 'Too many submissions — try again later.' }));
          return;
        }

        const meta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};
        log.info('feedback received', { ip, text: text.slice(0, 80), meta });

        const webhookUrl = process.env.FEEDBACK_WEBHOOK;
        if (!webhookUrl) {
          res.writeHead(200, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
          res.end(JSON.stringify({ ok: true, note: 'webhook not configured' }));
          return;
        }

        // Build Discord embed payload
        const embed = {
          title: 'In-game Feedback',
          description: text,
          color: 0x39ff88,
          fields: [
            { name: 'Version', value: String(meta.version || 'unknown'), inline: true },
            { name: 'Mode', value: String(meta.mode || 'unknown'), inline: true },
            { name: 'Level', value: String(meta.level || '—'), inline: true },
            { name: 'Platform', value: String(meta.platform || 'unknown'), inline: true },
            { name: 'URL', value: String(meta.url || '—'), inline: false },
          ],
          timestamp: new Date().toISOString(),
        };
        const payload = JSON.stringify({ embeds: [embed] });

        // Forward to Discord webhook using Node https module
        const https = require('https');
        const parsed_url = new URL(webhookUrl);
        const options = {
          hostname: parsed_url.hostname,
          port: 443,
          path: parsed_url.pathname + parsed_url.search,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          },
        };

        const webhookReq = https.request(options, (webhookRes) => {
          let respBody = '';
          webhookRes.on('data', (c) => { respBody += c; });
          webhookRes.on('end', () => {
            if (webhookRes.statusCode >= 200 && webhookRes.statusCode < 300) {
              res.writeHead(200, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
              res.end(JSON.stringify({ ok: true }));
            } else {
              log.error('feedback webhook failed', { status: webhookRes.statusCode, body: respBody.slice(0, 200) });
              res.writeHead(500, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
              res.end(JSON.stringify({ ok: false, error: 'Feedback delivery failed' }));
            }
          });
        });

        webhookReq.on('error', (err) => {
          log.error('feedback webhook request error', { err: err.message });
          res.writeHead(500, { 'Content-Type': 'application/json', ...SECURITY_HEADERS });
          res.end(JSON.stringify({ ok: false, error: 'Feedback delivery failed' }));
        });

        webhookReq.end(payload);
      });
      return;
    }

    let rel = url === '/' ? '/menu.html' : url;

    // /shared/engine.js is served from the shared dir; everything else from public.
    const base = rel.startsWith('/shared/') ? path.join(config.SHARED_DIR, rel.slice('/shared/'.length)) : path.join(config.PUBLIC_DIR, rel);
    const resolved = path.resolve(base);
    if (!resolved.startsWith(config.PUBLIC_DIR + path.sep) && !resolved.startsWith(config.SHARED_DIR + path.sep)) {
      res.writeHead(403); res.end('Forbidden');
      return;
    }
    serveFile(res, resolved);
  });

  return server;
}

module.exports = { createHttpServer };
