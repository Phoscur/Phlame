import { Hono, Context } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { getCookie, setCookie } from 'hono/cookie';
import { readFile } from 'node:fs/promises';
import './html.element.server';
import { defaultLang, Language } from './app/i18n';
import { GameRenderer } from './render.server';
import { EngineService, startup } from './engine.server';
import type { EmpireEntity } from './app/engine';
import { empireMiddleware } from './empire.middleware';
import { createActionsRoute } from './actions';
import { StatusCode } from 'hono/utils/http-status';

const environment = process.env.NODE_ENV ?? 'dev';
const isProd = environment.startsWith('prod');
const distFolder = process.env.BUILD_DIR ?? 'dist/phlame';
const html = async () =>
  await readFile(isProd ? `${distFolder}/index.html` : 'src/app/index.html', 'utf8');

// TODO
// - persist sessions
// - connect htmx-ws

// start Zeitgeber: Game Tick Loop
const engineInjector = await startup(environment);

// TODO? session middleware app.use('/*')
/**
 * Resolves the request's own session. The returned empire reference MUST be used for
 * the render - parallel requests swap the EngineService singleton at any await point.
 * @returns error code (0 = ok) and the loaded/generated empire (undefined on failure)
 */
async function sessionHelper(
  engine: EngineService,
  ctx: Context,
): Promise<{ code: number; empire?: EmpireEntity }> {
  const save = (sid: string, eid: string) => {
    setCookie(ctx, 'sid', sid);
    setCookie(ctx, 'empire', eid);
  };
  const sid = getCookie(ctx, 'sid');
  if (!sid) {
    // only the game root mints a session: the catch-all also serves favicon & friends,
    // and a parallel cookie-less request would overwrite the fresh sid cookie (403 races)
    if (ctx.req.path !== '/') {
      return { code: 0 };
    }
    const session = await engine.generateSession();
    save(session.sid, `${session.empire.id}`);
    return { code: 0, empire: session.empire };
  }
  // a failed load is NOT silently replaced: the sid may point to a real save the player
  // wants back (session export is the plan) - the GUI shows a hint towards Session -> Logout
  try {
    return { code: 0, empire: await engine.loadEmpire(sid) };
  } catch (e: any) {
    console.error('Error loading session', sid, e?.code, e);
    return { code: e?.code ?? 1 };
  }
}

const app = new Hono()
  .use('/assets/*', serveStatic({ root: isProd ? `${distFolder}/` : './' })) // path must end with '/'
  .use(
    '/:publicFile{[^/]+\\.(ico|png)}',
    serveStatic({ root: isProd ? `${distFolder}/` : 'public/' }),
  )
  .get('/sum', async (c) => {
    const engine = engineInjector.inject(EngineService);
    // const lang = (getCookie(c, 'lang') as Language) || defaultLang;
    const sid = getCookie(c, 'sid');
    if (sid) {
      const code = await engine.load(sid);
      // TODO engine.save
      if (0 !== code) {
        c.status((code >= 200 ? code : 500) as StatusCode);
        return c.html(`<h1>Ouch, Error: ${code}</h1>`);
      }
      // TODO engine.update&save()
      // but it's actually not worth updating the snapshot as long as nothing changed besides the tick
    }
    return c.html(`<h1>Sum sum ${engine.time.tick}</h1>`);
  });

const { createRoutes } = await import('./routes');
createRoutes(app);

// TODO? replace sessionHelper (dev handler below) with a session middleware for all routes
const engineService = engineInjector.inject(EngineService);
app.use('/empires/:empireId/*', empireMiddleware(engineService));
// mounts GET/POST /empires/:empireId/entities/:id/actions
app.route('/empires/:empireId', createActionsRoute(engineService));

if (isProd) {
  /*
   * Well, can we just statically generate the production server and
   * deploy it to Github Pages?!
   * For now some obvious optimizations, such as using precompiled dist/index.html and only loading that once.
   * But I believe we want to go full static render asap, because I think that kind of hosting is the most prohibitive
   */
  const index = await html();
  const game = new GameRenderer(environment);
  app.get('/*', (c) => {
    const lang = (getCookie(c, 'lang') as Language | undefined) ?? defaultLang;
    return c.html(game.render(engineInjector, index, `Phlame [${game.environment}]`, lang));
  });
} else {
  const game = new GameRenderer(environment);

  app.get('/*', async (c) => {
    const engine = engineInjector.inject(EngineService);
    const lang = (getCookie(c, 'lang') as Language | undefined) ?? defaultLang;
    const { code, empire } = await sessionHelper(engine, c);
    const index = await html();
    return c.html(
      game.render(engineInjector, index, `Phlame [${game.environment}]`, lang, code !== 0, empire),
    );
  });
}
export default app;

if (isProd) {
  serve({ ...app, port: Number(process.env.PORT ?? 4000) }, (info) => {
    console.log(`Listening on http://localhost:${info.port}`);
  });
}
