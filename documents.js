/* Shared document identity and sorting. Keep UI names separate from source filenames. */
(function(root){
 'use strict';
 const clean=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ');
 const fold=value=>clean(value).toLowerCase();
 function nameOf(m){
   return clean(m.documentName || m.displayName || m.title || m.fileName || m.filename)
     .replace(/\.ibassessment\.json$/i,'') || 'Untitled';
 }
 function validate(value,entries,id){
   const name=clean(value);
   if(!name||name.length>140||/[<>:"/\\|?*\x00-\x1f]/.test(name))throw Error('Enter a valid name of up to 140 characters.');
   if(entries.some(m=>m.id!==id&&fold(nameOf(m))===fold(name)))throw Error('That name is already in use. Choose another name.');
   return name;
 }
 function copyOf(record,id,name,now){
   const {metadata,snapshot}=structuredClone(record);
   if(!id||metadata.id===id)throw Error('A copy needs a new identity.');
   if(snapshot.scopeIds)snapshot.scopeIds=snapshot.scopeIds.map(x=>x===metadata.id?id:x);
   return {metadata:{...metadata,id,documentName:name,updatedAt:now,createdAt:now},snapshot};
 }
 function select(rows,{filter='All',query='',order='recent',flags={}}={}){
   const terms=fold(query).split(' ');
   const time=row=>Date.parse(row.meta.updatedAt)||0;
   const recent=row=>Math.max(time(row),flags[row.key]?.opened||0);
   return rows.filter(row=>{
     const state=flags[row.key]||{};
     if(!!state.trash!==(filter==='Trash'))return false;
     if(filter==='Pinned'?!state.pin:!['Trash','All',row.type].includes(filter))return false;
     const haystack=fold([row.name,row.type,...Object.values(row.meta)].join(' '));
     return terms.every(word=>haystack.includes(word));
   }).sort((a,b)=>Number(!!flags[b.key]?.pin)-Number(!!flags[a.key]?.pin)||
     (order==='name'?0:order==='modified'?time(b)-time(a):recent(b)-recent(a))||
     a.name.localeCompare(b.name,undefined,{numeric:true}));
 }
 root.ItemBloomDocuments={nameOf,validate,copyOf,select};
})(globalThis);

/* Rename or fork atomically. A Save As from an editor also rolls the source
   back to its last explicit save, since recovery autosaves share its ID. */
globalThis.ItemBloomDocuments.commit=function(db,{id,name,copy=false,expectedMeta,expected,checkpoint}){
 const docs=globalThis.ItemBloomDocuments;
 return new Promise((resolve,reject)=>{
   const tx=db.transaction(['metadata','data'],'readwrite');
   const meta=tx.objectStore('metadata'),data=tx.objectStore('data');
   const records=meta.getAll(),source=data.get(id);
   const original=checkpoint?data.get(checkpoint):null;
   let left=original?3:2,failure,result;
   function ready(){
     if(--left)return;
     try{
       const m=records.result.find(x=>x.id===id);
       if(!m||!source.result)throw Error('Document unavailable. Refresh and try again.');
       const record={metadata:m,snapshot:source.result.snapshot};
       const fingerprint=globalThis.ItemBloomSaveGuard.fingerprint;
       if((expectedMeta&&fingerprint(expectedMeta)!==fingerprint(m))||
          (expected&&fingerprint(record)!==expected))throw Error('This document changed in another tab. Reopen it before continuing.');
       const title=docs.validate(name,records.result,copy?null:id);
       const now=new Date().toISOString();
       if(copy){
         result=docs.copyOf(record,'ib-'+crypto.randomUUID(),title,now);
         result.metadata.draft='no';
         meta.add(result.metadata);
         data.add({id:result.metadata.id,snapshot:result.snapshot});
         if(original){
           const saved=original.result;
           if(!saved?.snapshot||saved.metadata?.id!==id)throw Error('The original checkpoint is unavailable. Save As was cancelled.');
           meta.put(saved.metadata);data.put({id,snapshot:saved.snapshot});data.delete(checkpoint);
         }
       }else{
         result={...record,metadata:{...m,documentName:title,draft:'no',updatedAt:now}};
         meta.put(result.metadata);
       }
     }catch(error){failure=error;tx.abort();}
   }
   records.onsuccess=source.onsuccess=ready;
   if(original)original.onsuccess=ready;
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(failure||tx.error||Error('Document change cancelled.'));
 });
};
