import {defineConfig,devices} from '@playwright/test';

const engine=process.env.ARCADE_BROWSER||'chromium';
if(!['chromium','firefox','webkit'].includes(engine))throw Error('Unknown ARCADE_BROWSER');
const device=engine==='firefox'?devices['Desktop Firefox']:engine==='webkit'?devices['Desktop Safari']:devices['Desktop Chrome'];
export default defineConfig({
 testDir:'./browser-tests',testMatch:'**/*.pw.ts',timeout:60000,workers:2,retries:0,
 reporter:process.env.ARCADE_REPORT_DIR?[
  ['list'],['json',{outputFile:process.env.ARCADE_REPORT_DIR+'/playwright.json'}],
  ['html',{outputFolder:process.env.ARCADE_REPORT_DIR+'/html',open:'never'}]
 ]:'list',
 use:{...device,baseURL:'http://127.0.0.1:4173',headless:true,trace:'retain-on-failure',screenshot:'only-on-failure',
 ...(process.env.ARCADE_CHROMIUM_PATH&&engine==='chromium'?{launchOptions:{executablePath:process.env.ARCADE_CHROMIUM_PATH,args:['--no-sandbox']}}:{})},
 webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI,timeout:30000}
});
