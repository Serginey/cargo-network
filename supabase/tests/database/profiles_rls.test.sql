begin;
select plan(9);

-- two users
insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local'),
       ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local');

-- user A creates a profile and number
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select lives_ok($$insert into public.profiles (id, full_name, role) values ('00000000-0000-0000-0000-0000000000a1', 'Alice A', 'truck_owner')$$, 'member can create own profile');
select throws_ok($$insert into public.profiles (id, full_name, role) values ('00000000-0000-0000-0000-0000000000b2', 'Mallory', 'broker')$$, '42501', null, 'cannot create profile for someone else');
select throws_ok($$update public.profiles set status = 'suspended' where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'cannot change own status');
select lives_ok($$select public.set_my_whatsapp('+250788123456')$$, 'can set own whatsapp');
select throws_ok($$select public.set_my_whatsapp('+14155550123')$$, '23514', null, 'foreign number rejected');
select is(public.get_my_whatsapp(), '+250788123456', 'can read own number via function');
select throws_ok($$select * from public.profile_contacts$$, '42501', null, 'no direct table access to numbers');

-- anonymous
reset role;
set local role anon;
select is((select count(*)::int from public.public_profiles where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2')), 1, 'anon sees the public view only');
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon cannot read profiles table');

select * from finish();
rollback;
