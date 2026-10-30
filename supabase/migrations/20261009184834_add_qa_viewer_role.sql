-- QA Fase 2 role only. Existing role values and privilege grants are unchanged.
alter type public.app_role add value if not exists 'qa_viewer';

comment on type public.app_role is
  'Application roles. qa_viewer is restricted to Warehouse T2 QA read-only RPCs.';
