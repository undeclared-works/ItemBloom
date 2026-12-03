/* Offline native OOXML exports, no external dependencies. Store-only ZIP, UTF-8. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ItemBloomOffice=api;})(globalThis,()=>{
'use strict';
const enc=s=>new TextEncoder().encode(s);
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ct='http://schemas.openxmlformats.org/package/2006/content-types',rel='http://schemas.openxmlformats.org/package/2006/relationships',or='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(entries){
 let length=0,cdLength=0;const parts=[],central=[];
 const header=n=>{const b=new Uint8Array(n),v=new DataView(b.buffer);return {b,w:(i,x)=>v.setUint16(i,x,true),d:(i,x)=>v.setUint32(i,x,true)};};
 for(const [name,source] of Object.entries(entries)){
  const file=enc(name),data=typeof source==='string'?enc(source):source,sum=crc(data),h=header(30),c=header(46);
  h.d(0,0x04034b50);h.w(4,20);h.w(6,0x800);h.w(12,33);h.d(14,sum);h.d(18,data.length);h.d(22,data.length);h.w(26,file.length);
  c.d(0,0x02014b50);c.w(4,20);c.w(6,20);c.w(8,0x800);c.w(14,33);c.d(16,sum);c.d(20,data.length);c.d(24,data.length);c.w(28,file.length);c.d(42,length);
  parts.push(h.b,file,data);central.push(c.b,file);length+=30+file.length+data.length;cdLength+=46+file.length;
 }
 const end=header(22),count=Object.keys(entries).length;end.d(0,0x06054b50);end.w(8,count);end.w(10,count);end.d(12,cdLength);end.d(16,length);
 const out=new Uint8Array(length+cdLength+22);let offset=0;for(const p of [...parts,...central,end.b]){out.set(p,offset);offset+=p.length;}return out;
}
function rels(list){return decl+'<Relationships xmlns="'+rel+'">'+list.map(([id,type,target])=>'<Relationship Id="'+xml(id)+'" Type="'+xml(type)+'" Target="'+xml(target)+'"/>').join('')+'</Relationships>';}
function types(list){return decl+'<Types xmlns="'+ct+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+list.map(([path,type])=>'<Override PartName="/'+xml(path)+'" ContentType="'+xml(type)+'"/>').join('')+'</Types>';}
const fields=m=>[['Assessment',m.assessment],['Grade',m.grade],['Subject',m.subject],['Section(s)',m.section],['Term',m.term],['Assessment type',m.testType],['School year',m.schoolYear],['Region',m.region],['Division',m.division],['District',m.district],['School',m.school],['Town / address',m.town],['Examinees',m.examinees],['Scored items',m.scoredItems+' of '+m.items],['Maximum score',m.totalPoints],['Data source',m.source],['Methodology version',m.methodologyVersion],['Date generated',m.generatedDate]].filter(([,v])=>v!==''&&v!=null);
const sign=m=>[['prepared','teacher','Prepared by:'],['checked','checkedBy','Checked by:'],['recommended','recommendedBy','Recommending approval:'],['approved','approvedBy','Approved by:']].map(([p,n,label])=>[m[p+'Label']||label,m[n],m[p+'Role']||'']).filter(([,v])=>v);
function pngLogo(meta){
 const match=String(meta.logoData||'').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);if(!match)return null;
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',encoded=match[1],len=encoded.length;if(len%4||len>3000000)return null;
 const bytes=new Uint8Array(len/4*3-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0));
 for(let i=0,j=0;i<len;i+=4){const x=(alphabet.indexOf(encoded[i])<<18)|(alphabet.indexOf(encoded[i+1])<<12)|((alphabet.indexOf(encoded[i+2])&63)<<6)|(alphabet.indexOf(encoded[i+3])&63);bytes[j++]=x>>>16;bytes[j++]=x>>>8;bytes[j++]=x;}
 if(bytes.length<24||![137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x))return null;
 const v=new DataView(bytes.buffer),w=v.getUint32(16),h=v.getUint32(20);if(!w||!h||w>4096||h>4096)return null;
 const scale=64/Math.max(w,h);return {bytes,width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}
const drawingNS='http://schemas.openxmlformats.org/drawingml/2006/main',pictureNS='http://schemas.openxmlformats.org/drawingml/2006/picture',wordDrawingNS='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',sheetDrawingNS='http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
function pictureFill(){return '<a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch>';}
function shape(logo){return '<a:xfrm><a:off x="0" y="0"/><a:ext cx="'+logo.width*9525+'" cy="'+logo.height*9525+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';}

function docx(bundle,landscape=false){
 const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const width=landscape?16838:11906,height=landscape?11906:16838,usable=width-1360;
 const p=(text,{bold=false,size=20,center=false,keep=false,page=false}={})=>'<w:p><w:pPr>'+ (center?'<w:jc w:val="center"/>':'')+(keep?'<w:keepNext/>':'')+(page?'<w:pageBreakBefore/>':'')+'<w:spacing w:after="65" w:line="250" w:lineRule="auto"/></w:pPr>'+String(text??'').split(/\r?\n/).map((line,i)=>'<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/></w:rPr>'+(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+xml(line)+'</w:t></w:r>').join('')+'</w:p>';
 function table(headers,rows){
  const n=headers.length;if(!n)return '';const weights=headers.map(h=>/competency|activity|strategy|evidence|review action|indicator/i.test(h)?2.5:/item$|^DL$|^Di$|correct|mastery|count/i.test(h)?1:1.5),sum=weights.reduce((a,b)=>a+b,0),widths=weights.map(v=>Math.floor(usable*v/sum));
  const row=(values,header)=>'<w:tr><w:trPr><w:cantSplit/>'+(header?'<w:tblHeader/>':'')+'</w:trPr>'+headers.map((_,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[i]+'" w:type="dxa"/>'+(header?'<w:shd w:fill="EEEEEE"/>':'')+'</w:tcPr>'+p(values[i],{bold:header,size:18})+'</w:tc>').join('')+'</w:tr>';
  return '<w:tbl><w:tblPr><w:tblW w:w="'+usable+'" w:type="dxa"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(x=>'<w:'+x+' w:val="single" w:sz="4" w:color="666666"/>').join('')+'</w:tblBorders><w:tblCellMar><w:top w:w="65" w:type="dxa"/><w:left w:w="65" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:right w:w="65" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+row(headers,true)+rows.map(r=>row(r,false)).join('')+'</w:tbl>';
 }
 const m=bundle.meta,logo=pngLogo(m),body=bundle.reports.map((r,i)=>{
  const agency=['Republic of the Philippines','Department of Education',m.region,m.division,m.district,m.school,m.town].filter(Boolean).join('\n');
  const logoPara=logo?'<w:p><w:pPr><w:keepNext/>'+(i>0?'<w:pageBreakBefore/>':'')+'<w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+logo.width*9525+'" cy="'+logo.height*9525+'"/><wp:docPr id="'+(i+1)+'" name="School logo '+(i+1)+'"/><a:graphic><a:graphicData uri="'+pictureNS+'"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="School logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>'+pictureFill()+'</pic:blipFill><pic:spPr>'+shape(logo)+'</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>':'';
  return logoPara+(agency?p(agency,{center:true,bold:true,size:18,page:i>0&&!logo,keep:true}):'')+p(r.title,{bold:true,size:30,center:true,keep:true,page:i>0&&!agency&&!logo})+p(m.assessment,{center:true,bold:true,keep:true})+table(['Assessment information','Details'],fields(m).filter(([k])=>!['Assessment','Region','Division','District','School','Town / address'].includes(k)))+
  r.parts.map(s=>p(s.title,{bold:true,size:23,keep:true})+s.paragraphs.map(x=>p(x)).join('')+(s.table?table(s.table.headers,s.table.rows):'')).join('')+(m.includeNotes&&r.notes.length?p('Notes and interpretation',{bold:true,keep:true})+r.notes.map(n=>p(n,{size:17})).join(''):'')+sign(m).map(([k,v,role])=>p(k+'\n'+v+(role?'\n'+role:''),{size:20})).join('');
 }).join('');
 const main=decl+'<w:document xmlns:w="'+w+'" xmlns:r="'+or+'" xmlns:a="'+drawingNS+'" xmlns:pic="'+pictureNS+'" xmlns:wp="'+wordDrawingNS+'"><w:body>'+body+'<w:sectPr><w:pgSz w:w="'+width+'" w:h="'+height+'"'+(landscape?' w:orient="landscape"':'')+'/><w:pgMar w:top="680" w:right="680" w:bottom="680" w:left="680" w:header="340" w:footer="340" w:gutter="0"/></w:sectPr></w:body></w:document>';
 const defs=[['word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']],entries={'_rels/.rels':rels([['rId1',or+'/officeDocument','word/document.xml']]),'word/document.xml':main};if(logo){defs.push(['word/media/logo.png','image/png']);entries['word/media/logo.png']=logo.bytes;entries['word/_rels/document.xml.rels']=rels([['rId1',or+'/image','media/logo.png']]);}entries['[Content_Types].xml']=types(defs);return zip(entries);
}
function column(i){let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function xlsx(bundle){
 const s='http://schemas.openxmlformats.org/spreadsheetml/2006/main',entries={},defs=[],links=[],logo=pngLogo(bundle.meta);if(logo){entries['xl/media/logo.png']=logo.bytes;defs.push(['xl/media/logo.png','image/png']);}
 const sheets=bundle.reports.map(r=>{const name={performance:'Class performance',mastery:'Competency mastery',items:'Item analysis',distractors:'Distractor analysis',reliability:'Reliability',consolidated:'Consolidated',reconstruction:'Item reconstruction',intervention:'Intervention plan'}[r.id]||r.id;const rows=[{values:[r.title],style:2},{values:['Republic of the Philippines']},{values:['Department of Education'],style:1},...fields(bundle.meta).map(values=>({values})),{values:[]}];for(const part of r.parts){rows.push({values:[part.title],style:1},...part.paragraphs.map(x=>({values:[x]})));if(part.table)rows.push({values:part.table.headers,style:1},...part.table.rows.map(values=>({values})));rows.push({values:[]});}if(bundle.meta.includeNotes&&r.notes.length)rows.push({values:['Notes and interpretation'],style:1},...r.notes.map(x=>({values:[x]})));rows.push(...sign(bundle.meta).map(values=>({values})));return {name,rows};});
 const styles=decl+'<styleSheet xmlns="'+s+'"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 sheets.forEach((sheet,index)=>{
  const id=index+1,file='xl/worksheets/sheet'+id+'.xml';defs.push([file,'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']);links.push(['rId'+id,or+'/worksheet','worksheets/sheet'+id+'.xml']);
  const max=Math.max(logo?4:2,...sheet.rows.map(r=>r.values.length)),widths=Array.from({length:max},(_,j)=>Math.max(12,Math.min(65,Math.max(...sheet.rows.map(r=>Math.min(65,String(r.values[j]??'').length+3))))));
  const rows=sheet.rows.map((r,i)=>{const height=Math.min(120,Math.max(i===0&&logo?50:16,...r.values.map((v,j)=>Math.ceil(String(v??'').length/(widths[j]||18))*14)));return '<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+r.values.map((v,j)=>{const addr=column(j)+(i+1),sty=r.style||0;return typeof v==='number'&&Number.isFinite(v)?'<c r="'+addr+'" s="'+sty+'"><v>'+v+'</v></c>':'<c r="'+addr+'" s="'+sty+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';}).join('')+'</row>';}).join('');
  entries[file]=decl+'<worksheet xmlns="'+s+'" xmlns:r="'+or+'"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols>'+widths.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows+'</sheetData><pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>'+(logo?'<drawing r:id="rId1"/>':'')+'</worksheet>';
  if(logo){const draw='xl/drawings/drawing'+id+'.xml';defs.push([draw,'application/vnd.openxmlformats-officedocument.drawing+xml']);entries['xl/worksheets/_rels/sheet'+id+'.xml.rels']=rels([['rId1',or+'/drawing','../drawings/drawing'+id+'.xml']]);entries['xl/drawings/_rels/drawing'+id+'.xml.rels']=rels([['rId1',or+'/image','../media/logo.png']]);entries[draw]=decl+'<xdr:wsDr xmlns:xdr="'+sheetDrawingNS+'" xmlns:a="'+drawingNS+'" xmlns:r="'+or+'"><xdr:oneCellAnchor><xdr:from><xdr:col>2</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="'+logo.width*9525+'" cy="'+logo.height*9525+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="School logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill>'+pictureFill()+'</xdr:blipFill><xdr:spPr>'+shape(logo)+'</xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';}
 });
 entries['xl/styles.xml']=styles;defs.push(['xl/styles.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml'],['xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml']);links.push(['rId'+(sheets.length+1),or+'/styles','styles.xml']);
 entries['xl/workbook.xml']=decl+'<workbook xmlns="'+s+'" xmlns:r="'+or+'"><sheets>'+sheets.map((sheet,i)=>'<sheet name="'+xml(sheet.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 entries['xl/_rels/workbook.xml.rels']=rels(links);entries['_rels/.rels']=rels([['rId1',or+'/officeDocument','xl/workbook.xml']]);entries['[Content_Types].xml']=types(defs);return zip(entries);
}
return {docx,xlsx,zip,crc,xml};
});
