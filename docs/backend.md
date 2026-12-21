# Backend des votes : temps réel et paiement

**Moyen de paiement : Orange Money, seul** (`PAYMENT_METHODS=orange_money`).

**Prestataire : Orange Money Mali, en contrat marchand direct** (`PAYMENT_PROVIDER=orange-money`). Le connecteur est écrit, mais il n'a jamais parlé au vrai serveur d'Orange : il attend les identifiants.

**Avant l'ouverture.** Tant que `PAYMENT_PROVIDER` est vide, les commandes sont refusées
(« Le paiement n'est pas encore ouvert ») et le reste du site fonctionne : candidats, totaux, direct.
Un connecteur PayDunya reste disponible en secours.

Le modèle de données est décrit dans [modele-donnees.md](modele-donnees.md).

## Obtenir et brancher le compte Orange

1. **Contrat** : ouvrir un compte marchand Orange Money dans une agence Orange au Mali et demander l'option « Web Payment / M Payment ».
   Orange demande une entreprise immatriculée (registre du commerce, autres pièces selon la loi locale). Frais et délais : à demander à Orange, ils ne sont pas publics.
2. **Test** : créer une application sur [developer.orange.com](https://developer.orange.com/apis/om-webpay), puis remplir les variables `ORANGE_*` avec `ORANGE_MODE=test`.
3. **Production** : après l'accord d'Orange, créer une **seconde application** pour l'API du Mali. Mettre ses identifiants, la clé marchande de production,
   `ORANGE_CURRENCY` et `ORANGE_MODE=live`.

À confirmer avec la documentation remise par Orange, car la référence technique n'est pas publique. Le connecteur suit plusieurs clients open source concordants :

- l'adresse de connexion (`/oauth/v3/token` ; certains clients utilisent `v2`) et celle du Mali (`/orange-money-webpay/ml/v1`) ;
- le code monnaie de production ;
- les plafonds par paiement, la durée de validité de la page (environ 10 minutes) et la procédure de remboursement.

Orange ne renvoie pas le montant payé. Il est fixé par nous à la création, et la relecture porte sur la commande, le montant et la facture ensemble.
L'acheteur saisit son numéro et un code temporaire sur la page d'Orange. Le numéro demandé sur notre site sert au suivi et aux limites anti-abus, il n'est pas envoyé à Orange.

## Changer de prestataire

- **À comparer** : frais, délai de versement, pièces demandées, remboursements.
- **Conditions techniques** : une API qui permet de relire l'état d'un paiement, des notifications authentifiées, un mode test,
  et une référence de commande renvoyée avec le paiement. Sans relecture possible, ne pas retenir le prestataire.

Pour en ajouter un : écrire `supabase/functions/_shared/<nom>.ts` sur le modèle de `paydunya.ts`
(quatre éléments : canaux, création, relecture, notification) et l'inscrire dans `provider.ts`.
La base et le site ne changent pas. Les paiements déjà ouverts restent suivis par leur prestataire d'origine.

## Le trajet d'un vote

1. Le site appelle `create-vote-order` avec le candidat, le nombre de voix et le téléphone. Il n'envoie pas de prix.
2. La base calcule le prix, vérifie que le vote est ouvert et crée une commande « en attente ». Le site reçoit l'adresse de paiement.
3. L'acheteur paie chez le prestataire. Le site ne voit jamais son code secret ni sa carte.
4. Le prestataire prévient `payment-webhook/<nom>`. La fonction **relit la facture chez lui** : statut, montant, commande et mode doivent correspondre.
5. La base crédite les voix, une seule fois, et diffuse le nouveau total à tous les visiteurs.

Notification perdue : `order-status` relit le paiement quand l'acheteur revient, et une tâche le fait toutes les 2 minutes.

## Protections

| Risque | Réponse |
|---|---|
| Prix modifié dans le navigateur | Prix calculé dans la base ; montant payé comparé à la commande |
| Fausse notification | Signature ou jeton secret contrôlé, puis état relu chez le prestataire avec nos clés |
| Notification répétée, double clic | Verrou sur la commande, une ligne de voix par commande, clé anti-doublon |
| Écriture directe dans la base | Le public n'a aucun droit d'écriture ; les fonctions de paiement sont réservées au serveur |
| Faux score envoyé aux visiteurs | Canaux privés : seule la base peut émettre |
| Rafales de commandes | 8 par appareil et 8 par numéro en 10 minutes, 200 par adresse IP |
| Paiement contesté | `revoke_order` retire les voix sans effacer la trace |
| Paiement confirmé plus de 30 min après la clôture | Voix retenues, dossier à vérifier |

## La maquette et le direct

`maquette/direct.js` lit les candidats, les totaux et la date de clôture, puis suit les totaux en direct. Réglages : `maquette/config.js`.

- Le direct ne s'active que sur `localhost`. Ailleurs, la maquette reste en démonstration avec ses votes simulés.
- En direct, le bouton de paiement est désactivé : rien n'est simulé sur de vrais totaux.
- Après une coupure, les totaux sont relus. Un message prévient le visiteur si elle dure plus de 3 secondes.
- Base en ligne : remplacer `url` et `cle` (clé publique) dans `config.js` et mettre `actif: true`.

Faire bouger le classement local sans prestataire : `npm run votes:simuler`, puis `npm run votes:simuler -- annuler`.

## Brancher le paiement et les votes

```js
const supabase = createClient(URL, CLE_PUBLIQUE);

// Candidats et totaux
const { data } = await supabase.from('nominee_cards').select('*').eq('edition_slug', 'five-school-2026');

// Totaux en direct. Relire nominee_cards à chaque SUBSCRIBED, donc aussi après une coupure.
await supabase.realtime.setAuth();
supabase.channel('resultats:five-school-2026', { config: { private: true } })
  .on('broadcast', { event: 'total' }, ({ payload }) => afficher(payload.nomination_id, payload.total_votes))
  .subscribe((etat) => { if (etat === 'SUBSCRIBED') relireLesTotaux(); });

// Voter. device_id : UUID gardé dans le navigateur. idempotency_key : un UUID par tentative.
const { data: commande } = await supabase.functions.invoke('create-vote-order', { body: {
  device_id, idempotency_key, nomination_id, votes: 25, operator: 'orange_money',
  phone: '76000000', terms_accepted: true } });
location.href = commande.checkout_url;

// Au retour (/mes-votes?commande=…) : ne jamais afficher « payé » sans cette réponse
await supabase.functions.invoke('order-status', { body: { order_id, device_id } });

// Historique de l'appareil
await supabase.rpc('my_vote_orders', { p_device_id: device_id });
```

L'acheteur peut aussi écouter `commande:<order_id>`, événement `statut`, sur un canal privé.

## Tester en local

```powershell
npx supabase start
npx supabase test db
```

Parcours Orange Money, avec un faux serveur Orange intégré au test : même démarche que ci-dessous, avec `PAYMENT_PROVIDER=orange-money`, `PAYMENT_METHODS=orange_money`,
`ORANGE_MODE=test`, `ORANGE_CLIENT_ID=id-factice`, `ORANGE_CLIENT_SECRET=secret-factice`, `ORANGE_MERCHANT_KEY=cle-factice`,
`ORANGE_NOTIF_URL=http://localhost/payment-webhook/orange-money` et `ORANGE_TEST_URL=http://host.docker.internal:4199`, puis `npm run test:orange`.

Parcours complet, avec un faux PayDunya intégré au test : copier `supabase/functions/.env.example` en `supabase/functions/.env` avec
`PAYMENT_PROVIDER=paydunya`, `PAYDUNYA_MODE=test`, `PAYDUNYA_MASTER_KEY=cle-factice-locale`, `PAYDUNYA_PRIVATE_KEY=factice`, `PAYDUNYA_TOKEN=factice`,
`PAYDUNYA_TEST_URL=http://host.docker.internal:4199`, `SITE_URL=http://localhost:3000` et `RECONCILE_SECRET=secret-factice-local`.
Lancer `npx supabase functions serve`, puis, dans un autre terminal où `ANON_KEY` et `SERVICE_ROLE_KEY`
(donnés par `npx supabase status -o env`) sont définis, `npm run test:parcours`.

La passerelle locale répond `Access-Control-Allow-Origin: *` quoi que renvoie la fonction : la liste `ALLOWED_ORIGINS` se vérifie en ligne.

## Prestataire de démonstration

`PAYMENT_PROVIDER=demo-local` ouvre une page qui simule un paiement réussi ou refusé, sans argent. Il montre tout le parcours
avant le choix du prestataire. Il n'existe que sur une base locale : en ligne, il est refusé.

Mise en ligne : [mise-en-ligne.md](mise-en-ligne.md). Le suivi des paiements se fait dans l'administration, page **Paiements**.

## Limites connues

- **Orange Money seul** : il faut un numéro malien, donc pas de vote par carte depuis l'étranger. Pour ajouter un moyen plus tard, compléter `PAYMENT_METHODS`
  et les textes du site (`web/components/how.tsx`, `comment-voter`). Le serveur ne gère qu'un prestataire à la fois pour les nouvelles commandes.
- La billetterie n'est pas développée. Les votants n'ont pas de compte : leurs reçus sont liés à leur navigateur.
- L'administration n'a pas de double authentification.
