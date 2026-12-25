import {readdir,readFile} from 'node:fs/promises';
import {join,relative,sep} from 'node:path';
import {inflateSync} from 'node:zlib';
import {Resvg} from '@resvg/resvg-js';
const dist=new URL('../dist/',import.meta.url).pathname;
async function walk(dir){const entries=await readdir(dir,{withFileTypes:true});const files=[];for(const e of entries){const p=join(dir,e.name);files.push(...(e.isDirectory()?await walk(p):[p]))}return files}
const files=await walk(dist);
const sw=(await readFile(join(dist,'sw.js'))).toString();
const manifest=JSON.parse(await readFile(join(dist,'manifest.json'),'utf8'));
const must=files.filter(f=>!f.endsWith('/sw.js')&&!f.endsWith('/CNAME')).map(f=>'/'+relative(dist,f).split(sep).join('/'));
for(const path of ['/',...must])if(!sw.includes(JSON.stringify(path)))throw Error('Missing from offline precache: '+path);
for(const icon of ['/icon-192.png','/icon-512.png','/apple-touch-icon.png','/notification-badge.png'])if(!must.includes(icon))throw Error('Missing generated icon '+icon);
// Check the notification asset is a 96×96 transparent monochrome PNG,
// not an opaque launcher square which Android would mask into a block.
const badge=await readFile(join(dist,'notification-badge.png'));
if(badge.readUInt32BE(16)!==96||badge.readUInt32BE(20)!==96||badge[24]!==8||badge[25]!==6)throw Error('Invalid notification badge dimensions or alpha channel');
const idat=[];for(let i=8;i<badge.length;){const n=badge.readUInt32BE(i);if(badge.toString('ascii',i+4,i+8)==='IDAT')idat.push(badge.subarray(i+8,i+8+n));i+=n+12;}
const pixels=inflateSync(Buffer.concat(idat));let transparent=0,opaque=0;
for(let y=0;y<96;y++)for(let x=0;x<96;x++){const p=y*(96*4+1)+1+x*4;if(pixels[p+3]===0)transparent++;if(pixels[p+3]===255)opaque++;if(pixels[p+3]&&!(pixels[p]===255&&pixels[p+1]===255&&pixels[p+2]===255))throw Error('Badge must be monochrome white');}
if(!transparent||!opaque)throw Error('Badge needs both silhouette and transparent background');
if(!manifest.icons.some(i=>i.sizes==='192x192')||!manifest.icons.some(i=>i.sizes==='512x512'))throw Error('PWA installation icons missing');
const source=(await readFile(join(dist,'index.html'),'utf8'));if(!source.includes('manifest.json'))throw Error('Manifest link missing');
console.log('Offline verification passed: '+must.length+' built resources, complete precache, and installable icons.');

const catalog=JSON.parse(await readFile(new URL('../src/game-catalog.json',import.meta.url),'utf8'));
const sitemap=await readFile(join(dist,'sitemap.xml'),'utf8');
const home=await readFile(join(dist,'index.html'),'utf8');
const imagePath='/og-image.png';
const imageUrl='https://arcade.davidlwatsonjr.com'+imagePath;
const social=await readFile(join(dist,imagePath.slice(1)));
const icon=await readFile(join(dist,'icon.svg'));
const rendered=new Resvg(icon,{fitTo:{mode:'width',value:512}}).render().asPng();
if(!social.equals(rendered)||social.readUInt32BE(16)!==512||social.readUInt32BE(20)!==512)throw Error('Social preview must match the canonical SVG artwork at 512×512');
function verifySocial(html,path){
 for(const meta of ['<meta property="og:image" content="'+imageUrl+'">','<meta property="og:image:type" content="image/png">','<meta property="og:image:width" content="512">','<meta property="og:image:height" content="512">','<meta property="og:image:alt" content="Arcade logo">']){
  if(!html.includes(meta))throw Error('Missing social preview metadata: '+path+' '+meta);
 }
}
verifySocial(home,'/');
for(const game of catalog){
 const url='/games/'+game.slug+'/';
 const html=await readFile(join(dist,url.slice(1),'index.html'),'utf8');
 verifySocial(html,url);
 if(!html.includes('rel="canonical" href="https://arcade.davidlwatsonjr.com'+url+'"')||!html.includes('<h1>Play '+game.name+'</h1>'))throw Error('Missing canonical or heading: '+url);
 if(!sitemap.includes('<loc>https://arcade.davidlwatsonjr.com'+url+'</loc>')||!home.includes('href="'+url+'"'))throw Error('Missing discovery link: '+url);
 if(!sw.includes(JSON.stringify(url+'index.html')))throw Error('Missing cached route '+url);
}
const privacy=await readFile(join(dist,'privacy/index.html'),'utf8');
if(!privacy.includes('rel="canonical" href="https://arcade.davidlwatsonjr.com/privacy/"')||!privacy.includes('<h1>Privacy Policy</h1>'))throw Error('Missing privacy policy heading or canonical');
if(!sitemap.includes('<loc>https://arcade.davidlwatsonjr.com/privacy/</loc>')||!home.includes('href="/privacy/"')||!sw.includes(JSON.stringify('/privacy/index.html')))throw Error('Missing discoverable/offline privacy policy');
console.log('SEO/deep link verification passed: '+catalog.length+' games, standardized social previews and privacy policy.');
