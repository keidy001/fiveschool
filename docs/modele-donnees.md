# Modèle de données : plateforme de votes et billetterie (type PRIMUD)

Basé sur l'analyse de voteprimud.com (25/11/2026). Le SQL complet est dans [supabase/migrations/20261126104829_init_schema.sql](../supabase/migrations/20261126104829_init_schema.sql).

## Ce que fait la plateforme observée

| Écran | Ce qu'on y voit | Entités concernées |
|---|---|---|
| Accueil | Édition « PRIMUD 11 », compte à rebours jusqu'au 29.11, billets, code vestimentaire | `editions`, `ticket_types`, `ticket_offers` |
| `/category/:slug` | Liste des nominés d'une catégorie avec leur % de voix | `categories`, `nominations`, `artists`, vue `category_results` |
| Fenêtre de vote | 7 packs (1 vote à 200 F … 1 000 votes à 200 000 F, ou nombre libre à 200 F/vote), Mobile Money (Wave, Orange, MTN) ou carte, n° de téléphone, CGV, lien et affiches à partager | `vote_packs`, `orders`, `order_vote_items`, `payments`, `nomination_assets` |
| Fenêtre billet | Formule 1 personne / À deux (−25 %), nombre de duos, nom du titulaire, un QR par personne | `ticket_offers`, `order_ticket_items`, `tickets` |
| `/purchases` | Achats « sur cet appareil », sans compte | `devices`, `orders` |
| `/account` | Espace votant : e-mail + code à 4 chiffres, historique, grades, carte de soutien. Compte ouvert au 1er achat | `customers`, `grades`, `pin_reset_tokens` |
| Règle CGV | Paiement contesté ou annulé : toutes les voix de la commande sont retirées et le numéro peut être bloqué | `votes.status = revoked`, `blocked_phones` |

## Diagramme

```mermaid
erDiagram
  EDITIONS ||--o{ CATEGORIES : contient
  EDITIONS ||--o{ VOTE_PACKS : propose
  EDITIONS ||--o{ TICKET_TYPES : vend
  EDITIONS ||--o{ SPONSORS : a
  CATEGORIES ||--o{ NOMINATIONS : regroupe
  SCHOOLS |o--o{ ARTISTS : "scolarise"
  ARTISTS ||--o{ NOMINATIONS : "est nominé"
  NOMINATIONS ||--o{ NOMINATION_ASSETS : affiches
  NOMINATIONS ||--|| NOMINATION_TOTALS : compteur
  TICKET_TYPES ||--o{ TICKET_OFFERS : formules

  CUSTOMERS ||--o{ DEVICES : utilise
  CUSTOMERS ||--o{ ORDERS : passe
  DEVICES ||--o{ ORDERS : "achats sur l'appareil"
  ORDERS ||--o{ ORDER_VOTE_ITEMS : lignes
  ORDERS ||--o{ ORDER_TICKET_ITEMS : lignes
  ORDERS ||--o{ PAYMENTS : tentatives
  PAYMENTS ||--o{ PAYMENT_EVENTS : webhooks

  ORDER_VOTE_ITEMS ||--|| VOTES : "crédite"
  NOMINATIONS ||--o{ VOTES : "reçoit"
  VOTE_PACKS ||--o{ ORDER_VOTE_ITEMS : "pack choisi"
  ORDER_TICKET_ITEMS ||--o{ TICKETS : "1 QR par personne"
  TICKET_OFFERS ||--o{ ORDER_TICKET_ITEMS : "formule"
```

## Choix de conception

1. **Artiste et nomination sont séparés.** Un artiste peut concourir dans plusieurs catégories et revenir l'année suivante. On vote pour une `nomination`, pas pour un `artist`.
2. **Le vote est payant, donc il passe par une commande.** `orders`, puis `payments`. Les voix ne sont créées dans `votes` qu'après confirmation du paiement par webhook, jamais au retour navigateur.
3. **Les voix forment un registre révocable.** Une ligne `votes` par ligne de commande payée. Un remboursement ou une contestation passe la ligne en `revoked` et un trigger décrémente le compteur. On garde l'historique, rien n'est supprimé.
4. **Les compteurs sont dénormalisés** (`nomination_totals`). Les pourcentages s'affichent en direct sans faire de `SUM` sur toute la table. La vue `category_results` calcule % et rang.
5. **Les prix sont figés dans la commande** (`amount`, `unit_price`). Modifier un pack ou un billet ne touche pas l'historique.
6. **Billet = personne.** Une formule a un nombre de `seats` (1, 2 ou 10). À la confirmation, on génère `quantity × seats` lignes `tickets`, chacune avec son QR (`code` = jeton signé) et un statut de contrôle à l'entrée (`checked_in_at`).
7. **Le compte est facultatif.** Un `device_id` anonyme (localStorage) suffit pour voir « Mes achats ». Le compte `customers` (e-mail + code à 4 chiffres haché, avec verrouillage après plusieurs échecs) rattache les achats de tous les appareils.
8. **Montants en entiers FCFA** (`XOF`, sans décimales). `currency` reste en colonne si d'autres devises arrivent un jour.
9. **Idempotence des paiements** : `unique (provider, provider_ref)` et `unique (provider, event_id)` empêchent de créditer deux fois les voix si le prestataire renvoie le même webhook.
10. **Les établissements forment une liste** (`schools` : nom, ville). `artists.school` contient le nom et y est relié : renommer un établissement met à jour ses candidats, et on ne peut pas supprimer un établissement qui en a. Un nom nouveau écrit dans une fiche rejoint la liste.
11. **Une catégorie peut être en duo** (`categories.is_duo`, par exemple Miss Play Boy) : une candidature réunit une fille et un garçon dans une seule fiche `artists`, dont le nom est « fille & garçon ». On vote pour le duo.

## Flux de vote

1. Le client crée une `order` (`kind = vote`, `pending`) et une `order_vote_items` (nomination, pack, voix, montant).
2. Une `payment` est créée chez le prestataire, et l'utilisateur est redirigé vers `checkout_url`.
3. Le webhook arrive : il est inscrit dans `payment_events`. On vérifie la signature, puis `payments.status = succeeded` et `orders.status = paid`.
4. Une ligne `votes` est insérée, et le trigger met à jour `nomination_totals`.
5. Si le client n'a pas de compte, on le crée ou on le rattache par e-mail, puis on met à jour `customers.total_votes`, qui détermine le grade.
6. En cas de contestation : `votes.status = revoked`, `orders.status = disputed`, et le numéro va dans `blocked_phones`.

## Extensions possibles

- `jury_scores` (jury_member, nomination, score) si le résultat final combine public et jury.
- `news` / `posts` pour une page d'actualités.
- `promo_codes` pour des réductions sur les billets.
- `share_clicks` pour mesurer les partages par lien de nomination (`share_slug`).
