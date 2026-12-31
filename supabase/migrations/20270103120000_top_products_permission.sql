-- V3: one more part of the dashboard, the best-selling products.
-- In its own file, because a new enum value cannot be used in the transaction that adds it.
alter type public.seller_permission add value 'view_top_products';
