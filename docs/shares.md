# Partage d'un document

Lecture seule. Le propriétaire garde l'archive. Le destinataire ne voit pas les autres documents, les notes, l'historique ni les champs personnalisés.

Deux modes, depuis la fiche du document :

| | Compte Authentik | Lien externe |
|--|--|--|
| Qui | Une personne déjà dans Authentik | Quelqu'un sans compte (médecin, etc.) |
| Comment | E-mail du compte, celui du jeton OIDC | URL `{origine}/s/<jeton>` |
| Secret | La session Authentik | Le jeton (32 octets). Mot de passe optionnel, Argon2id |
| Expiration | Aucune par défaut, ou 7 / 30 / 90 jours | 30 jours par défaut, ou 7 / 90 / aucune |
| Révocation | Immédiate | Immédiate. Le jeton n'est plus accepté |

Le jeton du lien n'est affiché qu'une fois. Seul son SHA-256 est stocké. Un mot de passe, s'il y en a un, se transmet par un autre canal que le lien. Dix essais ratés par adresse en quinze minutes, puis une pause.

L'URL copiée utilise l'origine configurée dans `PAPERRUST_PUBLIC_URLS` (l'hôte demandé s'il y figure, sinon la première origine). Aucun nom d'hôte n'est écrit dans le code.

## Ce que le destinataire peut faire

- Compte Authentik : se connecter, ouvrir **Partagés avec moi**, lire et télécharger. Pas de modification, pas d'OCR, pas d'édition.
- Lien : une page sans le reste de l'application. Aperçu PDF ou image, téléchargement. Pas de cookie de session Paperrust.

La corbeille coupe les deux accès. Vingt partages actifs maximum par document.

## Accès public

Le lien `/s/<jeton>` est joignable par quiconque peut joindre l'origine publique. Le destinataire n'a pas de compte : le jeton, et le mot de passe s'il y en a un, sont le seul secret. Un mot de passe est recommandé, parce que quiconque a l'URL peut ouvrir le document.

Le reste du site reste fermé par la session Paperrust. Sans cookie, l'API refuse. Le contact passe par le login de l'application.

## API

Session du propriétaire :

- `GET /api/documents/{id}/shares`
- `POST /api/documents/{id}/shares` — `{ "kind": "user", "email", "expiresInDays" }` ou `{ "kind": "link", "label", "password", "expiresInDays" }`
- `PATCH /api/documents/{id}/shares/{shareId}` — champs absents inchangés. Lien : `label` (vide pour l'effacer), `password`, `clearPassword`, `expiresInDays` (`0` retire l'échéance). Compte : `expiresInDays` seulement. L'URL n'est pas régénérée.
- `DELETE /api/documents/{id}/shares/{shareId}` — révocation

Session du destinataire :

- `GET /api/shares/inbox`
- `GET /api/documents/{id}`, `/file`, `/preview` si un partage `user` actif correspond à l'e-mail

Sans session :

- `GET /s/{token}` — page
- `POST /s/{token}` — formulaire `password`
- `GET /s/{token}/file` — fichier (`?dl=1` pour forcer le téléchargement)

Un jeton `pr_` ne peut pas appeler ces routes HTTP. Le connecteur MCP, avec le scope `documents:meta`, le fait par les outils `list_shares`, `create_share`, `update_share` et `revoke_share`. L'URL d'un lien n'est renvoyée qu'à la création. Voir [bot-access.md](bot-access.md).
