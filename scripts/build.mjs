import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

// Builds dist/index.html: the page shell, styles, font and code only.
// All trip data (itinerary, names, flights, photos, Drive links) is loaded from Google Drive after sign-in.
const root=fileURLToPath(new URL('../',import.meta.url));
const text=path=>readFile(resolve(root,path),'utf8');

const template=await text('src/index.html');
const css=Object.fromEntries(await Promise.all([
  ['BASE','src/base.css'],['STYLE','src/guide.css'],['PNM_STYLE','src/pnm.css']
].map(async([token,file])=>[token,await text(file)])));
const font=(await readFile(resolve(root,'assets/fonts/Huninn-Regular.ttf'))).toString('base64');
const scripts=[
  await text('src/config.js'),
  await text('src/google-drive.js'),
  'function startTrip(trip){\nconst siteFeatures = {"live":false,"publicSite":false};\n'+await text('src/products.js')+'\n'+await text('src/app.js')+'\n}',
  await text('src/loader.js'),
].join('\n');
const [weddingMarkup,fontLicense]=await Promise.all(['src/wedding.svg','assets/fonts/OFL.txt'].map(text));
const fontLicenseComment='<!--\n'+fontLicense.replaceAll('--','—')+'\n-->';
const html=template
  .replace('<!-- WEDDING -->',()=>weddingMarkup)
  .replace('<!-- /*FONT_LICENSE*/ -->',()=>fontLicenseComment)
  .replace(/\/\*(BASE|STYLE|PNM_STYLE)\*\//g,(_,token)=>css[token])
  .replace('/*FONT_DATA*/',()=>font)
  .replace('/*SCRIPT*/',()=>scripts.replaceAll('<\/script','<\\/script'));
await mkdir(resolve(root,'dist'),{recursive:true});
const destination=resolve(root,'dist/index.html');
await writeFile(destination+'.tmp',html);
await rename(destination+'.tmp',destination);
console.log('Built dist/index.html (no trip data; loads from Google Drive after sign-in).');
