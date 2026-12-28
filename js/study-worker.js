// Japanese tokenization and example matching can take a full second on the main thread.
// Keep a single lazy local dictionary in a dedicated worker. No user text leaves the device.
'use strict';
self.window = self;
self.App = {
  loadScript: async file => {
    if (!/^data\/(?:mind|reading)\/[\w.-]+\.js$/.test(file)) throw new Error('Unknown dictionary file');
    importScripts('../'+file);
  }
};
importScripts('jp-text.js');
self.onmessage = async e => {
  const {id,lines,full,compact} = e.data;
  try {
    await JPText.ready(full);
    const rows=[];
    for (let i=0;i<lines.length;i++) {
      const words=JPText.tokenize(lines[i]);
      rows.push(compact ? words.filter(t=>!t.sym).map(({s,base,pos,zh})=>({s,base,pos,zh})) :
        words.map(({s,base,kana,bkana,zh,lv,sym,pos,known})=>({s,base,kana,bkana,zh,lv,sym,pos,known})));
      if (i%32===31) await new Promise(r=>setTimeout(r,0));
    }
    self.postMessage({id,rows});
  } catch(err) {
    self.postMessage({id,error:String(err?.message||err)});
  }
};