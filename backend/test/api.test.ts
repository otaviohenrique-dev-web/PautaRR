import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  ClosingReviewDTO,
  GradeGridDTO,
  HistoryDTO,
  OverviewDTO,
  SaveGradeResponseDTO,
  UndoResponseDTO,
} from '../../shared/src/api-types.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { DEMO_ACCOUNT, SESSION_COOKIE } from '../src/http/auth.js';

const ORIGIN = 'https://pauta.test';
const NO_DIST = path.join(tmpdir(), 'pauta-rr-sem-build');

function makeApp(env: Record<string, string> = {}, now?: () => number) {
  const config = loadConfig({
    NODE_ENV: 'test',
    SESSION_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres',
    ALLOWED_ORIGINS: ORIGIN,
    LOG_REQUESTS: 'false',
    FRONTEND_DIST: NO_DIST,
    ...env,
  });
  return createApp(config, now ? { now } : {});
}

async function login(app: ReturnType<typeof makeApp>['app']) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').set('Origin', ORIGIN).send(DEMO_ACCOUNT);
  expect(res.status).toBe(200);
  return agent;
}

type Agent = Awaited<ReturnType<typeof login>>;

const MAT = '/api/turmas/3a-inf/disciplinas/mat/notas';
const ANA = '3a-inf-01';
const BRUNO = '3a-inf-03';

function put(agent: Agent, url: string, value: string) {
  return agent.put(url).set('Origin', ORIGIN).send({ value });
}

describe('autenticação e proteção', () => {
  it('rotas privadas exigem sessão', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/inicio');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('recusa senha errada sem revelar detalhes', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: DEMO_ACCOUNT.email, password: 'errada' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('invalid_credentials');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('valida a origem nas escritas', async () => {
    const { app } = makeApp();
    const semOrigem = await request(app).post('/api/auth/login').send(DEMO_ACCOUNT);
    expect(semOrigem.status).toBe(403);
    expect(semOrigem.body.error.code).toBe('origin_not_allowed');
    const outra = await request(app).post('/api/auth/login').set('Origin', 'https://site-malicioso.example').send(DEMO_ACCOUNT);
    expect(outra.status).toBe(403);
  });

  it('exige JSON nas escritas com corpo', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send(`email=${encodeURIComponent(DEMO_ACCOUNT.email)}&password=x`);
    expect(res.status).toBe(415);
  });

  it('cria cookie HttpOnly, SameSite=Lax, com expiração (Secure em produção)', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send(DEMO_ACCOUNT);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toMatch(/Max-Age=\d+/);
    expect(cookie).not.toContain('Secure');

    const prod = makeApp({ NODE_ENV: 'production' });
    const resProd = await request(prod.app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .send(DEMO_ACCOUNT);
    expect(String(resProd.headers['set-cookie'])).toContain('Secure');
  });

  it('produção exige SESSION_SECRET', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', SESSION_SECRET: '' })).toThrow(/SESSION_SECRET/);
  });

  it('logout encerra a sessão', async () => {
    const { app } = makeApp();
    const agent = await login(app);
    expect((await agent.get('/api/auth/sessao')).status).toBe(200);
    const raw = (await agent.get('/api/auth/sessao')).request.cookies;
    await agent.post('/api/auth/logout').set('Origin', ORIGIN).expect(204);
    expect((await agent.get('/api/inicio')).status).toBe(401);
    // Reusar o cookie antigo também não funciona.
    const old = await request(app).get('/api/inicio').set('Cookie', raw);
    expect(old.status).toBe(401);
    expect(old.body.error.code).toBe('session_expired');
  });

  it('cookie adulterado é recusado', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/inicio').set('Cookie', `${SESSION_COOKIE}=abc.def`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('session_expired');
  });

  it('sessão expira por inatividade', async () => {
    let clock = Date.now();
    const { app } = makeApp({ SESSION_IDLE_MINUTES: '30' }, () => clock);
    const agent = await login(app);
    expect((await agent.get('/api/inicio')).status).toBe(200);
    clock += 31 * 60_000;
    const res = await agent.get('/api/inicio');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('session_expired');
  });

  it('DEMO_MODE desligado desativa a conta pública e o acesso rápido', async () => {
    const { app } = makeApp({ DEMO_MODE: 'false' });
    const cfg = await request(app).get('/api/config');
    expect(cfg.body.demoMode).toBe(false);
    expect(cfg.body.demoAccount).toBeNull();
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send(DEMO_ACCOUNT);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('demo_disabled');
  });

  it('limita tentativas de entrada', async () => {
    const { app } = makeApp({ LOGIN_RATE_LIMIT: '3' });
    for (let i = 0; i < 3; i++) {
      await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ email: 'x@y.z', password: 'n' });
    }
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send(DEMO_ACCOUNT);
    expect(res.status).toBe(429);
  });

  it('GET /health responde sem login', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('história completa pela API', () => {
  it('lança as duas notas, sinaliza Bruno, fecha, bloqueia e reabre', async () => {
    const { app } = makeApp();
    const agent = await login(app);

    const start = (await agent.get('/api/inicio')).body as OverviewDTO;
    expect(start.nextAction).toMatchObject({ kind: 'resolve', classId: '3a-inf', pendingCount: 2 });

    const grid = (await agent.get(MAT)).body as GradeGridDTO;
    const anaRow = grid.rows.find((r) => r.student.name === 'Ana Martins')!;
    expect(anaRow.average).toEqual({ status: 'pending', missingTerms: [4], filledCount: 3 });
    expect(grid.termProgress[3]).toEqual({ term: 4, filled: 18, total: 20 });

    const ana = (await put(agent, `${MAT}/${ANA}/4`, '9,0')).body as SaveGradeResponseDTO;
    expect(ana.row.average).toMatchObject({ status: 'complete', displayText: '7,5', needsReview: false });
    expect(ana.entry).toMatchObject({ before: null, after: 90, studentName: 'Ana Martins', term: 4 });
    expect(ana.termProgress[3]).toEqual({ term: 4, filled: 19, total: 20 });

    const bruno = (await put(agent, `${MAT}/${BRUNO}/4`, '4')).body as SaveGradeResponseDTO;
    expect(bruno.row.average).toMatchObject({ status: 'complete', displayText: '5,0', needsReview: true });
    expect(bruno.termProgress[3]).toEqual({ term: 4, filled: 20, total: 20 });
    expect(bruno.classPendingCount).toBe(0);
    expect(bruno.classStatus).toBe('ready');

    const afterGrades = (await agent.get('/api/inicio')).body as OverviewDTO;
    expect(afterGrades.nextAction).toMatchObject({ kind: 'close', classId: '3a-inf', reviewCount: 1 });

    const review = (await agent.get('/api/turmas/3a-inf/fechamento')).body as ClosingReviewDTO;
    expect(review.status).toBe('ready');
    expect(review.reviewCases).toHaveLength(1);
    expect(review.reviewCases[0]).toMatchObject({ student: { name: 'Bruno Lima' }, discipline: { name: 'Matemática' } });
    const brunoAvg = review.students.find((s) => s.student.name === 'Bruno Lima')!;
    expect(brunoAvg.overall.status).toBe('complete');

    const noAck = await agent.post('/api/turmas/3a-inf/fechamento').set('Origin', ORIGIN).send({ acknowledged: false });
    expect(noAck.status).toBe(422);
    expect(noAck.body.error.code).toBe('acknowledgement_required');

    const closed = await agent.post('/api/turmas/3a-inf/fechamento').set('Origin', ORIGIN).send({ acknowledged: true });
    expect(closed.status).toBe(200);
    expect(closed.body.status).toBe('closed');
    expect(closed.body.closing.acknowledgedCases).toBe(1);

    // Bloqueio também na API.
    const blocked = await put(agent, `${MAT}/${ANA}/4`, '8');
    expect(blocked.status).toBe(423);
    expect(blocked.body.error.code).toBe('class_closed');
    const undoBlocked = await agent.post('/api/historico/desfazer').set('Origin', ORIGIN);
    expect(undoBlocked.status).toBe(423);
    const again = await agent.post('/api/turmas/3a-inf/fechamento').set('Origin', ORIGIN).send({ acknowledged: true });
    expect(again.status).toBe(409);

    const home = (await agent.get('/api/inicio')).body as OverviewDTO;
    expect(home.classes.find((c) => c.class.id === '3a-inf')!.status).toBe('closed');
    expect(home.nextAction).toMatchObject({ kind: 'resolve', classId: '1a-mec' });

    const reopened = await agent.delete('/api/turmas/3a-inf/fechamento').set('Origin', ORIGIN);
    expect(reopened.status).toBe(200);
    expect(reopened.body.status).toBe('ready');
    expect((await put(agent, `${MAT}/${ANA}/4`, '8')).status).toBe(200);
  });

  it('valida notas no servidor sem corrigir silenciosamente', async () => {
    const { app } = makeApp();
    const agent = await login(app);
    const cases: [string, string][] = [
      ['10,1', 'out_of_range'],
      ['-1', 'negative'],
      ['abc', 'not_a_number'],
      ['7,25', 'too_many_decimals'],
    ];
    for (const [value, reason] of cases) {
      const res = await put(agent, `${MAT}/${ANA}/4`, value);
      expect(res.status, value).toBe(422);
      expect(res.body.error.details.reason).toBe(reason);
    }
    const grid = (await agent.get(MAT)).body as GradeGridDTO;
    expect(grid.rows[0]!.grades[3]!.value).toBeNull();

    expect((await put(agent, `${MAT}/${ANA}/4`, '0')).body.row.grades[3].value).toBe(0);
    expect((await put(agent, `${MAT}/${ANA}/4`, '10')).body.row.grades[3].value).toBe(100);
    const cleared = (await put(agent, `${MAT}/${ANA}/4`, '')).body as SaveGradeResponseDTO;
    expect(cleared.row.average.status).toBe('pending');

    expect((await put(agent, `${MAT}/${ANA}/5`, '7')).status).toBe(400);
    expect((await put(agent, `${MAT}/3a-inf-99/4`, '7')).status).toBe(404);
    expect((await put(agent, '/api/turmas/xx/disciplinas/mat/notas/a/4', '7')).status).toBe(404);
    expect((await agent.put(`${MAT}/${ANA}/4`).set('Origin', ORIGIN).send({})).status).toBe(400);
  });

  it('bloqueia o fechamento quando falta nota em outra disciplina', async () => {
    const { app } = makeApp();
    const agent = await login(app);
    await put(agent, `${MAT}/${ANA}/4`, '9');
    await put(agent, `${MAT}/${BRUNO}/4`, '4');
    // Apaga uma nota de Física do 2º bimestre.
    await put(agent, `/api/turmas/3a-inf/disciplinas/fis/notas/3a-inf-10/2`, '');
    const res = await agent.post('/api/turmas/3a-inf/fechamento').set('Origin', ORIGIN).send({ acknowledged: true });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('pending_grades');
    expect(res.body.error.details.pendingGroups).toEqual([
      expect.objectContaining({ disciplineId: 'fis', term: 2, missing: 1 }),
    ]);
    const blocked = await agent.post('/api/turmas/1a-mec/fechamento').set('Origin', ORIGIN).send({ acknowledged: true });
    expect(blocked.status).toBe(409);
  });

  it('desfaz a última alteração e guarda o valor anterior', async () => {
    const { app } = makeApp();
    const agent = await login(app);
    await put(agent, `${MAT}/${ANA}/4`, '9');
    const corrected = (await put(agent, `${MAT}/${ANA}/4`, '8,5')).body as SaveGradeResponseDTO;
    expect(corrected.row.grades[3]!.lastChange).toMatchObject({ before: 90, after: 85 });

    const same = (await put(agent, `${MAT}/${ANA}/4`, '8,50')).body as SaveGradeResponseDTO;
    expect(same.entry).toBeNull();

    const hist = (await agent.get('/api/historico')).body as HistoryDTO;
    expect(hist.entries).toHaveLength(2);
    expect(hist.undoable).toMatchObject({ before: 90, after: 85 });

    const u1 = (await agent.post('/api/historico/desfazer').set('Origin', ORIGIN)).body as UndoResponseDTO;
    expect(u1.row.grades[3]!.value).toBe(90);
    expect(u1.entry).toMatchObject({ kind: 'undo', before: 85, after: 90 });
    const u2 = (await agent.post('/api/historico/desfazer').set('Origin', ORIGIN)).body as UndoResponseDTO;
    expect(u2.row.grades[3]!.value).toBeNull();
    const none = await agent.post('/api/historico/desfazer').set('Origin', ORIGIN);
    expect(none.status).toBe(409);
    expect(none.body.error.code).toBe('nothing_to_undo');
  });
});

describe('isolamento entre sessões e reinício', () => {
  it('duas pessoas com a mesma conta não veem as edições uma da outra', async () => {
    const { app, store } = makeApp();
    const a = await login(app);
    const b = await login(app);
    expect(store.size).toBe(2);

    await put(a, `${MAT}/${ANA}/4`, '9');
    const gridB = (await b.get(MAT)).body as GradeGridDTO;
    expect(gridB.rows[0]!.grades[3]!.value).toBeNull();

    await put(b, `${MAT}/${BRUNO}/4`, '4');
    const gridA = (await a.get(MAT)).body as GradeGridDTO;
    expect(gridA.rows.find((r) => r.student.id === BRUNO)!.grades[3]!.value).toBeNull();
    expect(((await a.get('/api/historico')).body as HistoryDTO).entries).toHaveLength(1);
  });

  it('reiniciar restaura os dados apenas da sessão atual', async () => {
    const { app } = makeApp();
    const a = await login(app);
    const b = await login(app);
    await put(a, `${MAT}/${ANA}/4`, '9');
    await put(a, `${MAT}/${BRUNO}/4`, '4');
    await a.post('/api/turmas/3a-inf/fechamento').set('Origin', ORIGIN).send({ acknowledged: true }).expect(200);
    await put(b, `${MAT}/${ANA}/4`, '6');

    const reset = await a.post('/api/demo/reiniciar').set('Origin', ORIGIN);
    expect(reset.status).toBe(200);
    expect(reset.body.overview.nextAction).toMatchObject({ kind: 'resolve', classId: '3a-inf', pendingCount: 2 });
    expect(reset.body.overview.classes.every((c: { status: string }) => c.status !== 'closed')).toBe(true);
    expect(((await a.get('/api/historico')).body as HistoryDTO).entries).toHaveLength(0);

    const gridB = (await b.get(MAT)).body as GradeGridDTO;
    expect(gridB.rows[0]!.grades[3]!.value).toBe(60);
  });

  it('um novo login começa com dados novos (descarta a cópia anterior do navegador)', async () => {
    const { app, store } = makeApp();
    const agent = await login(app);
    await put(agent, `${MAT}/${ANA}/4`, '9');
    await agent.post('/api/auth/login').set('Origin', ORIGIN).send(DEMO_ACCOUNT).expect(200);
    expect(store.size).toBe(1);
    const grid = (await agent.get(MAT)).body as GradeGridDTO;
    expect(grid.rows[0]!.grades[3]!.value).toBeNull();
  });

  it('respeita o teto de sessões simultâneas', async () => {
    const { app, store } = makeApp({ MAX_SESSIONS: '2' });
    await login(app);
    await login(app);
    await login(app);
    expect(store.size).toBe(2);
  });
});

describe('arquivos do frontend e fallback de rotas', () => {
  function withDist() {
    const dir = mkdtempSync(path.join(tmpdir(), 'pauta-rr-dist-'));
    writeFileSync(
      path.join(dir, 'index.html'),
      '<!doctype html><meta property="og:image" content="__PUBLIC_ORIGIN__/og-image.png"><div id="root"></div>',
    );
    mkdirSync(path.join(dir, 'assets'));
    writeFileSync(path.join(dir, 'assets', 'app-123.js'), 'console.log(1)');
    writeFileSync(path.join(dir, 'og-image.png'), 'png');
    return dir;
  }

  it('serve rotas internas, imagem social e assets; não mascara erros da API', async () => {
    const dist = withDist();
    const { app } = makeApp({ FRONTEND_DIST: dist, PUBLIC_ORIGIN: 'https://pauta-rr.onrender.com' });

    const page = await request(app).get('/lancar-notas?turma=3a-inf');
    expect(page.status).toBe(200);
    expect(page.text).toContain('content="https://pauta-rr.onrender.com/og-image.png"');
    expect(page.headers['x-robots-tag']).toContain('noindex');

    const img = await request(app).get('/og-image.png');
    expect(img.status).toBe(200);

    const asset = await request(app).get('/assets/app-123.js');
    expect(asset.status).toBe(200);
    expect(asset.headers['cache-control']).toContain('immutable');

    const missingAsset = await request(app).get('/assets/nao-existe.js');
    expect(missingAsset.status).toBe(404);

    const api404 = await request(app).get('/api/nao-existe');
    expect(api404.status).toBe(404);
    expect(api404.headers['content-type']).toContain('application/json');
    expect(api404.body.error.code).toBe('not_found');
  });
});
