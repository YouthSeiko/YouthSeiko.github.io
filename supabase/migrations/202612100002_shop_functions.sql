-- Boutique Youthseiko — calculs serveur, réservation de stock et confirmations.
-- Toutes les fonctions sont réservées au service_role : le navigateur ne les appelle jamais.
begin;

-- Crée une commande en attente, réserve le stock et renvoie les montants faisant foi.
-- Le panier attendu : [{"variant_id":"uuid","qty":1}, ...]
create function public.shop_place_order(
  p_user_id uuid,
  p_email text,
  p_locale text,
  p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order_id uuid;
  v_number text;
  v_subtotal integer := 0;
  v_shipping integer := 0;
  v_preorder boolean := false;
  v_expected integer := 0;
  v_seen integer := 0;
  rec record;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) x
    where jsonb_typeof(x) <> 'object'
       or not (x ? 'variant_id') or not (x ? 'qty')
       or (x->>'qty') !~ '^[0-9]{1,2}$'
       or (x->>'variant_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;

  if p_email is null
     or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'
     or char_length(btrim(p_email)) > 254 then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  if p_locale is null or p_locale not in ('fr','en','ja') then
    p_locale := 'fr';
  end if;

  if p_user_id is not null and not exists (
    select 1 from auth.users where id = p_user_id
  ) then
    raise exception 'invalid_user' using errcode = '22023';
  end if;

  select count(*) into v_expected
  from (
    select (x->>'variant_id')::uuid as variant_id
    from jsonb_array_elements(p_items) x
    group by 1
  ) grouped;

  v_number := format('YS-%s-%s', to_char(now(), 'YYYY'),
    lpad(nextval('public.shop_order_number_seq')::text, 6, '0'));

  insert into public.shop_orders
    (number, user_id, email, status, locale, reserved_until)
  values
    (v_number, p_user_id, lower(btrim(p_email)), 'pending', p_locale,
     now() + interval '35 minutes')
  returning id into v_order_id;

  for rec in
    with items as (
      select (x->>'variant_id')::uuid as variant_id,
             sum((x->>'qty')::int)::int as qty
      from jsonb_array_elements(p_items) x
      group by 1
    )
    select v.id, v.price_cents, v.stock, v.active, v.size_label, v.color_label,
           p.is_preorder, p.active as product_active,
           coalesce(t.name, tf.name, p.slug) as product_name,
           items.qty
    from items
    join public.shop_product_variants v on v.id = items.variant_id
    join public.shop_products p on p.id = v.product_id
    left join public.shop_product_translations t
      on t.product_id = p.id and t.lang = p_locale
    left join public.shop_product_translations tf
      on tf.product_id = p.id and tf.lang = 'fr'
    order by v.id
    for update of v
  loop
    if not rec.active or not rec.product_active then
      raise exception 'variant_unavailable' using errcode = 'P0001';
    end if;
    if rec.qty < 1 or rec.qty > 20 then
      raise exception 'invalid_qty' using errcode = '22023';
    end if;
    if not rec.is_preorder and rec.stock < rec.qty then
      raise exception 'insufficient_stock' using errcode = 'P0001';
    end if;

    insert into public.shop_order_items
      (order_id, variant_id, product_name, variant_label,
       unit_price_cents, qty, line_total_cents, stock_reserved, stock_held)
    values (
      v_order_id, rec.id, rec.product_name,
      coalesce(nullif(concat_ws(' / ',
        nullif(rec.size_label, ''), nullif(rec.color_label, '')), ''), ''),
      rec.price_cents, rec.qty, rec.price_cents * rec.qty,
      not rec.is_preorder, not rec.is_preorder
    );

    v_subtotal := v_subtotal + rec.price_cents * rec.qty;
    v_preorder := v_preorder or rec.is_preorder;
    v_seen := v_seen + 1;

    -- Une précommande ne consomme pas le stock : l'article n'est pas encore produit.
    if not rec.is_preorder then
      update public.shop_product_variants
      set stock = stock - rec.qty
      where id = rec.id;

      insert into public.shop_inventory_movements
        (variant_id, delta, reason, order_id)
      values (rec.id, -rec.qty, 'reservation', v_order_id);
    end if;
  end loop;

  if v_seen <> v_expected then
    raise exception 'variant_unavailable' using errcode = 'P0001';
  end if;

  v_shipping := case when v_subtotal >= 6000 then 0 else 490 end;

  update public.shop_orders
  set subtotal_cents = v_subtotal,
      shipping_cents = v_shipping,
      total_cents = v_subtotal + v_shipping,
      preorder = v_preorder
  where id = v_order_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'number', v_number,
    'subtotal_cents', v_subtotal,
    'shipping_cents', v_shipping,
    'total_cents', v_subtotal + v_shipping,
    'preorder', v_preorder,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', oi.product_name,
        'variant_label', oi.variant_label,
        'unit_price_cents', oi.unit_price_cents,
        'qty', oi.qty
      ) order by oi.id), '[]'::jsonb)
      from public.shop_order_items oi
      where oi.order_id = v_order_id
    )
  );
end $$;

-- Libère une commande en attente (session Stripe expirée ou abandonnée).
create function public.shop_expire_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.shop_orders;
  rec record;
begin
  select * into v_order from public.shop_orders
  where id = p_order_id for update;

  if not found then
    return jsonb_build_object('changed', false, 'status', null);
  end if;
  if v_order.status <> 'pending' then
    return jsonb_build_object('changed', false, 'status', v_order.status);
  end if;

  for rec in
    select variant_id, qty from public.shop_order_items
    where order_id = p_order_id and stock_held
  loop
    update public.shop_product_variants
    set stock = stock + rec.qty
    where id = rec.variant_id;

    insert into public.shop_inventory_movements
      (variant_id, delta, reason, order_id)
    values (rec.variant_id, rec.qty, 'release', p_order_id);
  end loop;

  update public.shop_order_items
  set stock_held = false
  where order_id = p_order_id and stock_held;

  update public.shop_orders
  set status = 'expired', reserved_until = null
  where id = p_order_id;

  return jsonb_build_object('changed', true, 'status', 'expired');
end $$;

-- Balayage des réservations périmées ; appelé au début d'un nouveau paiement.
create function public.shop_expire_reservations() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  rec record;
  v_count integer := 0;
begin
  for rec in
    select id from public.shop_orders
    where status = 'pending' and reserved_until < now()
    order by reserved_until
    limit 100
  loop
    perform public.shop_expire_order(rec.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Confirme un paiement. Si la réservation avait expiré, tente de la reprendre ;
-- en cas de rupture, la commande reste payée mais part en revue manuelle.
create function public.shop_confirm_order(
  p_order_id uuid,
  p_session_id text,
  p_payment_intent text,
  p_email text,
  p_address jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.shop_orders;
  rec record;
  v_stock integer;
  v_issue boolean := false;
  v_status text;
begin
  select * into v_order from public.shop_orders
  where id = p_order_id for update;

  if not found then
    return jsonb_build_object('changed', false, 'status', null);
  end if;

  if v_order.status in ('paid','preorder_paid','shipped','refunded','cancelled') then
    return jsonb_build_object('changed', false, 'status', v_order.status);
  end if;

  if v_order.status not in ('pending','expired','payment_failed') then
    return jsonb_build_object('changed', false, 'status', v_order.status);
  end if;

  if v_order.status <> 'pending' then
    -- La réservation a été libérée : vérifier d'abord que tout le stock est là,
    -- puis reprendre les lignes seulement si la commande est entièrement servable.
    for rec in
      select variant_id, qty from public.shop_order_items
      where order_id = p_order_id and stock_reserved
      order by variant_id
    loop
      select stock into v_stock from public.shop_product_variants
      where id = rec.variant_id for update;

      if v_stock is null or v_stock < rec.qty then
        v_issue := true;
      end if;
    end loop;

    if not v_issue then
      for rec in
        select variant_id, qty from public.shop_order_items
        where order_id = p_order_id and stock_reserved
        order by variant_id
      loop
        update public.shop_product_variants
        set stock = stock - rec.qty
        where id = rec.variant_id;

        update public.shop_order_items
        set stock_held = true
        where order_id = p_order_id and variant_id = rec.variant_id;

        insert into public.shop_inventory_movements
          (variant_id, delta, reason, order_id)
        values (rec.variant_id, -rec.qty, 'reservation', p_order_id);
      end loop;
    end if;
  end if;

  v_status := case
    when v_issue then 'paid_stock_issue'
    when v_order.preorder then 'preorder_paid'
    else 'paid'
  end;

  update public.shop_orders
  set status = v_status,
      paid_at = coalesce(paid_at, now()),
      stripe_session_id = coalesce(nullif(p_session_id, ''), stripe_session_id),
      stripe_payment_intent = coalesce(nullif(p_payment_intent, ''), stripe_payment_intent),
      email = coalesce(nullif(btrim(p_email), ''), email),
      shipping_address = coalesce(p_address, shipping_address),
      reserved_until = null
  where id = p_order_id;

  return jsonb_build_object('changed', true, 'status', v_status);
end $$;

-- Rembourse une commande payée et remet les articles réservés en stock.
create function public.shop_refund_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.shop_orders;
  rec record;
begin
  select * into v_order from public.shop_orders
  where id = p_order_id for update;

  if not found then
    return jsonb_build_object('changed', false, 'status', null);
  end if;
  if v_order.status = 'refunded' then
    return jsonb_build_object('changed', false, 'status', 'refunded');
  end if;
  if v_order.status not in ('paid','preorder_paid','shipped','paid_stock_issue') then
    return jsonb_build_object('changed', false, 'status', v_order.status);
  end if;

  for rec in
    select variant_id, qty from public.shop_order_items
    where order_id = p_order_id and stock_held
  loop
    update public.shop_product_variants
    set stock = stock + rec.qty
    where id = rec.variant_id;

    insert into public.shop_inventory_movements
      (variant_id, delta, reason, order_id)
    values (rec.variant_id, rec.qty, 'refund', p_order_id);
  end loop;

  update public.shop_order_items
  set stock_held = false
  where order_id = p_order_id and stock_held;

  update public.shop_orders
  set status = 'refunded', reserved_until = null
  where id = p_order_id;

  return jsonb_build_object('changed', true, 'status', 'refunded');
end $$;

create function public.shop_refund_by_payment_intent(p_payment_intent text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order_id uuid;
begin
  select id into v_order_id from public.shop_orders
  where stripe_payment_intent = p_payment_intent
  limit 1;

  if v_order_id is null then
    return jsonb_build_object('changed', false, 'status', null);
  end if;

  return public.shop_refund_order(v_order_id);
end $$;

-- Journal des événements Stripe : true = à traiter, false = déjà traité.
create function public.shop_register_stripe_event(p_id text, p_type text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_retry boolean;
begin
  insert into public.shop_stripe_events (id, type)
  values (p_id, p_type)
  on conflict (id) do nothing;

  if found then
    return true;
  end if;

  -- Un événement reçu mais non traité (erreur précédente) doit pouvoir être rejoué.
  select processed_at is null into v_retry
  from public.shop_stripe_events
  where id = p_id;

  return coalesce(v_retry, false);
end $$;

create function public.shop_finish_stripe_event(p_id text, p_error text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shop_stripe_events
  set processed_at = case when p_error is null then now() else null end,
      error = left(p_error, 500)
  where id = p_id;
end $$;

revoke all on function public.shop_place_order(uuid, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.shop_expire_order(uuid)
  from public, anon, authenticated;
revoke all on function public.shop_expire_reservations()
  from public, anon, authenticated;
revoke all on function public.shop_confirm_order(uuid, text, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.shop_refund_order(uuid)
  from public, anon, authenticated;
revoke all on function public.shop_refund_by_payment_intent(text)
  from public, anon, authenticated;
revoke all on function public.shop_register_stripe_event(text, text)
  from public, anon, authenticated;
revoke all on function public.shop_finish_stripe_event(text, text)
  from public, anon, authenticated;

grant execute on function public.shop_place_order(uuid, text, text, jsonb) to service_role;
grant execute on function public.shop_expire_order(uuid) to service_role;
grant execute on function public.shop_expire_reservations() to service_role;
grant execute on function public.shop_confirm_order(uuid, text, text, text, jsonb) to service_role;
grant execute on function public.shop_refund_order(uuid) to service_role;
grant execute on function public.shop_refund_by_payment_intent(text) to service_role;
grant execute on function public.shop_register_stripe_event(text, text) to service_role;
grant execute on function public.shop_finish_stripe_event(text, text) to service_role;

commit;
