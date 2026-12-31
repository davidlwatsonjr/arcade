import type {Page} from '@playwright/test';

/** The longest main-thread task, in ms, while the computer decides and answers on a CPU slowed four times.
 * Drawing the player's own move is not part of the decision, and on a busy machine it can take longer. */
export async function longestAnswerTask(page: Page, move: () => Promise<void>, answered: () => Promise<void>): Promise<number> {
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: 4});
  await page.evaluate(() => {
    const state = window as unknown as {tasks: PerformanceEntry[]; drawn: number};
    state.tasks = [];
    new PerformanceObserver(list => state.tasks.push(...list.getEntries())).observe({type: 'longtask'});
    // The first timer after the next frame starts once the player's move is on screen.
    document.addEventListener('click', () => requestAnimationFrame(() => setTimeout(() => {state.drawn = performance.now();})), {once: true, capture: true});
  });
  await move();
  await answered();
  return page.evaluate(() => {
    const {tasks, drawn} = window as unknown as {tasks: PerformanceEntry[]; drawn: number};
    if (!drawn) throw Error('The move was not drawn.');
    return Math.max(0, ...tasks.filter(task => task.startTime + task.duration > drawn).map(task => task.duration));
  });
}
