import {expect,test} from '@playwright/test';

// A browser's larger default font scales every rem. Pages must reflow, not scroll sideways.
for(const [width,percent] of [[320,150],[320,200],[390,200],[768,200]])
  test(`text at ${percent}% reflows without horizontal scrolling at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:800});
    for(const path of ['/','/games/snake/','/games/rock-paper-scissors/','/games/word-tiles/','/games/chess/','/games/euchre/']){
      await page.goto(path);
      if(path!=='/')await expect(page.locator('#account-trigger')).toBeEnabled();
      await page.evaluate(percent=>document.documentElement.style.setProperty('font-size',percent+'%','important'),percent);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),path).toBeLessThanOrEqual(0);
      // Content must fit rather than be cut off by a clipping container.
      const clipped=await page.locator('.arc-score,.duel,.wt-scorebar,.wt-board,.wt-controls').evaluateAll(all=>
        all.filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>el.className));
      expect(clipped,path).toEqual([]);
      await expect(page.locator('footer.portfolio-footer')).toBeAttached();
    }
  });
