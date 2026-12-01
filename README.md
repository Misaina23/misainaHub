# MisainaHUB ERP — Développé par DevMisaina (DM)

Plateforme ERP tout-en-un pensée pour les entreprises de Madagascar (Paie CNaPS / OSTIE / FMFP / IRSA, facturation en Ariary, Mobile Money MVola / Orange Money / Airtel Money, comptabilité PCG 2005, achats, stocks multi-entrepôts, CRM, projets Kanban et conformité juridique).

## Structure du projet

```text
MisainaHUB/
├── docker-compose.yml              # Orchestration PostgreSQL 16 + Redis + 5 Microservices + Gateway + Nginx
├── server.ts                       # Passerelle API unifiée + serveur Vite (port 3000)
├── src/                            # Point d'entrée Vite React
├── frontend/
│   ├── Dockerfile                  # Build multi-stage React -> Nginx
│   ├── nginx.conf                  # Reverse proxy /api/v1 -> api-gateway
│   └── src/
│       ├── components/             # Logos animés MHUB & DM, LandingPage, ErpWorkspace
│       ├── data/                   # 12 domaines métier, 135+ modules, tarifs Ariary, FAQ
│       ├── types/                  # Modèles TypeScript ERP
│       └── utils/                  # Moteur fiscal malgache (CNaPS, OSTIE, IRSA)
└── backend/
    ├── Dockerfile.service          # Image Node 22 Alpine paramétrée pour chaque microservice
    ├── database/
    │   ├── schema.sql              # Schéma PostgreSQL 16 multi-schémas (auth_svc, hr_svc, sales_svc, inventory_svc, finance_svc)
    │   └── seed.sql                # Données initiales Madagascar en Ariary
    ├── gateway/
    │   └── router.ts               # API Gateway (/api/v1/*)
    ├── services/
    │   ├── auth-service/           # Authentification, RBAC & journal d'audit
    │   ├── hr-payroll-service/     # RH, congés & moteur de paie CNaPS/OSTIE/IRSA
    │   ├── sales-crm-service/      # CRM, facturation Ariary & Mobile Money
    │   ├── inventory-service/      # Achats, fournisseurs & stocks multi-entrepôts
    │   └── finance-projects-service/ # Comptabilité PCG 2005, Kanban & juridique
    └── shared/
        ├── pgPool.ts               # Configuration pool PostgreSQL pour conteneurs Docker
        ├── store.ts                # Persistance locale pour prévisualisation instantanée
        └── taxEngine.ts            # Calculateur officiel IRSA / CNaPS / OSTIE / FMFP
```

## Déploiement Docker (PostgreSQL 16 + Microservices)

```bash
docker compose up --build -d
```
