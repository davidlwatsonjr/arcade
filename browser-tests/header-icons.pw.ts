import { test, expect } from '@playwright/test';

test('header actions use shared navigation icons and switch presentation together', async ({page}) => {
  for (const width of [320,360,600,1000,1001,1280]) {
    await page.setViewportSize({width,height:800});
    for (const path of ['/', '/games/ultimate-tic-tac-toe/']) {
      await page.goto(path);
      const header=page.getByRole('banner');
      const actions=header.locator('.header-meta');
      const labels=['How to Play','Settings','Sign In'];
      for (const label of labels) {
        const button=actions.getByRole('button',{name:label,exact:true});
        await expect(button).toBeVisible();
        await expect(button.locator('svg.navigation-icon')).toHaveCount(1);
        const text=button.locator('.header-action-label');
        if(width<=1000)await expect(text).toBeHidden();
        else await expect(text).toBeVisible();
        const box=(await button.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x+box.width).toBeLessThanOrEqual(width);
        const brand=(await header.getByRole('link',{name:/return to game library/i}).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(brand.x+brand.width);
      }
      await expect(header.locator('.header-meta #account-trigger svg[data-profile-state]')).toHaveCount(0);
      await header.getByRole('button',{name:'Open navigation'}).click();
      const drawer=page.getByRole('dialog',{name:'Arcade'});
      for(const label of labels) {
        const pathData=await drawer.getByRole('button',{name:label,exact:true}).locator('.navigation-icon path').getAttribute('d');
        await expect(actions.getByRole('button',{name:label,exact:true}).locator('.navigation-icon path')).toHaveAttribute('d',pathData!);
      }
      await drawer.getByRole('button',{name:'Close navigation'}).click();
    }
  }
});

for (const appearance of ['no-photo','photo','broken-photo'] as const) {
  test('signed-in profile appearance: '+appearance, async ({page}) => {
    test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build.');
    await page.setViewportSize({width:360,height:800});
    const photoUrl='https://avatar.example.com/profile.png';
    const account={localId:'profile-fixture',email:'test@example.com',emailVerified:true,...(appearance==='no-photo'?{}:{photoUrl})};
    await page.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
    await page.route('**/v1/saves/**',route=>route.fulfill({status:404,json:{error:'save_not_found'}}));
    await page.route(photoUrl,route=>appearance==='broken-photo'?route.fulfill({status:404}):route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8X0AAAAASUVORK5CYII=','base64')}));
    await page.goto('/auth/email-link/?mode=signIn&oobCode=profile-fixture&apiKey=test');
    await page.getByLabel('Email address').fill(account.email);
    await page.getByRole('button',{name:'Continue'}).click();
    await expect(page.getByText('You’re signed in.')).toBeVisible();
    await page.goto('/');
    const profile=page.getByRole('banner').getByRole('button',{name:'Profile',exact:true});
    const icon=appearance==='photo'?'img.profile-avatar':'svg[data-profile-state="signed-in"]';
    await expect(profile.locator(icon)).toBeVisible();
    if(appearance==='photo')await expect(profile.locator(icon)).toHaveAttribute('src',photoUrl);
    else await expect(profile.locator(icon+' circle')).toHaveAttribute('fill','currentColor');
    await page.getByRole('button',{name:'Open navigation'}).click();
    await expect(page.getByRole('dialog',{name:'Arcade'}).getByRole('button',{name:'Profile',exact:true}).locator(icon)).toBeVisible();
  });
}
