# MisainaHUB ERP

Plateforme ERP tout-en-un pour les entreprises, ONG et associations de Madagascar (Paie CNaPS / OSTIE / FMFP / IRSA, facturation en Ariary, Mobile Money MVola / Orange Money / Airtel Money, comptabilité PCG 2005, achats, stocks multi-entrepôts, CRM, projets MEAL & Kanban, Big Data BI, signature de documents avec cachet en ligne et entraide).

## Structure du projet (`frontend/` et `backend/`)

```text
MisainaHUB/
├── docker-compose.yml              # Orchestration PostgreSQL 16 + Redis + 8 Microservices + Gateway + Frontend
├── index.html                      # Point d'entrée HTML pointant vers frontend/src/main.tsx
├── server.ts                       # Passerelle unifiée pour l'aperçu (port 3000)
├── frontend/
│   ├── Dockerfile                  # Build multi-stage React -> Nginx
│   ├── start.sh                    # Script de démarrage Frontend (Nginx ou Vite)
│   ├── nginx.conf                  # Reverse proxy /api/v1 -> api-gateway
│   └── src/                        # Application React complète (App, main, styles, assets, composants)
└── backend/
    ├── Dockerfile                  # Image Node 22 Alpine dédiée au backend
    ├── start.sh                    # Script de démarrage Backend (API Gateway ou microservice)
    ├── database/
    │   ├── schema.sql              # Schéma PostgreSQL 16 multi-schémas
    │   └── seed.sql                # Base vierge sans données publiques
    ├── gateway/
    │   ├── router.ts               # API Gateway (/api/v1/*)
    │   └── server.ts               # Serveur API Gateway autonome (sans Vite)
    ├── services/                   # 8 microservices (auth, hr-payroll, sales-crm, inventory, finance-projects, bigdata-analytics, docs-signature, entraide)
    └── shared/                     # Moteur fiscal Madagascar, config PostgreSQL & store persistant
```

## Déploiement séparé Frontend / Backend

```bash
# Backend autonome (API Gateway ou microservice spécifique)
docker build -f backend/Dockerfile -t misainahub-backend .
./backend/start.sh

# Frontend autonome (Nginx)
docker build -f frontend/Dockerfile -t misainahub-frontend .
./frontend/start.sh

# Stack complète PostgreSQL 16 + Microservices + Frontend
docker compose up --build -d
```
