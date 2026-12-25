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
  return fetch('/assets/img/logo.png').then((res) => {
    if (!res.ok) throw new Error('logo');
    return res.blob();
  }).then((blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      logoData = reader.result;
      resolve(logoData);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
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
