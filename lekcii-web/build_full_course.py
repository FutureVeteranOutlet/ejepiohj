from pathlib import Path
import sys, zipfile, xml.etree.ElementTree as ET, html, json, re, hashlib, shutil, posixpath, collections
ROOT=Path(sys.argv[1]); SITE=Path(sys.argv[2]); ORIGINALS=SITE/'materials'/'originals'; READERS=SITE/'readers'; ASSETS=SITE/'assets'
for p in [ORIGINALS,READERS,ASSETS]:p.mkdir(parents=True,exist_ok=True)
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships','p':'http://schemas.openxmlformats.org/presentationml/2006/main','v':'urn:schemas-microsoft-com:vml'}
esc=html.escape
resources=[];images={};issues=[]
STYLE='''*{box-sizing:border-box}body{margin:0;padding:28px;color:#202c3e;background:white;font:17px/1.8 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;overflow-wrap:anywhere}article{max-width:850px;margin:auto}h1{font-size:28px;line-height:1.4;margin:0 0 28px}h2{font-size:24px;line-height:1.5;margin:30px 0 18px}h3{font-size:21px}p{margin:0 0 14px;white-space:pre-wrap}img{display:block;max-width:100%;height:auto;margin:20px auto}table{border-collapse:collapse;margin:22px 0;min-width:300px;max-width:100%}td{border:1px solid #b3bfd0;padding:10px;vertical-align:top}td p:last-child{margin:0}.table-scroll{overflow:auto;max-width:100%}.source{font-size:14px;color:#53667e;margin-bottom:28px;padding-bottom:18px;border-bottom:1px solid #dce3ed}.slide{border:1px solid #dce3ed;border-radius:8px;padding:24px;margin-bottom:28px}.slide-no{font-size:14px;color:#53667e}.drawing{background:#f4f7fc;border:1px solid #dce3ed;padding:12px;font-size:14px}a{color:#2463d9}section{scroll-margin-top:20px}@media(max-width:550px){body{padding:20px;font-size:16px}h1{font-size:24px}.slide{padding:16px}}'''
def page(title,body):return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+STYLE+'</style></head><body><article><h1>'+esc(title)+'</h1>'+body+'</article></body></html>'
def relations(z,part):
 rp=posixpath.join(posixpath.dirname(part),'_rels',posixpath.basename(part)+'.rels');out={}
 if rp in z.namelist():
  for rel in ET.fromstring(z.read(rp)):
   target=rel.get('Target','')
   if rel.get('TargetMode')!='External':out[rel.get('Id')]=posixpath.normpath(posixpath.join(posixpath.dirname(part),target)).lstrip('/')
 return out

def image(z,target,res):
 if not target or target not in z.namelist():return ''
 b=z.read(target);ext=Path(target).suffix.lower();sha=hashlib.sha256(b).hexdigest()[:24];name=sha+ext
 (ASSETS/name).write_bytes(b)
 supported=ext in ['.png','.jpg','.jpeg','.gif','.webp','.bmp','.svg']
 if supported:
  if name not in images:images[name]={'src':'assets/'+name,'resource':res['id'],'module':res['module'],'source':res['title'],'size':len(b)}
  if name not in res['images']:res['images'].append(name)
  return '<img loading="lazy" src="../assets/'+name+'" alt="Иллюстрация из материала '+esc(res['title'],quote=True)+'">'
 return '<div class="drawing">Иллюстрация в исходном формате '+esc(ext)+': <a href="../assets/'+name+'" download>скачать</a>. Также сохранена в оригинале документа.</div>'

def docx(z,res):
 part='word/document.xml';rels=relations(z,part);root=ET.fromstring(z.read(part));text=[]
 def para(p):
  chunks=[]
  for node in p.iter():
   name=node.tag.split('}')[-1]
   if name=='t' and node.tag.startswith('{'+NS['w']+'}') and node.text:chunks.append(esc(node.text))
   elif name=='tab':chunks.append('    ')
   elif name in ['br','cr']:chunks.append('\n')
   elif name=='blip':
    rid=node.get('{'+NS['r']+'}embed');chunks.append('</p>'+image(z,rels.get(rid),res)+'<p>')
   elif name=='imagedata':chunks.append('</p>'+image(z,rels.get(node.get('{'+NS['r']+'}id')),res)+'<p>')
  value=''.join(chunks)
  text.append(''.join(p.itertext()))
  st=p.find('./w:pPr/w:pStyle',NS);sty=(st.get('{'+NS['w']+'}val','') if st is not None else '').lower()
  tag='h2' if ('heading' in sty or 'заголовок' in sty) and '</p>' not in value else 'p'
  return '<'+tag+'>'+value+'</'+tag+'>' if value.strip() else '<p aria-hidden="true">&nbsp;</p>'
 def block(el):
  if el.tag=='{'+NS['w']+'}p':return para(el)
  if el.tag=='{'+NS['w']+'}tbl':return '<div class="table-scroll"><table>'+''.join('<tr>'+''.join('<td>'+''.join(block(x) for x in cell if x.tag!='{'+NS['w']+'}tcPr')+'</td>' for cell in row.findall('w:tc',NS))+'</tr>' for row in el.findall('w:tr',NS))+'</table></div>'
  return ''
 body=''.join(block(el) for el in root.find('w:body',NS))
 for name in ['word/footnotes.xml','word/endnotes.xml']:
  if name in z.namelist():
   extra=ET.fromstring(z.read(name));blocks=extra.findall('.//w:p',NS)
   if blocks:body+='<h2>Примечания исходного документа</h2>'+''.join(para(x) for x in blocks)
 return body,' '.join(text)

def pptx(z,res):
 pres=ET.fromstring(z.read('ppt/presentation.xml'));pr=relations(z,'ppt/presentation.xml');slides=[pr.get(x.get('{'+NS['r']+'}id')) for x in pres.findall('.//p:sldId',NS)];parts=[];alltext=[]
 for i,part in enumerate(slides):
  if not part:continue
  root=ET.fromstring(z.read(part));rels=relations(z,part);fragments=[]
  for el in root.iter():
   if el.tag=='{'+NS['a']+'}p':
    t=''.join(x.text or '' for x in el.findall('.//a:t',NS));alltext.append(t)
    if t:fragments.append('<p>'+esc(t)+'</p>')
   elif el.tag=='{'+NS['a']+'}blip':fragments.append(image(z,rels.get(el.get('{'+NS['r']+'}embed')),res))
  # Preserve background/master images as well; keep each source image accessible.
  for target in rels.values():
   if '/media/' in target:image(z,target,res)
  parts.append('<section class="slide"><span class="slide-no">Слайд '+str(i+1)+' / '+str(len(slides))+'</span>'+''.join(fragments)+'</section>')
 res['slides']=len(slides)
 return ''.join(parts),' '.join(alltext)

files=sorted([p for p in ROOT.rglob('*') if p.is_file() and not p.name.startswith('~$')],key=lambda p:str(p.relative_to(ROOT)).lower())
for i,p in enumerate(files):
 rel=p.relative_to(ROOT);dest=ORIGINALS/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dest)
 m=re.search(r'(?:лекция\s*№?\s*|л[её]?к?ц?и?я?\s*№\s*|л\s*№?\s*)([1-5])',str(rel),re.I);module=int(m.group(1)) if m else 0
 if not module:
  for a in rel.parts:
   match=re.search(r'№\s*([1-5])',a)
   if match:module=int(match.group(1));break
 title=p.stem;ext=p.suffix.lower();res={'id':f'r{i+1:03}','title':title,'name':p.name,'relative':str(rel).replace('\\','/'),'path':str(dest.relative_to(SITE)).replace('\\','/'),'ext':ext[1:],'size':p.stat().st_size,'module':module,'images':[],'reader':'','text':'','sha':hashlib.sha256(p.read_bytes()).hexdigest()}
 try:
  if ext in ['.docx','.pptx']:
   with zipfile.ZipFile(p) as z:
    body,text=docx(z,res) if ext=='.docx' else pptx(z,res)
   res['reader']='readers/'+res['id']+'.html';res['text']=text
   (READERS/(res['id']+'.html')).write_text(page(title,'<div class="source">Материал из файла '+esc(p.name)+'. Полный текст без сокращений. Оригинал сохраняет исходное оформление.</div>'+body),encoding='utf-8')
  elif ext=='.pdf':res['reader']=res['path']
 except Exception as e:issues.append({'file':str(rel),'error':str(e)})
 resources.append(res)
# Covers are chosen from source illustrations, never generated.
summary={'resources':resources,'images':list(images.values()),'issues':issues}
(SITE/'catalog.js').write_text('window.CATALOG='+json.dumps(summary,ensure_ascii=False)+';',encoding='utf-8')
(SITE/'catalog.json').write_text(json.dumps(summary,ensure_ascii=False),encoding='utf-8')
(SITE/'import-report.json').write_text(json.dumps({'files':len(resources),'images':len(images),'byType':dict(collections.Counter(r['ext'] for r in resources)),'byModule':dict(collections.Counter(r['module'] for r in resources)),'issues':issues},ensure_ascii=False,indent=2),encoding='utf-8')
print((SITE/'import-report.json').read_text(encoding='utf-8'))
