insert into categories (nama, avg_hm_hari, sort_order)
select 'BACKHOE LOADER', 6, 15
where not exists (select 1 from categories where nama = 'BACKHOE LOADER');
