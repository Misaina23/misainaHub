-- ============================================================================
-- MisainaHUB ERP — Seed Data (Madagascar Ariary / MGA)
-- ============================================================================

INSERT INTO auth_svc.organizations (id, name, nif, stat, plan_tier, currency)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'MadaTech Distribution SARL',
  '3001849201',
  '46901 11 2021 0 10492',
  'premium',
  'MGA'
) ON CONFLICT DO NOTHING;

INSERT INTO hr_svc.employees (organization_id, matricule, full_name, department, job_title, contract_type, gross_salary_mga, dependents, cnaps_number, ostie_number, hire_date, status)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'MH-001', 'Hery Andriamanana', 'Direction Technique', 'Architecte Microservices', 'CDI', 3200000, 2, 'CNAPS-MG-88412', 'OSTIE-44102', '2022-03-15', 'active'),
  ('11111111-1111-1111-1111-111111111111', 'MH-002', 'Fanja Rakotomalala', 'Finance & Comptabilité', 'Chef Comptable PCG', 'CDI', 2450000, 1, 'CNAPS-MG-77319', 'OSTIE-38291', '2021-09-01', 'active'),
  ('11111111-1111-1111-1111-111111111111', 'MH-003', 'Tovo Rasolofo', 'Ventes & CRM', 'Responsable Commercial', 'CDI', 1850000, 3, 'CNAPS-MG-65104', 'OSTIE-29840', '2023-01-10', 'active'),
  ('11111111-1111-1111-1111-111111111111', 'MH-004', 'Mialy Razafindrabe', 'Ressources Humaines', 'Gestionnaire Paie & RH', 'CDI', 1650000, 0, 'CNAPS-MG-91022', 'OSTIE-51204', '2023-06-20', 'on_leave'),
  ('11111111-1111-1111-1111-111111111111', 'MH-005', 'Naina Randrianasolo', 'Logistique & Stock', 'Superviseur Entrepôt', 'CDD', 980000, 1, 'CNAPS-MG-54290', 'OSTIE-19402', '2024-02-01', 'active')
ON CONFLICT DO NOTHING;
