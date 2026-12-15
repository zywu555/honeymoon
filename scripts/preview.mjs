import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, normalize, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Serves dist/ like GitHub Pages does (page, font file and service worker).
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.webp':'image/webp'};
const port=Number(process.env.PORT || 3000);
const host=process.env.HOST || '127.0.0.1';
createServer(async(req,res)=>{
  let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname.endsWith('/')) pathname+='index.html';
  const file=resolve(dist,'.'+normalize(pathname));
  if(!file.startsWith(dist)){
    res.writeHead(404).end();
    return;
  }
  try {
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port,host,()=>console.log('Preview at http://'+host+':'+port));
