import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { createEmailService } from '../../lib/email';
import {
  createMagicLink, createSession, createUser, deleteSession, getScanCounter,
  getSession, getSubscription, getTierLimits, getUserById, incrementScanCounter, verifyMagicLink,
} from '../../lib/auth';

const json = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export const ALL: APIRoute = async ({ params, request, cookies, url, site }) => {
  const path = params.endpoint;
  const db = env['spreadsheet-health-checker'];
  const cookie = { path: '/', httpOnly: true, secure: true, sameSite: 'lax' } as const;
  const id = cookies.get('session')?.value;
  const clear = () => cookies.delete('session', cookie);
  const me = path === 'auth/me';
  if (!me && !['auth/magic-link', 'auth/verify', 'auth/logout', 'scans/track'].includes(path ?? '')) {
    return json({ error: 'Not found' }, 404);
  }
  if (request.method !== (me ? 'GET' : 'POST')) return json({ error: 'Method not allowed' }, 405);
  if (!me && request.headers.get('Origin') !== url.origin) return json({ error: 'Invalid origin' }, 403);

  try {
    if (path === 'auth/magic-link' || path === 'auth/verify') {
      const body = await request.json().catch(() => null);
      if (path === 'auth/magic-link') {
        const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
          return json({ error: 'Enter a valid email address.' }, 400);
        }
        const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
        if (!(await env.LOGIN_LIMIT.limit({ key: 'ip:' + ip })).success ||
            !(await env.LOGIN_LIMIT.limit({ key: 'address:' + email })).success) {
          return json({ error: 'Please wait a minute before trying again.' }, 429);
        }
        const { token } = await createMagicLink(db, email);
        const link = new URL('/auth/verify', site!);
        link.hash = token;
        const note = 'This link expires in 15 minutes. If you did not request it, ignore this email.';
        const sent = await createEmailService(env).sendEmail({
          to: email, subject: 'Sign in to FOVIQ Tools',
          text: 'Sign in to FOVIQ Tools\n' + link.href + '\n\n' + note,
          html: '<p><a href="' + link.href + '">Sign in to FOVIQ Tools</a></p><p>' + note + '</p>',
        });
        if (!sent.success) {
          await verifyMagicLink(db, token);
          return json({ error: 'Unable to send the link. Please try again later.' }, 502);
        }
        return json({ success: true });
      }
      const token = body?.token;
      const link = typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) && await verifyMagicLink(db, token);
      if (!link) return json({ error: 'Invalid or expired link. Request a new sign-in email.' }, 400);
      const user = await createUser(db, link.email);
      const session = await createSession(db, user.id);
      cookies.set('session', session.id, { ...cookie, expires: new Date(session.expiresAt) });
      return json({ success: true });
    }

    if (path === 'auth/logout') {
      if (id) await deleteSession(db, id);
      clear();
      return json({ success: true });
    }

    const session = id ? await getSession(db, id) : null;
    const user = session ? await getUserById(db, session.userId) : null;
    if (!user && id) clear();
    const plan = user && await getSubscription(db, user.id);
    const active = plan?.status === 'active' && (!plan.currentPeriodEnd || plan.currentPeriodEnd > Date.now());
    const subscription = active
      ? { tier: plan.tier, status: plan.status, currentPeriodEnd: plan.currentPeriodEnd }
      : { tier: 'free' as const, status: 'active' };
    const limits = getTierLimits(subscription.tier);
    const limit = limits.scansPerMonth;
    if (!me && !user) return json({ success: true, tracked: false });
    const counter = !user ? { count: 0 } : me
      ? await getScanCounter(db, user.id)
      : await incrementScanCounter(db, user.id, limit);
    if (!counter) return json({ error: 'Monthly scan limit reached.' }, 403);
    const usage = {
      scansUsed: counter.count, scansLimit: limit,
      scansRemaining: limit === -1 ? -1 : Math.max(0, limit - counter.count),
    };
    return json(me ? { user, subscription, limits, usage } : { success: true, tracked: true, usage });
  } catch {
    return json({ error: 'Service unavailable. Please try again later.' }, 503);
  }
};
