-- S4a: one permission for each part of the dashboard.
-- In its own file, because a new enum value cannot be used in the transaction that adds it.
alter type public.seller_permission add value 'view_own_progress';
alter type public.seller_permission add value 'view_company_progress';
alter type public.seller_permission add value 'view_ranking';
alter type public.seller_permission add value 'view_charts';
