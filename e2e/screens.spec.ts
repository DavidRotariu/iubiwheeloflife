// Pictures of every screen, to look at: npm run screenshots
import { expect, type Page } from '@playwright/test';
import { button, logIn, openAt, press, reset, seedWithReview, test, thisWeek, weeksAgo } from './helpers';

for (const theme of ['light', 'dark'] as const)
  for (const part of ['login and pages', 'check-in'] as const)
    test(`${part}, ${theme}`, async ({ page }, info) => {
      await reset(page);
      await seedWithReview(page, 'david');
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const shoot = async (page: Page, name: string, fullPage = false) => {
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(150);
        await page.screenshot({ path: `screenshots/${info.project.name}/${theme}/${name}.png`, fullPage, scale: 'css' });
      };
      if (part === 'login and pages') {
        await page.goto('/login');
        await shoot(page, '01-login');
        await logIn(page, 'david');
        await page.goto('/');
        await shoot(page, '20-week', true);
        await page.goto('/progress');
        await shoot(page, '21-progress', true);
        await page.getByRole('heading', { name: 'Compare two weeks' }).evaluate((h) => h.scrollIntoView());
        await shoot(page, '22-compare');
        await press(button(page, /^Joy/));
        await shoot(page, '23-joy-history');
        await page.goto('/us');
        await shoot(page, '24-us', true);
        await page.goto(`/week/david/${weeksAgo(11)}`);
        await shoot(page, '25-week-without-joy');
        return;
      }
      await logIn(page, 'david');
      await page.goto(`/check-in/${thisWeek}`);
      for (const [i, step] of ['review', 'feeling', 'friends', 'mind', 'complete', 'joy', 'adjust', 'effort'].entries()) {
        await openAt(page, 'david', step, step === 'joy' ? null : 9);
        if (step === 'joy') await shoot(page, '07-joy-empty');
        if (step === 'joy') await press(page.locator('.score', { hasText: '9' }));
        await shoot(page, `${String(i + 2).padStart(2, '0')}-${step}`);
      }
      if (info.project.name !== 'desktop') {
        const { width, height } = page.viewportSize()!;
        await page.setViewportSize({ width: height, height: width });
        await openAt(page, 'david', 'joy');
        await shoot(page, '30-landscape');
        await page.setViewportSize({ width, height });
        await openAt(page, 'david', 'effort');
      }
      await press(button(page, /^Save/));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('All done, David');
      await shoot(page, '10-saved');
    });
