// 課堂筆記由資料庫隨教材匯出。多音字的例句同時按寫法和讀音查找。
(function(){
  'use strict';
  const data=window.COURSE_PRACTICE;
  const {sounds,kana,travel,work,n5,practice}=data;
  const words=new Map(data.words.map(([sound,jp,kana,zh])=>
    [sound,{jp,kana,zh,type:'vocab',source:'五十音例字'}]));
  const key=it=>it.jp+'|'+it.kana;
  const index=rows=>new Map(rows.map(([jp,reading,sentence,zh,at,s,voice])=>
    [jp+'|'+reading,{jp:sentence,zh,at,s,voice}]));
  const office=index(data.business), beginner=index(data.beginner);
  function note(it,tab) {
    const id=key(it);
    if(tab==='exam'&&Object.hasOwn(data.help,id))it.coach=data.help[id];
    const found=(tab==='work'?office:beginner).get(id);
    if(!found)return false;
    const {jp,zh,at,s,voice}=found;
    const focus={at,s,voice,jp:it.jp,kana:it.kana,zh:it.zh,lv:it.lv,id:it.id};
    it.ex=[{jp,zh,focus}];
    return true;
  }
  window.LessonNotes={words,sounds,kana,travel,work,n5,practice,note,atWork:data.atWork};
})();
