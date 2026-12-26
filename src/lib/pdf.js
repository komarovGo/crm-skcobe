import pdfMake from 'pdfmake/build/pdfmake';
import KP from './proposal.js';

let fontsReady = null;
let logoData = null;

function loadFonts() {
  if (!fontsReady) {
    window.pdfMake = pdfMake;
    fontsReady = import('./vfs_fonts.js').then(() => pdfMake);
  }
  return fontsReady;
}

function loadLogo() {
  if (logoData) return Promise.resolve(logoData);
  return fetch('/assets/img/logo.svg').then((res) => {
    if (!res.ok) throw new Error('logo');
    return res.blob();
  }).then((blob) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 251;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      logoData = canvas.toDataURL('image/png');
      resolve(logoData);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('logo'));
    };
    image.src = url;
  })).catch(() => null);
}

export async function downloadProposalPdf(input) {
  await loadFonts();
  const logo = await loadLogo();
  const quote = KP.forPdf(KP.computeQuote(input), input.extraDiscount);
  const doc = KP.buildDoc(quote, { logo });
  pdfMake.createPdf(doc).download(KP.fileName(quote));
}

export { KP };
