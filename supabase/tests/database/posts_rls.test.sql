begin;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local'),
       ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local');

insert into public.profiles (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Alice A', 'truck_owner'),
  ('00000000-0000-0000-0000-0000000000b2', 'Bob B', 'cargo_owner');
insert into public.profile_contacts (user_id, whatsapp_e164) values
  ('00000000-0000-0000-0000-0000000000a1', '+250788111111'),
  ('00000000-0000-0000-0000-0000000000b2', '+250788222222');

-- Alice posts
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select lives_ok($$select public.create_post('truck','dar_es_salaam','kigali',array['MAERSK','PIL'],array['40ft'],'empty',2,current_date + 1,'Ready now')$$, 'member can create a post');
select throws_ok($$insert into public.posts (owner_id, kind, from_place, to_place, shipping_lines, sizes, container_state, trucks_count, available_on) values ('00000000-0000-0000-0000-0000000000a1','truck','kigali','goma',array['PIL'],array['20ft'],'empty',1,current_date)$$, '42501', null, 'no direct insert');
select throws_ok($$select public.create_post('truck','dar_es_salam0','kigali',array['PIL'],array['20ft'],'empty',1,current_date,null)$$, '23503', null, 'unknown place rejected');
select throws_ok($$select public.create_post('truck','dar_es_salaam','kigali',array['MAERSK','PIL'],array['40ft'],'empty',2,current_date + 1,null)$$, 'P0002', null, 'duplicate within 24h rejected');
select throws_ok($$select public.create_post('load','kigali','goma',array['PIL'],array['20ft'],'loaded',1,current_date,'call 0788123456')$$, '23514', null, 'phone number in note rejected');
select throws_ok($$select public.create_post('load','kigali','goma',array['PIL'],array['20ft'],'loaded',1,current_date,'see www.example.com')$$, '23514', null, 'link in note rejected');
select throws_ok($$select public.create_post('load','kigali','goma',array['PIL'],array['20ft'],'loaded',1,current_date + 200,null)$$, '22023', null, 'far-future date rejected');

-- Bob: sees the post on the board, can reveal Alice's number, not his own
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.board_posts where owner_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'member sees live post');
select is(public.reveal_contact((select id from public.posts where owner_id = '00000000-0000-0000-0000-0000000000a1' limit 1)), '+250788111111', 'reveal returns the poster number');
select throws_ok($$select * from public.post_contacts$$, '42501', null, 'no direct read of contact log');
select lives_ok($$update public.posts set status = 'hidden'$$, 'update of others'' posts is a silent no-op (checked below: post stays visible)');

-- Alice cannot reveal her own post
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok($$select public.reveal_contact((select id from public.posts where owner_id = '00000000-0000-0000-0000-0000000000a1' limit 1))$$, 'P0005', null, 'cannot contact own post');

-- Anonymous: can read the board view, never the table or the numbers
reset role;
set local role anon;
select is((select count(*)::int from public.board_posts where owner_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'anon sees board view');
select throws_ok($$select * from public.posts$$, '42501', null, 'anon cannot read posts table');
select throws_ok($$select public.reveal_contact(gen_random_uuid())$$, '42501', null, 'anon cannot reveal');

select * from finish();
rollback;
