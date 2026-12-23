import {expect,type Locator,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

export const visualViewports=[
 {name:'phone',width:320,height:640},
 {name:'tablet',width:768,height:1024},
 {name:'desktop',width:1280,height:800}
] as const;

/** Check rendered geometry rather than encoding implementation-specific CSS values. */
export async function expectDisclosureGeometry(trigger:Locator){
 const chevron=trigger.locator('svg.disclosure-chevron');
 await expect(trigger).toBeVisible();
 await expect(chevron).toHaveCount(1);
 await expect(chevron).toHaveAttribute('aria-hidden','true');
 const [control,icon,text]=await Promise.all([
  trigger.boundingBox(),chevron.boundingBox(),trigger.locator('.custom-select__text').boundingBox()
 ]);
 expect(control&&icon&&text,'control, label and decorative chevron have boxes').toBeTruthy();
 const inset=control!.x+control!.width-icon!.x-icon!.width;
 expect(control!.height).toBeGreaterThanOrEqual(44);
 expect(inset,'chevron has a deliberate trailing inset').toBeGreaterThanOrEqual(4);
 expect(inset).toBeLessThanOrEqual(24);
 expect(Math.abs(icon!.y+icon!.height/2-control!.y-control!.height/2),'vertical alignment').toBeLessThanOrEqual(2);
 expect(text!.x+text!.width,'label must not overlap the chevron').toBeLessThanOrEqual(icon!.x);
}

export async function captureVisual(page:Page,directory:string,name:string){
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
 await mkdir(directory,{recursive:true});
 await page.screenshot({path:join(directory,name+'.png'),animations:'disabled',caret:'hide',scale:'css'});
}
