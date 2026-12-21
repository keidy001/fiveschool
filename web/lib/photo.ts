import { sb } from './admin';

const blob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Image illisible'))), type, q));

async function open(file: File): Promise<ImageBitmap> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`« ${file.name} » n'est pas une image lisible. Utilisez un JPEG, un PNG ou un WebP.`);
  }
  if (Math.min(img.width, img.height) < 480) throw new Error(`« ${file.name} » est trop petite : il faut au moins 480 pixels de côté.`);
  return img;
}

/**
 * Prépare la photo dans le navigateur (2 tailles et une image de partage), puis l'envoie.
 * Deux fichiers (un duo) sont réunis côte à côte dans une seule image, dans l'ordre donné.
 * Redessiner l'image retire aussi les données cachées, comme le lieu de la prise de vue.
 */
export async function uploadPhoto(...people: File[]): Promise<string> {
  const imgs = await Promise.all(people.map(open));
  const square = (size: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0a0a0c';
    g.fillRect(0, 0, size, size);
    const gap = imgs.length > 1 ? Math.round(size / 160) : 0; // fin trait entre les deux portraits
    const w = (size - gap) / imgs.length;
    imgs.forEach((img, i) => {
      const sw = Math.min(img.width, (img.height * w) / size);
      const sh = (sw * size) / w;
      // le visage est en général au centre et dans le haut
      g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.15, sw, sh, i * (w + gap), 0, w, size);
    });
    return c;
  };
  const webp = async (size: number) => {
    const c = square(size);
    const b = await blob(c, 'image/webp', 0.82);
    // Safari ne sait pas écrire du WebP : on envoie un JPEG, que les navigateurs lisent aussi bien
    return b.type === 'image/webp' ? b : blob(c, 'image/jpeg', 0.85);
  };
  const og = document.createElement('canvas');
  og.width = 1200;
  og.height = 630;
  const g = og.getContext('2d')!;
  const font = getComputedStyle(document.documentElement).getPropertyValue('--police-titre') || 'sans-serif';
  g.fillStyle = '#0a0a0c';
  g.fillRect(0, 0, 1200, 630);
  g.drawImage(square(960), 570, 0, 630, 630);
  g.fillStyle = '#e9be42';
  g.font = `800 64px ${font}`;
  g.fillText('FIVE SCHOOL', 60, 300);
  g.fillStyle = '#f6f4ee';
  g.font = `600 38px ${font}`;
  g.fillText(imgs.length > 1 ? 'Votez pour ce duo' : 'Votez pour ce talent', 60, 360);

  const base = crypto.randomUUID();
  const files: [string, Blob][] = [
    [`${base}-480.webp`, await webp(480)],
    [`${base}-960.webp`, await webp(960)],
    [`${base}-og.jpg`, await blob(og, 'image/jpeg', 0.85)]
  ];
  const bucket = sb().storage.from('photos');
  const sent = await Promise.all(files.map(([name, b]) => bucket.upload(name, b, { contentType: b.type, cacheControl: '31536000' })));
  if (sent.some((r) => r.error)) {
    await bucket.remove(files.map(([name]) => name));
    throw new Error("L'envoi de la photo a échoué. Réessayez.");
  }
  return bucket.getPublicUrl(`${base}-960.webp`).data.publicUrl;
}

export async function removePhoto(url: string | null) {
  const base = url?.match(/\/photos\/([0-9a-f-]{36})-960\.webp$/)?.[1];
  if (base) await sb().storage.from('photos').remove([`${base}-480.webp`, `${base}-960.webp`, `${base}-og.jpg`]);
}
