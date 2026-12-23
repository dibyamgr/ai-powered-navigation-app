import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const ST_JOHNS = { latitude: 47.5615, longitude: -52.7126 };

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

async function expectAccessible(page: Page) {
  // Colours are measured after the entrance animations.
  await page.waitForTimeout(400);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join(' ')}`);
  expect(summary).toEqual([]);
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

async function chooseStartOnMap(page: Page) {
  await button(page, 'Choose on map').click();
  await button(page, 'Set start here').click();
}

async function describeTrip(page: Page, text: string) {
  await page.getByRole('textbox', { name: /Describe your trip|What should change/ }).fill(text);
  await button(page, 'Send').click();
}

const waitForRouteRequest = (page: Page) =>
  page.waitForRequest(
    (request) => request.url().endsWith('/api/routes') && request.method() === 'POST',
    { timeout: 25_000 },
  );

test('plans a late trip by description, fixes it, and drives it to the end', async ({ page }) => {
  // Drives the whole trip, which takes longer than the default limit.
  test.setTimeout(90_000);
  await page.goto('/');
  await expectAccessible(page);
  await chooseStartOnMap(page);

  await describeTrip(page, 'Take me to the clinic in 12 minutes and get gas');
  await button(page, /Choose North Clinic/).click();
  await button(page, 'Use this trip').click();
  await expect(page.getByText(/late for/)).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await button(page, /^Leave out Harbour Fuel/).click();
  await expect(button(page, /^Leave out/)).toHaveCount(0);

  await button(page, 'Preview trip').click();
  await button(page, 'Pause preview').click();
  await expect(page.getByRole('slider', { name: 'Preview position' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await button(page, 'Simulate drive').click();
  await expect(page.getByText('Simulated drive, faster than real time')).toBeVisible();
  const rerouted = waitForRouteRequest(page);
  await button(page, 'Take a wrong turn').click();
  await rerouted;
  await expect(page.getByText('You have arrived at')).toBeVisible({ timeout: 60_000 });
  await expectAccessible(page);
  await button(page, 'Done').click();
  await expect(button(page, 'Start navigation')).toBeVisible();
});

test('plans, saves, reopens and deletes a trip without AI', async ({ page }) => {
  await page.route('**/api/planner', (route) => route.abort());
  await page.goto('/');
  await chooseStartOnMap(page);

  await describeTrip(page, 'Get gas');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Describe your trip')).toHaveValue('Get gas');

  await button(page, 'Fuel').click();
  await button(page, 'Add Harbour Fuel').click();
  await page.getByLabel('Add another place').fill('library');
  await page.keyboard.press('Enter');
  await button(page, 'Add Spruce Library').click();
  await button(page, 'Show route').click();
  await expect(page.getByText(/driving/)).toBeVisible();

  await page.getByLabel('Trip name').fill('Library run');
  await button(page, 'Save trip').click();
  await expect(page.getByText(/Saved as/)).toBeVisible();

  await page.reload();
  await button(page, 'Saved trips').click();
  await expectAccessible(page);
  await button(page, 'Open Library run').click();
  await expect(page.getByText(/driving/)).toBeVisible();

  await button(page, 'Saved trips').click();
  await button(page, 'Delete Library run').click();
  await button(page, 'Delete this trip').click();
  await expect(page.getByText(/Trips you save appear here/)).toBeVisible();
  await page.reload();
  await button(page, 'Saved trips').click();
  await expect(page.getByText(/Trips you save appear here/)).toBeVisible();
});

test('deletes everything about the visitor on request', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Saved trips').click();
  await expect(page.getByText(/Trips you save appear here/)).toBeVisible();
  const deleted = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/session') && response.request().method() === 'DELETE',
  );
  const restarted = page.waitForResponse(
    (response) => response.url().endsWith('/api/session') && response.status() === 201,
  );
  await button(page, 'Delete all my data').click();
  await button(page, 'Delete everything').click();
  expect((await deleted).status()).toBe(204);
  // A new visitor, not the old one resumed.
  await restarted;
  await expect(page.getByLabel('Describe your trip')).toBeVisible();
});

test('offers other ways to start when location is refused', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Use my location').click();
  await expect(page.getByText(/Location access is off/)).toBeVisible();
  await expect(button(page, 'Use my location')).toHaveCount(0);
  await expectAccessible(page);

  await page.getByLabel('Or search for a start').fill('north clinic');
  await page.keyboard.press('Enter');
  await button(page, 'Start at North Clinic').click();
  await expect(button(page, 'Change')).toBeVisible();
});

test('follows the device position and finds a new route after a wrong turn', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ ...ST_JOHNS, accuracy: 5 });
  await page.goto('/');
  await button(page, 'Use my location').click();
  await describeTrip(page, 'Take me to Spruce Library');
  await button(page, 'Use this trip').click();
  await button(page, 'Start navigation').click();
  await expect(page.getByRole('progressbar')).toBeVisible();

  const drive = { isRerouted: false };
  const rerouted = waitForRouteRequest(page).then((request) => {
    drive.isRerouted = true;
    return request;
  });
  // Heads north-east, away from the library, a few metres further every half second.
  for (let step = 1; step <= 40 && !drive.isRerouted; step++) {
    const distance = 0.004 + step * 0.00005;
    await context.setGeolocation({
      latitude: ST_JOHNS.latitude + distance,
      longitude: ST_JOHNS.longitude + distance,
      accuracy: 5,
    });
    await page.waitForTimeout(500);
  }
  const { origin } = (await rerouted).postDataJSON() as {
    origin: { source: string; location: { lat: number } };
  };
  expect(origin.source).toBe('device');
  expect(origin.location.lat).toBeGreaterThan(ST_JOHNS.latitude + 0.003);
});

test('works with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  const message = page.getByLabel('Describe your trip');
  for (let presses = 0; presses < 10; presses++) {
    if (await message.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(message).toBeFocused();
  await page.keyboard.type('Take me to Spruce Library');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Where are you starting from/)).toBeVisible();
});
