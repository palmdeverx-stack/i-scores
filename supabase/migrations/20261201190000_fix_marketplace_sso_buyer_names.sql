create or replace function public.create_marketplace_sso_buyer(p_id uuid,p_identity uuid)
returns uuid language plpgsql set search_path='' as $$
declare tx public.marketplace_sso_transactions%rowtype; identity public.marketplace_sso_identities%rowtype; buyer uuid;
begin
  select * into tx from public.marketplace_sso_transactions where id=p_id for update;
  if not found or tx.claimed_at is null or tx.completed_at is not null or tx.expires_at<=now()
    or tx.identity_id is distinct from p_identity or tx.pending_kind is distinct from 'link' then raise exception 'SSO transaction unavailable'; end if;
  select * into identity from public.marketplace_sso_identities where id=p_identity for update;
  if not found or not identity.is_active or identity.app_user_id is not null then raise exception 'Identity unavailable'; end if;
  buyer:=identity.marketplace_user_id;
  if buyer is null then
    insert into public.marketplace_users(auth_user_id,username,email,first_name,last_name,role,is_active)
      values(null,'mp_'||replace(identity.id::text,'-',''),null,coalesce(nullif(btrim(identity.display_name), ''), 'Marketplace'),'','marketplace_user',true) returning id into buyer;
    update public.marketplace_sso_identities set marketplace_user_id=buyer where id=p_identity;
  else
    perform 1 from public.marketplace_users where id=buyer and is_active=true;
    if not found then raise exception 'Account unavailable'; end if;
  end if;
  update public.marketplace_sso_transactions set completed_at=now() where id=p_id;
  return buyer;
end $$;
revoke all on function public.create_marketplace_sso_buyer(uuid,uuid) from public,anon,authenticated;
grant execute on function public.create_marketplace_sso_buyer(uuid,uuid) to service_role;
