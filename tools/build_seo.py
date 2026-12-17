"""Generate crawlable FR/EN/JA pages from public index.html and the translation catalogue.
No dependencies. Run after build_i18n.py; --check detects stale published artifacts.
"""
from pathlib import Path
from html.parser import HTMLParser
from html import escape
from copy import deepcopy
from datetime import date
import argparse,json,re,io,zipfile
ROOT=Path(__file__).resolve().parents[1]
BASE='https://youthseiko.github.io'
LASTMOD=date.today().isoformat()
LANGS=('fr','en','ja')
VOID=set('area base br col embed hr img input link meta param source track wbr'.split())
CAT={re.sub(r'\s+',' ',r[0]).strip():r for r in json.loads((ROOT/'assets/i18n/catalogue.json').read_text(encoding='utf-8'))}
def norm(s):return re.sub(r'\s+',' ',s).strip()
def tr(s,lang):
 key=norm(s)
 if key not in CAT:return s
 return re.sub(r'\S(?:.*\S)?',lambda m:CAT[key][LANGS.index(lang)],s,flags=re.S) if key else s
class Node:
 def __init__(self,tag,attrs=(),children=()):self.tag=tag;self.attrs=dict(attrs);self.children=list(children)
 def walk(self):
  yield self
  for c in self.children:
   if isinstance(c,Node):yield from c.walk()
 def text(self):return ''.join(c.text() if isinstance(c,Node) else c for c in self.children)
 def html(self):
  if self.tag=='root':return ''.join(render(c) for c in self.children)
  a=''.join(' '+k+(('="'+escape(v,quote=True)+'"') if v is not None else '') for k,v in self.attrs.items())
  if self.tag in VOID:return '<'+self.tag+a+'>'
  body=''.join(self.children) if self.tag in ('script','style') else ''.join(render(c) for c in self.children)
  return '<'+self.tag+a+'>'+body+'</'+self.tag+'>'
def render(n):return n.html() if isinstance(n,Node) else escape(n,quote=False)
class Tree(HTMLParser):
 def __init__(self,s):super().__init__(convert_charrefs=True);self.root=Node('root');self.stack=[self.root];self.feed(s)
 def handle_starttag(self,t,a):
  n=Node(t,a);self.stack[-1].children.append(n)
  if t not in VOID:self.stack.append(n)
 def handle_startendtag(self,t,a):self.handle_starttag(t,a);self.handle_endtag(t) if t not in VOID else None
 def handle_endtag(self,t):
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i].tag==t:self.stack=self.stack[:i];break
 def handle_data(self,s):self.stack[-1].children.append(s)
def find(root,**attrs):return next(n for n in root.walk() if all(n.attrs.get(k)==v for k,v in attrs.items()))
def remove(root,pred):
 for n in list(root.walk()):n.children=[c for c in n.children if not(isinstance(c,Node) and pred(c))]
def absolute(root):
 for n in root.walk():
  for k,v in list(n.attrs.items()):
   if not isinstance(v,str):continue
   # srcset itself starts with "assets/": rewrite every candidate, not just the first.
   if k=='srcset':n.attrs[k]=re.sub(r'(^|,\s*)assets/',r'\1/assets/',v)
   elif k=='style':n.attrs[k]=v.replace('url(assets/','url(/assets/').replace("url('assets/","url('/assets/")
   elif v.startswith('assets/'):n.attrs[k]='/'+v
  if n.attrs.get('target')=='_blank':n.attrs['rel']='noopener noreferrer'
def localize(root,lang,blocked=False):
 blocked=blocked or root.tag in ('script','style','noscript') or 'data-no-i18n' in root.attrs
 if blocked:return
 for k in ['aria-label','title','alt','data-alt']:
  if root.attrs.get(k):root.attrs[k]=tr(root.attrs[k],lang)
 for i,c in enumerate(root.children):
  if isinstance(c,Node):localize(c,lang)
  else:root.children[i]=tr(c,lang)
def link(route,lang):return '/'+lang+'/'+(route+'/' if route else '')
def alternates(route):return '\n'.join(f'<link rel="alternate" hreflang="{l}" href="{BASE+link(route,t)}">' for l,t in [('fr','fr'),('en','en'),('ja','ja'),('x-default','fr')])
def flags(lang,route):
 switch=deepcopy(find(SOURCE,id='language-switcher'));switch.attrs.pop('hidden',None);switch.attrs['aria-label']=tr(switch.attrs.get('aria-label','Choisir la langue'),lang)
 for n in switch.children:
  if not isinstance(n,Node) or 'data-language' not in n.attrs:continue
  target=n.attrs['data-language'];n.tag='a';n.attrs.pop('type',None);n.attrs.pop('aria-pressed',None);n.attrs['href']=link(route,target)
  if target==lang:n.attrs['aria-current']='page'
 return switch.html()
def org():return {'@type':'Organization','@id':BASE+'/#organization','name':'Youthseiko','url':BASE+'/','logo':BASE+'/assets/img/studio-mark.png'}
def metadata(title,desc,lang,route,graph,kind='website',image='/assets/img/og-image.png'):
 url=BASE+link(route,lang);schema={'@context':'https://schema.org','@graph':[org(),*graph]}
 return f'''<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{escape(title)}</title>
<meta name="description" content="{escape(desc,quote=True)}"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="{url}">{alternates(route)}
<meta property="og:site_name" content="Youthseiko"><meta property="og:title" content="{escape(title,quote=True)}"><meta property="og:description" content="{escape(desc,quote=True)}"><meta property="og:type" content="{kind}"><meta property="og:url" content="{url}"><meta property="og:locale" content="{dict(fr='fr_FR',en='en_GB',ja='ja_JP')[lang]}"><meta property="og:image" content="{BASE+image}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{escape(title,quote=True)}"><meta name="twitter:description" content="{escape(desc,quote=True)}"><meta name="twitter:image" content="{BASE+image}"><meta name="theme-color" content="#FFB6D5">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800&amp;family=Nunito:wght@400;600;700;800&amp;display=swap" rel="stylesheet"><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/assets/css/style.css?v=20261217-4"><link rel="stylesheet" href="/assets/css/i18n.css?v=20261114-1"><link rel="stylesheet" href="/assets/css/acte1-release.css?v=20261112-1"><link rel="stylesheet" href="/assets/css/yuki-launch.css?v=20261029-1"><link rel="stylesheet" href="/assets/css/seo.css?v=20261114-2">
<script type="application/ld+json">{json.dumps(schema,ensure_ascii=False).replace('<', chr(92)+'u003c')}</script>'''
SOURCE=Tree((ROOT/'index.html').read_text(encoding='utf-8')).root
GAMES=[('mirai','project-mirai','PROJECT MIRAI'),('heart','les-ex-de-lau-dela','Les EX de l’au-delà'),('babylone','project-babylone','PROJECT BABYLONE'),('century','project-century','PROJECT CENTURY'),('dont-blink-darling','dont-blink-darling',"DON'T BLINK, DARLING")]
NOTES=[('bienvenue','un-masque-plusieurs-univers'),('mirai','mirai-le-confort-en-portrait'),('heart','quatre-rencontres-beaucoup-de-repartie')]
NEWS=[('dont-blink-darling','dont-blink-darling'),('itch-demo','demo-itch-io'),('acte1-release','demo-acte-1-microsoft-store'),('yuki-halloween','yuki-desktop-halloween'),('yuki-life','yuki-3d-et-desktop'),('mirai-android','mirai-premiers-tests-android')]
ROUTES=['']+['jeux/'+x[1] for x in GAMES]+['carnet']+['carnet/'+x[1] for x in NOTES]+['actualites']+['actualites/'+x[1] for x in NEWS]+['presse','pages']
TITLES={}
PUBLIC={}
for key,slug,name in GAMES:
 body=deepcopy(next(n for n in find(SOURCE,id='modal-'+key).walk() if 'modal-body' in n.attrs.get('class','').split()));body.tag='div';body.attrs={'class':'seo-content project--'+key+(' dbd-showcase' if key=='dont-blink-darling' else '')};remove(body,lambda n:'data-close' in n.attrs or 'data-secret-control' in n.attrs)
 for n in body.walk():
  if n.tag=='button' and 'data-lightbox' in n.attrs:
   n.tag='a';n.attrs['href']='/'+n.attrs.pop('data-lightbox').lstrip('/');n.attrs.pop('type',None)
 heading=next(n for n in body.walk() if n.tag=='h2');heading.tag='h1'
 for n in body.walk():
  if n.tag=='h3':n.tag='h2'
 lead=[n for n in body.children if isinstance(n,Node) and (n.tag=='h1' or n.attrs.get('class') in ('modal-status','modal-sub'))]
 body.children=lead+[n for n in body.children if not any(n is h for h in lead)]
 PUBLIC['jeux/'+slug]=body
for prefix,items in [('carnet',NOTES),('actualites',NEWS)]:
 for key,slug in items:
  body=deepcopy(find(SOURCE,id=('note-yu-' if prefix=='carnet' else 'news-')+key));body.attrs['class']='seo-content';remove(body,lambda n:n.attrs.get('class')=='seo-detail-link')
  h=next(n for n in body.walk() if n.tag in ('h3','h4'));h.tag='h1'
  # The homepage heading links to this page; the page heading itself is plain text.
  if len(h.children)==1 and isinstance(h.children[0],Node) and h.children[0].tag=='a':h.children=h.children[0].children
  PUBLIC[prefix+'/'+slug]=body

SEO_TITLES={
 ('jeux/les-ex-de-lau-dela','fr'):"💗 Les EX de l’au-delà — Visual novel romance · Démo PC | Youthseiko",
 ('jeux/les-ex-de-lau-dela','en'):"💗 Les EX de l’au-delà — Romance visual novel · Free PC demo | Youthseiko",
}
SEO_DESCS={
 ('jeux/project-mirai','fr'):"Project MIRAI est un shooter arcade vertical sur Android : incarnez Akari, esquivez, tirez et affrontez un boss dans un univers anime organique.",
 ('jeux/project-mirai','en'):"Project MIRAI is a vertical arcade shooter for Android: play Akari, dodge, shoot and face a two-phase boss in a vivid organic anime world.",
 ('jeux/project-mirai','ja'):"『PROJECT MIRAI』は、アカリとなって戦うAndroid向け縦スクロール・アーケードシューター。敵をかわし、撃ち、ボスに挑む、有機的なアニメ世界のプロトタイプ。",
 ('jeux/project-babylone','fr'):"Project BABYLONE est un action-RPG Metroidvania en conception : explorez un complexe de cubes infini, résolvez ses secrets et trouvez la sortie.",
 ('jeux/project-babylone','en'):"Project BABYLONE is an action-RPG Metroidvania in concept development: explore an endless cube complex, solve its secrets and find the exit.",
 ('jeux/project-babylone','ja'):"『PROJECT BABYLONE』は構想中のアクションRPG／メトロイドヴァニア。無限に広がる立方体の複合施設を探索し、秘密を解き、出口を見つけよう。",
 ('jeux/project-century','fr'):"Project CENTURY est un visual novel de simulation et gestion en conception : gérez le quotidien, le budget et une relation qui évolue.",
 ('jeux/project-century','en'):"Project CENTURY is a visual novel with simulation and management elements in concept development: manage daily life, your budget and a growing relationship.",
 ('jeux/project-century','ja'):"『PROJECT CENTURY』は構想中のビジュアルノベル／シミュレーション。日々の暮らしと家計をやりくりし、大切な人との関係を見守る物語。",
 ('jeux/dont-blink-darling','fr'):"DON'T BLINK, DARLING mêle romance et horreur psychologique dans un duel de regard avec Mimi, fille-chat rose. Prototype jouable sur PC Windows.",
 ('jeux/dont-blink-darling','en'):"DON'T BLINK, DARLING blends romance and psychological horror in a staring duel with pink catgirl Mimi. Playable prototype on Windows PC, optional webcam.",
 ('jeux/dont-blink-darling','ja'):"『DON'T BLINK, DARLING』は、ピンクの猫耳ミミとにらめっこで対決するロマンス×サイコホラーのプロトタイプ。Windows PC向け、カメラは任意。",
 ('actualites','fr'):"Toutes les actualités de Youthseiko : sorties de démos, prototypes, nouveaux jeux et coulisses du studio indépendant, en français.",
 ('actualites','en'):"All Youthseiko news: demo releases, prototypes, new games and behind-the-scenes updates from the independent game studio.",
 ('actualites','ja'):"Youthseikoの最新ニュース。体験版の公開、プロトタイプの進捗、新作発表、スタジオの制作風景をお届けします。",
 ('actualites/demo-acte-1-microsoft-store','fr'):"La démo ACTE 1 de Les EX de l’au-delà est disponible sur Microsoft Store pour PC Windows : rencontrez les quatre héroïnes et faites vos premiers choix à Aozora.",
 ('actualites/demo-acte-1-microsoft-store','en'):"The ACT 1 demo of Les EX de l’au-delà is out on Microsoft Store for Windows PC. Meet the four heroines and make your first choices at Aozora High, free.",
 ('actualites/demo-acte-1-microsoft-store','ja'):"『Les EX de l’au-delà』ACTE 1体験版がMicrosoft Storeで配信中。Windows PC向けに無料で、青空高校で4人のヒロインと出会い、最初の選択を体験できます。",
 ('actualites/demo-itch-io','fr'):"La démo ACTE 1 de Les EX de l’au-delà arrive aussi sur itch.io : téléchargez-la pour PC Windows et découvrez le visual novel romantique de Youthseiko.",
 ('actualites/demo-itch-io','en'):"The ACT 1 demo of Les EX de l’au-delà is also available on itch.io for Windows PC. Try Youthseiko’s romance visual novel and meet its four heroines.",
 ('actualites/demo-itch-io','ja'):"『Les EX de l’au-delà』ACTE 1体験版がitch.ioにも登場。Windows PC向けに配信中で、4人のヒロインとの恋愛ビジュアルノベルを無料で楽しめます。",
 ('actualites/dont-blink-darling','fr'):"DON'T BLINK, DARLING rejoint la W1 : un duel de regard entre romance et horreur psychologique porté par Mimi. Prototype 0.13.2 jouable sur PC Windows.",
 ('actualites/dont-blink-darling','en'):"Youthseiko unveils DON'T BLINK, DARLING, a staring duel between romance and psychological horror starring Mimi. Prototype 0.13.2 is playable on Windows PC.",
 ('actualites/dont-blink-darling','ja'):"スタジオに5つ目の扉が加わります。ロマンスとサイコホラーが交差する、ミミが主役のにらめっこ対決『DON'T BLINK, DARLING』。プロトタイプ0.13.2はWindows PCでプレイ可能。",
 ('actualites/mirai-premiers-tests-android','ja'):"『PROJECT MIRAI』のAndroid向けテストプレイがスタート。アカリとなって縦画面のアーケードバトルを楽しむ、初期プロトタイプの手応えをお届けします。",
 ('actualites/yuki-3d-et-desktop','fr'):"Yuki sort du cadre : études 3D, version animée et application Windows où la mascotte du studio se promène sur votre bureau, en trois langues.",
 ('actualites/yuki-3d-et-desktop','en'):"Yuki steps out of the frame: 3D studies, an animated version and a Windows desktop app where the studio mascot wanders across your screen in three languages.",
 ('actualites/yuki-3d-et-desktop','ja'):"Yukiが画面の枠を飛び出します。3Dスタディ、アニメーション版、そしてWindowsデスクトップを歩き回るアプリ。スタジオのマスコットを3言語でお届け。",
 ('actualites/yuki-desktop-halloween','fr'):"Yuki Desktop 2D fête Halloween : sa version 2D se promène sur votre bureau Windows, gratuitement et sans achats intégrés. Voix japonaise optionnelle.",
 ('actualites/yuki-desktop-halloween','en'):"Yuki Desktop 2D arrives for Halloween: her little 2D self wanders across your Windows desktop, free with no in-app purchases and optional Japanese voice.",
 ('actualites/yuki-desktop-halloween','ja'):"ハロウィンに合わせて『Yuki Desktop 2D』が登場。小さくなったユキがWindowsデスクトップを歩き回る無料アプリ。アプリ内課金なし、日本語音声は任意です。",
 ('carnet','fr'):"Le Carnet de YU : notes de développement, idées d’écriture et réflexions du créateur de Youthseiko sur ses jeux et ses univers.",
 ('carnet','en'):"YU’s Journal: development notes, writing ideas and reflections from the Youthseiko creator about her games and worlds.",
 ('carnet','ja'):"『YUの開発ノート』。Youthseikoのクリエイターが、ゲーム制作のメモや執筆のアイデア、世界観への思いを綴ります。",
 ('carnet/mirai-le-confort-en-portrait','fr'):"YU raconte comment le confort en portrait guide MIRAI : lisibilité, commandes tactiles et gestes simples pour garder le plaisir de jouer.",
 ('carnet/mirai-le-confort-en-portrait','en'):"YU explains how portrait comfort shapes MIRAI: readable action, simple touch controls and ergonomics that keep mobile play enjoyable.",
 ('carnet/quatre-rencontres-beaucoup-de-repartie','fr'):"« Avec HEART, j’ai envie qu’une réplique donne envie de lire la suivante. » YU partage ses idées d’écriture pour Les EX de l’au-delà.",
 ('carnet/quatre-rencontres-beaucoup-de-repartie','en'):"“With HEART, I want each line to make you want to read the next.” YU shares her writing ideas for Les EX de l’au-delà and its four heroines.",
 ('carnet/un-masque-plusieurs-univers','fr'):"« Le plus difficile avec plusieurs univers en tête ? Accepter qu’une idée attende son tour. » YU raconte comment elle organise ses projets créatifs.",
 ('carnet/un-masque-plusieurs-univers','en'):"“The hardest part of having several worlds in mind? Letting an idea wait its turn.” YU shares how she organises her creative projects and keeps them moving.",
 ('pages','fr'):"Toutes les pages de Youthseiko : accueil, fiches de jeux, actualités, carnet de YU, dossier de presse et pages presse en français, anglais et japonais.",
 ('pages','en'):"All Youthseiko pages: home, game pages, news, YU’s journal, press and media kit in French, English and Japanese.",
 ('pages','ja'):"Youthseikoの全ページ一覧。ホーム、ゲーム紹介、ニュース、YUの開発ノート、プレス向け情報を掲載しています。",
 ('presse','fr'):"Dossier de presse Youthseiko : logos, visuels de MIRAI, Les EX de l’au-delà et DON'T BLINK, DARLING, cartes souvenir, captures et fiches FR/EN/JA.",
 ('presse','en'):"Youthseiko press kit: logos, MIRAI, Les EX de l’au-delà and DON'T BLINK, DARLING artwork, souvenir cards, gameplay screenshots and FR/EN/JA fact sheets.",
 ('presse','ja'):"Youthseikoのプレスキット。ロゴ、MIRAI、Les EX de l’au-delà、DON'T BLINK, DARLINGのビジュアル、思い出カード、ゲーム画面、仏英日の紹介資料を収録。",
}
def title_for(route,lang):
 if (route,lang) in SEO_TITLES:return SEO_TITLES[(route,lang)]
 if route in PUBLIC:
  h=next(n for n in PUBLIC[route].walk() if n.tag=='h1');name=norm(localized(h,lang).text())
  if route=='jeux/les-ex-de-lau-dela':name+=' — '+{'fr':'Visual novel romance · Démo gratuite PC Windows','en':'Romance visual novel · Free Windows PC demo','ja':'恋愛ビジュアルノベル · Windows PC無料体験版'}[lang]
  elif route=='jeux/project-mirai':name+=' — '+{'fr':'Shooter arcade · Prototype Android','en':'Arcade shooter · Android prototype','ja':'アーケードシューティング · Androidプロトタイプ'}[lang]
  if route in ('jeux/project-babylone','jeux/project-century','jeux/dont-blink-darling'):
   tags=[norm(n.text()) for n in localized(PUBLIC[route],lang).walk() if n.tag=='li']
   if tags:name+=' — '+' · '.join(tags[:2])
  return name+' | Youthseiko'
 return {'carnet':tr('Le Carnet de YU',lang),'actualites':tr('Actualités',lang),'presse':tr('Presse et médias',lang),'pages':tr('Toutes les pages',lang)}.get(route,'Youthseiko')+' | Youthseiko'
def localized(node,lang):
 n=deepcopy(node);localize(n,lang);return n

def adapt_body(body,lang):
 body=localized(body,lang);absolute(body)
 for n in body.walk():
  cls=n.attrs.get('class','').split();n.attrs['class']=' '.join(c for c in cls if c!='reveal') if cls else n.attrs.get('class','')
  href=n.attrs.get('href','')
  if 'data-seo-key' in n.attrs:n.attrs['href']=link(n.attrs['data-seo-key'],lang)
  elif href.startswith('#project-'):
   key=href.removeprefix('#project-');slug=next((s for k,s,_ in GAMES if k==key),None)
   n.attrs['href']=link('jeux/'+slug,lang) if slug else link('',lang)+href
  elif href.startswith('#') and 'dbd-showcase' not in body.attrs.get('class','').split():n.attrs['href']=link('',lang)+href
 return body

def list_html(routes,lang):return '<ul class="seo-list">'+''.join(f'<li><a href="{link(r,lang)}">{escape(title_for(r,lang).removesuffix(" | Youthseiko"))}</a></li>' for r in routes)+'</ul>'
PRESS={
 'fr':('Logos, visuels publics et liens officiels pour découvrir les jeux indépendants de Youthseiko.','Cinq projets, une première salve : W1 · 2026–2027. La démo ACTE 1 de Les EX de l’au-delà est disponible sur Microsoft Store pour PC Windows. MIRAI et DON\'T BLINK, DARLING sont des prototypes en test ; BABYLONE et CENTURY sont en conception.','Le dossier contient uniquement des éléments déjà publics : logos du studio, illustrations de MIRAI et des EX de l’au-delà, visuel de DON\'T BLINK, DARLING, cinq cartes souvenir de Mimi, cinq captures de gameplay des EX (0.2.13-dev), miniature officielle du trailer et fiches de présentation FR/EN/JA.','Crédits : Youthseiko. Pour les interviews et les conditions de réutilisation des visuels, contactez le studio.'),
 'en':('Logos, public artwork and official links to discover Youthseiko’s independent games.','Five projects, one first wave: W1 · 2026–2027. The ACT 1 demo of Les EX de l’au-delà is available on Microsoft Store for Windows PC. MIRAI and DON\'T BLINK, DARLING are prototypes in testing; BABYLONE and CENTURY are in concept development.','The kit contains public materials only: studio logos, MIRAI and Les EX de l’au-delà artwork, a DON\'T BLINK, DARLING visual, five Mimi souvenir cards, five gameplay screenshots from Les EX (0.2.13-dev), the official trailer thumbnail and FR/EN/JA fact sheets.','Credits: Youthseiko. Contact the studio for interviews and terms for reusing the artwork.'),
 'ja':('Youthseikoのインディーゲームを紹介する、ロゴ、公開ビジュアル、公式リンク。','5つのプロジェクトによる第一弾、W1 · 2026–2027。「Les EX de l’au-delà」のACTE 1体験版は、Windows PC向けにMicrosoft Storeで配信中。MIRAIとDON\'T BLINK, DARLINGはテスト中のプロトタイプ、BABYLONEとCENTURYは構想段階です。','キットには公開済みの素材のみを収録しています。スタジオロゴ、MIRAIとLes EX de l’au-delàのイラスト、DON\'T BLINK, DARLINGのビジュアル、ミミの思い出カード5点、Les EXのゲーム画面5点（0.2.13-dev）、公式トレーラーのサムネイル、仏・英・日の紹介資料が含まれます。','クレジット：Youthseiko。取材や画像の再利用条件については、スタジオにお問い合わせください。')}
PRESS_VISUALS=[
 ('assets/img/studio-mark.png',512,512,{'fr':'Logo du studio Youthseiko','en':'Youthseiko studio logo','ja':'Youthseikoスタジオのロゴ'}),
 ('assets/img/project-mirai-1200.webp',1200,1200,{'fr':'Illustration publique de MIRAI','en':'Public MIRAI artwork','ja':'MIRAIの公開イラスト'}),
 ('assets/img/project-heart-1200.webp',1200,800,{'fr':'Illustration publique des EX de l’au-delà','en':'Public Les EX de l’au-delà artwork','ja':'Les EX de l’au-delàの公開イラスト'}),
 ('assets/img/dont-blink-1200.webp',1200,675,{'fr':'Visuel public de DON\'T BLINK, DARLING','en':'Public DON\'T BLINK, DARLING visual','ja':'DON\'T BLINK, DARLINGの公開ビジュアル'}),
]
PRESS_KIT_ASSETS=['assets/img/studio-mark.svg','assets/img/studio-mark.png','assets/img/og-image.png','assets/img/project-mirai-1200.webp','assets/img/project-heart-1200.webp','assets/img/dont-blink-1200.webp','assets/img/acte1-trailer.jpg','assets/media/les-ex/screens/heroines-1600.webp','assets/media/les-ex/screens/hana-1600.webp','assets/media/les-ex/screens/rei-1600.webp','assets/media/les-ex/screens/boutique-1600.webp','assets/media/les-ex/screens/mystere-1600.webp','assets/media/dont-blink/souvenirs/mimi-rendez-vous.webp','assets/media/dont-blink/souvenirs/mimi-only-me.webp','assets/media/dont-blink/souvenirs/mimi-devotion.webp','assets/media/dont-blink/souvenirs/mimi-arcade-kimono.webp','assets/media/dont-blink/souvenirs/mimi-arcade-surprise.webp']

def page(route,lang):
 title=title_for(route,lang);url=BASE+link(route,lang);graph=[];image='/assets/img/og-image.png';kind='website'
 game=next((key for key,slug,_ in GAMES if route=='jeux/'+slug),'')
 theme='<link rel="stylesheet" href="/assets/css/game-pages.css?v=20261217-1">' if game else ''
 if game=='heart':theme+='<script src="/assets/js/heart-page.js?v=20261114-1" defer></script>'
 if game=='dont-blink-darling':theme+='<link rel="stylesheet" href="/assets/css/dont-blink-showcase.css?v=20261217-2">'
 body_class='seo-page'+(' game-page' if game else '')+(' ex-page' if game=='heart' else '')
 if route in PUBLIC:
  body=adapt_body(PUBLIC[route],lang)
  paragraphs=[norm(n.text()) for n in body.walk() if n.tag=='p' and len(norm(n.text()))>70]
  desc=(paragraphs[0] if paragraphs else title)[:180]
  desc=SEO_DESCS.get((route,lang),desc)
  pic=next((n.attrs['src'] for n in body.walk() if n.tag=='img' and n.attrs.get('src')),None)
  if pic:image=pic
  if game=='heart':image='/assets/media/les-ex/screens/heroines-1600.webp'
  h=norm(next(n for n in body.walk() if n.tag=='h1').text())
  if route.startswith('jeux/'):
   schema={'@type':'VideoGame','@id':url+'#game','name':h,'url':url,'description':desc,'inLanguage':lang,'publisher':{'@id':BASE+'/#organization'},'genre':[norm(n.text()) for n in body.walk() if n.tag=='li']}
   if route.endswith('les-ex-de-lau-dela'):schema.update(operatingSystem='Windows',gamePlatform='PC',offers={'@type':'Offer','price':'0','priceCurrency':'EUR','url':'https://apps.microsoft.com/detail/9NKH7Z996H68'},sameAs=['https://apps.microsoft.com/detail/9NKH7Z996H68'])
   if route.endswith('project-mirai'):schema.update(operatingSystem='Android',creativeWorkStatus='In development')
   if route.endswith(('project-babylone','project-century','dont-blink-darling')):schema['creativeWorkStatus']='In development'
   graph.append(schema)
  else:
   kind='article';time=next((n.attrs.get('datetime') for n in body.walk() if n.tag=='time'),None)
   schema={'@type':'BlogPosting' if route.startswith('carnet/') else 'NewsArticle','headline':h,'description':desc,'url':url,'mainEntityOfPage':url,'inLanguage':lang,'image':BASE+image,'publisher':{'@id':BASE+'/#organization'},'author':{'@type':'Person','name':'YU'} if route.startswith('carnet/') else {'@id':BASE+'/#organization'}}
   if time:schema['datePublished']=time
   graph.append(schema)
  content=body.html()
  if game=='heart':
   from heart_page import render as render_heart
   content=render_heart(lang)
 elif route=='presse':
  desc=SEO_DESCS.get((route,lang),PRESS[lang][0])
  content=f'<h1>{escape(tr("Presse et médias",lang))}</h1>'+''.join('<p>'+escape(t)+'</p>' for t in PRESS[lang])+f'<p><a class="btn btn-primary" href="/assets/press/youthseiko-press-kit.zip" download>{escape(tr("Télécharger le dossier de presse",lang))}</a></p><p><a href="mailto:youthseiko@gmail.com">youthseiko@gmail.com</a></p>'+list_html(['jeux/'+s for _,s,_ in GAMES],lang)+'<p><a href="https://youtu.be/mtY2pzi8atQ" target="_blank" rel="noopener noreferrer">YouTube · Les EX de l’au-delà</a></p>'
  gallery='<div class="seo-press-grid">'+''.join(f'<figure><a href="/{path}" download><img src="/{path}" alt="{escape(label,quote=True)}" width="{w}" height="{h}" loading="lazy"><figcaption>{escape(label)}</figcaption></a></figure>' for path,w,h,labels in PRESS_VISUALS for label in [labels[lang]])+'</div>'
  content+=gallery
 else:
  routes=([r for r in PUBLIC if r.startswith(route+'/')] if route in ('carnet','actualites') else [r for r in ROUTES if r and r!='pages'])
  desc=SEO_DESCS.get((route,lang),title.removesuffix(' | Youthseiko')+' — Youthseiko · W1 · 2026–2027')
  content='<h1>'+escape(title.removesuffix(' | Youthseiko'))+'</h1>'+list_html(routes,lang)
 graph.append({'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':tr('Accueil',lang),'item':BASE+link('',lang)},{'@type':'ListItem','position':2,'name':title.removesuffix(' | Youthseiko'),'item':url}]})
 shop_nav=f'<a class="nav-shop" href="{link("boutique","fr")}">Boutique</a>' if lang=='fr' else ''
 nav=shop_nav+'<a class="community-entry" href="'+link('communaute',lang)+'">'+escape(tr('Mon espace',lang))+'</a>'+''.join(f'<a href="{href}">{escape(label)}</a>' for href,label in [(link('',lang)+'#projets',tr('Jeux',lang)),(link('carnet',lang),tr('Le Carnet de YU',lang)),(link('presse',lang),tr('Presse et médias',lang))])
 return f'''<!doctype html><html lang="{lang}" data-static-language><head>{metadata(title,desc,lang,route,graph,kind,image)}{theme}</head><body class="{body_class}" data-game="{game}"><a class="skip-link" href="#content">{escape(tr('Aller au contenu',lang))}</a><header class="site-header"><div class="nav-inner"><a class="brand" href="{link('',lang)}"><span class="brand-mark" aria-hidden="true">✦</span> YOUTHSEIKO</a><nav class="seo-nav">{nav}</nav>{flags(lang,route)}</div></header><main id="content" class="seo-main"><nav aria-label="{escape(tr('Accueil',lang))}"><a href="{link('',lang)}">{escape(tr('Accueil',lang))}</a> / <span>W1 · 2026–2027</span></nav>{content}</main><footer class="site-footer"><div class="container"><a href="{link('pages',lang)}">{escape(tr('Toutes les pages',lang))}</a> · <a href="mailto:youthseiko@gmail.com">youthseiko@gmail.com</a><p>© 2026 Youthseiko</p></div></footer><p id="language-status" class="language-status" data-no-i18n></p><script src="/assets/js/seo-page.js?v=20261114-1" defer></script><script src="/assets/js/acte1-release.js?v=20261112-1" defer></script><script src="/assets/js/yuki-launch.js?v=20261029-1" defer></script><script src="/assets/js/i18n-catalogue.js?v=20261217-4" defer></script><script src="/assets/js/i18n.js?v=20261114-1" defer></script>{'<script src="/assets/js/dbd-gallery.js?v=20261217-1" defer></script>' if game=='dont-blink-darling' else ''}<script src="/assets/js/community-config.js" defer></script><script src="/assets/js/community-nav.js?v=20261116-1" defer></script></body></html>'''

def homepage(lang):
 doc=deepcopy(SOURCE);absolute(doc);localize(doc,lang)
 if lang!='fr':remove(doc,lambda n:'nav-shop' in n.attrs.get('class','').split() or 'footer-shop' in n.attrs.get('class','').split() or 'shop-hero' in n.attrs.get('class','').split())
 html=find(doc,lang='fr');html.attrs.update(lang=lang,**{'data-static-language':'','data-home':'true'})
 head=next(n for n in doc.walk() if n.tag=='head')
 for n in head.walk():
  if n.tag=='link' and n.attrs.get('rel')=='canonical':n.attrs['href']=BASE+link('',lang)
  if n.tag=='meta' and n.attrs.get('property')=='og:url':n.attrs['content']=BASE+link('',lang)
  if n.tag=='meta' and n.attrs.get('property')=='og:locale':n.attrs['content']={'fr':'fr_FR','en':'en_GB','ja':'ja_JP'}[lang]
  if n.tag=='meta' and n.attrs.get('name',n.attrs.get('property')) in ['description','og:title','og:description','og:image:alt','twitter:title','twitter:description']:n.attrs['content']=tr(n.attrs['content'],lang)
  if n.tag=='script' and n.attrs.get('type')=='application/ld+json':
   data=json.loads(n.text())
   def local_schema(v,key=''):
    if isinstance(v,dict):return {k:local_schema(x,k) for k,x in v.items()}
    if isinstance(v,list):return [local_schema(x,key) for x in v]
    if key=='inLanguage':return lang
    return tr(v,lang) if isinstance(v,str) and key in ('description','slogan','knowsAbout') else v
   n.children=[json.dumps(local_schema(data),ensure_ascii=False)]
 old=find(doc,id='language-switcher');new=Tree(flags(lang,'')).root.children[0]
 for n in doc.walk():n.children=[new if c is old else c for c in n.children]
 for n in doc.walk():
  if 'data-seo-key' in n.attrs:n.attrs['href']=link(n.attrs['data-seo-key'],lang)
 return '<!DOCTYPE html>\n'+doc.html()

def legacy_game_redirect(lang):
 target=link('jeux/les-ex-de-lau-dela',lang)
 message={'fr':'La page du jeu a changé d’adresse. Continuer vers Les EX de l’au-delà.', 'en':'The game page has moved. Continue to Les EX de l’au-delà.', 'ja':'ゲームページのアドレスが変更されました。Les EX de l’au-delàへ進む。'}[lang]
 return f'''<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Les EX de l’au-delà | Youthseiko</title><link rel="canonical" href="{BASE+target}"><meta name="robots" content="noindex, follow"><script>window.location.replace({json.dumps(target)} + window.location.search + window.location.hash);</script><meta http-equiv="refresh" content="0;url={target}"></head><body><p><a href="{target}">{escape(message)}</a></p></body></html>'''


def build():
 out={}
 for lang in LANGS:
  for route in ROUTES:out[link(route,lang).strip('/')+'/index.html']=(homepage(lang) if not route else page(route,lang)).encode('utf-8')
 for lang in LANGS:out[link('jeux/les-ex-de-lhaut-dela',lang).strip('/')+'/index.html']=legacy_game_redirect(lang).encode('utf-8')
 urls=[BASE+link(r,l) for l in LANGS for r in ROUTES]
 sitemap_bytes=('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'  <url><loc>{u}</loc><lastmod>{LASTMOD}</lastmod></url>\n' for u in urls)+'</urlset>\n').encode()
 out['sitemap.xml']=sitemap_bytes
 out['sitemap-2026.xml']=sitemap_bytes
 out['sitemap.txt']=('\n'.join(urls)+'\n').encode()
 kit=io.BytesIO()
 with zipfile.ZipFile(kit,'w',zipfile.ZIP_DEFLATED) as archive:
  for source in PRESS_KIT_ASSETS:
   info=zipfile.ZipInfo(Path(source).name.replace('-1600.webp','.webp'),date_time=(2026,12,17,0,0,0));payload=(ROOT/source).read_bytes()
   if source.endswith('.svg'):payload=payload.replace(b'\r\n',b'\n')
   archive.writestr(info,payload)
  for lang in LANGS:
   text='Youthseiko — W1 · 2026–2027\n\n'+'\n\n'.join(PRESS[lang])+'\n\n'+ '\n'.join(BASE+link('jeux/'+s,lang) for _,s,_ in GAMES)+'\nhttps://apps.microsoft.com/detail/9NKH7Z996H68\nhttps://youtu.be/mtY2pzi8atQ\nContact: youthseiko@gmail.com\n'
   archive.writestr(zipfile.ZipInfo('facts-'+lang+'.txt',date_time=(2026,12,17,0,0,0)),text.encode('utf-8'))
 out['assets/press/youthseiko-press-kit.zip']=kit.getvalue()
 return out
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args();outputs=build();stale=[]
 for name,data in outputs.items():
  dest=ROOT/name
  if args.check:
   actual=dest.read_bytes() if dest.exists() else None
   if actual is not None and dest.suffix in ('.html','.xml'):actual=actual.replace(b'\r\n',b'\n')
   if actual!=data:stale.append(name)
  else:dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
 if stale:raise SystemExit('Regenerate SEO pages: '+', '.join(stale))
 print(f'{len(LANGS)*len(ROUTES)} static pages, sitemap and press kit '+('current' if args.check else 'generated'))
