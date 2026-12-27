// Name and small photo of the person who wrote. Read only for people who already messaged this number.
const HOST = /(^|\.)whatsapp\.net$/;

// Order: saved on the phone, business or public WhatsApp name, then username.
export function personName(c = {}) {
  const saved = c.isMyContact && c.name;
  const name = [saved,c.verifiedName,c.pushname,c.username && '@'+String(c.username).replace(/^@/,'')].find(v => typeof v==='string' && v.trim());
  return { name:(name || '').trim().slice(0,80),saved:!!saved };
}

export async function photoBytes(url,get=fetch) {
  const link = URL.canParse(url || '') && new URL(url);
  if (!link || link.protocol!=='https:' || !HOST.test(link.hostname)) return null;
  const res = await get(link,{ redirect:'error',signal:AbortSignal.timeout(8000) });
  if (!res.ok || !/^image\/(jpeg|png|webp)/.test(res.headers.get('content-type') || '')) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  return bytes.length<=2*1024*1024 ? bytes : null;
}

// Runs inside the WhatsApp Web page, which already has an image decoder.
/* c8 ignore start */
const contactIn = id => {
  const c = window.require('WAWebCollections').Contact.get(id);
  return c ? { name:c.name,pushname:c.pushname,verifiedName:c.verifiedName,username:c.username } : {};
};
const shrink = async base64 => {
  const bytes = Uint8Array.from(atob(base64),c => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes]));
  const canvas = new OffscreenCanvas(96,96), side = Math.min(image.width,image.height);
  canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,96,96);
  const out = new Uint8Array(await (await canvas.convertToBlob({ type:'image/jpeg',quality:.75 })).arrayBuffer());
  return btoa(String.fromCharCode(...out));
};
/* c8 ignore stop */

export async function lookup(client,message) {
  const jid = message.from;
  const [contact,raw] = await Promise.all([message.getContact().catch(()=>({})),client.pupPage.evaluate(contactIn,jid).catch(()=>({}))]);
  const person = personName({ ...raw,...Object.fromEntries(Object.entries(contact || {}).filter(([,v]) => v)) });
  let photo = '';
  try {
    const bytes = await photoBytes(await client.getProfilePicUrl(jid));
    if (bytes) photo = 'data:image/jpeg;base64,'+await client.pupPage.evaluate(shrink,bytes.toString('base64'));
  } catch { /* Hidden or unavailable photos are normal. */ }
  return { ...person,photo };
}
