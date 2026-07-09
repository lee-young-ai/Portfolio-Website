// scripts/generate-idp-samples.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = join(process.cwd(), 'public', 'idp-samples');
mkdirSync(OUT_DIR, { recursive: true });

const CLEAN_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin:0; width:640px; padding:48px; box-sizing:border-box; background:#ffffff; font-family: Arial, Helvetica, sans-serif; color:#1a1a1a; }
  h1 { font-size:22px; margin:0 0 4px; }
  .meta { font-size:13px; color:#444; margin:2px 0; }
  table { border-collapse:collapse; width:100%; margin-top:24px; font-size:13px; }
  th, td { border:1px solid #999; padding:8px 10px; text-align:left; }
  th { background:#f0f0f0; }
  .totals { margin-top:16px; font-size:13px; text-align:right; }
  .totals div { margin:4px 0; }
  .grand { font-weight:bold; font-size:15px; }
</style></head><body>
  <h1>Northwind Office Supplies</h1>
  <div class="meta">Invoice #: INV-8842</div>
  <div class="meta">Date: 2026-06-15</div>
  <table>
    <tr><th>Description</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr>
    <tr><td>Copy Paper (A4)</td><td>10</td><td>4.50</td><td>45.00</td></tr>
    <tr><td>Stapler Set</td><td>3</td><td>8.00</td><td>24.00</td></tr>
    <tr><td>Ink Cartridge</td><td>4</td><td>15.00</td><td>60.00</td></tr>
  </table>
  <div class="totals">
    <div>Subtotal: 129.00</div>
    <div>Tax: 7.74</div>
    <div class="grand">Grand Total: 136.74</div>
  </div>
</body></html>`;

const ANGLED_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin:0; width:800px; height:1000px; background:#c9c2b4; display:flex; align-items:center; justify-content:center; }
  .card { width:640px; padding:48px; box-sizing:border-box; background:#ffffff; font-family: Arial, Helvetica, sans-serif; color:#1a1a1a;
    transform: rotate(-5deg); box-shadow: 0 12px 30px rgba(0,0,0,0.35); }
  h1 { font-size:22px; margin:0 0 4px; }
  .meta { font-size:13px; color:#444; margin:2px 0; }
  table { border-collapse:collapse; width:100%; margin-top:24px; font-size:13px; }
  th, td { border:1px solid #999; padding:8px 10px; text-align:left; }
  th { background:#f0f0f0; }
  .totals { margin-top:16px; font-size:13px; text-align:right; }
  .totals div { margin:4px 0; }
  .grand { font-weight:bold; font-size:15px; }
</style></head><body>
  <div class="card">
    <h1>Harbor Freight Logistics</h1>
    <div class="meta">Delivery Order #: DO-3391</div>
    <div class="meta">Date: 2026-06-20</div>
    <table>
      <tr><th>Description</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr>
      <tr><td>Pallet - Steel Beams</td><td>2</td><td>250.00</td><td>500.00</td></tr>
      <tr><td>Pallet - Cement Bags</td><td>5</td><td>40.00</td><td>200.00</td></tr>
    </table>
    <div class="totals">
      <div>Subtotal: 700.00</div>
      <div>Tax: 42.00</div>
      <div class="grand">Grand Total: 742.00</div>
    </div>
  </div>
</body></html>`;

const MESSY_HTML = `<!doctype html><html><head><meta charset="utf-8">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap" rel="stylesheet">
  <style>
  body { margin:0; width:640px; padding:48px; box-sizing:border-box;
    background-color:#fdfaf1;
    background-image: repeating-linear-gradient(#fdfaf1 0px, #fdfaf1 30px, #cfd8e3 31px);
    font-family: 'Patrick Hand', cursive; color:#2b3a55; font-size:19px; }
  h1 { font-size:26px; margin:20px 0 10px; transform: rotate(-1deg); }
  .meta { margin:4px 0; transform: rotate(0.5deg); }
  .item { margin:18px 0 0; transform: rotate(-0.6deg); }
  .item:nth-child(odd) { transform: rotate(0.7deg); }
  .totals { margin-top:28px; }
  .totals div { margin:6px 0; }
  .grand { font-size:22px; }
</style></head><body>
  <h1>Sunrise Bakery Co. - Delivery Note</h1>
  <div class="meta">Note #: DN-1207</div>
  <div class="meta">Date: 2026-06-22</div>
  <div class="item">Sourdough Loaves x12 @ 3.50 = 42.00</div>
  <div class="item">Croissants (box) x6 @ 9.00 = 54.00</div>
  <div class="totals">
    <div>Subtotal: 96.00</div>
    <div>Tax: 5.76</div>
    <div class="grand">Grand Total: 101.76</div>
  </div>
</body></html>`;

const SAMPLES = [
  { file: 'sample-clean.jpg', html: CLEAN_HTML, viewport: { width: 640, height: 620 } },
  { file: 'sample-angled.jpg', html: ANGLED_HTML, viewport: { width: 800, height: 1000 } },
  { file: 'sample-messy.jpg', html: MESSY_HTML, viewport: { width: 640, height: 520 } },
];

const browser = await chromium.launch();
for (const sample of SAMPLES) {
  const page = await browser.newPage({ viewport: sample.viewport });
  await page.setContent(sample.html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const outPath = join(OUT_DIR, sample.file);
  await page.screenshot({ path: outPath, type: 'jpeg', quality: 92 });
  console.log(`Wrote ${outPath}`);
  await page.close();
}
await browser.close();
