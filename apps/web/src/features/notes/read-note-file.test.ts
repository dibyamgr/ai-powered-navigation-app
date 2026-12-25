import { expect, it } from 'vitest';

import { MAX_NOTE_CHARACTERS } from '@app/contracts';

import { readNoteFile } from './read-note-file';

it('reads text and Markdown', async () => {
  const file = new File(['\n# Hotel\nCheck in after 3 pm.\n'], 'Hotel.MD');
  expect(await readNoteFile(file)).toEqual({
    title: 'Hotel.MD',
    text: '# Hotel\nCheck in after 3 pm.',
  });
});

it.each([
  ['another type', new File(['x'], 'photo.png'), /\.txt, \.md or \.pdf/],
  ['no text', new File([' \n'], 'empty.txt'), /no text/],
  ['binary data', new File([new Uint8Array([0xff, 0xfe, 0x80])], 'data.txt'), /not plain text/],
  ['too much text', new File(['a'.repeat(MAX_NOTE_CHARACTERS + 1)], 'long.txt'), /split it/],
])('refuses a file with %s', async (_reason, file, message) => {
  await expect(readNoteFile(file)).rejects.toThrow(message);
});
