import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public privacy policy follows Arcade branding and works from the footer offline',async({page,context})=>{
  await page.goto('/');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.getByRole('contentinfo').getByRole('link',{name:'Privacy Policy'}).click();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect(page.getByRole('heading',{name:'Privacy Policy',level:1})).toBeVisible();
  await expect(page.getByRole('link',{name:'Arcade — return to game library'})).toBeVisible();
  await expect(page.getByRole('link',{name:'support@davidlwatsonjr.com'})).toBeAttached();
  for(const width of [320,768,1280]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    expect(report.violations).toEqual([]);
  }
  await page.getByRole('link',{name:'Game library',exact:false}).first().click();
  await expect(page.getByRole('heading',{name:'All Games'})).toBeVisible();
});

test('privacy policy link is available in the account dialog before sign-in',async({page})=>{
  await page.goto('/');
  const account=page.getByRole('button',{name:'Sign In',exact:true});
  // Guest-only builds intentionally disable account features; production and acceptance enable them.
  if(!(await account.isEnabled()))return;
  await account.click();
  await expect(page.getByRole('dialog').getByRole('link',{name:'Privacy Policy'})).toHaveAttribute('href','/privacy/');
});
