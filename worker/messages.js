// WhatsApp Web also reports encryption notices, calls, reactions and edits as messages.
// Only these types are something a customer actually wrote or sent.
const TEXT = new Set(['chat','oversized','buttons_response','list_response','template_button_reply']);
const MEDIA = { image:'صورة',video:'فيديو',ptv:'فيديو',ptt:'رسالة صوتية',audio:'ملف صوتي',document:'ملف',sticker:'ستيكر',location:'موقع',
  vcard:'جهة اتصال',multi_vcard:'جهات اتصال',poll_creation:'تصويت',product:'منتج',order:'طلب شراء' };
// For other media the body holds raw data, not words.
const CAPTIONED = new Set(['image','video','document']);

export function readable(msg) {
  const body = String(msg.body || '').slice(0,8000);
  if (TEXT.has(msg.type)) return body.trim() ? { body,media:msg.type!=='chat' } : null;
  if (!Object.hasOwn(MEDIA,msg.type)) return null;
  const caption = CAPTIONED.has(msg.type) ? body.trim() : '';
  return { body:`[${MEDIA[msg.type]}]${caption && ' '+caption}`,media:true };
}
