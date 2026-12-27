const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
const port = Number(process.env.PORT) || 3000;
const appName = process.env.APP_NAME || `node-${port}`;

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Correlation ID + structured request/response trace matching Nginx upstream_trace
app.use((req, res, next) => {
    const startNs = process.hrtime.bigint();
    const incomingId = req.get('x-request-id');
    const requestId = incomingId && incomingId.trim()
        ? incomingId.trim()
        : crypto.randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);

    res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        console.log(JSON.stringify({
            ts: new Date().toISOString(),
            app: appName,
            port,
            requestId,
            method: req.method,
            path: req.originalUrl,
            status: res.statusCode,
            latencyMs: Number(durationMs.toFixed(2)),
            gateway: req.get('x-api-gateway') || 'direct',
            forwardedProto: req.get('x-forwarded-proto') || req.protocol
        }));
    });

    next();
});

// Existing static assets route (unchanged contract)
app.use('/images', express.static(path.join(__dirname, 'images')));

// Health probe for upstream/gateway checks
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        app: appName,
        port,
        requestId: req.requestId
    });
});

// API v1 routes (works both via Nginx /api/v1/... and direct calls)
const apiV1Router = express.Router();

apiV1Router.get('/status', (req, res) => {
    res.json({
        service: 'api-v1',
        app: appName,
        port,
        requestId: req.requestId,
        gateway: req.get('x-api-gateway') || 'direct'
    });
});

apiV1Router.post('/echo', (req, res) => {
    res.status(201).json({
        app: appName,
        port,
        requestId: req.requestId,
        echoed: req.body ?? null
    });
});

app.use('/api/v1', apiV1Router);

// Unmatched /api/v1 paths return JSON 404 instead of index.html
app.use('/api/v1', (req, res) => {
    res.status(404).json({
        error: 'Not Found',
        path: req.originalUrl,
        requestId: req.requestId
    });
});

// Existing root app fallback (preserved)
app.get('/', (req, res, next) => {
    res.sendFile(path.join(__dirname, 'index.html'), (err) => {
        if (err) next(err);
    });
});

app.listen(port, '0.0.0.0', () => {
    console.log(`${appName} is listening on http://127.0.0.1:${port}`);
});