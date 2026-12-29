import json, os
from playwright.sync_api import sync_playwright
x=json.load(open(os.environ['BOM_QA_FIXTURE']))
t='qa-tank';u='qa-target';ts=x['tanks'][t]['createdAt']
x['tanks'][t]['inventoryId']='qa-plan'
x['tanks'][u]={'name':'QA E2','code':'E2','isActive':True,'inventoryId':'qa-plan','createdAt':ts}
stock=x['tankStocks']['qa-tank~silver~medium'];stock.update(inventoryId='qa-plan',colony=True,purpose='breeding')
box=[{'x':0,'z':0},{'x':500,'z':0},{'x':500,'z':400},{'x':0,'z':400}]
plan={'floors':[{'id':'f','name':'QA Kat','outline':box}],'rooms':[{'id':'r','name':'QA Oda','floorId':'f','outline':box,'x':0,'z':0,'angle':0,'h':260,'kind':'room','doors':[]}],'racks':[{'id':'rack1','roomId':'r','name':'QA Set A','prefix':'E','x':100,'z':80,'angle':0,'w':140,'d':45,'shelfHeights':[10],'sump':False,'material':'metal'},{'id':'rack2','roomId':'r','name':'QA Set B','prefix':'E','x':300,'z':80,'angle':0,'w':140,'d':45,'shelfHeights':[10],'sump':False,'material':'metal'}],'tanks':[{'id':t,'rackId':'rack1','level':0,'code':'E1','w':70,'d':40,'h':35,'x':0,'z':0,'angle':0},{'id':u,'rackId':'rack2','level':0,'code':'E2','w':70,'d':40,'h':35,'x':0,'z':0,'angle':0}],'counters':{'E':2}}
x['aquariumLayouts']={'current':{'revision':1,'inventoryId':'qa-plan','plan':plan,'operationId':'qa-op','author':'qa'}}
origin=os.environ.get('BOM_QA_URL','http://127.0.0.1:8765/bomakvaryumotomasyon/')
assert origin.startswith(('http://127.0.0.1:', 'http://localhost:')), 'Run only against a local isolated build'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('BOM_QA_CHROMIUM'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader'])
 p=b.new_page(viewport={'width':1440,'height':900})
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
 p.goto(origin+'#/home');p.get_by_role('button',name='Test ortamına gir').click()
 p.get_by_text('TEST ORTAMI',exact=False).first.wait_for()
 p.evaluate('(v)=>localStorage.setItem("bom-aquarium-pages-test-v1",JSON.stringify(v))',x)
 p.goto(origin+'#/tank-stocks');p.reload();p.wait_for_timeout(1200)

 p.get_by_role('button',name='Diğer işlemler').click()
 p.get_by_text('Çift ayır',exact=True).click()
 p.get_by_role('button',name='QA Set B önden seç').click()
 p.locator('svg[aria-label="Önden akvaryum seçimi"] g[role="button"]').first.click()
 p.get_by_role('dialog').get_by_role('button',name='Çifti ayır').click()
 p.wait_for_timeout(800)
 value=p.evaluate('JSON.parse(localStorage.getItem("bom-aquarium-pages-test-v1"))')
 assert value['tankStocks']['qa-tank~silver~medium']['quantity']==86
 assert any(v['tankId']==u and v.get('sourceColonyStockId') for v in value['breedingPairs'].values())
 print('PASS visual colony pair transaction',flush=True)

 p.evaluate('(v)=>localStorage.setItem("bom-aquarium-pages-test-v1",JSON.stringify(v))',x)
 p.reload()
 p.get_by_role('button',name='Diğer işlemler').click()
 p.get_by_text('Taşı',exact=True).click()
 dialog=p.get_by_role('dialog')
 if dialog.get_by_role('button',name='2D plandan hedef seç',exact=False).count(): dialog.get_by_role('button',name='2D plandan hedef seç',exact=False).click()
 dialog.get_by_role('button',name='QA Set B önden seç').click()
 p.locator('svg[aria-label="Önden akvaryum seçimi"] g[role="button"]').first.click()
 dialog.locator('input[name=qty]').fill('4')
 dialog.get_by_role('button',name='Kaydet',exact=True).click()
 p.get_by_text('Başarılı',exact=True).first.wait_for()
 value=p.evaluate('JSON.parse(localStorage.getItem("bom-aquarium-pages-test-v1"))')
 assert value['tankStocks']['qa-tank~silver~medium']['quantity']==84
 assert sum(v['quantity'] for v in value['tankStocks'].values() if v['tankId']==u)==4
 print('PASS visual fish move transaction',flush=True)
 b.close()
