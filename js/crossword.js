/* 日語填字。只讀分級詞庫；局面只存題目、座標和作答，不複製教材。 */
(function () {
  'use strict';
  const C=window.KanaChain;
  function build(lv,lex,learn,known) {
    const {by,target}=C.build(lv,lex,learn,known,'crossword');
    const goal=({zero:3,n5:4,n4:5,n3:5,n2:6,n1:6})[lv]||3;
    const size=goal<5?5:6;
    for(const [key,w] of by) {
      const clue=w.zh.replace(/「[^」]+」/g,'').split(/[、，,]/)[0].trim();
      if(key.length>size || !clue || !/[㐀-鿿]/.test(clue) || clue.length>10)by.delete(key);
      else w.zh=clue;
    }
    return {lv,by,goal,size,target,known:known||0};
  }
  // 組題時可向上、向左擴張，完成後再移到原點。步距大於所有可能座標差。
  const stride=32;
  function layout(entries,size) {
    const grid=new Map(),starts=new Set(),free=[];
    let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;
    for(const [i,e] of entries.entries()) {
      const {x,y,down,key}=e,start=y*stride+x,step=down?stride:1,side=down?1:stride;
      top=Math.min(top,y);bottom=Math.max(bottom,y+(down?key.length-1:0));
      left=Math.min(left,x);right=Math.max(right,x+(down?0:key.length-1));
      if(bottom-top>=size || right-left>=size || starts.has(start) ||
        grid.has(start-step) || grid.has(start+step*key.length))return null;
      starts.add(start);
      let joins=0;free.push(0);
      for(let j=0;j<key.length;j++){
        const pos=start+j*step,old=grid.get(pos);
        if(old){
          if(old.char!==key[j] || old.down===down || old.cross || --free[old.id]<1)return null;
          old.cross=true; joins++;
        }else{
          if(grid.has(pos-side)||grid.has(pos+side))return null;
          free[i]++;
          grid.set(pos,{id:i,down,char:key[j],x:x+(down?0:j),y:y+(down?j:0)});
        }
      }
      if(!free[i] || (i && !joins))return null;
    }
    return {grid,top,left,width:right-left+1,height:bottom-top+1};
  }
  const cells=(bank,e)=>Array.from(e.key,(_,i)=>e.y*bank.size+e.x+i*(e.down?bank.size:1));
  function extend(bank,entries,pool) {
    const old=layout(entries,bank.size);
    const open=[...old.grid.values()].filter(c=>!c.cross);
    const minX=old.left+old.width-bank.size,minY=old.top+old.height-bank.size;
    const maxX=old.left+bank.size,maxY=old.top+bank.size;
    const used=new Set(entries.map(e=>bank.by.get(e.key).zh));
    const options=[];
    const ranked=()=>options.sort((a,b)=>b.score-a.score).map(o=>o.entry);
    // 依個人需要、難度排序。只比較先找到的幾個可行位置，避免長時間占用畫面。
    for(const {w,score} of pool){
      if(used.has(w.zh))continue;
      for(const c of open){
        for(let j=w.key.indexOf(c.char);j>=0;j=w.key.indexOf(c.char,j+1)){
          const e={key:w.key,x:c.x-(c.down?j:0),y:c.y-(c.down?0:j),down:!c.down};
          // 兩個兩字詞交叉後沒有空間再接第三題。
          if(entries.length===1 && entries[0].key.length===2 && w.key.length===2)continue;
          if(e.x<minX||e.y<minY||(e.down?e.y+w.key.length>maxY:e.x+w.key.length>maxX))continue;
          const g=layout([...entries,e],bank.size);
          if(!g)continue;
          const value=score-.18*(g.height+g.width)-.4*Math.abs(g.height-g.width);
          options.push({entry:e,score:value});
          if(options.length===6)return ranked();
        }
      }
    }
    return ranked();
  }
  const scriptOf=w=>/[ァ-ヶ]/.test(w.kana)?'kata':'hira';
  function begin(bank,learned={},recent=[],random=Math.random) {
    const now=Date.now(),last=new Set(recent);
    const pool=Array.from(bank.by.values(),w=>{
      const e=learned[w.id],weak=e?.reps && (e.g===0 || (e.due>0 && e.due<=now));
      const personal=weak?26:e?.card?18:e?.reps && e.s==='learning'?10:0;
      const novice=bank.lv==='zero' && bank.known<20;
      const simple=novice && w.key.length<=3 && !/[ゃょゅっー]/.test(w.key);
      const score=personal+(w.lv===bank.target?6:0)+(simple?2:0)+(w.core ? .7 : 0)-
        (last.has(w.key)?40:0)+random()*3;
      return {w,score};
    }).sort((a,b)=>b.score-a.score);
    if(pool.length<bank.goal)return null;
    // N1 有四千多個候選。每局抽一組，避免卡在無解的最後一格時反覆掃描全詞庫。
    const candidates=pool.slice(0,144);
    for(const first of candidates.slice(0,24)){
      const entries=[{key:first.w.key,x:0,y:0,down:false}];
      // 某條路排不滿時先換交叉詞，盡量保留玩家的錯題或收藏字。
      let budget=12;
      function fill(){
        if(entries.length===bank.goal)return true;
        if(--budget<0)return false;
        for(const e of extend(bank,entries,candidates)){
          entries.push(e);
          if(fill())return true;
          entries.pop();
        }
        return false;
      }
      if(!fill())continue;
      const {top,left}=layout(entries,bank.size);
      for (const e of entries){e.x-=left;e.y-=top;}
      return {lv:bank.lv,entries,letters:Array(bank.size**2).fill(''),at:0,
        cursor:cells(bank,entries[0])[0],script:scriptOf(first.w),solved:entries.map(()=>false),
        grades:entries.map(()=>null),hints:[]};
    }
    return null;
  }
  // 重新開啟或還原備份時，照同一份詞庫驗證交叉點；不採用存檔裡的任意文字。
  function valid(bank,r) {
    const list=(a,n)=>Array.isArray(a)&&a.length===n;
    const inRange=(n,max)=>Number.isInteger(n)&&n>=0&&n<max;
    const n=bank.goal,size=bank.size;
    if(!r||r.lv!==bank.lv||!list(r.entries,n)||!list(r.letters,size**2)||!list(r.grades,n)||
      !list(r.solved,n)||!inRange(r.at,n)||!['hira','kata'].includes(r.script)||
      !Array.isArray(r.hints)||r.hints.length>r.letters.length)return false;
    if(r.draft!=null&&(typeof r.draft!=='string'||r.draft.length>24||
       !/^[ぁ-んー]*$/.test(C.norm(r.draft))))return false;
    const answers=new Map(),meanings=new Set();
    for(let i=0;i<n;i++){
      const e=r.entries[i],w=bank.by.get(e?.key);
      if(!w||meanings.has(w.zh)||!inRange(e.x,size)||!inRange(e.y,size)||typeof e.down!=='boolean'||
        (e.down?e.y:e.x)+e.key.length>size)return false;
      meanings.add(w.zh);
      const ids=cells(bank,e),g=r.grades[i];
      if(typeof r.solved[i]!=='boolean'||![null,0,1,2].includes(g)||
        (r.solved[i] ? g===null || ids.some((k,j)=>r.letters[k]!==e.key[j]) : g>0))return false;
      ids.forEach((k,j)=>answers.set(k,e.key[j]));
    }
    if(!layout(r.entries,size)||!cells(bank,r.entries[r.at]).includes(r.cursor)||
      (r.solved[r.at]&&!r.solved.every(Boolean)))return false;
    if(!r.hints.every(k=>answers.has(k)&&r.letters[k]===answers.get(k)))return false;
    return r.letters.every((s,i)=>s===''||(answers.has(i)&&typeof s==='string'&&/^[ぁ-んー]$/.test(s)));
  }
  window.KanaCrossword={build,begin,valid,cells,scriptOf};
})();
