import { randomBytes, timingSafeEqual } from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import { handleApi } from '../shared/api';
import { MemoryStore } from '../shared/memoryStore';
import { returnPath } from '../shared/route';
import { STARTERS } from '../shared/starters';
import type { Store } from '../shared/store';
import type { User } from '../shared/types';
import { connect, PgStore } from './pgStore';
import { createSessionToken, isAdminEmail, SESSION_COOKIE, SESSION_MAX_AGE_MS, verifySessionToken } from './session';

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

/** HUB_DEMO=1 runs without a database: starter content only, and nothing is kept after a restart. */
const demo = process.env.HUB_DEMO === '1';
const DEMO_USER: User = { id: 1, email: 'demo@example.com', name: 'ผู้ทดลองใช้', avatar: null, role: 'admin' };

let pg: PgStore | null = null;
const database = () => (pg ??= new PgStore(connect(env('DATABASE_URL'))));
const memory = demo ? MemoryStore.fromSeeds(STARTERS) : null;
let ready: Promise<void> | null = null;
async function store(): Promise<Store> {
  if (memory) return memory;
  ready ??= database().addStarters(STARTERS);
  try { await ready; } catch (err) { ready = null; throw err; } // try again on the next request
  return database();
}

const cookies = { httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.NODE_ENV === 'production' } as const;
const STATE_COOKIE = 'oauth_state';
const RETURN_COOKIE = 'return_to';

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

async function currentUser(req: express.Request): Promise<User | null> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return null;
  if (demo) return token === 'demo' ? DEMO_USER : null;
  const id = verifySessionToken(token, env('OAUTH_CLIENT_SECRET'));
  return id ? database().userById(Number(id)) : null;
}

// APP_URL fixes the address Google returns to, so a forged Host header cannot change it.
const callbackUrl = () => `${env('APP_URL').replace(/\/$/, '')}/api/auth/callback`;

app.get('/api/auth/start', (req, res) => {
  const back = returnPath(req.query.to);
  if (demo) {
    res.cookie(SESSION_COOKIE, 'demo', cookies);
    return res.redirect(back);
  }
  try {
    const state = randomBytes(24).toString('base64url');
    const query = new URLSearchParams({
      client_id: env('OAUTH_CLIENT_ID'), redirect_uri: callbackUrl(), response_type: 'code',
      scope: 'openid email profile', prompt: 'select_account', state,
    });
    res.cookie(STATE_COOKIE, state, { ...cookies, maxAge: 10 * 60_000 });
    res.cookie(RETURN_COOKIE, back.slice(1), { ...cookies, maxAge: 10 * 60_000 });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query}`);
  } catch (err) {
    console.error('Sign-in is not configured:', err);
    res.redirect(back.replace('/', '/?signin=failed'));
  }
});

app.get('/api/auth/callback', async (req, res) => {
  const back = returnPath(req.cookies?.[RETURN_COOKIE]);
  res.clearCookie(RETURN_COOKIE, cookies);
  try {
    const expected = Buffer.from(String(req.cookies?.[STATE_COOKIE] ?? ''));
    const given = Buffer.from(String(req.query.state ?? ''));
    res.clearCookie(STATE_COOKIE, cookies);
    if (!expected.length || expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new Error('OAuth state does not match');
    }
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code: String(req.query.code ?? ''), client_id: env('OAUTH_CLIENT_ID'), client_secret: env('OAUTH_CLIENT_SECRET'),
        redirect_uri: callbackUrl(), grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) throw new Error(`Google token exchange failed with status ${tokenRes.status}`);
    const { access_token } = await tokenRes.json() as { access_token: string };
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${access_token}` } });
    if (!infoRes.ok) throw new Error(`Google userinfo failed with status ${infoRes.status}`);
    const info = await infoRes.json() as { email?: string; email_verified?: boolean | string; name?: string; picture?: string };
    if (!info.email || String(info.email_verified) !== 'true') throw new Error('Google account has no verified email');

    const admins = (process.env.ADMIN_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
    const user = await database().signIn({
      email: info.email, name: info.name || info.email.split('@')[0], avatar: info.picture ?? null,
      role: isAdminEmail(info.email, admins) ? 'admin' : 'member',
    });
    res.cookie(SESSION_COOKIE, createSessionToken(String(user.id), env('OAUTH_CLIENT_SECRET')), { ...cookies, maxAge: SESSION_MAX_AGE_MS });
    res.redirect(back);
  } catch (err) {
    console.error('Sign-in failed:', err);
    res.redirect(back.replace('/', '/?signin=failed'));
  }
});

app.post('/api/auth/signout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, cookies);
  res.json({ ok: true });
});

app.all('/api/*', async (req, res) => {
  // Browsers cannot send JSON cross-site without asking first, so this blocks forged form posts.
  if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ error: 'ต้องส่งข้อมูลแบบ JSON' });
  try {
    const user = await currentUser(req);
    const result = await handleApi(await store(), user, { method: req.method, path: req.path.slice('/api/'.length), body: req.body });
    res.set('Cache-Control', 'no-store').status(result.status).json(result.body);
  } catch (err) {
    console.error('Request failed:', err);
    res.status(503).json({ error: 'เชื่อมต่อฐานข้อมูลไม่ได้ ลองใหม่อีกครั้ง' });
  }
});

export default app;
