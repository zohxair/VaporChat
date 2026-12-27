-- VaporChat database. Run once in Supabase > SQL Editor.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles on delete cascade,
  user_b uuid not null references public.profiles on delete cascade,
  last_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('text','image','voice','call')),
  body text check (char_length(body) <= 4000),
  media_path text check (media_path is null or media_path like conversation_id::text || '/%'),
  meta jsonb not null default '{}' check (pg_column_size(meta) < 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.messages (conversation_id, created_at desc);

create table public.signals (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid not null references public.profiles on delete cascade,
  recipient_id uuid not null references public.profiles on delete cascade,
  type text not null check (type in ('offer','answer','ice','end','decline','busy')),
  data jsonb not null check (pg_column_size(data) < 60000),
  created_at timestamptz not null default now()
);
create index on public.signals (recipient_id, created_at desc);

-- Helpers
create function public.is_member(cid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c
    where c.id::text = cid and auth.uid() in (c.user_a, c.user_b))
$$;

create function public.is_pair(cid uuid, other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select other <> auth.uid() and exists (select 1 from public.conversations c
    where c.id = cid and auth.uid() in (c.user_a, c.user_b) and other in (c.user_a, c.user_b))
$$;

create function public.username_free(u text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(u))
$$;

create function public.start_chat(u text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid; cid uuid;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'no_profile'; end if;
  select id into them from public.profiles where username = lower(u);
  if them is null then raise exception 'not_found'; end if;
  if them = me then raise exception 'self'; end if;
  insert into public.conversations (user_a, user_b) values (least(me, them), greatest(me, them))
    on conflict (user_a, user_b) do nothing;
  select id into cid from public.conversations where user_a = least(me, them) and user_b = greatest(me, them);
  return cid;
end $$;

create function public.my_chats() returns table (id uuid, other jsonb, last jsonb, unread bigint, last_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id,
    (select jsonb_build_object('id', p.id, 'username', p.username, 'name', p.name) from public.profiles p
      where p.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end),
    (select to_jsonb(m) from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select count(*) from public.messages m where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.read_at is null),
    c.last_at
  from public.conversations c where auth.uid() in (c.user_a, c.user_b)
  order by c.last_at desc
$$;

create function public.mark_read(cid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.messages set read_at = now()
  where conversation_id = cid and sender_id <> auth.uid() and read_at is null and public.is_member(cid::text)
$$;

create function public.after_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger after_message after insert on public.messages for each row execute function public.after_message();

create function public.after_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.signals where conversation_id = new.conversation_id and created_at < now() - interval '1 hour';
  return new;
end $$;
create trigger after_offer after insert on public.signals for each row when (new.type = 'offer') execute function public.after_offer();

-- Who can do what
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.signals enable row level security;

revoke all on public.profiles, public.conversations, public.messages, public.signals from anon, authenticated;
grant select, insert (id, username, name), update (name) on public.profiles to authenticated;
grant select on public.conversations to authenticated;
grant select, insert (id, conversation_id, sender_id, kind, body, media_path, meta) on public.messages to authenticated;
grant select, insert (conversation_id, sender_id, recipient_id, type, data) on public.signals to authenticated;

create policy "see profiles" on public.profiles for select to authenticated using (true);
create policy "create own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "see own chats" on public.conversations for select to authenticated using (auth.uid() in (user_a, user_b));
create policy "read own messages" on public.messages for select to authenticated using (public.is_member(conversation_id::text));
create policy "send messages" on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.is_member(conversation_id::text));
create policy "receive signals" on public.signals for select to authenticated using (recipient_id = auth.uid());
create policy "send signals" on public.signals for insert to authenticated with check (sender_id = auth.uid() and public.is_pair(conversation_id, recipient_id));

revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_member(text), public.is_pair(uuid, uuid), public.username_free(text),
  public.start_chat(text), public.my_chats(), public.mark_read(uuid) to authenticated;

-- Live updates
alter publication supabase_realtime add table public.messages, public.signals;

-- Private storage for pictures and voice notes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 8388608, array['image/jpeg','audio/webm','audio/mp4','audio/ogg']);
create policy "view chat media" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_member((storage.foldername(name))[1]));
create policy "send chat media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_member((storage.foldername(name))[1]));
