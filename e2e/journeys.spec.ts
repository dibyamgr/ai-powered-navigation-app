import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import {
  button,
  chooseStartOnMap,
  expectAccessible,
  expectNoSidewaysScroll,
  samplePdf,
} from './helpers';

const ST_JOHNS = { latitude: 47.5615, longitude: -52.7126 };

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
  // Contrast cannot be measured behind controls that are scrolled out of sight.
  await button(page, /change the time/).scrollIntoViewIfNeeded();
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
  await expect(page.getByText('Simulated trip, faster than real time')).toBeVisible();
  const rerouted = waitForRouteRequest(page);
  await button(page, 'Take a wrong turn').click();
  await rerouted;
  await expect(page.getByText('You have arrived at')).toBeVisible({ timeout: 60_000 });
  await expectAccessible(page);
  await button(page, 'Plan a new trip').click();
  await expect(page.getByText('Trip cleared.')).toBeVisible();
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

  // A trip that already has a route is planned again without asking.
  await button(page, 'Move Spruce Library earlier').click();
  await expect(page.getByText(/driving/)).toHaveCount(0);
  await expect(page.getByText(/driving/)).toBeVisible();

  await page.getByLabel('Trip name').fill('Library run');
  await button(page, 'Save trip').click();
  await expect(page.getByText(/Saved as/)).toBeVisible();

  await page.reload();
  await button(page, 'Saved').click();
  await expectAccessible(page);
  await button(page, 'Open Library run').click();
  await expect(page.getByText(/driving/)).toBeVisible();

  await button(page, 'Saved').click();
  await button(page, 'Delete Library run').click();
  await button(page, 'Delete this trip').click();
  await expect(page.getByText(/Trips you save appear here/)).toBeVisible();
  await page.reload();
  await button(page, 'Saved').click();
  await expect(page.getByText(/Trips you save appear here/)).toBeVisible();
});

test('answers a local question with its source, or declines', async ({ page }) => {
  await page.goto('/');
  await describeTrip(page, 'Is street parking free on Sunday?');
  const answer = page.getByRole('group', { name: 'Answer' });
  await expect(answer.getByRole('link', { name: /City of St. John's/ }).first()).toBeVisible();
  await answer.getByText('Show the note').first().click();
  await expect(answer.getByText(/enforced Monday to Friday/).last()).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await describeTrip(page, 'Does the Zanzibar Palace have elevators?');
  await expect(page.getByText(/I will not guess/)).toBeVisible();
});

test('works out when to leave, and asks about a time that has passed', async ({ page }) => {
  // A day ahead of the server's clock, so that the server never sees the chosen time as past.
  const day = new Date(Date.now() + 24 * 60 * 60_000).toISOString().slice(0, 10);
  await page.clock.setFixedTime(new Date(`${day}T18:43:00-03:30`));
  await page.goto('/');
  await chooseStartOnMap(page);
  await button(page, 'Fuel').click();
  await button(page, 'Add Harbour Fuel').click();
  await button(page, /change the time/).click();
  await page.getByText('Arrive by', { exact: true }).click();
  await page.getByLabel('Time to arrive by').fill('18:00');
  await expect(page.getByText(/has already passed today/)).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await button(page, /^Tomorrow at 6:00/).click();
  await button(page, 'Show route').click();
  await expect(page.getByText(/^Leave at /)).toBeVisible();
  await expect(page.getByText(/^On time for/)).toBeVisible();
  await expectAccessible(page);
});

test('lets a chosen time answer the question about a time that has passed', async ({ page }) => {
  await page.goto('/');
  await chooseStartOnMap(page);
  // The offline planner reads the clock of the server, so the time is derived from it.
  await describeTrip(page, 'Take me to Spruce Library by 12:01 am today');
  await expect(page.getByText(/12:01 AM has already passed today/)).toBeVisible();
  await expect(button(page, 'Leave now').last()).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await button(page, /change the time/).click();
  await page.getByText('Leave at', { exact: true }).click();
  await page.getByLabel('Day').selectOption('tomorrow');
  await page.getByLabel('Time to leave').fill('22:30');
  const suggestion = page.getByRole('group', { name: 'Suggested trip' });
  await expect(suggestion.getByText(/^Leave at 10:30.*tomorrow/)).toBeVisible();
  await expect(page.getByText(/has already passed today/)).toHaveCount(0);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await button(page, 'Use this trip').click();
  await expect(button(page, /^Leave at 10:30.*tomorrow, change the time/)).toBeVisible();
});

test('remembers home and answers from an uploaded note', async ({ page }) => {
  await page.goto('/');
  await chooseStartOnMap(page);
  await describeTrip(page, 'My current address is my home');
  const offer = page.getByRole('group', { name: 'Place to save' });
  await offer.getByRole('button', { name: 'Save as Home' }).click();
  await expect(page.getByText(/just say .home/)).toBeVisible();
  await expectAccessible(page);
  await button(page, 'Close').click();
  await expect(button(page, 'Go to Home')).toBeVisible();

  await button(page, 'Saved').click();
  for (const file of [
    { name: 'hotel.pdf', mimeType: 'application/pdf', buffer: samplePdf('Gate code is 4471') },
    {
      name: 'ferry.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Ferry check-in closes early.'),
    },
  ]) {
    await page.getByLabel('Upload a file').setInputFiles(file);
    await expect(page.getByText(`Added “${file.name}”`)).toBeVisible();
  }
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await button(page, 'Back to the trip').click();

  await describeTrip(page, 'What is the gate code?');
  const answer = page.getByRole('group', { name: 'Answer' });
  await expect(answer.getByText('Your own note').first()).toBeVisible();
  await expect(answer.getByText(/4471/).first()).toBeAttached();
  await expectAccessible(page);
});

test('deletes everything about the visitor on request', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Saved').click();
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
  await expect(page.getByRole('button', { name: 'Change', exact: true })).toBeVisible();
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

test('continues a trip after the phone closed the page during a stop', async ({
  page,
  context,
  isMobile,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ ...ST_JOHNS, accuracy: 5 });
  await page.goto('/');
  await button(page, 'Use my location').click();
  await describeTrip(page, 'Coffee, then a pharmacy');
  await button(page, 'Use this trip').click();
  await button(page, 'Start navigation').click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  if (isMobile) {
    const map = await page.getByRole('region', { name: 'Map', exact: true }).boundingBox();
    expect(map?.height).toBeGreaterThan(740 * 0.6);
    await button(page, 'Show details').click();
  }
  await button(page, 'Skip this stop').click();
  await expect(page.getByRole('heading', { name: /Pharmacy/ })).toBeVisible();
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto('/');
  await expect(reopened.getByText('1 stop to go.', { exact: false })).toBeVisible();
  await expectAccessible(reopened);
  await button(reopened, 'Continue trip').click();
  await expect(reopened.getByRole('heading', { name: /Pharmacy/ })).toBeVisible();
  await expect(reopened.getByRole('progressbar')).toBeVisible();

  if (isMobile) await button(reopened, 'Show details').click();
  await button(reopened, 'End trip').click();
  await reopened.reload();
  await expect(button(reopened, 'Choose on map')).toBeVisible();
  await expect(button(reopened, 'Continue trip')).toHaveCount(0);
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

test('changes how to travel and shows each way on the map', async ({ page }) => {
  await page.goto('/');
  await chooseStartOnMap(page);
  await button(page, 'Fuel').click();
  await button(page, 'Add Harbour Fuel').click();
  await button(page, 'Show route').click();
  await expect(page.getByText(/min driving/)).toBeVisible();

  const choose = (mode: string) =>
    page
      .getByRole('group', { name: /getting there/ })
      .getByText(mode)
      .click();
  await button(page, /change how to travel/).click();
  await choose('Walk');
  await expect(page.getByText(/walking/).first()).toBeVisible();
  await choose('Bus');
  await expect(page.getByText(/^Bus S1/).first()).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await button(page, 'Preview trip').click();
  await button(page, 'Simulate bus trip').click();
  await expect(page.getByText(/for bus S1/)).toBeVisible();
  await expectAccessible(page);
});

test('starts at a tapped spot and opens a stop from its pin', async ({ page }) => {
  await page.goto('/');
  const map = page.getByRole('application');
  const { width } = (await map.boundingBox()) ?? { width: 0 };
  // The panel covers the left side on a wide screen.
  await map.click({ position: { x: width - 120, y: 120 } });
  await expectAccessible(page);
  await expect(page.getByText(/Sample Street/).first()).toBeVisible();
  await button(page, 'Start here').click();
  await expect(page.getByText('Your spot on the map')).toBeVisible();

  await button(page, 'Fuel').click();
  await button(page, 'Add Harbour Fuel').click();
  await page.getByTestId('stop-marker').click();
  const card = page.getByRole('region', { name: 'Harbour Fuel' });
  await expect(card).toBeVisible();
  await expectAccessible(page);
  await card.getByRole('button', { name: 'Remove from trip' }).click();
  await expect(page.getByTestId('stop-marker')).toHaveCount(0);
});

test('keeps still for visitors who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await chooseStartOnMap(page);
  await page.waitForTimeout(1000);
  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .filter(({ playState }) => playState === 'running')
      .map((animation) => {
        const { target } = animation.effect as KeyframeEffect;
        return `${target?.getAttribute('class') ?? ''} ${JSON.stringify(animation.effect?.getTiming())}`;
      }),
  );
  expect(running).toEqual([]);
});
