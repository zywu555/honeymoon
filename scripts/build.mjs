import {cp, mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

// Builds dist/: index.html (page shell, styles and code only), the font as its own cacheable file, and sw.js
// (keeps the page and font on the phone so it opens offline).
// All trip data (itinerary, names, flights, photos, Drive links) is loaded from Google Drive after sign-in.
const root=fileURLToPath(new URL('../',import.meta.url));
const text=path=>readFile(resolve(root,path),'utf8');
const hash=data=>createHash('sha256').update(data).digest('hex').slice(0,10);

const template=await text('src/index.html');
const css=Object.fromEntries(await Promise.all([
  ['BASE','src/base.css'],['STYLE','src/guide.css'],['PNM_STYLE','src/pnm.css'],['TODAY_STYLE','src/today.css'],['TIPS_STYLE','src/tips.css']
].map(async([token,file])=>[token,await text(file)])));
// Made by scripts/subset-font.py from assets/fonts/Huninn-Regular.ttf.
const font=await readFile(resolve(root,'assets/fonts/Huninn-subset.woff2'));
const fontUrl='fonts/huninn-'+hash(font)+'.woff2';
const scripts=[
  await text('src/config.js'),
  await text('src/google-drive.js'),
  await text('src/offline.js'),
  'function startTrip(trip){\n'+await text('src/products.js')+'\n'+await text('src/dish-photos.js')+'\n'+await text('src/today.js')+'\n'+await text('src/app.js')+'\n'+await text('src/tips.js')+'\n}',
  await text('src/loader.js'),
].join('\n');
const [weddingMarkup,fontLicense,tipsMarkup]=await Promise.all(['src/wedding.svg','assets/fonts/OFL.txt','src/tips.html'].map(text));
const fontLicenseComment='<!--\n'+fontLicense.replaceAll('--','—')+'\n-->';
const html=template
  .replace('<!-- WEDDING -->',()=>weddingMarkup)
  .replace('<!-- TIPS -->',()=>tipsMarkup)
  .replace('<!-- /*FONT_LICENSE*/ -->',()=>fontLicenseComment)
  .replace(/\/\*(BASE|STYLE|PNM_STYLE|TODAY_STYLE|TIPS_STYLE)\*\//g,(_,token)=>css[token])
  .replaceAll('/*FONT_URL*/',()=>fontUrl)
  .replace('/*SCRIPT*/',()=>scripts.replaceAll('<\/script','<\\/script'));
if(html.includes('<!-- TIPS -->') || html.includes('/*FONT_URL*/') || html.includes('/*SCRIPT*/')) throw new Error('A build placeholder was not replaced.');

const version=hash(html+fontUrl);
const serviceWorker=(await text('src/sw.js'))
  .replace('/*VERSION*/',()=>version)
  .replace('/*FONT_URL*/',()=>fontUrl);

const dist=resolve(root,'dist');
await rm(dist,{recursive:true,force:true});
await mkdir(resolve(dist,'fonts'),{recursive:true});
const put=async(path,data)=>{
  const destination=resolve(dist,path);
  await writeFile(destination+'.tmp',data);
  await rename(destination+'.tmp',destination);
};
await put('index.html',html);
await put(fontUrl,font);
await put('sw.js',serviceWorker);
// Dish photos (Wikimedia Commons, credits listed in src/dish-photos.js) are plain files next to index.html.
await cp(resolve(root,'assets/dishes'),resolve(dist,'dishes'),{recursive:true});
console.log('Built dist/ (index.html '+html.length+' bytes, '+fontUrl+' '+font.length+' bytes, sw.js). No trip data; it loads from Google Drive after sign-in.');
