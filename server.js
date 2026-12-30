const http = require('http');
const fs = require('fs');
const path = require('path');
const root = process.cwd();
const port = 5173;
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
http.createServer((req,res)=>{
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(root, url === '/' ? '/index.html' : url);
  if(!p.startsWith(root)) { res.statusCode=403; return res.end('Forbidden'); }
  fs.readFile(p,(err,data)=>{
    if(err){ res.statusCode=404; return res.end('Not found'); }
    res.setHeader('Content-Type', mime[path.extname(p).toLowerCase()] || 'application/octet-stream');
    res.end(data);
  });
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port));
