begin;

create or replace function public.giro_send(
  p_body text, p_subject text default 'Outro', p_conversation uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_conversation uuid;
begin
  if v_user is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;

  if p_conversation is not null then
    select id into v_conversation
    from public.team_conversations
    where id = p_conversation and (user_id = v_user or public.giro_staff())
    for update;
    if v_conversation is null then
      raise exception 'Acesso negado' using errcode = '42501';
    end if;
  else
    if public.has_role(v_user, 'admin') then
      raise exception 'Use a caixa de atendimento para responder a uma conversa existente.' using errcode = '42501';
    end if;
    insert into public.team_conversations (user_id, subject)
    values (v_user, p_subject)
    on conflict (user_id) do update set subject = excluded.subject
    returning id into v_conversation;
  end if;

  insert into public.team_messages (conversation_id, sender_id, body)
  values (v_conversation, v_user, btrim(p_body));
  update public.team_conversations
  set updated_at = now(),
      status = case when public.giro_staff() and user_id <> v_user then 'in_progress' else 'pending' end
  where id = v_conversation;
  return v_conversation;
end;
$$;

notify pgrst, 'reload schema';
commit;
