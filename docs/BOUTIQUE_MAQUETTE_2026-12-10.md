# Youthseiko Shop — maquette intégrée

Maquette de direction artistique de la boutique, déplacée dans le vrai dépôt sous
`fr/boutique/`. **Aucun paiement, aucun backend branché, aucune donnée envoyée.**
Les prix sont fictifs et les pages sont en `noindex, nofollow`.

## Voir la maquette

```powershell
python -m http.server 8771
```

Puis <http://127.0.0.1:8771/fr/boutique/>. La maquette est volontairement **non liée**
depuis la navigation du site : on l'ouvre par URL directe jusqu'à la mise en place du
paiement réel.

## Pages

| Fichier | Rôle |
| --- | --- |
| `fr/boutique/index.html` | Accueil boutique : hero, nouveautés, collections par jeu, précommande, newsletter |
| `fr/boutique/produit.html?p=<slug>` | Fiche produit : galerie, variantes, stock, ajout au panier |
| `fr/boutique/panier.html` | Panier, récapitulatif, tunnel de commande **simulé** |
| `fr/boutique/merci.html` | Page de retour Stripe (aperçu), vide le panier local |

Slugs : `tee-mirai`, `poster-heart`, `tote-babylone`, `mug-century`, `stickers-yuki`,
`artbook-wave1`, `porte-cle-milky-candy`.

Le porte-clé **Milky-Candy — DON'T BLINK, DARLING** est un produit « Bientôt disponible » :
prix à venir, non achetable, précommandes annoncées pour le **14 février 2027**.
Dimensions : 130 × 80 mm. Il est aussi présenté dans la section Goodies de la fiche
`/fr/jeux/dont-blink-darling/`.

## Ce qui est simulé

- **Panier** : `localStorage` (`ys-shop-cart-v1`), partagé entre les pages.
- **Paiement** : le bouton « Simuler le paiement » ne fait aucun appel réseau.
- **Emails** : la timeline de confirmation est une illustration.
- **Stock** : valeurs décoratives, pas de décrément réel.
- **Prix** : fictifs, TVA incluse.

## Ce qui est réel

- HTML/CSS/JS sans dépendance (hors polices Google), lisible sans build.
- Responsive de 320 px à 1440 px.
- Lighthouse local : accessibilité 100, bonnes pratiques 100, SEO 100.
- Navigation clavier, `<dialog>` natif (Échap, focus piégé), `aria-live` sur le panier,
  `prefers-reduced-motion`.
- Typographie française (espaces insécables avant `» ! ? : ;`), prix au format `12,90 €`.

## Direction artistique

- Base crème + encre, avec un **code couleur par jeu** : MIRAI rose néon, HEART rose/or,
  BABYLONE bleu glacé, CENTURY jaune/violet.
- Ombres dures, badges « précommande / en stock / nouveau », collage en hero.
- Boutons principaux roses avec **texte encre** (contraste AA), pas de blanc sur rose.
- La palette réutilise les jetons existants du site (`--rose-vif`, `--bleu-ciel`,
  `--jaune`, `--lavande`) pour une fusion progressive.

## Décor animé

- **Étoiles violettes à 4 branches** en rotation lente : une couche fixe de 9 étoiles
  sur tout le site, plus des champs locaux dans les étapes de précommande, le bandeau
  newsletter et le pied de page (variante lavande sur fond sombre).
- Le **logo** est un caddie dont le panier contient l'étoile rose du studio, avec une
  pulsation discrète de l'étoile et un léger flottement du caddie.
- Tout est `aria-hidden` et `pointer-events: none`, désactivé avec
  `prefers-reduced-motion`. Sur mobile, seules 5 étoiles d'ambiance restent visibles.

## Limites assumées

- Les visuels produits sont des **SVG générés** (t-shirt, poster, tote, mug, sticker,
  livre), pas des photos : ils valident la direction, pas le rendu final.
- BABYLONE et CENTURY n'ont pas encore d'illustration officielle : cube et soleil
  provisoires.
- Interface en français uniquement pour cette maquette ; EN/JA à produire.
- Pas de recherche, pas de filtres, pas de compte client, pas de codes promo.
- Le back-office (produits, stock, commandes) n'est pas encore construit.

## Suite

Voir `docs/BOUTIQUE_2026-12-10.md` : schéma Supabase, fonctions Edge
`create-checkout` / `stripe-webhook`, étapes de déploiement et prérequis légaux.
