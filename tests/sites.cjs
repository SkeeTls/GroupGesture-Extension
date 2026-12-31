const assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
const ctx={URL};
vm.runInNewContext(fs.readFileSync(__dirname+'/../GroupGesture/shared.js','utf8'),ctx);
const sites=ctx.parseSites('EXAMPLE.com\n\n*.dmain.com\r\nhttps://EXAMPLE.com/path\nпример.рф');
assert.equal(sites.length,3);
for(const host of ['example.com','a.dmain.com','deep.a.dmain.com',new URL('https://пример.рф').hostname])assert(ctx.matchesSite(host,sites));
for(const host of ['dmain.com','a.example.com','notdmain.com','dmain.com.fake'])assert(!ctx.matchesSite(host,sites));
for(const bad of ['*','a*b.com','http://','*.','not valid','*.foo..com'])assert.throws(()=>ctx.parseSites(bad));
console.log('Sites PASS');
