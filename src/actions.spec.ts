import { describe, it, expect, beforeEach, vi, type MockInstance } from 'vite-plus/test';
import { Hono } from 'hono';
import { createActionsRoute } from './actions';
import type { EmpireEnv } from './empire.middleware';
import { ActionTypes, QueueFull, TickObserved } from '@phlame/engine';
import type { EngineService } from './engine.server';
import { emptyEmpire, sandboxUniverse } from './app/engine/universe';

// the route runs behind empireMiddleware, which stashes the session's empire on the
// context (see empire.middleware.ts) - fake that here
function createApp(fakeEngine: EngineService, empire: unknown) {
  const app = new Hono<EmpireEnv>();
  app.use(async (c, next) => {
    c.set('empire', empire as EmpireEnv['Variables']['empire']);
    await next();
  });
  app.route('/', createActionsRoute(fakeEngine));
  return app;
}

describe('actionsRoute', () => {
  let app: ReturnType<typeof createApp>;
  let fakeEngine: EngineService;
  let mockEmpire: ReturnType<typeof emptyEmpire>;
  let mockEntity: (typeof mockEmpire.entities)[number];
  let enqueue: MockInstance<typeof mockEmpire.enqueue>;

  beforeEach(() => {
    mockEmpire = emptyEmpire('42', '123');
    mockEntity = mockEmpire.entity('123');
    enqueue = vi.spyOn(mockEmpire, 'enqueue').mockReturnValue({
      seq: 1,
      tick: 100,
      type: ActionTypes.UPDATE,
      concerns: ['123'],
      payload: { id: 'cmd-1', phelopmentID: 'farm', grade: 'up' },
    });
    // deliberately NO `empire` property: handlers must use the context capture,
    // never the EngineService singleton (parallel requests swap it)
    fakeEngine = {
      time: { tick: 100, timeMS: 1000 },
      saveSession: vi.fn(),
    } as unknown as EngineService;

    app = createApp(fakeEngine, mockEmpire);
  });

  it('POST refuses a downgrade below level 0 as a conflict, and logs nothing', async () => {
    enqueue.mockRestore();
    const res = await app.request('/entities/123/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'update',
        payload: { id: 'below', phelopmentID: 'mine-liquid', grade: 'down' },
      }),
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: 'Cannot downgrade [mine-liquid]: its ordered level is 0',
    });
    expect(mockEmpire.log).toEqual([]);
  });

  it('GET should return empty list initially', async () => {
    const res = await app.request('/entities/123/actions');
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual([]);
  });

  it('GET should return mapped upcoming actions', async () => {
    vi.spyOn(mockEntity, 'upcoming', 'get').mockReturnValue([
      {
        type: ActionTypes.UPDATE,
        concerns: { id: '123' },
        consequence: { at: 10, type: ActionTypes.UPDATE, payload: {} },
      },
    ]);

    const res = await app.request('/entities/123/actions');
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual([
      {
        type: ActionTypes.UPDATE,
        concerns: '123',
        consequence: { at: 10, type: ActionTypes.UPDATE, payload: {} },
      },
    ]);
  });

  it('GET should return 404 for unknown entity', async () => {
    const res = await app.request('/entities/999/actions');
    expect(res.status).toBe(404);
  });

  it('POST should enqueue and return 201 log entry', async () => {
    const command = {
      type: 'update',
      payload: { id: 'cmd-1', phelopmentID: 'farm', grade: 'up' },
    };

    const postRes = await app.request('/entities/123/actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: 'sid=good-sid',
      },
      body: JSON.stringify(command),
    });

    expect(postRes.status).toBe(201);
    const json = await postRes.json();
    expect(json.seq).toBe(1);
    expect(json.tick).toBe(100);

    expect(enqueue).toHaveBeenCalledWith(ActionTypes.UPDATE, command.payload, [mockEntity], 100);
    expect(fakeEngine.saveSession).toHaveBeenCalledWith({
      sid: 'good-sid',
      empire: mockEmpire,
    });
  });

  it('POST should return 404 for unknown entity', async () => {
    const command = {
      type: 'update',
      payload: { id: 'cmd-1', phelopmentID: 'farm', grade: 'up' },
    };
    const res = await app.request('/entities/999/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    });
    expect(res.status).toBe(404);
  });

  it('POST should return 400 for bad schema', async () => {
    const badCommand = {
      type: 'create', // wrong type
      payload: { id: 'cmd-1' },
    };
    const res = await app.request('/entities/123/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(badCommand),
    });
    expect(res.status).toBe(400);
  });

  it('POST should return 409 when queue is full', async () => {
    enqueue.mockImplementationOnce(() => {
      throw new QueueFull(5, 5);
    });

    const command = {
      type: 'update',
      payload: { id: 'cmd-1', phelopmentID: 'farm', grade: 'up' },
    };
    const res = await app.request('/entities/123/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    });
    expect(res.status).toBe(409);
  });

  const post = (at: unknown) =>
    app.request('/entities/123/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'update',
        payload: { id: 'cmd-1', phelopmentID: 'farm', grade: 'up' },
        at,
      }),
    });

  it('POST orders at a backdated client tick - the engine guards the frontier (ADR 0020)', async () => {
    const res = await post(90);
    expect(res.status).toBe(201);
    expect(enqueue).toHaveBeenCalledWith(ActionTypes.UPDATE, expect.anything(), [mockEntity], 90);
  });

  it('POST clamps a client tick ahead of the server timeline to the server tick', async () => {
    const res = await post(150);
    expect(res.status).toBe(201);
    expect(enqueue).toHaveBeenCalledWith(ActionTypes.UPDATE, expect.anything(), [mockEntity], 100);
  });

  it('POST should return 400 for a tick that is not a whole, positive number', async () => {
    expect((await post(99.5)).status).toBe(400);
    expect((await post(-1)).status).toBe(400);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('POST should return 409 when the empire refuses to backdate', async () => {
    enqueue.mockImplementationOnce(() => {
      throw new TickObserved(50, 80);
    });
    const res = await post(50);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain('Cannot backdate');
  });
});

describe('actionsRoute cancel', () => {
  let empire: ReturnType<typeof emptyEmpire>;
  let fakeEngine: EngineService;
  let app: ReturnType<typeof createApp>;

  const command = (id: string) =>
    empire.enqueue(
      ActionTypes.UPDATE,
      { id, phelopmentID: 'lab', grade: 'up' },
      [empire.entity('P1')],
      0,
    );
  const cancel = (action: string) =>
    app.request('/entities/P1/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: 'sid=good-sid' },
      body: JSON.stringify({ type: 'cancel', payload: { action } }),
    });

  beforeEach(() => {
    empire = sandboxUniverse.birth(sandboxUniverse.genesis('E', ['P1'], 0));
    fakeEngine = {
      time: { tick: 1, timeMS: 1000 },
      saveSession: vi.fn(),
    } as unknown as EngineService;
    app = createApp(fakeEngine, empire);
    command('running');
    command('waiting');
  });

  it('appends a cancel entry for a waiting build, and saves', async () => {
    const res = await cancel('waiting');
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      seq: 2,
      tick: 1,
      type: ActionTypes.CANCEL,
      concerns: ['P1'],
      payload: { action: 'waiting' },
    });
    expect(empire.log).toHaveLength(3);
    expect(empire.entity('P1').upcoming.map((a) => a.consequence.payload.id)).toEqual(['running']);
    expect(fakeEngine.saveSession).toHaveBeenCalledWith({ sid: 'good-sid', empire });
  });

  it('refuses to cancel a started or unknown action, and the log is unchanged', async () => {
    const before = JSON.stringify(empire.log);
    for (const action of ['running', 'nobody-ordered-this']) {
      const res = await cancel(action);
      expect(res.status).toBe(409);
      expect((await res.json()).error).toContain(`Cannot cancel [${action}]`);
    }
    expect(JSON.stringify(empire.log)).toBe(before);
    expect(fakeEngine.saveSession).not.toHaveBeenCalled();
  });

  it('refuses a cancel that names no action', async () => {
    const res = await app.request('/entities/P1/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'cancel', payload: {} }),
    });
    expect(res.status).toBe(400);
  });
});
