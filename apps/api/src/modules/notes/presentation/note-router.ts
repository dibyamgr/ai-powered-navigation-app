import { Router } from 'express';
import { z } from 'zod';

import { AddNoteRequestSchema } from '@app/contracts';
import type { UserNoteList } from '@app/contracts';

import type { Authorize } from '../../sessions/presentation/authorize';
import type { NoteService } from '../application/note-service';

const ParamsSchema = z.object({ id: z.uuid() });

export function createNoteRouter(service: NoteService, authorize: Authorize): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const body: UserNoteList = { notes: await service.list(await authorize(req)) };
    res.json(body);
  });

  router.post('/', async (req, res) => {
    const userId = await authorize(req);
    res.status(201).json(await service.add(userId, AddNoteRequestSchema.parse(req.body)));
  });

  router.delete('/:id', async (req, res) => {
    const userId = await authorize(req);
    await service.delete(userId, ParamsSchema.parse(req.params).id);
    res.status(204).end();
  });

  return router;
}
