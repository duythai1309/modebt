"""Local macOS Vision text-recall proxy, NOT model/field accuracy. No API calls."""
import json,re,subprocess,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
resized=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/modebt-r15-images')
binary=Path('/tmp/modebt-r15-legibility')
subprocess.run(['swiftc',str(root/'eval/sim/legibility.swift'),'-o',str(binary)],check=True)
manifest=json.loads((resized/'bytes.json').read_text())['rows']
paths=[]
for r in manifest: paths.extend([root/'eval/data'/r['set']/r['name'],resized/r['set']/Path(r['name']).with_suffix('.jpg')])
run=subprocess.run([str(binary),*map(str,paths)],text=True,capture_output=True,check=True)
ocr={row['path']:row for line in run.stdout.splitlines() if line.startswith('{') for row in [json.loads(line)]}
rows=[]
for r in manifest:
 original=root/'eval/data'/r['set']/r['name'];small=resized/r['set']/Path(r['name']).with_suffix('.jpg')
 expected=json.loads(original.with_suffix('.json').read_text())['expect'];targets=[]
 def collect(value):
  if isinstance(value,list):
   for v in value: collect(v)
  elif isinstance(value,dict):
   for key,v in value.items():
    if key in ['amount','subtotal','nonTaxable','vatAmount','total','invoiceNo'] and v is not None and v!=0: targets.append(str(v))
    elif key=='items': collect(v)
 collect(expected)
 def matches(path):
  row=ocr.get(str(path),{});text=row.get('text','')
  return [bool(re.search(r'(?<!\d)'+r'[.,\s]*'.join(re.escape(c) for c in target)+r'(?!\d)',text)) for target in targets]
 a,b=matches(original),matches(small)
 rows.append({**r,'targets':targets,'originalHits':sum(a),'resizedHits':sum(b),'retainedHits':sum(x and y for x,y in zip(a,b)),'original':ocr.get(str(original),{}),'resized':ocr.get(str(small),{})})
total=sum(len(r['targets']) for r in rows);a=sum(r['originalHits'] for r in rows);b=sum(r['resizedHits'] for r in rows);retained=sum(r['retainedHits'] for r in rows)
result={'label':'macOS Vision text recall proxy, not AI/model/field accuracy','method':'Ground-truth nonzero money fields and invoiceNo, positional matching ignored; allow printed number separators, preserve digits/leading zeros; duplicate targets counted separately. Retention = both-hit targets / original-hit targets.','images':len(rows),'targets':total,'originalHits':a,'resizedHits':b,'retainedHits':retained,'originalRecall':a/total,'resizedRecall':b/total,'retention':retained/a if a else None,'errors':sum(bool(r[k].get('error')) for r in rows for k in ['original','resized']),'rows':rows}
(root/'eval/results/round15-legibility-proxy.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
print(json.dumps({k:v for k,v in result.items() if k!='rows'},ensure_ascii=False))
