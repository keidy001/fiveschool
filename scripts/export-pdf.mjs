// Exporte la maquette HTML (dossier maquette/) en PDF.
//
// Usage :
//   npm run pdf                 -> toutes les pages + PDF fusionné
//   npm run pdf -- index votes  -> seulement certaines pages (pas de fusion)
//
// Variables d'environnement :
//   CHROME_PATH  chemin vers Chrome/Edge si la détection automatique échoue

import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
} from 'pdf-lib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAQUETTE = path.join(ROOT, 'maquette');
const OUT_DIR = path.join(MAQUETTE, 'pdf');
const MERGED = path.join(MAQUETTE, 'FIVE_SCHOOL_Maquette_2026.pdf');

const PAGE_WIDTH = 1440; // largeur desktop de la maquette (px)
const MAX_PAGE_PX = 19_200; // 200 pouces à 96 dpi, limite d'une page PDF
const JPEG_QUALITY = 82; // compression des images rastérisées par Chrome
const MIN_IMAGE_BYTES = 20_000; // en dessous, on laisse l'image telle quelle
const MIN_JPEG_BYTES = 150_000; // JPEG d'origine réencodés au-delà de ce poids

// Ordre et nom des PDF générés
const PAGES = [
  { html: 'index.html', pdf: '01_Accueil.pdf' },
  { html: 'votes.html', pdf: '02_Votes_Categories.pdf' },
  { html: 'classement.html', pdf: '03_Classement_Timeline.pdf' },
  { html: 'nomine.html', pdf: '04_Profil_Candidat_VS.pdf' },
  { html: 'guide.html', pdf: '05_Guide_FAQ.pdf' },
];

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function findBrowser() {
  const found = BROWSER_CANDIDATES.find((p) => existsSync(p));
  if (!found) {
    throw new Error('Chrome/Edge introuvable. Définis CHROME_PATH vers l’exécutable.');
  }
  return found;
}

// Fait défiler la page pour déclencher les IntersectionObserver,
// puis force l'état final de toutes les animations.
async function settlePage(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.6));
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });

  await page.evaluate(async () => {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
    document.querySelectorAll('.tl-item').forEach((el) => el.classList.add('tl-visible'));
    document.querySelectorAll('.bar-waiting').forEach((el) => el.classList.remove('bar-waiting'));

    // Compteurs : valeur finale directement
    document.querySelectorAll('[data-count-to]').forEach((el) => {
      el.textContent = `${Number(el.dataset.countTo) || 0}${el.dataset.suffix || ''}`;
    });

    // Éléments flottants / temporaires inutiles dans un PDF
    document
      .querySelectorAll('.live-feed, .toast, .scroll-progress, .cursor-glow')
      .forEach((el) => (el.style.display = 'none'));

    await document.fonts.ready;
    // decode() plutôt que onload : certaines images restent complete=false
    // alors qu'elles sont déjà chargées, et onload ne se déclencherait jamais.
    const timeout = new Promise((r) => setTimeout(r, 8000));
    await Promise.race([
      Promise.allSettled([...document.images].map((img) => img.decode())),
      timeout,
    ]);
  });

  // Laisse les transitions CSS restantes se terminer
  await new Promise((r) => setTimeout(r, 1500));
}

async function exportPage(browser, { html, pdf }) {
  const page = await browser.newPage();
  await page.setViewport({ width: PAGE_WIDTH, height: 900, deviceScaleFactor: 1 });
  // État de vote propre à chaque export
  await page.evaluateOnNewDocument(() => {
    try { localStorage.clear(); } catch {}
  });

  const url = pathToFileURL(path.join(MAQUETTE, html)).href;
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 60_000 });
  await settlePage(page);

  // Une page HTML = une seule page PDF, à la taille réelle du contenu.
  // Rendu "écran" (et non @media print) pour coller au site tel qu'affiché.
  await page.emulateMediaType('screen');
  const height = await page.evaluate(() =>
    Math.ceil(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight))
  );
  // Limite PDF : 200 pouces (19 200 px) par côté → on réduit si nécessaire.
  const scale = Math.min(1, MAX_PAGE_PX / height);

  const outPath = path.join(OUT_DIR, pdf);
  await page.pdf({
    path: outPath,
    printBackground: true,
    width: `${Math.round(PAGE_WIDTH * scale)}px`,
    height: `${Math.ceil(height * scale) + 1}px`,
    scale,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    pageRanges: '1',
  });
  await page.close();
  return outPath;
}

// Remplace chaque référence PDFRef présente dans `obj` selon `remap` (récursif).
function remapRefs(obj, remap, seen = new Set()) {
  if (!obj || seen.has(obj)) return;
  seen.add(obj);
  if (obj instanceof PDFDict || obj instanceof PDFStream) {
    const dict = obj instanceof PDFStream ? obj.dict : obj;
    for (const [key, value] of dict.entries()) {
      if (value instanceof PDFRef) {
        const to = remap.get(value.tag);
        if (to) dict.set(key, to);
      } else {
        remapRefs(value, remap, seen);
      }
    }
  } else if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const value = obj.get(i);
      if (value instanceof PDFRef) {
        const to = remap.get(value.tag);
        if (to) obj.set(i, to);
      } else {
        remapRefs(value, remap, seen);
      }
    }
  }
}

// Les mêmes photos sont présentes dans plusieurs pages HTML : après la fusion,
// chaque PDF source apporte sa propre copie. On ne garde qu'un exemplaire de
// chaque flux d'image identique (même dictionnaire + mêmes octets).
function dedupeStreams(doc) {
  const { context } = doc;
  const canonical = new Map(); // hash -> PDFRef
  const remap = new Map(); // tag de la ref doublon -> PDFRef canonique

  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.get(PDFName.of('Subtype'));
    if (subtype !== PDFName.of('Image')) continue;
    // On n'utilise pas dict.toString() : les numéros de référence (ICC, SMask)
    // diffèrent d'un PDF source à l'autre pour une même image.
    const h = createHash('sha1');
    for (const key of ['Width', 'Height', 'BitsPerComponent', 'Filter']) {
      h.update(`${key}=${obj.dict.get(PDFName.of(key))};`);
    }
    const smask = obj.dict.lookup(PDFName.of('SMask'));
    if (smask instanceof PDFRawStream) h.update('smask:').update(smask.contents);
    h.update(obj.contents);
    const hash = h.digest('hex');
    const keep = canonical.get(hash);
    if (keep) remap.set(ref.tag, keep);
    else canonical.set(hash, ref);
  }
  if (!remap.size) return 0;

  for (const [, obj] of context.enumerateIndirectObjects()) remapRefs(obj, remap);
  for (const [tag] of remap) {
    const [num, gen] = tag.split(' ').map(Number);
    context.delete(PDFRef.of(num, gen));
  }
  return remap.size;
}

// Chrome rastérise les effets CSS (flous, ombres, filtres) en grandes images
// sans perte (FlateDecode). On les réencode en JPEG : c'est l'essentiel du poids.
// Les masques de transparence (SMask, en niveaux de gris) restent sans perte.
async function compressImages(file) {
  const doc = await PDFDocument.load(await readFile(file));
  const before = (await stat(file)).size;
  let converted = 0;

  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const { dict } = obj;
    if (dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;

    // JPEG d'origine trop lourds (photos des assets) : simple réencodage
    if (dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode')) {
      if (obj.contents.length < MIN_JPEG_BYTES) continue;
      const meta = await sharp(obj.contents).metadata();
      if (meta.channels !== 3) continue;
      const jpeg = await sharp(obj.contents)
        .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
        .toBuffer();
      if (jpeg.length >= obj.contents.length) continue;
      obj.contents = jpeg;
      dict.set(PDFName.of('Length'), PDFNumber.of(jpeg.length));
      converted++;
      continue;
    }

    if (dict.get(PDFName.of('Filter')) !== PDFName.of('FlateDecode')) continue;
    if (dict.get(PDFName.of('ColorSpace')) !== PDFName.of('DeviceRGB')) continue;
    if (dict.has(PDFName.of('DecodeParms'))) continue; // prédicteur : on ne touche pas
    if (dict.lookup(PDFName.of('BitsPerComponent'))?.asNumber() !== 8) continue;
    if (obj.contents.length < MIN_IMAGE_BYTES) continue;

    const width = dict.lookup(PDFName.of('Width')).asNumber();
    const height = dict.lookup(PDFName.of('Height')).asNumber();
    const raw = inflateSync(obj.contents);
    if (raw.length !== width * height * 3) continue;

    const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
    if (jpeg.length >= obj.contents.length) continue;

    obj.contents = jpeg;
    dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
    dict.set(PDFName.of('Length'), PDFNumber.of(jpeg.length));
    converted++;
  }

  dedupeStreams(doc);
  await writeFile(file, await doc.save({ useObjectStreams: true }));
  const after = (await stat(file)).size;
  return { converted, before, after };
}

const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);

async function mergePdfs(files, target) {
  const merged = await PDFDocument.create();
  merged.setTitle('FIVE SCHOOL – Maquette 2026');
  for (const file of files) {
    const src = await PDFDocument.load(await readFile(file));
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }
  const removed = dedupeStreams(merged);
  await writeFile(target, await merged.save({ useObjectStreams: true }));
  return { pages: merged.getPageCount(), removed };
}

async function main() {
  const filters = process.argv.slice(2).map((a) => a.replace(/\.html$/, ''));
  const selected = filters.length
    ? PAGES.filter((p) => filters.includes(p.html.replace(/\.html$/, '')))
    : PAGES;
  if (!selected.length) {
    throw new Error(`Aucune page ne correspond à : ${filters.join(', ')}`);
  }

  await mkdir(OUT_DIR, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    args: ['--allow-file-access-from-files'],
  });

  const outputs = [];
  try {
    for (const entry of selected) {
      const t0 = Date.now();
      const out = await exportPage(browser, entry);
      const { before, after } = await compressImages(out);
      outputs.push(out);
      console.log(
        `✓ ${entry.html} → pdf/${entry.pdf} (${mb(before)} → ${mb(after)} Mo, ${((Date.now() - t0) / 1000).toFixed(1)} s)`
      );
    }
  } finally {
    await browser.close();
  }

  if (!filters.length) {
    const { pages, removed } = await mergePdfs(outputs, MERGED);
    const size = mb((await stat(MERGED)).size);
    console.log(
      `✓ Fusion → ${path.basename(MERGED)} (${pages} pages, ${size} Mo, ${removed} images en double retirées)`
    );
  }
}

main().catch((err) => {
  console.error('✗', err.message);
  process.exit(1);
});
