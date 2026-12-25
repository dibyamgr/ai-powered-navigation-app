import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { UserNoteListSchema, UserNoteSchema } from '@app/contracts';
import type { AddNoteRequest } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

const NOTES_KEY = ['notes'];

export const useNotes = (enabled: boolean) =>
  useQuery({
    queryKey: NOTES_KEY,
    queryFn: () => apiRequest('/api/notes', UserNoteListSchema),
    enabled,
  });

export function useAddNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (note: AddNoteRequest | Promise<AddNoteRequest>) =>
      apiRequest('/api/notes', UserNoteSchema, { method: 'POST', body: await note }),
    onSuccess: () => client.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}

export function useDeleteNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/api/notes/${id}`, z.undefined(), { method: 'DELETE' }),
    onSettled: () => client.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}
