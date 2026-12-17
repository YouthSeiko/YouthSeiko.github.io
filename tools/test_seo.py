"""Check generated SEO pages and public metadata without a browser."""
from pathlib import Path
from html.parser import HTMLParser
from html import unescape
from urllib.parse import urlsplit,unquote
import json,unittest,xml.etree.ElementTree as ET,zipfile,re,subprocess
ROOT=Path(__file__).resolve().parents[1]
BASE='https://youthseiko.github.io'
class Page(HTMLParser):
 def __init__(self,path):
  super().__init__();self.tags=[];self.titles=[];self.h1=0;self.in_title=False;self.in_schema=False;self.schemas=[];self.feed(path.read_text(encoding='utf-8'))
 def handle_starttag(self,tag,attrs):
  a=dict(attrs);self.tags.append((tag,a));self.h1+=tag=='h1';self.in_title=tag=='title' or self.in_title
  if tag=='script' and a.get('type')=='application/ld+json':self.in_schema=True
 def handle_endtag(self,tag):
  if tag=='title':self.in_title=False
  if tag=='script':self.in_schema=False
 def handle_data(self,data):
  if self.in_title:self.titles.append(data)
  if self.in_schema:self.schemas.extend(json.loads(data).get('@graph',[]))
class SeoTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.urls=[e.text for e in ET.parse(ROOT/'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
 def test_unique_pages_have_matching_canonical_and_reciprocal_languages(self):
  self.assertEqual(len(self.urls),57);titles=set()
  for url in self.urls:
   route=urlsplit(url).path;p=Page(ROOT/route.lstrip('/')/'index.html');lang=route.split('/')[1]
   self.assertEqual(p.h1,1,url)
   canonical=[a['href'] for t,a in p.tags if t=='link' and a.get('rel')=='canonical'];self.assertEqual(canonical,[url])
   desc=[a['content'] for t,a in p.tags if t=='meta' and a.get('name')=='description'];self.assertEqual(len(desc),1);self.assertGreater(len(desc[0]),15)
   title=''.join(p.titles);self.assertNotIn((lang,title),titles,url);titles.add((lang,title))
   alternate={a['hreflang']:a['href'] for t,a in p.tags if t=='link' and a.get('rel')=='alternate'}
   self.assertEqual(set(alternate),{'fr','en','ja','x-default'})
   for l in ['fr','en','ja']:
    expected=BASE+route.replace('/'+lang+'/', '/'+l+'/',1);self.assertEqual(alternate[l],expected);self.assertIn(expected,self.urls)
 def test_all_internal_assets_links_and_external_rel_are_valid(self):
  for url in self.urls:
   file=ROOT/urlsplit(url).path.lstrip('/')/'index.html';p=Page(file)
   for tag,a in p.tags:
    if a.get('target')=='_blank':self.assertTrue({'noopener','noreferrer'}<=set(a.get('rel','').split()))
    values=[a.get(attr,'') for attr in ['src','href','poster','data-poster']]
    values+=[part.strip().split()[0] for part in a.get('srcset','').split(',') if part.strip()]
    for value in values:
     if not value or value.startswith(('#','https:','http:','mailto:','data:')):continue
     path=unquote(urlsplit(value).path);target=ROOT/path.lstrip('/') if path.startswith('/') else file.parent/path
     self.assertTrue(target.exists(),f'{file}: {value}')
 def test_responsive_images_use_root_absolute_sources_on_localized_homepages(self):
  for lang in ['fr','en','ja']:
   text=(ROOT/lang/'index.html').read_text(encoding='utf-8')
   srcsets=re.findall(r'<img[^>]*\ssrcset="([^"]+)"',text)
   self.assertTrue(srcsets,lang)
   for srcset in srcsets:
    for candidate in srcset.split(','):
     url=candidate.strip().split()[0]
     self.assertTrue(url.startswith('/assets/'),f'{lang}: {url}')
     self.assertTrue((ROOT/url.lstrip('/')).exists(),f'{lang}: {url}')
 def test_structured_data_is_accurate_without_invented_ratings(self):
  for lang in ['fr','en','ja']:
   p=Page(ROOT/lang/'jeux/les-ex-de-lau-dela/index.html');game=next(g for g in p.schemas if g['@type']=='VideoGame')
   self.assertFalse(any('modal-body' in a.get('class','').split() for _,a in p.tags));self.assertEqual(sum('data-ex-lightbox' in a for t,a in p.tags),5);self.assertEqual(game['offers']['price'],'0');self.assertEqual(game['gamePlatform'],'PC');self.assertNotIn('aggregateRating',game)
   for slug in ['project-babylone','project-century','dont-blink-darling']:
    page=Page(ROOT/lang/'jeux'/slug/'index.html');game=next(g for g in page.schemas if g['@type']=='VideoGame');self.assertNotIn('offers',game);self.assertNotIn('operatingSystem',game)
 def test_legacy_game_urls_redirect_without_losing_query_or_fragment(self):
  for lang in ['fr','en','ja']:
   old=f'/{lang}/jeux/les-ex-de-lhaut-dela/'
   new=f'/{lang}/jeux/les-ex-de-lau-dela/'
   self.assertNotIn(BASE+old,self.urls);self.assertIn(BASE+new,self.urls)
   file=ROOT/old.strip('/')/'index.html';page=Page(file)
   self.assertIn(('link',{'rel':'canonical','href':BASE+new}),page.tags)
   self.assertIn(('meta',{'name':'robots','content':'noindex, follow'}),page.tags)
   self.assertIn(('meta',{'http-equiv':'refresh','content':'0;url='+new}),page.tags)
   self.assertTrue(any(t=='a' and a.get('href')==new for t,a in page.tags))
   script=re.search(r'<script>(.*?)</script>',file.read_text(encoding='utf8'),re.S).group(1)
   harness="const vm=require('node:vm');let target;vm.runInNewContext("+json.dumps(script)+",{window:{location:{search:'?utm_source=old-link',hash:'#trailers',replace(value){target=value}}}});process.stdout.write(target);"
   result=subprocess.check_output(['node','-e',harness],text=True)
   self.assertEqual(result,new+'?utm_source=old-link#trailers')
  for url in self.urls:
   text=(ROOT/urlsplit(url).path.strip('/')/'index.html').read_text(encoding='utf8')
   self.assertNotIn('les-ex-de-lhaut-dela',text)
 def test_press_kit_has_public_assets_and_three_fact_sheets_only(self):
  expected={'studio-mark.svg','studio-mark.png','og-image.png','project-mirai-1200.webp','project-heart-1200.webp','dont-blink-1200.webp','acte1-trailer.jpg','heroines.webp','hana.webp','rei.webp','boutique.webp','mystere.webp','mimi-rendez-vous.webp','mimi-only-me.webp','mimi-devotion.webp','mimi-arcade-kimono.webp','mimi-arcade-surprise.webp','facts-fr.txt','facts-en.txt','facts-ja.txt'}
  with zipfile.ZipFile(ROOT/'assets/press/youthseiko-press-kit.zip') as z:
   self.assertEqual(set(z.namelist()),expected);self.assertTrue(all('/' not in n for n in z.namelist()))
   self.assertIn('cartes souvenir',z.read('facts-fr.txt').decode('utf-8'))
   self.assertIn('souvenir cards',z.read('facts-en.txt').decode('utf-8'))
   self.assertIn('思い出カード',z.read('facts-ja.txt').decode('utf-8'))
  for lang,label in [('fr',"Visuel public de DON'T BLINK, DARLING"),('en',"Public DON'T BLINK, DARLING visual"),('ja',"DON'T BLINK, DARLINGの公開ビジュアル")]:
   page=unescape((ROOT/lang/'presse/index.html').read_text(encoding='utf-8'))
   self.assertIn('/assets/img/dont-blink-1200.webp',page)
   self.assertIn(label,page)
 def test_itch_demo_and_store_are_available_in_three_languages(self):
  itch='https://youthseiko.itch.io/les-ex-de-lhaut-del-fr-demo-acte1'
  for lang,label in [('fr','Télécharger sur itch.io'),('en','Download on itch.io'),('ja','itch.ioでダウンロード')]:
   for route in ['', 'actualites/demo-itch-io', 'jeux/les-ex-de-lau-dela']:
    file=ROOT/lang/route/'index.html';page=Page(file)
    links=[a.get('href','') for tag,a in page.tags if tag=='a']
    self.assertIn(itch,links)
    self.assertTrue(any(h.startswith('https://apps.microsoft.com/detail/9NKH7Z996H68') for h in links))
    self.assertIn(label,file.read_text(encoding='utf-8'))
   article=Page(ROOT/lang/'actualites/demo-itch-io/index.html')
   self.assertTrue(any(s.get('datePublished')=='2026-11-20' for s in article.schemas))
if __name__=='__main__':unittest.main(verbosity=2)
