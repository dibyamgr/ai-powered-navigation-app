import { expect, test } from '@playwright/test';

import { button, chooseStartOnMap, expectAccessible, expectNoSidewaysScroll } from './helpers';

// The browser plays a beeping test signal, and the fake speech service returns fixed words.
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

test('plans a spoken trip', async ({ page }) => {
  await page.goto('/');
  await chooseStartOnMap(page);
  await button(page, 'Speak').click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await expectAccessible(page);
  const upload = page.waitForRequest((request) => request.url().endsWith('/api/speech'));
  await button(page, 'Finish speaking').click();
  expect((await upload).headers()['content-type']).toContain('audio/');

  await expect(page.getByText(/sample words are used/)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Suggested trip' })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await button(page, 'Use this trip').click();
  await expect(page.getByRole('list', { name: 'Stops' })).toContainText('Coffee');
});
