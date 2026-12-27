import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({headless:true,args:['--no-sandbox']});
const base='http://127.0.0.1:8765/?demo';
const errors=[];
async function testViewport(width,height=800,forcePhone=false) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<=900});
  page.on('pageerror',e=>errors.push(width+': '+e.message));
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator('.shell').waitFor({timeout:25000});
  // This emulates an Android browser requesting a desktop-width viewport after DOM creation.
  if (forcePhone) await page.evaluate(() => document.documentElement.classList.add('device-phone'));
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

  // Every view is rendered using synthetic demo data; no external API calls or sends.
  {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.on('pageerror',e=>errors.push('all-pages: '+e.message));
    await page.goto(base,{waitUntil:'networkidle'});
    await page.locator('.shell').waitFor();
    const sections=await page.evaluate(()=>visibleNav().map(([key])=>key));
    for(const section of sections) {
      await page.evaluate(async name=>{await go(name);},section);
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.ok(overflow<=2,'Page '+section+' overflows 390px by '+overflow);
    }
    await page.close();
  }
  // Login screen should not force owner users to type email and workspace.
  {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await page.goto('http://127.0.0.1:8766',{waitUntil:'networkidle'});
    await page.getByRole('button',{name:/عضو الفريق|Team member/}).click();
    assert.equal(await page.locator('.login-team').isVisible(),true);
    await page.getByRole('button',{name:/مالك النسخة|Installation owner/}).click();
    assert.equal(await page.locator('.login-team').isVisible(),false);
    await page.close();
  }
  // True server response (not demo) must explain why QR cannot pair before a worker exists.
  {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.on('pageerror',e=>errors.push('live-qr: '+e.message));
    await page.goto('http://127.0.0.1:8766',{waitUntil:'networkidle'});
    await page.locator('input[type="password"]').fill('test-password-123456');
    await page.getByRole('button',{name:/دخول|Sign in/}).first().click();
    await page.locator('.shell').waitFor({timeout:20000});
    await page.evaluate(async()=>{await go('settings',{section:'numbers'});});
    await page.getByRole('button',{name:/ربط رقم/}).first().click();
    await page.locator('.drawer .tile').filter({hasText:/QR غير رسمي/}).first().click();
    await page.locator('.qr-setup-help').waitFor({timeout:10000});
    assert.equal(await page.locator('.qr-setup-help a[href*="WHATSAPP.md"]').count(),1);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=2,'Actual QR setup overflows mobile screen');
    await page.screenshot({path:'/tmp/mobile-qr-diagnostics.png'});
    await page.close();
  }
  assert.deepEqual(errors,[],'No uncaught browser exceptions');
  console.log('Mobile responsive checks passed at 320, 360, 390, 430, 768, 844, 1280 pixels and forced phone mode');
} finally { await browser.close(); }
