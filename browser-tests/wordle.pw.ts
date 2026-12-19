import { expect, test } from '@playwright/test';

for(const [width,height] of [[360,640],[768,1024]]) {
  test('Wordle primary submit and existing Enter share validation and result at '+width,async({page})=>{
    await page.setViewportSize({width,height});
    await page.addInitScript(()=>localStorage.setItem('arcade:wordle:v1',JSON.stringify({
      answer:'APPLE',guesses:[],input:'',daily:null,wins:0,losses:0
    })));
    await page.goto('/games/wordle/');
    await page.waitForFunction(()=>!document.querySelector('[data-solo-game]')?.hasAttribute('inert'));
    const submit=page.getByRole('button',{name:'Submit guess',exact:true});
    const enter=page.locator('.word-keyboard').getByRole('button',{name:'Enter',exact:true});
    await expect(submit).toBeVisible();
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveCSS('cursor','not-allowed');
    await expect(enter).toBeEnabled();
    expect(await submit.evaluate(el=>{
      const keyboard=document.querySelector('.word-keyboard')!,message=document.querySelector('.arc-message')!,score=document.querySelector('.arc-score')!;
      return Boolean(keyboard.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)
        &&Boolean(message.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)
        &&Boolean(el.compareDocumentPosition(score)&Node.DOCUMENT_POSITION_FOLLOWING)
        &&el.getBoundingClientRect().height>=44;
    })).toBe(true);
    for(let i=0;i<4;i++)await page.locator('.word-keyboard').getByRole('button',{name:'Z',exact:true}).click();
    await expect(submit).toBeDisabled();
    await page.locator('.word-keyboard').getByRole('button',{name:'Z',exact:true}).click();
    await expect(submit).toBeDisabled();
    await enter.click();
    await expect(page.locator('.arc-message')).toContainText('Word not in the local dictionary');
    for(let i=0;i<5;i++)await page.locator('.word-keyboard').getByRole('button',{name:'Backspace'}).click();
    await page.keyboard.type('CRANE');
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.locator('.word-row').first().locator('.word-tile small')).toHaveCount(5);
    await expect(submit).toBeDisabled();
    await page.keyboard.type('APPLE');
    await expect(submit).toBeEnabled();
    await enter.click();
    await expect(page.locator('.round-finish[open]')).toContainText('You solved it!');
    await expect(submit).toHaveCount(0);
    await page.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
    await expect(page.getByRole('button',{name:'New word',exact:true})).toBeVisible();
    await expect(page.locator('.arc-score')).toContainText('Wins 1');
  });
}

test('Wordle tracks distinct random answers across menu restarts and reload',async({page})=>{
  const key='arcade:wordle:v1';
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({answer:'APPLE',guesses:[],input:'',daily:null,wins:4,losses:2}));
  },key);
  await page.goto('/games/wordle/');
  await page.waitForFunction(()=>!document.querySelector('[data-solo-game]')?.hasAttribute('inert'));
  const played=['APPLE'];
  for(let i=0;i<10;i++){
    if(i===5){
      await page.reload();
      await page.waitForFunction(()=>!document.querySelector('[data-solo-game]')?.hasAttribute('inert'));
    }
    await page.getByRole('button',{name:'Game menu'}).click();
    await page.locator('#game-options').getByRole('button',{name:'New word',exact:true}).click();
    await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).answer,key)).not.toBe(played.at(-1));
    const state=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
    expect(played).not.toContain(state.answer);
    played.push(state.answer);
    expect(state.seenAnswers).toEqual(played);
    expect([state.wins,state.losses]).toEqual([4,2]);
  }
});
