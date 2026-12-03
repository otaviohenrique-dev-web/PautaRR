/** Rotas privadas da API (exigem sessão). Contrato em docs/API.md. */
import { Router, type Request, type Response } from 'express';
import type { AppConfig } from '../config.js';
import { CLASSES, classInfo } from '../data/catalog.js';
import * as school from '../domain/school.js';
import type { Session, SessionStore } from '../domain/store.js';
import { requireSession, sessionDTO } from './auth.js';

function session(res: Response): Session {
  return res.locals.session as Session;
}

function param(req: Request, name: string): string {
  const value = req.params[name];
  return typeof value === 'string' ? value : '';
}

export function apiRouter(store: SessionStore, config: AppConfig): Router {
  const router = Router();
  // A proteção é aplicada por rota: caminhos desconhecidos seguem para o 404 JSON.
  const guard = [
    requireSession(store, config),
    (_req: Request, res: Response, next: () => void) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
  ];

  router.get('/inicio', ...guard, (_req, res) => {
    res.json(school.overview(session(res).data));
  });

  router.get('/turmas', ...guard, (_req, res) => {
    res.json({ classes: CLASSES.map(classInfo) });
  });

  router.get('/turmas/:turmaId/disciplinas/:disciplinaId/notas', ...guard, (req, res) => {
    res.json(school.gradeGrid(session(res).data, param(req, 'turmaId'), param(req, 'disciplinaId')));
  });

  router.put('/turmas/:turmaId/disciplinas/:disciplinaId/notas/:alunoId/:bimestre', ...guard, (req, res) => {
    const body = (req.body ?? {}) as { value?: unknown };
    const result = school.saveGrade(
      session(res).data,
      param(req, 'turmaId'),
      param(req, 'disciplinaId'),
      param(req, 'alunoId'),
      param(req, 'bimestre'),
      body.value === undefined ? undefined : body.value,
    );
    res.json(result);
  });

  router.get('/historico', ...guard, (_req, res) => {
    res.json(school.history(session(res).data));
  });

  router.post('/historico/desfazer', ...guard, (_req, res) => {
    res.json(school.undoLast(session(res).data));
  });

  router.get('/turmas/:turmaId/fechamento', ...guard, (req, res) => {
    res.json(school.closingReview(session(res).data, param(req, 'turmaId')));
  });

  router.post('/turmas/:turmaId/fechamento', ...guard, (req, res) => {
    const body = (req.body ?? {}) as { acknowledged?: unknown };
    res.json(school.closeClass(session(res).data, param(req, 'turmaId'), body.acknowledged));
  });

  router.delete('/turmas/:turmaId/fechamento', ...guard, (req, res) => {
    res.json(school.reopenClass(session(res).data, param(req, 'turmaId')));
  });

  router.get('/alunos/:alunoId/boletim', ...guard, (req, res) => {
    res.json(school.studentReport(session(res).data, param(req, 'alunoId')));
  });

  router.post('/demo/reiniciar', ...guard, (_req, res) => {
    const s = session(res);
    store.reset(s);
    res.json({ overview: school.overview(s.data), session: sessionDTO(store, s) });
  });

  return router;
}
