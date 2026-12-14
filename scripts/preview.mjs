import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const page=await readFile(new URL('../dist/index.html',import.meta.url));
const port=Number(process.env.PORT || 3000);
const host=process.env.HOST || '127.0.0.1';
createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(!['/', '/index.html'].includes(pathname)){
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':page.length,'Cache-Control':'no-store'});
  res.end(req.method==='HEAD'?undefined:page);
}).listen(port,host,()=>console.log('Preview at http://'+host+':'+port));
