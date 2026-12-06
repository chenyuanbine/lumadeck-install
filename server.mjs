// 本地预览服务器：静态资源 + 复用 _worker.js 的反馈接口
// 用法：npm run dev（默认 3000 端口，可用 PORT 覆盖）
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import worker from './_worker.js';

const root = process.cwd();
const port = Number(process.env.PORT || 3000);

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.zip': 'application/zip',
};

// 本地 KV 替身：数据落在 .data/kv.json，支持 put/get/getWithMetadata/list/delete
const dataDir = join(root, '.data');
const kvFile = join(dataDir, 'kv.json');
let kvStore = {};

try {
    kvStore = JSON.parse(await readFile(kvFile, 'utf8'));
} catch {
    kvStore = {};
}

async function persistKv() {
    await mkdir(dataDir, { recursive: true });
    await writeFile(kvFile, JSON.stringify(kvStore), 'utf8');
}

const toBuffer = (value) => {
    if (typeof value === 'string') return Buffer.from(value, 'utf8');
    if (value instanceof ArrayBuffer) return Buffer.from(value);
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
};

const kv = {
    async put(key, value, options = {}) {
        const raw = toBuffer(value);
        kvStore[key] = {
            value: raw.toString('base64'),
            isText: typeof value === 'string',
            metadata: options.metadata || null,
        };
        await persistKv();
    },
    async get(key, type) {
        const item = kvStore[key];
        if (!item) return null;
        const buf = Buffer.from(item.value, 'base64');
        return type === 'arrayBuffer' ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf.toString('utf8');
    },
    async getWithMetadata(key, type) {
        const item = kvStore[key];
        if (!item) return { value: null, metadata: null };
        const buf = Buffer.from(item.value, 'base64');
        const value = type === 'arrayBuffer' ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf.toString('utf8');
        return { value, metadata: item.metadata };
    },
    async delete(key) {
        delete kvStore[key];
        await persistKv();
    },
    async list(options = {}) {
        const prefix = options.prefix || '';
        const limit = options.limit || 1000;
        const names = Object.keys(kvStore).filter((name) => name.startsWith(prefix)).sort();
        const start = options.cursor ? names.indexOf(options.cursor) + 1 : 0;
        const page = names.slice(start, start + limit);
        const listComplete = start + limit >= names.length;
        return {
            keys: page.map((name) => ({ name, metadata: kvStore[name].metadata })),
            list_complete: listComplete,
            cursor: listComplete ? undefined : names[start + limit],
        };
    },
};


async function serveStatic(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/' || pathname === '') pathname = '/index.html';

    const filePath = join(root, normalize(pathname));
    if (!filePath.startsWith(root)) {
        res.writeHead(403).end('Forbidden');
        return;
    }

    try {
        const body = await readFile(filePath);
        res.writeHead(200, {
            'content-type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream',
            'cache-control': 'no-cache',
        });
        res.end(body);
        return;
    } catch {
        // 继续尝试补 .html（/admin → /admin.html）
    }

    if (!extname(pathname)) {
        try {
            const body = await readFile(`${filePath}.html`);
            res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
            res.end(body);
            return;
        } catch {
            // 落到 404
        }
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not Found');
}

const server = http.createServer(async (req, res) => {
    const isApi = req.url.startsWith('/api/')
        || req.url === '/update' || req.url.startsWith('/update?')
        || req.url === '/download' || req.url.startsWith('/download?');
    if (isApi) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;

        const request = new Request(`http://localhost${req.url}`, {
            method: req.method,
            headers: req.headers,
            body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
        });

        const response = await worker.fetch(request, {
            FEEDBACK: kv,
            ADMIN_TOKEN: process.env.ADMIN_TOKEN || 'dev-token',
        });
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
    }

    await serveStatic(req, res);
});

server.listen(port, '0.0.0.0', () => {
    console.log(`LumaDeck dev server → http://localhost:${port}`);
});
