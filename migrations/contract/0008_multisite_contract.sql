-- Multi-site CONTRACT step. NOT applied automatically: the appliers do not read
-- sub-directories. Move it up to migrations/ in a LATER deploy, after the deploy
-- that ran 0007 is READY and the old deployment no longer serves traffic.
--
-- The app code never relies on the temporary defaults or on units.site, so it
-- runs the same before and after this file.
do $$
declare t text;
begin
  foreach t in array array['units', 'components', 'problems', 'categories', 'events'] loop
    execute format('alter table %I alter column site_id drop default', t);
  end loop;
end $$;

alter table units drop column if exists site;
delete from app_settings where key = 'logo';
