import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { button, checkIn, data, fillWheel, logIn, next, openAt, PINS, press, question, reset, score, seed, seedWithReview, store, test, thisWeek, weeksAgo } from './helpers';
import { AREAS, polar, WHEEL } from '../lib/wheel';

test.beforeEach(({ page }) => reset(page));
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true });
const HEADINGS: Record<string, RegExp> = {
  review: /last time/, feeling: /feeling/, friends: /friendships/, money: /finances/, complete: /One slice left/, joy: /joy/, adjust: /right/, effort: /deserves/,
};
const save = (page: Page) => press(button(page, /^Save/));

test('1. David does a full check-in with Joy, notes and an effort', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Your PIN').fill(PINS.david);
  await press(button(page, 'Open'));
  await expect(page.getByRole('status')).toHaveText('Hello, David');
  await press(page.getByRole('link', { name: 'Start check-in' }));
  await expect(page.locator('.joy')).toHaveCount(0);
  await fillWheel(page);
  await expect(page.locator('.joy')).toHaveCount(0);
  // It waits for the button, however long that takes.
  await page.waitForTimeout(1500);
  await question(page, /One slice left/);
  await press(button(page, 'The last slice'));
  await question(page, 'How satisfied are you with the joy in your life?');
  await expect(page.getByText('Fun, play, rest, and things you did just because.')).toBeVisible();
  await expect(page.locator('.joy')).toBeVisible();
  await score(page, 9);
  await page.getByLabel('What brought you joy?').fill('Am râs mult, și am dansat.');
  await next(page);
  await question(page, 'Does this look right?');
  await next(page);
  await press(page.locator('.pill', { hasText: 'Joy' }));
  await page.getByLabel('One action for Joy').fill('Dance in the kitchen');
  await save(page);
  await question(page, 'All done, David');
  await press(page.getByRole('link', { name: 'See the week' }));
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(page.getByRole('img', { name: /Joy 9/ })).toBeVisible();
    await expect(page.getByText('Am râs mult, și am dansat.')).toBeVisible();
    await expect(page.getByText('Dance in the kitchen')).toBeVisible();
  }
  const [saved] = (await data(page)).checkins.david;
  expect(saved.joy).toEqual({ score: 9, note: 'Am râs mult, și am dansat.' });
  expect(saved.focus[0]).toMatchObject({ area: 'joy', action: 'Dance in the kitchen' });
});

test('2. Ioana sees David’s check-in, cannot change it, and completes hers', async ({ page }) => {
  await store(page, 'david', checkIn(thisWeek, 6, 3));
  await logIn(page, 'ioana');
  await page.goto('/us');
  await expect(page.getByRole('img', { name: 'David: Joy 3' })).toBeVisible();
  await expect(page.getByText('You haven’t checked in yet')).toBeVisible();
  await page.goto(`/week/david/${thisWeek}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('David’s week');
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);

  await page.goto(`/check-in/${thisWeek}`);
  await fillWheel(page);
  await press(button(page, 'The last slice'));
  await score(page, 8);
  await next(page);
  await next(page);
  await save(page);
  await question(page, 'All done, Ioana');
  await page.goto('/us');
  await expect(page.getByRole('img', { name: 'David: Joy 3' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Ioana: Joy 8' })).toBeVisible();
  // 3 and 8 are far apart.
  await expect(page.getByRole('heading', { level: 3, name: 'Joy' })).toBeVisible();
  expect((await data(page)).checkins.david[0].areas.friends.score).toBe(6);
});

test('3. An interrupted check-in continues at Joy', async ({ page, context }) => {
  await logIn(page, 'david');
  await page.goto(`/check-in/${thisWeek}`);
  await fillWheel(page);
  await press(button(page, 'The last slice'));
  await score(page, 6);
  await page.getByLabel('What brought you joy?').fill('Half a thought');
  await page.close();
  const again = await context.newPage();
  await again.goto('/');
  await press(again.getByRole('link', { name: 'Continue check-in' }));
  await question(again, /the joy in your life/);
  await expect(again.getByRole('radio', { name: '6', exact: true })).toBeChecked();
  await expect(again.getByLabel('What brought you joy?')).toHaveValue('Half a thought');
  // The browser's own back, which is what a swipe from the left edge does.
  await again.goBack();
  await expect(again.getByRole('link', { name: 'Continue check-in' })).toBeVisible();
});

test('4. A skipped Joy is asked for before saving, also in a draft from before Joy', async ({ page }) => {
  await logIn(page, 'david');
  await openAt(page, 'david', 'joy', null);
  await press(button(page, 'Skip for now'));
  await next(page);
  await save(page);
  await question(page, /the joy in your life/);
  await expect(page.locator('main').getByRole('alert')).toHaveText('This one still needs a score.');
  expect((await data(page)).checkins.david).toHaveLength(0);
  await score(page, 5);
  await next(page);
  await save(page);
  await question(page, 'All done, David');

  await openAt(page, 'david', 'effort', null, weeksAgo(1));
  await page.evaluate((key) => {
    const draft = JSON.parse(localStorage.getItem(key)!);
    delete draft.joy;
    localStorage.setItem(key, JSON.stringify(draft));
  }, `our-wheel.draft.david.${weeksAgo(1)}`);
  await page.reload();
  await question(page, /effort/);
  await save(page);
  await question(page, /the joy in your life/);
});

test('A skipped area means the wheel is not called finished', async ({ page }) => {
  await logIn(page, 'david');
  await openAt(page, 'david', 'mission');
  await page.evaluate((key) => {
    const draft = JSON.parse(localStorage.getItem(key)!);
    draft.areas.mind.score = draft.areas.mission.score = null;
    localStorage.setItem(key, JSON.stringify(draft));
  }, `our-wheel.draft.david.${thisWeek}`);
  await page.reload();
  await press(button(page, 'Skip for now'));
  await question(page, 'Some slices are still empty');
  await press(button(page, 'Mind'));
  await score(page, 6);
  await next(page);
  await expect(button(page, 'Mind')).toHaveCount(0);
  await press(button(page, 'Continue to Joy'));
  await question(page, /the joy in your life/);
});

test('5. A failed save can be tried again, with nothing lost or saved twice', async ({ page }) => {
  await logIn(page, 'david');
  await openAt(page, 'david', 'effort', 7);
  await page.route('**/api/checkins/**', (route) => route.abort());
  await save(page);
  await expect(page.locator('main').getByRole('alert')).toContainText('Everything you wrote is still here.');
  // This time it is saved, but the answer gets lost on the way back.
  await page.unroute('**/api/checkins/**');
  await page.route('**/api/checkins/**', async (route) => { await route.fetch(); await route.abort(); });
  await press(button(page, 'Try again'));
  await expect(page.locator('main').getByRole('alert')).toBeVisible();
  await expect(button(page, 'Try again')).toBeEnabled();
  await page.unroute('**/api/checkins/**');
  await press(button(page, 'Try again'));
  await question(page, 'All done, David');
  const { david } = (await data(page)).checkins;
  expect(david).toHaveLength(1);
  expect(david[0]).toMatchObject({ joy: { score: 7 }, areas: { friends: { score: 4 } } });
});

test('6. An old week without Joy can be opened, compared and completed', async ({ page }) => {
  await store(page, 'david', checkIn(weeksAgo(2), 5, null));
  await store(page, 'david', checkIn(weeksAgo(1), 7, 8));
  await logIn(page, 'david');
  await page.goto('/progress');
  const compare = page.locator('section', { has: page.getByRole('heading', { name: 'Compare two weeks' }) });
  await expect(compare.getByText('No Joy score that week')).toBeVisible();
  await expect(compare.locator('li', { hasText: 'Friends' })).toContainText('+2');
  await expect(compare.locator('li', { hasText: 'Joy' })).toHaveCount(0);
  await expect(page.locator('.mini-joy .joy')).toHaveCount(1);

  await page.goto(`/week/david/${weeksAgo(2)}`);
  await expect(page.getByText('No Joy score that week')).toBeVisible();
  await press(page.getByRole('link', { name: 'Edit' }));
  for (let i = 0; i < 10; i++) await next(page);
  await press(button(page, 'The last slice'));
  await expect(page.getByText('Remember that week as best you can.')).toBeVisible();
  await score(page, 4);
  await next(page);
  await next(page);
  await save(page);
  await question(page, 'All done, David');
  await page.goto('/progress');
  await expect(compare.locator('li', { hasText: 'Joy' })).toContainText('+4');
  expect((await data(page)).checkins.david[0]).toMatchObject({ joy: { score: 4 }, createdAt: '2026-01-01T00:00:00.000Z' });
});

/** A point on the page for a score in a slice. Joy uses the wheel's own coordinates. */
async function at(page: Page, name: string, value: number): Promise<{ x: number; y: number }> {
  const index = AREAS.findIndex((a) => a.label === name);
  const [x, y] = polar((value / 10) * WHEEL.plate, index < 0 ? 180 : (index + 0.5) * 40);
  return slider(page, name).evaluate((el, [px, py]) => {
    const p = new DOMPoint(px, py).matrixTransform((el as SVGGElement).ownerSVGElement!.getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, [x, y]);
}
const values = (page: Page) =>
  page.getByRole('slider').evaluateAll((all) => Object.fromEntries(all.map((s) => [s.getAttribute('aria-label'), Number(s.getAttribute('aria-valuenow'))])));

test('7. Dragging changes only the chosen slice', async ({ page, browser, browserName, baseURL }) => {
  let target = page;
  let drag: (points: { x: number; y: number }[], end?: 'touchEnd' | 'touchCancel') => Promise<void>;
  if (browserName === 'chromium') {
    // Real touch input. Only Chromium lets a test send it.
    const context = await browser.newContext({ baseURL, viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
    target = await context.newPage();
    const cdp = await context.newCDPSession(target);
    drag = async (points, end = 'touchEnd') => {
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', p?: { x: number; y: number }) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      await send('touchStart', points[0]);
      for (const p of points.slice(1)) await send('touchMove', p);
      await send(end);
    };
  } else {
    // Real pointer events from the browser, but of the type "mouse". WebKit offers tests no touch drag.
    drag = async (points) => {
      await page.mouse.move(points[0].x, points[0].y);
      await page.mouse.down();
      for (const p of points.slice(1)) await page.mouse.move(p.x, p.y, { steps: 4 });
      await page.mouse.up();
    };
  }
  await logIn(target, 'david');
  await openAt(target, 'david', 'adjust', 8);
  await expect(slider(target, 'Joy')).toHaveAttribute('aria-valuetext', '8 out of 10');
  const wheelEnd = target.locator('.pair');
  await wheelEnd.scrollIntoViewIfNeeded();
  let before = await values(target);
  const scrolled = await target.evaluate(() => scrollY);

  // Starts in Family and wanders over the centre into another slice. Family keeps the finger.
  await drag([await at(target, 'Family', 7), await at(target, 'Family', 4), await at(target, 'Growth', 3)]);
  await expect.poll(() => values(target)).toEqual({ ...before, Family: 3 });
  before = await values(target);
  await drag([await at(target, 'Joy', 7), await at(target, 'Joy', 4)]);
  await expect.poll(() => values(target)).toEqual({ ...before, Joy: 4 });
  before = await values(target);
  // Lifted far outside the wheel.
  await drag([await at(target, 'Romantic', 5), await at(target, 'Romantic', 9), { x: 2, y: 2 }]);
  await expect.poll(() => values(target)).toEqual({ ...before, Romantic: 10 });
  before = await values(target);
  if (browserName === 'chromium') {
    await drag([await at(target, 'Body', 5), await at(target, 'Body', 7)], 'touchCancel');
    // The next touch must work as usual.
    await drag([await at(target, 'Joy', 4), await at(target, 'Joy', 6)]);
    await expect.poll(() => values(target)).toEqual({ ...before, Body: 7, Joy: 6 });
  }
  expect(await target.evaluate(() => scrollY)).toBe(scrolled);
  expect(await target.evaluate(() => getSelection()?.toString())).toBe('');

  const { x, y } = await at(target, 'Joy', 5);
  await (browserName === 'chromium' ? target.touchscreen.tap(x, y) : page.touchscreen.tap(x, y));
  await expect(target.getByRole('dialog')).toContainText('What brought you joy?');
  if (target !== page) {
    await target.keyboard.press('Escape');
    // Outside adjust mode the same finger on the same wheel scrolls the page.
    await store(target, 'david', checkIn(thisWeek, 6, 6));
    await target.goto('/us');
    await expect(target.locator('.wheel').first()).toBeVisible();
    await drag([500, 450, 400, 300, 200, 150].map((y) => ({ x: 200, y })));
    await expect.poll(() => target.evaluate(() => scrollY)).toBeGreaterThan(100);
    await target.context().close();
  }
});

test('8. Wrong PIN, blocked login, logout and an expired session', async ({ page }) => {
  await page.goto('/login');
  const pin = page.getByLabel('Your PIN');
  await expect(pin).toHaveAttribute('inputmode', 'numeric');
  const alert = page.locator('main').getByRole('alert');
  await expect(button(page, 'Open')).toBeEnabled();
  for (let i = 0; i < 5; i++) {
    await pin.fill('9999');
    await pin.press('Enter');
    await expect(alert).toHaveText('That PIN didn\'t work.');
    await expect(pin).toHaveValue('');
    await expect(pin).toBeFocused();
  }
  await pin.fill(PINS.david);
  await pin.press('Enter');
  await expect(alert).toHaveText('Too many attempts. Try again in 15 minutes.');
  await reset(page);

  // The session ends halfway. The draft is still there after logging in again.
  await logIn(page, 'david');
  await openAt(page, 'david', 'effort', 7);
  await question(page, /effort/);
  await page.context().clearCookies();
  await save(page);
  await expect(alert).toHaveText('You have been logged out. Everything you wrote is still here.');
  await press(page.getByRole('link', { name: 'Log in again' }));
  await expect(button(page, 'Open')).toBeEnabled();
  await pin.fill(PINS.david);
  await pin.press('Enter');
  await question(page, /effort/);
  await save(page);
  await question(page, 'All done, David');

  await openAt(page, 'david', 'joy', 7, weeksAgo(1));
  await page.goto('/');
  await press(button(page, /David: theme/));
  await press(button(page, 'Log out'));
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('draft')))).toEqual([]);
  await page.goto('/progress');
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get('/api/data')).status()).toBe(401);
});

test('When the week ends during a check-in, it stays with its own week', async ({ page }) => {
  await logIn(page, 'david');
  await openAt(page, 'david', 'adjust');
  await question(page, /look right/);
  await page.clock.setFixedTime(Date.now() + 7 * 86_400_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('status')).toContainText('A new week has started.');
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('draft')))).toEqual([`our-wheel.draft.david.${thisWeek}`]);
});

for (const theme of ['light', 'dark'] as const)
 for (const part of ['pages', 'first steps', 'last steps', 'turned and enlarged'] as const)
  test(`9. Every screen fits and passes axe: ${part}, ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const phone = info.project.name !== 'desktop';
    test.skip(part === 'turned and enlarged' && !phone, 'For phones.');
    const check = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      const { violations } = await new AxeBuilder({ page }).analyze();
      const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect.soft(bad.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`), name).toEqual([]);
      const problems = await page.evaluate((phone) => {
        const found: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) found.push(`page is ${document.documentElement.scrollWidth} wide`);
        for (const el of document.querySelectorAll<HTMLElement>('a, button, summary, select, textarea, input, .score, .pill')) {
          const { width, height } = el.getBoundingClientRect();
          if (!width || el.matches('.sr-only') || !el.checkVisibility({ visibilityProperty: true })) continue;
          if (width < 43.9 || height < 43.9) found.push(`${el.textContent || el.tagName} is ${width.toFixed()} x ${height.toFixed()}`);
          if (phone && el.matches('input, textarea, select') && parseFloat(getComputedStyle(el).fontSize) < 16) found.push(`${el.id} has small text`);
        }
        return found;
      }, phone);
      expect.soft(problems, name).toEqual([]);
    };
    if (part === 'pages') {
      await page.goto('/login');
      await check('login');
    }
    await seedWithReview(page, 'david');
    await logIn(page, 'david');
    if (part === 'pages') {
    for (const path of ['/', '/progress', '/us', `/week/ioana/${thisWeek}`, `/week/david/${weeksAgo(11)}`]) {
      await page.goto(path);
      await check(path);
    }
    await page.goto('/progress');
    await press(page.getByText('See the numbers'));
    await press(button(page, /^Joy/));
    await expect(page.getByRole('dialog')).toBeVisible();
    await check('Joy history');
    }
    const steps = { 'first steps': ['review', 'feeling', 'friends', 'money'], 'last steps': ['complete', 'joy', 'adjust', 'effort'] };
    for (const step of part in steps ? steps[part as keyof typeof steps] : []) {
      await openAt(page, 'david', step);
      await question(page, HEADINGS[step]);
      await check(step);
      // The way on is always on the screen.
      await expect.soft(page.locator('footer .btn').last(), step).toBeInViewport({ ratio: 1 });
    }
    if (part === 'last steps') {
      await openAt(page, 'david', 'adjust');
      await slider(page, 'Joy').press('Enter');
      await check('Joy sheet');
      await page.goto('/check-in/' + thisWeek);
      await check('resume question');
    }
    // Turned on its side, and with text at 150 percent.
    const size = page.viewportSize()!;
    if (part === 'turned and enlarged') {
      for (const step of ['joy', 'adjust']) {
        await openAt(page, 'david', step);
        await page.setViewportSize({ width: size.height, height: size.width });
        await check(`${step}, landscape`);
        // The question is on the screen without scrolling. An iPhone SE of 2016 is too small for that.
        if (size.height > 600) await expect.soft(page.locator('h1'), step).toBeInViewport({ ratio: 1 });
        await page.setViewportSize(size);
        await page.evaluate(() => (document.documentElement.style.fontSize = '150%'));
        await check(`${step}, large text`);
      }
    }
  });

test('A question, its ten scores and the button fit on one screen', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone-small', 'An iPhone SE of 2016 is too short, and scrolls.');
  await logIn(page, 'david');
  for (const step of ['feeling', 'friends', 'body', 'joy']) {
    await openAt(page, 'david', step);
    const footer = (await page.locator('footer').boundingBox())!;
    const ten = (await page.locator('.score').last().boundingBox())!;
    expect(ten.y + ten.height, step).toBeLessThanOrEqual(footer.y);
  }
});

test('Reduced motion shows the final state at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = async () => {
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
    const paths = () => page.locator('.wheel path, .joy path').evaluateAll((all) => all.map((p) => p.getAttribute('d')).join());
    const first = await paths();
    await page.waitForTimeout(250);
    expect(await paths()).toBe(first);
  };
  await page.goto('/login');
  await expect(button(page, 'Open')).toBeEnabled();
  await page.getByLabel('Your PIN').fill(PINS.david);
  await page.getByLabel('Your PIN').press('Enter');
  await expect(page.getByRole('status')).toHaveText('Hello, David');
  await still();
  await expect(page.getByRole('link', { name: 'Start check-in' })).toBeVisible();
  await openAt(page, 'david', 'complete');
  await press(button(page, 'The last slice'));
  await expect(page.locator('.joy')).toHaveCSS('opacity', '1');
  await still();
  await score(page, 10);
  await page.waitForTimeout(60);
  await still();
  await openAt(page, 'david', 'effort');
  await save(page);
  await question(page, 'All done, David');
  await expect(page.locator('.joy')).toHaveCSS('opacity', '1');
  await still();
});

test('The whole check-in works with only a keyboard', async ({ page, browserName }) => {
  await logIn(page, 'david');
  await page.goto(`/check-in/${thisWeek}`);
  // Safari skips links and buttons with Tab unless the setting is on. Option+Tab always reaches them.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const reach = async (name: RegExp) => {
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press(tab);
      if (name.test(await page.evaluate(() => document.activeElement?.textContent ?? ''))) return page.keyboard.press('Enter');
    }
    throw new Error(`${name} was never reached`);
  };
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  for (let i = 0; i < 10; i++) {
    if (i) await expect(heading).toBeFocused();
    await page.keyboard.press(tab);
    if (!i) while (!(await page.evaluate(() => document.activeElement?.matches('[type=radio]')))) await page.keyboard.press(tab);
    await page.keyboard.press('Space');
    for (let n = 1; n < 6; n++) await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: '6', exact: true })).toBeChecked();
    await reach(/^Next$/);
  }
  await question(page, /One slice left/);
  await reach(/^The last slice$/);
  await question(page, /the joy in your life/);
  await expect(heading).toBeFocused();
  await reach(/^Skip for now$/);
  await question(page, /look right/);
  await slider(page, 'Joy').focus();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await expect(slider(page, 'Joy')).toHaveAttribute('aria-valuetext', '9 out of 10');
  await slider(page, 'Family').focus();
  await page.keyboard.press('Home');
  await expect(slider(page, 'Family')).toHaveAttribute('aria-valuetext', '1 out of 10');
  await reach(/^Next$/);
  await question(page, /effort/);
  await reach(/^Save/);
  await question(page, 'All done, David');
  await expect(heading).toBeFocused();
});

test('The buttons move above an on-screen keyboard and back', async ({ page }) => {
  // No test browser has the iPhone's keyboard. This changes the visible part of the page the way iOS does.
  await page.addInitScript(() => {
    let covered = 0;
    const height = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!;
    Object.defineProperty(VisualViewport.prototype, 'height', { get() { return height.call(this) - covered; } });
    Object.assign(window, { cover: (n: number) => { covered = n; visualViewport!.dispatchEvent(new Event('resize')); } });
  });
  await logIn(page, 'david');
  await openAt(page, 'david', 'friends');
  const cover = (n: number) => page.evaluate((n) => (window as unknown as { cover: (n: number) => void }).cover(n), n);
  const bottom = async () => { const box = (await page.locator('footer').boundingBox())!; return box.y + box.height; };
  const closed = await bottom();
  await page.getByLabel('Why this score?').focus();
  await cover(300);
  expect(await bottom()).toBeLessThanOrEqual(page.viewportSize()!.height - 300 + 1);
  await cover(0);
  expect(Math.abs((await bottom()) - closed)).toBeLessThanOrEqual(1);
});

test('Nothing personal is cached, and nothing secret reaches the browser', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', async (r) => { if (r.url().includes('/_next/static') && r.url().endsWith('.js')) scripts.push(await r.text().catch(() => '')); });
  seed(page);
  await logIn(page, 'david');
  for (const path of ['/', '/progress', '/us', `/check-in/${thisWeek}`, '/api/data']) {
    const reply = await page.goto(path);
    expect(reply!.headers()['cache-control'], path).toContain('no-store');
    await page.waitForLoadState('load');
  }
  expect(scripts.length).toBeGreaterThan(3);
  expect(scripts.join('\n')).not.toMatch(/test-only-|SESSION_SECRET|DAVID_PIN|KV_REST|createHmac/);
  // Joy belongs to the person in the session, whatever the request claims.
  const headers = { origin: new URL(page.url()).origin };
  const { feeling, areas, focus } = checkIn(thisWeek, 9, null);
  const put = (joy: unknown, origin = headers.origin) => page.request.put(`/api/checkins/${thisWeek}`, { headers: { origin }, data: { user: 'ioana', feeling, areas, focus, joy } });
  const ioana = (await data(page)).checkins.ioana;
  for (const joy of [undefined, null, { score: 0, note: '' }, { score: 11, note: '' }, { score: 5.5, note: '' }, { score: 'x', note: '' }]) expect((await put(joy)).status()).toBe(400);
  expect((await put({ score: 9, note: '' }, 'https://example.com')).status()).toBe(403);
  await put({ score: 9, note: '' });
  expect((await data(page)).checkins.ioana).toEqual(ioana);
});
