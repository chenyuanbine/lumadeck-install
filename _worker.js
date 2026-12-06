/**
 * Cloudflare Pages 高级模式 Worker（_worker.js）
 *
 * 绑定：
 *   FEEDBACK     KV 命名空间（未绑定时反馈接口返回 503；仍可用于缓存版本信息）
 *   ADMIN_TOKEN  开发者端口令（访问 /admin.html 时使用）
 *   UPDATE_VERSION 强制指定版本号（可选，应急覆盖 GitHub 查询结果）
 *   DOWNLOAD_URL 强制指定安装包直链（可选，优先于 GitHub Release 资产）
 *   GITHUB_TOKEN 可选，提高 GitHub API 限额（未认证 60 次/小时/IP）
 *
 * 接口：
 *   POST   /api/feedback                    提交反馈（JSON 或 multipart，最多 3 个附件）
 *   GET    /api/feedback                    健康检查
 *   GET    /api/feedback/list               反馈列表（需 Bearer 口令）
 *   GET    /api/feedback/attachment?key=    下载附件（需 Bearer 口令）
 *   DELETE /api/feedback?key=               删除反馈及其附件（需 Bearer 口令）
 *   GET    /api/update                     返回 GitHub Release 最新版本号与下载地址（别名 /update）
 *   GET    /api/download                   302 跳转到安装包直链（别名 /download，?info=1 返回 JSON）
 */

const CATEGORIES = new Set(['bug', 'idea', 'other']);
const MAX_MESSAGE = 2000;
const MAX_EMAIL = 120;
const MAX_PAGE = 300;
const MAX_FILES = 3;
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const MAX_JSON_BODY = 32 * 1024;
const TTL = 60 * 60 * 24 * 180;
const ALLOWED_TYPES = new Set([
    'image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'text/plain', 'application/json', 'application/pdf',
    'application/zip', 'application/x-zip-compressed', 'application/octet-stream',
]);
const RATE = { windowMs: 60_000, max: 6 };
const hits = new Map();

/* ---------- 软件更新 ---------- */
// 版本号以 GitHub Release 的 tag 为唯一来源：取 latest release 的 tag_name，
// 下载地址按 releases/download/<tag>/LumaDeck-win-x64-<tag>.zip 约定拼出。
// 结果在 KV 缓存 10 分钟，避免触发 GitHub 限流。
const GH_OWNER = 'chenyuanbine';
const GH_REPO = 'lumadeck-install';
const LATEST_CACHE_KEY = 'update:latest';
const LATEST_CACHE_TTL = 600; // 秒

// 兜底值：环境变量未配置且 GitHub 不可达时使用（本地离线开发也走这里）
const FALLBACK_VERSION = 'v1.0.11';
const FALLBACK_DOWNLOAD = 'https://github.com/chenyuanbine/lumadeck-install/releases/download/v1.0.11/LumaDeck-win-x64-v1.0.11.zip';

class HttpError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

const json = (data, status = 200, headers = {}) =>
    new Response(JSON.stringify(data), {
        status,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
    });

const clean = (value, max) =>
    typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : '';

function rateLimited(ip) {
    const now = Date.now();
    const rec = hits.get(ip);
    if (!rec || now > rec.reset) {
        hits.set(ip, { count: 1, reset: now + RATE.windowMs });
        return false;
    }
    rec.count += 1;
    return rec.count > RATE.max;
}

function bearer(request) {
    const header = request.headers.get('authorization') || '';
    return header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
}

function safeEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

function requireAdmin(request, env) {
    if (!env.ADMIN_TOKEN) {
        throw new HttpError(503, 'admin_not_configured', '未配置 ADMIN_TOKEN，请在 Pages 设置里添加环境变量');
    }
    if (!safeEqual(bearer(request), env.ADMIN_TOKEN)) {
        throw new HttpError(401, 'unauthorized', '口令无效');
    }
}

async function readSubmission(request) {
    const type = request.headers.get('content-type') || '';

    if (type.includes('application/json')) {
        const raw = await request.text();
        if (raw.length > MAX_JSON_BODY) throw new HttpError(413, 'too_large', '内容过长');
        let body;
        try {
            body = JSON.parse(raw);
        } catch {
            throw new HttpError(400, 'bad_json', '请求格式错误');
        }
        return { fields: body || {}, files: [] };
    }

    if (type.includes('multipart/form-data')) {
        const form = await request.formData();
        return {
            fields: {
                category: form.get('category'),
                message: form.get('message'),
                email: form.get('email'),
                page: form.get('page'),
            },
            files: form.getAll('files').filter((file) => file && typeof file === 'object' && file.size > 0),
        };
    }

    throw new HttpError(415, 'unsupported_media_type', '不支持的提交格式');
}

async function handleFeedback(request, env) {
    if (request.method === 'GET') {
        return json({ ok: true, service: 'lumadeck-feedback', storage: env.FEEDBACK ? 'kv' : 'none' });
    }
    if (request.method === 'DELETE') return handleDelete(request, env);
    if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405, { allow: 'GET, POST, DELETE' });

    // 未绑定 KV 时直接报错，避免反馈被静默丢弃
    if (!env.FEEDBACK) {
        return json({
            ok: false,
            error: 'storage_unavailable',
            message: '服务未接入 KV 存储，请稍后再试',
        }, 503);
    }

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (rateLimited(ip)) return json({ ok: false, error: 'rate_limited', message: '提交过于频繁，请稍后再试' }, 429);

    const { fields, files } = await readSubmission(request);

    const category = CATEGORIES.has(fields.category) ? fields.category : 'other';
    const message = clean(fields.message, MAX_MESSAGE);
    const email = clean(fields.email, MAX_EMAIL);
    const page = clean(fields.page, MAX_PAGE);

    if (message.length < 5) {
        return json({ ok: false, error: 'message_too_short', message: '请至少填写 5 个字符' }, 422);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ ok: false, error: 'invalid_email', message: '邮箱格式不正确' }, 422);
    }
    if (files.length > MAX_FILES) {
        return json({ ok: false, error: 'too_many_files', message: `最多上传 ${MAX_FILES} 个附件` }, 422);
    }
    for (const file of files) {
        if (file.size > MAX_FILE_SIZE) {
            return json({ ok: false, error: 'file_too_large', message: `附件「${file.name}」超过 2MB` }, 422);
        }
        if (file.type && !ALLOWED_TYPES.has(file.type)) {
            return json({ ok: false, error: 'file_type_not_allowed', message: `不支持附件类型：${file.name}` }, 422);
        }
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const attachments = [];

    // 附件与主记录写入同一个 KV 命名空间，并共用相同过期时间
    for (const [index, file] of files.entries()) {
        const key = `attachment:${id}:${index}`;
        await env.FEEDBACK.put(key, await file.arrayBuffer(), {
            metadata: { name: file.name, type: file.type, size: file.size },
            expirationTtl: TTL,
        });
        attachments.push({ key, name: file.name, type: file.type, size: file.size });
    }

    const entry = {
        id,
        category,
        message,
        email,
        page,
        attachments,
        country: request.headers.get('cf-ipcountry') || '',
        ua: clean(request.headers.get('user-agent'), 200),
        createdAt,
    };

    await env.FEEDBACK.put(`feedback:${createdAt}:${id}`, JSON.stringify(entry), { expirationTtl: TTL });

    return json({ ok: true, id, attachments: attachments.length });
}

async function handleList(request, env) {
    requireAdmin(request, env);

    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get('limit') || '100', 10) || 100, 1), 200);
    const cursor = url.searchParams.get('cursor') || undefined;

    if (!env.FEEDBACK) {
        return json({ ok: true, entries: [], cursor: null, done: true, warning: '未绑定 FEEDBACK 命名空间，暂无数据' });
    }

    const listed = await env.FEEDBACK.list({ prefix: 'feedback:', limit, cursor });
    const entries = (await Promise.all(listed.keys.map(async (item) => {
        const raw = await env.FEEDBACK.get(item.name);
        if (!raw) return null;
        try {
            return { ...JSON.parse(raw), kvKey: item.name };
        } catch {
            return null;
        }
    }))).filter(Boolean).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return json({
        ok: true,
        entries,
        cursor: listed.list_complete ? null : listed.cursor,
        done: Boolean(listed.list_complete),
    });
}

async function handleAttachment(request, env) {
    requireAdmin(request, env);

    const key = new URL(request.url).searchParams.get('key') || '';
    if (!key.startsWith('attachment:')) return json({ ok: false, error: 'bad_key' }, 400);
    if (!env.FEEDBACK) return json({ ok: false, error: 'not_found' }, 404);

    const { value, metadata } = await env.FEEDBACK.getWithMetadata(key, 'arrayBuffer');
    if (!value) return json({ ok: false, error: 'not_found' }, 404);

    const name = encodeURIComponent(metadata?.name || 'attachment');
    return new Response(value, {
        headers: {
            'content-type': metadata?.type || 'application/octet-stream',
            'content-disposition': `attachment; filename*=UTF-8''${name}`,
            'cache-control': 'no-store',
        },
    });
}

async function handleDelete(request, env) {
    requireAdmin(request, env);

    const key = new URL(request.url).searchParams.get('key') || '';
    if (!key.startsWith('feedback:')) return json({ ok: false, error: 'bad_key' }, 400);
    if (!env.FEEDBACK) return json({ ok: false, error: 'not_found' }, 404);

    const raw = await env.FEEDBACK.get(key);
    if (raw) {
        try {
            const entry = JSON.parse(raw);
            for (const file of entry.attachments || []) {
                await env.FEEDBACK.delete(file.key);
            }
        } catch {
            // 内容损坏时仍删除主记录
        }
    }
    await env.FEEDBACK.delete(key);
    return json({ ok: true });
}

/* ---------- 更新检查 ---------- */

// 解析最新版本：环境变量覆盖 → KV 缓存 → GitHub latest release → 兜底
async function resolveRelease(env) {
    const forced = clean(env.UPDATE_VERSION, 32);
    if (forced) {
        return { version: forced, url: clean(env.DOWNLOAD_URL, 800) || FALLBACK_DOWNLOAD, publishedAt: '' };
    }

    const kv = env.FEEDBACK;
    if (kv) {
        try {
            const cached = await kv.get(LATEST_CACHE_KEY);
            if (cached) {
                const hit = JSON.parse(cached);
                if (hit && hit.version && hit.url) return hit;
            }
        } catch (_) { /* 缓存损坏时忽略，继续请求 GitHub */ }
    }

    try {
        const headers = {
            accept: 'application/vnd.github+json',
            'user-agent': 'lumadeck-site',
            'x-github-api-version': '2022-11-28',
        };
        // 未认证接口限 60 次/小时/IP；配置 GITHUB_TOKEN 可提升到 5000 次
        const token = clean(env.GITHUB_TOKEN, 200);
        if (token) headers.authorization = `Bearer ${token}`;

        const res = await fetch(`https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/releases/latest`, {
            headers,
            cf: { cacheTtl: 300 },
        });
        if (res.ok) {
            const data = await res.json();
            // 只看 release 的 tag，不看资产名称；下载地址按约定用 tag 拼出来
            const version = clean(data.tag_name, 32);
            if (version) {
                const url = `https://github.com/${GH_OWNER}/${GH_REPO}/releases/download/${version}/LumaDeck-win-x64-${version}.zip`;
                const payload = { version, url, publishedAt: clean(data.published_at, 40) };
                if (kv) {
                    try { await kv.put(LATEST_CACHE_KEY, JSON.stringify(payload), { expirationTtl: LATEST_CACHE_TTL }); } catch (_) {}
                }
                return payload;
            }
        }
    } catch (_) { /* 网络异常走兜底 */ }

    return {
        version: FALLBACK_VERSION,
        url: clean(env.DOWNLOAD_URL, 800) || FALLBACK_DOWNLOAD,
        publishedAt: '',
    };
}

// 返回版本号与安装包地址，是否更新、怎么下载由软件自己判断
async function handleUpdate(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ ok: false, error: 'method_not_allowed' }, 405, { allow: 'GET, HEAD' });
    }
    const rel = await resolveRelease(env);
    return json({
        ok: true,
        version: rel.version,
        download: rel.url,
        publishedAt: rel.publishedAt,
    }, 200, { 'cache-control': 'public, max-age=60' });
}

// 供程序下载安装包：默认 302 到直链，?info=1 返回元数据
async function handleDownload(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ ok: false, error: 'method_not_allowed' }, 405, { allow: 'GET, HEAD' });
    }

    const rel = await resolveRelease(env);
    const target = clean(env.DOWNLOAD_URL, 800) || rel.url;
    const absolute = new URL(target, request.url).href;

    if (new URL(request.url).searchParams.get('info') === '1') {
        return json({
            ok: true,
            version: rel.version,
            url: absolute,
            size: Number(env.DOWNLOAD_SIZE) || 0,
            sha256: clean(env.DOWNLOAD_SHA256, 128),
        }, 200, { 'cache-control': 'public, max-age=60' });
    }

    // 交给客户端/R2 处理断点续传，Worker 不转发大文件
    return new Response(null, {
        status: 302,
        headers: {
            location: absolute,
            'cache-control': 'public, max-age=60',
            'x-lumadeck-version': rel.version,
        },
    });
}

export default {
    async fetch(request, env) {
        const { pathname } = new URL(request.url);
        try {
            if (pathname === '/api/feedback') return await handleFeedback(request, env);
            if (pathname === '/api/feedback/list') return await handleList(request, env);
            if (pathname === '/api/feedback/attachment') return await handleAttachment(request, env);
            if (pathname === '/api/update' || pathname === '/update') return await handleUpdate(request, env);
            if (pathname === '/api/download' || pathname === '/download') return await handleDownload(request, env);
            if (pathname.startsWith('/api/')) return json({ ok: false, error: 'not_found' }, 404);
        } catch (err) {
            if (err instanceof HttpError) {
                return json({ ok: false, error: err.code, message: err.message }, err.status);
            }
            console.error(err);
            return json({ ok: false, error: 'server_error', message: '服务暂时不可用' }, 500);
        }

        if (env.ASSETS) return env.ASSETS.fetch(request);
        return new Response('Not Found', { status: 404 });
    },
};
