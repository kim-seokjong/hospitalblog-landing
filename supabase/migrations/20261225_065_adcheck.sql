-- 065: 의료광고 문구 검수 상품(adcheck, 월 49,000원)
--
-- ⚠️ 자동 적용되지 않는다. Supabase SQL Editor 에서 수동 실행할 것.
-- ⚠️ 코드 배포보다 먼저 적용한다. 순서가 바뀌면 결제가 끝난 뒤 plan 저장이 CHECK 에 걸린다.
-- 본문과 붙여넣은 글은 저장하지 않는다. 고칠 문장만 남긴다.

begin;

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free','adcheck','basic','standard','standard_care','pro','growth8_standard','growth_care','pro12_pro'));

alter table public.payments drop constraint if exists payments_plan_check;
alter table public.payments add constraint payments_plan_check
  check (plan in ('adcheck','basic','standard','standard_care','pro','growth8_standard','growth_care','pro12_pro'));

-- 회원이 등록한 주소. 블로그 하나, 홈페이지 하나.
create table if not exists public.adcheck_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('naver_blog','website')),
  address text not null check (char_length(address) between 3 and 300),
  last_listed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, kind)
);

-- 검사한 글 한 편(또는 홈페이지 한 쪽).
create table if not exists public.adcheck_posts (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.adcheck_sources(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (char_length(url) <= 500),
  title text,
  published_at timestamptz,
  status text not null default 'waiting' check (status in ('waiting','clean','open','failed','gone')),
  findings jsonb not null default '[]'::jsonb,
  dismissed text[] not null default '{}',
  truncated boolean not null default false,
  ai_done boolean not null default false,
  body_hash text,
  due boolean not null default true,
  claimed_at timestamptz,
  checked_at timestamptz,
  fail_count int not null default 0,
  error text,
  -- 첫 검사가 아니라 나중에 올라온 글이면 true. 고칠 문장이 나오면 메일로 알린다.
  watch_new boolean not null default false,
  alert boolean not null default false,
  created_at timestamptz not null default now(),
  unique (source_id, url)
);
create index if not exists adcheck_posts_due_idx on public.adcheck_posts (user_id, created_at) where due;
create index if not exists adcheck_posts_user_idx on public.adcheck_posts (user_id, published_at desc);

-- 한 달 점검 기록과 하루 사용량. (회원, 날짜, 종류)마다 한 줄.
create table if not exists public.adcheck_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('checked','found','fixed','paste','recheck','source_changed')),
  count int not null default 0,
  primary key (user_id, day, kind)
);

-- 가입 전 체험 횟수. IP 는 그대로 두지 않고 해시만, 이틀 지나면 지운다.
create table if not exists public.adcheck_guest_daily (
  day date not null,
  who text not null,
  count int not null default 0,
  primary key (day, who)
);

-- 읽기·쓰기 모두 서버(service role)만 한다. 정책을 만들지 않아 브라우저에서는 닫혀 있다.
alter table public.adcheck_sources enable row level security;
alter table public.adcheck_posts enable row level security;
alter table public.adcheck_daily enable row level security;
alter table public.adcheck_guest_daily enable row level security;
revoke all on public.adcheck_sources, public.adcheck_posts, public.adcheck_daily, public.adcheck_guest_daily from anon, authenticated;
grant all on public.adcheck_sources, public.adcheck_posts, public.adcheck_daily, public.adcheck_guest_daily to service_role;

-- 여러 화면·크론이 동시에 돌아도 같은 글을 두 번 검사하지 않게 집어 간다. 10분 지난 선점은 풀린 것으로 본다.
create or replace function public.adcheck_claim_posts(p_user uuid, p_limit int)
returns setof public.adcheck_posts
language sql
security definer
set search_path = ''
as $$
  with picked as materialized (
    select q.id from public.adcheck_posts q
     where q.user_id = p_user and q.due
       and (q.claimed_at is null or q.claimed_at < now() - interval '10 minutes')
     order by q.published_at desc nulls last, q.created_at
     limit greatest(0, least(p_limit, 20))
     for update skip locked
  )
  update public.adcheck_posts p set claimed_at = now()
    from picked where p.id = picked.id
  returning p.*;
$$;

-- 더한 뒤의 값을 돌려준다. 하루 사용 상한을 이 값으로 본다.
create or replace function public.adcheck_bump(p_user uuid, p_day date, p_kind text, p_count int)
returns int
language sql
security definer
set search_path = ''
as $$
  insert into public.adcheck_daily as d (user_id, day, kind, count)
  values (p_user, p_day, p_kind, greatest(0, p_count))
  on conflict (user_id, day, kind) do update set count = d.count + excluded.count
  returning count;
$$;

-- 'ok' | 'ip' | 'total'. 한 사람 몫을 먼저 보고, 남았을 때만 전체 몫을 쓴다.
create or replace function public.adcheck_guest_take(p_day date, p_who text, p_who_limit int, p_total_limit int)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  delete from public.adcheck_guest_daily where day < p_day - 2;
  insert into public.adcheck_guest_daily as g (day, who, count) values (p_day, p_who, 1)
    on conflict (day, who) do update set count = g.count + 1 where g.count < p_who_limit
    returning count into n;
  if n is null then return 'ip'; end if;
  n := null;
  insert into public.adcheck_guest_daily as g (day, who, count) values (p_day, 'total', 1)
    on conflict (day, who) do update set count = g.count + 1 where g.count < p_total_limit
    returning count into n;
  if n is null then return 'total'; end if;
  return 'ok';
end;
$$;

-- 주소 등록·변경을 한 번에 처리한다. 한도 확인, 이전 결과 삭제, 새 주소 저장 중 하나만 되는 일이 없다.
-- 한도를 넘으면 빈 결과를 돌려준다.
create or replace function public.adcheck_set_source(p_user uuid, p_kind text, p_address text, p_day date, p_limit int)
returns setof public.adcheck_sources
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.adcheck_sources;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('adcheck_source:' || p_user::text, 0));
  select * into old from public.adcheck_sources s where s.user_id = p_user and s.kind = p_kind;
  if old.id is not null and old.address = p_address then
    return next old;
    return;
  end if;
  if old.id is not null then
    if (select coalesce(sum(d.count), 0) from public.adcheck_daily d
         where d.user_id = p_user and d.kind = 'source_changed' and d.day > p_day - 30) >= p_limit then
      return;
    end if;
    delete from public.adcheck_sources s where s.id = old.id;
    perform public.adcheck_bump(p_user, p_day, 'source_changed', 1);
  end if;
  return query insert into public.adcheck_sources (user_id, kind, address) values (p_user, p_kind, p_address) returning *;
end;
$$;

-- 회원당 살아 있는 자동결제는 하나. 둘이면 매달 두 번 청구된다.
-- 이미 둘인 회원이 있으면 여기서 멈추고 전체가 되돌아간다. 그때는 어느 카드를 남길지 사람이 정한다.
create unique index if not exists billing_keys_one_active on public.billing_keys (user_id) where status = 'ACTIVE';

-- 결제 승인 중 표시. 창 두 개에서 동시에 승인해도 한 번만 카드를 긁는다.
create table if not exists public.billing_checkout_locks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payment_id text not null,
  locked_at timestamptz not null default now()
);
alter table public.billing_checkout_locks enable row level security;
revoke all on public.billing_checkout_locks from anon, authenticated;
grant all on public.billing_checkout_locks to service_role;

-- 비어 있으면 잡는다. 누가 쥐고 있으면 그 결제번호와 5분이 지났는지를 돌려준다.
-- 넘겨받기(p_replace)는 앞 결제가 실패했음을 포트원에서 확인한 뒤에만 부른다. 시간만 지났다고 넘기지 않는다.
create or replace function public.billing_checkout_lock(p_user uuid, p_payment text, p_replace text default null)
returns table (acquired boolean, holder text, stale boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.billing_checkout_locks as l (user_id, payment_id) values (p_user, p_payment)
    on conflict (user_id) do update set payment_id = excluded.payment_id, locked_at = now()
      where l.payment_id = p_replace and l.locked_at < now() - interval '5 minutes';
  if found then
    return query select true, p_payment, false;
    return;
  end if;
  return query select false, l.payment_id, l.locked_at < now() - interval '5 minutes'
    from public.billing_checkout_locks l where l.user_id = p_user;
end;
$$;

revoke all on function public.adcheck_set_source(uuid, text, text, date, int) from public, anon, authenticated;
grant execute on function public.adcheck_set_source(uuid, text, text, date, int) to service_role;
revoke all on function public.billing_checkout_lock(uuid, text, text) from public, anon, authenticated;
grant execute on function public.billing_checkout_lock(uuid, text, text) to service_role;
revoke all on function public.adcheck_guest_take(date, text, int, int) from public, anon, authenticated;
grant execute on function public.adcheck_guest_take(date, text, int, int) to service_role;
revoke all on function public.adcheck_claim_posts(uuid, int) from public, anon, authenticated;
revoke all on function public.adcheck_bump(uuid, date, text, int) from public, anon, authenticated;
grant execute on function public.adcheck_claim_posts(uuid, int) to service_role;
grant execute on function public.adcheck_bump(uuid, date, text, int) to service_role;

commit;
