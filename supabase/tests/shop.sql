-- Tests de la boutique Youthseiko (Postgres nu, après bootstrap + migrations + seed).
-- Tout est exécuté dans une transaction puis annulé.
begin;

do $$
declare
  v_variant uuid;
  v_order jsonb;
  v_order_id uuid;
  v_stock integer;
begin
  select id into v_variant
  from public.shop_product_variants where sku = 'HEART-POSTER-A2';

  if v_variant is null then
    raise exception 'seed missing: poster variant';
  end if;

  -- 1. Commande standard : prix, port, réservation.
  v_order := public.shop_place_order(
    null, 'test@example.com', 'fr',
    jsonb_build_array(jsonb_build_object('variant_id', v_variant, 'qty', 2))
  );
  v_order_id := (v_order->>'order_id')::uuid;

  if (v_order->>'number') !~ '^YS-[0-9]{4}-[0-9]{6}$' then
    raise exception 'bad order number: %', v_order->>'number';
  end if;
  if (v_order->>'subtotal_cents')::int <> 3980 then
    raise exception 'bad subtotal: %', v_order->>'subtotal_cents';
  end if;
  if (v_order->>'shipping_cents')::int <> 490 then
    raise exception 'bad shipping: %', v_order->>'shipping_cents';
  end if;
  if (v_order->>'total_cents')::int <> 4470 then
    raise exception 'bad total: %', v_order->>'total_cents';
  end if;
  if (v_order->>'preorder')::boolean then
    raise exception 'poster must not be a preorder';
  end if;

  select stock into v_stock from public.shop_product_variants where id = v_variant;
  if v_stock <> 38 then
    raise exception 'stock not reserved: %', v_stock;
  end if;

  if (select status from public.shop_orders where id = v_order_id) <> 'pending' then
    raise exception 'order must be pending';
  end if;

  -- 2. Livraison offerte dès 60 EUR.
  v_order := public.shop_place_order(
    null, 'free-shipping@example.com', 'fr',
    jsonb_build_array(jsonb_build_object('variant_id', v_variant, 'qty', 4))
  );
  if (v_order->>'shipping_cents')::int <> 0 then
    raise exception 'free shipping not applied';
  end if;
  perform public.shop_expire_order((v_order->>'order_id')::uuid);

  -- 3. Réservation libérée à l'expiration.
  perform public.shop_expire_order(v_order_id);
  select stock into v_stock from public.shop_product_variants where id = v_variant;
  if v_stock <> 40 then
    raise exception 'stock not released: %', v_stock;
  end if;
  if (select status from public.shop_orders where id = v_order_id) <> 'expired' then
    raise exception 'order must be expired';
  end if;

  -- 4. Confirmation après expiration : le stock est repris.
  perform public.shop_confirm_order(
    v_order_id, 'cs_test_expired', 'pi_test_expired', 'test@example.com', null
  );
  select stock into v_stock from public.shop_product_variants where id = v_variant;
  if v_stock <> 38 then
    raise exception 'expired order not re-reserved: %', v_stock;
  end if;
  if (select status from public.shop_orders where id = v_order_id) <> 'paid' then
    raise exception 'expired order not paid';
  end if;
  if (select paid_at from public.shop_orders where id = v_order_id) is null then
    raise exception 'paid_at missing';
  end if;

  -- 5. Remboursement : stock rendu et statut mis à jour.
  perform public.shop_refund_order(v_order_id);
  select stock into v_stock from public.shop_product_variants where id = v_variant;
  if v_stock <> 40 then
    raise exception 'refund did not restock: %', v_stock;
  end if;
  if (select status from public.shop_orders where id = v_order_id) <> 'refunded' then
    raise exception 'order not refunded';
  end if;

  -- 6. Précommande : aucun stock consommé, même à zéro.
  select id into v_variant from public.shop_product_variants where sku = 'CENTURY-MUG';
  v_order := public.shop_place_order(
    null, 'preorder@example.com', 'fr',
    jsonb_build_array(jsonb_build_object('variant_id', v_variant, 'qty', 3))
  );
  if not (v_order->>'preorder')::boolean then
    raise exception 'mug must be preorder';
  end if;
  select stock into v_stock from public.shop_product_variants where id = v_variant;
  if v_stock <> 0 then
    raise exception 'preorder consumed stock: %', v_stock;
  end if;
  perform public.shop_expire_order((v_order->>'order_id')::uuid);

  -- 7. Rupture de stock : la commande est refusée.
  insert into public.shop_products (slug, game_key, kind)
  values ('test-rupture', 'studio', 'Test');
  insert into public.shop_product_variants (product_id, sku, price_cents, stock)
  select id, 'TEST-RUPTURE', 1000, 1 from public.shop_products where slug = 'test-rupture';

  begin
    perform public.shop_place_order(
      null, 'rupture@example.com', 'fr',
      jsonb_build_array(jsonb_build_object(
        'variant_id', (select id from public.shop_product_variants where sku = 'TEST-RUPTURE'),
        'qty', 2
      ))
    );
    raise exception 'insufficient stock was not rejected';
  exception
    when others then
      if sqlerrm <> 'insufficient_stock' then
        raise;
      end if;
  end;

  -- 7b. Paiement tardif avec rupture : la commande reste payée, sans gonfler le stock.
  v_order := public.shop_place_order(
    null, 'late@example.com', 'fr',
    jsonb_build_array(jsonb_build_object(
      'variant_id', (select id from public.shop_product_variants where sku = 'TEST-RUPTURE'),
      'qty', 1
    ))
  );
  v_order_id := (v_order->>'order_id')::uuid;
  perform public.shop_expire_order(v_order_id);
  update public.shop_product_variants set stock = 0 where sku = 'TEST-RUPTURE';

  perform public.shop_confirm_order(
    v_order_id, 'cs_test_late', 'pi_test_late', 'late@example.com', null
  );
  if (select status from public.shop_orders where id = v_order_id) <> 'paid_stock_issue' then
    raise exception 'late payment must be flagged paid_stock_issue';
  end if;
  perform public.shop_refund_order(v_order_id);
  select stock into v_stock from public.shop_product_variants where sku = 'TEST-RUPTURE';
  if v_stock <> 0 then
    raise exception 'refund inflated an unreserved item: %', v_stock;
  end if;

  -- 8. Panier invalide.
  begin
    perform public.shop_place_order(null, 'bad@example.com', 'fr', '[]'::jsonb);
    raise exception 'empty cart was not rejected';
  exception
    when others then
      if sqlerrm <> 'invalid_items' then
        raise;
      end if;
  end;

  -- 9. Journal Stripe : doublons et reprise après erreur.
  if not public.shop_register_stripe_event('evt_test_1', 'checkout.session.completed') then
    raise exception 'first event must be accepted';
  end if;
  perform public.shop_finish_stripe_event('evt_test_1', null);
  if public.shop_register_stripe_event('evt_test_1', 'checkout.session.completed') then
    raise exception 'processed event must be ignored';
  end if;

  if not public.shop_register_stripe_event('evt_test_2', 'charge.refunded') then
    raise exception 'second event must be accepted';
  end if;
  perform public.shop_finish_stripe_event('evt_test_2', 'boom');
  if not public.shop_register_stripe_event('evt_test_2', 'charge.refunded') then
    raise exception 'failed event must be retryable';
  end if;
end $$;

-- 10. RLS : un joueur ne voit que ses commandes.
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'one@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'two@example.com');

select public.shop_place_order(
  '11111111-1111-4111-8111-111111111111', 'one@example.com', 'fr',
  jsonb_build_array(jsonb_build_object(
    'variant_id', (select id from public.shop_product_variants where sku = 'HEART-POSTER-A2'),
    'qty', 1
  ))
);
select public.shop_place_order(
  '22222222-2222-4222-8222-222222222222', 'two@example.com', 'fr',
  jsonb_build_array(jsonb_build_object(
    'variant_id', (select id from public.shop_product_variants where sku = 'HEART-POSTER-A2'),
    'qty', 1
  ))
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

do $$
declare
  v_orders integer;
  v_items integer;
begin
  select count(*) into v_orders from public.shop_orders;
  if v_orders <> 1 then
    raise exception 'RLS orders leaked: %', v_orders;
  end if;
  select count(*) into v_items from public.shop_order_items;
  if v_items <> 1 then
    raise exception 'RLS items leaked: %', v_items;
  end if;
end $$;

reset role;

do $$
begin
  if has_table_privilege('anon', 'public.shop_orders', 'SELECT') then
    raise exception 'anon can read orders';
  end if;
  if has_table_privilege('authenticated', 'public.shop_inventory_movements', 'SELECT') then
    raise exception 'authenticated can read inventory movements';
  end if;
  if not has_table_privilege('anon', 'public.shop_products', 'SELECT') then
    raise exception 'anon cannot read catalog';
  end if;
end $$;

rollback;
