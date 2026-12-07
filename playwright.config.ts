import {defineConfig} from '@playwright/test'

const deployedOrigin=process.env.OPTIMA_TEST_BASE_URL
export default defineConfig({
 testDir:'./tests',testMatch:'*.spec.ts',timeout:30_000,fullyParallel:true,workers:2,
 use:{baseURL:deployedOrigin??'http://localhost:3000',browserName:'chromium',headless:true,launchOptions:{executablePath:process.env.CHROMIUM_PATH}},
 webServer:deployedOrigin?undefined:{command:'npm run preview',url:'http://localhost:3000',reuseExistingServer:!process.env.CI},
})
