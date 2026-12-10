# Connecter LEGION Agent Commerce à un client MCP

**Endpoint :** `https://legion-api.com/agent-commerce/mcp`  
**Transport :** Streamable HTTP  
**Authentification :** aucune clé API ni connexion OAuth n'est requise pour l'endpoint public actuellement.  
**Registre MCP officiel :** [fiche active, version 1.0.0](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest).

Le serveur est distant : aucun paquet local ni processus à lancer.

## Outils exposés

Le serveur publie actuellement cinq outils :

- `list_offers` — consulter les offres publiques exposées ;
- `get_purchase_link` — récupérer un lien d'achat hébergé ;
- `preview_delivery_promotion` — prévisualiser une promotion de livraison ;
- `promotion_evidence` — consulter les éléments de preuve liés à une promotion ;
- `compare_supplier_quotes` — comparer des devis fournisseurs structurés.

Le contrôle automatique vérifie quotidiennement que ces cinq outils restent présents et que l'appel de démonstration renvoie le même reçu de référence.

## Claude Code

Ajouter le serveur distant :

```bash
claude mcp add --transport http legion-agent-commerce https://legion-api.com/agent-commerce/mcp
```

Vérifier la connexion :

```bash
claude mcp list
```

Ouvrir une session Claude Code et vérifier la liste d'outils découverte avant tout appel.

## Cursor

Ajouter cette configuration à `~/.cursor/mcp.json` pour tous les projets, ou à `.cursor/mcp.json` dans un seul projet :

```json
{
  "mcpServers": {
    "legion-agent-commerce": {
      "url": "https://legion-api.com/agent-commerce/mcp"
    }
  }
}
```

Enregistrer le fichier, ouvrir **Customize → MCPs** dans Cursor, puis activer le serveur. Vérifier la liste d'outils affichée avant utilisation.

## Visual Studio Code avec GitHub Copilot

Pour une configuration partagée dans un espace de travail, ajouter ceci dans le fichier `.mcp.json` à la racine du projet :

```json
{
  "mcpServers": {
    "legionAgentCommerce": {
      "type": "http",
      "url": "https://legion-api.com/agent-commerce/mcp",
      "tools": ["*"]
    }
  }
}
```

Autre méthode : **Chat: Open Customizations → MCP Servers → Add Server → HTTP**, puis saisir l'endpoint. Vérifier l'appel d'outil dans la session Copilot concernée ; la présence d'une configuration seule ne prouve pas que le serveur fonctionne.

Références : [Configuration MCP de VS Code](https://code.visualstudio.com/docs/agent-customization/mcp-servers) · [Référence de configuration MCP](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).

## ChatGPT

La connexion de serveurs MCP distants personnalisés dépend de l'offre, des droits de l'espace de travail et du mode d'accès. La documentation OpenAI décrit les serveurs MCP personnalisés pour Business et Enterprise/Edu ; Pro dispose d'un accès plus limité en lecture/récupération. Free n'est pas indiqué comme pris en charge pour les connexions MCP personnalisées.

Dans un espace éligible, ajouter le serveur personnalisé depuis **Plugins → Add custom MCP server**, saisir l'endpoint public et choisir l'authentification sans identifiants. Examiner la liste complète des outils et les permissions avant activation.

Référence : [OpenAI — Connecter des serveurs MCP personnalisés dans ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

## Essayer avant l'achat

La démonstration publique compare un article à la fois avec des données fictives :

- [Démo française](https://legion-api.com/agent-commerce/fr/)
- [Démo publique](https://legion-api.com/agent-commerce/)
- [Fiche active dans le registre MCP officiel](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest)
- [Guide du kit hors ligne](https://github.com/zerogemo/legion-mcp/tree/main/products/procurement-quote-evidence)
- [Kit de traitement par lots : 7 € avant taxes applicables](https://payhip.com/b/SGMY7)

La démonstration MCP publique et le kit hors ligne sont deux offres distinctes. Le kit ajoute un traitement local en lots jusqu'à 100 lignes et 15 offres fournisseurs par ligne.

## Périmètre et sécurité

- L'endpoint public ne demande actuellement aucune authentification.
- Le serveur ne vérifie pas l'identité des fournisseurs, ne les contacte pas, ne passe aucune commande et n'exécute aucun paiement.
- `get_purchase_link` renvoie le lien de caisse hébergée Payhip pour le kit à 7 €. Le client termine le paiement sur Payhip ; le serveur MCP ne traite pas de paiement. L'offre en direct indique que les taxes sont calculées à la caisse et que le paiement machine est désactivé.
- Les devis sont des données fournies par l'utilisateur. Ne transmettre aucune information confidentielle sans avoir approuvé le flux de données avec le client MCP.
- SHA-256 vérifie l'intégrité d'un fichier, pas l'identité ou l'origine d'un devis fournisseur.
- Examiner les descriptions des outils et les confirmations du client avant d'appeler un outil susceptible de créer ou de modifier des données dans un autre système.

## Test de connexion

Après configuration, vérifier que le serveur s'initialise et que `tools/list` renvoie les cinq outils ci-dessus. Tester ensuite `compare_supplier_quotes` avec l'exemple public.

Une connexion réussie confirme la disponibilité du protocole ; elle ne prouve ni qu'un achat a eu lieu ni qu'un devis est authentique.
