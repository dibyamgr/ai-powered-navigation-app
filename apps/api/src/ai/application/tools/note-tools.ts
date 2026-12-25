import type { PlannerReply } from '@app/contracts';

import type { AnswerQuestionArgs } from '../../schemas/planner-tools';
import type { LocalNote } from '../../ports/local-note';
import type { FoundNote, LocalKnowledge } from '../retrieval/local-knowledge';
import { abstain, toNote, unsupportedNumber } from './note-answers';

const MAX_SEARCHES = 2;

type NoteAnswer = Pick<Extract<PlannerReply, { type: 'answer' }>, 'status' | 'text' | 'notes'>;

/** Runs `search_notes` and `answer_question` for one turn. An error is a reason for the model. */
export class NoteTools {
  /** A note's position gives its reference. */
  private readonly found: FoundNote[] = [];
  private searches = 0;

  constructor(
    private readonly knowledge: LocalKnowledge,
    /** Passages of this traveller only. */
    private readonly own: LocalNote[],
    private readonly message: string,
    private readonly now: Date,
    private readonly signal: AbortSignal,
  ) {}

  async search(
    question: string,
  ): Promise<{ status: string; notes?: object[] } | { error: string }> {
    if (this.searches >= MAX_SEARCHES) return { error: 'No more note searches are allowed.' };
    this.searches += 1;
    const found = await this.knowledge.search(question, this.now, this.signal, this.own);
    if (found.length === 0) return { status: 'nothing_found' };
    const notes = found.map((item) => {
      const known = this.found.findIndex(({ note }) => note.id === item.note.id);
      const position = known >= 0 ? known + 1 : this.found.push(item);
      const { title, text, asOf, isOwn = false } = item.note;
      const details = { noteRef: `n${position}`, title, asOf, addedByUser: isOwn };
      return item.isOutdated ? { ...details, outdated: true } : { ...details, text };
    });
    return { status: 'found', notes };
  }

  /** The model words the answer; the server decides whether there is evidence for it. */
  answer({ text, noteRefs }: AnswerQuestionArgs): NoteAnswer | { error: string } {
    if (this.searches === 0) return { error: 'Call search_notes before answering.' };
    const cited: FoundNote[] = [];
    for (const ref of new Set(noteRefs)) {
      const found = this.found[Number(ref.slice(1)) - 1];
      if (!found) return { error: `Unknown noteRef ${ref}.` };
      cited.push(found);
    }
    if (cited.length === 0 || cited.some(({ isOutdated }) => isOutdated)) return abstain(cited);

    const evidence = [this.message, ...cited.map(({ note }) => note.text)].join(' ');
    const invented = unsupportedNumber(text, evidence);
    if (invented) {
      return { error: `${invented} is not in the cited notes. Use only what they say.` };
    }
    return { status: 'answered', text, notes: cited.map(toNote) };
  }
}
