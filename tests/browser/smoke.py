from playwright.sync_api import sync_playwright
import json,os,sys
origin=os.environ.get('BOM_QA_URL','http://127.0.0.1:8765/bomakvaryumotomasyon/')
assert origin.startswith(('http://127.0.0.1:', 'http://localhost:')), 'Run only against a local isolated build'
routes=['home','sales','purchases','customers','suppliers','collections','expenses','cash','reports','reports/sales','reports/customer-sales','reports/profit-loss','reports/stock','reports/supplier-purchases','reports/expenses','reports/cash-flow','reports/region-sales','layout','tanks','tank-stocks','breeding-pairs','fry-batches','fish/categories','fish/species','expense-categories','users']
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('BOM_QA_CHROMIUM'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1440,'height':900})
 errors=[]; external=[]; failures=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else (external.append(r.request.url),r.abort()))
 p.goto(origin+'#/home');p.get_by_role('button',name='Test ortamına gir').click()
 p.get_by_text('TEST ORTAMI',exact=False).first.wait_for()
 # explicit isolated fixtures, never imported into the actual app
 fixture=json.load(open(os.environ['BOM_QA_FIXTURE'])) if os.environ.get('BOM_QA_FIXTURE') else {}
 if fixture: p.evaluate('(v)=>localStorage.setItem("bom-aquarium-pages-test-v1",JSON.stringify(v))',fixture);p.reload()
 for width in [1440,390]:
  p.set_viewport_size({'width':width,'height':900 if width==1440 else 844})
  for path in routes:
   errors.clear();p.goto(origin+'#/'+path);p.wait_for_timeout(140)
   body=p.locator('body').inner_text()
   if 'TEST ORTAMI' not in body or 'Bir hata oluştu' in body or errors or p.evaluate('document.documentElement.scrollWidth')>width:
    failures.append((width,path));print('FAIL',width,path,errors,p.evaluate('document.documentElement.scrollWidth'),body[:200],flush=True)
   else: print('PASS',width,path,flush=True)
   if p.get_by_role('tab',name='Analiz',exact=True).count():
    p.get_by_role('tab',name='Analiz',exact=True).first.click();p.wait_for_timeout(100)
    if errors:failures.append((width,path,'analysis'));print('FAIL ANALYSIS',width,path,errors,flush=True)
 print('external',external,flush=True)
 b.close()
 if failures or external:sys.exit(1)
