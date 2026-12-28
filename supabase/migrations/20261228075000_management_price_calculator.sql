-- Additive migration. No alterations to transactions, product prices, or stock receipts.
-- The entitlement is separate from editable POS profiles to avoid self-promotion.
create table public.pos_pricing_manager_access (
  user_id uuid primary key references public.pos_profiles(user_id) on delete cascade
);
alter table public.pos_pricing_manager_access enable row level security;
revoke all on public.pos_pricing_manager_access from public, anon, authenticated;
grant select on public.pos_pricing_manager_access to authenticated;
create policy pricing_entitlement_self on public.pos_pricing_manager_access
  for select to authenticated using (user_id = (select auth.uid()));
insert into public.pos_pricing_manager_access(user_id)
select user_id from public.pos_profiles where role = 'manager' and active = true;

create function public.pos_can_manage_pricing()
returns boolean language sql stable security invoker set search_path='' as $$
  select exists (
    select 1 from public.pos_pricing_manager_access a
    join public.pos_profiles p on p.user_id=a.user_id
    where a.user_id=(select auth.uid()) and p.role='manager' and p.active=true
  );
$$;
revoke all on function public.pos_can_manage_pricing() from public, anon, authenticated;
grant execute on function public.pos_can_manage_pricing() to authenticated;

create table public.pos_pricing_plans (
  store_code text not null references public.pos_stores(code),
  period date not null check (extract(day from period)=1),
  plan jsonb not null check (jsonb_typeof(plan)='object' and octet_length(plan::text) <= 500000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.pos_profiles(user_id),
  primary key(store_code,period)
);
alter table public.pos_pricing_plans enable row level security;
revoke all on public.pos_pricing_plans from public, anon, authenticated;
grant select, insert, update on public.pos_pricing_plans to authenticated;
create policy pricing_plan_select on public.pos_pricing_plans for select to authenticated
  using ((select public.pos_can_manage_pricing()));
create policy pricing_plan_insert on public.pos_pricing_plans for insert to authenticated
  with check ((select public.pos_can_manage_pricing()) and updated_by=(select auth.uid()));
create policy pricing_plan_update on public.pos_pricing_plans for update to authenticated
  using ((select public.pos_can_manage_pricing()))
  with check ((select public.pos_can_manage_pricing()) and updated_by=(select auth.uid()));

create function public.pos_pricing_live_snapshot(p_store text,p_start date,p_end date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_today date := (now() at time zone 'Africa/Johannesburg')::date;
begin
  if not public.pos_can_manage_pricing() then
    raise exception 'Management pricing access required' using errcode='42501';
  end if;
  if p_store is null or p_store not in ('BIRCH_ACRES','NDAYENI','SIVANA')
     or p_start is null or p_end is null or p_end<p_start or p_end-p_start>365 or p_end>v_today then
    raise exception 'Invalid store or historical volume dates' using errcode='22023';
  end if;
  return jsonb_build_object(
    'as_of',statement_timestamp(),
    'products',coalesce((
      select jsonb_agg(jsonb_build_object(
        'code',p.code,'name',p.name,'category',p.category,'price',p.price,
        'recipe',coalesce(r.recipe,'[]'::jsonb),'direct_cost',d.cost_per_unit,
        'direct_date',d.effective_date) order by p.category,p.code)
      from public.pos_store_products p
      left join public.pos_store_product_recipes r on r.store_code=p.store_code and r.product_code=p.code
      left join public.pos_direct_product_costs d on d.store_code=p.store_code and d.product_code=p.code
        and (d.effective_date is null or d.effective_date<=v_today)
      where p.store_code=p_store and p.active=true
    ),'[]'::jsonb),
    'inputs',coalesce((
      select jsonb_agg(jsonb_build_object(
        'code',i.code,'name',i.name,'unit',i.unit,'category',i.category,
        'active',i.active,'preferred',i.preferred_unit_cost,
        'receipt_cost',r.unit_cost,'receipt_date',r.receipt_date,'receipt_id',r.id,
        'last_receipt_date',last_r.receipt_date,'last_receipt_id',last_r.id,
        'last_receipt_unit',last_r.unit,'last_receipt_cost',last_r.unit_cost) order by i.code)
      from public.pos_store_production_inputs i
      left join lateral (
        select sr.id,sr.receipt_date,sr.unit_cost
        from public.pos_stock_receipts sr
        where sr.store_code=i.store_code and sr.input_code=i.code and sr.qty>0 and sr.unit_cost>0
          and upper(trim(sr.unit))=upper(trim(i.unit)) and sr.receipt_date<=v_today
        order by sr.receipt_date desc,sr.id desc limit 1
      ) r on true
      left join lateral (
        select sr.id,sr.receipt_date,sr.unit,sr.unit_cost
        from public.pos_stock_receipts sr
        where sr.store_code=i.store_code and sr.input_code=i.code and sr.qty>0 and sr.receipt_date<=v_today
        order by sr.receipt_date desc,sr.id desc limit 1
      ) last_r on true
      where i.store_code=p_store
    ),'[]'::jsonb),
    'sales',coalesce((
      select jsonb_object_agg(s.code,s.units) from (
        select si.code,sum(si.qty) as units
        from public.pos_sales sa join public.pos_sale_items si on si.sale_id=sa.id
        where sa.store_code=p_store and sa.sale_date between p_start and p_end and si.code is not null
        group by si.code
      ) s
    ),'{}'::jsonb)
  );
end;
$$;
revoke all on function public.pos_pricing_live_snapshot(text,date,date) from public,anon,authenticated;
grant execute on function public.pos_pricing_live_snapshot(text,date,date) to authenticated;
