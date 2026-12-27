import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({headless:true,args:['--no-sandbox']});
const base='http://127.0.0.1:8765/?demo';
const errors=[];
async function testViewport(width,height=800,forcePhone=false) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<=900});
  page.on('pageerror',e=>errors.push(width+': '+e.message));
  if (forcePhone) await page.addInitScript(() => document.documentElement.classList.add('device-phone'));
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator('.shell').waitFor({timeout:25000});
  const isMobile=forcePhone || width<=900;
  if(isMobile) {
    assert.equal(await page.locator('.mobile-app-header').isVisible(),true,'Mobile app header at '+width);
    assert.equal(await page.locator('.tabbar').isVisible(),true,'Bottom navigation at '+width);
    await page.locator('.tabbar button').last().click();
    await page.locator('.drawer [role="dialog"]').waitFor({timeout:5000});
    const metrics=await page.evaluate(()=>({
      viewport:innerWidth,
      sheet:document.querySelector('.drawer>section').getBoundingClientRect().width,
      count:document.querySelectorAll('.mobile-menu-link').length,
      unique:[...new Set([...document.querySelectorAll('.mobile-menu-link')].map(e=>e.textContent.trim()))].length,
      scroll:document.documentElement.scrollWidth
    }));
    assert.ok(Math.abs(metrics.viewport-metrics.sheet)<=1.5,'Full width drawer at '+width+': '+JSON.stringify(metrics));
    assert.ok(metrics.count>=5 && metrics.count===metrics.unique,'No duplicated menu routes at '+width);
    assert.ok(metrics.scroll<=width+2,'No page overflow with drawer at '+width+': '+metrics.scroll);
    if(width===390) await page.screenshot({path:'/tmp/mobile-navigation.png'});
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.drawer').count(),0,'Escape closes mobile sheet');
    await page.locator('.tabbar button').last().click();
    await page.locator('.mobile-menu-link').filter({hasText:/الإعدادات|Settings/}).first().click();
    await page.locator('.main').waitFor();
    if(width===390) await page.screenshot({path:'/tmp/mobile-settings.png'});
  } else {
    assert.equal(await page.locator('.side').isVisible(),true,'Desktop sidebar');
    assert.equal(await page.locator('.mobile-app-header').isVisible(),false,'No mobile header on desktop');
  }
  const scroll=await page.evaluate(()=>document.documentElement.scrollWidth);
  assert.ok(scroll<=width+2,'No horizontal overflow at '+width+': '+scroll);
  await page.close();
}
try {
  for(const width of [320,360,390,430,768,844,1280]) await testViewport(width,800);
  await testViewport(980,800,true); // Android browser desktop-site mode with physical phone screen
  assert.deepEqual(errors,[],'No uncaught browser exceptions');
  console.log('Mobile responsive checks passed at 320, 360, 390, 430, 768, 844, 1280 pixels and forced phone mode');
} finally { await browser.close(); }
