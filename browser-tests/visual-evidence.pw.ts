import {expect,test} from '@playwright/test';
import {captureVisual,expectDisclosureGeometry,visualViewports} from './fixtures/visual';

const directory=process.env.ARCADE_VISUAL_DIR;
test.describe('shared visual evidence',()=>{
 test.use({serviceWorkers:'block'});
 test.skip(!directory,'Opt-in synthetic visual audit; acceptance CI enables it');
 for(const viewport of visualViewports){
  test(viewport.name+' settings and picker',async({page})=>{
   await page.setViewportSize({width:viewport.width,height:viewport.height});
   await page.emulateMedia({reducedMotion:'reduce'});
   // The audit is deliberately signed out and may only access its local preview.
   await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin==='http://127.0.0.1:4173'?route.continue():route.abort();
   });
   await page.addInitScript(()=>localStorage.setItem('arcade:accessibility:v2',
    JSON.stringify({palette:'friendly',motion:'reduced',screensaver:false})));
   await page.goto('/');
   await expect(page.getByRole('button',{name:'Settings'})).toBeEnabled();
   await page.getByRole('button',{name:'Settings'}).click();
   const settings=page.getByRole('dialog',{name:'Settings'});
   const palette=settings.getByRole('button',{name:/Palette:/});
   await expect(palette).toContainText('Color-vision friendly');
   await expectDisclosureGeometry(palette);
   await palette.click();
   await expect(settings.getByRole('listbox',{name:'Palette'})).toBeVisible();
   await expectDisclosureGeometry(palette);
   await captureVisual(page,directory!,viewport.name+'-appearance');
   await page.keyboard.press('Escape');
   await expect(palette).toBeFocused();
   await settings.getByRole('tab',{name:'Gameplay'}).click();
   const speed=settings.getByRole('button',{name:/Computer speed:/});
   await expectDisclosureGeometry(speed);
   await settings.getByRole('button',{name:'Close settings'}).click();
   await page.getByRole('button',{name:'Play a friend',exact:true}).click();
   const picker=page.getByRole('dialog',{name:'Play a friend'});
   const game=picker.getByRole('button',{name:/Game:/});
   await expectDisclosureGeometry(game);
   await game.click();
   await expect(picker.getByRole('option',{selected:true})).toHaveCount(1);
   await expectDisclosureGeometry(game);
   await captureVisual(page,directory!,viewport.name+'-picker');
   await page.keyboard.press('Escape');
   await expect(game).toBeFocused();
  });
 }
});
