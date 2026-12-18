import {test,expect} from '@playwright/test';

for(const width of [360,1280]) {
  test('sticky header keeps drawer and scroll position usable at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:640});
    await page.goto('/');
    const header=page.getByRole('banner');
    const trigger=header.getByRole('button',{name:'Open navigation'});
    await expect(trigger).toBeVisible();
    await expect(header.getByRole("button",{name:"Sign In",exact:true})).toBeVisible();
    const scroll=()=>page.evaluate(()=>window.scrollY);
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight*.55));
    const before=await scroll();
    expect(before).toBeGreaterThan(400);
    expect((await header.boundingBox())!.y).toBeCloseTo(0,0);
    await trigger.click();
    const drawer=page.getByRole('dialog',{name:'Arcade'});
    await expect(drawer).toBeVisible();
    expect((await drawer.boundingBox())!.y).toBeCloseTo(0,0);
    await expect(page.locator('body')).toHaveCSS('position','fixed');
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect.poll(scroll).toBeCloseTo(before,0);
    await expect(trigger).toBeFocused();
    expect((await header.boundingBox())!.y).toBeCloseTo(0,0);

    // Moving between dialogs must not briefly unlock the underlying page or lose position.
    await trigger.click();
    await drawer.getByRole('button',{name:'Statistics'}).click();
    await expect(page.getByRole('dialog',{name:'Statistics'})).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('position','fixed');
    await page.getByRole('button',{name:'Close statistics'}).click();
    await expect.poll(scroll).toBeCloseTo(before,0);

    // A drawer jump intentionally scrolls to its destination, below the header.
    await trigger.click();
    await drawer.getByRole('button',{name:'All Games',exact:true}).click();
    await drawer.getByRole('link',{name:'Browse game library'}).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/#all-games$/);
    const heading=page.locator('#all-games');
    await expect.poll(async()=>{const h=(await header.boundingBox())!,section=(await heading.boundingBox())!;return section.y>=h.y+h.height-1&&section.y<h.height+48;}).toBe(true);

    // The initial hash navigation and game-page drawer use the same layout.
    await page.goto('/#all-games');
    await expect.poll(async()=>{const h=(await header.boundingBox())!,section=(await heading.boundingBox())!;return section.y>=h.y+h.height-1&&section.y<h.height+48;}).toBe(true);
    await page.goto('/games/memory/');
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    expect(await scroll()).toBeGreaterThan(100);
    expect((await header.boundingBox())!.y).toBeCloseTo(0,0);
    const gameScroll=await scroll();
    await trigger.click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button',{name:'Close navigation'}).click();
    await expect.poll(scroll).toBeCloseTo(gameScroll,0);
  });
}
