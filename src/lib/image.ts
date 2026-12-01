import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Lets the person pick a ticket photo and returns it as small base64 JPEG (web) or the picker's base64 (phones). */
export async function pickTicketImage(): Promise<{ data: string; mime: string } | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.6 });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const src = a.uri.startsWith('data:') || a.uri.startsWith('blob:') || a.uri.startsWith('http') ? a.uri : `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}`;
    const small = await shrink(src, 1600).catch(() => null);
    if (small) return small;
  }
  if (a.base64) return { data: a.base64, mime: a.mimeType ?? 'image/jpeg' };
  const m = /^data:(.*?);base64,(.*)$/.exec(a.uri);
  return m ? { data: m[2], mime: m[1] } : null;
}

function shrink(src: string, max: number): Promise<{ data: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', 0.72);
      resolve({ data: url.split(',')[1], mime: 'image/jpeg' });
    };
    img.onerror = reject;
    img.src = src;
  });
}
