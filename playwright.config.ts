import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'./tests',testMatch:'*.spec.ts',timeout:30_000,fullyParallel:true,workers:2,
 use:{baseURL:'http://localhost:3000',browserName:'chromium',headless:true,launchOptions:{executablePath:process.env.CHROMIUM_PATH}},
 webServer:{command:'npm run preview',url:'http://localhost:3000',reuseExistingServer:!process.env.CI},
})
