// Rebuild the 16:9 eBook PDF from index.html, one PDF page per slide.
// Run this after changing index.html so the downloadable PDF matches the site.
//
// Needs Google Chrome installed, Node, and poppler (brew install poppler) for pdfunite.
//   mkdir -p /tmp/ebook && cd /tmp/ebook && npm i puppeteer-core
//   cp <repo>/tools/build-ebook.mjs . && node build-ebook.mjs <repo>/index.html .
//   pdfunite slide-*.pdf <repo>/The_Agency_AI_Edge_Report_eBook.pdf
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const [, , htmlPath, outDir] = process.argv;
const W = 1920, H = 1080; const S = 0.75;

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1.5 });
await page.emulateMediaType('screen');
await page.goto('file://' + path.resolve(htmlPath), { waitUntil: 'networkidle0', timeout: 120000 });
await page.evaluate(() => document.fonts.ready);

const total = await page.evaluate(() => document.querySelectorAll('.slide-section').length);

for (let i = 0; i < total; i++) {
  await page.evaluate((i, total) => {
    const pad = n => String(n).padStart(2, '0');
    updateSlideDOM(i);
    // Hide interactive-only chrome
    document.getElementById('cookie-consent-banner')?.remove();
    document.getElementById('mobile-nav-controls')?.remove();
    document.getElementById('slide-progress-bar')?.parentElement?.remove();
    // Replace header controls with "EBOOK EDITION  0i / 10"
    const ctrls = document.getElementById('slide-jump')?.parentElement
      || document.getElementById('ebook-header-badge')?.parentElement;
    if (ctrls) {
      ctrls.innerHTML = `<span id="ebook-header-badge" class="text-xs uppercase tracking-[3px] font-bold text-white/85">EBOOK EDITION</span>
        <span class="text-xs font-bold text-[#43D7FF] border border-[#43D7FF]/60 rounded-full px-3 py-1 tabular-nums">${pad(i + 1)} / ${pad(total)}</span>`;
    }
    // Footer: "PAGE 0i / 10 · Presented by Hacking Founders", no Cookies link
    document.getElementById('cookie-settings-trigger')?.previousElementSibling?.remove();
    document.getElementById('cookie-settings-trigger')?.remove();
    const left = document.querySelector('#deck-footer > div > div');
    if (left) {
      let tag = document.getElementById('ebook-page-tag');
      if (!tag) {
        tag = document.createElement('span');
        tag.id = 'ebook-page-tag';
        tag.className = 'font-bold uppercase tracking-[2px] text-[#43D7FF]';
        left.prepend(tag);
      }
      tag.textContent = `PAGE ${pad(i + 1)} / ${pad(total)}`;
    }
    // The email form can't work in a PDF: swap it for a clickable link to the assessment
    const gate = document.getElementById('slide10-email-gate');
    if (gate && !gate.dataset.ebook) {
      gate.dataset.ebook = '1';
      gate.innerHTML = `<span class="font-label-caps text-[11px] text-[#FFD700] uppercase tracking-wider block mb-2">Take the assessment online</span>
        <a href="https://aireport.hackingfounders.com/#assessment" class="block font-mono font-bold text-[15px] text-white underline underline-offset-4 whitespace-nowrap">aireport.hackingfounders.com/#assessment</a>`;
    }
    // eBook look: no curved slide dividers, header/footer span the full page width
    document.querySelectorAll('svg[viewBox="0 0 1440 60"]').forEach(el => el.style.display = 'none');
    document.querySelectorAll('header.deck-header > div, #deck-footer > div').forEach(el => el.style.maxWidth = 'none');
    // Finish entrance animations immediately
    document.querySelectorAll('.hf-fade-up').forEach(el => {
      el.style.animation = 'none'; el.style.opacity = '1'; el.style.transform = 'none';
    });
    window.scrollTo(0, 0);
  }, i, total);
  await new Promise(r => setTimeout(r, 900));
  // If a slide is taller than the page, shrink its content until the footer fits
  const zoom = await page.evaluate((H) => {
    const inner = document.querySelector('.slide-section.active-slide > div');
    let z = 1;
    while (document.documentElement.scrollHeight > H && z > 0.6) {
      z -= 0.02;
      inner.style.zoom = String(z);
    }
    return z;
  }, H);
  if (zoom < 1) console.log(`slide ${i + 1}: content scaled to ${Math.round(zoom * 100)}%`);
  await page.pdf({
    path: path.join(outDir, `slide-${String(i + 1).padStart(2, '0')}.pdf`),
    width: `${W*S}px`, height: `${H*S}px`, scale: S, printBackground: true, pageRanges: '1',
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  await page.screenshot({ path: path.join(outDir, `slide-${String(i + 1).padStart(2, '0')}.png`) });
}
await browser.close();
console.log('slides:', total);
