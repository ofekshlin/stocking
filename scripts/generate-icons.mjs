// Generates PWA icons from an inline SVG (a house + box mark on the sage brand gradient).
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const mark = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
    <path d="M112 236 256 116l144 120"/>
    <path d="M146 222v160a18 18 0 0 0 18 18h184a18 18 0 0 0 18-18V222"/>
    <path d="M196 318h120v82H196z"/>
    <path d="M196 318l22-30h76l22 30"/>
    <path d="M256 288v30"/>
  </g>`;

function svg({ maskable }) {
  const radius = maskable ? 0 : 112;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1F7A5A"/><stop offset="1" stop-color="#155E45"/></linearGradient></defs>
    <rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
    ${mark(maskable ? 0.78 : 1)}
  </svg>`;
}

await mkdir("public/icons", { recursive: true });
const any = Buffer.from(svg({ maskable: false }));
const mask = Buffer.from(svg({ maskable: true }));
await sharp(any).resize(192, 192).png().toFile("public/icons/icon-192.png");
await sharp(any).resize(512, 512).png().toFile("public/icons/icon-512.png");
await sharp(any).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png");
await sharp(mask).resize(192, 192).png().toFile("public/icons/maskable-192.png");
await sharp(mask).resize(512, 512).png().toFile("public/icons/maskable-512.png");
await sharp(any).resize(64, 64).png().toFile("src/app/icon.png");
console.log("icons generated");
