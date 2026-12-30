import {expect,type Page} from '@playwright/test';

// The themed confirmation that replaced window.confirm.
export const confirmation=(page:Page)=>page.locator('dialog.confirm-dialog[open]');
export async function answerConfirm(page:Page,accept:boolean,question?:string|RegExp){
  const dialog=confirmation(page);
  await expect(dialog).toBeVisible();
  if(question)await expect(dialog).toContainText(question);
  await dialog.locator(accept?'.confirm-accept':'.confirm-cancel').click();
  await expect(dialog).toHaveCount(0);
}
