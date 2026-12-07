-- Development candidate; not yet applied. Existing stock trigger remains authoritative.
create or replace function public.birch_noshville_sale(p_id uuid,p_items jsonb,p_payment text,p_discount numeric,p_tender numeric)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_user uuid:=auth.uid(); v_sub numeric:=0; v_total numeric; v_item record; v_product public.products%rowtype; v_existing public.sales%rowtype; v_lines jsonb:='[]'::jsonb;
begin
 if v_user is null or not exists(select 1 from public.profiles where id=v_user and is_active and role::text in ('manager','salesperson')) then raise exception 'Unauthorized'; end if;
 if p_id is null or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>200 then raise exception 'Invalid basket'; end if;
 if p_payment is null or p_payment not in ('cash','card') or p_discount is null or p_discount<0 or p_discount<>round(p_discount,2) then raise exception 'Invalid payment'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into v_existing from public.sales where id=p_id;
 if found then raise exception 'Sale reference already exists; reconcile before retrying'; end if;
 for v_item in select * from jsonb_to_recordset(p_items) as x(product_id uuid,quantity numeric) order by product_id loop
  if v_item.quantity is null or v_item.quantity<=0 or v_item.quantity>100000 or v_item.quantity<>round(v_item.quantity,3) then raise exception 'Invalid quantity'; end if;
  select * into strict v_product from public.products where id=v_item.product_id and is_active and sellable_active;
  if v_product.selling_price<0 or v_product.cost_price<0 then raise exception 'Invalid product price or cost'; end if;
  v_sub:=v_sub+round(v_item.quantity*v_product.selling_price,2);
  v_lines:=v_lines||jsonb_build_array(jsonb_build_object('product_id',v_product.id,'description',v_product.name,'quantity',v_item.quantity,'unit_cost',v_product.cost_price,'unit_price',v_product.selling_price));
 end loop;
 if p_discount>v_sub then raise exception 'Discount exceeds subtotal'; end if;
 v_total:=v_sub-p_discount;
 if p_payment='cash' and (p_tender is null or p_tender<v_total) then raise exception 'Insufficient tender'; end if;
 insert into public.sales(id,order_no,cashier_id,payment_method,subtotal,discount,total_amount,amount_tendered,change_due,status)
 values(p_id,nextval('public.sales_order_no_seq'::regclass),v_user,p_payment::public.payment_method,v_sub,p_discount,v_total,case when p_payment='cash' then p_tender end,case when p_payment='cash' then p_tender-v_total else 0 end,'completed');
 insert into public.sale_items(sale_id,product_id,description,quantity,unit_cost,unit_price)
 select p_id,x.product_id,x.description,x.quantity,x.unit_cost,x.unit_price from jsonb_to_recordset(v_lines) as x(product_id uuid,description text,quantity numeric,unit_cost numeric,unit_price numeric);
 return p_id;
end; $$;
revoke all on function public.birch_noshville_sale(uuid,jsonb,text,numeric,numeric) from public,anon;
grant execute on function public.birch_noshville_sale(uuid,jsonb,text,numeric,numeric) to authenticated;
-- Before deployment: verify sequence grants, rounding, linked-product costs,
-- bottle deposit rules, discount authorization, stock triggers and RLS.
-- This function is not a cross-database atomic transaction and is not yet wired to checkout.
