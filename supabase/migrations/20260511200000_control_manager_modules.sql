create table if not exists public.prize_room_events (
  id uuid primary key,
  room_name text not null default '',
  event_at timestamptz,
  stream_key text not null default '',
  video_url text not null default '',
  is_active boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.live_traffic (
  id bigserial primary key,
  room_name text not null,
  viewers integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.push_broadcasts (
  id bigserial primary key,
  title text not null,
  message text not null,
  sent_at timestamptz not null default now()
);

alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.prize_room_events;
alter publication supabase_realtime add table public.live_traffic;
alter publication supabase_realtime add table public.push_broadcasts;
